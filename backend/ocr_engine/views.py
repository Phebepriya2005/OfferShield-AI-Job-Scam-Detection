import logging

from rest_framework import permissions, serializers
from rest_framework.parsers import MultiPartParser
from rest_framework.response import Response
from rest_framework.throttling import UserRateThrottle
from rest_framework.views import APIView

from community.evidence import inspect_evidence

from .engine import NoTextFound, OcrError, OcrUnavailable, extract_text

logger = logging.getLogger(__name__)

IMAGE_TYPES = ("image/png", "image/jpeg")


class OcrUploadThrottle(UserRateThrottle):
    """Reading an image uses a lot of processing, so it gets its own limit."""

    scope = "ocr_upload"
    rate = "20/hour"


class OcrUploadSerializer(serializers.Serializer):
    image = serializers.FileField(allow_empty_file=False, use_url=False)

    def validate_image(self, upload):
        # Checks the real file content, the size and the pixel count
        checked = inspect_evidence(upload)
        if checked.content_type not in IMAGE_TYPES:
            raise serializers.ValidationError(
                "Upload a JPG or PNG screenshot. PDF files are not supported here."
            )
        return upload


class OcrUploadView(APIView):
    """POST /api/ocr/upload/ - read the text in a screenshot.

    The image is processed in memory and is NOT stored. The text is returned
    so the person can check and correct it before analyzing it.
    """

    permission_classes = [permissions.IsAuthenticated]
    parser_classes = [MultiPartParser]
    throttle_classes = [UserRateThrottle, OcrUploadThrottle]

    def post(self, request):
        serializer = OcrUploadSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        upload = serializer.validated_data["image"]

        try:
            result = extract_text(upload)
        except NoTextFound as exc:
            return Response({"detail": str(exc)}, status=422)
        except OcrUnavailable as exc:
            logger.error("Tesseract is not available: %s", exc.__cause__)
            return Response({"detail": str(exc)}, status=503)
        except OcrError as exc:
            return Response({"detail": str(exc)}, status=422)

        return Response(result.to_dict())