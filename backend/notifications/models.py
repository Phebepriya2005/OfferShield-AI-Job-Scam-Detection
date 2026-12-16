from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models


class Notification(models.Model):
    """A message shown to a user inside the app."""

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="notifications",
    )
    title = models.CharField(max_length=150)
    message = models.CharField(max_length=500)
    link = models.CharField(max_length=300, blank=True)
    is_read = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["user", "is_read"])]

    def __str__(self):
        return f"{self.title} -> {self.user.email}"


class Feedback(models.Model):
    """Feedback a user sends about the platform."""

    class Category(models.TextChoices):
        GENERAL = "general", "General"
        BUG = "bug", "Bug report"
        ANALYSIS = "analysis", "Analysis quality"
        SUGGESTION = "suggestion", "Suggestion"

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="feedback",
    )
    category = models.CharField(
        max_length=12, choices=Category.choices, default=Category.GENERAL
    )
    message = models.TextField()
    rating = models.PositiveSmallIntegerField(
        null=True,
        blank=True,
        validators=[MinValueValidator(1), MaxValueValidator(5)],
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name_plural = "feedback"
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.get_category_display()} feedback #{self.pk}"