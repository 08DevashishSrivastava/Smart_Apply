import logging
import sys
from app.core.config import settings


def setup_logging() -> None:
    """Configures application-wide logging with security-conscious formatting."""
    log_level = getattr(logging, settings.LOG_LEVEL.upper(), logging.INFO)

    log_format = (
        "%(asctime)s | %(levelname)-8s | %(name)s:%(funcName)s:%(lineno)d - %(message)s"
    )

    logging.basicConfig(
        level=log_level,
        format=log_format,
        handlers=[
            logging.StreamHandler(sys.stdout),
        ],
        force=True,
    )

    # Silence overly verbose external loggers
    logging.getLogger("uvicorn.access").setLevel(logging.INFO)
    logging.getLogger("pypdf").setLevel(logging.WARNING)


def get_logger(name: str) -> logging.Logger:
    """Factory function to get a named logger."""
    return logging.getLogger(name)
