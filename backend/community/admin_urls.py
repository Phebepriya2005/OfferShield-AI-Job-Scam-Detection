from django.urls import path

from .admin_views import AdminReportDetailView, AdminReportListView

urlpatterns = [
    path("", AdminReportListView.as_view(), name="admin-report-list"),
    path("<int:pk>/", AdminReportDetailView.as_view(), name="admin-report-detail"),
]