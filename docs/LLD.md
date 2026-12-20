# OfferShield: Low-Level Design

## Backend apps

| App | Responsibility |
|---|---|
| `accounts` | Custom `User` (email login, role), `UserProfile`, JWT endpoints, password reset, login lockout, admin user management, permission classes |
| `analysis` | `JobAnalysis`, `AnalysisWarning`, `SavedAnalysis`, the rules engine, analysis and saved endpoints |
| `companies` | `Company`, `CompanyVerification`, the safe company checker |
| `community` | `CommunityReport`, `ReportEvidence`, evidence validation, moderation endpoints |
| `dashboard` | User and admin statistics, `AuditLog` |
| `notifications` | `Notification` and `Feedback` models, the notification inbox API (list, unread count, mark read, mark all read, delete) and the feedback endpoint |
| `ocr_engine` | Image preparation and text extraction |

Views handle HTTP only. The logic lives in plain Python modules (`rules_engine.py`, `checker.py`, `engine.py`, `evidence.py`, `lockout.py`), which keeps it easy to test.

## The rules engine (`analysis/rules_engine.py`)

The engine is plain Python with no database or framework dependency.

1. The submitted fields are cleaned into a `PostingInput`.
2. Each check returns zero or more `Finding` objects (code, category, message, severity, points, source).
3. Duplicate finding codes are removed, and findings are sorted by points.
4. The score is the sum of points, capped at 100, and mapped to a level.

| Finding | Points | Finding | Points |
|---|---|---|---|
| Registration or training fee | 45 | Shortened link | 15 |
| Request for OTP, card number or PIN | 40 | Raw IP address link | 20 |
| Cheque or overpayment pattern | 35 | Suspicious domain ending | 10 |
| Guaranteed job or no interview | 25 | Link without HTTPS | 8 |
| Identity or bank document request | 20 | Famous brand with free email | 20 |
| Task-style work-from-home pattern | 20 | Free email address | 10 |
| Unrealistic pay for a beginner | 20 | Email and link domains differ | 8 |
| WhatsApp or Telegram only | 15 | Missing company name | 10 |
| Easy or very high earnings | 15 | No contact channel | 10 |
| Pressure tactics | 12 | Very short description | 8 |
| | | Shouting or emoji-heavy tone | 8 |

**Negation:** a phrase is ignored if a negation word ("no", "never", "without") precedes it within the same sentence, with only filler words in between. "We never charge candidates any training fee" is not flagged, while "No experience needed, just pay a registration fee" is.

**Salary check:** the amount is converted to a rough monthly figure (per day, week, hour or year, lakh, LPA) and compared with limits for entry-level and internship roles. Foreign currencies are not judged.

**Confidence** reflects how much information was supplied (not whether the posting is genuine): *limited* or *moderate*, never higher.

## The company checker (`companies/checker.py`)

1. Only the domain is extracted from the user's input. Raw IP addresses, `user:pass@`, internal-looking names (`.local`, `.internal`) and ports other than 80 and 443 are rejected before any request.
2. The domain is resolved by the server, and **every** resulting address must be public. Otherwise nothing is contacted.
3. The connection goes to the checked address, not a second lookup.
4. Only the response headers are read, with a 5-second connection timeout and a 15-second total deadline.
5. At most 3 redirects are followed, and each hop is checked again.
6. Results use three states: `verified`, `unavailable`, `unverified`.

## OCR (`ocr_engine/engine.py`)

The image is rotated upright (using camera orientation data), flattened onto white if it has transparency, converted to grayscale, scaled up if small or down if huge, and given more contrast. Tesseract runs with a 30-second limit, and the words are rebuilt line by line in reading order with an average confidence figure. Warnings are added for low confidence, very short text and truncation.

## Uploads (`community/evidence.py`)

The file type comes from the file's first bytes (PNG, JPEG or PDF), not its name or the browser's claim. Images must open cleanly and be within a pixel limit. Each file is stored under a random name with an extension chosen by the server.

## Moderation (`community/admin_views.py`)

A decision changes only `status` and `review_note`. Rejecting or flagging requires a reason. Moderators cannot review their own reports. Each decision writes an `AuditLog` row and, if the status changed, creates a `Notification` for the reporter.

## Notifications and feedback (`notifications/`)

- Notifications are created by the server only: when a moderator changes a report's status, and when an administrator changes a person's role. People can only read, mark read or unread, and delete their own. Someone else's notification returns 404.
- The unread count is a separate lightweight endpoint, which the bell polls.
- Feedback (`category`, `message` of 10-2000 characters, optional rating from 1 to 5) is saved with the sender. It is limited to 5 submissions per hour, and rejected requests count toward that limit. Feedback is read in the Django admin site.

## Rate limits

| Scope | Limit |
|---|---|
| Anonymous requests | 100 per hour per address |
| Logged-in users | 1000 per hour |
| New analyses | 30 per hour |
| Company checks | 20 per hour |
| Report submissions | 10 per hour |
| Screenshot reads | 20 per hour |
| Feedback messages | 5 per hour |
| Password reset requests | 5 per hour |
| Failed logins | 5 per 15 minutes per email and address |

## Frontend structure

- `services/api.js` holds the Axios client: it attaches the token, refreshes an expired token once (shared between concurrent requests), and announces a lost session.
- `context/AuthContext.jsx` holds the login state and restores a saved session on load.
- `components/RouteGuards.jsx` provides `ProtectedRoute` (with optional role list) and `PublicOnlyRoute`.
- `hooks/useUnreadCount.js` keeps the bell's number fresh (on load, every minute while the tab is visible, on focus, and when the inbox announces a change).
- `utils/links.js` only allows links that are paths inside the app. Notification links, which come from the server, still go through this check.
- Pages are loaded on demand (code splitting) and wrapped in an error boundary. A title manager keeps the browser tab title in step with the page.
- List pages keep their filters and page number in the address bar, so the Back button and refreshes work.
- A request key pattern ensures that a slow response never overwrites a newer one.

## Key design decisions

- **Rule-based first.** The core detection needs no outside service, so results are explainable and reproducible.
- **Heuristic wording everywhere.** No screen says a company is a scam or genuine.
- **Ownership by filtering.** Querysets are filtered by the logged-in user, so someone else's record returns 404, which does not reveal that it exists.
- **Screenshots are not stored,** because they can contain phone numbers, IDs and chat history.