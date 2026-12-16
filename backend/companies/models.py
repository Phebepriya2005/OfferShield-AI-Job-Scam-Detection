from django.conf import settings
from django.db import models


class Company(models.Model):
    """A company that appears in analyses or community reports.

    A Company record only means the name has been seen on the platform.
    It does NOT mean the company is genuine or fraudulent.
    """

    name = models.CharField(max_length=200)
    # Lower-cased, trimmed name used to avoid duplicate company rows
    normalized_name = models.CharField(max_length=200, db_index=True)
    website = models.URLField(blank=True)
    email_domain = models.CharField(max_length=255, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name_plural = "companies"
        ordering = ["name"]

    def save(self, *args, **kwargs):
        self.normalized_name = " ".join(self.name.lower().split())
        super().save(*args, **kwargs)

    def __str__(self):
        return self.name


class CompanyVerification(models.Model):
    """The result of one automated company check.

    Each check uses three states instead of true/false, so we never
    pretend to know something we could not check:
    verified, unavailable, unverified.
    """

    class Status(models.TextChoices):
        VERIFIED = "verified", "Verified"
        UNAVAILABLE = "unavailable", "Unavailable"
        UNVERIFIED = "unverified", "Unverified"

    company = models.ForeignKey(
        Company, on_delete=models.CASCADE, related_name="verifications"
    )
    checked_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="company_checks",
    )
    website_status = models.CharField(
        max_length=12, choices=Status.choices, default=Status.UNVERIFIED
    )
    https_status = models.CharField(
        max_length=12, choices=Status.choices, default=Status.UNVERIFIED
    )
    domain_status = models.CharField(
        max_length=12, choices=Status.choices, default=Status.UNVERIFIED
    )
    email_domain_status = models.CharField(
        max_length=12, choices=Status.choices, default=Status.UNVERIFIED
    )
    notes = models.TextField(blank=True)
    checked_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-checked_at"]
        indexes = [models.Index(fields=["company", "-checked_at"])]

    def __str__(self):
        return f"Check of {self.company.name} on {self.checked_at:%Y-%m-%d}"