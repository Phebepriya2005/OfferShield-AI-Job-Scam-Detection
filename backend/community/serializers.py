from django.urls import reverse
from rest_framework import serializers

from .evidence import MAX_FILES_PER_REPORT, inspect_evidence
from .models import CommunityReport, ReportEvidence, normalize_text

COMMUNITY_NOTICE = (
    "This is an unverified report submitted by a community member. Moderators "
    "check reports for policy compliance, but OfferShield has not verified these "
    "claims. Treat it as one input and verify the employer independently."
)


def make_duplicate_key(company_name, job_title):
    # Must match the format used by CommunityReport.save()
    return f"{normalize_text(company_name)}|{normalize_text(job_title)}"


class ReportCreateSerializer(serializers.Serializer):
    """Validates a new report. Status, reporter and review fields are never accepted."""

    company_name = serializers.CharField(max_length=200)
    job_title = serializers.CharField(max_length=200, required=False, allow_blank=True)
    ad_details = serializers.CharField(max_length=10000, required=False, allow_blank=True)
    description = serializers.CharField(min_length=20, max_length=5000)
    evidence = serializers.ListField(
        child=serializers.FileField(allow_empty_file=False, use_url=False),
        required=False,
        write_only=True,
        max_length=MAX_FILES_PER_REPORT,
    )

    def validate_company_name(self, value):
        if not normalize_text(value):
            raise serializers.ValidationError("Enter the company name.")
        return value

    def validate_evidence(self, files):
        return [inspect_evidence(upload) for upload in files]

    def validate(self, attrs):
        user = self.context["request"].user
        key = make_duplicate_key(attrs["company_name"], attrs.get("job_title", ""))
        if CommunityReport.objects.filter(reporter=user, duplicate_key=key).exists():
            raise serializers.ValidationError(
                "You have already reported this company and job posting."
            )
        return attrs


class EvidenceSerializer(serializers.ModelSerializer):
    download_url = serializers.SerializerMethodField()

    class Meta:
        model = ReportEvidence
        fields = ("id", "original_name", "content_type", "size", "download_url")
        read_only_fields = fields

    def get_download_url(self, obj):
        return reverse("report-evidence", args=[obj.report_id, obj.pk])


class ReportOwnerSerializer(serializers.ModelSerializer):
    """What the person who wrote a report sees."""

    status_label = serializers.CharField(source="get_status_display", read_only=True)
    evidence = EvidenceSerializer(many=True, read_only=True)

    class Meta:
        model = CommunityReport
        fields = (
            "id",
            "company_name",
            "job_title",
            "ad_details",
            "description",
            "status",
            "status_label",
            "review_note",
            "reviewed_at",
            "created_at",
            "evidence",
        )
        read_only_fields = fields


class ReportPublicSerializer(serializers.ModelSerializer):
    """What other users see of an approved report. Deliberately limited."""

    has_evidence = serializers.SerializerMethodField()
    source = serializers.SerializerMethodField()
    notice = serializers.SerializerMethodField()

    class Meta:
        model = CommunityReport
        fields = (
            "id",
            "company_name",
            "job_title",
            "description",
            "created_at",
            "has_evidence",
            "source",
            "notice",
        )
        read_only_fields = fields

    def get_has_evidence(self, obj):
        return bool(obj.evidence.all())

    def get_source(self, obj):
        return "user_report"

    def get_notice(self, obj):
        return COMMUNITY_NOTICE


class ReportModerationSerializer(ReportOwnerSerializer):
    """What moderators and administrators see."""

    reporter_email = serializers.SerializerMethodField()
    reviewed_by_email = serializers.SerializerMethodField()

    class Meta(ReportOwnerSerializer.Meta):
        fields = ReportOwnerSerializer.Meta.fields + ("reporter_email", "reviewed_by_email")
        read_only_fields = fields

    def get_reporter_email(self, obj):
        return obj.reporter.email

    def get_reviewed_by_email(self, obj):
        return obj.reviewed_by.email if obj.reviewed_by else None


class ReportReviewSerializer(serializers.Serializer):
    """A moderator's decision. Only these two fields can be changed."""

    status = serializers.ChoiceField(choices=CommunityReport.Status.choices)
    review_note = serializers.CharField(max_length=500, required=False, allow_blank=True)

    def validate(self, attrs):
        note = attrs.get("review_note", "").strip()
        needs_reason = (CommunityReport.Status.REJECTED, CommunityReport.Status.FLAGGED)
        if attrs["status"] in needs_reason and not note:
            raise serializers.ValidationError(
                {"review_note": "Please add a short reason when rejecting or flagging a report."}
            )
        attrs["review_note"] = note
        return attrs