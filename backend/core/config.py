import os
import logging
from dataclasses import dataclass

logger = logging.getLogger("smartapply.config")


class ConfigError(RuntimeError):
    pass


@dataclass(frozen=True)
class Settings:
    environment: str
    mongo_url: str
    db_name: str
    allowed_origins: list
    max_file_size_mb: int
    llm_key: str
    llm_provider: str
    llm_model: str
    llm_base_url: str
    llm_timeout_s: int

    @property
    def is_production(self) -> bool:
        return self.environment == "production"

    @property
    def max_file_bytes(self) -> int:
        return self.max_file_size_mb * 1024 * 1024


def _int(name: str, default: int, lo: int, hi: int) -> int:
    raw = os.environ.get(name)
    if raw is None or raw == "":
        return default
    try:
        val = int(raw)
    except ValueError:
        raise ConfigError(f"{name} must be an integer")
    if not lo <= val <= hi:
        raise ConfigError(f"{name} must be between {lo} and {hi}")
    return val


def _detect_llm() -> tuple[str, str, str]:
    explicit_model = os.environ.get("LLM_MODEL") or os.environ.get("OPENAI_MODEL") or ""
    candidates = [
        ("emergent", "EMERGENT_LLM_KEY", "gpt-5.4"),
        ("openai", "OPENAI_API_KEY", "gpt-4o-mini"),
        ("gemini", "GEMINI_API_KEY", "gemini/gemini-2.5-flash"),
        ("anthropic", "ANTHROPIC_API_KEY", "anthropic/claude-3-5-sonnet-latest"),
        ("openrouter", "OPENROUTER_API_KEY", "openrouter/openai/gpt-4o-mini"),
        ("groq", "GROQ_API_KEY", "groq/llama-3.3-70b-versatile"),
    ]
    for provider, env_var, default_model in candidates:
        key = os.environ.get(env_var, "").strip()
        if key:
            model = explicit_model or default_model
            if provider == "gemini" and explicit_model == "gpt-5.4":
                model = default_model
            elif provider == "anthropic" and explicit_model == "gpt-5.4":
                model = default_model
            elif provider == "groq" and explicit_model == "gpt-5.4":
                model = default_model
            elif provider == "openrouter" and explicit_model == "gpt-5.4":
                model = default_model
            return provider, key, model
    return "", "", explicit_model or "gpt-5.4"


def load_settings() -> Settings:
    env = os.environ.get("ENVIRONMENT", "development").strip().lower()
    if env not in {"development", "test", "production"}:
        raise ConfigError("ENVIRONMENT must be development, test or production")
    mongo_url = os.environ.get("MONGO_URL")
    db_name = os.environ.get("DB_NAME")
    if not mongo_url or not db_name:
        raise ConfigError("MONGO_URL and DB_NAME are required")
    origins_raw = os.environ.get("ALLOWED_ORIGINS") or os.environ.get("CORS_ORIGINS") or ""
    origins = [o.strip() for o in origins_raw.split(",") if o.strip()]
    if env == "production" and (not origins or "*" in origins):
        logger.warning("ALLOWED_ORIGINS is wildcard in production; only chrome-extension origins and explicit origins should be used")
    llm_provider, llm_key, llm_model = _detect_llm()
    llm_base_url = (os.environ.get("LLM_BASE_URL") or os.environ.get("OPENAI_BASE_URL") or "").strip()
    return Settings(
        environment=env,
        mongo_url=mongo_url,
        db_name=db_name,
        allowed_origins=origins,
        max_file_size_mb=_int("MAX_FILE_SIZE_MB", 5, 1, 20),
        llm_key=llm_key,
        llm_provider=llm_provider,
        llm_model=llm_model,
        llm_base_url=llm_base_url,
        llm_timeout_s=_int("LLM_TIMEOUT_S", 60, 5, 180),
    )


settings = load_settings()
