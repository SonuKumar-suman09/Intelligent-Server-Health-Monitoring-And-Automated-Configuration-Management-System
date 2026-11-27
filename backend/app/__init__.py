import logging
from flask import Flask
from flask_cors import CORS

from app.api.deployments import deployments_bp
from app.api.operations import operations_bp
from app.api.v1 import api_bp
from app.config import CONFIG_MAP
from app.db import init_db
from app.errors import register_error_handlers
from app.logging_config import configure_logging


def create_app(config_name: str = "development", config_overrides: dict | None = None) -> Flask:
    """Flask application factory for the DevOps Command Center API."""
    app = Flask(__name__)
    cfg_cls = CONFIG_MAP.get(config_name, CONFIG_MAP["development"])
    app.config.from_object(cfg_cls)
    if config_overrides:
        app.config.update(config_overrides)

    configure_logging(app.config.get("LOG_LEVEL", "INFO"))
    init_db(app.config["SQLALCHEMY_DATABASE_URI"])
    CORS(app, resources={r"/api/*": {"origins": app.config["CORS_ORIGINS"]}})
    register_error_handlers(app)
    app.register_blueprint(api_bp)
    app.register_blueprint(deployments_bp)
    app.register_blueprint(operations_bp)

    logging.getLogger(__name__).info(
        "DevOps Command Center API initialized (env=%s)", config_name
    )
    return app
