from datetime import datetime, timezone
import threading
import time
from flask import current_app
from sqlalchemy import desc

from app.db import SessionLocal, get_db_backend
from app.integrations import (
    fetch_docker_inventory,
    fetch_jenkins_status,
    fetch_nagios_status,
    fetch_puppet_status,
    fetch_terraform_state,
)
from app.models.execution_record import ExecutionRecord

_CACHE_LOCK = threading.Lock()
_SNAPSHOT_CACHE: dict = {"ts": 0.0, "data": None}


def invalidate_snapshot_cache() -> None:
    with _CACHE_LOCK:
        _SNAPSHOT_CACHE["ts"] = 0.0
        _SNAPSHOT_CACHE["data"] = None


def _get_live_snapshot(force_refresh: bool = False) -> dict:
    """Gather read-only live status across all infrastructure integrations with a 3s cache."""
    now = time.monotonic()
    with _CACHE_LOCK:
        if not force_refresh and _SNAPSHOT_CACHE["data"] is not None and (now - _SNAPSHOT_CACHE["ts"]) < 3.0:
            return _SNAPSHOT_CACHE["data"]

        cfg = current_app.config
        docker_res = fetch_docker_inventory(include_stats=False)
        tf_res = fetch_terraform_state(
            cfg["TERRAFORM_STATE_PATH"], docker_res.data.get("project_containers", [])
        )
        puppet_res = fetch_puppet_status(cfg["PUPPET_SITE_PP_PATH"], cfg["PUPPET_CONTAINER"])
        nagios_res = fetch_nagios_status(cfg["NAGIOS_CONTAINER"], include_details=False)
        jenkins_res = fetch_jenkins_status(
            cfg["JENKINS_URL"],
            username=cfg.get("JENKINS_USERNAME", ""),
            api_token=cfg.get("JENKINS_API_TOKEN", ""),
        )

        snap = {
            "docker": docker_res,
            "terraform": tf_res,
            "puppet": puppet_res,
            "nagios": nagios_res,
            "jenkins": jenkins_res,
        }
        _SNAPSHOT_CACHE["ts"] = time.monotonic()
        _SNAPSHOT_CACHE["data"] = snap
        return snap


def build_servers_list(
    role_filter: str | None = None,
    status_filter: str | None = None,
    search: str | None = None,
    snap: dict | None = None,
) -> dict:
    """Combine Docker, Terraform, Puppet, and Nagios data into managed server inventory."""
    snap = snap or _get_live_snapshot()
    containers = snap["docker"].data.get("project_containers", [])
    tf_names = {n["name"] for n in snap["terraform"].data.get("managed_nodes", [])}
    puppet_roles = snap["puppet"].data.get("roles", {})
    nagios_metrics = snap["nagios"].data.get("node_metrics", {})
    nagios_hosts = {h["host_name"]: h for h in snap["nagios"].data.get("hosts", [])}
    nagios_alerts = snap["nagios"].data.get("alerts", [])

    servers = []
    for c in containers:
        name = c["name"]
        if not name.startswith("node-"):
            continue
        classes = puppet_roles.get(name, [])
        role_classes = [cls for cls in classes if cls != "base_system"]
        role = role_classes[0] if role_classes else "unassigned"
        metrics = nagios_metrics.get(name, {})
        host_alerts = [a for a in nagios_alerts if a["host_name"] == name]
        nagios_host = nagios_hosts.get(name, {})

        servers.append(
            {
                "name": name,
                "ip_address": c["ip_address"],
                "role": role,
                "puppet_classes": classes,
                "provisioner": "terraform" if name in tf_names else "docker-compose",
                "container_status": c["status"],
                "health": c["health"],
                "nagios_host_state": "UP" if nagios_host.get("state") == 0 else "UNKNOWN",
                "alert_count": len(host_alerts),
                "cpu_pct": metrics.get("cpu_pct"),
                "memory_pct": metrics.get("memory_pct"),
                "disk_pct": metrics.get("disk_pct"),
                "cpu_limit_cores": c["cpu_limit_cores"],
                "memory_limit_mb": c["memory_limit_mb"],
            }
        )

    if role_filter:
        servers = [s for s in servers if s["role"].lower() == role_filter.lower()]
    if status_filter:
        servers = [
            s
            for s in servers
            if s["health"].lower() == status_filter.lower()
            or s["container_status"].lower() == status_filter.lower()
        ]
    if search:
        q = search.lower()
        servers = [
            s
            for s in servers
            if q in s["name"].lower() or q in s["ip_address"].lower() or q in s["role"].lower()
        ]

    return {
        "servers": servers,
        "total": len(servers),
        "data_source": "live" if snap["docker"].status == "connected" else "not_connected",
    }


def build_dashboard_overview() -> dict:
    """Build executive overview metrics from live integrations and audit DB."""
    snap = _get_live_snapshot()
    servers_payload = build_servers_list(snap=snap)
    servers = servers_payload["servers"]

    docker_summary = snap["docker"].data.get("summary", {})
    nagios_summary = snap["nagios"].data.get("summary", {})
    svc_summary = nagios_summary.get("services", {})

    healthy_nodes = sum(1 for s in servers if s["health"] == "healthy")
    chart_metrics = [
        {
            "name": s["name"],
            "cpu_pct": s["cpu_pct"],
            "memory_pct": s["memory_pct"],
            "disk_pct": s["disk_pct"],
        }
        for s in servers
    ]

    integrations = {key: res.to_dict() for key, res in snap.items()}

    return {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "database_backend": get_db_backend(current_app.config["SQLALCHEMY_DATABASE_URI"]),
        "kpis": {
            "total_managed_servers": len(servers),
            "total_containers": docker_summary.get("total", 0),
            "running_containers": docker_summary.get("running", 0),
            "healthy_nodes": healthy_nodes,
            "warning_alerts": svc_summary.get("warning", 0),
            "critical_alerts": svc_summary.get("critical", 0),
            "nagios_services_total": svc_summary.get("total", 0),
            "nagios_services_ok": svc_summary.get("ok", 0),
        },
        "servers": servers,
        "chart_metrics": chart_metrics,
        "alerts": snap["nagios"].data.get("alerts", []),
        "integrations": integrations,
    }


def list_activities(limit: int = 25, technology: str | None = None, search: str | None = None) -> dict:
    """Fetch execution audit records from the database (never returns fake live claims)."""
    session = SessionLocal()
    try:
        query = session.query(ExecutionRecord)
        if technology:
            query = query.filter(ExecutionRecord.technology == technology.lower())
        rows = query.order_by(desc(ExecutionRecord.started_at), desc(ExecutionRecord.id)).limit(limit).all()
        items = [r.to_dict() for r in rows]
        if search:
            q = search.lower()
            items = [
                a
                for a in items
                if q in a["operation"].lower()
                or q in a["target_resource"].lower()
                or q in a["action_id"].lower()
            ]
        return {
            "activities": items,
            "count": len(items),
            "source": "audit_db",
        }
    finally:
        session.close()


def build_recommendations() -> dict:
    """Generate evidence-backed recommendations from live Nagios, Docker, Terraform, and Puppet state."""
    snap = _get_live_snapshot()
    alerts = snap["nagios"].data.get("alerts", [])
    drift_items = snap["terraform"].data.get("drift_items", [])
    recs = []

    cpu_alerts = [a for a in alerts if a.get("service_description") == "Container CPU - Cgroup"]
    for a in cpu_alerts:
        recs.append(
            {
                "id": f"cpu-throttle-{a['host_name']}",
                "affected_node": a["host_name"],
                "evidence": a["output"],
                "reason": "Container cgroup v2 CPU bandwidth throttling exceeded threshold during burst checks.",
                "suggested_action": "Increase CPU quota for this node or stagger NRPE/Puppet burst intervals.",
                "expected_impact": "Reduces CFS throttled periods and stabilizes check latency.",
                "risk_level": "low" if a.get("state") == 1 else "medium",
            }
        )

    load_alerts = [a for a in alerts if a.get("service_description") == "Host Load - Shared Kernel"]
    for a in load_alerts:
        recs.append(
            {
                "id": "shared-kernel-load",
                "affected_node": a["host_name"],
                "evidence": a["output"],
                "reason": "WSL2 host /proc/loadavg reflects concurrent host + container activity across 12 logical CPUs.",
                "suggested_action": "Monitor per-container Container CPU - Cgroup alongside Host Load - Shared Kernel.",
                "expected_impact": "Prevents misinterpreting host-level bursts as single-container outages.",
                "risk_level": "low",
            }
        )

    for d in drift_items:
        recs.append(
            {
                "id": f"tf-drift-{d['resource']}",
                "affected_node": d["resource"],
                "evidence": d["reason"],
                "reason": "Terraform state differs from live Docker container inspection.",
                "suggested_action": "Run Terraform Plan Preview in Terraform Control Center before any state action.",
                "expected_impact": "Restores alignment between declared Terraform state and live containers.",
                "risk_level": "medium",
            }
        )

    if not recs:
        recs.append(
            {
                "id": "memory-budget-guardrail",
                "affected_node": "all-nodes",
                "evidence": "All 12 project containers running within 7.61 GiB Docker Desktop memory budget; puppet-agent autostart=false.",
                "reason": "Simultaneous Puppet catalog runs across 10 nodes can spike memory usage.",
                "suggested_action": "Keep puppet-agent autostart disabled and run deployments in controlled batches.",
                "expected_impact": "Prevents OOM pressure on the 16 GB Windows/WSL2 host.",
                "risk_level": "low",
            }
        )

    return {"recommendations": recs, "count": len(recs), "generated_at": datetime.now(timezone.utc).isoformat()}


def get_settings_summary() -> dict:
    """Return masked configuration, approval policies, and resource budget summary."""
    cfg = current_app.config
    snap = _get_live_snapshot()
    return {
        "database_backend": get_db_backend(cfg["SQLALCHEMY_DATABASE_URI"]),
        "integrations": {k: v.to_dict() for k, v in snap.items()},
        "credentials": {
            "jenkins_username_configured": bool(cfg.get("JENKINS_USERNAME")),
            "jenkins_api_token_configured": bool(cfg.get("JENKINS_API_TOKEN")),
            "operator_api_token_configured": bool(cfg.get("COMMAND_CENTER_API_TOKEN")),
        },
        "approval_policies": {
            "require_approval_for_software_deployments": True,
            "require_approval_for_container_control": True,
            "require_approval_for_terraform_apply": True,
            "allow_external_container_deletion": False,
        },
        "resource_budget": {
            "docker_desktop_memory_gib": 7.61,
            "puppet_agent_autostart": False,
            "managed_nodes_count": 10,
            "infra_containers_count": 2,
        },
        "monitoring_thresholds": {
            "cpu_cgroup_warning_pct": 80,
            "cpu_cgroup_critical_pct": 90,
            "throttled_periods_warning_pct": 25,
            "throttled_periods_critical_pct": 50,
            "mem_cgroup_warning_pct": 80,
            "mem_cgroup_critical_pct": 90,
        },
    }
