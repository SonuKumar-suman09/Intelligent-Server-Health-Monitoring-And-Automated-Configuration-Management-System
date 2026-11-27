import json
from app.integrations.base import IntegrationResult, run_readonly_command

COMPOSE_PROJECT_NAMES = {"node-01", "puppet-server", "nagios-server"}
TERRAFORM_NODE_NAMES = {f"node-{i:02d}" for i in range(2, 11)}
PROJECT_NETWORK = "devops-infra-net"


def _classify_ownership(name: str, network_name: str, compose_project: str) -> tuple[bool, str]:
    if name in COMPOSE_PROJECT_NAMES and (compose_project == "compose" or network_name == PROJECT_NETWORK):
        return True, "docker-compose"
    if name in TERRAFORM_NODE_NAMES and network_name == PROJECT_NETWORK:
        return True, "terraform"
    return False, "external"


def _fetch_docker_stats_map(container_names: list[str]) -> dict[str, dict]:
    if not container_names:
        return {}
    rc, out, _ = run_readonly_command(
        [
            "docker",
            "stats",
            "--no-stream",
            "--format",
            "{{.Name}}|{{.CPUPerc}}|{{.MemUsage}}|{{.MemPerc}}|{{.NetIO}}|{{.PIDs}}",
            *container_names,
        ],
        timeout=10,
    )
    stats: dict[str, dict] = {}
    if rc != 0:
        return stats
    for line in out.splitlines():
        parts = line.strip().split("|")
        if len(parts) == 6:
            stats[parts[0]] = {
                "cpu_perc": parts[1],
                "mem_usage": parts[2],
                "mem_perc": parts[3],
                "net_io": parts[4],
                "pids": parts[5],
            }
    return stats


def fetch_docker_inventory(include_stats: bool = False) -> IntegrationResult:
    """Inspect Docker containers and classify project-owned vs external resources."""
    rc, out, err = run_readonly_command(["docker", "ps", "-a", "-q"], timeout=8)
    if rc != 0:
        return IntegrationResult(
            name="docker",
            status="not_connected",
            message=err.strip() or "Docker daemon unavailable",
            data={
                "containers": [],
                "project_containers": [],
                "external_containers": [],
                "summary": {"total": 0, "running": 0, "healthy": 0, "external_total": 0},
            },
        )

    ids = [line.strip() for line in out.splitlines() if line.strip()]
    if not ids:
        return IntegrationResult(
            name="docker",
            status="connected",
            message="No containers found",
            data={
                "containers": [],
                "project_containers": [],
                "external_containers": [],
                "summary": {"total": 0, "running": 0, "healthy": 0, "external_total": 0},
            },
        )

    rc_ins, out_ins, err_ins = run_readonly_command(["docker", "inspect", *ids], timeout=12)
    if rc_ins != 0:
        return IntegrationResult(
            name="docker",
            status="error",
            message=err_ins.strip() or "Failed to inspect Docker containers",
            data={
                "containers": [],
                "project_containers": [],
                "external_containers": [],
                "summary": {"total": 0, "running": 0, "healthy": 0, "external_total": 0},
            },
        )

    raw_items = json.loads(out_ins)
    project_containers = []
    external_containers = []

    for item in raw_items:
        name = item.get("Name", "").lstrip("/")
        state = item.get("State", {})
        status = state.get("Status", "unknown")
        health = state.get("Health", {}).get("Status", "none")

        networks = item.get("NetworkSettings", {}).get("Networks", {})
        ip_address = ""
        network_name = PROJECT_NETWORK if PROJECT_NETWORK in networks else ""
        if network_name:
            ip_address = networks[network_name].get("IPAddress", "")
        else:
            for net_name, net_cfg in networks.items():
                network_name = net_name
                ip_address = net_cfg.get("IPAddress", "")
                if ip_address:
                    break

        labels = item.get("Config", {}).get("Labels") or {}
        compose_project = labels.get("com.docker.compose.project", "")
        project_owned, ownership_source = _classify_ownership(name, network_name, compose_project)

        host_cfg = item.get("HostConfig", {})
        memory_bytes = host_cfg.get("Memory", 0) or 0
        nano_cpus = host_cfg.get("NanoCpus", 0) or 0

        entry = {
            "id": item.get("Id", "")[:12],
            "name": name,
            "image": item.get("Config", {}).get("Image", ""),
            "status": status,
            "health": health,
            "network": network_name,
            "ip_address": ip_address,
            "compose_project": compose_project or None,
            "project_owned": project_owned,
            "ownership_source": ownership_source,
            "memory_limit_mb": round(memory_bytes / (1024 * 1024)) if memory_bytes else None,
            "cpu_limit_cores": round(nano_cpus / 1e9, 2) if nano_cpus else None,
            "started_at": state.get("StartedAt"),
            "stats": None,
        }
        if project_owned:
            project_containers.append(entry)
        else:
            external_containers.append(entry)

    project_containers.sort(key=lambda c: c["name"])
    external_containers.sort(key=lambda c: c["name"])

    if include_stats and project_containers:
        running_names = [c["name"] for c in project_containers if c["status"] == "running"]
        stats_map = _fetch_docker_stats_map(running_names)
        for c in project_containers:
            c["stats"] = stats_map.get(c["name"])

    running_count = sum(1 for c in project_containers if c["status"] == "running")
    healthy_count = sum(1 for c in project_containers if c["health"] == "healthy")

    return IntegrationResult(
        name="docker",
        status="connected",
        message=f"Project: {len(project_containers)} containers ({running_count} running); {len(external_containers)} external ignored",
        data={
            # Default containers list is strictly project-scoped (12 core containers)
            "containers": project_containers,
            "project_containers": project_containers,
            "external_containers": external_containers,
            "summary": {
                "total": len(project_containers),
                "running": running_count,
                "healthy": healthy_count,
                "external_total": len(external_containers),
            },
        },
    )


def fetch_container_logs(container_name: str, tail: int = 100) -> tuple[int, str, str]:
    """Read logs for a project-owned container only."""
    if container_name not in COMPOSE_PROJECT_NAMES and container_name not in TERRAFORM_NODE_NAMES:
        return 403, "", f"Refused: '{container_name}' is not a project-owned container"
    return run_readonly_command(["docker", "logs", "--tail", str(tail), container_name], timeout=8)


def control_project_container(container_name: str, action: str) -> tuple[int, str, str]:
    """Start, stop, or restart a project-owned container (never delete, never touch external)."""
    if container_name not in COMPOSE_PROJECT_NAMES and container_name not in TERRAFORM_NODE_NAMES:
        return 403, "", f"Refused: '{container_name}' is external/unmanaged"
    if action not in {"start", "stop", "restart"}:
        return 400, "", f"Unsupported action '{action}'"
    return run_readonly_command(["docker", action, container_name], timeout=20)
