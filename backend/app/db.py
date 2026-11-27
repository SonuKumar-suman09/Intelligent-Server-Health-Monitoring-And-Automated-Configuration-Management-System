from pathlib import Path
from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, scoped_session, sessionmaker


class Base(DeclarativeBase):
    """SQLAlchemy declarative base for Command Center models."""


_engine = None
SessionLocal = scoped_session(sessionmaker(autocommit=False, autoflush=False))


def init_db(database_uri: str) -> None:
    """Initialize SQLAlchemy engine (SQLite by default, PostgreSQL-compatible via DATABASE_URL)."""
    global _engine
    if database_uri.startswith("sqlite:///") and not database_uri.endswith(":memory:"):
        db_path = Path(database_uri.replace("sqlite:///", "", 1))
        db_path.parent.mkdir(parents=True, exist_ok=True)

    connect_args = {"check_same_thread": False} if database_uri.startswith("sqlite") else {}
    _engine = create_engine(database_uri, future=True, pool_pre_ping=True, connect_args=connect_args)
    SessionLocal.remove()
    SessionLocal.configure(bind=_engine)

    # Import models before create_all so metadata is populated
    from app.models.deployment import DeploymentNodeResult, DeploymentRun  # noqa: F401
    from app.models.execution_record import ExecutionRecord  # noqa: F401

    Base.metadata.create_all(bind=_engine)


def get_db_backend(database_uri: str) -> str:
    """Return human-readable database engine name."""
    if database_uri.startswith("postgresql"):
        return "postgresql"
    if database_uri.startswith("sqlite"):
        return "sqlite"
    return "unknown"
