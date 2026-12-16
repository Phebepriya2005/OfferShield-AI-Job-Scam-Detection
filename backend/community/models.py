import re

from django.conf import settings
from django.db import models

from companies.models import Company


def normalize_text(value):
    """Lower-case, strip punctuation and collapse spaces, for duplicate checks."""
    value = re.sub(r"[^a-z0-9\s]", "", (value or "").lower())
    return " ".join(value.split())


class CommunityReport(models.Model):
    """A user's report about a suspicious opportunity.

    A report is an UNVERIFIED claim by a user. It must never be shown
    as established fact. Only moderator-approved reports may be shown
    publicly, and always labelled as user reports.
    """

    class Status(models.TextChoices):
        PENDING = "pending", "Pending review"
        APPROVED = "approved", "Approved"
        REJECTED = "rejected", "Rejected"
        FLAGGED = "flagged", "Flagged (abusive or misleading)"

    reporter = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="reports",
    )
    company = models.ForeignKey(
        Company,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="reports",
    )
    company_name = models.CharField(max_length=200)
    job_title = models.CharField(max_length=200, blank=True)
    ad_details = models.TextField(blank=True)
    description = models.TextField()

    status = models.CharField(
        max_length=10, choices=Status.choices, default=Status.PENDING
    )
    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="reviewed_reports",
    )
    review_note = models.CharField(max_length=500, blank=True)
    reviewed_at = models.DateTimeField(null=True, blank=True)

    # "company|job title" in normalized form, used to spot duplicates
    duplicate_key = models.CharField(max_length=420, db_index=True, editable=False)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["status"]),
            models.Index(fields=["company", "status"]),
        ]
        constraints = [
            # The same person cannot report the same company + job twice
            models.UniqueConstraint(
                fields=["reporter", "duplicate_key"],
                name="unique_report_per_reporter_and_posting",
            )
        ]

    def save(self, *args, **kwargs):
        self.duplicate_key = (
            f"{normalize_text(self.company_name)}|{normalize_text(self.job_title)}"
        )
        super().save(*args, **kwargs)

    def __str__(self):
        return f"Report on {self.company_name} ({self.get_status_display()})"


class ReportEvidence(models.Model):
    """A file attached to a report (screenshot, PDF, etc.)."""

    report = models.ForeignKey(
        CommunityReport, on_delete=models.CASCADE, related_name="evidence"
    )
    file = models.FileField(upload_to="evidence/%Y/%m/")
    original_name = models.CharField(max_length=255)
    content_type = models.CharField(max_length=100, blank=True)
    size = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name_plural = "report evidence"
        ordering = ["id"]

    def __str__(self):
        return f"{self.original_name} (report {self.report_id})"