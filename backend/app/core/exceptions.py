from typing import Any, Dict, Optional
from fastapi import HTTPException, status


class AppException(HTTPException):
    """Base application exception returning structured JSON errors."""

    def __init__(
        self,
        status_code: int,
        error_code: str,
        message: str,
        details: Optional[Any] = None,
    ):
        self.error_code = error_code
        self.message = message
        self.details = details
        super().__init__(
            status_code=status_code,
            detail={
                "error": error_code,
                "message": message,
                "details": details,
            },
        )


class InvalidFileTypeError(AppException):
    """Raised when an uploaded file is not a supported format."""

    def __init__(
        self,
        message: str = "Invalid file type. Only PDF and DOCX files are supported.",
    ):
        super().__init__(
            status_code=status.HTTP_400_BAD_REQUEST,
            error_code="INVALID_FILE_TYPE",
            message=message,
        )


class FileSizeExceededError(AppException):
    """Raised when an uploaded file exceeds the maximum allowed size."""

    def __init__(
        self,
        max_size_mb: int,
        message: Optional[str] = None,
    ):
        msg = message or f"File size exceeds the maximum limit of {max_size_mb}MB."
        super().__init__(
            status_code=status.HTTP_400_BAD_REQUEST,
            error_code="FILE_SIZE_EXCEEDED",
            message=msg,
        )


class ResumeProcessingError(AppException):
    """Raised when text extraction or processing pipeline fails."""

    def __init__(
        self,
        message: str = "Unable to extract readable text from the uploaded resume.",
        error_code: str = "RESUME_PROCESSING_FAILED",
    ):
        super().__init__(
            status_code=status.HTTP_400_BAD_REQUEST,
            error_code=error_code,
            message=message,
        )


class ResourceNotFoundError(AppException):
    """Raised when a requested resource is not found."""

    def __init__(
        self,
        message: str = "The requested resource was not found.",
        error_code: str = "RESOURCE_NOT_FOUND",
    ):
        super().__init__(
            status_code=status.HTTP_404_NOT_FOUND,
            error_code=error_code,
            message=message,
        )


class LLMConfigurationError(AppException):
    """Raised when the LLM provider is not properly configured (e.g. missing API key)."""

    def __init__(
        self,
        message: str = (
            "LLM provider is not configured. "
            "Please set OPENAI_API_KEY and LLM_PROVIDER in your .env file."
        ),
    ):
        super().__init__(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            error_code="LLM_CONFIGURATION_ERROR",
            message=message,
        )


class LLMProviderError(AppException):
    """Raised when the upstream LLM provider returns an error."""

    def __init__(
        self,
        message: str = "The AI provider returned an error. Please try again shortly.",
    ):
        super().__init__(
            status_code=status.HTTP_502_BAD_GATEWAY,
            error_code="LLM_PROVIDER_ERROR",
            message=message,
        )


class LLMTimeoutError(AppException):
    """Raised when the LLM request exceeds the configured timeout."""

    def __init__(
        self,
        message: str = "The AI request timed out. Please try again.",
    ):
        super().__init__(
            status_code=status.HTTP_504_GATEWAY_TIMEOUT,
            error_code="LLM_TIMEOUT",
            message=message,
        )
