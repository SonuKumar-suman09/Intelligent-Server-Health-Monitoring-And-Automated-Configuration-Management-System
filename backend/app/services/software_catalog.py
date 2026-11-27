VALID_NODES = [f"node-{i:02d}" for i in range(1, 11)]
VALID_OPERATIONS = {"install", "update", "remove"}

# Verified Ubuntu 24.04 LTS packages (inspected against managed-node apt-cache policy)
SOFTWARE_CATALOG = [
    {
        "name": "nginx",
        "category": "Web Server",
        "candidate_version": "1.24.0-2ubuntu7.19",
        "description": "High-performance HTTP server and reverse proxy",
        "recommended_roles": ["nginx_web"],
        "role_owner": "nginx_web",
        "conflicts_with": ["apache2"],
        "service_name": "nginx",
        "service_check_cmd": "pgrep -x nginx >/dev/null",
    },
    {
        "name": "apache2",
        "category": "Web Server",
        "candidate_version": "2.4.58-1ubuntu8.18",
        "description": "Apache HTTP Server (conflicts with Nginx on port 80)",
        "recommended_roles": [],
        "role_owner": None,
        "conflicts_with": ["nginx"],
        "service_name": "apache2",
        "service_check_cmd": "pgrep -x apache2 >/dev/null",
    },
    {
        "name": "git",
        "category": "Developer Tools",
        "candidate_version": "1:2.43.0-1ubuntu7.4",
        "description": "Distributed version control system",
        "recommended_roles": ["nodejs_app", "worker_node", "backup_node"],
        "role_owner": None,
        "conflicts_with": [],
        "service_name": None,
        "service_check_cmd": None,
    },
    {
        "name": "curl",
        "category": "Utilities",
        "candidate_version": "8.5.0-2ubuntu10.16",
        "description": "Command-line HTTP/HTTPS transfer utility (required by healthchecks)",
        "recommended_roles": ["nginx_web", "postgres_db", "nodejs_app", "redis_cache", "worker_node", "backup_node"],
        "role_owner": None,
        "conflicts_with": [],
        "service_name": None,
        "service_check_cmd": None,
        "protected_from_remove": True,
    },
    {
        "name": "htop",
        "category": "System Monitoring",
        "candidate_version": "3.3.0-4build1",
        "description": "Interactive process and resource viewer",
        "recommended_roles": ["nginx_web", "postgres_db", "nodejs_app", "redis_cache", "worker_node", "backup_node"],
        "role_owner": None,
        "conflicts_with": [],
        "service_name": None,
        "service_check_cmd": None,
    },
    {
        "name": "redis-server",
        "category": "Cache / Data Store",
        "candidate_version": "5:7.0.15-1ubuntu0.24.04.5",
        "description": "In-memory key-value data store",
        "recommended_roles": ["redis_cache"],
        "role_owner": "redis_cache",
        "conflicts_with": [],
        "service_name": "redis-server",
        "service_check_cmd": "pgrep -x redis-server >/dev/null",
    },
    {
        "name": "postgresql",
        "category": "Database",
        "candidate_version": "16+257build1.1",
        "description": "Relational PostgreSQL database server",
        "recommended_roles": ["postgres_db"],
        "role_owner": "postgres_db",
        "conflicts_with": [],
        "service_name": "postgresql",
        "service_check_cmd": "/etc/init.d/postgresql status >/dev/null 2>&1",
    },
    {
        "name": "nodejs",
        "category": "Runtime",
        "candidate_version": "18.19.1+dfsg-6ubuntu5",
        "description": "JavaScript runtime environment",
        "recommended_roles": ["nodejs_app"],
        "role_owner": "nodejs_app",
        "conflicts_with": [],
        "service_name": "nodejs-health",
        "service_check_cmd": "start-stop-daemon --status --pidfile /run/nodejs-health.pid",
    },
]

CATALOG_BY_NAME = {item["name"]: item for item in SOFTWARE_CATALOG}


def evaluate_conflicts(
    package_name: str,
    operation: str,
    node_name: str,
    node_role: str,
    installed_packages: dict[str, str | None],
) -> list[dict]:
    """Detect role-ownership conflicts, port conflicts, and protected-package warnings."""
    pkg = CATALOG_BY_NAME[package_name]
    issues = []

    if operation == "remove":
        if pkg.get("role_owner") == node_role:
            issues.append(
                {
                    "node": node_name,
                    "severity": "blocking",
                    "message": f"Cannot remove '{package_name}' on {node_name}: owned by Puppet role '{node_role}'.",
                }
            )
        if pkg.get("protected_from_remove"):
            issues.append(
                {
                    "node": node_name,
                    "severity": "blocking",
                    "message": f"Cannot remove '{package_name}' on {node_name}: required by container healthchecks and tooling.",
                }
            )

    if operation in ("install", "update"):
        for conflict_pkg in pkg.get("conflicts_with", []):
            if installed_packages.get(conflict_pkg):
                issues.append(
                    {
                        "node": node_name,
                        "severity": "blocking",
                        "message": f"Package '{package_name}' conflicts with installed '{conflict_pkg}' on {node_name} (port 80).",
                    }
                )
        if pkg.get("recommended_roles") and node_role not in pkg["recommended_roles"]:
            issues.append(
                {
                    "node": node_name,
                    "severity": "warning",
                    "message": f"'{package_name}' is typically assigned to roles {', '.join(pkg['recommended_roles'])}, not '{node_role}'.",
                }
            )

    return issues
