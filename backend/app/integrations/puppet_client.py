from pathlib import Path
import re
from app.integrations.base import IntegrationResult, run_readonly_command

_NODE_BLOCK_RE = re.compile(r"node\s+([^\{]+)\{([^\}]+)\}", re.MULTILINE)
_INCLUDE_RE = re.compile(r"include\s+([a-zA-Z0-9_]+)")
_HOST_RE = re.compile(r"'([^']+)'")
_RES_TYPE_RE = re.compile(r"\b(package|service|file|exec)\s*\{\s*'([^']+)'", re.I)


def parse_site_pp_roles(site_pp_path: str) -> dict[str, list[str]]:
    """Extract node -> Puppet classes mapping from puppet/manifests/site.pp."""
    path = Path(site_pp_path)
    if not path.is_file():
        return {}
    content = path.read_text(encoding="utf-8")
    roles: dict[str, list[str]] = {}
    for hosts_raw, body in _NODE_BLOCK_RE.findall(content):
        classes = _INCLUDE_RE.findall(body)
        for fqdn in _HOST_RE.findall(hosts_raw):
            short_name = fqdn.split(".")[0]
            roles[short_name] = classes
    return roles


def inspect_puppet_modules(site_pp_path: str) -> list[dict]:
    """List Puppet modules, manifests, and declared resource types."""
    modules_dir = Path(site_pp_path).parents[1] / "modules"
    if not modules_dir.is_dir():
        return []
    modules = []
    for mod_dir in sorted(modules_dir.iterdir()):
        if not mod_dir.is_dir():
            continue
        manifests = sorted((mod_dir / "manifests").glob("*.pp"))
        resources = []
        for mf in manifests:
            txt = mf.read_text(encoding="utf-8")
            for r_type, r_title in _RES_TYPE_RE.findall(txt):
                resources.append(f"{r_type.capitalize()}['{r_title}']")
        modules.append(
            {
                "name": mod_dir.name,
                "manifests": [m.name for m in manifests],
                "resources": resources,
            }
        )
    return modules


def _fetch_puppet_reports_summary(puppet_container: str) -> dict[str, dict]:
    """Parse latest YAML report metadata per node from puppet-server (read-only)."""
    py_script = (
        "import glob, os, re, json\n"
        "out = {}\n"
        "base = '/opt/puppetlabs/server/data/puppetserver/reports'\n"
        "if os.path.isdir(base):\n"
        "  for host in sorted(os.listdir(base)):\n"
        "    files = sorted(glob.glob(os.path.join(base, host, '*.yaml')))\n"
        "    if not files: continue\n"
        "    latest = files[-1]\n"
        "    txt = open(latest, errors='ignore').read(16000)\n"
        "    st = re.search(r'^status:\\s*(\\S+)', txt, re.M)\n"
        "    tm = re.search(r'^time:\\s*(\\S+)', txt, re.M)\n"
        "    chg = re.search(r'name:\\s*changed\\s*\\n\\s*label:[^\\n]*\\n\\s*value:\\s*(\\d+)', txt)\n"
        "    fail = re.search(r'name:\\s*failed\\s*\\n\\s*label:[^\\n]*\\n\\s*value:\\s*(\\d+)', txt)\n"
        "    tot = re.search(r'name:\\s*total\\s*\\n\\s*label:[^\\n]*\\n\\s*value:\\s*(\\d+)', txt)\n"
        "    short = host.split('.')[0]\n"
        "    out[short] = {\n"
        "      'report_file': latest,\n"
        "      'status': st.group(1) if st else 'unknown',\n"
        "      'time': tm.group(1) if tm else None,\n"
        "      'changed': int(chg.group(1)) if chg else 0,\n"
        "      'failed': int(fail.group(1)) if fail else 0,\n"
        "      'total': int(tot.group(1)) if tot else 0,\n"
        "    }\n"
        "print(json.dumps(out))\n"
    )
    rc, out, _ = run_readonly_command(
        ["docker", "exec", puppet_container, "python3", "-c", py_script],
        timeout=8,
    )
    if rc == 0 and out.strip():
        import json

        try:
            return json.loads(out)
        except ValueError:
            return {}
    return {}


def fetch_puppet_status(site_pp_path: str, puppet_container: str = "puppet-server") -> IntegrationResult:
    """Read Puppet role classification, modules, CA certs, and latest node reports."""
    roles = parse_site_pp_roles(site_pp_path)
    modules = inspect_puppet_modules(site_pp_path)
    rc, out, err = run_readonly_command(
        ["docker", "exec", puppet_container, "/opt/puppetlabs/bin/puppetserver", "ca", "list", "--all"],
        timeout=10,
    )
    if rc != 0:
        return IntegrationResult(
            name="puppet",
            status="not_connected",
            message=err.strip() or "Puppet Server CA unavailable",
            data={"roles": roles, "modules": modules, "signed_certs": [], "reports": {}},
        )

    signed_certs = []
    for line in out.splitlines():
        m = re.match(r"^\s+([a-zA-Z0-9._-]+)\s+\(SHA256\)", line)
        if m:
            signed_certs.append(m.group(1))

    reports = _fetch_puppet_reports_summary(puppet_container)
    return IntegrationResult(
        name="puppet",
        status="connected",
        message=f"Puppet CA reports {len(signed_certs)} signed certificates",
        data={
            "roles": roles,
            "modules": modules,
            "signed_certs": sorted(signed_certs),
            "signed_count": len(signed_certs),
            "reports": reports,
            "agent_autostart": False,
        },
    )


def run_puppet_noop_preview(node_name: str) -> tuple[int, str]:
    """Run safe read-only `puppet agent --test --noop --show_diff` on a managed node."""
    return run_readonly_command(
        [
            "docker",
            "exec",
            node_name,
            "/opt/puppetlabs/bin/puppet",
            "agent",
            "--test",
            "--server",
            "puppet.infra.internal",
            "--noop",
            "--show_diff",
        ],
        timeout=45,
    )[:2]


def run_puppet_apply(node_name: str) -> tuple[int, str]:
    """Run controlled `puppet agent --test --no-noop --report --detailed-exitcodes` on a managed node."""
    rc, out, err = run_readonly_command(
        [
            "docker",
            "exec",
            node_name,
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
    return rc, (out + "\n" + err).strip()


def get_node_latest_report(node_name: str, puppet_container: str = "puppet-server") -> dict | None:
    """Return latest parsed YAML report metadata for a single managed node."""
    return _fetch_puppet_reports_summary(puppet_container).get(node_name)
