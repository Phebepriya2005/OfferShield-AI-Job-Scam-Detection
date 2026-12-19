# OfferShield: Database Design

PostgreSQL, accessed through the Django ORM. Every table has an `id` primary key.

## Relationships

```mermaid
erDiagram
    User ||--|| UserProfile : has
    User ||--o{ JobAnalysis : creates
    JobAnalysis ||--o{ AnalysisWarning : has
    User ||--o{ SavedAnalysis : saves
    JobAnalysis ||--o{ SavedAnalysis : "is saved as"
    Company ||--o{ CompanyVerification : has
    User ||--o{ CompanyVerification : runs
    User ||--o{ CommunityReport : submits
    Company ||--o{ CommunityReport : "is about"
    CommunityReport ||--o{ ReportEvidence : has
    User ||--o{ CommunityReport : reviews
    User ||--o{ Notification : receives
    User ||--o{ Feedback : sends
    User ||--o{ AuditLog : performs
```

## Tables

**accounts_user** (custom user): `email` (unique, used to log in), `role` (`job_seeker`, `moderator`, `admin`), `first_name`, `last_name`, `is_active`, `is_staff`, `is_superuser`, `date_joined`, `last_login`, `password` (hashed). Index on `role`.

**accounts_userprofile**: `user` (one-to-one), `full_name`, `phone`, `college`, `graduation_year`, `bio`, timestamps. Created automatically with each user.

**analysis_jobanalysis**: `user`, `company` (optional), the submitted fields (`job_title`, `company_name`, `description`, `salary`, `experience`, `application_url`, `contact_email`, `contact_phone`, `fee_info`, `extra_details`), `source` (`form` or `ocr`), the result (`risk_score` 0-100 with a database check, `risk_level`, `explanation`, `recommendations` as JSON, `confidence`), `ai_status`, `created_at`. Indexes on (`user`, newest first) and `risk_level`.

**analysis_analysiswarning**: `analysis`, `category`, `message`, `severity` (`low`, `medium`, `high`), `source` (`rule_based`, `ai_generated`).

**analysis_savedanalysis**: `user`, `analysis`, `note`, `created_at`. Unique on (`user`, `analysis`).

**companies_company**: `name`, `normalized_name` (lower-cased, single spaces, indexed), `website`, `email_domain`, timestamps. Only means the name has been seen on the platform.

**companies_companyverification**: `company`, `checked_by` (optional), `website_status`, `https_status`, `domain_status`, `email_domain_status` (each `verified`, `unavailable` or `unverified`), `notes`, `checked_at`.

**community_communityreport**: `reporter`, `company` (optional), `company_name`, `job_title`, `ad_details`, `description`, `status` (`pending`, `approved`, `rejected`, `flagged`), `reviewed_by`, `review_note`, `reviewed_at`, `duplicate_key`, timestamps. Unique on (`reporter`, `duplicate_key`), where the key is the normalized company and job title. Indexes on `status` and (`company`, `status`).

**community_reportevidence**: `report`, `file`, `original_name`, `content_type`, `size`, `created_at`.

**notifications_notification**: `user`, `title`, `message`, `link`, `is_read`, `created_at`. Index on (`user`, `is_read`).

**notifications_feedback**: `user` (optional), `category`, `message`, `rating` (1-5, optional), `created_at`.

**dashboard_auditlog**: `actor` (optional), `action`, `target_type`, `target_id`, `metadata` (JSON), `ip_address`, `created_at`. Index on (`action`, newest first).

## Delete rules

- Deleting a user removes their analyses, saved items, reports and notifications (cascade).
- Reports, verifications and audit entries keep existing if the staff member who handled them is deleted (the link is set to empty).
- Deleting an analysis removes its warnings and any saved items for it.
- Deleting a report removes its evidence rows.