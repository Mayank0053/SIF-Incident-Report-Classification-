"""Application configuration using Pydantic Settings and environment variables."""
from pathlib import Path
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    APP_NAME: str = "SIF Safety Intelligence Platform"
    APP_VERSION: str = "1.0.0"
    ENVIRONMENT: str = "development"

    # Database: PostgreSQL in production (DATABASE_URL env var), SQLite for local dev
    DATABASE_URL: str = f"sqlite:///{(BACKEND_DIR / 'sif_safety.db').as_posix()}"

    # Security & CORS
    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000"
    CORS_ORIGIN_REGEX: str = r"^https://.*\.(netlify\.app|onrender\.com)$"
    DEMO_AUTH_USERNAME: str = "safety.lead@enterprise.local"
    DEMO_AUTH_PASSWORD: str = "SIF-Safety-2026!"
    AUTH_TOKEN_SECRET: str = "dev-sif-token-change-in-production"

    # Upload & Rate limits
    MAX_CSV_SIZE_MB: int = 10
    MAX_BATCH_ROWS: int = 1000
    RATE_LIMIT_PREDICT: str = "60/minute"

    # Paths
    ARTIFACTS_DIR: Path = BACKEND_DIR / "artifacts"

    model_config = SettingsConfigDict(
        env_file=str(BACKEND_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def cors_origin_list(self) -> List[str]:
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]


settings = Settings()

