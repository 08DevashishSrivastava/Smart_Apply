"""API v1 router — aggregates all endpoint routers."""
from fastapi import APIRouter
from app.api.v1.endpoints import health, resume, profile, job, form, ai

api_router = APIRouter()

api_router.include_router(health.router)
api_router.include_router(resume.router)
api_router.include_router(profile.router)
api_router.include_router(job.router)
api_router.include_router(form.router)
api_router.include_router(ai.router)

