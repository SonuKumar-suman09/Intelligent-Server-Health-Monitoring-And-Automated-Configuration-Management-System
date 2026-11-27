from datetime import datetime, timezone
import re
from app.integrations.base import IntegrationResult, run_readonly_command

_HOST_BLOCK_RE = re.compile(r"hoststatus\s*\{([^}]*)\}", re.S)
_SVC_BLOCK_RE = re.compile(r"servicestatus\s*\{([^}]*)\}", re.S)
_HG_BLOCK_RE = re.compile(r"define hostgroup\s*\{([^}]*)\}", re.S)
_SG_BLOCK_RE = re.compile(r"define servicegroup\s*\{([^}]*)\}", re.S)


def _extract_field(block: str, field_name: str, default: str = "") -> str:
    m = re.search(rf"^\s*{re.escape(field_name)}=(.*)$", block, re.M)
    return m.group(1).strip() if m else default


def _extract_obj_field(block: str, field_name: str, default: str = "") -> str:
    m = re.search(rf"^\s*{re.escape(field_name)}\s+(.+)$", block, re.M)
    return m.group(1).strip() if m else default


def _epoch_to_iso(raw_ts: str) -> str | None:
    try:
        val = int(raw_ts)
        if val <= 0:
            return None
        return datetime.fromtimestamp(val, tz=timezone.utc).isoformat()
    except (TypeError, ValueError):
        return None


def _parse_cpu_pct(perf: str, output: str) -> float | None:
    m = re.search(r"cpu_used=([0-9.]+)%", perf)
    if m:
        return float(m.group(1))
    m2 = re.search(r"CPU:\s*([0-9.]+)%", output)
    return float(m2.group(1)) if m2 else None


def _parse_mem_pct(perf: str, output: str) -> float | None:
    m = re.search(r"(?:mem_used|memory|used_pct)=([0-9.]+)%", perf, re.I)
    if m:
        return float(m.group(1))
    m2 = re.search(r"([0-9.]+)%\s*(?:used|memory)", output, re.I)
    if m2:
        return float(m2.group(1))
    m3 = re.search(r"(\d+)\s*MB\s*/\s*(\d+)\s*MB", output, re.I)
    if m3 and int(m3.group(2)) > 0:
        return round((int(m3.group(1)) / int(m3.group(2))) * 100.0, 1)
    return None


def _parse_disk_pct(perf: str, output: str) -> float | None:
    m = re.search(r"/=(\d+)MB;[^;]*;[^;]*;\d+;(\d+)", perf)
    if m and int(m.group(2)) > 0:
        return round((int(m.group(1)) / int(m.group(2))) * 100.0, 1)
    m2 = re.search(r"\((\d+)%\s+inode", output)
    return float(100 - int(m2.group(1))) if m2 else None


def _fetch_nagios_objects_and_log(nagios_container: str) -> tuple[list[dict], list[dict], list[dict], str]:
    rc_obj, obj_raw, _ = run_readonly_command(
        ["docker", "exec", nagios_container, "cat", "/opt/nagios/var/objects.cache"], timeout=8
    )
    hostgroups = []
    servicegroups = []
    if rc_obj == 0 and obj_raw:
        for blk in _HG_BLOCK_RE.findall(obj_raw):
            hostgroups.append(
                {
                    "name": _extract_obj_field(blk, "hostgroup_name"),
                    "alias": _extract_obj_field(blk, "alias"),
                    "members": [m.strip() for m in _extract_obj_field(blk, "members").split(",") if m.strip()],
                }
            )
        for blk in _SG_BLOCK_RE.findall(obj_raw):
            servicegroups.append(
                {
                    "name": _extract_obj_field(blk, "servicegroup_name"),
                    "alias": _extract_obj_field(blk, "alias"),
                    "members": _extract_obj_field(blk, "members"),
                }
            )

    rc_log, log_raw, _ = run_readonly_command(
        [
            "docker",
            "exec",
            nagios_container,
            "sh",
            "-c",
            "test -r /opt/nagios/var/nagios.log && (grep -E 'HOST ALERT:|SERVICE ALERT:' /opt/nagios/var/nagios.log | tail -n 30 || true)",
        ],
        timeout=8,
    )
    history_status = "available" if rc_log == 0 else "unavailable"
    history = []
    if rc_log == 0 and log_raw:
        for line in reversed(log_raw.splitlines()):
            m = re.match(r"^\[(\d+)\]\s+(HOST ALERT|SERVICE ALERT):\s+(.+)$", line.strip())
            if m:
                history.append(
                    {
                        "timestamp": _epoch_to_iso(m.group(1)),
                        "type": m.group(2),
                        "detail": m.group(3),
                    }
                )
    return hostgroups, servicegroups, history, history_status


def fetch_nagios_status(nagios_container: str = "nagios-server", include_details: bool = False) -> IntegrationResult:
    """Read and parse /opt/nagios/var/status.dat from nagios-server (read-only)."""
    rc, raw, err = run_readonly_command(
        ["docker", "exec", nagios_container, "cat", "/opt/nagios/var/status.dat"],
        timeout=10,
    )
    if rc != 0 or not raw.strip():
        return IntegrationResult(
            name="nagios",
            status="not_connected",
            message=err.strip() or "Nagios status.dat unavailable",
            data={"hosts": [], "services": [], "hostgroups": [], "servicegroups": [], "history": [], "summary": {}},
        )

    now_ts = int(datetime.now(timezone.utc).timestamp())
    hosts = []
    host_summary = {"total": 0, "up": 0, "down": 0, "unreachable": 0}
    host_state_labels = {0: "UP", 1: "DOWN", 2: "UNREACHABLE"}

    for block in _HOST_BLOCK_RE.findall(raw):
        host_name = _extract_field(block, "host_name")
        state = int(_extract_field(block, "current_state", "3") or 3)
        output = _extract_field(block, "plugin_output")
        last_change = int(_extract_field(block, "last_state_change", "0") or 0)
        host_summary["total"] += 1
        if state == 0:
            host_summary["up"] += 1
        elif state == 1:
            host_summary["down"] += 1
        else:
            host_summary["unreachable"] += 1

        hosts.append(
            {
                "host_name": host_name,
                "state": state,
                "state_label": host_state_labels.get(state, "UNKNOWN"),
                "output": output,
                "check_command": _extract_field(block, "check_command"),
                "last_check": _epoch_to_iso(_extract_field(block, "last_check")),
                "next_check": _epoch_to_iso(_extract_field(block, "next_check")),
                "attempt": f"{_extract_field(block, 'current_attempt', '1')}/{_extract_field(block, 'max_attempts', '3')}",
                "state_duration_sec": max(0, now_ts - last_change) if last_change > 0 else None,
                "acknowledged": _extract_field(block, "problem_has_been_acknowledged", "0") == "1",
                "downtime_depth": int(_extract_field(block, "scheduled_downtime_depth", "0") or 0),
                "performance_data": _extract_field(block, "performance_data"),
            }
        )

    services = []
    svc_summary = {"total": 0, "ok": 0, "warning": 0, "critical": 0, "unknown": 0}
    svc_state_labels = {0: "OK", 1: "WARNING", 2: "CRITICAL", 3: "UNKNOWN"}
    node_metrics: dict[str, dict[str, float | None]] = {}

    for block in _SVC_BLOCK_RE.findall(raw):
        host_name = _extract_field(block, "host_name")
        desc = _extract_field(block, "service_description")
        state = int(_extract_field(block, "current_state", "3") or 3)
        output = _extract_field(block, "plugin_output")
        perf = _extract_field(block, "performance_data")
        last_change = int(_extract_field(block, "last_state_change", "0") or 0)

        svc_summary["total"] += 1
        if state == 0:
            svc_summary["ok"] += 1
        elif state == 1:
            svc_summary["warning"] += 1
        elif state == 2:
            svc_summary["critical"] += 1
        else:
            svc_summary["unknown"] += 1

        metrics = node_metrics.setdefault(
            host_name, {"cpu_pct": None, "memory_pct": None, "disk_pct": None}
        )
        if desc == "Container CPU - Cgroup":
            metrics["cpu_pct"] = _parse_cpu_pct(perf, output)
        elif desc == "Memory Usage":
            metrics["memory_pct"] = _parse_mem_pct(perf, output)
        elif desc == "Root Partition":
            metrics["disk_pct"] = _parse_disk_pct(perf, output)

        services.append(
            {
                "host_name": host_name,
                "service_description": desc,
                "state": state,
                "state_label": svc_state_labels.get(state, "UNKNOWN"),
                "output": output,
                "check_command": _extract_field(block, "check_command"),
                "last_check": _epoch_to_iso(_extract_field(block, "last_check")),
                "next_check": _epoch_to_iso(_extract_field(block, "next_check")),
                "attempt": f"{_extract_field(block, 'current_attempt', '1')}/{_extract_field(block, 'max_attempts', '3')}",
                "state_duration_sec": max(0, now_ts - last_change) if last_change > 0 else None,
                "acknowledged": _extract_field(block, "problem_has_been_acknowledged", "0") == "1",
                "downtime_depth": int(_extract_field(block, "scheduled_downtime_depth", "0") or 0),
                "performance_data": perf,
            }
        )

    alerts = [s for s in services if s["state"] != 0]
    hostgroups, servicegroups, history, history_status = (
        _fetch_nagios_objects_and_log(nagios_container) if include_details else ([], [], [], "not_requested")
    )

    return IntegrationResult(
        name="nagios",
        status="connected",
        message=f"Parsed {host_summary['total']} hosts and {svc_summary['total']} services",
        data={
            "hosts": hosts,
            "services": services,
            "alerts": alerts,
            "hostgroups": hostgroups,
            "servicegroups": servicegroups,
            "history": history,
            "history_status": history_status,
            "node_metrics": node_metrics,
            "summary": {"hosts": host_summary, "services": svc_summary},
        },
    )
