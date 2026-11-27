import json
from unittest.mock import patch
from app import create_app
from app.integrations.terraform_client import (
    fetch_terraform_files_detail,
    fetch_terraform_graph_data,
    parse_terraform_plan_diff,
)


def test_terraform_files_parsing():
    app = create_app("testing")
    client = app.test_client()

    resp = client.get("/api/terraform/files")
    assert resp.status_code == 200
    data = resp.get_json()
    assert data["status"] == "ok"
    assert data["count"] >= 10
    files = data["files"]
    assert "main.tf" in files
    assert "data.tf" in files
    assert "locals.tf" in files
    assert "variables.tf" in files
    assert "versions.tf" in files
    assert "modules/managed_nodes/main.tf" in files

    # Verify content and metadata are attached
    assert files["main.tf"]["lines_count"] > 0
    assert "managed_nodes" in str(files["main.tf"]["blocks_summary"])
    assert len(files["data.tf"]["blocks_summary"]) == 2


def test_terraform_graph_generation():
    app = create_app("testing")
    client = app.test_client()

    resp = client.get("/api/terraform/graph")
    assert resp.status_code == 200
    data = resp.get_json()
    assert data["status"] == "ok"
    assert len(data["workflow_stages"]) == 12
    assert len(data["managed_instances"]) == 9

    # Verify specific nodes exist in DAG
    node_ids = {n["id"] for n in data["nodes"]}
    assert "data.docker_network.infra_net" in node_ids
    assert "data.docker_image.managed_node" in node_ids

    # Verify edges
    edge_targets = {e["target"] for e in data["edges"]}
    assert "data.docker_network.infra_net" in edge_targets


def test_terraform_plan_diff_parsing():
    sample_plan = """
Terraform will perform the following actions:

  # module.managed_nodes.docker_container.this["node-02"] will be updated in-place
  ~ resource "docker_container" "this" {
        id = "832a8eea9f69da6e696c9f9f1015d0671a2236667e9d0c3a40f9a0b28bdd5a80"
      - memory_swap = 512 -> null
        name = "node-02"
    }

Plan: 0 to add, 1 to change, 0 to destroy.
"""
    diff = parse_terraform_plan_diff(sample_plan)
    assert diff["summary"]["add"] == 0
    assert diff["summary"]["change"] == 1
    assert diff["summary"]["destroy"] == 0
    assert len(diff["to_update"]) == 1
    assert diff["to_update"][0]["node_name"] == "node-02"
    assert diff["to_update"][0]["role"] == "nginx-web"
    assert len(diff["to_update"][0]["attributes_changed"]) == 1
    assert diff["to_update"][0]["attributes_changed"][0]["attribute"] == "memory_swap"


def test_terraform_plan_endpoints_auth_enforcement():
    app = create_app("testing")
    client = app.test_client()

    # Unauthenticated plan preview should be rejected with 401
    unauth = client.post("/api/terraform/plan")
    assert unauth.status_code == 401

    # Unauthenticated streaming plan preview should be rejected with 401
    unauth_stream = client.get("/api/terraform/plan/stream")
    assert unauth_stream.status_code == 401

    # Authenticated plan preview with mock
    with patch(
        "app.api.operations.run_terraform_plan_preview",
        return_value=(0, "Plan: 0 to add, 9 to change, 0 to destroy.", {"add": 0, "change": 9, "destroy": 0}, {"summary": {"add": 0, "change": 9, "destroy": 0}, "to_update": []}),
    ):
        auth_resp = client.post(
            "/api/terraform/plan",
            headers={"Authorization": "Bearer test-operator-token"},
        )
        assert auth_resp.status_code == 200
        res_data = auth_resp.get_json()
        assert res_data["exit_code"] == 0
        assert res_data["summary"]["change"] == 9
