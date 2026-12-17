import os

from django.db import IntegrityError, transaction
from django.db.models import Q
from django.http import FileResponse, Http404
from rest_framework import generics, permissions, status
from rest_framework.exceptions import ValidationError
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.throttling import UserRateThrottle
from rest_framework.views import APIView

from companies.models import Company

from .models import CommunityReport, ReportEvidence
from .serializers import (
    ReportCreateSerializer,
    ReportModerationSerializer,
    ReportOwnerSerializer,
    ReportPublicSerializer,
)


class ReportCreateThrottle(UserRateThrottle):
    scope = "report_create"
    rate = "10/hour"


def link_company(name):
    """Find the company row for a name, or create one.

    A Company row only means the name has been seen on the platform.
    It says nothing about whether the company is genuine.
    """
    normalized = " ".join(name.lower().split())
    existing = Company.objects.filter(normalized_name=normalized).first()
    return existing or Company.objects.create(name=name)


class ReportListCreateView(generics.ListCreateAPIView):
    """GET /api/reports/ (your reports, or ?scope=community). POST creates a report."""

    permission_classes = [permissions.IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get_throttles(self):
        throttles = super().get_throttles()
        if self.request.method == "POST":
            throttles.append(ReportCreateThrottle())
        return throttles

    def get_serializer_class(self):
        if self.request.method == "POST":
            return ReportCreateSerializer
        if self.request.query_params.get("scope") == "community":
            return ReportPublicSerializer
        return ReportOwnerSerializer

    def get_queryset(self):
        params = self.request.query_params
        scope = params.get("scope", "mine")
        if scope not in ("mine", "community"):
            raise ValidationError({"scope": "Use 'mine' or 'community'."})

        queryset = CommunityReport.objects.prefetch_related("evidence")

        if scope == "community":
            queryset = queryset.filter(status=CommunityReport.Status.APPROVED)
            company = params.get("company", "").strip()[:200]
            if company:
                queryset = queryset.filter(company_name__icontains=company)
            return queryset

        queryset = queryset.filter(reporter=self.request.user)
        status_param = params.get("status")
        if status_param in CommunityReport.Status.values:
            queryset = queryset.filter(status=status_param)
        return queryset

    def create(self, request, *args, **kwargs):
        serializer = ReportCreateSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        try:
            with transaction.atomic():
                report = CommunityReport.objects.create(
                    reporter=request.user,
                    company=link_company(data["company_name"]),
                    company_name=data["company_name"],
                    job_title=data.get("job_title", ""),
                    ad_details=data.get("ad_details", ""),
                    description=data["description"],
                )
                for item in data.get("evidence", []):
                    upload = item.file
                    upload.name = item.new_stored_name()  # random name, our extension
                    ReportEvidence.objects.create(
                        report=report,
                        file=upload,
                        original_name=item.original_name,
                        content_type=item.content_type,
                        size=item.size,
                    )
        except IntegrityError:
            raise ValidationError(
                {"non_field_errors": ["You have already reported this company and job posting."]}
            )

        report = CommunityReport.objects.prefetch_related("evidence").get(pk=report.pk)
        output = ReportOwnerSerializer(report, context=self.get_serializer_context())
        return Response(output.data, status=status.HTTP_201_CREATED)


class ReportDetailView(generics.RetrieveAPIView):
    """GET /api/reports/<id>/

    Owners see their own report. Moderators see everything. Everyone else
    can only see APPROVED reports, in the limited public form.
    """

    serializer_class = ReportOwnerSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        queryset = CommunityReport.objects.select_related(
            "reporter", "reviewed_by"
        ).prefetch_related("evidence")
        if user.is_moderator_role:
            return queryset
        return queryset.filter(
            Q(reporter=user) | Q(status=CommunityReport.Status.APPROVED)
        )

    def retrieve(self, request, *args, **kwargs):
        report = self.get_object()
        if request.user.is_moderator_role:
            serializer_class = ReportModerationSerializer
        elif report.reporter_id == request.user.id:
            serializer_class = ReportOwnerSerializer
        else:
            serializer_class = ReportPublicSerializer
        return Response(
            serializer_class(report, context=self.get_serializer_context()).data
        )


class ReportEvidenceDownloadView(APIView):
    """GET /api/reports/<id>/evidence/<evidence_id>/

    Evidence is private: only the uploader and moderators can download it.
    Everyone else gets 404, so its existence is not revealed.
    """

    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, report_id, evidence_id):
        evidence = (
            ReportEvidence.objects.select_related("report")
            .filter(pk=evidence_id, report_id=report_id)
            .first()
        )
        user = request.user
        if evidence is None or not (
            user.is_moderator_role or evidence.report.reporter_id == user.id
        ):
            raise Http404

        try:
            handle = evidence.file.open("rb")
        except (FileNotFoundError, ValueError, OSError):
            raise Http404

        # The download name always ends with the extension of the REAL file type
        stem = os.path.splitext(evidence.original_name)[0] or "evidence"
        extension = os.path.splitext(evidence.file.name)[1]
        response = FileResponse(
            handle,
            content_type=evidence.content_type or "application/octet-stream",
            as_attachment=True,
            filename=f"{stem}{extension}",
        )
        response["X-Content-Type-Options"] = "nosniff"
        response["Cache-Control"] = "private, no-store"
        return response