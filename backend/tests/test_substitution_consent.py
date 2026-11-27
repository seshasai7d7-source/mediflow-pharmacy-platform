from sqlalchemy import select

from app.core.dependencies import get_db
from app.core.security import create_access_token, hash_password
from app.models import (
    AuditLog,
    GenericSubstitutionRequest,
    Medicine,
    Prescription,
    PrescriptionItem,
    User,
)


def create_consent_test_data(client):
    db_generator = client.app.dependency_overrides[get_db]()
    db = next(db_generator)

    try:
        customer = User(
            full_name="Consent Test Customer",
            email="consent.customer@example.com",
            password_hash=hash_password("CustomerTest#2026"),
            role="customer",
            is_active=True,
        )
        other_customer = User(
            full_name="Other Consent Customer",
            email="consent.other@example.com",
            password_hash=hash_password("OtherCustomer#2026"),
            role="customer",
            is_active=True,
        )
        pharmacist = User(
            full_name="Consent Test Pharmacist",
            email="consent.pharmacist@example.com",
            password_hash=hash_password("PharmacistTest#2026"),
            role="pharmacist",
            is_active=True,
        )

        original = Medicine(
            name="Consent Original Medicine",
            strength="250 mg",
            dosage_form="Tablet",
            schedule_category="H",
            requires_prescription=True,
            is_active=True,
        )
        proposed = Medicine(
            name="Consent Proposed Medicine",
            strength="250 mg",
            dosage_form="Tablet",
            schedule_category="H",
            requires_prescription=True,
            is_active=True,
        )

        db.add_all([
            customer,
            other_customer,
            pharmacist,
            original,
            proposed,
        ])
        db.flush()

        prescription = Prescription(
            customer_id=customer.id,
            file_object_key="prescriptions/consent-test.pdf",
            original_filename="consent-test.pdf",
            mime_type="application/pdf",
            status="uploaded",
            ai_extraction_json={
                "medicines": [],
                "needs_manual_review": True,
            },
        )
        other_prescription = Prescription(
            customer_id=customer.id,
            file_object_key="prescriptions/consent-test-2.pdf",
            original_filename="consent-test-2.pdf",
            mime_type="application/pdf",
            status="uploaded",
            ai_extraction_json={
                "medicines": [],
                "needs_manual_review": True,
            },
        )

        db.add_all([prescription, other_prescription])
        db.commit()

        return {
            "customer_token": create_access_token(customer.id),
            "other_customer_token": create_access_token(other_customer.id),
            "pharmacist_token": create_access_token(pharmacist.id),
            "prescription_id": prescription.id,
            "other_prescription_id": other_prescription.id,
            "original_medicine_id": original.id,
            "proposed_medicine_id": proposed.id,
        }

    finally:
        db.close()
        db_generator.close()


def create_proposal(client, data):
    return client.post(
        f"/api/v1/pharmacist/prescriptions/{data['prescription_id']}/substitution-requests",
        headers={
            "Authorization": f"Bearer {data['pharmacist_token']}"
        },
        json={
            "original_medicine_id": data["original_medicine_id"],
            "proposed_medicine_id": data["proposed_medicine_id"],
        },
    )


def decide_request(client, data, request_id, decision, token=None):
    return client.post(
        f"/api/v1/prescriptions/substitution-requests/{request_id}/decision",
        headers={
            "Authorization": f"Bearer {token or data['customer_token']}"
        },
        json={"decision": decision},
    )


def review_payload(medicine_id, substitution_request_id=None):
    medicine = {
        "medicine_id": medicine_id,
        "dosage": "Test dosage",
        "quantity": 5,
    }

    if substitution_request_id is not None:
        medicine["substitution_request_id"] = substitution_request_id

    return {
        "decision": "approved",
        "medicines": [medicine],
    }


def pharmacist_review(client, data, payload, prescription_id=None):
    target_id = prescription_id or data["prescription_id"]

    return client.post(
        f"/api/v1/pharmacist/prescriptions/{target_id}/review",
        headers={
            "Authorization": f"Bearer {data['pharmacist_token']}"
        },
        json=payload,
    )


def test_pending_substitution_request_blocks_prescription_approval(client):
    data = create_consent_test_data(client)

    proposal = create_proposal(client, data)
    assert proposal.status_code == 201

    response = pharmacist_review(
        client,
        data,
        review_payload(data["original_medicine_id"]),
    )

    assert response.status_code == 409
    assert "customer decision" in response.json()["detail"]


def test_declined_substitute_cannot_bypass_consent(client):
    data = create_consent_test_data(client)

    proposal = create_proposal(client, data)
    assert proposal.status_code == 201
    request_id = proposal.json()["id"]

    decision = decide_request(
        client, data, request_id, "declined"
    )
    assert decision.status_code == 200
    assert decision.json()["status"] == "declined"

    response = pharmacist_review(
        client,
        data,
        review_payload(data["proposed_medicine_id"]),
    )

    assert response.status_code == 409
    assert "previously proposed as a substitute" in response.json()["detail"]


def test_approved_consent_allows_exact_proposed_medicine(client):
    data = create_consent_test_data(client)

    proposal = create_proposal(client, data)
    assert proposal.status_code == 201
    request_id = proposal.json()["id"]

    decision = decide_request(
        client, data, request_id, "approved"
    )
    assert decision.status_code == 200
    assert decision.json()["status"] == "approved"
    assert decision.json()["responded_at"] is not None

    response = pharmacist_review(
        client,
        data,
        review_payload(
            data["proposed_medicine_id"],
            substitution_request_id=request_id,
        ),
    )

    assert response.status_code == 200
    assert response.json()["status"] == "approved"

    db_generator = client.app.dependency_overrides[get_db]()
    db = next(db_generator)
    try:
        item = db.scalar(
            select(PrescriptionItem).where(
                PrescriptionItem.prescription_id == data["prescription_id"]
            )
        )
        assert item is not None
        assert item.medicine_id == data["proposed_medicine_id"]
        assert item.generic_substitution is True
        assert item.customer_consent is True
        assert item.substitution_request_id == request_id

        audit = db.scalar(
            select(AuditLog).where(
                AuditLog.entity_type == "generic_substitution_request",
                AuditLog.entity_id == request_id,
                AuditLog.action == "generic_substitution.customer_approved",
            )
        )
        assert audit is not None
        assert audit.actor_id is not None
    finally:
        db.close()
        db_generator.close()


def test_approved_request_cannot_be_used_for_another_medicine(client):
    data = create_consent_test_data(client)

    proposal = create_proposal(client, data)
    assert proposal.status_code == 201
    request_id = proposal.json()["id"]

    decision = decide_request(
        client, data, request_id, "approved"
    )
    assert decision.status_code == 200

    response = pharmacist_review(
        client,
        data,
        review_payload(
            data["original_medicine_id"],
            substitution_request_id=request_id,
        ),
    )

    assert response.status_code == 400
    assert "does not match" in response.json()["detail"]


def test_substitution_request_cannot_be_reused_for_another_prescription(client):
    data = create_consent_test_data(client)

    proposal = create_proposal(client, data)
    assert proposal.status_code == 201
    request_id = proposal.json()["id"]

    decision = decide_request(
        client, data, request_id, "approved"
    )
    assert decision.status_code == 200

    response = pharmacist_review(
        client,
        data,
        review_payload(
            data["proposed_medicine_id"],
            substitution_request_id=request_id,
        ),
        prescription_id=data["other_prescription_id"],
    )

    assert response.status_code == 400
    assert "does not match" in response.json()["detail"]


def test_legacy_customer_consent_boolean_cannot_approve_substitution(client):
    data = create_consent_test_data(client)

    payload = {
        "decision": "approved",
        "medicines": [
            {
                "medicine_id": data["proposed_medicine_id"],
                "dosage": "Test dosage",
                "quantity": 5,
                "generic_substitution": True,
                "customer_consent": True,
            }
        ],
    }

    response = pharmacist_review(client, data, payload)

    assert response.status_code == 422


def test_another_customer_cannot_decide_substitution_request(client):
    data = create_consent_test_data(client)

    proposal = create_proposal(client, data)
    assert proposal.status_code == 201
    request_id = proposal.json()["id"]

    response = decide_request(
        client,
        data,
        request_id,
        "approved",
        token=data["other_customer_token"],
    )

    assert response.status_code == 404


def test_customer_cannot_decide_substitution_request_twice(client):
    data = create_consent_test_data(client)

    proposal = create_proposal(client, data)
    assert proposal.status_code == 201
    request_id = proposal.json()["id"]

    first = decide_request(
        client, data, request_id, "approved"
    )
    assert first.status_code == 200

    second = decide_request(
        client, data, request_id, "declined"
    )
    assert second.status_code == 409

    db_generator = client.app.dependency_overrides[get_db]()
    db = next(db_generator)
    try:
        request = db.get(GenericSubstitutionRequest, request_id)
        assert request.status == "approved"
        assert request.responded_at is not None
    finally:
        db.close()
        db_generator.close()


def test_customer_cannot_view_another_customers_substitution_requests(client):
    data = create_consent_test_data(client)

    proposal = create_proposal(client, data)
    assert proposal.status_code == 201

    own_response = client.get(
        "/api/v1/prescriptions/substitution-requests",
        headers={"Authorization": f"Bearer {data['customer_token']}"},
    )
    assert own_response.status_code == 200
    assert len(own_response.json()) == 1
    assert own_response.json()[0]["original_medicine_name"] == "Consent Original Medicine"
    assert own_response.json()[0]["proposed_medicine_name"] == "Consent Proposed Medicine"

    other_response = client.get(
        "/api/v1/prescriptions/substitution-requests",
        headers={"Authorization": f"Bearer {data['other_customer_token']}"},
    )
    assert other_response.status_code == 200
    assert other_response.json() == []


def test_declined_request_id_cannot_be_used_in_pharmacist_review(client):
    data = create_consent_test_data(client)

    proposal = create_proposal(client, data)
    assert proposal.status_code == 201
    request_id = proposal.json()["id"]

    decision = decide_request(client, data, request_id, "declined")
    assert decision.status_code == 200

    response = pharmacist_review(
        client,
        data,
        review_payload(
            data["proposed_medicine_id"],
            substitution_request_id=request_id,
        ),
    )
    assert response.status_code == 409
    assert "Customer approval is required" in response.json()["detail"]
