import logging
from flask import Flask, jsonify
from werkzeug.exceptions import HTTPException

logger = logging.getLogger(__name__)


class ApiError(Exception):
    """Application-level API validation or processing error."""

    def __init__(self, message: str, status_code: int = 400, details: dict | None = None):
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.details = details or {}


def register_error_handlers(app: Flask) -> None:
    """Register centralized JSON error handlers on the Flask app."""

    @app.errorhandler(ApiError)
    def handle_api_error(err: ApiError):
        return (
            jsonify(
                {
                    "error": {
                        "code": err.status_code,
                        "message": err.message,
                        "details": err.details,
                    }
                }
            ),
            err.status_code,
        )

    @app.errorhandler(HTTPException)
    def handle_http_exception(err: HTTPException):
        return (
            jsonify(
                {
                    "error": {
                        "code": err.code or 500,
                        "message": err.description or "HTTP error",
                    }
                }
            ),
            err.code or 500,
        )

    @app.errorhandler(Exception)
    def handle_unexpected_error(err: Exception):
        logger.exception("Unhandled server exception: %s", type(err).__name__)
        return (
            jsonify(
                {
                    "error": {
                        "code": 500,
                        "message": "Internal server error",
                    }
                }
            ),
            500,
        )
