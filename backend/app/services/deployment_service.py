from datetime import datetime, timezone
import json
from pathlib import Path
import re
from flask import current_app
from sqlalchemy import desc

from app.db import SessionLocal
from app.errors import ApiError
from app.integrations.base import run_readonly_command
from app.integrations.puppet_client import parse_site_pp_roles
from app.logging_config import redact_secrets
from app.models.deployment import DeploymentNodeResult, DeploymentRun
from app.models.execution_record import ExecutionRecord
from app.services.software_catalog import (
    CATALOG_BY_NAME,
    SOFTWARE_CATALOG,
    VALID_NODES,
    VALID_OPERATIONS,
    evaluate_conflicts,
)

_STATE_ENTRY_RE = re.compile(r"'([a-z0-9-]+)'\s*=>\s*\{([^}]*)\}")
_KV_RE = re.compile(r"'([a-z0-9-]+)'\s*=>\s*'([a-z]+)'")


def inspect_node_packages(node_name: str, packages: list[str] | None = None) -> dict[str, str | None]:
    """Inspect installed package versions on a managed node using read-only dpkg-query."""
    pkg_list = packages or list(CATALOG_BY_NAME.keys())
    rc, out, _ = run_readonly_command(
        [
            "docker",
            "exec",
            node_name,
            "dpkg-query",
            "-W",
            "-f=${Package}|${db:Status-Abbrev}|${Version}\n",
            *pkg_list,
        ],
        timeout=8,
    )
    installed: dict[str, str | None] = {p: None for p in pkg_list}
    if rc in (0, 1):
        for line in out.splitlines():
            parts = line.strip().split("|")
            if len(parts) == 3 and parts[0] in installed and parts[1].startswith("ii"):
                installed[parts[0]] = parts[2]
    return installed


def inspect_node_service(node_name: str, service_check_cmd: str | None) -> str:
    """Check service status on a managed node."""
    if not service_check_cmd:
        return "not_applicable"
    rc, _, _ = run_readonly_command(["docker", "exec", node_name, "sh", "-c", service_check_cmd], timeout=6)
    return "running" if rc == 0 else "stopped"


def get_managed_nodes_with_packages() -> list[dict]:
    """Return all 10 managed nodes with Puppet roles and current catalog package versions."""
    roles_map = parse_site_pp_roles(current_app.config["PUPPET_SITE_PP_PATH"])
    nodes = []
    for node_name in VALID_NODES:
        classes = roles_map.get(node_name, [])
        role_classes = [c for c in classes if c != "base_system"]
        role = role_classes[0] if role_classes else "unassigned"
        packages = inspect_node_packages(node_name)
        nodes.append(
            {
                "name": node_name,
                "role": role,
                "puppet_classes": classes,
                "packages": packages,
            }
        )
    return nodes


def _parse_software_state_file(state_path: Path) -> dict[str, dict[str, str]]:
    if not state_path.is_file():
        return {}
    raw = state_path.read_text(encoding="utf-8")
    parsed: dict[str, dict[str, str]] = {}
    for node_name, body in _STATE_ENTRY_RE.findall(raw):
        parsed[node_name] = {pkg: ensure for pkg, ensure in _KV_RE.findall(body)}
    return parsed


def _write_software_state_file(state_path: Path, state_map: dict[str, dict[str, str]]) -> None:
    lines = [
        "# Managed by DevOps Command Center Software Deployment Manager.",
        "# Maps short node hostname -> { package_name => ensure_state }.",
        "class software_manager::state {",
    ]
    if not state_map:
        lines.append("  $node_packages = {}")
    else:
        lines.append("  $node_packages = {")
        for node_name in sorted(state_map.keys()):
            pkgs = state_map[node_name]
            if not pkgs:
                continue
            lines.append(f"    '{node_name}' => {{")
            for pkg in sorted(pkgs.keys()):
                lines.append(f"      '{pkg}' => '{pkgs[pkg]}',")
            lines.append("    },")
        lines.append("  }")
    lines.append("}")
    with state_path.open("w", encoding="utf-8", newline="\n") as f:
        f.write("\n".join(lines) + "\n")


def _find_latest_puppet_report(node_name: str, puppet_container: str) -> str | None:
    fqdn = f"{node_name}.infra.internal"
    rc, out, _ = run_readonly_command(
        [
            "docker",
            "exec",
            puppet_container,
            "sh",
            "-c",
            f"ls -1t /opt/puppetlabs/server/data/puppetserver/reports/{fqdn}/*.yaml 2>/dev/null | head -n 1",
        ],
        timeout=6,
    )
    return out.strip() if rc == 0 and out.strip() else None


def preview_deployment(
    *,
    package_name: str,
    operation: str,
    target_nodes: list[str] | str,
    requested_by: str = "operator",
) -> dict:
    """Validate inputs, inspect pre-state and conflicts, and create a PENDING deployment."""
    if package_name not in CATALOG_BY_NAME:
        raise ApiError(f"Unsupported package '{package_name}'. Must be one of: {', '.join(CATALOG_BY_NAME)}", 400)
    if operation not in VALID_OPERATIONS:
        raise ApiError(f"Unsupported operation '{operation}'. Must be install, update, or remove", 400)

    if target_nodes == "all":
        resolved_nodes = list(VALID_NODES)
    elif isinstance(target_nodes, list) and target_nodes:
        invalid = [n for n in target_nodes if n not in VALID_NODES]
        if invalid:
            raise ApiError(f"Invalid target nodes: {', '.join(invalid)}", 400)
        resolved_nodes = sorted(set(target_nodes))
    else:
        raise ApiError("target_nodes must be 'all' or a non-empty list of managed nodes", 400)

    roles_map = parse_site_pp_roles(current_app.config["PUPPET_SITE_PP_PATH"])
    pkg_meta = CATALOG_BY_NAME[package_name]
    all_conflicts = []
    node_previews = []

    for node_name in resolved_nodes:
        classes = roles_map.get(node_name, [])
        role_classes = [c for c in classes if c != "base_system"]
        role = role_classes[0] if role_classes else "unassigned"
        installed = inspect_node_packages(node_name)
        svc_state = inspect_node_service(node_name, pkg_meta.get("service_check_cmd"))
        node_conflicts = evaluate_conflicts(package_name, operation, node_name, role, installed)
        all_conflicts.extend(node_conflicts)

        pre_state = {
            "role": role,
            "installed_version": installed.get(package_name),
            "service_state": svc_state,
        }
        node_previews.append({"node_name": node_name, "pre_state": pre_state, "conflicts": node_conflicts})

    has_blocking = any(c["severity"] == "blocking" for c in all_conflicts)
    session = SessionLocal()
    try:
        run = DeploymentRun(
            package_name=package_name,
            operation=operation,
            target_nodes=json.dumps(resolved_nodes),
            requested_by=requested_by or "operator",
            approval_status="blocked" if has_blocking else "pending",
            overall_status="PENDING",
            conflicts=json.dumps(all_conflicts),
        )
        for np in node_previews:
            run.node_results.append(
                DeploymentNodeResult(
                    node_name=np["node_name"],
                    status="SKIPPED" if any(c["severity"] == "blocking" for c in np["conflicts"]) else "PENDING",
                    pre_state=json.dumps(np["pre_state"]),
                )
            )
        session.add(run)
        session.flush()
        session.add(
            ExecutionRecord.create_sanitized(
                action_id=run.action_id,
                technology="puppet",
                operation=f"software_{operation}_preview:{package_name}",
                target_resource=",".join(resolved_nodes),
                requested_by=run.requested_by,
                pre_state={"nodes": {np["node_name"]: np["pre_state"] for np in node_previews}},
                approval_status=run.approval_status,
                verification_result="pending",
            )
        )
        session.commit()
        return run.to_dict()
    finally:
        session.close()


def approve_deployment(action_id: str, approved_by: str = "operator", decision: str = "approved") -> dict:
    """Record explicit operator approval or rejection for a previewed deployment."""
    if decision not in ("approved", "rejected"):
        raise ApiError("decision must be 'approved' or 'rejected'", 400)

    session = SessionLocal()
    try:
        run = session.query(DeploymentRun).filter_by(action_id=action_id).first()
        if not run:
            raise ApiError(f"Deployment '{action_id}' not found", 404)
        conflicts = json.loads(run.conflicts or "[]")
        if decision == "approved" and any(c["severity"] == "blocking" for c in conflicts):
            raise ApiError("Cannot approve deployment with blocking role or package conflicts", 409)

        run.approval_status = decision
        run.approved_by = approved_by or "operator"
        if decision == "rejected":
            run.overall_status = "SKIPPED"
            run.completed_at = datetime.now(timezone.utc)
            for nr in run.node_results:
                nr.status = "SKIPPED"

        audit = session.query(ExecutionRecord).filter_by(action_id=action_id).first()
        if audit:
            audit.approval_status = decision
            if decision == "rejected":
                audit.verification_result = "not_applicable"
                audit.completed_at = run.completed_at

        session.commit()
        return run.to_dict()
    finally:
        session.close()


def execute_deployment(action_id: str) -> dict:
    """Execute an approved Puppet software deployment and independently verify every node."""
    session = SessionLocal()
    try:
        run = session.query(DeploymentRun).filter_by(action_id=action_id).first()
        if not run:
            raise ApiError(f"Deployment '{action_id}' not found", 404)
        if run.approval_status != "approved":
            raise ApiError(
                f"Deployment '{action_id}' requires approval before execution (current: {run.approval_status})",
                403,
            )

        pkg_name = run.package_name
        pkg_meta = CATALOG_BY_NAME[pkg_name]
        ensure_map = {"install": "installed", "update": "latest", "remove": "absent"}
        target_ensure = ensure_map[run.operation]

        state_path = Path(current_app.config["PUPPET_SOFTWARE_STATE_PATH"])
        puppet_container = current_app.config["PUPPET_CONTAINER"]
        state_map = _parse_software_state_file(state_path)

        for nr in run.node_results:
            if nr.status != "SKIPPED":
                node_dict = state_map.setdefault(nr.node_name, {})
                node_dict[pkg_name] = target_ensure

        _write_software_state_file(state_path, state_map)

        # Validate Puppet manifest syntax before invoking agents
        rc_val, out_val, err_val = run_readonly_command(
            [
                "docker",
                "exec",
                puppet_container,
                "puppet",
                "parser",
                "validate",
                "/etc/puppetlabs/code/environments/production/modules/software_manager/manifests/state.pp",
            ],
            timeout=10,
        )
        if rc_val != 0:
            raise ApiError(f"Generated Puppet state failed validation: {err_val or out_val}", 500)

        run.overall_status = "RUNNING"
        session.commit()

        evidence_refs = []
        combined_outputs = []
        any_failed = False

        for nr in run.node_results:
            if nr.status == "SKIPPED":
                continue

            nr.status = "RUNNING"
            session.commit()

            rc, out, err = run_readonly_command(
                [
                    "docker",
                    "exec",
                    nr.node_name,
                    "/opt/puppetlabs/bin/puppet",
                    "agent",
                    "--test",
                    "--server",
                    "puppet.infra.internal",
                    "--no-noop",
                    "--report",
                    "--detailed-exitcodes",
                ],
                timeout=90,
            )
            nr.puppet_exit_code = rc
            nr.execution_output = redact_secrets((out + "\n" + err).strip())[-4000:]
            report_ref = _find_latest_puppet_report(nr.node_name, puppet_container)
            nr.puppet_report_ref = report_ref
            if report_ref:
                evidence_refs.append(report_ref)
            combined_outputs.append(f"[{nr.node_name} rc={rc}]")

            # Independent post-deployment verification (never trust exit code alone)
            post_pkgs = inspect_node_packages(nr.node_name, [pkg_name])
            post_ver = post_pkgs.get(pkg_name)
            post_svc = inspect_node_service(nr.node_name, pkg_meta.get("service_check_cmd"))
            nr.post_state = json.dumps({"installed_version": post_ver, "service_state": post_svc})

            # Puppet --detailed-exitcodes: 0 (no changes) and 2 (changes applied cleanly) are success
            puppet_ok = rc in (0, 2)
            if run.operation == "remove":
                verified = puppet_ok and (post_ver is None)
                nr.verification_detail = (
                    "Package confirmed absent via dpkg-query"
                    if verified
                    else f"Package still present ({post_ver}) or Puppet failed (rc={rc})"
                )
            else:
                verified = puppet_ok and (post_ver is not None)
                nr.verification_detail = (
                    f"Verified installed {pkg_name}={post_ver} (service: {post_svc})"
                    if verified
                    else f"Verification failed: installed={post_ver}, puppet_rc={rc}"
                )

            if not puppet_ok:
                nr.status = "FAILED"
                any_failed = True
            elif verified:
                nr.status = "VERIFIED"
            else:
                nr.status = "UNVERIFIED"
                any_failed = True

            session.commit()

        run.completed_at = datetime.now(timezone.utc)
        run.overall_status = "FAILED" if any_failed else "VERIFIED"

        audit = session.query(ExecutionRecord).filter_by(action_id=action_id).first()
        if audit:
            audit.operation = f"software_{run.operation}:{pkg_name}"
            audit.execution_output = " ".join(combined_outputs)
            audit.exit_code = 1 if any_failed else 0
            audit.post_state = json.dumps({nr.node_name: json.loads(nr.post_state) for nr in run.node_results})
            audit.verification_result = "failed" if any_failed else "passed"
            audit.evidence_refs = json.dumps(evidence_refs)
            audit.completed_at = run.completed_at

        session.commit()
        return run.to_dict()
    finally:
        session.close()


def get_deployment_status(action_id: str) -> dict:
    session = SessionLocal()
    try:
        run = session.query(DeploymentRun).filter_by(action_id=action_id).first()
        if not run:
            raise ApiError(f"Deployment '{action_id}' not found", 404)
        return run.to_dict()
    finally:
        session.close()


def list_deployment_history(limit: int = 25) -> list[dict]:
    session = SessionLocal()
    try:
        rows = (
            session.query(DeploymentRun)
            .order_by(desc(DeploymentRun.created_at), desc(DeploymentRun.id))
            .limit(limit)
            .all()
        )
        return [r.to_dict() for r in rows]
    finally:
        session.close()
