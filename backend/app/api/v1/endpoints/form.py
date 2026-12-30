"""Form relevant data endpoint for field mapping and candidate profile resolution."""
from __future__ import annotations

from typing import List
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.logging import get_logger
from app.db.database import get_db
from app.db.models.user import User
from app.schemas.job import (
    FormRelevantDataRequest,
    FormRelevantDataResponse,
    MappedField,
)
from app.services.field_mapper import map_field
from app.services.profile_resolver import resolve_field_value

logger = get_logger(__name__)

router = APIRouter(prefix="/form", tags=["Form Field Mapping"])


@router.post(
    "/relevant-data",
    response_model=FormRelevantDataResponse,
    summary="Map Form Fields and Resolve Candidate Data",
    description=(
        "Accepts a list of detected DOM field metadata, maps them against "
        "the standard field taxonomy, resolves matching values from the candidate "
        "profile, and returns fillable fields with confidence scores."
    ),
)
def get_form_relevant_data(
    request: FormRelevantDataRequest,
    db: Session = Depends(get_db),
) -> FormRelevantDataResponse:
    """Process detected fields, map types, and resolve candidate values."""
    logger.info("Form relevant-data request with %d fields", len(request.fields))

    user = db.query(User).order_by(User.id).first()

    mapped_fields: List[MappedField] = []
    for field_meta in request.fields:
        field_type, confidence = map_field(field_meta)
        raw_lbl = field_meta.label or field_meta.placeholder or field_meta.name
        input_type = field_meta.input_type or field_meta.type
        mapped = resolve_field_value(
            field_id=field_meta.field_id,
            field_type=field_type,
            confidence=confidence,
            user=user,
            db=db,
            raw_label=raw_lbl,
            input_type=input_type,
        )
        mapped_fields.append(mapped)

    fillable_count = sum(1 for f in mapped_fields if f.fillable)
    logger.info(
        "Mapped %d fields: %d fillable, %d skipped/unfillable",
        len(mapped_fields),
        fillable_count,
        len(mapped_fields) - fillable_count,
    )

    return FormRelevantDataResponse(fields=mapped_fields)
