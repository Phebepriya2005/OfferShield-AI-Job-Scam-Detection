from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from accounts.models import User
from analysis.models import JobAnalysis, SavedAnalysis
from community.models import CommunityReport
from notifications.models import Notification

PASSWORD = "Shield#Test2026"
Status = CommunityReport.Status


def make_user(email):
    return User.objects.create_user(email=email, password=PASSWORD)


def make_analysis(user, level="lower", score=10, title="Job"):
    return JobAnalysis.objects.create(
        user=user,
        job_title=title,
        description="A description that is long enough to be valid.",
        risk_score=score,
        risk_level=level,
    )


def make_report(user, company, report_status=Status.PENDING):
    return CommunityReport.objects.create(
        reporter=user,
        company_name=company,
        description="They asked me to pay a fee before the interview.",
        status=report_status,
    )


class UserDashboardTests(APITestCase):
    def setUp(self):
        self.user = make_user("seeker@example.com")
        self.other = make_user("other@example.com")
        self.url = reverse("dashboard-user")
        self.client.force_authenticate(self.user)

    def distribution(self, response):
        return {item["level"]: item["count"] for item in response.data["risk_distribution"]}

    def test_requires_authentication(self):
        self.client.force_authenticate(None)
        self.assertEqual(self.client.get(self.url).status_code, status.HTTP_401_UNAUTHORIZED)

    def test_new_user_sees_zeros_and_an_empty_recent_list(self):
        response = self.client.get(self.url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(
            response.data["totals"],
            {"analyses": 0, "high_risk": 0, "saved": 0, "reports": 0, "unread_notifications": 0},
        )
        self.assertEqual(response.data["recent_analyses"], [])
        self.assertEqual(set(self.distribution(response).values()), {0})

    def test_distribution_lists_all_four_levels_in_order(self):
        response = self.client.get(self.url)
        levels = [item["level"] for item in response.data["risk_distribution"]]
        labels = [item["label"] for item in response.data["risk_distribution"]]
        self.assertEqual(levels, ["lower", "moderate", "high", "very_high"])
        self.assertEqual(labels, ["Lower Risk", "Moderate Risk", "High Risk", "Very High Risk"])

    def test_counts_by_risk_level_and_high_risk_total(self):
        make_analysis(self.user, "lower", 5)
        make_analysis(self.user, "lower", 8)
        make_analysis(self.user, "moderate", 40)
        make_analysis(self.user, "high", 70)
        make_analysis(self.user, "very_high", 95)

        response = self.client.get(self.url)
        self.assertEqual(
            self.distribution(response),
            {"lower": 2, "moderate": 1, "high": 1, "very_high": 1},
        )
        self.assertEqual(response.data["totals"]["analyses"], 5)
        self.assertEqual(response.data["totals"]["high_risk"], 2)

    def test_only_the_users_own_data_is_counted(self):
        make_analysis(self.user, "lower")
        make_analysis(self.other, "very_high", 99)
        make_analysis(self.other, "high", 70)
        make_report(self.other, "Other Co")
        SavedAnalysis.objects.create(user=self.other, analysis=make_analysis(self.other))
        Notification.objects.create(user=self.other, title="Hi", message="Hello")

        response = self.client.get(self.url)
        self.assertEqual(response.data["totals"]["analyses"], 1)
        self.assertEqual(response.data["totals"]["high_risk"], 0)
        self.assertEqual(response.data["totals"]["saved"], 0)
        self.assertEqual(response.data["totals"]["reports"], 0)
        self.assertEqual(response.data["totals"]["unread_notifications"], 0)

    def test_saved_count(self):
        first = make_analysis(self.user, title="One")
        make_analysis(self.user, title="Two")
        SavedAnalysis.objects.create(user=self.user, analysis=first)
        response = self.client.get(self.url)
        self.assertEqual(response.data["totals"]["saved"], 1)

    def test_report_counts_by_status(self):
        make_report(self.user, "Pending Co")
        make_report(self.user, "Approved Co", Status.APPROVED)
        make_report(self.user, "Approved Two", Status.APPROVED)
        make_report(self.user, "Rejected Co", Status.REJECTED)

        response = self.client.get(self.url)
        self.assertEqual(response.data["totals"]["reports"], 4)
        self.assertEqual(
            response.data["reports_by_status"],
            {"pending": 1, "approved": 2, "rejected": 1, "flagged": 0},
        )

    def test_recent_analyses_are_the_five_newest_first(self):
        for number in range(1, 8):
            make_analysis(self.user, title=f"Job {number}")

        response = self.client.get(self.url)
        titles = [item["job_title"] for item in response.data["recent_analyses"]]
        self.assertEqual(titles, ["Job 7", "Job 6", "Job 5", "Job 4", "Job 3"])
        self.assertEqual(response.data["totals"]["analyses"], 7)

    def test_recent_analyses_contain_summary_fields_only(self):
        make_analysis(self.user, title="Only one")
        item = self.client.get(self.url).data["recent_analyses"][0]
        for field in ("id", "job_title", "company_name", "risk_score", "risk_level", "risk_label"):
            self.assertIn(field, item)
        self.assertNotIn("description", item)

    def test_unread_notifications_are_counted(self):
        Notification.objects.create(user=self.user, title="A", message="One")
        Notification.objects.create(user=self.user, title="B", message="Two", is_read=True)
        response = self.client.get(self.url)
        self.assertEqual(response.data["totals"]["unread_notifications"], 1)