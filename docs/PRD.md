# OfferShield: Product Requirements Document

## 1. Purpose

OfferShield helps students, freshers and job seekers evaluate job postings, internship advertisements and recruitment messages for common scam indicators, and teaches them how to verify an employer independently.

**Tagline:** Find Opportunities. Avoid Scams. Apply with Confidence.

## 2. Problem

Fraudulent job offers frequently target freshers, using registration fees, unrealistic pay, guaranteed-job promises and urgency. Job seekers lack a quick, structured way to check the warning signs of a posting before they pay money or share personal data.

## 3. Goals and non-goals

**Goals**
- Give a transparent, explainable risk assessment for submitted postings.
- Educate users about verification steps and safe application practices.
- Let the community report suspicious opportunities, with moderator review.

**Non-goals**
- OfferShield does **not** declare any company or posting fraudulent or genuine.
- Scores are heuristic assessments, not verified probabilities of fraud.
- OfferShield does not replace independent verification by the user.

## 4. Users and roles

| Role | Description |
|---|---|
| Job Seeker | Submits postings and screenshots, views results and history, checks companies, reports suspicious ads, reads notifications and sends feedback |
| Moderator | Reviews community reports and evidence; approves, rejects or flags them |
| Administrator | Everything a moderator can do, plus user management and platform statistics |

## 5. Functional requirements and status

| # | Requirement | Status |
|---|---|---|
| FR-1 | Registration, login, logout, token refresh, password reset, profile, role-based access | Done |
| FR-2 | Job posting analysis: score 0-100, level, warning signs, missing information, recommendations | Done |
| FR-3 | Screenshot analysis with OCR (JPG/PNG), text shown for correction before analysis | Done |
| FR-4 | Company checker: website, HTTPS, domain and email-domain consistency, labelled results | Done |
| FR-5 | Community reports with evidence, duplicate prevention and moderator review | Done |
| FR-6 | User dashboard: totals, risk chart, recent analyses | Done |
| FR-7 | Admin dashboard: platform totals, activity chart, user management, staff activity | Done |
| FR-8 | Analysis history with filters, saved analyses | Done |
| FR-9 | Safety resources | Done |
| FR-10 | AI-assisted explanations (optional layer) | Not implemented |
| FR-11 | Notification inbox with bell icon and unread count; feedback form | Done |
| FR-12 | Deployment to a public host | Done (free hosting) |

## 6. Risk levels

| Score | Level |
|---|---|
| 0-29 | Lower Risk |
| 30-59 | Moderate Risk |
| 60-79 | High Risk |
| 80-100 | Very High Risk |

## 7. Truthfulness rules

- A reachable website is never presented as proof that a company is genuine.
- Company check results use three states: Confirmed, Could not be checked, Not verified. Unknown means unknown.
- Unverified user reports are never shown as established facts. Only moderator-approved reports are visible to others, without the reporter's identity, and always labelled.
- Every result carries a disclaimer that the score is heuristic.

## 8. Non-functional requirements

- **Security:** hashed passwords, JWT with rotating refresh tokens, login lockout, role-based access, validated uploads, rate limiting, environment-based secrets. See SECURITY.md.
- **Reliability:** the core detection runs locally without any outside service.
- **Privacy:** analyses are private to their owner; screenshots are not stored; evidence is visible only to the uploader and moderators; notifications are private to their recipient.
- **Usability:** responsive layout, labelled form fields, keyboard-friendly navigation, readable colour contrast.
- **Maintainability:** modular apps, automated tests on both sides.