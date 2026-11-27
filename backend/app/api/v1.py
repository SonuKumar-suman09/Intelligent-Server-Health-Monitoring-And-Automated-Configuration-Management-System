from datetime import datetime, timezone
from flask import Blueprint, current_app, jsonify, request

from app.db import get_db_backend
from app.errors import ApiError
from app.services.command_center_service import (
    build_dashboard_overview,
    build_servers_list,
    list_activities,
)

api_bp = Blueprint("api", __name__)


@api_bp.get("/api/health")
@api_bp.get("/api/v1/health")
def health():
    """Report actual Flask API availability and database backend."""
    return jsonify(
        {
            "status": "ok",
            "service": "devops-command-center-api",
            "version": "1.0.0",
            "database_backend": get_db_backend(current_app.config["SQLALCHEMY_DATABASE_URI"]),
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }
    )


@api_bp.get("/api/dashboard/overview")
@api_bp.get("/api/v1/dashboard/overview")
def dashboard_overview():
    """Return aggregated live KPIs, chart metrics, alerts, and integration statuses."""
    return jsonify(build_dashboard_overview())


@api_bp.get("/api/servers")
@api_bp.get("/api/v1/servers")
def servers():
    """Return managed node inventory with optional role, status, and search filters."""
    role = request.args.get("role", "").strip() or None
    status = request.args.get("status", "").strip() or None
    search = request.args.get("search", "").strip() or None

    if search and len(search) > 64:
        raise ApiError("Query parameter 'search' must be 64 characters or fewer", status_code=400)

    return jsonify(build_servers_list(role_filter=role, status_filter=status, search=search))


@api_bp.get("/api/activities")
@api_bp.get("/api/v1/activities")
def activities():
    """Return persisted audit ExecutionRecord items."""
    raw_limit = request.args.get("limit", "25")
    try:
        limit = int(raw_limit)
    except ValueError as exc:
        raise ApiError("Query parameter 'limit' must be an integer", status_code=400) from exc

    if limit < 1 or limit > 100:
        raise ApiError("Query parameter 'limit' must be between 1 and 100", status_code=400)

    return jsonify(list_activities(limit=limit))
