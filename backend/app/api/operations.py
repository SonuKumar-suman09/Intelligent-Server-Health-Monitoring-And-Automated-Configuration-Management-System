from datetime import datetime, timezone
import json
from pathlib import Path
from flask import Blueprint, current_app, jsonify, request, Response

from app.auth import require_operator_auth
from app.db import SessionLocal
from app.errors import ApiError
from app.integrations.docker_client import (
    control_project_container,
    fetch_container_logs,
    fetch_docker_inventory,
)
from app.integrations.jenkins_client import (
    fetch_jenkins_build_details,
    fetch_jenkins_status,
    trigger_jenkins_build,
)
from app.integrations.nagios_client import fetch_nagios_status
from app.integrations.puppet_client import (
    fetch_puppet_status,
    get_node_latest_report,
    run_puppet_apply,
    run_puppet_noop_preview,
)
from app.integrations.terraform_client import (
    fetch_terraform_files_detail,
    fetch_terraform_graph_data,
    fetch_terraform_state,
    run_terraform_plan_preview,
    execute_terraform_plan_stages,
)
from app.models.execution_record import ExecutionRecord
from app.services.command_center_service import (
    build_recommendations,
    get_settings_summary,
    invalidate_snapshot_cache,
)

operations_bp = Blueprint("operations", __name__)
_VALID_NODES = {f"node-{i:02d}" for i in range(1, 11)}


def _record_audit(**kwargs) -> None:
    session = SessionLocal()
    try:
        session.add(ExecutionRecord.create_sanitized(completed_at=datetime.now(timezone.utc), **kwargs))
        session.commit()
    finally:
        session.close()


@operations_bp.get("/api/docker/containers")
def docker_containers():
    include_external = request.args.get("include_external", "false").lower() == "true"
    include_stats = request.args.get("include_stats", "true").lower() == "true"
    res = fetch_docker_inventory(include_stats=include_stats)
    payload = res.to_dict()
    if not include_external:
        payload["data"]["external_containers"] = []
    return jsonify(payload)


@operations_bp.get("/api/docker/containers/<container_name>/logs")
def docker_container_logs(container_name: str):
    rc, out, err = fetch_container_logs(container_name, tail=120)
    if rc == 403:
        raise ApiError(err, status_code=403)
    if rc != 0:
        raise ApiError(err or "Failed to fetch container logs", status_code=500)
    return jsonify({"container": container_name, "logs": out})


@operations_bp.post("/api/docker/containers/<container_name>/<action>")
@require_operator_auth
def docker_container_control(container_name: str, action: str):
    rc, out, err = control_project_container(container_name, action)
    _record_audit(
        technology="docker",
        operation=f"container_{action}",
        target_resource=container_name,
        requested_by="operator",
        approval_status="blocked" if rc in (400, 403) else "approved",
        execution_output=(out + "\n" + err).strip() or err,
        exit_code=rc,
        verification_result="passed" if rc == 0 else "failed",
    )
    if rc in (400, 403):
        raise ApiError(err, status_code=rc)

    invalidate_snapshot_cache()
    return jsonify({"container": container_name, "action": action, "exit_code": rc, "output": out.strip()})


@operations_bp.get("/api/terraform/overview")
def terraform_overview():
    docker_res = fetch_docker_inventory(include_stats=False)
    tf_res = fetch_terraform_state(
        current_app.config["TERRAFORM_STATE_PATH"],
        docker_res.data.get("project_containers", []),
    )
    return jsonify(tf_res.to_dict())


@operations_bp.get("/api/terraform/files")
def terraform_files():
    tf_dir = str(Path(current_app.config["TERRAFORM_STATE_PATH"]).parent)
    files = fetch_terraform_files_detail(tf_dir)
    return jsonify({"status": "ok", "count": len(files), "files": files})


@operations_bp.get("/api/terraform/graph")
def terraform_graph():
    tf_dir = str(Path(current_app.config["TERRAFORM_STATE_PATH"]).parent)
    graph_data = fetch_terraform_graph_data(tf_dir)
    return jsonify({"status": "ok", **graph_data})


@operations_bp.post("/api/terraform/plan")
@require_operator_auth
def terraform_plan():
    tf_dir = str(Path(current_app.config["TERRAFORM_STATE_PATH"]).parent)
    rc, output, summary, diff = run_terraform_plan_preview(tf_dir)
    _record_audit(
        technology="terraform",
        operation="terraform_plan_preview",
        target_resource="node-02..node-10",
        requested_by="operator",
        approval_status="not_required",
        execution_output=output[-2000:],
        exit_code=rc,
        verification_result="passed" if rc == 0 else "failed",
    )
    return jsonify({"exit_code": rc, "summary": summary, "output": output, "diff": diff})


@operations_bp.route("/api/terraform/plan/stream", methods=["GET", "POST"])
@require_operator_auth
def terraform_plan_stream():
    tf_dir = str(Path(current_app.config["TERRAFORM_STATE_PATH"]).parent)

    def generate():
        for event in execute_terraform_plan_stages(tf_dir):
            yield f"data: {json.dumps(event)}\n\n"

    return Response(
        generate(),
        mimetype="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
            "Connection": "keep-alive",
        },
    )


@operations_bp.get("/api/puppet/overview")
def puppet_overview():
    cfg = current_app.config
    res = fetch_puppet_status(cfg["PUPPET_SITE_PP_PATH"], cfg["PUPPET_CONTAINER"])
    return jsonify(res.to_dict())


@operations_bp.post("/api/puppet/noop/<node_name>")
@require_operator_auth
def puppet_noop_preview(node_name: str):
    if node_name not in _VALID_NODES:
        raise ApiError(f"Invalid managed node '{node_name}'", status_code=400)
    rc, output = run_puppet_noop_preview(node_name)
    _record_audit(
        technology="puppet",
        operation="puppet_noop_preview",
        target_resource=node_name,
        requested_by="operator",
        approval_status="not_required",
        execution_output=output[-2000:],
        exit_code=rc,
        verification_result="passed" if rc in (0, 2) else "failed",
    )
    return jsonify({"node": node_name, "exit_code": rc, "output": output[-6000:]})


@operations_bp.post("/api/puppet/apply/<node_name>")
@require_operator_auth
def puppet_apply_node(node_name: str):
    if node_name not in _VALID_NODES:
        raise ApiError(f"Invalid managed node '{node_name}'", status_code=400)
    body = request.get_json(silent=True) or {}
    if not body.get("approved"):
        _record_audit(
            technology="puppet",
            operation="puppet_agent_apply",
            target_resource=node_name,
            requested_by="operator",
            approval_status="rejected",
            execution_output="Explicit operator approval (approved=true) is required for Puppet agent apply.",
            exit_code=403,
            verification_result="failed",
        )
        raise ApiError("Explicit approval (approved=true) required before Puppet agent execution", status_code=403)

    puppet_container = current_app.config["PUPPET_CONTAINER"]
    pre_report = get_node_latest_report(node_name, puppet_container)
    rc, output = run_puppet_apply(node_name)
    post_report = get_node_latest_report(node_name, puppet_container)
    evidence_refs = [post_report["report_file"]] if post_report and post_report.get("report_file") else []
    passed = rc in (0, 2)

    _record_audit(
        technology="puppet",
        operation="puppet_agent_apply",
        target_resource=node_name,
        requested_by="operator",
        approval_status="approved",
        pre_state=pre_report or {"status": "no_prior_report"},
        post_state=post_report or {"status": "report_unavailable"},
        execution_output=output[-2000:],
        exit_code=rc,
        verification_result="passed" if passed else "failed",
        evidence_refs=evidence_refs,
    )
    invalidate_snapshot_cache()
    return jsonify(
        {
            "node": node_name,
            "exit_code": rc,
            "verified": passed,
            "pre_report": pre_report,
            "post_report": post_report,
            "output": output[-6000:],
        }
    )


@operations_bp.get("/api/nagios/overview")
def nagios_overview():
    res = fetch_nagios_status(current_app.config["NAGIOS_CONTAINER"], include_details=True)
    return jsonify(res.to_dict())


@operations_bp.get("/api/jenkins/overview")
def jenkins_overview():
    cfg = current_app.config
    res = fetch_jenkins_status(
        cfg["JENKINS_URL"],
        username=cfg.get("JENKINS_USERNAME", ""),
        api_token=cfg.get("JENKINS_API_TOKEN", ""),
    )
    return jsonify(res.to_dict())


@operations_bp.get("/api/jenkins/jobs/<job_name>/builds/<int:build_num>/console")
def jenkins_build_console(job_name: str, build_num: int):
    cfg = current_app.config
    details = fetch_jenkins_build_details(
        cfg["JENKINS_URL"],
        cfg.get("JENKINS_USERNAME", ""),
        cfg.get("JENKINS_API_TOKEN", ""),
        job_name,
        build_num,
    )
    return jsonify(details)


@operations_bp.post("/api/jenkins/jobs/<job_name>/build")
@require_operator_auth
def jenkins_trigger_build(job_name: str):
    cfg = current_app.config
    code, msg = trigger_jenkins_build(
        cfg["JENKINS_URL"],
        cfg.get("JENKINS_USERNAME", ""),
        cfg.get("JENKINS_API_TOKEN", ""),
        job_name,
    )
    _record_audit(
        technology="jenkins",
        operation="trigger_build",
        target_resource=job_name,
        requested_by="operator",
        approval_status="blocked" if code == 403 else "approved",
        execution_output=msg,
        exit_code=0 if code in (200, 201) else code,
        verification_result="passed" if code in (200, 201) else "failed",
    )
    if code == 403:
        raise ApiError(msg, status_code=403)
    return jsonify({"status_code": code, "message": msg})


@operations_bp.get("/api/recommendations")
def recommendations():
    return jsonify(build_recommendations())


@operations_bp.get("/api/settings")
def settings():
    return jsonify(get_settings_summary())
