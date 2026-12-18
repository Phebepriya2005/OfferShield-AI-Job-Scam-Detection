from datetime import timedelta

from django.db.models import Count
from django.db.models.functions import TruncDate
from django.utils import timezone
from rest_framework import permissions
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import User
from accounts.permissions import IsAdminRole
from analysis.models import JobAnalysis, SavedAnalysis
from analysis.serializers import AnalysisSummarySerializer
from community.models import CommunityReport
from notifications.models import Notification

from .models import AuditLog

RECENT_COUNT = 5
ACTIVITY_DAYS = 14
RECENT_ACTIVITY_COUNT = 10


def risk_distribution(level_counts):
    return [
        {"level": value, "label": label, "count": level_counts.get(value, 0)}
        for value, label in JobAnalysis.RiskLevel.choices
    ]


class UserDashboardView(APIView):
    """GET /api/dashboard/user/ - numbers for the logged-in user's dashboard.

    Everything here is calculated from the user's OWN data only.
    """

    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        user = request.user
        analyses = JobAnalysis.objects.filter(user=user)

        level_counts = dict(
            analyses.order_by().values_list("risk_level").annotate(total=Count("id"))
        )
        distribution = risk_distribution(level_counts)
        total_analyses = sum(item["count"] for item in distribution)
        high_risk = level_counts.get(JobAnalysis.RiskLevel.HIGH, 0) + level_counts.get(
            JobAnalysis.RiskLevel.VERY_HIGH, 0
        )

        report_counts = dict(
            CommunityReport.objects.filter(reporter=user)
            .order_by()
            .values_list("status")
            .annotate(total=Count("id"))
        )
        reports_by_status = {
            value: report_counts.get(value, 0) for value in CommunityReport.Status.values
        }

        recent = analyses.order_by("-created_at", "-id")[:RECENT_COUNT]

        return Response(
            {
                "totals": {
                    "analyses": total_analyses,
                    "high_risk": high_risk,
                    "saved": SavedAnalysis.objects.filter(user=user).count(),
                    "reports": sum(reports_by_status.values()),
                    "unread_notifications": Notification.objects.filter(
                        user=user, is_read=False
                    ).count(),
                },
                "risk_distribution": distribution,
                "reports_by_status": reports_by_status,
                "recent_analyses": AnalysisSummarySerializer(recent, many=True).data,
            }
        )


def daily_counts(queryset, field, start):
    """{date: number of rows created on that date}, from `start` onwards."""
    rows = (
        queryset.filter(**{f"{field}__date__gte": start})
        .annotate(day=TruncDate(field))
        .order_by()
        .values_list("day")
        .annotate(total=Count("id"))
    )
    return dict(rows)


class AdminDashboardView(APIView):
    """GET /api/dashboard/admin/ - platform-wide numbers. Administrators only."""

    permission_classes = [IsAdminRole]

    def get(self, request):
        today = timezone.localdate()
        start = today - timedelta(days=ACTIVITY_DAYS - 1)

        users = User.objects.all()
        analyses = JobAnalysis.objects.all()
        reports = CommunityReport.objects.all()

        role_counts = dict(users.order_by().values_list("role").annotate(total=Count("id")))
        level_counts = dict(
            analyses.order_by().values_list("risk_level").annotate(total=Count("id"))
        )
        ai_counts = dict(
            analyses.order_by().values_list("ai_status").annotate(total=Count("id"))
        )
        report_counts = dict(
            reports.order_by().values_list("status").annotate(total=Count("id"))
        )

        distribution = risk_distribution(level_counts)
        high_risk = level_counts.get(JobAnalysis.RiskLevel.HIGH, 0) + level_counts.get(
            JobAnalysis.RiskLevel.VERY_HIGH, 0
        )

        analyses_by_day = daily_counts(analyses, "created_at", start)
        reports_by_day = daily_counts(reports, "created_at", start)
        users_by_day = daily_counts(users, "date_joined", start)
        daily_activity = []
        for offset in range(ACTIVITY_DAYS):
            day = start + timedelta(days=offset)
            daily_activity.append(
                {
                    "date": day.isoformat(),
                    "analyses": analyses_by_day.get(day, 0),
                    "reports": reports_by_day.get(day, 0),
                    "new_users": users_by_day.get(day, 0),
                }
            )

        recent_logs = AuditLog.objects.select_related("actor").order_by(
            "-created_at", "-id"
        )[:RECENT_ACTIVITY_COUNT]

        return Response(
            {
                "totals": {
                    "users": users.count(),
                    "active_users": users.filter(is_active=True).count(),
                    "analyses": sum(item["count"] for item in distribution),
                    "reports": sum(report_counts.values()),
                    "pending_reports": report_counts.get(CommunityReport.Status.PENDING, 0),
                    "high_risk": high_risk,
                },
                "users_by_role": {
                    value: role_counts.get(value, 0) for value in User.Role.values
                },
                "risk_distribution": distribution,
                "reports_by_status": {
                    value: report_counts.get(value, 0)
                    for value in CommunityReport.Status.values
                },
                "ai_usage": [
                    {"status": value, "label": label, "count": ai_counts.get(value, 0)}
                    for value, label in JobAnalysis.AIStatus.choices
                ],
                "daily_activity": daily_activity,
                "recent_activity": [
                    {
                        "id": log.pk,
                        "action": log.action,
                        "actor_email": log.actor.email if log.actor else None,
                        "target_type": log.target_type,
                        "target_id": log.target_id,
                        "metadata": log.metadata,
                        "created_at": log.created_at,
                    }
                    for log in recent_logs
                ],
            }
        )