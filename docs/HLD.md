# OfferShield: High-Level Design

## Components

- **Frontend:** a React single-page app built with Vite, styled with Tailwind CSS, routed with React Router, calling the API with Axios.
- **Backend:** Django with Django REST Framework. Authentication uses Simple JWT.
- **Database:** PostgreSQL, accessed only through the Django ORM.
- **Service modules inside the backend:** the rule-based detection engine, the OCR reader, and the company checker.

```mermaid
flowchart LR
    subgraph Client
        SPA["React SPA"]
    end
    subgraph Server["Django backend"]
        Auth["accounts"]
        Analysis["analysis + rules engine"]
        Companies["companies + checker"]
        Community["community + moderation"]
        Dashboard["dashboard + audit log"]
        Notifications["notifications + feedback"]
        OCR["ocr_engine"]
    end
    SPA -- "REST + JWT" --> Server
    Server --> DB[("PostgreSQL")]
    OCR --> Tesseract["Tesseract"]
    Companies --> Web["Public websites (headers only)"]
```

## Request flow: analyzing a posting

1. The user submits the form. Axios sends it with `Authorization: Bearer <access token>`.
2. The API checks the token, applies rate limits (30 analyses per hour per user) and validates the input with a serializer.
3. The rules engine calculates the score, level, warning signs, missing information and recommendations.
4. The result is saved (one analysis row and one warning row per finding) and returned.
5. The frontend opens the result page, which loads the saved analysis.

## Request flow: screenshot analysis

Upload (type, size and pixel checks on the real file content) → text is read in memory with Tesseract → the text is returned and shown for correction → the person confirms → the normal analysis flow runs with `source = "ocr"`. The image itself is never stored.

## Request flow: notifications

The server creates a notification when a moderator reviews a report and when an administrator changes a person's role. The app shell asks for the unread count when it loads, every minute while the tab is visible, when the browser tab regains focus, and immediately after the inbox page changes anything. The count drives the badge on the bell icon. Notification links are only turned into clickable links when they are paths inside the app.

## Authentication and sessions

- A login returns a short-lived **access token** (30 minutes) and a **refresh token** (7 days).
- When an access token expires, the frontend refreshes it once (concurrent requests share one refresh) and retries. Refresh tokens rotate, and old ones are blacklisted.
- Logout, password reset and account deactivation blacklist the person's refresh tokens.
- The role is stored on the user record and checked against the database on every request, so a role change applies immediately.
- After five failed logins for an email from one address, further attempts are refused for 15 minutes.

## Security boundaries

- All posting text, OCR text, uploaded files and website content are untrusted.
- Posting text is only matched against fixed patterns, never executed.
- The company checker contacts only public internet addresses, checks every redirect, and reads headers only.
- Uploaded files are checked by content, stored under random names, and served only through a permission-checked download endpoint.

## Deployment overview

**"OfferShield is deployed on free hosting (see DEPLOYMENT.md)"**. The intended shape is a static frontend, the backend as a Docker container (Tesseract is a system program and needs an image that installs it) running a production WSGI server behind HTTPS, and a managed PostgreSQL database, with all secrets supplied as environment variables. Production settings (HTTPS redirect, secure cookies, HSTS, trusted-proxy handling, shared rate-limit counters) already exist in the settings file and are described in SECURITY.md.