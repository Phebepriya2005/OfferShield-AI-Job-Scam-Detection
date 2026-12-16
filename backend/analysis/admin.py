from django.contrib import admin

from .models import AnalysisWarning, JobAnalysis, SavedAnalysis


class AnalysisWarningInline(admin.TabularInline):
    model = AnalysisWarning
    extra = 0


@admin.register(JobAnalysis)
class JobAnalysisAdmin(admin.ModelAdmin):
    list_display = (
        "job_title",
        "company_name",
        "user",
        "risk_score",
        "risk_level",
        "ai_status",
        "created_at",
    )
    list_filter = ("risk_level", "source", "ai_status")
    search_fields = ("job_title", "company_name", "user__email")
    inlines = [AnalysisWarningInline]


@admin.register(SavedAnalysis)
class SavedAnalysisAdmin(admin.ModelAdmin):
    list_display = ("user", "analysis", "created_at")
    search_fields = ("user__email",)