"""
Validation of evidence files attached to community reports.

Uploaded files are untrusted. We never rely on the file name or on the
content type the browser claims. Instead we look at the file's actual
bytes, accept only PNG, JPEG and PDF, and store each file under a random
name with an extension that WE choose from what we detected.
"""

import os
import re
import uuid
from dataclasses import dataclass

from django.conf import settings
from PIL import Image
from rest_framework import serializers

MAX_FILES_PER_REPORT = 3
MAX_IMAGE_PIXELS = 25_000_000

PNG_SIGNATURE = b"\x89PNG\r\n\x1a\n"
JPEG_SIGNATURE = b"\xff\xd8\xff"
PDF_SIGNATURE = b"%PDF-"

# detected content type -> (extension we store it with, Pillow format name)
FILE_TYPES = {
    "image/png": (".png", "PNG"),
    "image/jpeg": (".jpg", "JPEG"),
    "application/pdf": (".pdf", None),
}


@dataclass
class CheckedEvidence:
    """An uploaded file that passed every check."""

    file: object
    content_type: str
    extension: str
    original_name: str
    size: int

    def new_stored_name(self):
        return f"{uuid.uuid4().hex}{self.extension}"


def clean_original_name(name):
    """A safe version of the uploader's file name, for display only."""
    base = os.path.basename((name or "").replace("\\", "/"))
    base = re.sub(r"[^\w.\- ]", "_", base).strip(" .")
    return base[:100] or "evidence"


def detect_type(header):
    if header.startswith(PNG_SIGNATURE):
        return "image/png"
    if header.startswith(JPEG_SIGNATURE):
        return "image/jpeg"
    if header.startswith(PDF_SIGNATURE):
        return "application/pdf"
    return None


def _verify_image(upload, pillow_format):
    try:
        image = Image.open(upload)
        width, height = image.size
        if width * height > MAX_IMAGE_PIXELS:
            raise serializers.ValidationError(
                "This image is too large. Please upload a smaller screenshot."
            )
        if image.format != pillow_format:
            raise serializers.ValidationError("The file content does not match its type.")
        image.verify()
    except serializers.ValidationError:
        raise
    except Exception:
        # Any failure while parsing an untrusted image means "not a valid image"
        raise serializers.ValidationError(
            "This image file is damaged or is not a valid image."
        )
    finally:
        upload.seek(0)


def inspect_evidence(upload):
    """Check one uploaded file. Returns CheckedEvidence or raises ValidationError."""
    max_mb = settings.MAX_UPLOAD_SIZE_MB
    if upload.size > max_mb * 1024 * 1024:
        raise serializers.ValidationError(f"Each file must be {max_mb} MB or smaller.")

    upload.seek(0)
    header = upload.read(16)
    upload.seek(0)

    content_type = detect_type(header)
    if content_type is None:
        raise serializers.ValidationError("Only JPG, PNG and PDF files are accepted.")

    extension, pillow_format = FILE_TYPES[content_type]
    if pillow_format:
        _verify_image(upload, pillow_format)

    return CheckedEvidence(
        file=upload,
        content_type=content_type,
        extension=extension,
        original_name=clean_original_name(upload.name),
        size=upload.size,
    )