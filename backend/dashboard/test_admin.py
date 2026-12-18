from datetime import timedelta

from django.urls import reverse
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from accounts.models import User
from analysis.models import JobAnalysis
from community.models import CommunityReport

from .models import AuditLog

PASSWORD = "Shield#Test2026"
Status = CommunityReport.Status


def make_user(email, role=User.Role.JOB_SEEKER, **extra):
    return User.objects.create_user(email=email, password=PASSWORD, role=role, **extra)


def make_analysis(user, level="lower", ai_status="not_used"):
    return JobAnalysis.objects.create(
        user=user,
        job_title="Job",
        description="A description that is long enough to be valid.",
        risk_score=10,
        risk_level=level,
        ai_status=ai_status,
    )


def make_report(user, company, report_status=Status.PENDING):
    return CommunityReport.objects.create(
        reporter=user,
        company_name=company,
        description="They asked me to pay a fee before the interview.",
        status=report_status,
    )


class AdminDashboardTests(APITestCase):
    def setUp(self):
        self.admin = make_user("admin@example.com", User.Role.ADMIN)
        self.seeker = make_user("seeker@example.com")
        self.moderator = make_user("mod@example.com", User.Role.MODERATOR)
        self.url = reverse("dashboard-admin")
        self.client.force_authenticate(self.admin)

    def by_date(self, response):
        return {item["date"]: item for item in response.data["daily_activity"]}

    # --- permissions ---

    def test_anonymous_gets_401(self):
        self.client.force_authenticate(None)
        self.assertEqual(self.client.get(self.url).status_code, status.HTTP_401_UNAUTHORIZED)

    def test_job_seekers_and_moderators_get_403(self):
        for user in (self.seeker, self.moderator):
            self.client.force_authenticate(user)
            self.assertEqual(self.client.get(self.url).status_code, status.HTTP_403_FORBIDDEN)

    # --- numbers ---

    def test_totals_cover_the_whole_platform(self):
        make_user("gone@example.com", is_active=False)
        make_analysis(self.seeker, "lower")
        make_analysis(self.seeker, "high")
        make_analysis(self.moderator, "very_high")
        make_report(self.seeker, "Pending Co")
        make_report(self.seeker, "Second Co")
        make_report(self.moderator, "Approved Co", Status.APPROVED)

        totals = self.client.get(self.url).data["totals"]
        self.assertEqual(totals["users"], 4)
        self.assertEqual(totals["active_users"], 3)
        self.assertEqual(totals["analyses"], 3)
        self.assertEqual(totals["high_risk"], 2)
        self.assertEqual(totals["reports"], 3)
        self.assertEqual(totals["pending_reports"], 2)

    def test_users_by_role(self):
        response = self.client.get(self.url)
        self.assertEqual(
            response.data["users_by_role"],
            {"job_seeker": 1, "moderator": 1, "admin": 1},
        )

    def test_risk_distribution_lists_all_levels_in_order(self):
        make_analysis(self.seeker, "lower")
        make_analysis(self.seeker, "lower")
        make_analysis(self.moderator, "very_high")
        distribution = self.client.get(self.url).data["risk_distribution"]
        self.assertEqual(
            [(item["level"], item["count"]) for item in distribution],
            [("lower", 2), ("moderate", 0), ("high", 0), ("very_high", 1)],
        )

    def test_reports_by_status_lists_every_status(self):
        make_report(self.seeker, "A Co", Status.APPROVED)
        make_report(self.seeker, "B Co", Status.REJECTED)
        counts = self.client.get(self.url).data["reports_by_status"]
        self.assertEqual(counts, {"pending": 0, "approved": 1, "rejected": 1, "flagged": 0})

    def test_ai_usage_shows_how_analyses_were_produced(self):
        make_analysis(self.seeker, ai_status="not_used")
        make_analysis(self.seeker, ai_status="not_used")
        make_analysis(self.seeker, ai_status="used")
        usage = {item["status"]: item["count"] for item in self.client.get(self.url).data["ai_usage"]}
        self.assertEqual(usage, {"not_used": 2, "used": 1, "unavailable": 0})

    # --- daily activity ---

    def test_daily_activity_covers_the_last_fourteen_days(self):
        response = self.client.get(self.url)
        days = response.data["daily_activity"]
        self.assertEqual(len(days), 14)
        today = timezone.localdate()
        self.assertEqual(days[-1]["date"], today.isoformat())
        self.assertEqual(days[0]["date"], (today - timedelta(days=13)).isoformat())

    def test_todays_activity_is_counted(self):
        make_analysis(self.seeker)
        make_analysis(self.seeker)
        make_report(self.seeker, "Today Co")
        today = self.client.get(self.url).data["daily_activity"][-1]
        self.assertEqual(today["analyses"], 2)
        self.assertEqual(today["reports"], 1)
        self.assertEqual(today["new_users"], User.objects.count())

    def test_older_activity_lands_on_the_right_day_and_very_old_is_left_out(self):
        recent = make_analysis(self.seeker)
        ancient = make_analysis(self.seeker)
        JobAnalysis.objects.filter(pk=recent.pk).update(
            created_at=timezone.now() - timedelta(days=3)
        )
        JobAnalysis.objects.filter(pk=ancient.pk).update(
            created_at=timezone.now() - timedelta(days=30)
        )

        response = self.client.get(self.url)
        three_days_ago = (timezone.localdate() - timedelta(days=3)).isoformat()
        self.assertEqual(self.by_date(response)[three_days_ago]["analyses"], 1)
        self.assertEqual(sum(day["analyses"] for day in response.data["daily_activity"]), 1)
        self.assertEqual(response.data["totals"]["analyses"], 2)  # totals still count it

    # --- recent activity ---

    def test_recent_activity_shows_the_ten_newest_entries_newest_first(self):
        for number in range(12):
            AuditLog.objects.create(
                actor=self.admin, action=f"test.{number}", target_type="User", target_id="1"
            )
        recent = self.client.get(self.url).data["recent_activity"]
        self.assertEqual(len(recent), 10)
        self.assertEqual(recent[0]["action"], "test.11")
        self.assertEqual(recent[-1]["action"], "test.2")
        self.assertEqual(recent[0]["actor_email"], "admin@example.com")

    def test_recent_activity_survives_a_deleted_actor(self):
        AuditLog.objects.create(actor=None, action="system.cleanup")
        recent = self.client.get(self.url).data["recent_activity"]
        self.assertIsNone(recent[0]["actor_email"])

    def test_recent_activity_is_empty_when_nothing_happened(self):
        self.assertEqual(self.client.get(self.url).data["recent_activity"], [])