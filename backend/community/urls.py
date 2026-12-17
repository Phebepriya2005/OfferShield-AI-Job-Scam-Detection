from django.urls import path

from .views import ReportDetailView, ReportEvidenceDownloadView, ReportListCreateView

urlpatterns = [
    path("", ReportListCreateView.as_view(), name="report-list"),
    path("<int:pk>/", ReportDetailView.as_view(), name="report-detail"),
    path(
        "<int:report_id>/evidence/<int:evidence_id>/",
        ReportEvidenceDownloadView.as_view(),
        name="report-evidence",
    ),
]