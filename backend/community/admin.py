from django.contrib import admin

from .models import CommunityReport, ReportEvidence


class ReportEvidenceInline(admin.TabularInline):
    model = ReportEvidence
    extra = 0


@admin.register(CommunityReport)
class CommunityReportAdmin(admin.ModelAdmin):
    list_display = (
        "company_name",
        "job_title",
        "reporter",
        "status",
        "reviewed_by",
        "created_at",
    )
    list_filter = ("status",)
    search_fields = ("company_name", "job_title", "reporter__email")
    inlines = [ReportEvidenceInline]