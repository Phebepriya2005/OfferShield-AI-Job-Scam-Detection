from django.contrib import admin

from .models import Feedback, Notification


@admin.register(Notification)
class NotificationAdmin(admin.ModelAdmin):
    list_display = ("title", "user", "is_read", "created_at")
    list_filter = ("is_read",)
    search_fields = ("title", "user__email")


@admin.register(Feedback)
class FeedbackAdmin(admin.ModelAdmin):
    list_display = ("category", "user", "rating", "created_at")
    list_filter = ("category", "rating")
    search_fields = ("message", "user__email")