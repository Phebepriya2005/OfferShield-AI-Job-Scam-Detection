from django.urls import path

from .views import UserDashboardView

urlpatterns = [
    path("user/", UserDashboardView.as_view(), name="dashboard-user"),
]