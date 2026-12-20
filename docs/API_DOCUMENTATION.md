# OfferShield: API Documentation

Base path: `/api`. Requests and responses are JSON unless stated (report submission and screenshot upload use `multipart/form-data`).

## Conventions

- **Authentication:** `Authorization: Bearer <access token>`. Tokens come from login or registration.
- **Pagination:** list endpoints return `{"count", "next", "previous", "results"}` with 10 items per page and a `?page=` parameter.
- **Errors:** field problems return `{"field": ["message"]}`. Other problems return `{"detail": "message"}`.
- **Status codes:** 400 invalid input, 401 not logged in or bad token, 403 wrong role, 404 not found (also used for records that belong to someone else), 422 unreadable screenshot, 429 rate limit or lockout (lockout adds `Retry-After`), 503 text reading unavailable.
- **Access levels:** Public, User (logged in), Moderator (moderator or administrator), Admin.
- Rate limits are listed in LLD.md.

## Authentication

| Method and path | Access | Description |
|---|---|---|
| `POST /auth/register/` | Public | Create a job seeker account |
| `POST /auth/login/` | Public | Log in; locks for 15 minutes after 5 failures |
| `POST /auth/logout/` | User | Blacklist the refresh token (204) |
| `POST /auth/token/refresh/` | Public | Exchange a refresh token for new tokens |
| `GET /auth/profile/` | User | The logged-in user and profile |
| `PATCH /auth/profile/` | User | Update `first_name`, `last_name` and `profile` fields |
| `POST /auth/password-reset/` | Public | Email a reset link; the reply is the same whether or not the account exists |
| `POST /auth/password-reset/confirm/` | Public | Set a new password from a reset link |

`POST /auth/register/` body: `email`, `password`, `confirm_password`, `first_name`, `last_name`. The role cannot be chosen. Response 201:

```json
{
  "user": { "id": 1, "email": "priya@example.com", "first_name": "Priya", "last_name": "", "role": "job_seeker", "date_joined": "2026-12-16T10:00:00Z", "profile": { "full_name": "", "phone": "", "college": "", "graduation_year": null, "bio": "" } },
  "access": "<token>",
  "refresh": "<token>"
}
```

`POST /auth/login/` body: `email`, `password`. Response 200 has the same shape. `POST /auth/token/refresh/` body: `refresh`; response: `access` and a new `refresh`. `POST /auth/password-reset/confirm/` body: `uid`, `token`, `password`, `confirm_password`.

## Job analysis

| Method and path | Access | Description |
|---|---|---|
| `POST /analysis/` | User | Analyze a posting (30 per hour) |
| `GET /analysis/` | User | List your analyses. Filters: `risk_level`, `saved=true` |
| `GET /analysis/{id}/` | User | One of your analyses, in full |
| `DELETE /analysis/{id}/` | User | Delete one of your analyses (204) |
| `POST /saved/` | User | Save an analysis: `{"analysis": id, "note": ""}` |
| `GET /saved/` | User | Your saved analyses |
| `DELETE /saved/{id}/` | User | Remove a saved item (204); the analysis stays |

`POST /analysis/` body (only `description` is required): `description` (20-20,000 characters), `job_title`, `company_name`, `salary`, `experience`, `application_url` (http or https only), `contact_email`, `contact_phone`, `fee_info`, `extra_details`, and optionally `source` (`form` or `ocr`). The score is always calculated by the server. Response 201:

```json
{
  "id": 42,
  "job_title": "Work From Home Data Entry",
  "company_name": "Global Jobs Hub",
  "source": "form",
  "risk_score": 100,
  "risk_level": "very_high",
  "risk_label": "Very High Risk",
  "warning_signs": ["The posting asks for, or mentions, a registration, training, deposit or similar fee."],
  "warnings": [
    { "category": "Payment request", "message": "The posting asks for, or mentions, a registration, training, deposit or similar fee.", "severity": "high", "source": "rule_based" }
  ],
  "missing_information": ["Official company email address"],
  "explanation": "The submitted information triggered 11 automated warning signs ... This is an automated assessment of patterns in the text, not a verified finding that the company or offer is fraudulent.",
  "recommendations": ["Do not pay any registration, training, security or processing fee. ..."],
  "confidence": "moderate",
  "analysis_method": "rule_based",
  "disclaimer": "This score is a heuristic assessment ...",
  "is_saved": false,
  "saved_id": null,
  "created_at": "2026-12-16T10:30:00Z"
}
```

The submitted fields (`description`, `salary` and so on) are included in the detail response too. List items contain `id`, `job_title`, `company_name`, `risk_score`, `risk_level`, `risk_label`, `confidence`, `source`, `created_at`, `is_saved` and `saved_id`.

## Screenshot reading

`POST /ocr/upload/` (User, 20 per hour). `multipart/form-data` with an `image` file (JPG or PNG, up to 5 MB). The image is processed in memory and is not stored. Response 200:

```json
{ "text": "URGENT HIRING! ...", "character_count": 214, "word_count": 36, "confidence": 91, "truncated": false, "warnings": [] }
```

Returns 400 for invalid files, 422 when no readable text is found, and 503 when text reading is unavailable. Send the corrected text to `POST /analysis/` with `"source": "ocr"`.

## Company checker

`POST /company/check/` (User, 20 per hour). Body: `company_name` (required), `website`, `email_domain` (a domain or an email address). Unsafe websites (private addresses, other ports, credentials in the address) are rejected with 400 before any request is made. Response 200:

```json
{
  "company": { "id": 3, "name": "Python Software Foundation" },
  "verification_id": 5,
  "checked_at": "2026-12-16T10:40:00Z",
  "checks": [
    { "key": "website", "title": "Website reachable", "status": "verified", "status_label": "Confirmed", "detail": "..." },
    { "key": "https", "title": "Secure connection (HTTPS)", "status": "verified", "status_label": "Confirmed", "detail": "..." },
    { "key": "domain", "title": "Domain consistency", "status": "verified", "status_label": "Confirmed", "detail": "..." },
    { "key": "email_domain", "title": "Email domain consistency", "status": "unverified", "status_label": "Not verified", "detail": "..." }
  ],
  "missing_information": [],
  "summary": "3 of 4 automated technical checks were confirmed. ...",
  "disclaimer": "These automated checks only look at technical facts. ..."
}
```

## Community reports

| Method and path | Access | Description |
|---|---|---|
| `POST /reports/` | User | Submit a report (10 per hour). Multipart: `company_name`, `job_title`, `ad_details`, `description` (20-5,000 characters) and up to 3 `evidence` files (JPG, PNG or PDF, 5 MB each) |
| `GET /reports/` | User | `scope=mine` (default) lists your reports in every status, with an optional `status` filter. `scope=community` lists approved reports, with an optional `company` search |
| `GET /reports/{id}/` | User | Owner and moderators see everything. Anyone else sees only approved reports, in a limited form |
| `GET /reports/{id}/evidence/{evidence_id}/` | User | Download evidence. Only the uploader and moderators; others get 404 |

New reports are always `pending`. The same user cannot report the same company and job twice. The **community view** contains only `id`, `company_name`, `job_title`, `description`, `created_at`, `has_evidence`, `source` (`"user_report"`) and a `notice` saying the report is unverified. It never includes the reporter, advertisement details, moderator notes or files.

## Notifications

| Method and path | Access | Description |
|---|---|---|
| `GET /notifications/` | User | Your notifications, newest first. Filter: `unread=true` |
| `GET /notifications/unread-count/` | User | `{"count": 3}`, the number shown on the bell |
| `PATCH /notifications/{id}/` | User | Mark one read or unread: `{"is_read": true}`. Nothing else can be changed |
| `POST /notifications/mark-all-read/` | User | Mark all your unread notifications as read: `{"updated": 2}` |
| `DELETE /notifications/{id}/` | User | Delete one (204) |

You only ever see and change your own notifications. Someone else's returns 404. Notifications are created by the server (a moderator reviewing your report, an administrator changing your role), never by the API's callers. Each item contains `id`, `title`, `message`, `link` (a path inside the app, or empty), `is_read` and `created_at`.

## Feedback

`POST /feedback/` (User, 5 per hour; rejected requests also count). Body: `message` (10-2,000 characters, required), `category` (`general`, `bug`, `analysis` or `suggestion`; default `general`) and `rating` (1-5, optional). The sender is always the logged-in user. Response 201: `{"id", "category", "created_at"}`. Feedback is read by administrators in the Django admin site.

## Moderation (moderators and administrators)

| Method and path | Description |
|---|---|
| `GET /admin/reports/` | All reports. Filters: `status`, `q` (company, job title or reporter email). The pending queue is oldest first |
| `GET /admin/reports/{id}/` | One report with reporter and evidence |
| `PATCH /admin/reports/{id}/` | Decide: `{"status": "approved" \| "rejected" \| "flagged" \| "pending", "review_note": "..."}` |

Rejecting or flagging needs a `review_note`. Moderators cannot review their own reports (403). Each decision is written to the audit log, and the reporter receives a notification.

## User management (administrators)

| Method and path | Description |
|---|---|
| `GET /admin/users/` | All users. Filters: `role`, `is_active=true\|false`, `q` (email or name) |
| `GET /admin/users/{id}/` | One user |
| `PATCH /admin/users/{id}/` | Change `role` and/or `is_active`. An administrator cannot change their own account or a superuser. Deactivating signs the person out everywhere. A role change notifies the person. Every change is audited |

## Dashboards

`GET /dashboard/user/` (User) returns data for the logged-in user only:

```json
{
  "totals": { "analyses": 7, "high_risk": 2, "saved": 1, "reports": 3, "unread_notifications": 1 },
  "risk_distribution": [ { "level": "lower", "label": "Lower Risk", "count": 4 } ],
  "reports_by_status": { "pending": 1, "approved": 2, "rejected": 0, "flagged": 0 },
  "recent_analyses": [ { "id": 42, "job_title": "...", "risk_score": 100, "risk_level": "very_high" } ]
}
```

`GET /dashboard/admin/` (Admin) returns platform `totals` (users, active users, analyses, reports, pending reports, high-risk), `users_by_role`, `risk_distribution`, `reports_by_status`, `ai_usage`, `daily_activity` (14 days of analyses, reports and new users) and `recent_activity` (the 10 latest audit-log entries).