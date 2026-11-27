
from io import BytesIO
from types import SimpleNamespace
from urllib.error import HTTPError
from urllib.request import Request

import pytest

from app.services import prescription_storage as storage


@pytest.fixture
def supabase_settings(monkeypatch):
    settings = SimpleNamespace(
        supabase_is_configured=True,
        supabase_url="https://example.supabase.co",
        supabase_service_role_key="test-service-role-key",
        supabase_bucket_name="mediflow-prescriptions",
        supabase_storage_url=(
            "https://example.supabase.co/storage/v1/object"
        ),
        app_env="production",
    )

    monkeypatch.setattr(
        storage,
        "get_settings",
        lambda: settings,
    )
    storage._supabase_headers.cache_clear()

    yield settings

    storage._supabase_headers.cache_clear()


class FakeResponse:
    def __init__(self, content=b""):
        self.content = content

    def read(self):
        return self.content

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc_value, traceback):
        return False


def make_http_error(code):
    return HTTPError(
        url="https://example.supabase.co/storage/v1/object",
        code=code,
        msg="Storage error",
        hdrs=None,
        fp=BytesIO(b""),
    )


def test_supabase_headers_use_service_role_key(supabase_settings):
    headers = storage._supabase_headers()

    assert headers["apikey"] == "test-service-role-key"
    assert headers["Authorization"] == (
        "Bearer test-service-role-key"
    )


def test_supabase_object_url_encodes_bucket_and_key(
    supabase_settings,
):
    url = storage._supabase_object_url(
        "prescriptions/test-file.pdf"
    )

    assert url == (
        "https://example.supabase.co/storage/v1/object/"
        "mediflow-prescriptions/prescriptions/test-file.pdf"
    )


def test_upload_sends_post_request(
    monkeypatch,
    supabase_settings,
):
    captured = {}

    def fake_urlopen(request, timeout):
        captured["request"] = request
        captured["timeout"] = timeout
        return FakeResponse()

    monkeypatch.setattr(storage, "urlopen", fake_urlopen)

    content = b"%PDF-test-content"

    storage.store_prescription_file(
        "prescriptions/test.pdf",
        content,
        "application/pdf",
    )

    request = captured["request"]

    assert isinstance(request, Request)
    assert request.get_method() == "POST"
    assert request.data == content
    assert request.get_header("Content-type") == "application/pdf"
    assert captured["timeout"] == storage.STORAGE_TIMEOUT_SECONDS


def test_download_returns_supabase_file_bytes(
    monkeypatch,
    supabase_settings,
):
    expected = b"%PDF-test-content"

    def fake_urlopen(request, timeout):
        assert request.get_method() == "GET"
        return FakeResponse(expected)

    monkeypatch.setattr(storage, "urlopen", fake_urlopen)

    result = storage.download_prescription_file(
        "prescriptions/test.pdf"
    )

    assert result == expected


def test_delete_sends_delete_request(
    monkeypatch,
    supabase_settings,
):
    captured = {}

    def fake_urlopen(request, timeout):
        captured["method"] = request.get_method()
        return FakeResponse()

    monkeypatch.setattr(storage, "urlopen", fake_urlopen)

    storage.delete_prescription_file(
        "prescriptions/test.pdf"
    )

    assert captured["method"] == "DELETE"


def test_download_missing_object_raises_file_not_found(
    monkeypatch,
    supabase_settings,
):
    def fake_urlopen(request, timeout):
        raise make_http_error(404)

    monkeypatch.setattr(storage, "urlopen", fake_urlopen)

    with pytest.raises(
        FileNotFoundError,
        match="Prescription file not found",
    ):
        storage.download_prescription_file(
            "prescriptions/missing.pdf"
        )


def test_delete_missing_object_is_idempotent(
    monkeypatch,
    supabase_settings,
):
    def fake_urlopen(request, timeout):
        raise make_http_error(404)

    monkeypatch.setattr(storage, "urlopen", fake_urlopen)

    # Deleting an already-missing object should not fail.
    storage.delete_prescription_file(
        "prescriptions/missing.pdf"
    )


def test_upload_failure_raises_runtime_error(
    monkeypatch,
    supabase_settings,
):
    def fake_urlopen(request, timeout):
        raise make_http_error(500)

    monkeypatch.setattr(storage, "urlopen", fake_urlopen)

    with pytest.raises(
        RuntimeError,
        match="Prescription storage upload failed",
    ):
        storage.store_prescription_file(
            "prescriptions/test.pdf",
            b"%PDF-test-content",
            "application/pdf",
        )


def test_download_server_error_raises_runtime_error(
    monkeypatch,
    supabase_settings,
):
    def fake_urlopen(request, timeout):
        raise make_http_error(500)

    monkeypatch.setattr(storage, "urlopen", fake_urlopen)

    with pytest.raises(
        RuntimeError,
        match="Prescription storage download failed",
    ):
        storage.download_prescription_file(
            "prescriptions/test.pdf"
        )


def test_delete_server_error_raises_runtime_error(
    monkeypatch,
    supabase_settings,
):
    def fake_urlopen(request, timeout):
        raise make_http_error(500)

    monkeypatch.setattr(storage, "urlopen", fake_urlopen)

    with pytest.raises(
        RuntimeError,
        match="Prescription storage cleanup failed",
    ):
        storage.delete_prescription_file(
            "prescriptions/test.pdf"
        )
