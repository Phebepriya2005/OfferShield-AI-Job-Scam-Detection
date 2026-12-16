from django.urls import path

from .views import SavedDeleteView, SavedListCreateView

urlpatterns = [
    path("", SavedListCreateView.as_view(), name="saved-list"),
    path("<int:pk>/", SavedDeleteView.as_view(), name="saved-detail"),
]