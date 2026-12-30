"""Health check endpoint."""
from fastapi import APIRouter
from app.schemas.common import HealthResponse

router = APIRouter()


@router.get(
    "/health",
    response_model=HealthResponse,
    summary="Health Check",
    description="Returns a simple status confirming the backend is running.",
    tags=["Health"],
)
async def health_check() -> HealthResponse:
    """Liveness/readiness probe endpoint."""
    return HealthResponse(status="ok")
