from functools import wraps
import hmac
from flask import current_app, request
from app.errors import ApiError


def extract_operator_token() -> str:
    """Extract operator token from Authorization: Bearer or X-Operator-Token header."""
    auth_header = request.headers.get("Authorization", "").strip()
    if auth_header.lower().startswith("bearer "):
        return auth_header[7:].strip()
    return request.headers.get("X-Operator-Token", "").strip()


def require_operator_auth(fn):
    """Enforce operator token authentication on state-changing operational endpoints."""

    @wraps(fn)
    def wrapper(*args, **kwargs):
        expected = current_app.config.get("COMMAND_CENTER_API_TOKEN", "")
        provided = extract_operator_token()
        if not expected or not provided or not hmac.compare_digest(provided, expected):
            raise ApiError(
                "Unauthorized: valid operator token required in Authorization or X-Operator-Token header",
                status_code=401,
            )
        return fn(*args, **kwargs)

    return wrapper
