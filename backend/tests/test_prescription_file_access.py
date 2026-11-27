
import pytest
from uuid import uuid4
from app.services import prescription_storage as storage
from sqlalchemy.orm import Session

from app.core.dependencies import get_db
from app.core.security import create_access_token, hash_password
from app.models import Prescription, User

@pytest.fixture(autouse=True)
def use_local_prescription_storage(monkeypatch):
    monkeypatch.setattr(
        storage,
        "_storage_uses_supabase",
        lambda: False,
    )


def create_file_test_data(client, storage_key):
    db_generator = client.app.dependency_overrides[get_db]()
    db = next(db_generator)

    try:
        customer = User(
            full_name="File Test Customer",
            email="file.customer@example.com",
            password_hash=hash_password("CustomerTest#2026"),
            role="customer",
            is_active=True,
        )

        pharmacist = User(
            full_name="File Test Pharmacist",
            email="file.pharmacist@example.com",
            password_hash=hash_password("PharmacistTest#2026"),
            role="pharmacist",
            is_active=True,
        )

        db.add_all([customer, pharmacist])
        db.flush()

        prescription = Prescription(
            customer_id=customer.id,
            file_object_key=storage_key,
            original_filename="synthetic-prescription.pdf",
            mime_type="application/pdf",
            status="uploaded",
            ai_extraction_json={
                "medicines": [],
                "needs_manual_review": True,
            },
        )

        db.add(prescription)
        db.commit()

        return {
            "prescription_id": prescription.id,
            "customer_token": create_access_token(customer.id),
            "pharmacist_token": create_access_token(pharmacist.id),
        }

    finally:
        db.close()
        db_generator.close()


def test_pharmacist_can_view_prescription_pdf(client, tmp_path, monkeypatch):
    import app.api.v1.pharmacist as pharmacist_router

    file_id = uuid4().hex
    storage_key = f"prescriptions/{file_id}.pdf"
    file_content = b"%PDF-1.4\nSynthetic prescription test file\n%%EOF"

    (tmp_path / f"{file_id}.pdf").write_bytes(file_content)
    monkeypatch.setattr(pharmacist_router, "STORAGE_DIR", tmp_path)

    data = create_file_test_data(client, storage_key)

    response = client.get(
        f"/api/v1/pharmacist/prescriptions/{data['prescription_id']}/file",
        headers={
            "Authorization": f"Bearer {data['pharmacist_token']}"
        },
    )

    assert response.status_code == 200
    assert response.content == file_content
    assert response.headers["content-type"] == "application/pdf"
    assert "inline" in response.headers["content-disposition"]
    assert response.headers["x-content-type-options"] == "nosniff"
    assert response.headers["cache-control"] == "private, no-store"


def test_customer_cannot_view_prescription_file(client, tmp_path, monkeypatch):
    import app.api.v1.pharmacist as pharmacist_router

    file_id = uuid4().hex
    storage_key = f"prescriptions/{file_id}.pdf"

    (tmp_path / f"{file_id}.pdf").write_bytes(b"%PDF-1.4\nTest\n")
    monkeypatch.setattr(pharmacist_router, "STORAGE_DIR", tmp_path)

    data = create_file_test_data(client, storage_key)

    response = client.get(
        f"/api/v1/pharmacist/prescriptions/{data['prescription_id']}/file",
        headers={
            "Authorization": f"Bearer {data['customer_token']}"
        },
    )

    assert response.status_code == 403


def test_unauthenticated_user_cannot_view_prescription_file(client):
    response = client.get(
        "/api/v1/pharmacist/prescriptions/1/file"
    )

    assert response.status_code == 401


def test_missing_prescription_returns_404(client):
    data = create_file_test_data(
        client,
        f"prescriptions/{uuid4().hex}.pdf",
    )

    response = client.get(
        "/api/v1/pharmacist/prescriptions/999999/file",
        headers={
            "Authorization": f"Bearer {data['pharmacist_token']}"
        },
    )

    assert response.status_code == 404


def test_missing_prescription_file_returns_404(
    client, tmp_path, monkeypatch
):
    import app.api.v1.pharmacist as pharmacist_router

    file_id = uuid4().hex
    storage_key = f"prescriptions/{file_id}.pdf"

    monkeypatch.setattr(pharmacist_router, "STORAGE_DIR", tmp_path)

    data = create_file_test_data(client, storage_key)

    response = client.get(
        f"/api/v1/pharmacist/prescriptions/{data['prescription_id']}/file",
        headers={
            "Authorization": f"Bearer {data['pharmacist_token']}"
        },
    )

    assert response.status_code == 404


def test_malformed_storage_key_returns_404(client, tmp_path, monkeypatch):
    import app.api.v1.pharmacist as pharmacist_router

    monkeypatch.setattr(pharmacist_router, "STORAGE_DIR", tmp_path)

    data = create_file_test_data(
        client,
        "prescriptions/../../outside.pdf",
    )

    response = client.get(
        f"/api/v1/pharmacist/prescriptions/{data['prescription_id']}/file",
        headers={
            "Authorization": f"Bearer {data['pharmacist_token']}"
        },
    )

    assert response.status_code == 404


def test_storage_key_with_unexpected_extension_returns_404(
    client, tmp_path, monkeypatch
):
    import app.api.v1.pharmacist as pharmacist_router

    monkeypatch.setattr(pharmacist_router, "STORAGE_DIR", tmp_path)

    data = create_file_test_data(
        client,
        f"prescriptions/{uuid4().hex}.exe",
    )

    response = client.get(
        f"/api/v1/pharmacist/prescriptions/{data['prescription_id']}/file",
        headers={
            "Authorization": f"Bearer {data['pharmacist_token']}"
        },
    )

    assert response.status_code == 404


def test_admin_cannot_view_prescription_file(client, tmp_path, monkeypatch):
    import app.api.v1.pharmacist as pharmacist_router

    file_id = uuid4().hex
    storage_key = f"prescriptions/{file_id}.pdf"
    (tmp_path / f"{file_id}.pdf").write_bytes(b"%PDF-1.4\nTest\n")
    monkeypatch.setattr(pharmacist_router, "STORAGE_DIR", tmp_path)

    data = create_file_test_data(client, storage_key)

    db_generator = client.app.dependency_overrides[get_db]()
    db = next(db_generator)
    try:
        admin = User(
            full_name="File Test Admin",
            email="file.admin@example.com",
            password_hash=hash_password("AdminTest#2026"),
            role="admin",
            is_active=True,
        )
        db.add(admin)
        db.commit()
        admin_token = create_access_token(admin.id)
    finally:
        db.close()
        db_generator.close()

    response = client.get(
        f"/api/v1/pharmacist/prescriptions/{data['prescription_id']}/file",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert response.status_code == 403
