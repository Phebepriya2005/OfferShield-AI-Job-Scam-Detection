from django.db.models import Count
from rest_framework import permissions
from rest_framework.response import Response
from rest_framework.views import APIView

from analysis.models import JobAnalysis, SavedAnalysis
from analysis.serializers import AnalysisSummarySerializer
from community.models import CommunityReport
from notifications.models import Notification

RECENT_COUNT = 5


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
        distribution = [
            {"level": value, "label": label, "count": level_counts.get(value, 0)}
            for value, label in JobAnalysis.RiskLevel.choices
        ]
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