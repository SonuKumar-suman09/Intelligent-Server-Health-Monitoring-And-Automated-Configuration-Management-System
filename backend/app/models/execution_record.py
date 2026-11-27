import json
import uuid
from datetime import datetime, timezone
from sqlalchemy import DateTime, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base
from app.logging_config import redact_secrets


class ExecutionRecord(Base):
    """Reusable audit and verification record for every operational action."""

    __tablename__ = "execution_records"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    action_id: Mapped[str] = mapped_column(
        String(64), unique=True, nullable=False, index=True, default=lambda: str(uuid.uuid4())
    )
    technology: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    operation: Mapped[str] = mapped_column(String(128), nullable=False)
    target_resource: Mapped[str] = mapped_column(String(128), nullable=False)
    requested_by: Mapped[str] = mapped_column(String(128), nullable=False, default="system")
    pre_state: Mapped[str] = mapped_column(Text, nullable=False, default="{}")
    approval_status: Mapped[str] = mapped_column(String(32), nullable=False, default="not_required")
    execution_output: Mapped[str] = mapped_column(Text, nullable=False, default="")
    exit_code: Mapped[int | None] = mapped_column(Integer, nullable=True)
    post_state: Mapped[str] = mapped_column(Text, nullable=False, default="{}")
    verification_result: Mapped[str] = mapped_column(String(32), nullable=False, default="pending")
    evidence_refs: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    started_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc)
    )
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    @classmethod
    def create_sanitized(
        cls,
        *,
        technology: str,
        operation: str,
        target_resource: str,
        requested_by: str = "system",
        pre_state: dict | str = "{}",
        approval_status: str = "not_required",
        execution_output: str = "",
        exit_code: int | None = None,
        post_state: dict | str = "{}",
        verification_result: str = "pending",
        evidence_refs: list[str] | None = None,
        action_id: str | None = None,
        started_at: datetime | None = None,
        completed_at: datetime | None = None,
    ) -> "ExecutionRecord":
        """Construct an ExecutionRecord after redacting any accidental secret patterns."""
        pre_str = json.dumps(pre_state) if isinstance(pre_state, dict) else str(pre_state)
        post_str = json.dumps(post_state) if isinstance(post_state, dict) else str(post_state)
        evidence_str = json.dumps(evidence_refs or [])
        return cls(
            action_id=action_id or str(uuid.uuid4()),
            technology=technology,
            operation=operation,
            target_resource=target_resource,
            requested_by=requested_by,
            pre_state=redact_secrets(pre_str),
            approval_status=approval_status,
            execution_output=redact_secrets(execution_output),
            exit_code=exit_code,
            post_state=redact_secrets(post_str),
            verification_result=verification_result,
            evidence_refs=redact_secrets(evidence_str),
            started_at=started_at or datetime.now(timezone.utc),
            completed_at=completed_at,
        )

    def to_dict(self) -> dict:
        """Serialize record to JSON-safe dictionary."""
        return {
            "action_id": self.action_id,
            "technology": self.technology,
            "operation": self.operation,
            "target_resource": self.target_resource,
            "requested_by": self.requested_by,
            "pre_state": _safe_json_loads(self.pre_state, {}),
            "approval_status": self.approval_status,
            "execution_output": self.execution_output,
            "exit_code": self.exit_code,
            "post_state": _safe_json_loads(self.post_state, {}),
            "verification_result": self.verification_result,
            "evidence_refs": _safe_json_loads(self.evidence_refs, []),
            "started_at": self.started_at.isoformat() if self.started_at else None,
            "completed_at": self.completed_at.isoformat() if self.completed_at else None,
        }


def _safe_json_loads(raw: str, fallback):
    try:
        return json.loads(raw)
    except (TypeError, ValueError):
        return fallback
