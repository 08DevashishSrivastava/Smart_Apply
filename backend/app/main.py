"""FastAPI application factory and entry point."""
from __future__ import annotations

import logging
from contextlib import asynccontextmanager
from typing import AsyncGenerator

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.core.config import settings
from app.core.exceptions import AppException
from app.core.logging import setup_logging
from app.api.v1.api import api_router
from app.db.database import create_tables

# Boot logging before anything else
setup_logging()
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None, None]:
    """Application lifespan: startup logic before yield, shutdown logic after."""
    # --- Startup ---
    logger.info("SmartApply AI Backend v%s starting up…", settings.APP_VERSION)
    logger.info("Environment: %s", settings.ENVIRONMENT)
    db_display = (
        settings.DATABASE_URL.split("@")[-1]
        if "@" in settings.DATABASE_URL
        else settings.DATABASE_URL
    )
    logger.info("Database: %s", db_display)
    if settings.ENVIRONMENT in ("development", "test"):
        try:
            create_tables()
            logger.info("Database tables verified / created.")
        except Exception as exc:
            logger.warning("Database tables startup verification warning: %s", exc)

    yield  # application runs here

    # --- Shutdown ---
    logger.info("SmartApply AI Backend shutting down.")


def create_app() -> FastAPI:
    """Create and configure the FastAPI application instance."""

    app = FastAPI(
        title=settings.APP_NAME,
        version=settings.APP_VERSION,
        description=(
            "SmartApply AI Backend — Resume & Job Application Pipeline.\n\n"
            "Accepts PDF/DOCX resume uploads, extracts structured candidate profiles, "
            "persists them to MySQL (managed via phpMyAdmin), and exposes them via a RESTful API for "
            "the Chrome Extension to consume.\n\n"
            "**Phase 1 Limitation**: No authentication. A single default development "
            "user is used for all operations."
        ),
        docs_url="/docs",
        redoc_url="/redoc",
        lifespan=lifespan,
    )

    # CORS — allow configured origins (defaults include localhost for development)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.ALLOWED_ORIGINS,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    # Global handler — converts AppException subclasses to structured JSON
    @app.exception_handler(AppException)
    async def app_exception_handler(request: Request, exc: AppException) -> JSONResponse:
        return JSONResponse(
            status_code=exc.status_code,
            content=exc.detail,
        )

    # Catch-all handler — never expose raw tracebacks to API clients
    @app.exception_handler(Exception)
    async def generic_exception_handler(request: Request, exc: Exception) -> JSONResponse:
        logger.exception("Unhandled exception on %s %s", request.method, request.url.path)
        return JSONResponse(
            status_code=500,
            content={
                "error": "INTERNAL_SERVER_ERROR",
                "message": "An unexpected error occurred. Please try again later.",
            },
        )

    # Register routes
    app.include_router(api_router)

    return app


app = create_app()
