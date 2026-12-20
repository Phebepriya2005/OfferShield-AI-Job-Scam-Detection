"""Turns a PostgreSQL connection string (DATABASE_URL) into Django database settings.

Example:
    postgresql://user:p%40ssword@host.example.com:5432/dbname?sslmode=require

Special characters in a password (for example @ : /) must be percent-encoded
in the string. They are decoded here.
"""

from urllib.parse import parse_qs, unquote, urlparse


def database_from_url(url):
    parsed = urlparse(url.strip())

    if parsed.scheme not in ("postgres", "postgresql"):
        # The message never includes the string itself, because it contains a password
        raise ValueError("DATABASE_URL must start with postgresql://")

    name = unquote(parsed.path.lstrip("/"))
    if not parsed.hostname or not name:
        raise ValueError("DATABASE_URL must include a host and a database name")

    # Options after the "?" (for example sslmode=require) are passed on to PostgreSQL
    options = {key: values[-1] for key, values in parse_qs(parsed.query).items()}
    # A sleeping database needs a few seconds to wake up, so wait longer than usual
    options.setdefault("connect_timeout", "30")

    return {
        "ENGINE": "django.db.backends.postgresql",
        "NAME": name,
        "USER": unquote(parsed.username or ""),
        "PASSWORD": unquote(parsed.password or ""),
        "HOST": parsed.hostname,
        "PORT": str(parsed.port or 5432),
        "OPTIONS": options,
    }