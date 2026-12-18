import io
import tempfile
from pathlib import Path
from unittest import mock

import pytesseract
from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import SimpleTestCase, override_settings
from django.urls import reverse
from PIL import Image
from rest_framework import status
from rest_framework.test import APITestCase

from accounts.models import User
from analysis.models import JobAnalysis

from .engine import (
    MAX_PIXELS,
    MAX_TEXT_LENGTH,
    NoTextFound,
    OcrError,
    OcrUnavailable,
    extract_text,
    prepare_image,
)

PASSWORD = "Shield#Test2026"
PATCH_TARGET = "ocr_engine.engine.pytesseract.image_to_data"
KEYS = ("block_num", "par_num", "line_num", "word_num", "text", "conf")
PDF_BYTES = b"%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n"


def png_bytes(size=(900, 300), mode="RGB", color="white"):
    buffer = io.BytesIO()
    Image.new(mode, size, color).save(buffer, "PNG")
    return buffer.getvalue()


def jpeg_bytes():
    buffer = io.BytesIO()
    Image.new("RGB", (900, 300), "white").save(buffer, "JPEG")
    return buffer.getvalue()


def make_upload(name="shot.png", content=None, content_type="image/png"):
    return SimpleUploadedFile(
        name, content if content is not None else png_bytes(), content_type=content_type
    )


def fake_data(lines, confidence=90):
    """Build data shaped like Tesseract's image_to_data() output."""
    data = {key: [] for key in KEYS}

    def add(block, par, line, word, text, conf):
        for key, value in zip(KEYS, (block, par, line, word, text, conf)):
            data[key].append(value)

    add(0, 0, 0, 0, "", -1)  # Tesseract also reports structure rows like this one
    for number, words in enumerate(lines, start=1):
        for position, word in enumerate(words, start=1):
            add(1, 1, number, position, word, confidence)
    return data


GOOD_LINES = [["Hiring", "a", "Python", "developer"], ["Send", "your", "resume", "today"]]
GOOD_TEXT = "Hiring a Python developer\nSend your resume today"


class OcrEngineTests(SimpleTestCase):
    def read(self, data, upload=None):
        with mock.patch(PATCH_TARGET, return_value=data) as mocked:
            result = extract_text(upload or make_upload())
        return result, mocked

    def test_text_is_assembled_line_by_line(self):
        result, _ = self.read(fake_data(GOOD_LINES))
        self.assertEqual(result.text, GOOD_TEXT)
        self.assertEqual(result.word_count, 8)
        self.assertEqual(result.character_count, len(GOOD_TEXT))
        self.assertEqual(result.confidence, 90)
        self.assertFalse(result.truncated)
        self.assertEqual(result.warnings, [])

    def test_lines_are_put_in_reading_order(self):
        data = fake_data([["First"], ["Second"], ["Third"]])
        for key in KEYS:
            data[key] = data[key][::-1]
        result, _ = self.read(data)
        self.assertEqual(result.text, "First\nSecond\nThird")

    def test_paragraphs_are_separated_by_a_blank_line(self):
        data = fake_data(GOOD_LINES)
        for index, line in enumerate(data["line_num"]):
            if line == 2:
                data["par_num"][index] = 2
        result, _ = self.read(data)
        self.assertEqual(
            result.text, "Hiring a Python developer\n\nSend your resume today"
        )

    def test_structure_rows_and_empty_words_are_ignored(self):
        data = fake_data([["Real", "words", "appear", "here", "only"]])
        for key, value in zip(KEYS, (1, 1, 1, 9, "   ", 95)):
            data[key].append(value)
        for key, value in zip(KEYS, (1, 1, 1, 10, "ghost", -1)):
            data[key].append(value)
        result, _ = self.read(data)
        self.assertEqual(result.text, "Real words appear here only")
        self.assertEqual(result.word_count, 5)

    def test_confidence_given_as_text_is_understood(self):
        result, _ = self.read(fake_data(GOOD_LINES, confidence="88"))
        self.assertEqual(result.confidence, 88)

    def test_control_characters_are_removed(self):
        data = fake_data([["he\x07llo", "world", "of", "testing", "this"]])
        result, _ = self.read(data)
        self.assertEqual(result.text, "hello world of testing this")

    def test_low_confidence_adds_a_warning(self):
        data = fake_data([["Blurry", "text", "that", "is", "hard", "to", "read"]], confidence=40)
        result, _ = self.read(data)
        self.assertEqual(result.confidence, 40)
        self.assertTrue(any("incorrectly" in warning for warning in result.warnings))

    def test_very_short_text_adds_a_warning(self):
        result, _ = self.read(fake_data([["Hiring"]]))
        self.assertTrue(any("little text" in warning for warning in result.warnings))

    def test_very_long_text_is_cut_and_flagged(self):
        result, _ = self.read(fake_data([["a" * (MAX_TEXT_LENGTH + 5000)]]))
        self.assertEqual(len(result.text), MAX_TEXT_LENGTH)
        self.assertTrue(result.truncated)
        self.assertTrue(any("first 20,000" in warning for warning in result.warnings))

    def test_no_words_means_no_text_found(self):
        for data in (fake_data([]), fake_data([["ghost", "words"]], confidence=-1)):
            with self.assertRaises(NoTextFound):
                self.read(data)

    def test_tesseract_missing_is_reported_as_unavailable(self):
        with mock.patch(PATCH_TARGET, side_effect=pytesseract.TesseractNotFoundError()):
            with self.assertRaises(OcrUnavailable):
                extract_text(make_upload())

    def test_tesseract_failure_is_a_plain_error(self):
        with mock.patch(PATCH_TARGET, side_effect=pytesseract.TesseractError(1, "boom")):
            with self.assertRaises(OcrError) as caught:
                extract_text(make_upload())
        self.assertNotIsInstance(caught.exception, OcrUnavailable)

    def test_timeout_is_reported_as_too_slow(self):
        with mock.patch(PATCH_TARGET, side_effect=RuntimeError("Tesseract process timeout")):
            with self.assertRaises(OcrError) as caught:
                extract_text(make_upload())
        self.assertIn("too long", str(caught.exception))

    def test_unreadable_image_is_a_plain_error(self):
        with self.assertRaises(OcrError) as caught:
            extract_text(make_upload(content=b"this is not an image"))
        self.assertIn("could not be read", str(caught.exception))

    def test_tesseract_is_called_with_a_grayscale_image_and_a_time_limit(self):
        _, mocked = self.read(fake_data(GOOD_LINES))
        image = mocked.call_args.args[0]
        self.assertEqual(image.mode, "L")
        self.assertEqual(mocked.call_args.kwargs["lang"], "eng")
        self.assertEqual(mocked.call_args.kwargs["timeout"], 30)

    @override_settings(TESSERACT_CMD="C:/custom/tesseract.exe")
    def test_tesseract_location_comes_from_settings(self):
        original = pytesseract.pytesseract.tesseract_cmd
        self.addCleanup(setattr, pytesseract.pytesseract, "tesseract_cmd", original)
        self.read(fake_data(GOOD_LINES))
        self.assertEqual(pytesseract.pytesseract.tesseract_cmd, "C:/custom/tesseract.exe")


class PrepareImageTests(SimpleTestCase):
    def test_result_is_grayscale(self):
        self.assertEqual(prepare_image(make_upload()).mode, "L")

    def test_transparent_image_is_flattened_onto_white(self):
        upload = make_upload(content=png_bytes(mode="RGBA", color=(0, 0, 0, 0)))
        prepared = prepare_image(upload)
        self.assertEqual(prepared.mode, "L")
        self.assertEqual(prepared.getpixel((5, 5)), 255)

    def test_small_images_are_enlarged_twice(self):
        prepared = prepare_image(make_upload(content=png_bytes(size=(400, 100))))
        self.assertEqual(prepared.size, (800, 200))

    def test_tall_narrow_images_are_not_enlarged_beyond_the_limit(self):
        prepared = prepare_image(make_upload(content=png_bytes(size=(400, 8000))))
        self.assertEqual(prepared.size, (400, 8000))

    def test_huge_images_are_scaled_down(self):
        prepared = prepare_image(make_upload(content=png_bytes(size=(4500, 3000))))
        self.assertLessEqual(prepared.width * prepared.height, MAX_PIXELS)
        self.assertLess(prepared.width, 4500)


class OcrApiTests(APITestCase):
    def setUp(self):
        cache.clear()
        self.user = User.objects.create_user(email="seeker@example.com", password=PASSWORD)
        self.client.force_authenticate(self.user)
        self.url = reverse("ocr-upload")

        patcher = mock.patch(PATCH_TARGET, return_value=fake_data(GOOD_LINES))
        self.mocked = patcher.start()
        self.addCleanup(patcher.stop)

    def post(self, upload=None):
        return self.client.post(self.url, {"image": upload or make_upload()}, format="multipart")

    def test_requires_authentication(self):
        self.client.force_authenticate(None)
        self.assertEqual(self.post().status_code, status.HTTP_401_UNAUTHORIZED)

    def test_png_screenshot_returns_the_text(self):
        response = self.post()
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["text"], GOOD_TEXT)
        self.assertEqual(response.data["word_count"], 8)
        self.assertEqual(response.data["character_count"], len(GOOD_TEXT))
        self.assertEqual(response.data["confidence"], 90)
        self.assertFalse(response.data["truncated"])
        self.assertEqual(response.data["warnings"], [])

    def test_jpeg_screenshot_is_accepted(self):
        response = self.post(make_upload("shot.jpg", jpeg_bytes(), "image/jpeg"))
        self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_nothing_is_stored(self):
        with tempfile.TemporaryDirectory() as media:
            with override_settings(MEDIA_ROOT=media):
                response = self.post()
            self.assertEqual(response.status_code, status.HTTP_200_OK)
            self.assertEqual(list(Path(media).rglob("*")), [])
        self.assertEqual(JobAnalysis.objects.count(), 0)

    def test_missing_image_is_rejected(self):
        response = self.client.post(self.url, {}, format="multipart")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("image", response.data)

    def test_json_requests_are_not_accepted(self):
        response = self.client.post(self.url, {"image": "x"}, format="json")
        self.assertEqual(response.status_code, status.HTTP_415_UNSUPPORTED_MEDIA_TYPE)

    def test_files_that_are_not_images_are_rejected_before_reading(self):
        bad_files = [
            make_upload("note.txt", b"hello world", "text/plain"),
            make_upload("page.png", b"<html><script>alert(1)</script></html>", "image/png"),
            make_upload("fake.png", b"\x89PNG\r\n\x1a\n" + b"not really an image" * 5, "image/png"),
        ]
        for upload in bad_files:
            response = self.post(upload)
            self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST, upload.name)
        self.mocked.assert_not_called()

    def test_pdf_files_are_not_supported(self):
        response = self.post(make_upload("doc.pdf", PDF_BYTES, "application/pdf"))
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("JPG or PNG", str(response.data["image"]))
        self.mocked.assert_not_called()

    def test_oversized_files_are_rejected(self):
        with self.settings(MAX_UPLOAD_SIZE_MB=1):
            big = png_bytes() + b"0" * (1024 * 1024)
            response = self.post(make_upload("big.png", big))
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.mocked.assert_not_called()

    def test_image_without_text_returns_422_with_a_helpful_message(self):
        self.mocked.return_value = fake_data([])
        response = self.post()
        self.assertEqual(response.status_code, 422)
        self.assertIn("No readable text", response.data["detail"])

    def test_missing_tesseract_returns_503(self):
        self.mocked.side_effect = pytesseract.TesseractNotFoundError()
        response = self.post()
        self.assertEqual(response.status_code, status.HTTP_503_SERVICE_UNAVAILABLE)
        self.assertIn("not available", response.data["detail"])

    def test_reading_is_rate_limited(self):
        for _ in range(20):
            self.assertEqual(self.post().status_code, status.HTTP_200_OK)
        self.assertEqual(self.post().status_code, status.HTTP_429_TOO_MANY_REQUESTS)


class AnalysisSourceTests(APITestCase):
    def setUp(self):
        cache.clear()
        self.user = User.objects.create_user(email="seeker@example.com", password=PASSWORD)
        self.client.force_authenticate(self.user)
        self.url = reverse("analysis-list")
        self.payload = {"description": "Hiring a data entry operator for our office, apply soon."}

    def test_analysis_can_be_marked_as_coming_from_a_screenshot(self):
        response = self.client.post(self.url, dict(self.payload, source="ocr"), format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["source"], "ocr")
        self.assertEqual(JobAnalysis.objects.get().source, "ocr")

    def test_source_defaults_to_form(self):
        response = self.client.post(self.url, self.payload, format="json")
        self.assertEqual(response.data["source"], "form")

    def test_unknown_source_is_rejected(self):
        response = self.client.post(self.url, dict(self.payload, source="email"), format="json")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_source_does_not_change_the_score(self):
        text = (
            "Pay Rs 1500 registration fee to confirm your seat. 100% job guarantee. "
            "Contact us on WhatsApp."
        )
        form = self.client.post(self.url, {"description": text}, format="json")
        ocr = self.client.post(self.url, {"description": text, "source": "ocr"}, format="json")
        self.assertEqual(form.data["risk_score"], ocr.data["risk_score"])