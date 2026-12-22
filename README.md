# OfferShield

**Find opportunities. Avoid scams. Apply with confidence.**

OfferShield is a full-stack web application that helps students and freshers check job postings, internship ads and recruiter messages for common scam warning signs. It explains *why* something looks suspicious, what information is missing, and how to verify an employer independently.

> **Important:** OfferShield gives *heuristic assessments*, not verdicts. A score is not a verified probability of fraud, and the app never declares a company fraudulent or genuine. Community reports are always labelled as unverified user reports.

## Live demo

**https://offershield-1ita.onrender.com**

Create your own account on the Register page (no email verification), or use the demo account: `demo.seeker@example.com` / `YOUR-DEMO-PASSWORD`.

The demo runs on free hosting. If nobody has used it for a while, the first visit can take about a minute while the server wakes up. Please be patient, and it is fast after that. See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Screenshots

| Landing page | Dashboard |
|---|---|
| ![Landing page](docs/screenshots/landing.png) | ![User dashboard](docs/screenshots/dashboard.png) |

| Analysis result | Company checker |
|---|---|
| ![Analysis result](docs/screenshots/analysis-result.png) | ![Company checker](docs/screenshots/company-checker.png) |

| Community reports | Moderation |
|---|---|
| ![Community reports](docs/screenshots/reports.png) | ![Moderation review](docs/screenshots/moderation.png) |

## Features

**For job seekers**
- Analyze a job description, with a risk score from 0 to 100, a risk level, the specific warning signs found, missing information and recommended verification steps.
- Upload a screenshot of a job ad. The text is read with OCR, shown for correction, and then analyzed. Screenshots are processed in memory and never stored.
- Check a company's website and email domain with safe technical checks (reachability, HTTPS, domain consistency). Each result is labelled *Confirmed*, *Could not be checked* or *Not verified*.
- Report suspicious postings with up to three evidence files. Read approved community reports, clearly marked as unverified.
- Notification inbox with a bell icon and unread badge (for example when a moderator reviews one of your reports), and a feedback form.
- Personal dashboard with statistics and a risk-distribution chart, searchable analysis history, saved analyses, profile and a safety resources guide.

**For staff**
- **Moderators** review the report queue, download evidence, and approve, reject or flag reports with a reason.
- **Administrators** see platform statistics and activity charts, manage users (roles, activation) and view a log of staff actions.

## How the detection works

The detection engine is **rule-based and fully explainable**. It looks for patterns such as fee requests, guaranteed-job promises, requests for OTPs or identity documents, chat-only recruiters, suspicious links, free email addresses used with famous brand names, unrealistic pay for beginners, pressure tactics and missing company information. Each finding adds points to a score from 0 to 100 (capped), which maps to four levels: Lower (0-29), Moderate (30-59), High (60-79) and Very High (80-100). Simple negation is understood ("there is no registration fee" is not flagged).

Postings and OCR text are treated as untrusted data: they are only matched against fixed patterns, never executed or followed as instructions. See [docs/LLD.md](docs/LLD.md) for details.

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 19, Vite, Tailwind CSS 3, React Router, Axios, Recharts, Lucide icons |
| Backend | Python, Django 6, Django REST Framework, Simple JWT, django-cors-headers, Gunicorn, WhiteNoise |
| Database | PostgreSQL |
| OCR | Tesseract with pytesseract and Pillow |
| Testing | Django test framework (backend), Vitest and React Testing Library (frontend) |
| Hosting | Neon (PostgreSQL), Render (Docker backend and static frontend), all on free plans |

## Architecture

```mermaid
flowchart LR
    Browser["React app (Render static site)"] -- "HTTPS + JWT" --> API["Django REST API (Docker on Render)"]
    API --> DB[("PostgreSQL (Neon)")]
    API --> Rules["Rule-based detection engine"]
    API --> OCR["OCR (Tesseract)"]
    API --> Checker["Company checker (SSRF-safe)"]
```

More detail in [docs/HLD.md](docs/HLD.md).

## Project structure

```
OfferShield/
├── backend/
│   ├── config/          Django settings, URL routing, health check
│   ├── accounts/        Users, roles, JWT auth, password reset, login lockout
│   ├── analysis/        Detection engine, analysis and saved-analysis APIs
│   ├── companies/       Company model and the safe company checker
│   ├── community/       Reports, evidence uploads and moderation
│   ├── dashboard/       User and admin statistics, audit log
│   ├── notifications/   Notification inbox and feedback APIs
│   ├── ocr_engine/      Screenshot text reading
│   ├── Dockerfile       Production image (installs Tesseract, runs Gunicorn)
│   ├── requirements.txt
│   └── .env.example
├── frontend/
│   └── src/
│       ├── components/  Reusable UI pieces and route guards
│       ├── context/     Login state
│       ├── hooks/
│       ├── layouts/     Public, authentication and app layouts
│       ├── pages/       One file per screen
│       ├── services/    API calls
│       ├── test/        Test helpers
│       └── utils/
├── docs/                PRD, HLD, LLD, database, API, security and deployment documents
├── push.ps1             Helper script: commit and push safely
└── README.md
```

## Getting started locally (Windows)

### Prerequisites

Git, Python 3.12 or newer (developed on 3.14), Node.js 22 or newer (developed on 24), PostgreSQL 16 or newer (developed on 17) and Tesseract OCR 5 (the Windows installer from the UB Mannheim project, with English language data). Make sure `python`, `node`, `psql` and `tesseract` all work in PowerShell.

### 1. Get the code

```powershell
git clone https://github.com/Phebepriya2005/OfferShield-AI-Job-Scam-Detection.git
cd OfferShield-AI-Job-Scam-Detection
```

### 2. Create the database

```powershell
psql -U postgres
```

Then, at the `postgres=#` prompt (choose your own password):

```sql
CREATE USER offershield_user WITH PASSWORD 'choose-a-password';
ALTER USER offershield_user CREATEDB;
CREATE DATABASE offershield_db OWNER offershield_user ENCODING 'UTF8';
\q
```

`CREATEDB` lets the test runner create a temporary test database.

### 3. Start the backend

```powershell
cd backend
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
```

Open `backend\.env` and set `SECRET_KEY` and `DB_PASSWORD`. Generate a secret key with:

```powershell
python -c "import secrets; print(secrets.token_urlsafe(50))"
```

Then create the tables and an administrator account, and start the server:

```powershell
python manage.py migrate
python manage.py createsuperuser
python manage.py runserver
```

The API is now at `http://127.0.0.1:8000/api/`.

### 4. Start the frontend

In a second terminal:

```powershell
cd frontend
npm install
Copy-Item .env.example .env
npm run dev
```

Open `http://localhost:5173`.

### Roles and test accounts

Everyone who registers is a **Job Seeker**. The account made with `createsuperuser` is an **Administrator**. To make a **Moderator**, change a user's role on the admin **Users** page.

### Configuration

| Variable | Purpose |
|---|---|
| `SECRET_KEY` | Django secret key (50+ characters) |
| `DEBUG` | `True` for development only |
| `ALLOWED_HOSTS` | Host names the server accepts |
| `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_HOST`, `DB_PORT` | PostgreSQL connection (or one `DATABASE_URL` in production) |
| `CORS_ALLOWED_ORIGINS` | Frontend address(es) allowed to call the API |
| `FRONTEND_URL` | Used to build password-reset links in emails |
| `TESSERACT_CMD` | Path to `tesseract.exe` |
| `VITE_API_URL` (frontend `.env`) | Address of the backend |

Production-only variables are listed in `backend/.env.example` and explained in [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md). In development, password-reset emails are printed in the backend terminal.

## Running the tests

```powershell
cd backend
python manage.py test
```

```powershell
cd frontend
npm test
```

The backend suite has more than 340 tests covering authentication, permissions, the detection engine, the API endpoints, the company checker's safety rules, uploads, OCR (with a simulated reader), moderation, notifications and feedback. The frontend suite (about 90 tests) covers the API client, route guards, forms and the main pages. The backend tests take a few minutes, because every test account's password is hashed.

## Documentation

| Document | Contents |
|---|---|
| [docs/PRD.md](docs/PRD.md) | Product requirements and scope |
| [docs/HLD.md](docs/HLD.md) | High-level architecture and flows |
| [docs/LLD.md](docs/LLD.md) | Detection engine, modules and frontend design |
| [docs/DATABASE.md](docs/DATABASE.md) | Tables, relationships and rules |
| [docs/API_DOCUMENTATION.md](docs/API_DOCUMENTATION.md) | Every endpoint, with examples |
| [docs/SECURITY.md](docs/SECURITY.md) | Protections in place and known limitations |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | How the live demo is hosted, and its limits |

## Roadmap and known limitations

- **AI-assisted explanations** were designed (an optional layer that would add explanations while keeping the rule-based score) but are **not implemented**.
- **Free hosting trade-offs:** the server sleeps when idle (about a minute to wake), report evidence files do not survive a server restart, screenshot reading is slow on the free CPU, and all visitors share one rate-limit address.
- No email verification, two-factor login or CAPTCHA. Password-reset emails are not delivered until an email service is configured.
- Feedback is stored and can be read in the Django admin site. There is no in-app list of feedback yet.
- The detection is heuristic: it can miss clever scams and flag harmless postings. It is guidance, not proof.
- See [docs/SECURITY.md](docs/SECURITY.md) for the full list of security limitations.

## License

Released under the MIT License. See [LICENSE](LICENSE).