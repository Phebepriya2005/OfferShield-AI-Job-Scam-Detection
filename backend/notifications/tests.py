from django.core.cache import cache
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from accounts.models import User

from .models import Feedback, Notification

PASSWORD = "Shield#Test2026"


def make_user(email, role=User.Role.JOB_SEEKER):
    return User.objects.create_user(email=email, password=PASSWORD, role=role)


def make_notification(user, title="A title", is_read=False, link=""):
    return Notification.objects.create(
        user=user, title=title, message="A message for the person.", is_read=is_read, link=link
    )


class NotificationListTests(APITestCase):
    def setUp(self):
        self.user = make_user("seeker@example.com")
        self.other = make_user("other@example.com")
        self.client.force_authenticate(self.user)
        self.url = reverse("notification-list")

    def test_requires_authentication(self):
        self.client.force_authenticate(None)
        self.assertEqual(self.client.get(self.url).status_code, status.HTTP_401_UNAUTHORIZED)

    def test_lists_only_own_notifications_newest_first(self):
        make_notification(self.user, "First")
        make_notification(self.user, "Second")
        make_notification(self.other, "Theirs")

        response = self.client.get(self.url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["count"], 2)
        self.assertEqual([item["title"] for item in response.data["results"]], ["Second", "First"])

    def test_unread_filter(self):
        make_notification(self.user, "Unread one")
        make_notification(self.user, "Read one", is_read=True)

        response = self.client.get(self.url, {"unread": "true"})
        self.assertEqual(response.data["count"], 1)
        self.assertEqual(response.data["results"][0]["title"], "Unread one")

    def test_items_expose_only_safe_fields(self):
        make_notification(self.user, link="/reports/1")
        item = self.client.get(self.url).data["results"][0]
        self.assertEqual(
            set(item), {"id", "title", "message", "link", "is_read", "created_at"}
        )

    def test_results_are_paginated(self):
        for number in range(12):
            make_notification(self.user, f"Notification {number}")
        first = self.client.get(self.url)
        self.assertEqual(first.data["count"], 12)
        self.assertEqual(len(first.data["results"]), 10)
        second = self.client.get(self.url, {"page": 2})
        self.assertEqual(len(second.data["results"]), 2)


class UnreadCountTests(APITestCase):
    def setUp(self):
        self.user = make_user("seeker@example.com")
        self.other = make_user("other@example.com")
        self.client.force_authenticate(self.user)
        self.url = reverse("notification-unread-count")

    def test_requires_authentication(self):
        self.client.force_authenticate(None)
        self.assertEqual(self.client.get(self.url).status_code, status.HTTP_401_UNAUTHORIZED)

    def test_a_new_user_has_zero(self):
        self.assertEqual(self.client.get(self.url).data, {"count": 0})

    def test_counts_only_own_unread_notifications(self):
        make_notification(self.user)
        make_notification(self.user)
        make_notification(self.user, is_read=True)
        make_notification(self.other)
        self.assertEqual(self.client.get(self.url).data, {"count": 2})


class NotificationDetailTests(APITestCase):
    def setUp(self):
        self.user = make_user("seeker@example.com")
        self.other = make_user("other@example.com")
        self.mine = make_notification(self.user, "Mine")
        self.theirs = make_notification(self.other, "Theirs")
        self.client.force_authenticate(self.user)

    def url(self, notification):
        return reverse("notification-detail", args=[notification.pk])

    def patch(self, notification, data):
        return self.client.patch(self.url(notification), data, format="json")

    def test_requires_authentication(self):
        self.client.force_authenticate(None)
        self.assertEqual(
            self.patch(self.mine, {"is_read": True}).status_code, status.HTTP_401_UNAUTHORIZED
        )

    def test_mark_as_read_and_back_to_unread(self):
        response = self.patch(self.mine, {"is_read": True})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data["is_read"])
        self.mine.refresh_from_db()
        self.assertTrue(self.mine.is_read)

        response = self.patch(self.mine, {"is_read": False})
        self.assertFalse(response.data["is_read"])
        self.mine.refresh_from_db()
        self.assertFalse(self.mine.is_read)

    def test_other_peoples_notifications_are_404(self):
        self.assertEqual(
            self.patch(self.theirs, {"is_read": True}).status_code, status.HTTP_404_NOT_FOUND
        )
        self.assertEqual(
            self.client.delete(self.url(self.theirs)).status_code, status.HTTP_404_NOT_FOUND
        )
        self.theirs.refresh_from_db()
        self.assertFalse(self.theirs.is_read)

    def test_invalid_bodies_are_rejected(self):
        for body in ({}, {"is_read": "maybe"}, {"is_read": None}):
            self.assertEqual(
                self.patch(self.mine, body).status_code, status.HTTP_400_BAD_REQUEST, body
            )

    def test_nothing_but_the_read_flag_can_be_changed(self):
        self.patch(self.mine, {"is_read": True, "title": "Hacked", "user": self.other.pk})
        self.mine.refresh_from_db()
        self.assertEqual(self.mine.title, "Mine")
        self.assertEqual(self.mine.user, self.user)

    def test_delete_own_notification(self):
        response = self.client.delete(self.url(self.mine))
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(Notification.objects.filter(pk=self.mine.pk).exists())

    def test_put_is_not_allowed(self):
        response = self.client.put(self.url(self.mine), {"is_read": True}, format="json")
        self.assertEqual(response.status_code, status.HTTP_405_METHOD_NOT_ALLOWED)


class MarkAllReadTests(APITestCase):
    def setUp(self):
        self.user = make_user("seeker@example.com")
        self.other = make_user("other@example.com")
        self.client.force_authenticate(self.user)
        self.url = reverse("notification-mark-all-read")

    def test_requires_authentication(self):
        self.client.force_authenticate(None)
        self.assertEqual(self.client.post(self.url).status_code, status.HTTP_401_UNAUTHORIZED)

    def test_marks_only_own_unread_notifications(self):
        make_notification(self.user)
        make_notification(self.user)
        make_notification(self.user, is_read=True)
        theirs = make_notification(self.other)

        response = self.client.post(self.url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data, {"updated": 2})
        self.assertFalse(Notification.objects.filter(user=self.user, is_read=False).exists())
        theirs.refresh_from_db()
        self.assertFalse(theirs.is_read)

    def test_running_it_again_updates_nothing(self):
        make_notification(self.user)
        self.client.post(self.url)
        self.assertEqual(self.client.post(self.url).data, {"updated": 0})


class FeedbackTests(APITestCase):
    def setUp(self):
        cache.clear()  # reset rate-limit counters between tests
        self.user = make_user("seeker@example.com")
        self.client.force_authenticate(self.user)
        self.url = reverse("feedback-create")
        self.payload = {
            "category": "bug",
            "message": "The score page was confusing to read.",
            "rating": 4,
        }

    def post(self, **overrides):
        return self.client.post(self.url, dict(self.payload, **overrides), format="json")

    def test_requires_authentication(self):
        self.client.force_authenticate(None)
        self.assertEqual(self.post().status_code, status.HTTP_401_UNAUTHORIZED)

    def test_feedback_is_saved_for_the_user(self):
        response = self.post()
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        feedback = Feedback.objects.get()
        self.assertEqual(feedback.user, self.user)
        self.assertEqual(feedback.category, "bug")
        self.assertEqual(feedback.rating, 4)
        self.assertEqual(feedback.message, "The score page was confusing to read.")
        self.assertEqual(response.data["id"], feedback.pk)

    def test_category_defaults_to_general_and_rating_is_optional(self):
        response = self.client.post(
            self.url, {"message": "A suggestion that is long enough."}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        feedback = Feedback.objects.get()
        self.assertEqual(feedback.category, "general")
        self.assertIsNone(feedback.rating)

    def test_rating_can_be_null(self):
        self.assertEqual(self.post(rating=None).status_code, status.HTTP_201_CREATED)

    def test_the_sender_cannot_be_chosen(self):
        other = make_user("other@example.com")
        self.post(user=other.pk)
        self.assertEqual(Feedback.objects.get().user, self.user)

    def test_message_is_trimmed(self):
        self.post(message="   Padded feedback message.   ")
        self.assertEqual(Feedback.objects.get().message, "Padded feedback message.")

    def test_invalid_input_is_rejected(self):
        bad = [
            {"message": "Too short"},
            {"message": " " * 20},
            {"message": "x" * 2001},
            {"category": "complaint"},
            {"rating": 0},
            {"rating": 6},
            {"rating": "great"},
        ]
        for overrides in bad:
            # Every request counts toward the hourly limit, even a rejected one,
            # so the counter is reset to test each bad input on its own.
            cache.clear()
            response = self.post(**overrides)
            self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST, overrides)
        self.assertEqual(Feedback.objects.count(), 0)

    def test_feedback_is_rate_limited(self):
        for _ in range(5):
            self.assertEqual(self.post().status_code, status.HTTP_201_CREATED)
        self.assertEqual(self.post().status_code, status.HTTP_429_TOO_MANY_REQUESTS)

    def test_rejected_requests_count_toward_the_limit_too(self):
        for _ in range(5):
            self.assertEqual(self.post(message="short").status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(self.post().status_code, status.HTTP_429_TOO_MANY_REQUESTS)
        self.assertEqual(Feedback.objects.count(), 0)


class RoleChangeNotificationTests(APITestCase):
    def setUp(self):
        self.admin = make_user("admin@example.com", User.Role.ADMIN)
        self.seeker = make_user("seeker@example.com")
        self.client.force_authenticate(self.admin)

    def change(self, target, **data):
        return self.client.patch(
            reverse("admin-user-detail", args=[target.pk]), data, format="json"
        )

    def test_a_role_change_notifies_the_person(self):
        self.assertEqual(self.change(self.seeker, role="moderator").status_code, status.HTTP_200_OK)
        notification = Notification.objects.get(user=self.seeker)
        self.assertEqual(notification.title, "Your role was changed")
        self.assertIn("Moderator", notification.message)
        self.assertEqual(notification.link, "/dashboard")
        self.assertFalse(notification.is_read)

    def test_the_person_sees_it_in_their_inbox(self):
        self.change(self.seeker, role="moderator")
        self.client.force_authenticate(self.seeker)
        listing = self.client.get(reverse("notification-list"))
        self.assertEqual(listing.data["count"], 1)
        self.assertEqual(self.client.get(reverse("notification-unread-count")).data, {"count": 1})

    def test_setting_the_same_role_sends_nothing(self):
        self.change(self.seeker, role="job_seeker")
        self.assertEqual(Notification.objects.count(), 0)

    def test_a_refused_change_sends_nothing(self):
        response = self.change(self.admin, role="job_seeker")  # administrators cannot change themselves
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(Notification.objects.count(), 0)

    def test_deactivation_alone_sends_nothing(self):
        self.change(self.seeker, is_active=False)
        self.assertEqual(Notification.objects.count(), 0)