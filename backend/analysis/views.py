from django.db import transaction
from django.db.models import Exists, OuterRef, Subquery
from rest_framework import generics, permissions, status
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle

from .models import AnalysisWarning, JobAnalysis, SavedAnalysis
from .rules_engine import analyze_posting
from .serializers import (
    AnalysisDetailSerializer,
    AnalysisInputSerializer,
    AnalysisListSerializer,
    SavedAnalysisSerializer,
)


def user_analyses(user):
    """The user's own analyses, each marked with whether (and under which
    saved-item id) it is saved."""
    saved = SavedAnalysis.objects.filter(user=user, analysis=OuterRef("pk"))
    return JobAnalysis.objects.filter(user=user).annotate(
        is_saved=Exists(saved),
        saved_id=Subquery(saved.values("pk")[:1]),
    )


class AnalysisListCreateView(generics.ListCreateAPIView):
    """GET /api/analysis/ lists your analyses. POST /api/analysis/ creates one."""

    permission_classes = [permissions.IsAuthenticated]
    throttle_scope = "analysis"  # 30 new analyses per hour (see settings)

    def get_throttles(self):
        throttles = super().get_throttles()
        if self.request.method == "POST":
            throttles.append(ScopedRateThrottle())
        return throttles

    def get_serializer_class(self):
        if self.request.method == "POST":
            return AnalysisInputSerializer
        return AnalysisListSerializer

    def get_queryset(self):
        queryset = user_analyses(self.request.user)
        params = self.request.query_params

        risk_level = params.get("risk_level")
        if risk_level in JobAnalysis.RiskLevel.values:
            queryset = queryset.filter(risk_level=risk_level)

        if params.get("saved", "").lower() == "true":
            queryset = queryset.filter(is_saved=True)

        return queryset

    def create(self, request, *args, **kwargs):
        input_serializer = AnalysisInputSerializer(data=request.data)
        input_serializer.is_valid(raise_exception=True)
        data = input_serializer.validated_data

        result = analyze_posting(data)

        with transaction.atomic():
            analysis = JobAnalysis.objects.create(
                user=request.user,
                job_title=data.get("job_title", ""),
                company_name=data.get("company_name", ""),
                description=data["description"],
                salary=data.get("salary", ""),
                experience=data.get("experience", ""),
                application_url=data.get("application_url", ""),
                contact_email=data.get("contact_email", ""),
                contact_phone=data.get("contact_phone", ""),
                fee_info=data.get("fee_info", ""),
                extra_details=data.get("extra_details", ""),
                source=data.get("source", JobAnalysis.Source.FORM),
                risk_score=result.risk_score,
                risk_level=result.risk_level,
                explanation=result.explanation,
                recommendations=result.recommendations,
                confidence=result.confidence,
                ai_status=JobAnalysis.AIStatus.NOT_USED,
            )
            AnalysisWarning.objects.bulk_create(
                [
                    AnalysisWarning(
                        analysis=analysis,
                        category=finding.category,
                        message=finding.message,
                        severity=finding.severity,
                        source=finding.source,
                    )
                    for finding in result.findings
                ]
            )

        analysis = (
            JobAnalysis.objects.prefetch_related("warnings").get(pk=analysis.pk)
        )
        output = AnalysisDetailSerializer(analysis, context={"request": request})
        return Response(output.data, status=status.HTTP_201_CREATED)


class AnalysisDetailView(generics.RetrieveDestroyAPIView):
    """GET or DELETE /api/analysis/<id>/ - your own analyses only."""

    serializer_class = AnalysisDetailSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return user_analyses(self.request.user).prefetch_related("warnings")


class SavedListCreateView(generics.ListCreateAPIView):
    """GET /api/saved/ lists saved analyses. POST /api/saved/ saves one."""

    serializer_class = SavedAnalysisSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return SavedAnalysis.objects.filter(user=self.request.user).select_related(
            "analysis"
        )

    def perform_create(self, serializer):
        serializer.save(user=self.request.user)


class SavedDeleteView(generics.DestroyAPIView):
    """DELETE /api/saved/<id>/ - removes a saved item (the analysis stays)."""

    serializer_class = SavedAnalysisSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return SavedAnalysis.objects.filter(user=self.request.user)