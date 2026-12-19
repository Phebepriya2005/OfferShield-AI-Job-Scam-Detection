from rest_framework import serializers

from .models import Feedback, Notification


class NotificationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Notification
        fields = ("id", "title", "message", "link", "is_read", "created_at")
        read_only_fields = fields


class NotificationUpdateSerializer(serializers.Serializer):
    """The only thing a person can change about a notification."""

    is_read = serializers.BooleanField()


class FeedbackCreateSerializer(serializers.Serializer):
    category = serializers.ChoiceField(
        choices=Feedback.Category.choices, default=Feedback.Category.GENERAL
    )
    message = serializers.CharField(min_length=10, max_length=2000)
    rating = serializers.IntegerField(
        min_value=1, max_value=5, required=False, allow_null=True
    )