from typing import Generator
from sqlalchemy import create_engine
from sqlalchemy.orm import declarative_base, sessionmaker, Session
from app.core.config import settings

# Detect dialect to configure engine appropriately
_url = settings.DATABASE_URL
_is_sqlite = _url.startswith("sqlite")
_is_mysql = "mysql" in _url

# SQLite-only argument — do NOT pass to MySQL
_connect_args: dict = {}
if _is_sqlite:
    _connect_args["check_same_thread"] = False

# Build engine kwargs
_engine_kwargs: dict = {
    "connect_args": _connect_args,
    "pool_pre_ping": True,  # validates connections before use — important for MySQL
    "echo": False,
}

if _is_mysql:
    # Socket timeouts to prevent indefinite blocking if MySQL stalls or hangs
    _connect_args["connect_timeout"] = 5
    _connect_args["read_timeout"] = 25
    _connect_args["write_timeout"] = 25

    # MySQL specific tuning:
    # pool_recycle prevents "MySQL server has gone away" errors after idle time
    _engine_kwargs["pool_recycle"] = 3600
    _engine_kwargs["pool_size"] = 5
    _engine_kwargs["max_overflow"] = 10
    _engine_kwargs["pool_timeout"] = 10

engine = create_engine(_url, **_engine_kwargs)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()


def get_db() -> Generator[Session, None, None]:
    """Dependency that provides a database session per request and handles rollback/close."""
    db = SessionLocal()
    try:
        yield db
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


def create_tables() -> None:
    """Creates database tables if they do not exist (useful for testing & initial startup)."""
    Base.metadata.create_all(bind=engine)
