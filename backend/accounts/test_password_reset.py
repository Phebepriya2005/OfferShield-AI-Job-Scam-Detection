import re

from django.contrib.auth.tokens import default_token_generator
from django.core import mail
from django.core.cache import cache
from django.urls import reverse
from django.utils.encoding import force_bytes
from django.utils.http import urlsafe_base64_encode
from rest_framework import status
from rest_framework.test import APITestCase

from .models import User

OLD_PASSWORD = "Shield#Test2026"
NEW_PASSWORD = "Brand#NewPass77"


class PasswordResetTests(APITestCase):
    def setUp(self):
        cache.clear()  # reset the rate-limit counters between tests
        self.user = User.objects.create_user(
            email="seeker@example.com", password=OLD_PASSWORD
        )

    def make_link_parts(self):
        uid = urlsafe_base64_encode(force_bytes(self.user.pk))
        token = default_token_generator.make_token(self.user)
        return uid, token

    def confirm(self, uid, token, password=NEW_PASSWORD, confirm=None):
        return self.client.post(
            reverse("password-reset-confirm"),
            {
                "uid": uid,
                "token": token,
                "password": password,
                "confirm_password": confirm or password,
            },
        )

    def login(self, password=OLD_PASSWORD):
        return self.client.post(
            reverse("login"), {"email": "seeker@example.com", "password": password}
        )

    # --- requesting a reset ---

    def test_request_sends_email_with_reset_link(self):
        response = self.client.post(
            reverse("password-reset"), {"email": "seeker@example.com"}
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn("/reset-password/", mail.outbox[0].body)
        self.assertEqual(mail.outbox[0].to, ["seeker@example.com"])

    def test_request_for_unknown_email_gives_same_answer_and_sends_nothing(self):
        known = self.client.post(
            reverse("password-reset"), {"email": "seeker@example.com"}
        )
        unknown = self.client.post(
            reverse("password-reset"), {"email": "nobody@example.com"}
        )
        self.assertEqual(unknown.status_code, status.HTTP_200_OK)
        self.assertEqual(known.data, unknown.data)
        self.assertEqual(len(mail.outbox), 1)  # only the known user got one

    def test_request_is_rate_limited(self):
        for _ in range(5):
            self.client.post(reverse("password-reset"), {"email": "a@example.com"})
        response = self.client.post(
            reverse("password-reset"), {"email": "a@example.com"}
        )
        self.assertEqual(response.status_code, status.HTTP_429_TOO_MANY_REQUESTS)

    # --- confirming a reset ---

    def test_confirm_with_emailed_link_changes_password(self):
        self.client.post(reverse("password-reset"), {"email": "seeker@example.com"})
        match = re.search(r"/reset-password/([^/\s]+)/([^/\s]+)", mail.outbox[0].body)
        uid, token = match.group(1), match.group(2)

        response = self.confirm(uid, token)
        self.assertEqual(response.status_code, status.HTTP_200_OK)

        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password(NEW_PASSWORD))
        self.assertFalse(self.user.check_password(OLD_PASSWORD))

    def test_reset_link_cannot_be_used_twice(self):
        uid, token = self.make_link_parts()
        first = self.confirm(uid, token)
        second = self.confirm(uid, token, password="Another#Pass88")
        self.assertEqual(first.status_code, status.HTTP_200_OK)
        self.assertEqual(second.status_code, status.HTTP_400_BAD_REQUEST)

    def test_confirm_rejects_invalid_token(self):
        uid, _ = self.make_link_parts()
        response = self.confirm(uid, "not-a-real-token")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_confirm_rejects_invalid_uid(self):
        _, token = self.make_link_parts()
        response = self.confirm("!!!", token)
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_confirm_rejects_password_mismatch(self):
        uid, token = self.make_link_parts()
        response = self.confirm(uid, token, confirm="Different#123")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_confirm_rejects_weak_password(self):
        uid, token = self.make_link_parts()
        response = self.confirm(uid, token, password="12345678")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_reset_signs_user_out_of_existing_sessions(self):
        login = self.login()
        old_refresh = login.data["refresh"]

        # Logging in updates the last-login time in the database. Reset links are
        # built partly from that time, so reload the user before making the link.
        self.user.refresh_from_db()
        uid, token = self.make_link_parts()
        self.assertEqual(self.confirm(uid, token).status_code, status.HTTP_200_OK)

        reuse = self.client.post(reverse("token-refresh"), {"refresh": old_refresh})
        self.assertEqual(reuse.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_logging_in_invalidates_an_unused_reset_link(self):
        # Standard Django behaviour: a reset link stops working once the person
        # logs in, because the link depends on the last-login time.
        uid, token = self.make_link_parts()
        self.assertEqual(self.login().status_code, status.HTTP_200_OK)

        response = self.confirm(uid, token)
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password(OLD_PASSWORD))

    def test_user_can_log_in_with_new_password(self):
        uid, token = self.make_link_parts()
        self.confirm(uid, token)
        response = self.login(password=NEW_PASSWORD)
        self.assertEqual(response.status_code, status.HTTP_200_OK)