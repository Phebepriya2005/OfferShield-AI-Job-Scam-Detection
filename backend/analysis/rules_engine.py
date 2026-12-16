"""
OfferShield rule-based scam indicator engine.

This module is plain Python. It does not use the database or any web
framework, so it is fast to test and it keeps working when the AI service
is unavailable.

How it works
------------
1. The submitted fields are cleaned into a PostingInput.
2. Each "check" looks for one kind of warning sign and returns Findings.
3. Every Finding has points. The risk score is the sum of the points,
   capped at 100.
4. The score is mapped to a risk level:
   0-29 Lower, 30-59 Moderate, 60-79 High, 80-100 Very High.

Important: the score is a HEURISTIC assessment. It is not a verified
probability of fraud, and it never proves that a company is genuine or
fraudulent. All posting text is treated as untrusted data: it is only
matched against fixed patterns and never executed or followed as
instructions.
"""

from __future__ import annotations

import re
from dataclasses import asdict, dataclass, fields
from urllib.parse import urlparse

MAX_FIELD_LENGTH = 20000

DISCLAIMER = (
    "This score is a heuristic assessment based on patterns in the text you "
    "submitted. It is not a verified probability of fraud, and it does not "
    "prove that a company or offer is genuine or fraudulent. Always verify "
    "an employer through independent, official sources."
)

SEVERITY_LOW = "low"
SEVERITY_MEDIUM = "medium"
SEVERITY_HIGH = "high"

# (minimum score, stored value, display label), highest first
RISK_LEVELS = (
    (80, "very_high", "Very High Risk"),
    (60, "high", "High Risk"),
    (30, "moderate", "Moderate Risk"),
    (0, "lower", "Lower Risk"),
)


def classify_score(score):
    """Turn a 0-100 score into (level_value, level_label)."""
    score = max(0, min(100, int(score)))
    for minimum, value, label in RISK_LEVELS:
        if score >= minimum:
            return value, label
    return "lower", "Lower Risk"


# ---------------------------------------------------------------------------
# Small helpers
# ---------------------------------------------------------------------------
def _rx(pattern):
    return re.compile(pattern, re.IGNORECASE)


_NEGATION = _rx(
    r"\b(?:no|not|never|without|zero|nil|neither|nor|cannot)\b"
    r"|n['\u2019]t\b|\bfree\s+(?:of|from)\b"
)
_SENTENCE_BREAK = re.compile(r"[.!?\n;]")
_WORD = re.compile(r"[a-z\u2019']+")

# Words that may sit between a negation and the matched phrase without
# breaking the negation: "we never charge candidates any training fee".
_FILLER_WORDS = frozenset(
    """
    a an the any all anyone anybody we you your candidate candidates applicant
    applicants ask asks asked charge charges charged collect collects take takes
    need needs require requires required to pay paying payment payments fee fees
    deposit deposits amount registration training security processing
    application joining or and nor of from whatsoever kind form type money cash
    be is are will ever at hidden extra upfront advance share send provide
    submit give with otp card number pin password cvv details bank account
    offer offers promise promises make claim contact us message text call chat
    reach apply for ever
    """.split()
)


def _is_negated(text, start):
    """True if the phrase starting at `start` is negated ("no registration fee")."""
    before = text[max(0, start - 80):start]
    segment = _SENTENCE_BREAK.split(before)[-1]
    last = None
    for found in _NEGATION.finditer(segment):
        last = found
    if last is None:
        return False
    words = _WORD.findall(segment[last.end():].lower())
    return len(words) <= 12 and all(word in _FILLER_WORDS for word in words)


def _first_match(patterns, text, negatable=True):
    for pattern in patterns:
        for found in pattern.finditer(text):
            if negatable and _is_negated(text, found.start()):
                continue
            return found
    return None


def _evidence(match):
    return " ".join(match.group(0).split())[:100]


# ---------------------------------------------------------------------------
# Data classes
# ---------------------------------------------------------------------------
@dataclass
class PostingInput:
    """The submitted job posting, with every field cleaned to a string."""

    job_title: str = ""
    company_name: str = ""
    description: str = ""
    salary: str = ""
    experience: str = ""
    application_url: str = ""
    contact_email: str = ""
    contact_phone: str = ""
    fee_info: str = ""
    extra_details: str = ""

    @classmethod
    def from_mapping(cls, data):
        values = {}
        for item in fields(cls):
            raw = data.get(item.name, "") if data else ""
            values[item.name] = "" if raw is None else str(raw).strip()[:MAX_FIELD_LENGTH]
        return cls(**values)

    @property
    def full_text(self):
        parts = (
            self.job_title,
            self.company_name,
            self.description,
            self.salary,
            self.experience,
            self.fee_info,
            self.extra_details,
        )
        return "\n".join(part for part in parts if part)

    @property
    def body_text(self):
        parts = (self.job_title, self.description, self.extra_details)
        return "\n".join(part for part in parts if part)


@dataclass(frozen=True)
class Finding:
    """One warning sign. `source` says where it came from."""

    code: str
    category: str
    message: str
    severity: str
    points: int
    evidence: str = ""
    source: str = "rule_based"

    def to_dict(self):
        return asdict(self)


@dataclass(frozen=True)
class PatternRule:
    """A warning sign found by matching text patterns."""

    code: str
    category: str
    message: str
    severity: str
    points: int
    patterns: tuple
    negatable: bool = True

    def finding(self, evidence=""):
        return Finding(
            self.code, self.category, self.message, self.severity, self.points, evidence
        )

    def run(self, text):
        match = _first_match(self.patterns, text, self.negatable)
        return self.finding(_evidence(match)) if match else None


@dataclass
class AnalysisResult:
    risk_score: int
    risk_level: str
    risk_label: str
    findings: list
    missing_information: list
    explanation: str
    recommendations: list
    confidence: str
    disclaimer: str = DISCLAIMER

    @property
    def warning_signs(self):
        return [finding.message for finding in self.findings]

    def to_dict(self):
        return {
            "risk_score": self.risk_score,
            "risk_level": self.risk_level,
            "risk_label": self.risk_label,
            "warning_signs": self.warning_signs,
            "findings": [finding.to_dict() for finding in self.findings],
            "missing_information": self.missing_information,
            "explanation": self.explanation,
            "recommendations": self.recommendations,
            "confidence": self.confidence,
            "disclaimer": self.disclaimer,
            "analysis_method": "rule_based",
        }


# ---------------------------------------------------------------------------
# Pattern rules
# ---------------------------------------------------------------------------
_RUPEE = r"(?:(?<![a-z])rs\.?|inr|\u20b9)"

_FEE_WORDS = (
    r"(?:registration|training|security|processing|application|joining|admission"
    r"|onboarding|verification|kit|uniform|laptop|refundable|interview"
    r"|certification|document|id\s+card)"
)
FEE_RULE = PatternRule(
    code="registration_fee",
    category="Payment request",
    message="The posting asks for, or mentions, a registration, training, deposit or similar fee.",
    severity=SEVERITY_HIGH,
    points=45,
    patterns=(
        _rx(rf"\b{_FEE_WORDS}\s+(?:fee|fees|charge|charges|deposit|amount|payment)\b"),
        _rx(
            r"\b(?:must|need\s+to|needs\s+to|have\s+to|will\s+have\s+to|please|kindly"
            r"|required\s+to)\s+(?:first\s+)?(?:pay|deposit|transfer|remit)\b"
            r"(?!\s+(?:attention|heed|close))"
        ),
        _rx(
            rf"{_RUPEE}\s*[\d,]+(?:\s*/-)?\s*(?:as|for|towards)\s+(?:the\s+)?"
            r"(?:registration|training|security|processing|kit|verification|joining)"
        ),
        _rx(
            r"\b(?:pay|deposit|transfer)\b[^.\n]{0,40}?\bto\s+(?:confirm|secure|book|reserve)"
            r"\s+(?:your\s+)?(?:seat|slot|position|job|placement)\b"
        ),
    ),
)

GUARANTEE_RULE = PatternRule(
    code="guaranteed_job",
    category="Unrealistic promise",
    message="The posting promises a guaranteed job or selection, or says no interview is needed.",
    severity=SEVERITY_HIGH,
    points=25,
    patterns=(
        _rx(r"\b(?:job|placement|selection)\s+(?:guarantee|guaranteed|assurance|assured)\b"),
        _rx(r"\bguaranteed\s+(?:job|placement|selection|offer|joining|employment)\b"),
        _rx(r"\b100\s*%\s*(?:placement|selection|job\s+assurance)\b"),
        _rx(r"\bassured\s+(?:job|placement|selection)\b"),
        _rx(r"\b(?:no|without)\s+interviews?\b"),
        _rx(r"\bselected\s+without\b"),
    ),
)

_CRITICAL_VERBS = (
    r"(?:send|share|provide|submit|upload|enter|give|forward|tell|reply\s+with"
    r"|need|needs|require|requires|required|mandatory|compulsory)"
)
_CRITICAL_TERMS = (
    r"(?:otp|one[- ]time\s+password|cvv|upi\s*pin|atm\s*pin|card\s+number"
    r"|(?:debit|credit)\s+card\s+(?:number|details|photo|pin)"
    r"|net\s*banking\s+(?:password|login|details)|(?:account|login|email)\s+password)"
)
CRITICAL_RULE = PatternRule(
    code="sensitive_credentials",
    category="Sensitive information",
    message="The posting asks for an OTP, card number, PIN or banking password. No genuine hiring process needs these.",
    severity=SEVERITY_HIGH,
    points=40,
    patterns=(_rx(rf"\b{_CRITICAL_VERBS}\b[^.\n]{{0,60}}?\b{_CRITICAL_TERMS}\b"),),
)

_IDENTITY_VERBS = r"(?:send|share|provide|submit|upload|forward|attach|reply\s+with|whatsapp|email|mail)"
_IDENTITY_TERMS = (
    r"(?:aadhaar|aadhar|adhar|pan\s*card|pan\s+number"
    r"|passport(?!\s*[- ]?\s*(?:size|photo|photograph))"
    r"|bank\s+account|account\s+number|bank\s+details|bank\s+passbook|passbook|ifsc"
    r"|driving\s+licen[cs]e|voter\s+id|social\s+security|ssn)"
)
IDENTITY_RULE = PatternRule(
    code="identity_documents",
    category="Sensitive information",
    message=(
        "The posting asks for identity or bank details. Genuine employers may collect "
        "these, but only after a verified offer and through official onboarding."
    ),
    severity=SEVERITY_MEDIUM,
    points=20,
    patterns=(
        _rx(rf"\b{_IDENTITY_VERBS}\b[^.\n]{{0,60}}?\b{_IDENTITY_TERMS}\b"),
        _rx(rf"\b{_IDENTITY_TERMS}\b[^.\n]{{0,40}}?\b(?:required|needed|mandatory|compulsory)\b"),
    ),
)

CHANNEL_RULE = PatternRule(
    code="messaging_channel",
    category="Suspicious communication",
    message="The recruiter communicates through WhatsApp or Telegram instead of an official company channel.",
    severity=SEVERITY_MEDIUM,
    points=15,
    patterns=(
        _rx(r"\b(?:on|via|through|over|using|by|to)\s+(?:whats\s?app|watsapp|telegram)\b"),
        _rx(
            r"\b(?:contact|message|msg|text|dm|chat|reach|call|ping|send|share|forward"
            r"|reply|connect|join)\b[^.\n]{0,40}?\b(?:whats\s?app|watsapp|telegram)\b"
        ),
        _rx(
            r"\b(?:whats\s?app|watsapp|telegram)\s+"
            r"(?:number|no|only|us|me|group|channel|id|link|chat)\b"
        ),
    ),
)

PRESSURE_RULE = PatternRule(
    code="pressure_tactics",
    category="Pressure",
    message="The posting pressures you to act quickly (limited seats, hurry, last chance).",
    severity=SEVERITY_MEDIUM,
    points=12,
    patterns=(
        _rx(r"\b(?:limited|only\s+(?:a\s+)?few)\s+(?:seats|slots|vacancies|openings|positions|posts)\b"),
        _rx(r"\b(?:hurry|act\s+now|last\s+chance|today\s+only|seats?\s+(?:are\s+)?filling\s+fast|don'?t\s+miss)\b"),
        _rx(r"\b(?:apply|register|pay|confirm)\b[^.\n]{0,30}\bwithin\s+(?:24|48)\s+hours\b"),
        _rx(r"\b(?:register|apply|pay)\s+(?:today|immediately)\s+(?:to|or|and)\b"),
        _rx(r"\boffer\s+(?:valid|expires?|ends?)\s+(?:today|tonight|soon)\b"),
    ),
)

TASK_RULE = PatternRule(
    code="task_scam",
    category="Common scam pattern",
    message="The work described (for example copy-paste, ad posting or liking videos) matches common task-based work-from-home scams.",
    severity=SEVERITY_MEDIUM,
    points=20,
    patterns=(
        _rx(
            r"\b(?:copy\s*(?:and|&|/|-)?\s*paste|captcha\s+(?:entry|filling|typing)"
            r"|ad(?:s|vertisement)?\s+posting|mystery\s+shopper|payment\s+processing\s+agent"
            r"|reshipping|package\s+forwarding|like\s+(?:and|&)\s+subscribe)\b"
        ),
        _rx(r"\b(?:like|rate|review|watch)\s+(?:youtube\s+)?(?:videos|products|ads)\s+(?:and|to)\s+earn\b"),
    ),
)

EARNINGS_RULE = PatternRule(
    code="earnings_promise",
    category="Unrealistic promise",
    message="The posting promises fast, easy or very high earnings.",
    severity=SEVERITY_MEDIUM,
    points=15,
    patterns=(
        _rx(
            rf"\bearn\s+(?:up\s+to\s+)?(?:{_RUPEE}|\$|usd)?\s*[\d,]+(?:\.\d+)?\s*"
            r"(?:k|lakhs?|lacs?)?\s*(?:/|per\s+)?\s*(?:day|daily|week|weekly|hour|hourly)\b"
        ),
        _rx(r"\b(?:easy|quick|fast|instant)\s+(?:money|income|cash|earnings?)\b"),
        _rx(r"\bearn\s+(?:lakhs?|thousands?)\b"),
        _rx(r"\b(?:daily|weekly)\s+(?:payment|payout|payouts|pay|salary|income)\b"),
        _rx(r"\bget\s+paid\s+(?:daily|weekly|instantly)\b"),
        _rx(r"\bearn\s+(?:money\s+)?from\s+home\b"),
        _rx(r"\b(?:unlimited|guaranteed)\s+(?:income|earnings?)\b"),
    ),
)

CHEQUE_RULE = PatternRule(
    code="cheque_scam",
    category="Payment request",
    message="The posting mentions sending you a cheque or returning part of a payment, a pattern used in overpayment scams.",
    severity=SEVERITY_HIGH,
    points=35,
    patterns=(
        _rx(r"\bwe\s+(?:will|shall)\s+(?:send|mail|post)\s+(?:you\s+)?(?:a\s+)?(?:cheque|check)\b"),
        _rx(r"\bdeposit\s+(?:the|this|that)\s+(?:cheque|check)\b"),
        _rx(r"\b(?:send|wire|transfer)\s+(?:back\s+)?the\s+(?:remaining|balance|difference|excess)\b"),
    ),
)


# ---------------------------------------------------------------------------
# Fee check (text patterns plus the dedicated fee field)
# ---------------------------------------------------------------------------
_NO_FEE_VALUES = frozenset(
    {"no", "none", "nil", "na", "n/a", "not applicable", "zero", "free",
     "no fee", "no fees", "no charge", "no charges", "0", "-", "--"}
)


def _is_no_fee(value):
    cleaned = re.sub(r"[^\w\s/-]", "", value.lower()).strip()
    return cleaned in _NO_FEE_VALUES or cleaned.startswith(("no ", "not ", "nil", "zero", "free"))


def check_fees(posting):
    hit = FEE_RULE.run(posting.full_text)
    if hit:
        return [hit]
    if posting.fee_info and not _is_no_fee(posting.fee_info):
        return [FEE_RULE.finding(posting.fee_info[:100])]
    return []


def _rule_check(rule):
    def run(posting):
        hit = rule.run(posting.full_text)
        return [hit] if hit else []

    return run


# ---------------------------------------------------------------------------
# Links, hosts and email addresses
# ---------------------------------------------------------------------------
URL_SHORTENERS = (
    "bit.ly", "tinyurl.com", "t.co", "goo.gl", "cutt.ly", "rb.gy", "is.gd",
    "shorturl.at", "ow.ly", "buff.ly", "t.ly", "tiny.cc", "rebrand.ly", "s.id",
)
MESSAGING_HOSTS = ("wa.me", "whatsapp.com", "t.me", "telegram.me")
SUSPICIOUS_TLDS = (
    ".xyz", ".top", ".click", ".icu", ".buzz", ".tk", ".ml", ".ga", ".cf",
    ".gq", ".work", ".rest", ".cyou", ".monster", ".loan",
)
# Job boards and hiring platforms. Applying through them is normal, so we do
# not compare their domain with the company's email domain. This list does
# NOT mean listings on these sites are trustworthy.
KNOWN_JOB_PLATFORMS = (
    "lever.co", "greenhouse.io", "myworkdayjobs.com", "workday.com",
    "smartrecruiters.com", "linkedin.com", "naukri.com", "indeed.com",
    "internshala.com", "glassdoor.com", "ashbyhq.com", "icims.com", "taleo.net",
    "bamboohr.com", "jobvite.com", "zohorecruit.com", "wellfound.com",
    "instahyre.com", "foundit.in", "apna.co", "cutshort.io",
)
FREE_EMAIL_DOMAINS = frozenset(
    {"gmail.com", "googlemail.com", "yahoo.com", "yahoo.in", "yahoo.co.in",
     "ymail.com", "outlook.com", "hotmail.com", "live.com", "rediffmail.com",
     "protonmail.com", "proton.me", "aol.com", "icloud.com", "mail.com",
     "gmx.com", "yandex.com"}
)
KNOWN_BRANDS = (
    "google", "amazon", "microsoft", "tcs", "tata consultancy services",
    "infosys", "wipro", "accenture", "cognizant", "deloitte", "ibm", "hcl",
    "capgemini", "flipkart", "paytm", "zomato", "swiggy", "facebook", "apple",
    "oracle", "adobe", "cisco", "intel", "dell", "jpmorgan", "jp morgan",
    "goldman sachs",
)
_IPV4 = re.compile(r"^\d{1,3}(?:\.\d{1,3}){3}$")


def _parse_url(url):
    if not url:
        return None
    raw = url.strip()
    if "://" not in raw:
        raw = "//" + raw
    try:
        return urlparse(raw)
    except ValueError:
        return None


def _host(url):
    parsed = _parse_url(url)
    if parsed is None:
        return ""
    try:
        host = parsed.hostname or ""
    except ValueError:
        return ""
    host = host.lower()
    return host[4:] if host.startswith("www.") else host


def _host_matches(host, domains):
    return any(host == domain or host.endswith("." + domain) for domain in domains)


def _same_site(host_a, host_b):
    return host_a == host_b or host_a.endswith("." + host_b) or host_b.endswith("." + host_a)


def check_channels(posting):
    hit = CHANNEL_RULE.run(posting.full_text)
    if hit:
        return [hit]
    host = _host(posting.application_url)
    if host and _host_matches(host, MESSAGING_HOSTS):
        return [CHANNEL_RULE.finding(host)]
    return []


def check_url(posting):
    host = _host(posting.application_url)
    if not host:
        return []
    parsed = _parse_url(posting.application_url)
    findings = []
    if _host_matches(host, URL_SHORTENERS):
        findings.append(Finding(
            "shortened_link", "Suspicious link",
            "The application link is a shortened URL, which hides where it really leads.",
            SEVERITY_MEDIUM, 15, host,
        ))
    if _IPV4.match(host):
        findings.append(Finding(
            "ip_address_link", "Suspicious link",
            "The application link uses a raw IP address instead of a company website name.",
            SEVERITY_MEDIUM, 20, host,
        ))
    if host.endswith(SUSPICIOUS_TLDS):
        findings.append(Finding(
            "suspicious_domain", "Suspicious link",
            "The application link uses a domain ending that is often used for throwaway websites.",
            SEVERITY_LOW, 10, host,
        ))
    if parsed is not None and parsed.scheme == "http":
        findings.append(Finding(
            "insecure_link", "Suspicious link",
            "The application link does not use HTTPS, so the connection is not encrypted.",
            SEVERITY_LOW, 8, host,
        ))
    return findings


def _known_brand(company_name):
    normalized = re.sub(r"[^a-z0-9 ]", " ", company_name.lower())
    for brand in KNOWN_BRANDS:
        if re.search(rf"\b{re.escape(brand)}\b", normalized):
            return brand
    return ""


def check_email(posting):
    email = posting.contact_email.lower()
    if "@" not in email:
        return []
    domain = email.rsplit("@", 1)[-1].strip().strip(">")
    if not domain:
        return []

    if domain in FREE_EMAIL_DOMAINS:
        brand = _known_brand(posting.company_name)
        if brand:
            return [Finding(
                "brand_free_email", "Suspicious contact",
                "The posting names a well-known company but the recruiter contacts you from a free email address.",
                SEVERITY_MEDIUM, 20, domain,
            )]
        return [Finding(
            "free_email_contact", "Suspicious contact",
            "The recruiter contact is a free email address (for example Gmail) rather than a company email address.",
            SEVERITY_LOW, 10, domain,
        )]

    host = _host(posting.application_url)
    if (
        host
        and not _host_matches(host, KNOWN_JOB_PLATFORMS)
        and not _host_matches(host, URL_SHORTENERS)
        and not _host_matches(host, MESSAGING_HOSTS)
        and not _same_site(host, domain)
    ):
        return [Finding(
            "domain_mismatch", "Suspicious contact",
            "The email domain and the application link domain do not match.",
            SEVERITY_LOW, 8, f"{domain} vs {host}",
        )]
    return []


# ---------------------------------------------------------------------------
# Salary check
# ---------------------------------------------------------------------------
_AMOUNT = re.compile(
    r"(\d[\d,]{0,14}(?:\.\d{1,2})?)\s*(k|lakhs?|lacs?|lpa|crores?|cr)?\b", re.IGNORECASE
)
_SUFFIX_MULTIPLIER = {
    "k": 1_000, "lakh": 100_000, "lakhs": 100_000, "lac": 100_000,
    "lacs": 100_000, "lpa": 100_000, "crore": 10_000_000,
    "crores": 10_000_000, "cr": 10_000_000,
}
_FOREIGN_CURRENCY = _rx(r"[$\u00a3\u20ac]|\b(?:usd|eur|gbp)\b")
_LPA = _rx(r"\blpa\b")
_PER_MONTH = _rx(r"per\s*month|/\s*month|\bmonthly\b|\bpm\b|\ba\s+month\b")
_PER_DAY = _rx(r"per\s*day|/\s*day|\bdaily\b|\ba\s+day\b")
_PER_WEEK = _rx(r"per\s*week|/\s*week|\bweekly\b|\ba\s+week\b")
_PER_HOUR = _rx(r"per\s*(?:hour|hr)|/\s*(?:hour|hr)|\bhourly\b")
_PER_YEAR = _rx(r"per\s*(?:year|annum)|/\s*(?:year|yr)|\byearly\b|\bannual(?:ly)?\b|\bannum\b|\bctc\b")
_INTERN_HINT = _rx(r"\b(?:intern|interns|internship|trainee|stipend)\b")
_ENTRY_HINT = _rx(
    r"\b(?:freshers?|entry[- ]level|no\s+experience"
    r"|0\s*(?:-|to)\s*1\s*(?:years?|yrs?)?|0\s*(?:years?|yrs?)"
    r"|any\s+graduate|students?)\b"
)

ENTRY_LEVEL_MONTHLY_LIMIT = 150_000
INTERNSHIP_MONTHLY_LIMIT = 75_000


def _estimate_monthly_pay(salary):
    """Roughly convert a salary text to a monthly figure, or None if unclear."""
    text = (salary or "").lower()
    if not text or _FOREIGN_CURRENCY.search(text):
        return None

    peak, peak_suffix = 0.0, ""
    for found in _AMOUNT.finditer(text):
        suffix = (found.group(2) or "").lower()
        value = float(found.group(1).replace(",", "")) * _SUFFIX_MULTIPLIER.get(suffix, 1)
        if value > peak:
            peak, peak_suffix = value, suffix
    if peak <= 0:
        return None

    if _LPA.search(text):
        return peak / 12
    if _PER_MONTH.search(text):
        return peak
    if _PER_DAY.search(text):
        return peak * 30
    if _PER_WEEK.search(text):
        return peak * 4.33
    if _PER_HOUR.search(text):
        return peak * 160
    if _PER_YEAR.search(text) or peak_suffix in ("lakh", "lakhs", "lac", "lacs", "crore", "crores", "cr"):
        return peak / 12
    if peak >= 1_000_000:
        return peak / 12
    return peak


def check_salary(posting):
    monthly = _estimate_monthly_pay(posting.salary)
    if monthly is None:
        return []

    if posting.experience:
        hint_text = f"{posting.experience}\n{posting.job_title}"
    else:
        hint_text = f"{posting.job_title}\n{posting.description}"

    if _INTERN_HINT.search(hint_text):
        limit = INTERNSHIP_MONTHLY_LIMIT
    elif _ENTRY_HINT.search(hint_text):
        limit = ENTRY_LEVEL_MONTHLY_LIMIT
    else:
        return []

    if monthly >= limit:
        return [Finding(
            "unrealistic_salary", "Unrealistic promise",
            "The stated pay looks unusually high for an entry-level or internship role.",
            SEVERITY_MEDIUM, 20, posting.salary[:100],
        )]
    return []


# ---------------------------------------------------------------------------
# Missing information and tone
# ---------------------------------------------------------------------------
def check_missing_information(posting):
    findings = []
    if not posting.company_name:
        findings.append(Finding(
            "missing_company_name", "Missing information",
            "No company name was provided, so the employer cannot be identified.",
            SEVERITY_LOW, 10,
        ))
    if not (posting.application_url or posting.contact_email or posting.contact_phone):
        findings.append(Finding(
            "no_contact_channel", "Missing information",
            "No application link, email address or phone number was provided.",
            SEVERITY_LOW, 10,
        ))
    if len(posting.description) < 120:
        findings.append(Finding(
            "thin_description", "Missing information",
            "The description is very short and gives little detail about the role.",
            SEVERITY_LOW, 8,
        ))
    return findings


_EMOJI = re.compile("[\U0001F300-\U0001FAFF\u2600-\u27BF]")


def check_tone(posting):
    text = posting.body_text
    letters = [char for char in text if char.isalpha()]
    shouting = len(letters) >= 60 and sum(c.isupper() for c in letters) / len(letters) > 0.45
    exclaiming = text.count("!") >= 4
    emoji_heavy = len(_EMOJI.findall(text)) >= 6
    if shouting or exclaiming or emoji_heavy:
        return [Finding(
            "unprofessional_tone", "Presentation",
            "The message uses excessive capital letters, exclamation marks or emojis, which is common in mass-spam recruitment messages.",
            SEVERITY_LOW, 8,
        )]
    return []


# ---------------------------------------------------------------------------
# Recommendations and explanation
# ---------------------------------------------------------------------------
RECOMMENDATIONS = {
    "registration_fee": "Do not pay any registration, training, security or processing fee. Legitimate employers do not normally charge candidates to hire them.",
    "cheque_scam": "Never deposit a cheque or send money back on behalf of an employer. This is a common overpayment scam.",
    "sensitive_credentials": "Never share OTPs, card numbers, PINs or banking passwords with a recruiter. No genuine hiring process needs them.",
    "guaranteed_job": "Be cautious of guaranteed jobs or selection without an interview. Real hiring involves some form of screening.",
    "identity_documents": "Share ID and bank documents (Aadhaar, PAN, passport, bank details) only after a verified offer and through the company's official onboarding process.",
    "task_scam": "Be careful with work-from-home task jobs that pay for simple tasks. Ask exactly who pays you and for what, and verify the company first.",
    "unrealistic_salary": "Compare the stated pay with typical pay for similar roles. Offers far above the market for beginners deserve extra scrutiny.",
    "earnings_promise": "Treat promises of easy or very fast money with caution. Real jobs describe duties and pay in clear, ordinary terms.",
    "brand_free_email": "Check the company's official careers page for this role, and compare the recruiter's email with the company's real email domain.",
    "messaging_channel": "Ask for an official company email address, and be wary of recruiters who only use WhatsApp or Telegram.",
    "shortened_link": "Do not open shortened links for job applications. Ask for the company's official application page.",
    "ip_address_link": "Do not enter personal details on a page that is just an IP address. Ask for the company's official website.",
    "suspicious_domain": "Check whether this website domain really belongs to the company by finding the company's official site independently.",
    "pressure_tactics": "Take your time. A real opportunity will still be there after you verify it, so ignore pressure to decide right now.",
    "free_email_contact": "Ask the recruiter for a company email address and check it against the company's official website.",
    "domain_mismatch": "Check why the email and the application link use different domains before sharing any details.",
    "insecure_link": "Avoid entering personal details on pages that do not use HTTPS.",
    "missing_company_name": "Ask for the full legal company name and look it up independently before applying.",
    "no_contact_channel": "Ask for official contact details before sharing your resume or any personal information.",
    "thin_description": "Ask for a detailed job description, including duties, location, and the hiring process.",
    "unprofessional_tone": "Poorly written or shouting messages are common in spam. Compare them with the company's official careers page.",
}

BASELINE_RECOMMENDATIONS = (
    "Verify the company on its official website and careers page. Type the address yourself instead of using links in the message.",
    "Search for the company name together with words like \"scam\" or \"reviews\" and check independent sources.",
    "Confirm the opportunity using contact details you found independently, not only those in the posting.",
)


def _build_recommendations(findings):
    recommendations = []
    for finding in findings:
        text = RECOMMENDATIONS.get(finding.code)
        if text and text not in recommendations:
            recommendations.append(text)
    for text in BASELINE_RECOMMENDATIONS:
        if text not in recommendations:
            recommendations.append(text)
    return recommendations


def _build_explanation(score, label, findings):
    if not findings:
        return (
            f"No common warning signs were found in the information you submitted "
            f"(heuristic score {score}/100, {label}). This does not confirm that "
            f"the opportunity is genuine, so always verify the employer independently."
        )
    count = len(findings)
    noun = "warning sign" if count == 1 else "warning signs"
    text = (
        f"The submitted information triggered {count} automated {noun}, giving a "
        f"heuristic score of {score}/100 ({label})."
    )
    high = sum(1 for finding in findings if finding.severity == SEVERITY_HIGH)
    if high:
        verb = "is a serious pattern" if high == 1 else "are serious patterns"
        text += f" {high} of them {verb} commonly seen in scam postings."
    text += (
        " This is an automated assessment of patterns in the text, not a verified "
        "finding that the company or offer is fraudulent."
    )
    return text


def _missing_information(posting):
    missing = []
    if not posting.company_name:
        missing.append("Company name")
    if not posting.application_url:
        missing.append("Application link or company website")
    if not posting.contact_email:
        missing.append("Official company email address")
    if len(posting.description) < 120:
        missing.append("A detailed job description")
    return missing


def _confidence(posting):
    """Confidence reflects how much information was supplied, not whether
    the posting is genuine. Rule-based analysis is never better than Moderate."""
    provided = sum(
        1 for value in (
            posting.company_name, posting.description, posting.application_url,
            posting.contact_email, posting.salary, posting.experience,
        ) if value
    )
    if provided >= 5 and len(posting.description) >= 200:
        return "moderate"
    return "limited"


# ---------------------------------------------------------------------------
# Main entry point
# ---------------------------------------------------------------------------
CHECKS = (
    check_fees,
    _rule_check(GUARANTEE_RULE),
    _rule_check(CRITICAL_RULE),
    _rule_check(IDENTITY_RULE),
    check_channels,
    _rule_check(PRESSURE_RULE),
    _rule_check(TASK_RULE),
    _rule_check(EARNINGS_RULE),
    _rule_check(CHEQUE_RULE),
    check_salary,
    check_url,
    check_email,
    check_missing_information,
    check_tone,
)


def analyze_posting(data):
    """Analyze a job posting (a dict-like object) and return an AnalysisResult."""
    posting = PostingInput.from_mapping(data)

    findings = []
    seen = set()
    for check in CHECKS:
        for finding in check(posting):
            if finding.code not in seen:
                seen.add(finding.code)
                findings.append(finding)
    findings.sort(key=lambda item: -item.points)

    score = min(100, sum(item.points for item in findings))
    level, label = classify_score(score)

    return AnalysisResult(
        risk_score=score,
        risk_level=level,
        risk_label=label,
        findings=findings,
        missing_information=_missing_information(posting),
        explanation=_build_explanation(score, label, findings),
        recommendations=_build_recommendations(findings),
        confidence=_confidence(posting),
    )