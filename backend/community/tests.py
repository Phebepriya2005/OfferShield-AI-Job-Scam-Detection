import io
import os
import shutil
import tempfile
from pathlib import Path

from django.conf import settings
from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from django.urls import reverse
from PIL import Image
from rest_framework import status
from rest_framework.test import APITestCase

from accounts.models import User
from companies.models import Company
from dashboard.models import AuditLog
from notifications.models import Notification

from .models import CommunityReport, ReportEvidence

PASSWORD = "Shield#Test2026"
PDF_BYTES = b"%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n"
PNG_MAGIC = b"\x89PNG\r\n\x1a\n"
JPEG_MAGIC = b"\xff\xd8\xff"

Status = CommunityReport.Status

BASE_REPORT = {
    "company_name": "Global Jobs Hub",
    "job_title": "Data Entry Executive",
    "ad_details": "Posted on a messaging group. Contact number 9999999999.",
    "description": "They asked me to pay a registration fee on WhatsApp before sharing any offer letter.",
}


def make_user(email, role=User.Role.JOB_SEEKER):
    return User.objects.create_user(email=email, password=PASSWORD, role=role)


def image_bytes(fmt="PNG"):
    buffer = io.BytesIO()
    Image.new("RGB", (20, 20), "white").save(buffer, fmt)
    return buffer.getvalue()


def upload(name, content, content_type):
    return SimpleUploadedFile(name, content, content_type=content_type)


def make_report(
    reporter,
    company="Global Jobs Hub",
    job="Data Entry Executive",
    report_status=Status.PENDING,
    ad_details="",
    review_note="",
):
    return CommunityReport.objects.create(
        reporter=reporter,
        company_name=company,
        job_title=job,
        ad_details=ad_details,
        description="They asked me to pay a registration fee before the interview.",
        status=report_status,
        review_note=review_note,
    )


class ReportTestCase(APITestCase):
    """Gives every test its own temporary media folder and clean rate limits."""

    def setUp(self):
        super().setUp()
        cache.clear()
        media = tempfile.mkdtemp(prefix="offershield-test-")
        override = override_settings(MEDIA_ROOT=media)
        override.enable()
        self.addCleanup(override.disable)
        self.addCleanup(shutil.rmtree, media, ignore_errors=True)


class CreateReportTests(ReportTestCase):
    def setUp(self):
        super().setUp()
        self.user = make_user("seeker@example.com")
        self.other = make_user("other@example.com")
        self.client.force_authenticate(self.user)
        self.url = reverse("report-list")

    def post_with_files(self, files, **overrides):
        payload = dict(BASE_REPORT, evidence=files, **overrides)
        return self.client.post(self.url, payload, format="multipart")

    # --- creating reports ---

    def test_requires_authentication(self):
        self.client.force_authenticate(None)
        response = self.client.post(self.url, BASE_REPORT, format="json")
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_new_report_is_pending_and_linked_to_a_company(self):
        response = self.client.post(self.url, BASE_REPORT, format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["status"], "pending")
        self.assertEqual(response.data["status_label"], "Pending review")
        self.assertEqual(response.data["evidence"], [])

        report = CommunityReport.objects.get()
        self.assertEqual(report.reporter, self.user)
        self.assertEqual(report.company.name, "Global Jobs Hub")

    def test_pending_report_is_not_visible_to_the_community(self):
        self.client.post(self.url, BASE_REPORT, format="json")
        self.client.force_authenticate(self.other)
        response = self.client.get(self.url, {"scope": "community"})
        self.assertEqual(response.data["count"], 0)

    def test_client_cannot_choose_status_or_reporter(self):
        payload = dict(
            BASE_REPORT,
            status="approved",
            reporter=self.other.id,
            reviewed_by=self.other.id,
            review_note="Verified",
        )
        response = self.client.post(self.url, payload, format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        report = CommunityReport.objects.get()
        self.assertEqual(report.status, Status.PENDING)
        self.assertEqual(report.reporter, self.user)
        self.assertIsNone(report.reviewed_by)
        self.assertEqual(report.review_note, "")

    def test_company_and_description_are_required(self):
        no_company = {key: value for key, value in BASE_REPORT.items() if key != "company_name"}
        self.assertEqual(
            self.client.post(self.url, no_company, format="json").status_code,
            status.HTTP_400_BAD_REQUEST,
        )
        short = dict(BASE_REPORT, description="Too short")
        self.assertEqual(
            self.client.post(self.url, short, format="json").status_code,
            status.HTTP_400_BAD_REQUEST,
        )

    def test_company_name_without_letters_is_rejected(self):
        response = self.client.post(
            self.url, dict(BASE_REPORT, company_name="!!!"), format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    # --- duplicates ---

    def test_same_user_cannot_report_the_same_posting_twice(self):
        first = self.client.post(self.url, BASE_REPORT, format="json")
        self.assertEqual(first.status_code, status.HTTP_201_CREATED)
        again = self.client.post(
            self.url,
            dict(BASE_REPORT, company_name="  global jobs HUB! ", job_title="data entry executive"),
            format="json",
        )
        self.assertEqual(again.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(CommunityReport.objects.count(), 1)

    def test_other_users_can_report_the_same_posting(self):
        self.client.post(self.url, BASE_REPORT, format="json")
        self.client.force_authenticate(self.other)
        response = self.client.post(self.url, BASE_REPORT, format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(CommunityReport.objects.count(), 2)

    def test_same_company_with_a_different_job_is_allowed(self):
        self.client.post(self.url, BASE_REPORT, format="json")
        response = self.client.post(
            self.url, dict(BASE_REPORT, job_title="Typist"), format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(Company.objects.count(), 1)

    # --- evidence ---

    def test_png_evidence_is_stored_with_a_random_name(self):
        data = image_bytes()
        response = self.post_with_files([upload("scam screenshot!.png", data, "image/png")])
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(len(response.data["evidence"]), 1)
        self.assertIn("download_url", response.data["evidence"][0])

        item = ReportEvidence.objects.get()
        self.assertEqual(item.content_type, "image/png")
        self.assertEqual(item.size, len(data))
        self.assertEqual(item.original_name, "scam screenshot_.png")

        stored_name = os.path.basename(item.file.name)
        self.assertTrue(stored_name.endswith(".png"))
        self.assertEqual(len(stored_name), 36)  # 32 random characters + ".png"
        self.assertNotIn("scam", item.file.name)
        self.assertTrue(Path(item.file.path).is_file())

    def test_pdf_evidence_is_accepted(self):
        response = self.post_with_files([upload("proof.pdf", PDF_BYTES, "application/pdf")])
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(ReportEvidence.objects.get().content_type, "application/pdf")

    def test_jpeg_evidence_is_accepted(self):
        response = self.post_with_files(
            [upload("photo.jpg", image_bytes("JPEG"), "image/jpeg")]
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        item = ReportEvidence.objects.get()
        self.assertEqual(item.content_type, "image/jpeg")
        self.assertTrue(item.file.name.endswith(".jpg"))

    def test_file_type_comes_from_the_content_not_the_name(self):
        response = self.post_with_files(
            [upload("evidence.pdf", image_bytes(), "application/pdf")]
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        item = ReportEvidence.objects.get()
        self.assertEqual(item.content_type, "image/png")
        self.assertTrue(item.file.name.endswith(".png"))

    def test_files_that_are_not_valid_images_or_pdfs_are_rejected(self):
        bad_files = [
            ("note.png", b"<html><script>alert(1)</script></html>", "image/png"),
            ("run.png", b"MZ\x90\x00" + b"\x00" * 100, "image/png"),
            ("data.txt", b"hello world", "text/plain"),
            ("fake.png", PNG_MAGIC + b"this is not really an image" * 5, "image/png"),
            ("fake.jpg", JPEG_MAGIC + b"this is not really an image" * 5, "image/jpeg"),
        ]
        for name, content, content_type in bad_files:
            response = self.post_with_files([upload(name, content, content_type)])
            self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST, name)
        self.assertEqual(CommunityReport.objects.count(), 0)
        self.assertEqual(ReportEvidence.objects.count(), 0)

    def test_more_than_three_files_are_rejected(self):
        files = [upload(f"p{i}.png", image_bytes(), "image/png") for i in range(4)]
        response = self.post_with_files(files)
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(CommunityReport.objects.count(), 0)

    def test_oversized_file_is_rejected(self):
        with self.settings(MAX_UPLOAD_SIZE_MB=1):
            big = PDF_BYTES + b"0" * (1024 * 1024)
            response = self.post_with_files([upload("big.pdf", big, "application/pdf")])
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_nothing_is_saved_when_one_file_is_bad(self):
        files = [
            upload("good.png", image_bytes(), "image/png"),
            upload("bad.txt", b"hello world", "text/plain"),
        ]
        response = self.post_with_files(files)
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(CommunityReport.objects.count(), 0)
        self.assertEqual(ReportEvidence.objects.count(), 0)
        self.assertEqual(list(Path(settings.MEDIA_ROOT).rglob("*")), [])

    # --- rate limit ---

    def test_report_creation_is_rate_limited(self):
        for number in range(10):
            response = self.client.post(
                self.url, dict(BASE_REPORT, company_name=f"Company {number}"), format="json"
            )
            self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        blocked = self.client.post(
            self.url, dict(BASE_REPORT, company_name="Company 99"), format="json"
        )
        self.assertEqual(blocked.status_code, status.HTTP_429_TOO_MANY_REQUESTS)


class ListAndDetailTests(ReportTestCase):
    def setUp(self):
        super().setUp()
        self.user = make_user("seeker@example.com")
        self.other = make_user("other@example.com")
        self.moderator = make_user("mod@example.com", User.Role.MODERATOR)

        self.mine_pending = make_report(self.user, "Acme Hiring", "Clerk")
        self.mine_approved = make_report(
            self.user, "Global Jobs Hub", "Data Entry", Status.APPROVED
        )
        self.theirs_approved = make_report(
            self.other, "Fast Hire Co", "Typist", Status.APPROVED,
            ad_details="Contact: 9999999999",
        )
        self.theirs_pending = make_report(self.other, "Secret Co", "Agent")
        self.client.force_authenticate(self.user)
        self.url = reverse("report-list")

    def test_anonymous_cannot_list(self):
        self.client.force_authenticate(None)
        self.assertEqual(self.client.get(self.url).status_code, status.HTTP_401_UNAUTHORIZED)

    def test_default_list_shows_only_own_reports_in_every_status(self):
        response = self.client.get(self.url)
        self.assertEqual(response.data["count"], 2)
        names = {item["company_name"] for item in response.data["results"]}
        self.assertEqual(names, {"Acme Hiring", "Global Jobs Hub"})

    def test_own_reports_can_be_filtered_by_status(self):
        response = self.client.get(self.url, {"status": "pending"})
        self.assertEqual(response.data["count"], 1)
        self.assertEqual(response.data["results"][0]["company_name"], "Acme Hiring")

    def test_community_scope_shows_only_approved_reports_in_limited_form(self):
        response = self.client.get(self.url, {"scope": "community"})
        self.assertEqual(response.data["count"], 2)
        names = {item["company_name"] for item in response.data["results"]}
        self.assertEqual(names, {"Global Jobs Hub", "Fast Hire Co"})
        for item in response.data["results"]:
            for hidden in ("reporter", "reporter_email", "ad_details", "review_note", "status"):
                self.assertNotIn(hidden, item)
            self.assertEqual(item["source"], "user_report")
            self.assertIn("unverified", item["notice"].lower())
        self.assertNotIn("9999999999", str(response.data))
        self.assertNotIn("other@example.com", str(response.data))

    def test_community_scope_can_filter_by_company(self):
        response = self.client.get(self.url, {"scope": "community", "company": "fast"})
        self.assertEqual(response.data["count"], 1)

    def test_invalid_scope_is_rejected(self):
        response = self.client.get(self.url, {"scope": "everything"})
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_owner_can_view_own_pending_report(self):
        response = self.client.get(reverse("report-detail", args=[self.mine_pending.pk]))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["status"], "pending")

    def test_other_users_pending_report_is_404(self):
        response = self.client.get(reverse("report-detail", args=[self.theirs_pending.pk]))
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_other_users_approved_report_is_shown_in_limited_form(self):
        response = self.client.get(reverse("report-detail", args=[self.theirs_approved.pk]))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertNotIn("ad_details", response.data)
        self.assertNotIn("reporter_email", response.data)
        self.assertIn("notice", response.data)
        self.assertNotIn("9999999999", str(response.data))

    def test_moderator_sees_any_report_with_reporter_details(self):
        self.client.force_authenticate(self.moderator)
        response = self.client.get(reverse("report-detail", args=[self.theirs_pending.pk]))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["reporter_email"], "other@example.com")

    def test_owner_sees_the_review_note_on_a_rejected_report(self):
        rejected = make_report(
            self.user, "Odd Co", "Role", Status.REJECTED,
            review_note="Not enough detail to review.",
        )
        response = self.client.get(reverse("report-detail", args=[rejected.pk]))
        self.assertEqual(response.data["review_note"], "Not enough detail to review.")


class EvidenceDownloadTests(ReportTestCase):
    def setUp(self):
        super().setUp()
        self.user = make_user("seeker@example.com")
        self.other = make_user("other@example.com")
        self.moderator = make_user("mod@example.com", User.Role.MODERATOR)

        self.report = make_report(self.user)
        self.data = image_bytes()
        self.evidence = ReportEvidence.objects.create(
            report=self.report,
            file=upload("abc123.png", self.data, "image/png"),
            original_name="proof.png",
            content_type="image/png",
            size=len(self.data),
        )
        self.url = reverse("report-evidence", args=[self.report.pk, self.evidence.pk])

    def test_owner_can_download_with_safe_headers(self):
        self.client.force_authenticate(self.user)
        response = self.client.get(self.url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(b"".join(response.streaming_content), self.data)
        self.assertEqual(response["Content-Type"], "image/png")
        self.assertEqual(response["X-Content-Type-Options"], "nosniff")
        self.assertIn("attachment", response["Content-Disposition"])
        self.assertIn("proof.png", response["Content-Disposition"])

    def test_moderator_can_download(self):
        self.client.force_authenticate(self.moderator)
        response = self.client.get(self.url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        b"".join(response.streaming_content)

    def test_other_users_cannot_download(self):
        self.client.force_authenticate(self.other)
        self.assertEqual(self.client.get(self.url).status_code, status.HTTP_404_NOT_FOUND)

    def test_evidence_stays_private_even_when_the_report_is_approved(self):
        self.report.status = Status.APPROVED
        self.report.save()
        self.client.force_authenticate(self.other)
        self.assertEqual(self.client.get(self.url).status_code, status.HTTP_404_NOT_FOUND)

    def test_anonymous_cannot_download(self):
        self.assertEqual(self.client.get(self.url).status_code, status.HTTP_401_UNAUTHORIZED)

    def test_wrong_report_id_is_404(self):
        self.client.force_authenticate(self.user)
        url = reverse("report-evidence", args=[self.report.pk + 999, self.evidence.pk])
        self.assertEqual(self.client.get(url).status_code, status.HTTP_404_NOT_FOUND)

    def test_missing_file_on_disk_is_404(self):
        os.remove(self.evidence.file.path)
        self.client.force_authenticate(self.user)
        self.assertEqual(self.client.get(self.url).status_code, status.HTTP_404_NOT_FOUND)


class ModerationTests(ReportTestCase):
    def setUp(self):
        super().setUp()
        self.user = make_user("seeker@example.com")
        self.other = make_user("other@example.com")
        self.moderator = make_user("mod@example.com", User.Role.MODERATOR)
        self.admin = make_user("admin@example.com", User.Role.ADMIN)

        self.r1 = make_report(self.user, "Global Jobs Hub", "Data Entry")
        self.r2 = make_report(self.other, "Fast Hire Co", "Typist")
        self.r3 = make_report(self.other, "Easy Pay Ltd", "Agent", Status.APPROVED)

        self.list_url = reverse("admin-report-list")
        self.client.force_authenticate(self.moderator)

    def detail(self, report):
        return reverse("admin-report-detail", args=[report.pk])

    def review(self, report, **data):
        return self.client.patch(self.detail(report), data, format="json")

    # --- who may use the review endpoints ---

    def test_anonymous_gets_401(self):
        self.client.force_authenticate(None)
        self.assertEqual(self.client.get(self.list_url).status_code, status.HTTP_401_UNAUTHORIZED)

    def test_job_seeker_gets_403(self):
        self.client.force_authenticate(self.user)
        self.assertEqual(self.client.get(self.list_url).status_code, status.HTTP_403_FORBIDDEN)
        response = self.review(self.r2, status="approved")
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.r2.refresh_from_db()
        self.assertEqual(self.r2.status, Status.PENDING)

    def test_administrator_can_review_too(self):
        self.client.force_authenticate(self.admin)
        self.assertEqual(self.client.get(self.list_url).status_code, status.HTTP_200_OK)
        self.assertEqual(self.review(self.r1, status="approved").status_code, status.HTTP_200_OK)

    # --- listing ---

    def test_list_shows_all_reports_newest_first_with_reporter_details(self):
        response = self.client.get(self.list_url)
        self.assertEqual(response.data["count"], 3)
        ids = [item["id"] for item in response.data["results"]]
        self.assertEqual(ids, [self.r3.pk, self.r2.pk, self.r1.pk])
        self.assertIn("reporter_email", response.data["results"][0])

    def test_pending_queue_is_oldest_first(self):
        response = self.client.get(self.list_url, {"status": "pending"})
        ids = [item["id"] for item in response.data["results"]]
        self.assertEqual(ids, [self.r1.pk, self.r2.pk])

    def test_filter_by_status_and_search(self):
        approved = self.client.get(self.list_url, {"status": "approved"})
        self.assertEqual(approved.data["count"], 1)
        searched = self.client.get(self.list_url, {"q": "seeker"})
        self.assertEqual(searched.data["count"], 1)
        self.assertEqual(searched.data["results"][0]["id"], self.r1.pk)

    def test_moderator_can_open_a_report(self):
        response = self.client.get(self.detail(self.r1))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["reporter_email"], "seeker@example.com")

    # --- reviewing ---

    def test_approving_a_report(self):
        response = self.review(self.r1, status="approved")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["status"], "approved")
        self.assertEqual(response.data["reviewed_by_email"], "mod@example.com")

        self.r1.refresh_from_db()
        self.assertEqual(self.r1.status, Status.APPROVED)
        self.assertEqual(self.r1.reviewed_by, self.moderator)
        self.assertIsNotNone(self.r1.reviewed_at)

    def test_approved_report_becomes_visible_to_the_community(self):
        self.review(self.r1, status="approved")
        self.client.force_authenticate(self.other)
        response = self.client.get(reverse("report-list"), {"scope": "community"})
        self.assertEqual(response.data["count"], 2)

    def test_review_notifies_the_reporter_and_writes_an_audit_log(self):
        self.review(self.r1, status="approved")

        notification = Notification.objects.get(user=self.user)
        self.assertEqual(notification.title, "Your report was reviewed")
        self.assertIn("Global Jobs Hub", notification.message)
        self.assertIn("approved", notification.message)
        self.assertEqual(notification.link, f"/reports/{self.r1.pk}")
        self.assertFalse(notification.is_read)

        log = AuditLog.objects.get(action="report.review")
        self.assertEqual(log.actor, self.moderator)
        self.assertEqual(log.target_type, "CommunityReport")
        self.assertEqual(log.target_id, str(self.r1.pk))
        self.assertEqual(log.metadata, {"from": "pending", "to": "approved"})

    def test_repeating_the_same_decision_does_not_notify_twice(self):
        self.review(self.r1, status="approved")
        self.review(self.r1, status="approved")
        self.assertEqual(Notification.objects.filter(user=self.user).count(), 1)
        self.assertEqual(AuditLog.objects.filter(action="report.review").count(), 2)

    def test_rejecting_or_flagging_needs_a_reason(self):
        for new_status in ("rejected", "flagged"):
            missing = self.review(self.r1, status=new_status)
            self.assertEqual(missing.status_code, status.HTTP_400_BAD_REQUEST, new_status)
            self.r1.refresh_from_db()
            self.assertNotEqual(self.r1.status, new_status)

            done = self.review(self.r1, status=new_status, review_note="Not enough detail.")
            self.assertEqual(done.status_code, status.HTTP_200_OK, new_status)
            self.r1.refresh_from_db()
            self.assertEqual(self.r1.status, new_status)
            self.assertEqual(self.r1.review_note, "Not enough detail.")

    def test_reporter_can_read_the_reason(self):
        self.review(self.r1, status="rejected", review_note="Not enough detail to review.")
        self.client.force_authenticate(self.user)
        response = self.client.get(reverse("report-detail", args=[self.r1.pk]))
        self.assertEqual(response.data["status"], "rejected")
        self.assertEqual(response.data["review_note"], "Not enough detail to review.")

    def test_invalid_status_is_rejected(self):
        for value in ("deleted", "", "APPROVED "):
            response = self.review(self.r1, status=value)
            self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST, value)

    def test_moderator_cannot_review_their_own_report(self):
        own = make_report(self.moderator, "Mod Co", "Role")
        response = self.review(own, status="approved")
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        own.refresh_from_db()
        self.assertEqual(own.status, Status.PENDING)

    def test_returning_a_report_to_pending_clears_the_review(self):
        self.review(self.r1, status="approved")
        response = self.review(self.r1, status="pending")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.r1.refresh_from_db()
        self.assertEqual(self.r1.status, Status.PENDING)
        self.assertIsNone(self.r1.reviewed_by)
        self.assertIsNone(self.r1.reviewed_at)
        self.assertEqual(self.r1.review_note, "")
        self.assertEqual(Notification.objects.filter(user=self.user).count(), 1)

    def test_only_status_and_note_can_be_changed(self):
        response = self.review(
            self.r1, status="approved", company_name="Hacked", reporter=self.other.id
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.r1.refresh_from_db()
        self.assertEqual(self.r1.company_name, "Global Jobs Hub")
        self.assertEqual(self.r1.reporter_id, self.user.id)

    def test_put_is_not_allowed(self):
        response = self.client.put(self.detail(self.r1), {"status": "approved"}, format="json")
        self.assertEqual(response.status_code, status.HTTP_405_METHOD_NOT_ALLOWED)