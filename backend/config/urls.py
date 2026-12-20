from django.conf import settings
from django.contrib import admin
from django.urls import include, path

from .health import health

# Note: uploaded files (report evidence) are NOT served as public static
# files. They are only available through permission-checked API endpoints.
urlpatterns = [
    path("api/health/", health, name="health"),
    path(settings.ADMIN_URL, admin.site.urls),
    path("api/auth/", include("accounts.urls")),
    path("api/admin/reports/", include("community.admin_urls")),
    path("api/admin/", include("accounts.admin_urls")),
    path("api/analysis/", include("analysis.urls")),
    path("api/saved/", include("analysis.saved_urls")),
    path("api/company/", include("companies.urls")),
    path("api/reports/", include("community.urls")),
    path("api/dashboard/", include("dashboard.urls")),
    path("api/ocr/", include("ocr_engine.urls")),
    path("api/notifications/", include("notifications.urls")),
    path("api/feedback/", include("notifications.feedback_urls")),
]