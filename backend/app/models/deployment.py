from datetime import datetime, timezone
import json
import uuid
from sqlalchemy import DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base
from app.logging_config import redact_secrets


class DeploymentRun(Base):
    """Tracks a Puppet-backed software deployment lifecycle from preview to verification."""

    __tablename__ = "deployment_runs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    action_id: Mapped[str] = mapped_column(
        String(64), unique=True, nullable=False, index=True, default=lambda: str(uuid.uuid4())
    )
    package_name: Mapped[str] = mapped_column(String(64), nullable=False)
    operation: Mapped[str] = mapped_column(String(16), nullable=False)  # install | update | remove
    target_nodes: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    requested_by: Mapped[str] = mapped_column(String(128), nullable=False, default="operator")
    approval_status: Mapped[str] = mapped_column(String(32), nullable=False, default="pending")
    approved_by: Mapped[str | None] = mapped_column(String(128), nullable=True)
    overall_status: Mapped[str] = mapped_column(String(32), nullable=False, default="PENDING")
    conflicts: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc)
    )
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    node_results: Mapped[list["DeploymentNodeResult"]] = relationship(
        back_populates="deployment", cascade="all, delete-orphan"
    )

    def to_dict(self) -> dict:
        return {
            "action_id": self.action_id,
            "package_name": self.package_name,
            "operation": self.operation,
            "target_nodes": json.loads(self.target_nodes or "[]"),
            "requested_by": self.requested_by,
            "approval_status": self.approval_status,
            "approved_by": self.approved_by,
            "overall_status": self.overall_status,
            "conflicts": json.loads(self.conflicts or "[]"),
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "completed_at": self.completed_at.isoformat() if self.completed_at else None,
            "node_results": [nr.to_dict() for nr in self.node_results],
        }


class DeploymentNodeResult(Base):
    """Per-node execution and independent verification status for a DeploymentRun."""

    __tablename__ = "deployment_node_results"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    deployment_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("deployment_runs.id", ondelete="CASCADE"), nullable=False
    )
    node_name: Mapped[str] = mapped_column(String(64), nullable=False)
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="PENDING")
    pre_state: Mapped[str] = mapped_column(Text, nullable=False, default="{}")
    post_state: Mapped[str] = mapped_column(Text, nullable=False, default="{}")
    puppet_exit_code: Mapped[int | None] = mapped_column(Integer, nullable=True)
    puppet_report_ref: Mapped[str | None] = mapped_column(String(256), nullable=True)
    execution_output: Mapped[str] = mapped_column(Text, nullable=False, default="")
    verification_detail: Mapped[str] = mapped_column(Text, nullable=False, default="")

    deployment: Mapped["DeploymentRun"] = relationship(back_populates="node_results")

    def to_dict(self) -> dict:
        return {
            "node_name": self.node_name,
            "status": self.status,
            "pre_state": json.loads(self.pre_state or "{}"),
            "post_state": json.loads(self.post_state or "{}"),
            "puppet_exit_code": self.puppet_exit_code,
            "puppet_report_ref": self.puppet_report_ref,
            "execution_output": redact_secrets(self.execution_output),
            "verification_detail": self.verification_detail,
        }
