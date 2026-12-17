from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from rest_framework import generics
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response

from accounts.permissions import IsModeratorRole
from dashboard.models import AuditLog
from notifications.models import Notification

from .models import CommunityReport
from .serializers import ReportModerationSerializer, ReportReviewSerializer

REVIEW_PHRASES = {
    CommunityReport.Status.APPROVED: "approved by a moderator",
    CommunityReport.Status.REJECTED: "rejected by a moderator",
    CommunityReport.Status.FLAGGED: "flagged by a moderator",
}


def review_queryset():
    return CommunityReport.objects.select_related(
        "reporter", "reviewed_by"
    ).prefetch_related("evidence")


class AdminReportListView(generics.ListAPIView):
    """GET /api/admin/reports/ - moderators and administrators.

    Filters: ?status=pending  and  ?q=search text (company, job, reporter email).
    The pending queue is shown oldest first.
    """

    serializer_class = ReportModerationSerializer
    permission_classes = [IsModeratorRole]

    def get_queryset(self):
        queryset = review_queryset()
        params = self.request.query_params

        status_param = params.get("status")
        if status_param in CommunityReport.Status.values:
            queryset = queryset.filter(status=status_param)
            if status_param == CommunityReport.Status.PENDING:
                queryset = queryset.order_by("created_at")

        search = params.get("q", "").strip()[:100]
        if search:
            queryset = queryset.filter(
                Q(company_name__icontains=search)
                | Q(job_title__icontains=search)
                | Q(reporter__email__icontains=search)
            )
        return queryset


class AdminReportDetailView(generics.RetrieveUpdateAPIView):
    """GET or PATCH /api/admin/reports/<id>/ - review a report.

    PATCH accepts only `status` and `review_note`.
    """

    permission_classes = [IsModeratorRole]
    http_method_names = ["get", "patch", "head", "options"]

    def get_queryset(self):
        return review_queryset()

    def get_serializer_class(self):
        if getattr(self.request, "method", None) == "PATCH":
            return ReportReviewSerializer
        return ReportModerationSerializer

    def update(self, request, *args, **kwargs):
        report = self.get_object()
        serializer = ReportReviewSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        new_status = serializer.validated_data["status"]
        note = serializer.validated_data["review_note"]

        if report.reporter_id == request.user.id:
            raise PermissionDenied("You cannot review your own report.")

        old_status = report.status
        with transaction.atomic():
            report.status = new_status
            if new_status == CommunityReport.Status.PENDING:
                report.reviewed_by = None
                report.reviewed_at = None
                report.review_note = ""
            else:
                report.reviewed_by = request.user
                report.reviewed_at = timezone.now()
                report.review_note = note
            report.save(
                update_fields=["status", "reviewed_by", "reviewed_at", "review_note", "updated_at"]
            )

            AuditLog.objects.create(
                actor=request.user,
                action="report.review",
                target_type="CommunityReport",
                target_id=str(report.pk),
                metadata={"from": old_status, "to": new_status},
                ip_address=request.META.get("REMOTE_ADDR") or None,
            )

            if new_status != old_status and new_status in REVIEW_PHRASES:
                Notification.objects.create(
                    user=report.reporter,
                    title="Your report was reviewed",
                    message=(
                        f"Your report about {report.company_name[:100]} was "
                        f"{REVIEW_PHRASES[new_status]}."
                    ),
                    link=f"/reports/{report.pk}",
                )

        report = self.get_queryset().get(pk=report.pk)
        return Response(
            ReportModerationSerializer(report, context=self.get_serializer_context()).data
        )