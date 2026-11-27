
import logging
import re
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import Response
from sqlalchemy import select
from sqlalchemy.orm import Session, aliased
from starlette.concurrency import run_in_threadpool

from app.core.dependencies import require_roles
from app.db.database import get_db
from app.models import (
    AuditLog,
    GenericSubstitutionRequest,
    Medicine,
    Prescription,
    PrescriptionItem,
    User,
)
from app.services.prescription_storage import (
    STORAGE_DIR,
    download_prescription_file,
)

from app.schemas.pharmacist import (
    GenericSubstitutionProposalRequest,
    GenericSubstitutionRequestResponse,
    PrescriptionQueueItem,
    PrescriptionDetailWithItemsResponse,
    PrescriptionReviewRequest,
    PrescriptionReviewResponse,
)

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/pharmacist", tags=["Pharmacist"])


def build_substitution_response(
    request: GenericSubstitutionRequest,
    original_name: str,
    proposed_name: str,
) -> GenericSubstitutionRequestResponse:
    return GenericSubstitutionRequestResponse(
        id=request.id,
        prescription_id=request.prescription_id,
        customer_id=request.customer_id,
        pharmacist_id=request.pharmacist_id,
        original_medicine_id=request.original_medicine_id,
        original_medicine_name=original_name,
        proposed_medicine_id=request.proposed_medicine_id,
        proposed_medicine_name=proposed_name,
        status=request.status,
        created_at=request.created_at,
        responded_at=request.responded_at,
    )


@router.get("/medicines")
def get_active_medicines(
    current_user: User = Depends(require_roles("pharmacist")),
    db: Session = Depends(get_db),
):
    medicines = db.scalars(
        select(Medicine)
        .where(Medicine.is_active.is_(True))
        .order_by(Medicine.name.asc())
    ).all()

    return [
        {
            "id": medicine.id,
            "name": medicine.name,
            "generic_name": medicine.generic_name,
            "brand_name": medicine.brand_name,
            "strength": medicine.strength,
            "dosage_form": medicine.dosage_form,
            "schedule_category": medicine.schedule_category,
            "requires_prescription": medicine.requires_prescription,
        }
        for medicine in medicines
    ]


@router.get(
    "/prescriptions/queue",
    response_model=list[PrescriptionQueueItem],
)
def get_prescription_queue(
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    current_user: User = Depends(require_roles("pharmacist")),
    db: Session = Depends(get_db),
):
    statement = (
        select(Prescription, User.full_name, User.email)
        .join(User, Prescription.customer_id == User.id)
        .where(Prescription.status == "uploaded")
        .order_by(Prescription.created_at.asc())
        .offset(offset)
        .limit(limit)
    )

    results = db.execute(statement).all()

    return [
        PrescriptionQueueItem(
            id=prescription.id,
            customer_id=prescription.customer_id,
            customer_name=customer_name,
            customer_email=customer_email,
            original_filename=prescription.original_filename,
            mime_type=prescription.mime_type,
            status=prescription.status,
            ai_extraction_json=prescription.ai_extraction_json,
            created_at=prescription.created_at,
        )
        for prescription, customer_name, customer_email in results
    ]


@router.get(
    "/prescriptions/{prescription_id}",
    response_model=PrescriptionDetailWithItemsResponse,
)
def get_prescription_details(
    prescription_id: int,
    current_user: User = Depends(require_roles("pharmacist")),
    db: Session = Depends(get_db),
):
    prescription = db.get(Prescription, prescription_id)

    if prescription is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Prescription not found.",
        )

    customer = db.get(User, prescription.customer_id)

    items = db.scalars(
        select(PrescriptionItem).where(
            PrescriptionItem.prescription_id == prescription_id
        )
    ).all()

    return PrescriptionDetailWithItemsResponse(
        id=prescription.id,
        customer_id=prescription.customer_id,
        customer_name=customer.full_name,
        customer_email=customer.email,
        original_filename=prescription.original_filename,
        mime_type=prescription.mime_type,
        status=prescription.status,
        ai_extraction_json=prescription.ai_extraction_json,
        rejection_reason=prescription.rejection_reason,
        created_at=prescription.created_at,
        items=[
            {
                "id": item.id,
                "medicine_id": item.medicine_id,
                "extracted_name": item.extracted_name,
                "dosage": item.dosage,
                "quantity": item.quantity,
                "pharmacist_approved": item.pharmacist_approved,
                "generic_substitution": item.generic_substitution,
                "customer_consent": item.customer_consent,
            }
            for item in items
        ],
    )


@router.get("/prescriptions/{prescription_id}/file")
async def view_prescription_file(
    prescription_id: int,
    current_user: User = Depends(require_roles("pharmacist")),
    db: Session = Depends(get_db),
):
    prescription = db.get(Prescription, prescription_id)

    if prescription is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Prescription file not found.",
        )

    storage_key = prescription.file_object_key

    match = re.fullmatch(
        r"prescriptions/([0-9a-f]{32})\.(pdf|jpg|jpeg|png)",
        storage_key or "",
    )

    if match is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Prescription file not found.",
        )

    extension = match.group(2)

    trusted_content_types = {
        "pdf": "application/pdf",
        "jpg": "image/jpeg",
        "jpeg": "image/jpeg",
        "png": "image/png",
    }

    try:
        file_bytes = await run_in_threadpool(
            download_prescription_file,
            storage_key,
            STORAGE_DIR,
        )

    except FileNotFoundError:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Prescription file not found.",
        )

    except HTTPException:
        raise

    except Exception as exc:
        logger.exception(
            "Prescription file retrieval failed for prescription %s.",
            prescription_id,
        )
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Prescription storage is temporarily unavailable.",
        ) from exc

    return Response(
        content=file_bytes,
        media_type=trusted_content_types[extension],
        headers={
            "Content-Disposition": (
                f'inline; filename="prescription.{extension}"'
            ),
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "private, no-store",
        },
    )


@router.post(
    "/prescriptions/{prescription_id}/substitution-requests",
    response_model=GenericSubstitutionRequestResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_substitution_request(
    prescription_id: int,
    proposal: GenericSubstitutionProposalRequest,
    current_user: User = Depends(require_roles("pharmacist")),
    db: Session = Depends(get_db),
):
    prescription = db.scalar(
        select(Prescription)
        .where(Prescription.id == prescription_id)
        .with_for_update()
    )

    if prescription is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Prescription not found.",
        )

    if prescription.status != "uploaded":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This prescription is not awaiting review.",
        )

    original_medicine = db.scalar(
        select(Medicine).where(
            Medicine.id == proposal.original_medicine_id,
            Medicine.is_active.is_(True),
        )
    )
    proposed_medicine = db.scalar(
        select(Medicine).where(
            Medicine.id == proposal.proposed_medicine_id,
            Medicine.is_active.is_(True),
        )
    )

    if original_medicine is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="The original medicine is not active or does not exist.",
        )

    if proposed_medicine is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="The proposed medicine is not active or does not exist.",
        )

    prohibited_categories = {"X", "NARCOTIC", "UNKNOWN"}

    if original_medicine.schedule_category in prohibited_categories:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="The original medicine is not eligible for online sale.",
        )

    if proposed_medicine.schedule_category in prohibited_categories:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="The proposed medicine is not eligible for online sale.",
        )

    substitution_request = GenericSubstitutionRequest(
        prescription_id=prescription.id,
        customer_id=prescription.customer_id,
        pharmacist_id=current_user.id,
        original_medicine_id=original_medicine.id,
        proposed_medicine_id=proposed_medicine.id,
        status="pending",
    )

    db.add(substitution_request)

    try:
        db.flush()

        db.add(
            AuditLog(
                actor_id=current_user.id,
                action="generic_substitution.proposed",
                entity_type="generic_substitution_request",
                entity_id=substitution_request.id,
                details={
                    "prescription_id": prescription.id,
                    "customer_id": prescription.customer_id,
                    "original_medicine_id": original_medicine.id,
                    "proposed_medicine_id": proposed_medicine.id,
                },
            )
        )

        db.commit()
        db.refresh(substitution_request)

    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unable to create the substitution request.",
        )

    return build_substitution_response(
        substitution_request,
        original_medicine.name,
        proposed_medicine.name,
    )


@router.get(
    "/prescriptions/{prescription_id}/substitution-requests",
    response_model=list[GenericSubstitutionRequestResponse],
)
def get_prescription_substitution_requests(
    prescription_id: int,
    current_user: User = Depends(require_roles("pharmacist")),
    db: Session = Depends(get_db),
):
    prescription = db.get(Prescription, prescription_id)

    if prescription is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Prescription not found.",
        )

    original_medicine = aliased(Medicine)
    proposed_medicine = aliased(Medicine)

    statement = (
        select(
            GenericSubstitutionRequest,
            original_medicine.name,
            proposed_medicine.name,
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
            GenericSubstitutionRequest.prescription_id == prescription_id
        )
        .order_by(GenericSubstitutionRequest.created_at.desc())
    )

    results = db.execute(statement).all()

    return [
        build_substitution_response(request, original_name, proposed_name)
        for request, original_name, proposed_name in results
    ]


@router.post(
    "/prescriptions/{prescription_id}/review",
    response_model=PrescriptionReviewResponse,
)
def review_prescription(
    prescription_id: int,
    review: PrescriptionReviewRequest,
    current_user: User = Depends(require_roles("pharmacist")),
    db: Session = Depends(get_db),
):
    prescription = db.scalar(
        select(Prescription)
        .where(Prescription.id == prescription_id)
        .with_for_update()
    )

    if prescription is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Prescription not found.",
        )

    if prescription.status != "uploaded":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=(
                "This prescription has already been reviewed "
                "or is not awaiting review."
            ),
        )

    verified_medicines = []

    if review.decision == "approved":
        substitution_ids = [
            item.substitution_request_id
            for item in review.medicines
            if item.substitution_request_id is not None
        ]

        if len(substitution_ids) != len(set(substitution_ids)):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="A substitution request cannot be reused.",
            )

        pending_request = db.scalar(
            select(GenericSubstitutionRequest.id)
            .where(
                GenericSubstitutionRequest.prescription_id
                == prescription.id,
                GenericSubstitutionRequest.status == "pending",
            )
            .limit(1)
        )

        if pending_request is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=(
                    "All substitution requests must receive a customer "
                    "decision before prescription approval."
                ),
            )

        for item in review.medicines:
            medicine = db.scalar(
                select(Medicine).where(
                    Medicine.id == item.medicine_id,
                    Medicine.is_active.is_(True),
                )
            )

            if medicine is None:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=(
                        f"Active medicine with ID {item.medicine_id} "
                        "was not found."
                    ),
                )

            if medicine.schedule_category in {"X", "NARCOTIC"}:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=(
                        f"{medicine.name} cannot be approved for online sale "
                        "because it belongs to a prohibited category."
                    ),
                )

            if medicine.schedule_category == "UNKNOWN":
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=(
                        f"{medicine.name} has an unknown schedule category. "
                        "Classify it before approval."
                    ),
                )

            if item.substitution_request_id is None:
                previous_substitution = db.scalar(
                    select(GenericSubstitutionRequest.id).where(
                        GenericSubstitutionRequest.prescription_id
                        == prescription.id,
                        GenericSubstitutionRequest.proposed_medicine_id
                        == medicine.id,
                    ).limit(1)
                )

                if previous_substitution is not None:
                    raise HTTPException(
                        status_code=status.HTTP_409_CONFLICT,
                        detail=(
                            "This medicine was previously proposed as a "
                            "substitute. A valid approved customer consent "
                            "request is required."
                        ),
                    )

            consent_request = None

            if item.substitution_request_id is not None:
                consent_request = db.scalar(
                    select(GenericSubstitutionRequest)
                    .where(
                        GenericSubstitutionRequest.id
                        == item.substitution_request_id
                    )
                    .with_for_update()
                )

                if consent_request is None:
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail="The substitution request does not exist.",
                    )

                if (
                    consent_request.prescription_id != prescription.id
                    or consent_request.customer_id != prescription.customer_id
                    or consent_request.proposed_medicine_id != medicine.id
                ):
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail=(
                            "The substitution request does not match "
                            "this prescription and selected medicine."
                        ),
                    )

                if (
                    consent_request.status != "approved"
                    or consent_request.responded_at is None
                ):
                    raise HTTPException(
                        status_code=status.HTTP_409_CONFLICT,
                        detail=(
                            "Customer approval is required before "
                            "using this substitute."
                        ),
                    )

            verified_medicines.append(
                (item, medicine, consent_request)
            )

    if review.decision == "approved":
        for item, medicine, consent_request in verified_medicines:
            has_consent = consent_request is not None

            db.add(
                PrescriptionItem(
                    prescription_id=prescription.id,
                    medicine_id=medicine.id,
                    extracted_name=medicine.name,
                    dosage=item.dosage,
                    quantity=item.quantity,
                    pharmacist_approved=True,
                    generic_substitution=has_consent,
                    customer_consent=has_consent,
                    substitution_request_id=(
                        consent_request.id if has_consent else None
                    ),
                )
            )

        prescription.status = "approved"
        prescription.rejection_reason = None

    else:
        prescription.status = "rejected"
        prescription.rejection_reason = review.rejection_reason

    prescription.pharmacist_id = current_user.id
    prescription.reviewed_at = datetime.now(timezone.utc)

    db.add(
        AuditLog(
            actor_id=current_user.id,
            action=f"prescription.{review.decision}",
            entity_type="prescription",
            entity_id=prescription.id,
            details={
                "decision": review.decision,
                "medicine_count": len(verified_medicines),
                "rejection_reason": review.rejection_reason,
                "substitution_request_ids": [
                    consent.id
                    for _, _, consent in verified_medicines
                    if consent is not None
                ],
            },
        )
    )

    try:
        db.commit()
        db.refresh(prescription)

    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unable to save the prescription review.",
        )

    return PrescriptionReviewResponse(
        id=prescription.id,
        status=prescription.status,
        pharmacist_id=prescription.pharmacist_id,
        rejection_reason=prescription.rejection_reason,
        reviewed_at=prescription.reviewed_at,
    )
