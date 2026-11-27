
import logging
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from sqlalchemy import select
from sqlalchemy.orm import Session, aliased
from starlette.concurrency import run_in_threadpool

from app.core.dependencies import get_current_user
from app.db.database import get_db
from app.models import (
    AuditLog,
    GenericSubstitutionRequest,
    Medicine,
    Prescription,
    User,
)
from app.schemas.prescription import (
    GenericSubstitutionConsentItem,
    GenericSubstitutionDecisionRequest,
    GenericSubstitutionDecisionResponse,
    PrescriptionUploadResponse,
)
from app.services.prescription_storage import (
    STORAGE_DIR,
    delete_prescription_file,
    save_prescription_file,
)
from app.services.gemini_extraction import extract_prescription

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/prescriptions", tags=["Prescriptions"])


@router.post(
    "/upload",
    response_model=PrescriptionUploadResponse,
    status_code=status.HTTP_201_CREATED,
)
async def upload_prescription(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.role != "customer":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only customers can upload prescriptions.",
        )

    storage_key, file_bytes = await save_prescription_file(file)
    mime_type = file.content_type or "application/octet-stream"

    # AI extraction is a draft only. It never approves a prescription.
    try:
        extraction = await run_in_threadpool(
            extract_prescription,
            file_bytes,
            mime_type,
        )
        extraction_data = extraction.model_dump(mode="json")

    except Exception:
        logger.exception(
            "Gemini extraction failed for an uploaded prescription."
        )

        extraction_data = {
            "medicines": [],
            "needs_manual_review": True,
            "unreadable_reason": None,
            "extraction_notes": (
                "AI extraction unavailable. "
                "Pharmacist review is required."
            ),
        }

    prescription = Prescription(
        customer_id=current_user.id,
        file_object_key=storage_key,
        original_filename=file.filename or "prescription",
        mime_type=mime_type,
        status="uploaded",
        ai_extraction_json=extraction_data,
    )

    try:
        db.add(prescription)
        db.commit()
        db.refresh(prescription)

    except Exception:
        db.rollback()

        try:
            await run_in_threadpool(
                delete_prescription_file,
                storage_key,
                STORAGE_DIR,
            )
        except Exception:
            logger.exception(
                "Failed to clean up prescription file after DB failure."
            )

        logger.exception("Failed to save prescription record.")

        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unable to save prescription record.",
        )

    return prescription


@router.get(
    "/my",
    response_model=list[PrescriptionUploadResponse],
)
def get_my_prescriptions(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.role != "customer":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only customers can view their prescriptions.",
        )

    statement = (
        select(Prescription)
        .where(Prescription.customer_id == current_user.id)
        .order_by(
            Prescription.created_at.desc(),
            Prescription.id.desc(),
        )
    )

    return db.scalars(statement).all()


@router.get(
    "/substitution-requests",
    response_model=list[GenericSubstitutionConsentItem],
)
def get_my_substitution_requests(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.role != "customer":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only customers can view substitution requests.",
        )

    original_medicine = aliased(Medicine)
    proposed_medicine = aliased(Medicine)

    statement = (
        select(
            GenericSubstitutionRequest,
            original_medicine.name.label("original_medicine_name"),
            proposed_medicine.name.label("proposed_medicine_name"),
        )
        .join(
            original_medicine,
            GenericSubstitutionRequest.original_medicine_id
            == original_medicine.id,
        )
        .join(
            proposed_medicine,
            GenericSubstitutionRequest.proposed_medicine_id
            == proposed_medicine.id,
        )
        .where(
            GenericSubstitutionRequest.customer_id == current_user.id
        )
        .order_by(
            GenericSubstitutionRequest.created_at.desc(),
            GenericSubstitutionRequest.id.desc(),
        )
    )

    results = db.execute(statement).all()

    return [
        GenericSubstitutionConsentItem(
            id=request.id,
            prescription_id=request.prescription_id,
            original_medicine_id=request.original_medicine_id,
            original_medicine_name=original_name,
            proposed_medicine_id=request.proposed_medicine_id,
            proposed_medicine_name=proposed_name,
            status=request.status,
            created_at=request.created_at,
            responded_at=request.responded_at,
        )
        for request, original_name, proposed_name in results
    ]


@router.post(
    "/substitution-requests/{request_id}/decision",
    response_model=GenericSubstitutionDecisionResponse,
)
def decide_substitution_request(
    request_id: int,
    decision: GenericSubstitutionDecisionRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.role != "customer":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only customers can respond to substitution requests.",
        )

    substitution_request = db.scalar(
        select(GenericSubstitutionRequest)
        .where(GenericSubstitutionRequest.id == request_id)
        .with_for_update()
    )

    if substitution_request is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Substitution request not found.",
        )

    # A customer may only respond to their own request.
    if substitution_request.customer_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Substitution request not found.",
        )

    if substitution_request.status != "pending":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This substitution request has already been answered.",
        )

    prescription = db.scalar(
        select(Prescription)
        .where(
            Prescription.id == substitution_request.prescription_id
        )
        .with_for_update()
    )

    if prescription is None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="The associated prescription is unavailable.",
        )

    if prescription.customer_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Substitution request not found.",
        )

    if prescription.status != "uploaded":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=(
                "This prescription is no longer awaiting pharmacist review."
            ),
        )

    new_status = decision.decision
    responded_at = datetime.now(timezone.utc)

    substitution_request.status = new_status
    substitution_request.responded_at = responded_at

    db.add(
        AuditLog(
            actor_id=current_user.id,
            action=f"generic_substitution.customer_{new_status}",
            entity_type="generic_substitution_request",
            entity_id=substitution_request.id,
            details={
                "prescription_id": substitution_request.prescription_id,
                "original_medicine_id": (
                    substitution_request.original_medicine_id
                ),
                "proposed_medicine_id": (
                    substitution_request.proposed_medicine_id
                ),
                "decision": new_status,
            },
        )
    )

    try:
        db.commit()
        db.refresh(substitution_request)

    except Exception:
        db.rollback()
        logger.exception(
            "Failed to save customer substitution decision."
        )
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unable to save your substitution decision.",
        )

    return GenericSubstitutionDecisionResponse(
        id=substitution_request.id,
        prescription_id=substitution_request.prescription_id,
        original_medicine_id=substitution_request.original_medicine_id,
        proposed_medicine_id=substitution_request.proposed_medicine_id,
        status=substitution_request.status,
        responded_at=substitution_request.responded_at,
    )
