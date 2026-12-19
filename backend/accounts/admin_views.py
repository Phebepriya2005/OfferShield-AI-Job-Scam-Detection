from django.db import transaction
from django.db.models import Q
from rest_framework import generics, serializers
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response
from rest_framework_simplejwt.token_blacklist.models import (
    BlacklistedToken,
    OutstandingToken,
)

from dashboard.models import AuditLog
from notifications.models import Notification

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
            "is_superuser",
            "date_joined",
            "last_login",
        )
        read_only_fields = fields


class AdminUserUpdateSerializer(serializers.Serializer):
    """The only two things an administrator can change about a user."""

    role = serializers.ChoiceField(choices=User.Role.choices, required=False)
    is_active = serializers.BooleanField(required=False)

    def validate(self, attrs):
        if not attrs:
            raise serializers.ValidationError(
                "Provide a role or an active status to change."
            )
        return attrs


class AdminUserListView(generics.ListAPIView):
    """GET /api/admin/users/ - administrators only.

    Filters: ?role=moderator  ?is_active=true|false  ?q=search text
    """

    serializer_class = AdminUserSerializer
    permission_classes = [IsAdminRole]

    def get_queryset(self):
        queryset = User.objects.all().order_by("-date_joined")
        params = self.request.query_params

        role = params.get("role")
        if role in User.Role.values:
            queryset = queryset.filter(role=role)

        active = params.get("is_active")
        if active in ("true", "false"):
            queryset = queryset.filter(is_active=(active == "true"))

        search = params.get("q", "").strip()[:100]
        if search:
            queryset = queryset.filter(
                Q(email__icontains=search)
                | Q(first_name__icontains=search)
                | Q(last_name__icontains=search)
            )
        return queryset


class AdminUserDetailView(generics.RetrieveUpdateAPIView):
    """GET or PATCH /api/admin/users/<id>/ - administrators only.

    PATCH accepts only `role` and `is_active`.
    """

    serializer_class = AdminUserSerializer
    permission_classes = [IsAdminRole]
    queryset = User.objects.all()
    http_method_names = ["get", "patch", "head", "options"]

    def update(self, request, *args, **kwargs):
        target = self.get_object()
        serializer = AdminUserUpdateSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        if target.pk == request.user.pk:
            raise PermissionDenied("You cannot change your own role or active status.")
        if target.is_superuser:
            raise PermissionDenied(
                "Superuser accounts can only be changed in the Django admin site."
            )

        ip_address = request.META.get("REMOTE_ADDR") or None
        changed = []

        with transaction.atomic():
            new_role = data.get("role")
            if new_role is not None and new_role != target.role:
                old_role = target.role
                target.role = new_role
                changed.append("role")
                AuditLog.objects.create(
                    actor=request.user,
                    action="user.role_change",
                    target_type="User",
                    target_id=str(target.pk),
                    metadata={"from": old_role, "to": new_role},
                    ip_address=ip_address,
                )
                Notification.objects.create(
                    user=target,
                    title="Your role was changed",
                    message=(
                        f"An administrator changed your role to {User.Role(new_role).label}. "
                        "Reload the page to see your new menu."
                    ),
                    link="/dashboard",
                )

            new_active = data.get("is_active")
            deactivated = False
            if new_active is not None and new_active != target.is_active:
                target.is_active = new_active
                changed.append("is_active")
                deactivated = not new_active
                AuditLog.objects.create(
                    actor=request.user,
                    action="user.activate" if new_active else "user.deactivate",
                    target_type="User",
                    target_id=str(target.pk),
                    metadata={},
                    ip_address=ip_address,
                )

            if changed:
                target.save(update_fields=changed)

            if deactivated:
                # Sign the person out everywhere: blacklist every refresh token
                for outstanding in OutstandingToken.objects.filter(user=target):
                    BlacklistedToken.objects.get_or_create(token=outstanding)

        return Response(AdminUserSerializer(target).data)