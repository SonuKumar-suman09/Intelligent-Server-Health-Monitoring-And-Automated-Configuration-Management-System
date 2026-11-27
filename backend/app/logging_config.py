import json
import logging
import re
from datetime import datetime, timezone

_SECRET_PATTERN = re.compile(
    r"(password|passwd|secret|token|api_key|authorization)\s*[:=]\s*['\"]?[^'\"\s,}]+",
    re.IGNORECASE,
)


def redact_secrets(text: str) -> str:
    """Redact common credential patterns from log lines and audit output."""
    if not text:
        return text
    return _SECRET_PATTERN.sub(r"\1=[REDACTED]", text)


class StructuredFormatter(logging.Formatter):
    """Emit structured JSON log lines with secret redaction."""

    def format(self, record: logging.LogRecord) -> str:
        payload = {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "level": record.levelname,
            "logger": record.name,
            "message": redact_secrets(record.getMessage()),
        }
        if hasattr(record, "action_id"):
            payload["action_id"] = record.action_id
        if hasattr(record, "endpoint"):
            payload["endpoint"] = record.endpoint
        if record.exc_info:
            payload["exception"] = redact_secrets(self.formatException(record.exc_info))
        return json.dumps(payload)


def configure_logging(level_name: str = "INFO") -> None:
    """Configure root logger with structured formatting."""
    level = getattr(logging, level_name.upper(), logging.INFO)
    handler = logging.StreamHandler()
    handler.setFormatter(StructuredFormatter())

    root_logger = logging.getLogger()
    root_logger.handlers.clear()
    root_logger.addHandler(handler)
    root_logger.setLevel(level)
