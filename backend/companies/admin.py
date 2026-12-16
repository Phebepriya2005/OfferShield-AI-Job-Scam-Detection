from django.contrib import admin

from .models import Company, CompanyVerification


@admin.register(Company)
class CompanyAdmin(admin.ModelAdmin):
    list_display = ("name", "website", "email_domain", "created_at")
    search_fields = ("name", "normalized_name", "website")


@admin.register(CompanyVerification)
class CompanyVerificationAdmin(admin.ModelAdmin):
    list_display = (
        "company",
        "website_status",
        "https_status",
        "domain_status",
        "email_domain_status",
        "checked_at",
    )
    list_filter = ("website_status", "https_status")
    search_fields = ("company__name",)