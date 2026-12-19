from rest_framework import generics, permissions, status
from rest_framework.response import Response
from rest_framework.throttling import UserRateThrottle
from rest_framework.views import APIView

from .models import Feedback, Notification
from .serializers import (
    FeedbackCreateSerializer,
    NotificationSerializer,
    NotificationUpdateSerializer,
)


class FeedbackThrottle(UserRateThrottle):
    scope = "feedback"
    rate = "5/hour"


def own_notifications(user):
    return Notification.objects.filter(user=user).order_by("-created_at", "-id")


class NotificationListView(generics.ListAPIView):
    """GET /api/notifications/ - your notifications, newest first.

    Filter: ?unread=true
    """

    serializer_class = NotificationSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        queryset = own_notifications(self.request.user)
        if self.request.query_params.get("unread") == "true":
            queryset = queryset.filter(is_read=False)
        return queryset


class UnreadCountView(APIView):
    """GET /api/notifications/unread-count/ - the number shown on the bell."""

    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        count = Notification.objects.filter(user=request.user, is_read=False).count()
        return Response({"count": count})


class MarkAllReadView(APIView):
    """POST /api/notifications/mark-all-read/ - marks all your notifications as read."""

    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        updated = Notification.objects.filter(user=request.user, is_read=False).update(
            is_read=True
        )
        return Response({"updated": updated})


class NotificationDetailView(generics.GenericAPIView):
    """PATCH or DELETE /api/notifications/<id>/ - your own notifications only.

    PATCH accepts only {"is_read": true | false}.
    """

    serializer_class = NotificationSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return Notification.objects.filter(user=self.request.user)

    def patch(self, request, pk):
        notification = self.get_object()
        update = NotificationUpdateSerializer(data=request.data)
        update.is_valid(raise_exception=True)
        notification.is_read = update.validated_data["is_read"]
        notification.save(update_fields=["is_read"])
        return Response(NotificationSerializer(notification).data)

    def delete(self, request, pk):
        self.get_object().delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class FeedbackCreateView(APIView):
    """POST /api/feedback/ - send feedback about OfferShield (5 per hour)."""

    permission_classes = [permissions.IsAuthenticated]
    throttle_classes = [UserRateThrottle, FeedbackThrottle]

    def post(self, request):
        serializer = FeedbackCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        feedback = Feedback.objects.create(
            user=request.user,
            category=data["category"],
            message=data["message"],
            rating=data.get("rating"),
        )
        return Response(
            {
                "id": feedback.pk,
                "category": feedback.category,
                "created_at": feedback.created_at,
            },
            status=status.HTTP_201_CREATED,
        )