import json
import socket
from unittest import mock

from django.core.cache import cache
from django.test import SimpleTestCase
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from accounts.models import User

from . import checker
from .checker import (
    MAX_REDIRECTS,
    FetchError,
    TlsError,
    UnsafeTarget,
    check_company,
    extract_email_domain,
    extract_host,
    is_public_ip,
    resolve_public_addresses,
)
from .models import Company, CompanyVerification

PASSWORD = "Shield#Test2026"
PUBLIC = [(socket.AF_INET, "8.8.8.8")]
OK = (200, {})
NOT_FOUND = (404, {})


class FakeNetwork:
    """Stands in for the internet. `sites` maps (scheme, host) to an outcome."""

    def __init__(self, sites=None, unsafe_hosts=()):
        self.sites = sites or {}
        self.unsafe_hosts = set(unsafe_hosts)
        self.calls = []

    def resolve(self, host, port):
        if host in self.unsafe_hosts:
            raise UnsafeTarget("blocked")
        return PUBLIC

    def head(self, family, ip, host, port, use_tls, timeout):
        scheme = "https" if use_tls else "http"
        self.calls.append((scheme, host))
        outcome = self.sites.get((scheme, host), FetchError("no such site"))
        if isinstance(outcome, Exception):
            raise outcome
        return outcome


def install(testcase, network):
    for name, replacement in (
        ("resolve_public_addresses", network.resolve),
        ("read_response_head", network.head),
    ):
        patcher = mock.patch.object(checker, name, replacement)
        patcher.start()
        testcase.addCleanup(patcher.stop)


def statuses(report):
    return {item.key: item.status for item in report.checks}


class HostParsingTests(SimpleTestCase):
    def test_valid_websites(self):
        self.assertEqual(extract_host("https://www.acme.example/careers?x=1"), "www.acme.example")
        self.assertEqual(extract_host("acme.example"), "acme.example")
        self.assertEqual(extract_host("ACME.Example:443"), "acme.example")
        self.assertEqual(extract_host(""), "")

    def test_invalid_or_unsafe_websites_are_rejected(self):
        bad = [
            "javascript:alert(1)",
            "ftp://acme.example",
            "http://localhost",
            "http://127.0.0.1",
            "http://[::1]/",
            "http://169.254.169.254/latest",
            "https://acme.example:8080",
            "https://user:pw@acme.example",
            "http://intranet.local",
            "not a domain",
        ]
        for value in bad:
            with self.assertRaises(ValueError, msg=value):
                extract_host(value)

    def test_email_domains(self):
        self.assertEqual(extract_email_domain("HR@Acme.Example"), "acme.example")
        self.assertEqual(extract_email_domain("acme.example"), "acme.example")
        self.assertEqual(extract_email_domain(""), "")
        self.assertEqual(extract_email_domain("bad domain"), "")
        self.assertEqual(extract_email_domain("hr@192.168.1.1"), "")


class PublicAddressTests(SimpleTestCase):
    def test_public_addresses(self):
        for address in ("8.8.8.8", "2001:4860:4860::8888"):
            self.assertTrue(is_public_ip(address), address)

    def test_non_public_addresses(self):
        for address in (
            "127.0.0.1", "10.0.0.5", "172.16.0.1", "192.168.1.1", "169.254.169.254",
            "100.64.0.1", "0.0.0.0", "224.0.0.1", "::1", "fe80::1", "fc00::1",
            "::ffff:127.0.0.1", "not-an-ip",
        ):
            self.assertFalse(is_public_ip(address), address)


class ResolveTests(SimpleTestCase):
    @staticmethod
    def fake_lookup(*pairs):
        return [(family, socket.SOCK_STREAM, 6, "", (ip, 0)) for family, ip in pairs]

    def test_public_address_is_accepted(self):
        lookup = self.fake_lookup((socket.AF_INET, "8.8.8.8"))
        with mock.patch.object(checker.socket, "getaddrinfo", return_value=lookup):
            self.assertEqual(resolve_public_addresses("acme.example", 443), PUBLIC)

    def test_private_address_is_refused(self):
        for ip in ("127.0.0.1", "10.0.0.5", "169.254.169.254"):
            lookup = self.fake_lookup((socket.AF_INET, ip))
            with mock.patch.object(checker.socket, "getaddrinfo", return_value=lookup):
                with self.assertRaises(UnsafeTarget, msg=ip):
                    resolve_public_addresses("acme.example", 443)

    def test_one_private_address_among_public_ones_is_refused(self):
        lookup = self.fake_lookup((socket.AF_INET, "8.8.8.8"), (socket.AF_INET, "10.0.0.5"))
        with mock.patch.object(checker.socket, "getaddrinfo", return_value=lookup):
            with self.assertRaises(UnsafeTarget):
                resolve_public_addresses("acme.example", 443)

    def test_failed_lookup_is_a_fetch_error(self):
        with mock.patch.object(checker.socket, "getaddrinfo", side_effect=socket.gaierror):
            with self.assertRaises(FetchError):
                resolve_public_addresses("acme.example", 443)


class CheckCompanyTests(SimpleTestCase):
    def setUp(self):
        self.network = FakeNetwork()
        install(self, self.network)

    def test_healthy_site_with_matching_email(self):
        self.network.sites = {("https", "acme.example"): OK}
        report = check_company("https://acme.example", "careers@acme.example")
        self.assertEqual(
            statuses(report),
            {"website": "verified", "https": "verified", "domain": "verified", "email_domain": "verified"},
        )
        self.assertIn("4 of 4", report.summary)
        self.assertEqual(report.missing_information, [])

    def test_website_check_never_claims_the_company_is_genuine(self):
        self.network.sites = {("https", "acme.example"): OK}
        report = check_company("acme.example", "")
        detail = report.checks[0].detail
        self.assertIn("not that the company is genuine", detail)
        self.assertIn("does not prove", report.disclaimer)

    def test_plain_http_only_site(self):
        self.network.sites = {
            ("https", "acme.example"): TlsError("bad certificate"),
            ("http", "acme.example"): OK,
        }
        report = check_company("acme.example", "")
        self.assertEqual(statuses(report)["https"], "unavailable")
        self.assertEqual(statuses(report)["website"], "verified")
        self.assertIn("certificate", report.checks[1].detail)

    def test_unreachable_site(self):
        report = check_company("acme.example", "")
        self.assertEqual(
            statuses(report),
            {"website": "unavailable", "https": "unavailable", "domain": "unavailable", "email_domain": "unverified"},
        )

    def test_error_status_is_not_confirmed(self):
        self.network.sites = {("https", "acme.example"): NOT_FOUND}
        report = check_company("acme.example", "")
        self.assertEqual(statuses(report)["website"], "unavailable")
        self.assertIn("404", report.checks[0].detail)

    def test_redirect_to_a_different_domain(self):
        self.network.sites = {
            ("https", "acme.example"): (301, {"location": "https://other.example/"}),
            ("https", "other.example"): OK,
        }
        report = check_company("acme.example", "")
        self.assertEqual(statuses(report)["domain"], "unverified")
        self.assertIn("other.example", report.checks[2].detail)

    def test_redirect_to_the_same_site_is_consistent(self):
        self.network.sites = {
            ("https", "acme.example"): (301, {"location": "https://www.acme.example/home"}),
            ("https", "www.acme.example"): OK,
        }
        report = check_company("acme.example", "")
        self.assertEqual(statuses(report)["domain"], "verified")

    def test_redirect_to_an_unsafe_address_is_not_followed(self):
        self.network = FakeNetwork(
            {("https", "acme.example"): (302, {"location": "https://internal.example/"})},
            unsafe_hosts={"internal.example"},
        )
        install(self, self.network)
        report = check_company("acme.example", "")
        self.assertEqual(self.network.calls, [("https", "acme.example")])
        self.assertEqual(statuses(report)["domain"], "unverified")

    def test_redirect_to_an_ip_address_is_not_followed(self):
        self.network.sites = {
            ("https", "acme.example"): (302, {"location": "http://169.254.169.254/latest"}),
        }
        report = check_company("acme.example", "")
        self.assertEqual(self.network.calls, [("https", "acme.example")])
        self.assertEqual(statuses(report)["domain"], "unverified")

    def test_redirect_loop_stops(self):
        self.network.sites = {
            ("https", "acme.example"): (302, {"location": "https://acme.example/"}),
        }
        report = check_company("acme.example", "")
        self.assertEqual(len(self.network.calls), MAX_REDIRECTS + 1)
        self.assertEqual(statuses(report)["website"], "verified")

    def test_unsafe_host_is_never_contacted(self):
        self.network = FakeNetwork(unsafe_hosts={"private.example"})
        install(self, self.network)
        report = check_company("https://private.example", "")
        self.assertEqual(self.network.calls, [])
        self.assertEqual(statuses(report)["website"], "unavailable")
        self.assertEqual(statuses(report)["https"], "unavailable")

    def test_no_website_means_nothing_is_contacted(self):
        report = check_company("", "")
        self.assertEqual(self.network.calls, [])
        self.assertEqual(set(statuses(report).values()), {"unverified"})
        self.assertEqual(report.missing_information, ["Company website", "Company email domain"])

    def test_email_domain_rules(self):
        self.network.sites = {("https", "acme.example"): OK}
        cases = {
            "acme.example": "verified",
            "mail.acme.example": "verified",
            "other.example": "unverified",
            "gmail.com": "unverified",
            "": "unverified",
        }
        for email, expected in cases.items():
            report = check_company("acme.example", email)
            self.assertEqual(statuses(report)["email_domain"], expected, email)

    def test_free_email_detail_and_missing_website(self):
        self.network.sites = {("https", "acme.example"): OK}
        free = check_company("acme.example", "gmail.com")
        self.assertIn("free email", free.checks[3].detail.lower())
        no_site = check_company("", "acme.example")
        self.assertIn("no website", no_site.checks[3].detail.lower())

    def test_report_is_json_serializable_and_labelled(self):
        self.network.sites = {("https", "acme.example"): OK}
        data = check_company("acme.example", "acme.example").to_dict()
        json.dumps(data)
        labels = {item["status_label"] for item in data["checks"]}
        self.assertEqual(labels, {"Confirmed"})


class CompanyCheckApiTests(APITestCase):
    def setUp(self):
        cache.clear()
        self.user = User.objects.create_user(email="seeker@example.com", password=PASSWORD)
        self.network = FakeNetwork({("https", "acme.example"): OK})
        install(self, self.network)
        self.client.force_authenticate(self.user)
        self.url = reverse("company-check")
        self.payload = {
            "company_name": "Acme Software",
            "website": "https://acme.example",
            "email_domain": "careers@acme.example",
        }

    def by_key(self, response):
        return {item["key"]: item for item in response.data["checks"]}

    def test_requires_authentication(self):
        self.client.force_authenticate(None)
        response = self.client.post(self.url, self.payload, format="json")
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_successful_check_creates_company_and_verification(self):
        response = self.client.post(self.url, self.payload, format="json")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        checks = self.by_key(response)
        self.assertEqual(checks["website"]["status"], "verified")
        self.assertEqual(checks["email_domain"]["status"], "verified")
        self.assertIn("does not prove", response.data["disclaimer"])

        company = Company.objects.get()
        self.assertEqual(company.name, "Acme Software")
        verification = CompanyVerification.objects.get()
        self.assertEqual(verification.company, company)
        self.assertEqual(verification.checked_by, self.user)
        self.assertEqual(verification.website_status, "verified")
        self.assertEqual(response.data["company"]["id"], company.pk)

    def test_same_company_name_reuses_the_company(self):
        self.client.post(self.url, self.payload, format="json")
        again = dict(self.payload, company_name="  acme   SOFTWARE ")
        self.client.post(self.url, again, format="json")
        self.assertEqual(Company.objects.count(), 1)
        self.assertEqual(CompanyVerification.objects.count(), 2)

    def test_company_name_is_required(self):
        response = self.client.post(self.url, {"website": "https://acme.example"}, format="json")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_unsafe_or_invalid_websites_are_rejected_without_any_request(self):
        for website in (
            "javascript:alert(1)", "ftp://acme.example", "http://localhost:8000",
            "http://127.0.0.1", "http://169.254.169.254", "https://acme.example:8080",
            "https://user:pw@acme.example", "not a domain",
        ):
            response = self.client.post(
                self.url, dict(self.payload, website=website), format="json"
            )
            self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST, website)
        self.assertEqual(self.network.calls, [])
        self.assertEqual(CompanyVerification.objects.count(), 0)

    def test_invalid_email_domain_is_rejected(self):
        response = self.client.post(
            self.url, dict(self.payload, email_domain="not valid"), format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_website_and_email_are_optional(self):
        response = self.client.post(self.url, {"company_name": "Acme Software"}, format="json")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(self.by_key(response)["website"]["status"], "unverified")
        self.assertEqual(self.network.calls, [])
        self.assertIn("Company website", response.data["missing_information"])

    def test_address_that_resolves_to_a_private_ip_is_not_contacted(self):
        self.network.unsafe_hosts.add("sneaky.example")
        response = self.client.post(
            self.url, dict(self.payload, website="https://sneaky.example"), format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(self.by_key(response)["website"]["status"], "unavailable")
        self.assertEqual(self.network.calls, [])

    def test_company_checks_are_rate_limited(self):
        for _ in range(20):
            ok = self.client.post(self.url, self.payload, format="json")
            self.assertEqual(ok.status_code, status.HTTP_200_OK)
        blocked = self.client.post(self.url, self.payload, format="json")
        self.assertEqual(blocked.status_code, status.HTTP_429_TOO_MANY_REQUESTS)