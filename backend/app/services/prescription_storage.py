
import logging
from functools import lru_cache
from io import BytesIO
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import quote
from urllib.request import Request, urlopen
from uuid import uuid4

from fastapi import HTTPException, UploadFile, status
from fastapi.concurrency import run_in_threadpool
from PIL import Image, UnidentifiedImageError
from pypdf import PdfReader

from app.core.config import get_settings

logger = logging.getLogger(__name__)

STORAGE_DIR = Path(__file__).resolve().parents[2] / "storage" / "prescriptions"

MAX_FILE_SIZE = 10 * 1024 * 1024

ALLOWED_EXTENSIONS = {".pdf", ".jpg", ".jpeg", ".png"}

CONTENT_TYPES = {
    ".pdf": "application/pdf",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
}

STORAGE_TIMEOUT_SECONDS = 30


def _storage_uses_supabase() -> bool:
    settings = get_settings()

    if settings.supabase_is_configured:
        return True

    if settings.app_env.strip().lower() == "production":
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Prescription storage is not configured.",
        )

    return False


@lru_cache(maxsize=1)
def _supabase_headers() -> dict[str, str]:
    settings = get_settings()

    if not settings.supabase_is_configured:
        raise RuntimeError(
            "Supabase storage configuration is incomplete."
        )

    key = settings.supabase_service_role_key

    return {
        "apikey": key,
        "Authorization": f"Bearer {key}",
    }


def _supabase_object_url(storage_key: str) -> str:
    settings = get_settings()

    if not settings.supabase_is_configured:
        raise RuntimeError(
            "Supabase storage configuration is incomplete."
        )

    bucket = quote(settings.supabase_bucket_name, safe="")
    key = quote(storage_key, safe="/")

    return f"{settings.supabase_storage_url}/{bucket}/{key}"


def _supabase_request(
    method: str,
    storage_key: str,
    body: bytes | None = None,
    content_type: str | None = None,
) -> bytes:
    headers = dict(_supabase_headers())

    if content_type:
        headers["Content-Type"] = content_type

    request = Request(
        url=_supabase_object_url(storage_key),
        data=body,
        headers=headers,
        method=method,
    )

    with urlopen(
        request,
        timeout=STORAGE_TIMEOUT_SECONDS,
    ) as response:
        return response.read()


def _validated_local_path(
    storage_key: str,
    storage_dir: Path | None = None,
) -> Path:
    if (
        not isinstance(storage_key, str)
        or not storage_key.startswith("prescriptions/")
        or "/" in storage_key[len("prescriptions/"):]
        or "\\" in storage_key
    ):
        raise FileNotFoundError("Prescription file not found.")

    base_dir = Path(storage_dir or STORAGE_DIR).resolve()
    file_path = (base_dir / storage_key.split("/", 1)[1]).resolve()

    try:
        file_path.relative_to(base_dir)
    except ValueError:
        raise FileNotFoundError("Prescription file not found.")

    return file_path


def store_prescription_file(
    storage_key: str,
    file_bytes: bytes,
    content_type: str,
    storage_dir: Path | None = None,
) -> None:
    if _storage_uses_supabase():
        try:
            _supabase_request(
                method="POST",
                storage_key=storage_key,
                body=file_bytes,
                content_type=content_type,
            )
        except Exception as exc:
            logger.exception(
                "Failed to upload prescription to Supabase Storage."
            )
            raise RuntimeError(
                "Prescription storage upload failed."
            ) from exc

        return

    file_path = _validated_local_path(storage_key, storage_dir)
    file_path.parent.mkdir(parents=True, exist_ok=True)
    file_path.write_bytes(file_bytes)


def delete_prescription_file(
    storage_key: str,
    storage_dir: Path | None = None,
) -> None:
    if _storage_uses_supabase():
        try:
            _supabase_request(
                method="DELETE",
                storage_key=storage_key,
            )
        except HTTPError as exc:
            if exc.code == 404:
                return

            logger.exception(
                "Failed to delete prescription from Supabase Storage."
            )
            raise RuntimeError(
                "Prescription storage cleanup failed."
            ) from exc
        except Exception as exc:
            logger.exception(
                "Failed to delete prescription from Supabase Storage."
            )
            raise RuntimeError(
                "Prescription storage cleanup failed."
            ) from exc

        return

    file_path = _validated_local_path(storage_key, storage_dir)
    file_path.unlink(missing_ok=True)


def download_prescription_file(
    storage_key: str,
    storage_dir: Path | None = None,
) -> bytes:
    if _storage_uses_supabase():
        try:
            return _supabase_request(
                method="GET",
                storage_key=storage_key,
            )

        except HTTPError as exc:
            if exc.code == 404:
                raise FileNotFoundError(
                    "Prescription file not found."
                ) from exc

            logger.exception(
                "Failed to download prescription from Supabase Storage."
            )
            raise RuntimeError(
                "Prescription storage download failed."
            ) from exc

        except (URLError, TimeoutError, OSError) as exc:
            logger.exception(
                "Supabase Storage is unavailable."
            )
            raise RuntimeError(
                "Prescription storage download failed."
            ) from exc

        except Exception as exc:
            logger.exception(
                "Failed to download prescription from Supabase Storage."
            )
            raise RuntimeError(
                "Prescription storage download failed."
            ) from exc

    file_path = _validated_local_path(storage_key, storage_dir)

    if not file_path.is_file():
        raise FileNotFoundError("Prescription file not found.")

    return file_path.read_bytes()


def validate_file_content(file_bytes: bytes, extension: str) -> None:
    if extension == ".pdf":
        if not file_bytes.startswith(b"%PDF-"):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid PDF file.",
            )

        try:
            reader = PdfReader(BytesIO(file_bytes), strict=True)

            if reader.is_encrypted:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Password-protected PDFs are not supported.",
                )

            page_count = len(reader.pages)

            if page_count < 1 or page_count > 20:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="PDF must contain between 1 and 20 pages.",
                )

        except HTTPException:
            raise

        except Exception as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Unable to read the uploaded PDF.",
            ) from exc

        return

    expected_format = {
        ".jpg": "JPEG",
        ".jpeg": "JPEG",
        ".png": "PNG",
    }.get(extension)

    try:
        with Image.open(BytesIO(file_bytes)) as image:
            if image.format != expected_format:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Image format does not match its extension.",
                )

            image.verify()

    except HTTPException:
        raise

    except (UnidentifiedImageError, OSError, ValueError) as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or corrupted image file.",
        ) from exc


async def save_prescription_file(
    file: UploadFile,
) -> tuple[str, bytes]:
    filename = file.filename or ""
    extension = Path(filename).suffix.lower()

    if not filename or extension not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only PDF, JPG, JPEG, and PNG files are allowed.",
        )

    expected_content_type = CONTENT_TYPES[extension]

    if file.content_type != expected_content_type:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported file content type.",
        )

    file_bytes = await file.read(MAX_FILE_SIZE + 1)

    if not file_bytes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file is empty.",
        )

    if len(file_bytes) > MAX_FILE_SIZE:
        raise HTTPException(
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
            detail="File size must not exceed 10 MB.",
        )

    validate_file_content(file_bytes, extension)

    stored_filename = f"{uuid4().hex}{extension}"
    storage_key = f"prescriptions/{stored_filename}"

    try:
        await run_in_threadpool(
            store_prescription_file,
            storage_key,
            file_bytes,
            expected_content_type,
        )

    except HTTPException:
        raise

    except Exception as exc:
        logger.exception(
            "Prescription file could not be stored."
        )
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Prescription storage is temporarily unavailable.",
        ) from exc

    return storage_key, file_bytes
