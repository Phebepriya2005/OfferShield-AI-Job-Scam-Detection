# OfferShield security notes

This document describes what OfferShield does to protect its users and data,
and, just as importantly, what it does not do yet.

## What is in place

| Area | Measure |
|---|---|
| Passwords | Hashed with Django's PBKDF2. Minimum length, common-password, numeric-only and similarity checks. |
| Login | Short-lived access tokens (30 min) and rotating refresh tokens (7 days) that are blacklisted on logout, password reset and account deactivation. Lockout for 15 minutes after 5 failed attempts per account and address. The lockout treats unknown emails identically, so it does not reveal which accounts exist. |
| Rate limits | General limits per address and per user, plus tighter limits on analysis (30/hour), company checks (20/hour), report submission (10/hour), screenshot reading (20/hour), feedback (5/hour) and password reset (5/hour). The `X-Forwarded-For` header is ignored unless a trusted proxy is configured, so addresses cannot be faked. |
| Authorization | Roles (job seeker, moderator, administrator) are read from the database on every request. Users only ever see their own analyses, saved items and notifications (other users' items return 404). Registration cannot choose a role. Administrators cannot change their own account or superuser accounts. Moderators cannot review their own reports. Role changes and moderation decisions are written to an audit log. |
| Input handling | All input goes through validating serializers. The database is only accessed through the ORM (no raw SQL). Application links with unsafe schemes (`javascript:`, `data:`) are rejected. |
| Untrusted text | Job postings and screenshot text are only matched against fixed patterns, never executed or followed as instructions. They are shown as plain text, and links inside postings are never clickable. The frontend never uses `dangerouslySetInnerHTML`. Notification links, although created by the server, only become clickable if they are paths inside the app. |
| File uploads | The real file content is checked (PNG, JPEG or PDF only), with size, pixel and file-count limits. Files are stored under random names and served only through a permission-checked endpoint as downloads with `nosniff`. Screenshots sent for text reading are processed in memory and discarded. |
| Company checker | Only public internet addresses are contacted (private, local and reserved ranges are refused, including after redirects), only ports 80 and 443, with timeouts, and only response headers are read. |
| Privacy | Community reports are labelled as unverified user reports, and are only shown after moderator approval, without the reporter's identity. Evidence files are visible only to the uploader and moderators. |
| Secrets | Read from environment files that Git ignores. A push script refuses to upload `.env` files. |
| Production settings | `DEBUG` is off by default. HTTPS redirect, secure cookies and HSTS switch on when `DEBUG` is off. The app refuses to start in production with a weak secret key. The Django admin address can be changed. |

## Known limitations

- **Tokens are kept in the browser's local storage.** A cross-site scripting bug
  would expose them. The app avoids that class of bug (React escapes all output,
  no raw HTML), and a Content-Security-Policy header should be added at the
  hosting layer. Moving tokens to HttpOnly cookies would be a larger change.
- **Rate-limit and lockout counters live in the cache.** The default cache is
  per server process. With several workers, set `USE_DB_CACHE=True` (or use Redis)
  so they share counters.
- **There is no email verification, two-factor login or CAPTCHA.**
- **The lockout is temporary and per address.** A distributed attack from many
  addresses is only slowed by the general rate limits.
- **Uploaded evidence is not scanned for malware.** Files are never opened in the
  browser or executed by the server, and are downloaded as attachments.
- **The scam detection is heuristic.** It can miss clever scams and flag harmless
  postings. It is guidance for users and not a security control.
- **Development email is printed to the console.** Real password-reset email needs
  an SMTP service.
- **Feedback is free text from logged-in users.** It is only read in the Django
  admin site, which escapes it, and it is never shown to other users.
**On free hosting all visitors share one rate-limit address, uploaded evidence files are discarded on restart, and password-reset emails are not delivered.**

## Before deploying

1. Create a new database user and strong password, a new `SECRET_KEY` (50+ characters) and set `DEBUG=False`.
2. Set `ALLOWED_HOSTS`, `CORS_ALLOWED_ORIGINS`, `CSRF_TRUSTED_ORIGINS`, `FRONTEND_URL` and a hard-to-guess `ADMIN_URL`.
3. Set `NUM_PROXIES` and `BEHIND_PROXY` to match the hosting platform, and `USE_DB_CACHE=True` for several workers.
4. Configure real email delivery.
5. Add security headers (Content-Security-Policy, Referrer-Policy) at the frontend host.
6. Keep uploaded files outside the web root and limit request size at the web server. Note that many free hosts discard uploaded files on restart.
7. Run `python manage.py check --deploy`, `pip-audit` and `npm audit`.
8. After HTTPS works, raise `SECURE_HSTS_SECONDS`.

## Reporting a problem

If you find a security problem, please open a private security advisory on the
GitHub repository instead of a public issue.