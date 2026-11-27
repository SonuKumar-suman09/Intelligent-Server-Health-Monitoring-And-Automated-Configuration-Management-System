from app import create_app


def test_health_endpoint_returns_ok():
    app = create_app("testing")
    client = app.test_client()

    resp = client.get("/api/health")
    assert resp.status_code == 200
    data = resp.get_json()
    assert data["status"] == "ok"
    assert data["service"] == "devops-command-center-api"
    assert data["database_backend"] == "sqlite"
    assert "timestamp" in data


def test_health_v1_alias_and_cors():
    app = create_app("testing")
    client = app.test_client()

    resp = client.get("/api/v1/health", headers={"Origin": "http://localhost:5173"})
    assert resp.status_code == 200
    assert resp.headers.get("Access-Control-Allow-Origin") == "http://localhost:5173"

    blocked = client.get("/api/v1/health", headers={"Origin": "https://evil.example.com"})
    assert blocked.headers.get("Access-Control-Allow-Origin") is None


def test_not_found_returns_json_error():
    app = create_app("testing")
    client = app.test_client()

    resp = client.get("/api/does-not-exist")
    assert resp.status_code == 404
    data = resp.get_json()
    assert data["error"]["code"] == 404
