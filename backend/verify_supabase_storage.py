from io import BytesIO
from uuid import uuid4

from pypdf import PdfWriter

from app.services.prescription_storage import (
    store_prescription_file,
    download_prescription_file,
    delete_prescription_file,
)

# Generate a synthetic one-page PDF
buffer = BytesIO()
writer = PdfWriter()
writer.add_blank_page(width=72, height=72)
writer.write(buffer)
synthetic_pdf = buffer.getvalue()

storage_key = f"prescriptions/mediflow-test-{uuid4().hex}.pdf"

uploaded = False

try:
    store_prescription_file(
        storage_key,
        synthetic_pdf,
        "application/pdf",
    )
    uploaded = True
    print("Synthetic upload: SUCCESS")

    downloaded = download_prescription_file(storage_key)

    assert downloaded == synthetic_pdf
    print("Synthetic download: SUCCESS")
    print("Downloaded content matches: True")

finally:
    if uploaded:
        delete_prescription_file(storage_key)
        print("Synthetic test file cleanup: SUCCESS")