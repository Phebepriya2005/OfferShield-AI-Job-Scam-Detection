import re
from urllib.parse import urlparse

from rest_framework import serializers

from .models import AnalysisWarning, JobAnalysis, SavedAnalysis
from .rules_engine import DISCLAIMER, PostingInput, _missing_information

_DANGEROUS_SCHEME = re.compile(r"^\s*(?:javascript|data|vbscript|file)\s*:", re.IGNORECASE)

POSTING_FIELDS = (
    "job_title",
    "company_name",
    "description",
    "salary",
    "experience",
    "application_url",
    "contact_email",
    "contact_phone",
    "fee_info",
    "extra_details",
)


class AnalysisInputSerializer(serializers.Serializer):
    """Validates what the user submits for analysis.

    Only the posting details are accepted. The score, level and warnings
    are always calculated by the server.
    """

    job_title = serializers.CharField(max_length=200, required=False, allow_blank=True)
    company_name = serializers.CharField(max_length=200, required=False, allow_blank=True)
    description = serializers.CharField(min_length=20, max_length=20000)
    salary = serializers.CharField(max_length=100, required=False, allow_blank=True)
    experience = serializers.CharField(max_length=100, required=False, allow_blank=True)
    application_url = serializers.CharField(max_length=500, required=False, allow_blank=True)
    contact_email = serializers.EmailField(max_length=254, required=False, allow_blank=True)
    contact_phone = serializers.CharField(max_length=30, required=False, allow_blank=True)
    fee_info = serializers.CharField(max_length=300, required=False, allow_blank=True)
    extra_details = serializers.CharField(max_length=5000, required=False, allow_blank=True)
    # Where the text came from. It has no effect on the score.
    source = serializers.ChoiceField(choices=JobAnalysis.Source.choices, required=False)

    def validate_application_url(self, value):
        if not value:
            return value
        if _DANGEROUS_SCHEME.match(value):
            raise serializers.ValidationError("This kind of link is not allowed.")
        try:
            parsed = urlparse(value if "://" in value else "//" + value)
            scheme_ok = "://" not in value or parsed.scheme.lower() in ("http", "https")
            host = parsed.hostname
        except ValueError:
            raise serializers.ValidationError("Enter a valid web address.")
        if not scheme_ok or not host:
            raise serializers.ValidationError(
                "Enter a valid web address starting with http:// or https://."
            )
        return value


class AnalysisWarningSerializer(serializers.ModelSerializer):
    class Meta:
        model = AnalysisWarning
        fields = ("category", "message", "severity", "source")
        read_only_fields = fields


class AnalysisSummarySerializer(serializers.ModelSerializer):
    """A short version of an analysis, for lists."""

    risk_label = serializers.CharField(source="get_risk_level_display", read_only=True)

    class Meta:
        model = JobAnalysis
        fields = (
            "id",
            "job_title",
            "company_name",
            "risk_score",
            "risk_level",
            "risk_label",
            "confidence",
            "source",
            "created_at",
        )
        read_only_fields = fields


class AnalysisListSerializer(AnalysisSummarySerializer):
    is_saved = serializers.SerializerMethodField()
    saved_id = serializers.SerializerMethodField()

    class Meta(AnalysisSummarySerializer.Meta):
        fields = AnalysisSummarySerializer.Meta.fields + ("is_saved", "saved_id")
        read_only_fields = fields

    def get_is_saved(self, obj):
        return bool(getattr(obj, "is_saved", False))

    def get_saved_id(self, obj):
        # The id of the user's SavedAnalysis row, used to un-save the analysis
        return getattr(obj, "saved_id", None)


class AnalysisDetailSerializer(AnalysisListSerializer):
    """The full analysis result."""

    warnings = AnalysisWarningSerializer(many=True, read_only=True)
    warning_signs = serializers.SerializerMethodField()
    missing_information = serializers.SerializerMethodField()
    analysis_method = serializers.SerializerMethodField()
    disclaimer = serializers.SerializerMethodField()

    class Meta(AnalysisListSerializer.Meta):
        fields = (
            "id",
            "job_title",
            "company_name",
            "description",
            "salary",
            "experience",
            "application_url",
            "contact_email",
            "contact_phone",
            "fee_info",
            "extra_details",
            "source",
            "risk_score",
            "risk_level",
            "risk_label",
            "warning_signs",
            "warnings",
            "missing_information",
            "explanation",
            "recommendations",
            "confidence",
            "analysis_method",
            "disclaimer",
            "is_saved",
            "saved_id",
            "created_at",
        )
        read_only_fields = fields

    def get_warning_signs(self, obj):
        return [warning.message for warning in obj.warnings.all()]

    def get_missing_information(self, obj):
        posting = PostingInput.from_mapping(
            {name: getattr(obj, name) for name in POSTING_FIELDS}
        )
        return _missing_information(posting)

    def get_analysis_method(self, obj):
        if obj.ai_status == JobAnalysis.AIStatus.USED:
            return "ai_assisted"
        return "rule_based"

    def get_disclaimer(self, obj):
        return DISCLAIMER


class SavedAnalysisSerializer(serializers.ModelSerializer):
    analysis = serializers.PrimaryKeyRelatedField(
        queryset=JobAnalysis.objects.all(), write_only=True
    )
    analysis_id = serializers.IntegerField(read_only=True)
    analysis_summary = AnalysisSummarySerializer(source="analysis", read_only=True)

    class Meta:
        model = SavedAnalysis
        fields = ("id", "analysis", "analysis_id", "analysis_summary", "note", "created_at")
        read_only_fields = ("id", "analysis_id", "analysis_summary", "created_at")

    def validate_analysis(self, analysis):
        # Users may only save their own analyses. The message is the same
        # as for a missing record, so other users' data is not revealed.
        if analysis.user_id != self.context["request"].user.id:
            raise serializers.ValidationError("Analysis not found.")
        return analysis

    def validate(self, attrs):
        user = self.context["request"].user
        if SavedAnalysis.objects.filter(user=user, analysis=attrs["analysis"]).exists():
            raise serializers.ValidationError({"analysis": "You have already saved this analysis."})
        return attrs