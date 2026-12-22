# OfferShield: Deployment

The live demo runs entirely on free plans. This document describes what runs where, how it is configured, and what to expect.

## Services

| Part | Service | Notes |
|---|---|---|
| Database | Neon (PostgreSQL) | Direct (non-pooled) connection string. The compute sleeps after 5 idle minutes and wakes on the next query. |
| Backend | Render web service, Docker | Built from `backend/Dockerfile` (Python, Tesseract, Gunicorn with one worker and four threads). Free plan: sleeps after 15 idle minutes, about 512 MB of memory. |
| Frontend | Render static site | Built with `npm install && npm run build`, published from `dist`. A rewrite rule sends every path to `index.html` so that client-side routes survive a refresh. |

All three are in the Singapore region to keep latency low for users in India.

## Backend environment variables

| Variable | Purpose |
|---|---|
| `SECRET_KEY` | Django secret key (50+ random characters, different from development) |
| `DEBUG` | `False` in production |
| `DATABASE_URL` | Neon connection string |
| `BEHIND_PROXY` | `True`: Render terminates HTTPS in front of the app |
| `ADMIN_URL` | Hard-to-guess path of the Django admin site |
| `CORS_ALLOWED_ORIGINS` | The frontend's address, exactly (`https://...`, no trailing slash) |
| `FRONTEND_URL` | The frontend's address, used in password-reset links |
| `OMP_THREAD_LIMIT` | `1`: keeps Tesseract gentle on the small instance |

Render supplies `PORT` and `RENDER_EXTERNAL_HOSTNAME` automatically. `TESSERACT_CMD` is set inside the Dockerfile. No secrets are stored in the repository.

## Frontend environment variables

| Variable | Purpose |
|---|---|
| `VITE_API_URL` | The backend's address (`https://...`, no trailing slash). It is baked into the build, so changing it needs a new build. |
| `NODE_VERSION` | Node version used for the build |

## How a deploy happens

Pushing to `main` on GitHub triggers a new Render build. The backend container runs `python manage.py migrate` every time it starts, so database changes ship with the code. The first administrator account was created once from a developer machine, pointing the Django commands at the Neon database with a temporary `DATABASE_URL` environment variable.

## Behaviour on free plans

- **Cold starts:** after idle time, the first request takes about a minute. The frontend sends a quiet request to `/api/health/` when it loads, so the backend starts waking while the visitor reads the page.
- **Uploaded evidence files are temporary.** The server's disk is discarded on restart. Everything else is in the database and persists.
- **Screenshot reading is slow** on the free CPU, and images are capped at four million pixels to avoid running out of memory.
- **Rate limits:** the server sees one shared address for all visitors, so per-address limits and the login lockout are effectively shared. This is acceptable for a demo and should be fixed (by reading the platform's client-address header) before real traffic.
- **No email delivery:** password-reset links appear only in the server logs.

## Rollback

On the Render dashboard, open the service, then **Deploys**, choose an earlier successful deploy and select **Rollback**.