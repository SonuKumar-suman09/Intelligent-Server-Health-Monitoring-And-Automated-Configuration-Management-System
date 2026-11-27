import os
from pathlib import Path

_PROJECT_ROOT = Path(__file__).resolve().parents[2]
_BACKEND_DIR = Path(__file__).resolve().parents[1]
_INSTANCE_DIR = _BACKEND_DIR / "instance"


def _load_dotenv(env_path: Path) -> None:
    """Load key=value pairs from local .env into os.environ if not already set."""
    if not env_path.is_file():
        return
    for raw_line in env_path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, val = line.split("=", 1)
        key = key.strip()
        val = val.strip().strip('"').strip("'")
        if key and key not in os.environ:
            os.environ[key] = val


_load_dotenv(_PROJECT_ROOT / ".env")


class BaseConfig:
    """Base configuration shared across environments."""

    SECRET_KEY = os.environ.get("COMMAND_CENTER_SECRET_KEY", "dev-local-only-key")
    SQLALCHEMY_DATABASE_URI = os.environ.get(
        "DATABASE_URL",
        f"sqlite:///{(_INSTANCE_DIR / 'command_center.db').as_posix()}",
    )
    CORS_ORIGINS = [
        origin.strip()
        for origin in os.environ.get(
            "CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
        ).split(",")
        if origin.strip()
    ]
    PROJECT_ROOT = str(_PROJECT_ROOT)
    TERRAFORM_STATE_PATH = os.environ.get(
        "TF_STATE_PATH", str(_PROJECT_ROOT / "terraform" / "terraform.tfstate")
    )
    PUPPET_SITE_PP_PATH = str(_PROJECT_ROOT / "puppet" / "manifests" / "site.pp")
    PUPPET_SOFTWARE_STATE_PATH = str(
        _PROJECT_ROOT / "puppet" / "modules" / "software_manager" / "manifests" / "state.pp"
    )
    COMMAND_CENTER_API_TOKEN = os.environ.get("COMMAND_CENTER_API_TOKEN", "")
    JENKINS_URL = os.environ.get("JENKINS_URL", "http://127.0.0.1:8080")
    JENKINS_USERNAME = os.environ.get("JENKINS_USERNAME", "")
    JENKINS_API_TOKEN = os.environ.get("JENKINS_API_TOKEN", "")
    NAGIOS_CONTAINER = os.environ.get("NAGIOS_CONTAINER", "nagios-server")
    PUPPET_CONTAINER = os.environ.get("PUPPET_CONTAINER", "puppet-server")
    LOG_LEVEL = os.environ.get("LOG_LEVEL", "INFO")
    TESTING = False


class DevelopmentConfig(BaseConfig):
    DEBUG = True


class TestingConfig(BaseConfig):
    TESTING = True
    SQLALCHEMY_DATABASE_URI = "sqlite:///:memory:"
    COMMAND_CENTER_API_TOKEN = "test-operator-token"
    JENKINS_USERNAME = ""
    JENKINS_API_TOKEN = ""


class ProductionConfig(BaseConfig):
    DEBUG = False


CONFIG_MAP = {
    "development": DevelopmentConfig,
    "testing": TestingConfig,
    "production": ProductionConfig,
}
