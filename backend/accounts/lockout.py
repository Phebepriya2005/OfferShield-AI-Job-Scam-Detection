"""
Temporary lockout after repeated failed logins.

After 5 wrong passwords for the same email from the same address, further
attempts are refused for 15 minutes, even with the right password. Unknown
emails are counted in exactly the same way, so the lockout never reveals
whether an account exists.

The counter is per email AND address, so one person guessing cannot lock the
real owner out from their own address. The address comes from DRF's
get_ident(), which ignores a faked X-Forwarded-For header unless NUM_PROXIES
says there is a trusted proxy.
"""

import hashlib

from django.core.cache import cache
from rest_framework.throttling import BaseThrottle

FAILURE_LIMIT = 5
WINDOW_SECONDS = 15 * 60
LOCKED_MESSAGE = (
    "Too many failed login attempts. Please wait 15 minutes, or reset your password."
)


def client_address(request):
    return BaseThrottle().get_ident(request) or "unknown"


def submitted_email(request):
    data = request.data
    value = data.get("email") if hasattr(data, "get") else None
    return value.strip().lower()[:254] if isinstance(value, str) else ""


def _key(request, email):
    raw = f"{email}|{client_address(request)}"
    return "login-failures:" + hashlib.sha256(raw.encode("utf-8")).hexdigest()


def is_locked(request, email):
    return cache.get(_key(request, email), 0) >= FAILURE_LIMIT


def record_failure(request, email):
    key = _key(request, email)
    cache.set(key, cache.get(key, 0) + 1, WINDOW_SECONDS)


def clear_failures(request, email):
    cache.delete(_key(request, email))