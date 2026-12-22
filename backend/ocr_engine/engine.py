"""
OfferShield screenshot text reader (OCR).

Reads the text in a screenshot with Tesseract. The image is processed in
memory only and is never stored.

Safety notes:
- The file must already have passed the content checks in
  community.evidence.inspect_evidence (real PNG/JPEG, size, pixel limit).
- Large images are scaled down so one upload cannot use unlimited memory
  or processing time, and Tesseract runs with a time limit.
- The text that comes out is UNTRUSTED. It is returned as plain data and
  is only ever matched against fixed patterns later.
"""

from __future__ import annotations

import math
import re
from dataclasses import dataclass, field

import pytesseract
from django.conf import settings
from PIL import Image, ImageOps
from pytesseract import Output

MAX_TEXT_LENGTH = 20000  # the same limit as a pasted job description
OCR_TIMEOUT_SECONDS = 30
OCR_LANGUAGE = "eng"
MIN_WIDTH = 800  # smaller images are enlarged 2x so small print can be read
MAX_PIXELS = 4_000_000  # larger images are scaled down (kept small for free hosting)
LOW_CONFIDENCE = 60
SHORT_TEXT_LENGTH = 20

_RESAMPLE = Image.Resampling.LANCZOS
_CONTROL_CHARACTERS = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")


class OcrError(Exception):
    """Reading failed. The message is safe to show to the user."""


class OcrUnavailable(OcrError):
    """Tesseract is not installed or cannot be started."""


class NoTextFound(OcrError):
    """The image was read but contained no text."""


@dataclass
class OcrResult:
    text: str
    character_count: int
    word_count: int
    confidence: int | None
    truncated: bool
    warnings: list = field(default_factory=list)

    def to_dict(self):
        return {
            "text": self.text,
            "character_count": self.character_count,
            "word_count": self.word_count,
            "confidence": self.confidence,
            "truncated": self.truncated,
            "warnings": self.warnings,
        }


def prepare_image(upload):
    """Open the upload and return a grayscale image that is easy for Tesseract."""
    upload.seek(0)
    with Image.open(upload) as opened:
        image = ImageOps.exif_transpose(opened)  # honour the phone's rotation
        image.load()
        if "A" in image.getbands() or "transparency" in image.info:
            # Put transparent images on white, so dark text does not vanish
            rgba = image.convert("RGBA")
            flat = Image.new("RGB", rgba.size, "white")
            flat.paste(rgba, mask=rgba.getchannel("A"))
            image = flat
        gray = image.convert("L")

    width, height = gray.size
    pixels = width * height
    if pixels > MAX_PIXELS:
        factor = math.sqrt(MAX_PIXELS / pixels)
        gray = gray.resize(
            (max(1, int(width * factor)), max(1, int(height * factor))), _RESAMPLE
        )
    elif width < MIN_WIDTH and pixels * 4 <= MAX_PIXELS:
        gray = gray.resize((width * 2, height * 2), _RESAMPLE)

    return ImageOps.autocontrast(gray)


def _assemble(data):
    """Rebuild the text, in reading order, from Tesseract's word data."""
    lines = {}
    confidences = []
    words_seen = 0

    for index, raw_word in enumerate(data.get("text", [])):
        word = (raw_word or "").strip()
        try:
            confidence = float(data["conf"][index])
            key = (
                int(data["block_num"][index]),
                int(data["par_num"][index]),
                int(data["line_num"][index]),
            )
        except (KeyError, IndexError, TypeError, ValueError):
            continue
        # Rows without text, or with confidence -1, are structure rows, not words
        if not word or confidence < 0:
            continue
        lines.setdefault(key, []).append(word)
        confidences.append(confidence)
        words_seen += 1

    output = []
    previous_paragraph = None
    for key in sorted(lines):
        paragraph = key[:2]
        if previous_paragraph is not None and paragraph != previous_paragraph:
            output.append("")  # a blank line between paragraphs
        output.append(" ".join(lines[key]))
        previous_paragraph = paragraph

    return "\n".join(output), confidences, words_seen


def extract_text(upload):
    """Read the text in a validated image upload. Returns an OcrResult."""
    pytesseract.pytesseract.tesseract_cmd = settings.TESSERACT_CMD

    try:
        image = prepare_image(upload)
    except Exception as exc:  # the image could not be decoded
        raise OcrError("This image could not be read. Try a different screenshot.") from exc

    try:
        data = pytesseract.image_to_data(
            image,
            lang=OCR_LANGUAGE,
            config="--psm 3",
            output_type=Output.DICT,
            timeout=OCR_TIMEOUT_SECONDS,
        )
    except pytesseract.TesseractNotFoundError as exc:
        raise OcrUnavailable("Text recognition is not available right now.") from exc
    except pytesseract.TesseractError as exc:
        raise OcrError("The text in this image could not be read. Try a clearer screenshot.") from exc
    except RuntimeError as exc:  # pytesseract raises RuntimeError on timeout
        raise OcrError(
            "Reading this image took too long. Try a smaller or simpler screenshot."
        ) from exc

    text, confidences, word_count = _assemble(data)
    text = _CONTROL_CHARACTERS.sub("", text)
    text = re.sub(r"\n{3,}", "\n\n", text).strip()

    if not text:
        raise NoTextFound(
            "No readable text was found in this image. Try a sharper, larger "
            "screenshot, or paste the text instead."
        )

    warnings = []
    truncated = False
    if len(text) > MAX_TEXT_LENGTH:
        text = text[:MAX_TEXT_LENGTH].rstrip()
        truncated = True
        warnings.append(
            f"The screenshot has a lot of text. Only the first {MAX_TEXT_LENGTH:,} characters were kept."
        )

    confidence = round(sum(confidences) / len(confidences)) if confidences else None
    if confidence is not None and confidence < LOW_CONFIDENCE:
        warnings.append(
            "Some words may have been read incorrectly. Compare the text with your "
            "screenshot and fix any mistakes before analyzing."
        )
    if len(text) < SHORT_TEXT_LENGTH:
        warnings.append("Only a little text was found. You can type any missing text in the box.")

    return OcrResult(
        text=text,
        character_count=len(text),
        word_count=word_count,
        confidence=confidence,
        truncated=truncated,
        warnings=warnings,
    )