
from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict


class PrescriptionUploadResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    original_filename: str
    mime_type: str
    status: Literal[
        "uploaded",
        "processing",
        "reupload_required",
        "approved",
        "rejected",
    ]
    ai_extraction_json: dict[str, Any] | None = None
    created_at: datetime


class GenericSubstitutionConsentItem(BaseModel):
    """A substitution proposal awaiting or recording customer consent."""

    id: int
    prescription_id: int
    original_medicine_id: int
    original_medicine_name: str
    proposed_medicine_id: int
    proposed_medicine_name: str
    status: Literal["pending", "approved", "declined"]
    created_at: datetime
    responded_at: datetime | None = None


class GenericSubstitutionDecisionRequest(BaseModel):
    """The authenticated customer decision for a substitution proposal."""

    decision: Literal["approved", "declined"]


class GenericSubstitutionDecisionResponse(BaseModel):
    id: int
    prescription_id: int
    original_medicine_id: int
    proposed_medicine_id: int
    status: Literal["approved", "declined"]
    responded_at: datetime
