
from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator


class PrescriptionQueueItem(BaseModel):
    id: int
    customer_id: int
    customer_name: str
    customer_email: str
    original_filename: str
    mime_type: str
    status: str
    ai_extraction_json: dict[str, Any] | None = None
    created_at: datetime



class PrescriptionReviewMedicine(BaseModel):
    medicine_id: int = Field(gt=0)
    dosage: str | None = None
    quantity: int = Field(gt=0)
    substitution_request_id: int | None = Field(default=None, gt=0)

    generic_substitution: bool = False
    customer_consent: bool = False

    @model_validator(mode="after")
    def reject_unverified_consent(self):
        if self.generic_substitution or self.customer_consent:
            raise ValueError(
                "Generic substitution requires an approved "
                "customer substitution request."
            )
        return self


class PrescriptionReviewRequest(BaseModel):
    decision: Literal["approved", "rejected"]
    medicines: list[PrescriptionReviewMedicine] = Field(
        default_factory=list
    )
    rejection_reason: str | None = Field(
        default=None,
        max_length=500,
    )

    @model_validator(mode="after")
    def validate_review(self):
        if self.decision == "approved" and not self.medicines:
            raise ValueError(
                "At least one verified medicine is required for approval."
            )

        if self.decision == "rejected":
            if not self.rejection_reason or not self.rejection_reason.strip():
                raise ValueError("A rejection reason is required.")

            self.rejection_reason = self.rejection_reason.strip()

        return self


class PrescriptionReviewResponse(BaseModel):
    id: int
    status: str
    pharmacist_id: int
    rejection_reason: str | None = None
    reviewed_at: datetime


class PrescriptionDetailResponse(BaseModel):
    id: int
    customer_id: int
    customer_name: str
    customer_email: str
    original_filename: str
    mime_type: str
    status: str
    ai_extraction_json: dict[str, Any] | None = None
    rejection_reason: str | None = None
    created_at: datetime


class PrescriptionReviewMedicineResponse(BaseModel):
    id: int
    medicine_id: int | None
    extracted_name: str
    dosage: str | None
    quantity: int | None
    pharmacist_approved: bool
    generic_substitution: bool
    customer_consent: bool


class PrescriptionDetailWithItemsResponse(
    PrescriptionDetailResponse
):
    items: list[PrescriptionReviewMedicineResponse] = Field(
        default_factory=list
    )


class GenericSubstitutionProposalRequest(BaseModel):
    original_medicine_id: int = Field(gt=0)
    proposed_medicine_id: int = Field(gt=0)

    @model_validator(mode="after")
    def validate_medicines_are_different(self):
        if self.original_medicine_id == self.proposed_medicine_id:
            raise ValueError(
                "The proposed medicine must differ from the original medicine."
            )
        return self


class GenericSubstitutionRequestResponse(BaseModel):
    id: int
    prescription_id: int
    customer_id: int
    pharmacist_id: int
    original_medicine_id: int
    original_medicine_name: str
    proposed_medicine_id: int
    proposed_medicine_name: str
    status: Literal["pending", "approved", "declined"]
    created_at: datetime
    responded_at: datetime | None = None


class GenericSubstitutionDecisionRequest(BaseModel):
    decision: Literal["approved", "declined"]


class GenericSubstitutionDecisionResponse(BaseModel):
    id: int
    prescription_id: int
    original_medicine_id: int
    proposed_medicine_id: int
    status: Literal["approved", "declined"]
    responded_at: datetime
