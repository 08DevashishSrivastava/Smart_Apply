from typing import List, Union
from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict
import json


class Settings(BaseSettings):
    """Application configuration settings loaded from environment variables or .env file."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    # Server Settings
    APP_NAME: str = "SmartApply AI Backend"
    APP_VERSION: str = "0.1.0"
    ENVIRONMENT: str = "development"
    BACKEND_HOST: str = "0.0.0.0"
    BACKEND_PORT: int = 8000
    LOG_LEVEL: str = "INFO"

    # Database Configuration
    # MySQL (production/development) — managed via phpMyAdmin
    # Format: mysql+pymysql://USER:PASSWORD@HOST:PORT/DB_NAME
    # Override to sqlite:///./smartapply.db for isolated unit tests only
    DATABASE_URL: str = "mysql+pymysql://root:@localhost:3306/smartapply_db"

    # CORS Configuration
    ALLOWED_ORIGINS: Union[List[str], str] = [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:8000",
        "http://127.0.0.1:8000",
        "chrome-extension://*",
        "*",
    ]

    # File Upload Constraints
    MAX_FILE_SIZE_MB: int = 10
    ALLOWED_EXTENSIONS: List[str] = [".pdf", ".docx"]
    ALLOWED_MIME_TYPES: List[str] = [
        "application/pdf",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "application/msword",
        "application/octet-stream",  # Sometimes reported by browsers for docx
    ]

    # Phase 3 AI Intelligence & Embedding Configuration
    EMBEDDING_MODEL: str = "all-MiniLM-L6-v2"
    EMBEDDING_PROVIDER: str = "auto"
    SEMANTIC_MATCH_THRESHOLD: float = 0.70
    HIGH_SIMILARITY_THRESHOLD: float = 0.85
    PARTIAL_MATCH_THRESHOLD: float = 0.55

    # Phase 4 — Generative AI / LLM Configuration
    LLM_PROVIDER: str = "openai"
    OPENAI_API_KEY: str = ""
    OPENAI_MODEL: str = "gpt-4o-mini"
    LLM_MAX_TOKENS: int = 500
    LLM_TIMEOUT_SECONDS: int = 30

    # Scoring Weights (must sum to 1.0)
    SKILL_WEIGHT: float = 0.40
    EXPERIENCE_WEIGHT: float = 0.20
    EDUCATION_WEIGHT: float = 0.15
    PROJECT_WEIGHT: float = 0.15
    KEYWORD_WEIGHT: float = 0.10

    # Eligibility Thresholds
    ELIGIBILITY_LIKELY_MIN_SCORE: float = 75.0
    ELIGIBILITY_LOW_MAX_SCORE: float = 45.0

    @field_validator("ALLOWED_ORIGINS", mode="before")
    @classmethod
    def parse_allowed_origins(cls, value: Union[str, List[str]]) -> List[str]:
        if isinstance(value, str):
            try:
                parsed = json.loads(value)
                if isinstance(parsed, list):
                    return parsed
            except Exception:
                return [origin.strip() for origin in value.split(",") if origin.strip()]
        return value

    @property
    def max_file_size_bytes(self) -> int:
        return self.MAX_FILE_SIZE_MB * 1024 * 1024


settings = Settings()
