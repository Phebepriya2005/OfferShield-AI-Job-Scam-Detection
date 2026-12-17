from django.core.cache import cache
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from accounts.models import User

from .models import JobAnalysis, SavedAnalysis

PASSWORD = "Shield#Test2026"


def make_analysis(user, title):
    return JobAnalysis.objects.create(
        user=user,
        job_title=title,
        description="A description that is long enough to be valid.",
        risk_score=10,
        risk_level="lower",
    )


class SavedIdTests(APITestCase):
    def setUp(self):
        cache.clear()
        self.user = User.objects.create_user(email="seeker@example.com", password=PASSWORD)
        self.saved_analysis = make_analysis(self.user, "Saved one")
        self.plain_analysis = make_analysis(self.user, "Plain one")
        self.saved_row = SavedAnalysis.objects.create(user=self.user, analysis=self.saved_analysis)
        self.client.force_authenticate(self.user)

    def test_list_includes_saved_id_only_for_saved_items(self):
        response = self.client.get(reverse("analysis-list"))
        items = {item["job_title"]: item for item in response.data["results"]}
        self.assertEqual(items["Saved one"]["saved_id"], self.saved_row.pk)
        self.assertTrue(items["Saved one"]["is_saved"])
        self.assertIsNone(items["Plain one"]["saved_id"])
        self.assertFalse(items["Plain one"]["is_saved"])

    def test_detail_includes_saved_id(self):
        response = self.client.get(reverse("analysis-detail", args=[self.saved_analysis.pk]))
        self.assertEqual(response.data["saved_id"], self.saved_row.pk)

    def test_saved_id_from_the_list_can_be_used_to_unsave(self):
        listing = self.client.get(reverse("analysis-list"), {"saved": "true"})
        saved_id = listing.data["results"][0]["saved_id"]

        response = self.client.delete(reverse("saved-detail", args=[saved_id]))
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)

        after = self.client.get(reverse("analysis-list"))
        items = {item["job_title"]: item for item in after.data["results"]}
        self.assertFalse(items["Saved one"]["is_saved"])
        self.assertIsNone(items["Saved one"]["saved_id"])

    def test_another_users_saved_items_do_not_show_as_saved(self):
        other = User.objects.create_user(email="other@example.com", password=PASSWORD)
        SavedAnalysis.objects.create(user=other, analysis=self.plain_analysis)  # other user's row
        response = self.client.get(reverse("analysis-list"))
        items = {item["job_title"]: item for item in response.data["results"]}
        # plain_analysis belongs to self.user; the other user's save row is not theirs to see
        self.assertIsNone(items["Plain one"]["saved_id"])

    def test_new_analysis_has_no_saved_id(self):
        response = self.client.post(
            reverse("analysis-list"),
            {"description": "Hiring a data entry operator for our office, apply soon."},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertIsNone(response.data["saved_id"])
        self.assertFalse(response.data["is_saved"])