import hmac
from flask import Blueprint, current_app, jsonify, request

from app.auth import require_operator_auth
from app.errors import ApiError
from app.services.deployment_service import (
    approve_deployment,
    execute_deployment,
    get_deployment_status,
    get_managed_nodes_with_packages,
    list_deployment_history,
    preview_deployment,
)
from app.services.software_catalog import SOFTWARE_CATALOG

deployments_bp = Blueprint("deployments", __name__)


@deployments_bp.post("/api/auth/verify")
@deployments_bp.post("/api/v1/auth/verify")
def verify_operator_token():
    """Verify operator token for unlocking deployment actions in the UI."""
    body = request.get_json(silent=True) or {}
    provided = str(body.get("token", "")).strip()
    expected = current_app.config.get("COMMAND_CENTER_API_TOKEN", "")
    if not expected or not provided or not hmac.compare_digest(provided, expected):
        raise ApiError("Invalid operator token", status_code=401)
    return jsonify({"authenticated": True, "role": "operator"})


@deployments_bp.get("/api/software/catalog")
@deployments_bp.get("/api/v1/software/catalog")
def software_catalog():
    """Return the verified Ubuntu 24.04 software catalog."""
    return jsonify({"packages": SOFTWARE_CATALOG, "count": len(SOFTWARE_CATALOG)})


@deployments_bp.get("/api/software/nodes")
@deployments_bp.get("/api/v1/software/nodes")
def software_nodes():
    """Return managed nodes, Puppet roles, and live installed package versions."""
    nodes = get_managed_nodes_with_packages()
    return jsonify({"nodes": nodes, "count": len(nodes)})


@deployments_bp.post("/api/deployments/preview")
@deployments_bp.post("/api/v1/deployments/preview")
@require_operator_auth
def deployment_preview():
    """Create a deployment preview with conflict checks and pre-state snapshot."""
    body = request.get_json(silent=True)
    if not isinstance(body, dict):
        raise ApiError("JSON request body required", status_code=400)

    package_name = str(body.get("package_name", "")).strip()
    operation = str(body.get("operation", "")).strip().lower()
    target_nodes = body.get("target_nodes")
    requested_by = str(body.get("requested_by", "operator")).strip() or "operator"

    result = preview_deployment(
        package_name=package_name,
        operation=operation,
        target_nodes=target_nodes,
        requested_by=requested_by,
    )
    return jsonify(result), 201


@deployments_bp.post("/api/deployments/<action_id>/approve")
@deployments_bp.post("/api/v1/deployments/<action_id>/approve")
@require_operator_auth
def deployment_approve(action_id: str):
    """Explicitly approve or reject a previewed deployment."""
    body = request.get_json(silent=True) or {}
    approved_by = str(body.get("approved_by", "operator")).strip() or "operator"
    decision = str(body.get("decision", "approved")).strip().lower()
    return jsonify(approve_deployment(action_id, approved_by=approved_by, decision=decision))


@deployments_bp.post("/api/deployments/<action_id>/execute")
@deployments_bp.post("/api/v1/deployments/<action_id>/execute")
@require_operator_auth
def deployment_execute(action_id: str):
    """Execute an approved Puppet deployment and verify post-state."""
    return jsonify(execute_deployment(action_id))


@deployments_bp.get("/api/deployments/<action_id>")
@deployments_bp.get("/api/v1/deployments/<action_id>")
def deployment_status(action_id: str):
    """Return per-node deployment progress and verification report."""
    return jsonify(get_deployment_status(action_id))


@deployments_bp.get("/api/deployments/history")
@deployments_bp.get("/api/v1/deployments/history")
def deployment_history():
    """Return persisted deployment history and evidence."""
    raw_limit = request.args.get("limit", "25")
    try:
        limit = int(raw_limit)
    except ValueError as exc:
        raise ApiError("limit must be an integer", status_code=400) from exc
    if limit < 1 or limit > 100:
        raise ApiError("limit must be between 1 and 100", status_code=400)
    items = list_deployment_history(limit=limit)
    return jsonify({"deployments": items, "count": len(items)})
