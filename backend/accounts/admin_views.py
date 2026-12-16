from rest_framework import generics, serializers

from .models import User
from .permissions import IsAdminRole


class AdminUserSerializer(serializers.ModelSerializer):
    """Read-only view of a user, for the administrator's user list."""

    class Meta:
        model = User
        fields = (
            "id",
            "email",
            "first_name",
            "last_name",
            "role",
            "is_active",
            "date_joined",
            "last_login",
        )
        read_only_fields = fields


class AdminUserListView(generics.ListAPIView):
    """GET /api/admin/users/ - administrators only.

    Optional filter: /api/admin/users/?role=moderator
    """

    serializer_class = AdminUserSerializer
    permission_classes = [IsAdminRole]

    def get_queryset(self):
        queryset = User.objects.all().order_by("-date_joined")
        role = self.request.query_params.get("role")
        if role in User.Role.values:
            queryset = queryset.filter(role=role)
        return queryset