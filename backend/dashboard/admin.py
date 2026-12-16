from django.contrib import admin

from .models import AuditLog


@admin.register(AuditLog)
class AuditLogAdmin(admin.ModelAdmin):
    list_display = ("action", "actor", "target_type", "target_id", "created_at")
    list_filter = ("action",)
    search_fields = ("action", "actor__email")

    # The audit trail should not be edited by hand
    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False