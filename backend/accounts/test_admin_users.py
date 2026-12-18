from django.core.cache import cache
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APIClient, APITestCase

from accounts.models import User
from dashboard.models import AuditLog

PASSWORD = "Shield#Test2026"


def make_user(email, role=User.Role.JOB_SEEKER, **extra):
    return User.objects.create_user(email=email, password=PASSWORD, role=role, **extra)


def login(email):
    """Log in through the real endpoint; returns a client holding the tokens."""
    client = APIClient()
    response = client.post(reverse("login"), {"email": email, "password": PASSWORD})
    return client, response


class AdminUserListTests(APITestCase):
    def setUp(self):
        cache.clear()
        self.admin = make_user("admin@example.com", User.Role.ADMIN)
        self.seeker = make_user("seeker@example.com", first_name="Priya")
        self.moderator = make_user("mod@example.com", User.Role.MODERATOR)
        self.inactive = make_user("gone@example.com", is_active=False)
        self.client.force_authenticate(self.admin)
        self.url = reverse("admin-users")

    def test_search_by_email_and_by_name(self):
        by_email = self.client.get(self.url, {"q": "seek"})
        self.assertEqual([item["email"] for item in by_email.data["results"]], ["seeker@example.com"])
        by_name = self.client.get(self.url, {"q": "priya"})
        self.assertEqual(by_name.data["count"], 1)

    def test_filter_by_active_status(self):
        inactive = self.client.get(self.url, {"is_active": "false"})
        self.assertEqual(inactive.data["count"], 1)
        self.assertEqual(inactive.data["results"][0]["email"], "gone@example.com")
        active = self.client.get(self.url, {"is_active": "true"})
        self.assertEqual(active.data["count"], 3)

    def test_filters_can_be_combined(self):
        response = self.client.get(self.url, {"role": "moderator", "q": "mod"})
        self.assertEqual(response.data["count"], 1)

    def test_list_includes_superuser_flag(self):
        item = self.client.get(self.url).data["results"][0]
        self.assertIn("is_superuser", item)

    def test_non_admins_cannot_list(self):
        for user in (self.seeker, self.moderator):
            self.client.force_authenticate(user)
            self.assertEqual(self.client.get(self.url).status_code, status.HTTP_403_FORBIDDEN)


class AdminUserUpdateTests(APITestCase):
    def setUp(self):
        cache.clear()
        self.admin = make_user("admin@example.com", User.Role.ADMIN)
        self.seeker = make_user("seeker@example.com")
        self.moderator = make_user("mod@example.com", User.Role.MODERATOR)
        self.root = User.objects.create_superuser(email="root@example.com", password=PASSWORD)
        self.client.force_authenticate(self.admin)

    def url(self, user):
        return reverse("admin-user-detail", args=[user.pk])

    def patch(self, user, **data):
        return self.client.patch(self.url(user), data, format="json")

    # --- reading ---

    def test_admin_can_read_a_user(self):
        response = self.client.get(self.url(self.seeker))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["email"], "seeker@example.com")

    def test_unknown_user_is_404(self):
        response = self.client.patch(
            reverse("admin-user-detail", args=[999999]), {"role": "moderator"}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    # --- who may change things ---

    def test_anonymous_gets_401(self):
        self.client.force_authenticate(None)
        self.assertEqual(
            self.patch(self.seeker, role="admin").status_code, status.HTTP_401_UNAUTHORIZED
        )

    def test_job_seekers_and_moderators_get_403(self):
        for user in (self.seeker, self.moderator):
            self.client.force_authenticate(user)
            self.assertEqual(
                self.patch(self.moderator, role="admin").status_code, status.HTTP_403_FORBIDDEN
            )
        self.moderator.refresh_from_db()
        self.assertEqual(self.moderator.role, User.Role.MODERATOR)

    def test_put_is_not_allowed(self):
        response = self.client.put(self.url(self.seeker), {"role": "admin"}, format="json")
        self.assertEqual(response.status_code, status.HTTP_405_METHOD_NOT_ALLOWED)

    # --- changing a role ---

    def test_promote_a_job_seeker_to_moderator(self):
        response = self.patch(self.seeker, role="moderator")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["role"], "moderator")
        self.seeker.refresh_from_db()
        self.assertEqual(self.seeker.role, User.Role.MODERATOR)

        log = AuditLog.objects.get(action="user.role_change")
        self.assertEqual(log.actor, self.admin)
        self.assertEqual(log.target_type, "User")
        self.assertEqual(log.target_id, str(self.seeker.pk))
        self.assertEqual(log.metadata, {"from": "job_seeker", "to": "moderator"})

    def test_role_change_never_grants_django_admin_access(self):
        self.patch(self.seeker, role="admin")
        self.seeker.refresh_from_db()
        self.assertEqual(self.seeker.role, User.Role.ADMIN)
        self.assertFalse(self.seeker.is_staff)
        self.assertFalse(self.seeker.is_superuser)

    def test_setting_the_same_role_changes_nothing_and_logs_nothing(self):
        response = self.patch(self.seeker, role="job_seeker")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(AuditLog.objects.count(), 0)

    def test_invalid_role_is_rejected(self):
        for value in ("owner", "", "ADMIN"):
            response = self.patch(self.seeker, role=value)
            self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST, value)
        self.seeker.refresh_from_db()
        self.assertEqual(self.seeker.role, User.Role.JOB_SEEKER)

    def test_empty_request_is_rejected(self):
        self.assertEqual(self.patch(self.seeker).status_code, status.HTTP_400_BAD_REQUEST)

    def test_only_role_and_active_status_can_be_changed(self):
        self.patch(self.seeker, role="moderator", email="hacked@example.com", is_superuser=True)
        self.seeker.refresh_from_db()
        self.assertEqual(self.seeker.email, "seeker@example.com")
        self.assertFalse(self.seeker.is_superuser)

    def test_role_change_takes_effect_on_the_next_request(self):
        client, response = login("seeker@example.com")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        client.credentials(HTTP_AUTHORIZATION=f"Bearer {response.data['access']}")
        queue = reverse("admin-report-list")

        self.assertEqual(client.get(queue).status_code, status.HTTP_403_FORBIDDEN)
        self.patch(self.seeker, role="moderator")
        self.assertEqual(client.get(queue).status_code, status.HTTP_200_OK)
        self.patch(self.seeker, role="job_seeker")
        self.assertEqual(client.get(queue).status_code, status.HTTP_403_FORBIDDEN)

    # --- protections ---

    def test_admin_cannot_change_their_own_account(self):
        for payload in ({"role": "job_seeker"}, {"is_active": False}):
            response = self.patch(self.admin, **payload)
            self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN, payload)
        self.admin.refresh_from_db()
        self.assertEqual(self.admin.role, User.Role.ADMIN)
        self.assertTrue(self.admin.is_active)

    def test_superuser_accounts_cannot_be_changed_here(self):
        for payload in ({"role": "job_seeker"}, {"is_active": False}):
            response = self.patch(self.root, **payload)
            self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN, payload)
        self.root.refresh_from_db()
        self.assertTrue(self.root.is_active)

    # --- deactivating and reactivating ---

    def test_deactivating_signs_the_user_out_everywhere(self):
        target_client, response = login("seeker@example.com")
        access, refresh = response.data["access"], response.data["refresh"]
        target_client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
        self.assertEqual(target_client.get(reverse("profile")).status_code, status.HTTP_200_OK)

        result = self.patch(self.seeker, is_active=False)
        self.assertEqual(result.status_code, status.HTTP_200_OK)
        self.assertFalse(result.data["is_active"])

        # The old access token no longer works
        self.assertEqual(
            target_client.get(reverse("profile")).status_code, status.HTTP_401_UNAUTHORIZED
        )
        # The refresh token is blacklisted
        refreshed = APIClient().post(reverse("token-refresh"), {"refresh": refresh})
        self.assertEqual(refreshed.status_code, status.HTTP_401_UNAUTHORIZED)
        # A new login is refused
        _, new_login = login("seeker@example.com")
        self.assertEqual(new_login.status_code, status.HTTP_401_UNAUTHORIZED)

        log = AuditLog.objects.get(action="user.deactivate")
        self.assertEqual(log.actor, self.admin)
        self.assertEqual(log.target_id, str(self.seeker.pk))

    def test_reactivating_lets_the_user_log_in_again(self):
        self.patch(self.seeker, is_active=False)
        result = self.patch(self.seeker, is_active=True)
        self.assertEqual(result.status_code, status.HTTP_200_OK)
        self.assertTrue(result.data["is_active"])

        _, response = login("seeker@example.com")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(AuditLog.objects.filter(action="user.activate").count(), 1)

    def test_role_and_status_can_change_in_one_request(self):
        response = self.patch(self.seeker, role="moderator", is_active=False)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.seeker.refresh_from_db()
        self.assertEqual(self.seeker.role, User.Role.MODERATOR)
        self.assertFalse(self.seeker.is_active)
        self.assertEqual(AuditLog.objects.count(), 2)