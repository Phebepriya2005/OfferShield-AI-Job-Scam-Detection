from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models

from companies.models import Company


class JobAnalysis(models.Model):
    """One analysis of a job posting.

    risk_score is a heuristic assessment from 0 to 100. It is NOT a
    verified probability that the posting is fraudulent.
    """

    class Source(models.TextChoices):
        FORM = "form", "Form"
        OCR = "ocr", "Screenshot (OCR)"

    class RiskLevel(models.TextChoices):
        LOWER = "lower", "Lower Risk"
        MODERATE = "moderate", "Moderate Risk"
        HIGH = "high", "High Risk"
        VERY_HIGH = "very_high", "Very High Risk"

    class Confidence(models.TextChoices):
        LIMITED = "limited", "Limited"
        MODERATE = "moderate", "Moderate"

    class AIStatus(models.TextChoices):
        NOT_USED = "not_used", "Not used"
        USED = "used", "Used"
        UNAVAILABLE = "unavailable", "Unavailable (rule-based fallback)"

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="analyses",
    )
    company = models.ForeignKey(
        Company,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="analyses",
    )

    # What the user submitted
    job_title = models.CharField(max_length=200, blank=True)
    company_name = models.CharField(max_length=200, blank=True)
    description = models.TextField()
    salary = models.CharField(max_length=100, blank=True)
    experience = models.CharField(max_length=100, blank=True)
    application_url = models.URLField(max_length=500, blank=True)
    contact_email = models.EmailField(blank=True)
    contact_phone = models.CharField(max_length=30, blank=True)
    fee_info = models.CharField(max_length=300, blank=True)
    extra_details = models.TextField(blank=True)
    source = models.CharField(
        max_length=10, choices=Source.choices, default=Source.FORM
    )

    # The result
    risk_score = models.PositiveSmallIntegerField(
        validators=[MinValueValidator(0), MaxValueValidator(100)]
    )
    risk_level = models.CharField(max_length=10, choices=RiskLevel.choices)
    explanation = models.TextField(blank=True)
    recommendations = models.JSONField(default=list, blank=True)
    confidence = models.CharField(
        max_length=10, choices=Confidence.choices, default=Confidence.LIMITED
    )
    ai_status = models.CharField(
        max_length=12, choices=AIStatus.choices, default=AIStatus.NOT_USED
    )

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name_plural = "job analyses"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["user", "-created_at"]),
            models.Index(fields=["risk_level"]),
        ]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(risk_score__gte=0, risk_score__lte=100),
                name="analysis_risk_score_0_100",
            )
        ]

    def __str__(self):
        title = self.job_title or "Untitled posting"
        return f"{title} - {self.risk_score} ({self.get_risk_level_display()})"


class AnalysisWarning(models.Model):
    """One warning sign found in an analysis, with where it came from."""

    class Severity(models.TextChoices):
        LOW = "low", "Low"
        MEDIUM = "medium", "Medium"
        HIGH = "high", "High"

    class Source(models.TextChoices):
        RULE_BASED = "rule_based", "Rule-based"
        AI_GENERATED = "ai_generated", "AI-generated"

    analysis = models.ForeignKey(
        JobAnalysis, on_delete=models.CASCADE, related_name="warnings"
    )
    category = models.CharField(max_length=60)
    message = models.CharField(max_length=500)
    severity = models.CharField(
        max_length=8, choices=Severity.choices, default=Severity.MEDIUM
    )
    source = models.CharField(
        max_length=14, choices=Source.choices, default=Source.RULE_BASED
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["id"]

    def __str__(self):
        return f"{self.category}: {self.message[:50]}"


class SavedAnalysis(models.Model):
    """A user bookmarking one of their analyses."""

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="saved_analyses",
    )
    analysis = models.ForeignKey(
        JobAnalysis, on_delete=models.CASCADE, related_name="saved_by"
    )
    note = models.CharField(max_length=300, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name_plural = "saved analyses"
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["user", "analysis"], name="unique_saved_analysis_per_user"
            )
        ]

    def __str__(self):
        return f"{self.user.email} saved analysis {self.analysis_id}"