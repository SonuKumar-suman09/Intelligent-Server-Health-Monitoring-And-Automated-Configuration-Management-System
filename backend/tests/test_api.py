from unittest.mock import patch
from app import create_app
from app.db import SessionLocal
from app.integrations.base import IntegrationResult
from app.models.execution_record import ExecutionRecord


def _mock_snapshot():
    containers = [
        {
            "id": "abc123def456",
            "name": "node-01",
            "image": "custom-ubuntu24-managed-node:latest",
            "status": "running",
            "health": "healthy",
            "network": "devops-infra-net",
            "ip_address": "10.240.0.101",
            "memory_limit_mb": 512,
            "cpu_limit_cores": 1.0,
            "started_at": "2026-11-12T00:00:00Z",
        },
        {
            "id": "def456abc123",
            "name": "node-03",
            "image": "custom-ubuntu24-managed-node:monitoring-v2.1",
            "status": "running",
            "health": "healthy",
            "network": "devops-infra-net",
            "ip_address": "10.240.0.103",
            "memory_limit_mb": 512,
            "cpu_limit_cores": 1.0,
            "started_at": "2026-11-12T00:00:00Z",
        },
    ]
    return {
        "docker": IntegrationResult(
            name="docker",
            status="connected",
            data={
                "containers": containers,
                "project_containers": containers,
                "summary": {"total": 2, "running": 2, "healthy": 2},
            },
        ),
        "terraform": IntegrationResult(
            name="terraform",
            status="connected",
            data={"managed_nodes": [{"name": "node-03"}], "node_count": 1},
        ),
        "puppet": IntegrationResult(
            name="puppet",
            status="connected",
            data={"roles": {"node-01": ["base_system", "nginx_web"], "node-03": ["base_system", "postgres_db"]}},
        ),
        "nagios": IntegrationResult(
            name="nagios",
            status="connected",
            data={
                "hosts": [
                    {"host_name": "node-01", "state": 0, "output": "PING OK"},
                    {"host_name": "node-03", "state": 0, "output": "PING OK"},
                ],
                "alerts": [
                    {
                        "host_name": "node-01",
                        "service_description": "Host Load - Shared Kernel",
                        "state": 1,
                        "output": "LOAD WARNING",
                    }
                ],
                "node_metrics": {
                    "node-01": {"cpu_pct": 4.0, "memory_pct": 31.0, "disk_pct": 12.0},
                    "node-03": {"cpu_pct": 3.5, "memory_pct": 42.0, "disk_pct": 15.0},
                },
                "summary": {
                    "hosts": {"total": 2, "up": 2, "down": 0},
                    "services": {"total": 15, "ok": 14, "warning": 1, "critical": 0, "unknown": 0},
                },
            },
        ),
        "jenkins": IntegrationResult(
            name="jenkins",
            status="auth_required",
            message="HTTP 403",
            data={"url": "http://127.0.0.1:8080", "http_status": 403},
        ),
    }


@patch("app.services.command_center_service._get_live_snapshot", side_effect=_mock_snapshot)
def test_dashboard_overview_and_servers(mock_snap):
    app = create_app("testing")
    client = app.test_client()

    ov = client.get("/api/dashboard/overview")
    assert ov.status_code == 200
    ov_data = ov.get_json()
    assert ov_data["kpis"]["total_managed_servers"] == 2
    assert ov_data["kpis"]["warning_alerts"] == 1
    assert ov_data["integrations"]["jenkins"]["status"] == "auth_required"

    srv = client.get("/api/servers?role=nginx_web")
    assert srv.status_code == 200
    srv_data = srv.get_json()
    assert srv_data["total"] == 1
    assert srv_data["servers"][0]["name"] == "node-01"
    assert srv_data["servers"][0]["provisioner"] == "docker-compose"

    bad = client.get("/api/servers?search=" + ("a" * 65))
    assert bad.status_code == 400


def test_activities_endpoint_and_validation():
    app = create_app("testing")
    session = SessionLocal()
    try:
        session.add(
            ExecutionRecord.create_sanitized(
                technology="nagios",
                operation="status_sync",
                target_resource="nagios-server",
                verification_result="passed",
                exit_code=0,
            )
        )
        session.commit()
    finally:
        session.close()

    client = app.test_client()
    resp = client.get("/api/activities?limit=10")
    assert resp.status_code == 200
    data = resp.get_json()
    assert data["count"] == 1
    assert data["activities"][0]["technology"] == "nagios"

    bad = client.get("/api/activities?limit=abc")
    assert bad.status_code == 400
    bad_range = client.get("/api/activities?limit=500")
    assert bad_range.status_code == 400


@patch("app.integrations.jenkins_client._get_json")
def test_jenkins_client_basic_auth_and_no_token_leak(mock_get):
    from app.integrations.jenkins_client import fetch_jenkins_status

    mock_get.side_effect = [
        (200, {"jobs": [{"name": "Devops-Project-CI", "color": "blue"}]}),
        (
            200,
            {
                "name": "Devops-Project-CI",
                "color": "blue",
                "lastBuild": {"number": 3, "result": "SUCCESS", "building": False, "duration": 42000, "timestamp": 1},
            },
        ),
    ]
    res = fetch_jenkins_status("http://127.0.0.1:8080", username="tester", api_token="secret-tok-999")
    assert res.status == "connected"
    assert res.data["primary_job"]["last_build"]["number"] == 3
    assert res.data["primary_job"]["last_build"]["result"] == "SUCCESS"
    assert "secret-tok-999" not in str(res.to_dict())


def test_docker_refuses_external_container_and_settings_masks_secrets():
    app = create_app("testing")
    client = app.test_client()

    # Refuses logs for unmanaged container
    log_resp = client.get("/api/docker/containers/reachinbox_postgres/logs")
    assert log_resp.status_code == 403

    # Refuses control for unmanaged container even with auth
    ctrl_resp = client.post(
        "/api/docker/containers/reachinbox_postgres/restart",
        headers={"Authorization": "Bearer test-operator-token"},
    )
    assert ctrl_resp.status_code == 403

    # Settings masks secrets
    with patch("app.services.command_center_service._get_live_snapshot", side_effect=_mock_snapshot):
        st_resp = client.get("/api/settings")
        assert st_resp.status_code == 200
        st_data = st_resp.get_json()
        assert st_data["credentials"]["operator_api_token_configured"] is True
        assert "test-operator-token" not in str(st_data)


def test_puppet_apply_approval_and_audit_logging_for_blocked_actions():
    app = create_app("testing")
    client = app.test_client()

    # Unauthenticated Puppet apply is rejected
    unauth = client.post("/api/puppet/apply/node-01", json={"approved": True})
    assert unauth.status_code == 401

    # Authenticated Puppet apply without explicit approved=true is rejected and audited
    unapproved = client.post(
        "/api/puppet/apply/node-01",
        json={"approved": False},
        headers={"Authorization": "Bearer test-operator-token"},
    )
    assert unapproved.status_code == 403

    # Blocked Jenkins job trigger is rejected and audited
    blocked_jk = client.post(
        "/api/jenkins/jobs/unauthorized-job/build",
        headers={"Authorization": "Bearer test-operator-token"},
    )
    assert blocked_jk.status_code == 403

    # Verify audit records exist for failed/blocked operations
    act_resp = client.get("/api/activities?limit=10")
    assert act_resp.status_code == 200
    ops = {(a["technology"], a["operation"], a["verification_result"]) for a in act_resp.get_json()["activities"]}
    assert ("puppet", "puppet_agent_apply", "failed") in ops
    assert ("jenkins", "trigger_build", "failed") in ops
