from django.core.cache import cache
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from accounts.models import User

PASSWORD = "Shield#Test2026"
EMAIL = "lock@example.com"


class LoginLockoutTests(APITestCase):
    def setUp(self):
        cache.clear()
        self.addCleanup(cache.clear)
        self.user = User.objects.create_user(email=EMAIL, password=PASSWORD)
        self.other = User.objects.create_user(email="other@example.com", password=PASSWORD)
        self.url = reverse("login")

    def attempt(self, email=EMAIL, password="wrong-password", **extra):
        return self.client.post(self.url, {"email": email, "password": password}, **extra)

    def fail_times(self, count, **kwargs):
        for _ in range(count):
            self.assertEqual(self.attempt(**kwargs).status_code, status.HTTP_401_UNAUTHORIZED)

    def lock_out(self, email):
        """Fail five times, then return the response of the refused sixth attempt."""
        self.fail_times(5, email=email)
        response = self.attempt(email=email)
        self.assertEqual(response.status_code, status.HTTP_429_TOO_MANY_REQUESTS)
        return response

    def test_five_wrong_passwords_lock_the_account_on_that_address(self):
        self.fail_times(5)
        locked = self.attempt()
        self.assertEqual(locked.status_code, status.HTTP_429_TOO_MANY_REQUESTS)
        self.assertEqual(locked["Retry-After"], "900")
        self.assertIn("Too many failed login attempts", locked.data["detail"])

    def test_the_right_password_is_refused_while_locked(self):
        self.fail_times(5)
        response = self.attempt(password=PASSWORD)
        self.assertEqual(response.status_code, status.HTTP_429_TOO_MANY_REQUESTS)
        self.assertNotIn("access", response.data)

    def test_four_failures_do_not_lock(self):
        self.fail_times(4)
        self.assertEqual(self.attempt(password=PASSWORD).status_code, status.HTTP_200_OK)

    def test_a_successful_login_resets_the_counter(self):
        self.fail_times(4)
        self.assertEqual(self.attempt(password=PASSWORD).status_code, status.HTTP_200_OK)
        self.fail_times(4)
        self.assertEqual(self.attempt(password=PASSWORD).status_code, status.HTTP_200_OK)

    def test_other_accounts_are_not_affected(self):
        self.fail_times(5)
        response = self.attempt(email="other@example.com", password=PASSWORD)
        self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_other_addresses_are_not_affected(self):
        self.fail_times(5)
        response = self.attempt(password=PASSWORD, REMOTE_ADDR="10.9.9.9")
        self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_email_capitalization_does_not_dodge_the_lockout(self):
        self.fail_times(5, email="LOCK@Example.com")
        response = self.attempt(email=EMAIL, password=PASSWORD)
        self.assertEqual(response.status_code, status.HTTP_429_TOO_MANY_REQUESTS)

    def test_faked_forwarding_headers_do_not_dodge_the_lockout(self):
        for number in range(5):
            response = self.attempt(HTTP_X_FORWARDED_FOR=f"203.0.113.{number}")
            self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)
        response = self.attempt(HTTP_X_FORWARDED_FOR="203.0.113.99")
        self.assertEqual(response.status_code, status.HTTP_429_TOO_MANY_REQUESTS)

    def test_unknown_emails_lock_exactly_like_real_ones(self):
        real = self.lock_out(EMAIL)
        unknown = self.lock_out("nobody@example.com")
        # The lockout must never reveal whether an account exists
        self.assertEqual(real.data["detail"], unknown.data["detail"])
        self.assertEqual(real["Retry-After"], unknown["Retry-After"])

    def test_odd_input_does_not_crash_the_login(self):
        for body in (
            {"email": {"a": 1}, "password": "x"},
            {"email": ["a"], "password": "x"},
            {"password": "x"},
            {},
        ):
            response = self.client.post(self.url, body, format="json")
            self.assertIn(
                response.status_code,
                (status.HTTP_400_BAD_REQUEST, status.HTTP_401_UNAUTHORIZED),
                body,
            )

    def test_login_records_the_last_login_time(self):
        self.assertIsNone(self.user.last_login)
        self.assertEqual(self.attempt(password=PASSWORD).status_code, status.HTTP_200_OK)
        self.user.refresh_from_db()
        self.assertIsNotNone(self.user.last_login)