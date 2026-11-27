import base64
import json
import urllib.error
import urllib.parse
import urllib.request
from app.integrations.base import IntegrationResult


def _build_headers(username: str, api_token: str) -> dict[str, str]:
    if username and api_token:
        raw = f"{username}:{api_token}".encode("utf-8")
        encoded = base64.b64encode(raw).decode("ascii")
        return {"Authorization": f"Basic {encoded}"}
    return {}


def _get_json(url: str, headers: dict[str, str], timeout: int = 4) -> tuple[int, dict]:
    req = urllib.request.Request(url, headers=headers, method="GET")
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        body = json.loads(resp.read().decode("utf-8"))
        return resp.status, body


def _get_text(url: str, headers: dict[str, str], timeout: int = 4) -> tuple[int, str]:
    req = urllib.request.Request(url, headers=headers, method="GET")
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.status, resp.read().decode("utf-8", errors="replace")


def fetch_jenkins_status(
    jenkins_url: str,
    username: str = "",
    api_token: str = "",
    job_name: str = "Devops-Project-CI",
) -> IntegrationResult:
    """Probe Jenkins REST API safely using Basic Auth when configured (never exposes tokens)."""
    base_url = jenkins_url.rstrip("/")
    headers = _build_headers(username, api_token)
    api_url = f"{base_url}/api/json?tree=mode,nodeDescription,jobs[name,color,url]"

    try:
        status_code, root_data = _get_json(api_url, headers=headers)
        jobs = root_data.get("jobs", [])
        primary_job = None

        if any(j.get("name") == job_name for j in jobs):
            tree = "name,color,description,lastBuild[number,result,building,timestamp,duration,url],builds[number,result,building,timestamp,duration,actions[causes[shortDescription]]]{0,6}"
            job_url = f"{base_url}/job/{urllib.parse.quote(job_name)}/api/json?tree={urllib.parse.quote(tree)}"
            try:
                _, job_data = _get_json(job_url, headers=headers)
                last_build = job_data.get("lastBuild")
                builds = []
                for b in job_data.get("builds", []):
                    causes = []
                    for act in b.get("actions", []) or []:
                        for c in act.get("causes", []) or []:
                            if c.get("shortDescription"):
                                causes.append(c["shortDescription"])
                    builds.append(
                        {
                            "number": b.get("number"),
                            "result": "IN_PROGRESS" if b.get("building") else b.get("result"),
                            "duration_ms": b.get("duration"),
                            "timestamp": b.get("timestamp"),
                            "causes": causes,
                        }
                    )
                primary_job = {
                    "name": job_data.get("name", job_name),
                    "color": job_data.get("color"),
                    "description": job_data.get("description") or "",
                    "last_build": {
                        "number": last_build.get("number"),
                        "result": "IN_PROGRESS" if last_build.get("building") else last_build.get("result"),
                        "duration_ms": last_build.get("duration"),
                        "timestamp": last_build.get("timestamp"),
                    }
                    if last_build
                    else None,
                    "builds": builds,
                }
            except (urllib.error.HTTPError, urllib.error.URLError, ValueError):
                primary_job = {"name": job_name, "color": None, "last_build": None, "builds": []}

        return IntegrationResult(
            name="jenkins",
            status="connected",
            message=f"Authenticated to Jenkins ({len(jobs)} jobs discovered)",
            data={
                "url": base_url,
                "http_status": status_code,
                "authenticated": bool(username and api_token),
                "job_count": len(jobs),
                "jobs": [{"name": j.get("name"), "color": j.get("color")} for j in jobs],
                "job_name": job_name,
                "primary_job": primary_job,
            },
        )
    except urllib.error.HTTPError as exc:
        if exc.code in (401, 403):
            return IntegrationResult(
                name="jenkins",
                status="auth_required",
                message=f"Jenkins service is live at {base_url} (HTTP {exc.code}; API authentication required)",
                data={"url": base_url, "http_status": exc.code, "job_name": job_name},
            )
        return IntegrationResult(
            name="jenkins",
            status="error",
            message=f"Jenkins returned HTTP {exc.code}",
            data={"url": base_url, "http_status": exc.code, "job_name": job_name},
        )
    except (urllib.error.URLError, TimeoutError, OSError, ValueError) as exc:
        return IntegrationResult(
            name="jenkins",
            status="not_connected",
            message=f"Jenkins unreachable at {base_url}: {type(exc).__name__}",
            data={"url": base_url, "http_status": None, "job_name": job_name},
        )


def fetch_jenkins_build_details(
    jenkins_url: str, username: str, api_token: str, job_name: str, build_number: int
) -> dict:
    """Fetch console output and workflow pipeline stages for a Jenkins build."""
    base_url = jenkins_url.rstrip("/")
    headers = _build_headers(username, api_token)
    q_job = urllib.parse.quote(job_name)
    console_url = f"{base_url}/job/{q_job}/{build_number}/consoleText"
    wf_url = f"{base_url}/job/{q_job}/{build_number}/wfapi/describe"

    console_text = ""
    stages = []
    try:
        _, console_text = _get_text(console_url, headers=headers, timeout=6)
    except (urllib.error.HTTPError, urllib.error.URLError, OSError) as exc:
        console_text = f"Unable to fetch console output: {exc}"

    try:
        _, wf_data = _get_json(wf_url, headers=headers, timeout=6)
        stages = [
            {
                "id": st.get("id"),
                "name": st.get("name"),
                "status": st.get("status"),
                "duration_ms": st.get("durationMillis"),
            }
            for st in wf_data.get("stages", [])
        ]
    except (urllib.error.HTTPError, urllib.error.URLError, OSError, ValueError):
        stages = []

    return {"job_name": job_name, "build_number": build_number, "console_text": console_text[-12000:], "stages": stages}


def trigger_jenkins_build(jenkins_url: str, username: str, api_token: str, job_name: str) -> tuple[int, str]:
    """Trigger a parameterized build on Devops-Project-CI with default validation parameters."""
    if job_name != "Devops-Project-CI":
        return 403, f"Refused: triggering '{job_name}' is restricted; only Devops-Project-CI is permitted"
    base_url = jenkins_url.rstrip("/")
    headers = _build_headers(username, api_token)
    try:
        _, crumb_data = _get_json(f"{base_url}/crumbIssuer/api/json", headers=headers, timeout=4)
        headers[crumb_data["crumbRequestField"]] = crumb_data["crumb"]
    except (urllib.error.HTTPError, urllib.error.URLError, KeyError, ValueError):
        pass

    trigger_url = f"{base_url}/job/{urllib.parse.quote(job_name)}/buildWithParameters?RUN_INTEGRATION_CHECKS=true&ENABLE_DEPLOY_GATE=false"
    req = urllib.request.Request(trigger_url, headers=headers, method="POST", data=b"")
    try:
        with urllib.request.urlopen(req, timeout=6) as resp:
            return resp.status, f"Build queued for {job_name} (HTTP {resp.status})"
    except urllib.error.HTTPError as exc:
        return exc.code, f"Failed to trigger build: HTTP {exc.code}"
    except (urllib.error.URLError, OSError) as exc:
        return 502, f"Jenkins unreachable: {exc}"
