from pydantic import BaseModel


class HealthResponse(BaseModel):
    """Schema for the /health endpoint response."""

    status: str = "ok"


class ErrorResponse(BaseModel):
    """Schema for standardised error responses."""

    error: str
    message: str
    details: object = None
