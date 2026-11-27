from datetime import datetime, timezone
from app import create_app
from app.db import SessionLocal
from app.models.execution_record import ExecutionRecord


def test_execution_record_persistence_and_redaction():
    create_app("testing")
    session = SessionLocal()
    try:
        record = ExecutionRecord.create_sanitized(
            technology="puppet",
            operation="agent_catalog_check",
            target_resource="node-01",
            requested_by="admin",
            pre_state={"status": "healthy"},
            approval_status="approved",
            execution_output="Connected with password='SuperSecretValue123' token=ghp_abc123",
            exit_code=0,
            post_state={"drift": False},
            verification_result="passed",
            evidence_refs=["/var/log/puppet.log"],
            completed_at=datetime.now(timezone.utc),
        )
        session.add(record)
        session.commit()

        saved = session.query(ExecutionRecord).filter_by(action_id=record.action_id).one()
        payload = saved.to_dict()
        assert payload["technology"] == "puppet"
        assert payload["operation"] == "agent_catalog_check"
        assert payload["target_resource"] == "node-01"
        assert payload["approval_status"] == "approved"
        assert payload["exit_code"] == 0
        assert payload["verification_result"] == "passed"
        assert "SuperSecretValue123" not in payload["execution_output"]
        assert "ghp_abc123" not in payload["execution_output"]
        assert "[REDACTED]" in payload["execution_output"]
    finally:
        session.close()
