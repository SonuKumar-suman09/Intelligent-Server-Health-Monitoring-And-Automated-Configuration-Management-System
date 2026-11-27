from unittest.mock import patch
from app import create_app

AUTH_HEADERS = {"Authorization": "Bearer test-operator-token"}


def test_software_catalog_and_auth_enforcement():
    app = create_app("testing")
    client = app.test_client()

    cat = client.get("/api/software/catalog")
    assert cat.status_code == 200
    names = [p["name"] for p in cat.get_json()["packages"]]
    assert set(names) == {
        "nginx",
        "apache2",
        "git",
        "curl",
        "htop",
        "redis-server",
        "postgresql",
        "nodejs",
    }

    # Operational endpoints must reject unauthenticated requests
    unauth = client.post("/api/deployments/preview", json={"package_name": "htop", "operation": "install", "target_nodes": ["node-09"]})
    assert unauth.status_code == 401

    bad_verify = client.post("/api/auth/verify", json={"token": "wrong"})
    assert bad_verify.status_code == 401

    ok_verify = client.post("/api/auth/verify", json={"token": "test-operator-token"})
    assert ok_verify.status_code == 200
    assert ok_verify.get_json()["authenticated"] is True


@patch("app.services.deployment_service.inspect_node_service", return_value="running")
@patch("app.services.deployment_service.inspect_node_packages")
def test_conflict_detection_blocks_role_and_port_conflicts(mock_pkgs, mock_svc):
    mock_pkgs.return_value = {"nginx": "1.24.0-2ubuntu7.19", "apache2": None, "curl": "8.5.0"}
    app = create_app("testing")
    client = app.test_client()

    # apache2 conflicts with nginx on node-01
    res = client.post(
        "/api/deployments/preview",
        headers=AUTH_HEADERS,
        json={"package_name": "apache2", "operation": "install", "target_nodes": ["node-01"]},
    )
    assert res.status_code == 201
    data = res.get_json()
    assert data["approval_status"] == "blocked"
    assert any(c["severity"] == "blocking" for c in data["conflicts"])

    # Cannot approve blocked deployment
    app_res = client.post(
        f"/api/deployments/{data['action_id']}/approve",
        headers=AUTH_HEADERS,
        json={"approved_by": "admin", "decision": "approved"},
    )
    assert app_res.status_code == 409


@patch("app.services.deployment_service._find_latest_puppet_report", return_value="/opt/puppetlabs/server/data/puppetserver/reports/node-09.infra.internal/20261112.yaml")
@patch("app.services.deployment_service.run_readonly_command")
@patch("app.services.deployment_service.inspect_node_service", return_value="not_applicable")
@patch("app.services.deployment_service.inspect_node_packages")
def test_preview_approve_execute_and_independent_verify(
    mock_pkgs, mock_svc, mock_cmd, mock_report, tmp_path
):
    state_file = tmp_path / "state.pp"
    state_file.write_text("class software_manager::state {\n  $node_packages = {}\n}\n", encoding="utf-8")

    # Pre-state: htop absent; Post-state: htop installed
    mock_pkgs.side_effect = [
        {"htop": None},
        {"htop": "3.3.0-4build1"},
    ]
    # 1st call: puppet parser validate -> 0; 2nd call: puppet agent --test -> 2 (changes applied)
    mock_cmd.side_effect = [(0, "", ""), (2, "Notice: /Stage[main]/Software_manager/Package[htop]/ensure: created", "")]

    app = create_app("testing", {"PUPPET_SOFTWARE_STATE_PATH": str(state_file)})
    client = app.test_client()

    prev = client.post(
        "/api/deployments/preview",
        headers=AUTH_HEADERS,
        json={"package_name": "htop", "operation": "install", "target_nodes": ["node-09"], "requested_by": "ram"},
    )
    assert prev.status_code == 201
    action_id = prev.get_json()["action_id"]

    # Must not execute before approval
    unapproved = client.post(f"/api/deployments/{action_id}/execute", headers=AUTH_HEADERS)
    assert unapproved.status_code == 403

    # Approve
    appr = client.post(
        f"/api/deployments/{action_id}/approve",
        headers=AUTH_HEADERS,
        json={"approved_by": "ram", "decision": "approved"},
    )
    assert appr.status_code == 200
    assert appr.get_json()["approval_status"] == "approved"

    # Execute & verify
    exe = client.post(f"/api/deployments/{action_id}/execute", headers=AUTH_HEADERS)
    assert exe.status_code == 200
    exe_data = exe.get_json()
    assert exe_data["overall_status"] == "VERIFIED"
    assert exe_data["node_results"][0]["status"] == "VERIFIED"
    assert exe_data["node_results"][0]["puppet_exit_code"] == 2
    assert "htop" in state_file.read_text(encoding="utf-8")

    # History endpoint
    hist = client.get("/api/deployments/history")
    assert hist.status_code == 200
    assert hist.get_json()["count"] >= 1
