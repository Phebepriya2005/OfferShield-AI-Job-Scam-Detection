"""
OfferShield company checker.

Runs a few automated, technical checks on a company's website and email
domain. It confirms facts only (does the address answer, is HTTPS trusted,
do the domains match). It never says that a company is genuine or fraudulent.

Safety design (this code contacts addresses that users type in):
- Only public internet addresses are contacted. The domain is resolved here
  and every address must be public, otherwise nothing is contacted (this
  prevents "server-side request forgery").
- The connection goes to the address that was checked, so the domain cannot
  switch to an internal address in between.
- Only ports 80 and 443 are used, and only the home page "/" is requested.
- Only the response HEADERS are read. The page content is never read, so
  untrusted website text never enters the system.
- At most 3 redirects are followed, and each one is checked again.
- Timeouts are strict.
- Error messages are generic, so the checker cannot be used to find out
  which internal addresses exist.
"""

from __future__ import annotations

import ipaddress
import re
import socket
import ssl
import time
from dataclasses import dataclass
from urllib.parse import urljoin, urlparse

from analysis.rules_engine import FREE_EMAIL_DOMAINS

CONNECT_TIMEOUT = 5.0
TOTAL_DEADLINE = 15.0
MAX_REDIRECTS = 3
MAX_ADDRESSES = 3
MAX_HEAD_BYTES = 16 * 1024
ALLOWED_PORTS = (80, 443)
REDIRECT_STATUSES = (301, 302, 303, 307, 308)
USER_AGENT = "OfferShieldCompanyCheck/1.0 (header check only)"

VERIFIED = "verified"
UNAVAILABLE = "unavailable"
UNVERIFIED = "unverified"

STATUS_LABELS = {
    VERIFIED: "Confirmed",
    UNAVAILABLE: "Could not be checked",
    UNVERIFIED: "Not verified",
}

DISCLAIMER = (
    "These automated checks only look at technical facts. A confirmed check "
    "does not prove that a company is genuine, and a check that is not "
    "confirmed does not prove a problem. Always verify an employer through "
    "independent, official sources."
)

BLOCKED_SUFFIXES = (
    ".local", ".localhost", ".internal", ".lan", ".home", ".corp",
    ".intranet", ".private", ".localdomain",
)

_HOST_RX = re.compile(
    r"^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+"
    r"[a-z][a-z0-9-]{0,61}[a-z0-9]$"
)


class UnsafeTarget(Exception):
    """The address is not a public internet address."""


class FetchError(Exception):
    """The website could not be reached."""


class TlsError(FetchError):
    """The HTTPS certificate could not be validated."""


# ---------------------------------------------------------------------------
# Cleaning what the user typed
# ---------------------------------------------------------------------------
def _is_ip_literal(host):
    try:
        ipaddress.ip_address(host.strip("[]"))
        return True
    except ValueError:
        return False


def normalize_host(host):
    """Return a clean, lower-case ASCII domain name or raise ValueError."""
    host = (host or "").strip().lower().rstrip(".")
    if not host:
        raise ValueError("empty host")
    try:
        host = host.encode("idna").decode("ascii")
    except UnicodeError:
        raise ValueError("invalid host")
    if _is_ip_literal(host):
        raise ValueError("IP addresses are not accepted")
    if not _HOST_RX.match(host):
        raise ValueError("invalid host")
    if host.endswith(BLOCKED_SUFFIXES):
        raise ValueError("internal names are not accepted")
    return host


def extract_host(value):
    """Get the domain from a website address. "" if empty, ValueError if invalid."""
    raw = (value or "").strip()
    if not raw:
        return ""
    if len(raw) > 300:
        raise ValueError("too long")
    has_scheme = "://" in raw
    try:
        parsed = urlparse(raw if has_scheme else "//" + raw)
        port = parsed.port
        host = parsed.hostname
    except ValueError:
        raise ValueError("invalid address")
    if has_scheme and parsed.scheme.lower() not in ("http", "https"):
        raise ValueError("only http and https are accepted")
    if parsed.username or parsed.password:
        raise ValueError("addresses with a username are not accepted")
    if port not in (None, *ALLOWED_PORTS):
        raise ValueError("only the standard web ports are accepted")
    return normalize_host(host or "")


def extract_email_domain(value):
    """Get the domain from an email address or a bare domain. "" if invalid."""
    raw = (value or "").strip().lower()
    if "@" in raw:
        raw = raw.rsplit("@", 1)[-1]
    raw = raw.strip().strip(">").rstrip(".")
    if not raw:
        return ""
    try:
        return normalize_host(raw)
    except ValueError:
        return ""


def _same_site(host_a, host_b):
    return (
        host_a == host_b
        or host_a.endswith("." + host_b)
        or host_b.endswith("." + host_a)
    )


# ---------------------------------------------------------------------------
# Network (kept small so tests can replace it)
# ---------------------------------------------------------------------------
def is_public_ip(address):
    """True only for ordinary public internet addresses."""
    try:
        ip = ipaddress.ip_address(address)
    except ValueError:
        return False
    if isinstance(ip, ipaddress.IPv6Address) and ip.ipv4_mapped:
        ip = ip.ipv4_mapped
    return ip.is_global and not ip.is_multicast


def resolve_public_addresses(host, port):
    """Look up a domain. Refuse it if ANY address it points to is not public."""
    try:
        infos = socket.getaddrinfo(host, port, type=socket.SOCK_STREAM)
    except (socket.gaierror, UnicodeError, OSError):
        raise FetchError("lookup failed")

    addresses = []
    for family, _type, _proto, _canon, sockaddr in infos:
        address = sockaddr[0]
        if not is_public_ip(address):
            raise UnsafeTarget("not a public address")
        if (family, address) not in addresses:
            addresses.append((family, address))
    if not addresses:
        raise FetchError("no address")
    return addresses


def _parse_head(raw):
    head = raw.split(b"\r\n\r\n", 1)[0].decode("latin-1", errors="replace")
    lines = head.split("\r\n")
    match = re.match(r"^HTTP/\d(?:\.\d)?\s+(\d{3})\b", lines[0])
    if not match:
        raise FetchError("not an HTTP response")
    headers = {}
    for line in lines[1:]:
        if ":" in line:
            name, value = line.split(":", 1)
            headers.setdefault(name.strip().lower(), value.strip())
    return int(match.group(1)), headers


def read_response_head(family, ip, host, port, use_tls, timeout):
    """Connect to one address and read ONLY the status line and headers."""
    raw_socket = None
    connection = None
    try:
        raw_socket = socket.socket(family, socket.SOCK_STREAM)
        raw_socket.settimeout(timeout)
        raw_socket.connect((ip, port))
        connection = raw_socket
        if use_tls:
            context = ssl.create_default_context()  # verifies the certificate
            try:
                connection = context.wrap_socket(raw_socket, server_hostname=host)
            except ssl.SSLError as exc:
                raise TlsError("certificate could not be validated") from exc

        request = (
            f"GET / HTTP/1.1\r\nHost: {host}\r\nUser-Agent: {USER_AGENT}\r\n"
            "Accept: */*\r\nConnection: close\r\n\r\n"
        )
        connection.sendall(request.encode("ascii"))

        data = b""
        while b"\r\n\r\n" not in data and len(data) < MAX_HEAD_BYTES:
            chunk = connection.recv(4096)
            if not chunk:
                break
            data += chunk
        return _parse_head(data)
    except TlsError:
        raise
    except OSError as exc:
        raise FetchError("connection failed") from exc
    finally:
        for sock in (connection, raw_socket):
            if sock is not None:
                try:
                    sock.close()
                except OSError:
                    pass


# ---------------------------------------------------------------------------
# Probing a website
# ---------------------------------------------------------------------------
@dataclass
class ProbeResult:
    reached: bool = False
    status_code: int | None = None
    final_host: str = ""
    final_scheme: str = ""
    tls_failed: bool = False


def _fetch(host, scheme, deadline):
    port = 443 if scheme == "https" else 80
    addresses = resolve_public_addresses(host, port)[:MAX_ADDRESSES]
    last_error = None
    for family, ip in addresses:
        remaining = deadline - time.monotonic()
        if remaining <= 0:
            raise FetchError("time limit reached")
        try:
            return read_response_head(
                family, ip, host, port, scheme == "https", min(CONNECT_TIMEOUT, remaining)
            )
        except TlsError:
            raise
        except FetchError as exc:
            last_error = exc
    raise last_error or FetchError("no address")


def _redirect_target(host, scheme, location):
    """Work out where a redirect points. None if it cannot be followed safely."""
    try:
        parsed = urlparse(urljoin(f"{scheme}://{host}/", location.strip()))
        if parsed.scheme.lower() not in ("http", "https"):
            return None
        if parsed.username or parsed.password:
            return None
        if parsed.port not in (None, *ALLOWED_PORTS):
            return None
        return normalize_host(parsed.hostname or ""), parsed.scheme.lower()
    except ValueError:
        return None


def _probe(host, scheme, deadline):
    current_host, current_scheme = host, scheme
    last_status = None

    for hop in range(MAX_REDIRECTS + 1):
        try:
            status, headers = _fetch(current_host, current_scheme, deadline)
        except (UnsafeTarget, FetchError):
            if hop == 0:
                raise
            # A redirect pointed somewhere we could not (or must not) contact
            return ProbeResult(True, last_status, current_host, current_scheme)

        location = headers.get("location", "")
        if status in REDIRECT_STATUSES and location and hop < MAX_REDIRECTS:
            target = _redirect_target(current_host, current_scheme, location)
            if target is None:
                return ProbeResult(True, status, "unknown address", current_scheme)
            last_status = status
            current_host, current_scheme = target
            continue
        return ProbeResult(True, status, current_host, current_scheme)

    return ProbeResult(True, last_status, current_host, current_scheme)


def safe_probe(host, scheme, deadline):
    """Probe a website. Never raises: failures become a not-reached result."""
    try:
        return _probe(host, scheme, deadline)
    except TlsError:
        return ProbeResult(tls_failed=True)
    except (UnsafeTarget, FetchError):
        return ProbeResult()


# ---------------------------------------------------------------------------
# The checks
# ---------------------------------------------------------------------------
@dataclass
class CheckItem:
    key: str
    title: str
    status: str
    detail: str

    def to_dict(self):
        return {
            "key": self.key,
            "title": self.title,
            "status": self.status,
            "status_label": STATUS_LABELS[self.status],
            "detail": self.detail,
        }


@dataclass
class CheckReport:
    checks: list
    missing_information: list
    summary: str
    disclaimer: str = DISCLAIMER

    def to_dict(self):
        return {
            "checks": [item.to_dict() for item in self.checks],
            "missing_information": self.missing_information,
            "summary": self.summary,
            "disclaimer": self.disclaimer,
        }


def _check_website(host):
    titles = ("Website reachable", "Secure connection (HTTPS)", "Domain consistency")

    if not host:
        note = "No website was provided."
        return tuple(
            CheckItem(key, title, UNVERIFIED, note)
            for key, title in zip(("website", "https", "domain"), titles)
        )

    deadline = time.monotonic() + TOTAL_DEADLINE
    secure = safe_probe(host, "https", deadline)

    if secure.reached:
        main = secure
        if secure.final_scheme == "http":
            https_item = CheckItem(
                "https", titles[1], UNVERIFIED,
                "HTTPS works on the entered domain, but the site then redirects to plain HTTP.",
            )
        else:
            https_item = CheckItem(
                "https", titles[1], VERIFIED,
                "A trusted HTTPS connection to the entered domain was established.",
            )
    else:
        main = safe_probe(host, "http", deadline)
        reason = (
            "The HTTPS certificate could not be validated."
            if secure.tls_failed
            else "No HTTPS connection could be established."
        )
        if main.reached:
            reason += " The site responded over plain HTTP only."
        https_item = CheckItem("https", titles[1], UNAVAILABLE, reason)

    if not main.reached:
        website_item = CheckItem(
            "website", titles[0], UNAVAILABLE,
            "The website could not be reached or cannot be checked.",
        )
        domain_item = CheckItem(
            "domain", titles[2], UNAVAILABLE,
            "The domain could not be checked because the website did not respond.",
        )
        return website_item, https_item, domain_item

    if main.status_code is not None and main.status_code < 400:
        website_item = CheckItem(
            "website", titles[0], VERIFIED,
            f"A web server answered (HTTP {main.status_code}). This shows only that "
            "the address responds, not that the company is genuine.",
        )
    else:
        website_item = CheckItem(
            "website", titles[0], UNAVAILABLE,
            f"The website answered with an error status (HTTP {main.status_code}).",
        )

    if _same_site(main.final_host, host):
        domain_item = CheckItem(
            "domain", titles[2], VERIFIED, "The website stays on the domain you entered."
        )
    else:
        domain_item = CheckItem(
            "domain", titles[2], UNVERIFIED,
            f"The website redirects to a different address ({main.final_host}), "
            "so domain consistency could not be confirmed.",
        )
    return website_item, https_item, domain_item


def _check_email(email_host, site_host):
    title = "Email domain consistency"
    if not email_host:
        return CheckItem("email_domain", title, UNVERIFIED, "No email domain was provided.")
    if email_host in FREE_EMAIL_DOMAINS:
        return CheckItem(
            "email_domain", title, UNVERIFIED,
            "This is a free email provider, so it says nothing about the company's own domain.",
        )
    if not site_host:
        return CheckItem(
            "email_domain", title, UNVERIFIED,
            "There is no website to compare the email domain with.",
        )
    if _same_site(email_host, site_host):
        return CheckItem(
            "email_domain", title, VERIFIED,
            "The email domain matches the website domain. This shows consistency "
            "only, not that the company is genuine.",
        )
    return CheckItem(
        "email_domain", title, UNVERIFIED,
        "The email domain does not match the website domain.",
    )


def check_company(website="", email_domain=""):
    """Run all checks and return a CheckReport."""
    try:
        host = extract_host(website)
    except ValueError:
        host = ""
    email_host = extract_email_domain(email_domain)

    website_item, https_item, domain_item = _check_website(host)
    email_item = _check_email(email_host, host)
    checks = [website_item, https_item, domain_item, email_item]

    missing = []
    if not host:
        missing.append("Company website")
    if not email_host:
        missing.append("Company email domain")

    confirmed = sum(1 for item in checks if item.status == VERIFIED)
    summary = (
        f"{confirmed} of {len(checks)} automated technical checks were confirmed. "
        "Checks that are not confirmed are unknown, not proof of a problem, and "
        "confirmed checks are not proof that the company is genuine."
    )
    return CheckReport(checks=checks, missing_information=missing, summary=summary)