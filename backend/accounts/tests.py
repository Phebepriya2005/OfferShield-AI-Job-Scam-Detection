from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from .models import User, UserProfile

PASSWORD = "Shield#Test2026"


def make_user(email, role=User.Role.JOB_SEEKER):
    return User.objects.create_user(email=email, password=PASSWORD, role=role)


class RegistrationTests(APITestCase):
    def payload(self, **overrides):
        data = {
            "email": "new@example.com",
            "password": PASSWORD,
            "confirm_password": PASSWORD,
            "first_name": "New",
            "last_name": "User",
        }
        data.update(overrides)
        return data

    def test_register_creates_job_seeker_with_tokens(self):
        response = self.client.post(reverse("register"), self.payload())
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertIn("access", response.data)
        self.assertIn("refresh", response.data)
        self.assertEqual(response.data["user"]["role"], "job_seeker")

    def test_register_creates_profile_automatically(self):
        self.client.post(reverse("register"), self.payload())
        user = User.objects.get(email="new@example.com")
        self.assertTrue(UserProfile.objects.filter(user=user).exists())

    def test_register_ignores_role_sent_by_client(self):
        response = self.client.post(
            reverse("register"), self.payload(role="admin")
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        user = User.objects.get(email="new@example.com")
        self.assertEqual(user.role, User.Role.JOB_SEEKER)
        self.assertFalse(user.is_staff)

    def test_register_rejects_duplicate_email(self):
        make_user("new@example.com")
        response = self.client.post(reverse("register"), self.payload())
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_register_rejects_password_mismatch(self):
        response = self.client.post(
            reverse("register"), self.payload(confirm_password="Different#123")
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_register_rejects_weak_password(self):
        response = self.client.post(
            reverse("register"),
            self.payload(password="12345678", confirm_password="12345678"),
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_password_is_stored_hashed(self):
        self.client.post(reverse("register"), self.payload())
        user = User.objects.get(email="new@example.com")
        self.assertNotEqual(user.password, PASSWORD)
        self.assertTrue(user.check_password(PASSWORD))


class AuthenticationTests(APITestCase):
    def setUp(self):
        self.user = make_user("seeker@example.com")

    def test_login_returns_tokens_and_user(self):
        response = self.client.post(
            reverse("login"),
            {"email": "seeker@example.com", "password": PASSWORD},
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn("access", response.data)
        self.assertIn("refresh", response.data)
        self.assertEqual(response.data["user"]["email"], "seeker@example.com")

    def test_login_with_wrong_password_fails(self):
        response = self.client.post(
            reverse("login"),
            {"email": "seeker@example.com", "password": "wrong-password"},
        )
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_profile_requires_authentication(self):
        response = self.client.get(reverse("profile"))
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_profile_returns_own_details(self):
        self.client.force_authenticate(self.user)
        response = self.client.get(reverse("profile"))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["email"], "seeker@example.com")

    def test_profile_update_changes_name_and_profile(self):
        self.client.force_authenticate(self.user)
        response = self.client.patch(
            reverse("profile"),
            {"first_name": "Priya", "profile": {"college": "GEC Haveri"}},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.user.refresh_from_db()
        self.assertEqual(self.user.first_name, "Priya")
        self.assertEqual(self.user.profile.college, "GEC Haveri")

    def test_profile_update_cannot_change_role_or_email(self):
        self.client.force_authenticate(self.user)
        self.client.patch(
            reverse("profile"),
            {"role": "admin", "email": "hacker@example.com", "first_name": "X"},
            format="json",
        )
        self.user.refresh_from_db()
        self.assertEqual(self.user.role, User.Role.JOB_SEEKER)
        self.assertEqual(self.user.email, "seeker@example.com")

    def test_logout_blacklists_refresh_token(self):
        login = self.client.post(
            reverse("login"),
            {"email": "seeker@example.com", "password": PASSWORD},
        )
        access = login.data["access"]
        refresh = login.data["refresh"]

        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
        logout = self.client.post(reverse("logout"), {"refresh": refresh})
        self.assertEqual(logout.status_code, status.HTTP_204_NO_CONTENT)

        self.client.credentials()  # remove the Authorization header
        reuse = self.client.post(reverse("token-refresh"), {"refresh": refresh})
        self.assertEqual(reuse.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_logout_requires_refresh_token(self):
        self.client.force_authenticate(self.user)
        response = self.client.post(reverse("logout"), {})
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)


class RolePermissionTests(APITestCase):
    def setUp(self):
        self.seeker = make_user("seeker@example.com")
        self.moderator = make_user("mod@example.com", User.Role.MODERATOR)
        self.admin = make_user("admin@example.com", User.Role.ADMIN)
        self.url = reverse("admin-users")

    def test_anonymous_user_gets_401(self):
        response = self.client.get(self.url)
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_job_seeker_gets_403(self):
        self.client.force_authenticate(self.seeker)
        response = self.client.get(self.url)
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_moderator_gets_403_on_admin_endpoint(self):
        self.client.force_authenticate(self.moderator)
        response = self.client.get(self.url)
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_admin_can_list_users(self):
        self.client.force_authenticate(self.admin)
        response = self.client.get(self.url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["count"], 3)

    def test_admin_can_filter_users_by_role(self):
        self.client.force_authenticate(self.admin)
        response = self.client.get(self.url, {"role": "moderator"})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["count"], 1)
        self.assertEqual(response.data["results"][0]["email"], "mod@example.com")

    def test_role_helper_properties(self):
        self.assertFalse(self.seeker.is_moderator_role)
        self.assertTrue(self.moderator.is_moderator_role)
        self.assertFalse(self.moderator.is_admin_role)
        self.assertTrue(self.admin.is_moderator_role)
        self.assertTrue(self.admin.is_admin_role)