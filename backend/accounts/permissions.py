from rest_framework.permissions import BasePermission


class IsAdminRole(BasePermission):
    """Allows only users whose role is Administrator."""

    message = "Administrator access is required."

    def has_permission(self, request, view):
        user = request.user
        return bool(user and user.is_authenticated and user.is_admin_role)


class IsModeratorRole(BasePermission):
    """Allows moderators and administrators."""

    message = "Moderator access is required."

    def has_permission(self, request, view):
        user = request.user
        return bool(user and user.is_authenticated and user.is_moderator_role)