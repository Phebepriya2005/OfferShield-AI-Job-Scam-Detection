from django.core.cache import cache
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from accounts.models import User

from .models import AnalysisWarning, JobAnalysis, SavedAnalysis
from .tests import LEGIT, SCAM

PASSWORD = "Shield#Test2026"


def make_user(email):
    return User.objects.create_user(email=email, password=PASSWORD)


def make_analysis(user, score=10, level="lower", title="Some job"):
    return JobAnalysis.objects.create(
        user=user,
        job_title=title,
        description="A description that is long enough to be valid.",
        risk_score=score,
        risk_level=level,
    )


class AnalysisCreateTests(APITestCase):
    def setUp(self):
        cache.clear()  # reset rate-limit counters between tests
        self.user = make_user("seeker@example.com")
        self.url = reverse("analysis-list")

    def test_requires_authentication(self):
        self.assertEqual(self.client.get(self.url).status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(
            self.client.post(self.url, SCAM, format="json").status_code,
            status.HTTP_401_UNAUTHORIZED,
        )

    def test_scam_posting_returns_full_result_and_is_stored(self):
        self.client.force_authenticate(self.user)
        response = self.client.post(self.url, SCAM, format="json")

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        data = response.data
        self.assertGreaterEqual(data["risk_score"], 80)
        self.assertEqual(data["risk_level"], "very_high")
        self.assertEqual(data["risk_label"], "Very High Risk")
        self.assertTrue(data["warning_signs"])
        self.assertTrue(data["recommendations"])
        self.assertEqual(data["analysis_method"], "rule_based")
        self.assertIn("heuristic", data["disclaimer"].lower())
        self.assertFalse(data["is_saved"])

        stored = JobAnalysis.objects.get(pk=data["id"])
        self.assertEqual(stored.user, self.user)
        self.assertEqual(stored.warnings.count(), len(data["warning_signs"]))

    def test_legitimate_posting_scores_lower_risk(self):
        self.client.force_authenticate(self.user)
        response = self.client.post(self.url, LEGIT, format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["risk_level"], "lower")

    def test_client_cannot_set_the_score_or_the_owner(self):
        other = make_user("other@example.com")
        self.client.force_authenticate(self.user)
        payload = dict(SCAM, risk_score=0, risk_level="lower", user=other.id)
        response = self.client.post(self.url, payload, format="json")

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertGreaterEqual(response.data["risk_score"], 80)
        self.assertEqual(JobAnalysis.objects.get(pk=response.data["id"]).user, self.user)

    def test_description_is_required(self):
        self.client.force_authenticate(self.user)
        payload = dict(LEGIT)
        del payload["description"]
        response = self.client.post(self.url, payload, format="json")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_very_short_description_is_rejected(self):
        self.client.force_authenticate(self.user)
        response = self.client.post(self.url, dict(LEGIT, description="Hi"), format="json")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_dangerous_link_schemes_are_rejected(self):
        self.client.force_authenticate(self.user)
        for url in ("javascript:alert(1)", "data:text/html,hello", "ftp://example.com/x"):
            response = self.client.post(
                self.url, dict(LEGIT, application_url=url), format="json"
            )
            self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST, url)

    def test_link_without_scheme_is_accepted(self):
        self.client.force_authenticate(self.user)
        response = self.client.post(
            self.url, dict(LEGIT, application_url="acme.example/careers"), format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)

    def test_optional_fields_can_be_left_out(self):
        self.client.force_authenticate(self.user)
        response = self.client.post(
            self.url,
            {"description": "Hiring a data entry operator for our office, apply soon."},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertIn("Company name", response.data["missing_information"])

    def test_analysis_requests_are_rate_limited(self):
        self.client.force_authenticate(self.user)
        for _ in range(30):
            ok = self.client.post(self.url, LEGIT, format="json")
            self.assertEqual(ok.status_code, status.HTTP_201_CREATED)
        blocked = self.client.post(self.url, LEGIT, format="json")
        self.assertEqual(blocked.status_code, status.HTTP_429_TOO_MANY_REQUESTS)


class AnalysisReadAndDeleteTests(APITestCase):
    def setUp(self):
        cache.clear()
        self.user = make_user("seeker@example.com")
        self.other = make_user("other@example.com")
        self.mine = make_analysis(self.user, score=75, level="high", title="Mine")
        self.mine_low = make_analysis(self.user, score=5, level="lower", title="Mine low")
        self.theirs = make_analysis(self.other, title="Theirs")
        self.client.force_authenticate(self.user)

    def test_list_shows_only_own_analyses(self):
        response = self.client.get(reverse("analysis-list"))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["count"], 2)
        titles = {item["job_title"] for item in response.data["results"]}
        self.assertEqual(titles, {"Mine", "Mine low"})

    def test_list_can_filter_by_risk_level(self):
        response = self.client.get(reverse("analysis-list"), {"risk_level": "high"})
        self.assertEqual(response.data["count"], 1)
        self.assertEqual(response.data["results"][0]["job_title"], "Mine")

    def test_detail_of_own_analysis_includes_warnings(self):
        AnalysisWarning.objects.create(
            analysis=self.mine, category="Payment request", message="A fee was requested."
        )
        response = self.client.get(reverse("analysis-detail", args=[self.mine.pk]))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["warning_signs"], ["A fee was requested."])
        self.assertEqual(len(response.data["warnings"]), 1)

    def test_detail_of_someone_elses_analysis_is_404(self):
        response = self.client.get(reverse("analysis-detail", args=[self.theirs.pk]))
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_delete_own_analysis(self):
        response = self.client.delete(reverse("analysis-detail", args=[self.mine.pk]))
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(JobAnalysis.objects.filter(pk=self.mine.pk).exists())

    def test_cannot_delete_someone_elses_analysis(self):
        response = self.client.delete(reverse("analysis-detail", args=[self.theirs.pk]))
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)
        self.assertTrue(JobAnalysis.objects.filter(pk=self.theirs.pk).exists())

    def test_anonymous_cannot_read_detail(self):
        self.client.force_authenticate(None)
        response = self.client.get(reverse("analysis-detail", args=[self.mine.pk]))
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)


class SavedAnalysisTests(APITestCase):
    def setUp(self):
        cache.clear()
        self.user = make_user("seeker@example.com")
        self.other = make_user("other@example.com")
        self.mine = make_analysis(self.user, title="Mine")
        self.unsaved = make_analysis(self.user, title="Unsaved")
        self.theirs = make_analysis(self.other, title="Theirs")
        self.client.force_authenticate(self.user)
        self.url = reverse("saved-list")

    def test_save_an_analysis(self):
        response = self.client.post(
            self.url, {"analysis": self.mine.pk, "note": "Check later"}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["analysis_id"], self.mine.pk)
        self.assertEqual(response.data["analysis_summary"]["job_title"], "Mine")
        self.assertTrue(SavedAnalysis.objects.filter(user=self.user, analysis=self.mine).exists())

    def test_cannot_save_the_same_analysis_twice(self):
        self.client.post(self.url, {"analysis": self.mine.pk}, format="json")
        again = self.client.post(self.url, {"analysis": self.mine.pk}, format="json")
        self.assertEqual(again.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(SavedAnalysis.objects.count(), 1)

    def test_cannot_save_someone_elses_analysis(self):
        response = self.client.post(self.url, {"analysis": self.theirs.pk}, format="json")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(SavedAnalysis.objects.count(), 0)

    def test_saving_a_missing_analysis_fails(self):
        response = self.client.post(self.url, {"analysis": 999999}, format="json")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_list_shows_only_own_saved_items(self):
        SavedAnalysis.objects.create(user=self.user, analysis=self.mine)
        SavedAnalysis.objects.create(user=self.other, analysis=self.theirs)
        response = self.client.get(self.url)
        self.assertEqual(response.data["count"], 1)
        self.assertEqual(response.data["results"][0]["analysis_id"], self.mine.pk)

    def test_analysis_list_marks_saved_items_and_can_filter(self):
        SavedAnalysis.objects.create(user=self.user, analysis=self.mine)
        listing = self.client.get(reverse("analysis-list"))
        flags = {item["job_title"]: item["is_saved"] for item in listing.data["results"]}
        self.assertEqual(flags, {"Mine": True, "Unsaved": False})

        only_saved = self.client.get(reverse("analysis-list"), {"saved": "true"})
        self.assertEqual(only_saved.data["count"], 1)

    def test_delete_saved_item_keeps_the_analysis(self):
        saved = SavedAnalysis.objects.create(user=self.user, analysis=self.mine)
        response = self.client.delete(reverse("saved-detail", args=[saved.pk]))
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(SavedAnalysis.objects.filter(pk=saved.pk).exists())
        self.assertTrue(JobAnalysis.objects.filter(pk=self.mine.pk).exists())

    def test_cannot_delete_someone_elses_saved_item(self):
        saved = SavedAnalysis.objects.create(user=self.other, analysis=self.theirs)
        response = self.client.delete(reverse("saved-detail", args=[saved.pk]))
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)
        self.assertTrue(SavedAnalysis.objects.filter(pk=saved.pk).exists())

    def test_deleting_an_analysis_removes_its_saved_item(self):
        SavedAnalysis.objects.create(user=self.user, analysis=self.mine)
        self.client.delete(reverse("analysis-detail", args=[self.mine.pk]))
        self.assertEqual(SavedAnalysis.objects.count(), 0)

    def test_saved_endpoints_require_authentication(self):
        self.client.force_authenticate(None)
        self.assertEqual(self.client.get(self.url).status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(
            self.client.post(self.url, {"analysis": self.mine.pk}, format="json").status_code,
            status.HTTP_401_UNAUTHORIZED,
        )