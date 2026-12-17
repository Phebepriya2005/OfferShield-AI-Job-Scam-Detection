from rest_framework import serializers

from .checker import extract_email_domain, extract_host


class CompanyCheckInputSerializer(serializers.Serializer):
    company_name = serializers.CharField(max_length=200)
    website = serializers.CharField(max_length=190, required=False, allow_blank=True)
    email_domain = serializers.CharField(max_length=254, required=False, allow_blank=True)

    def validate_website(self, value):
        value = value.strip()
        if not value:
            return ""
        try:
            host = extract_host(value)
        except ValueError:
            host = ""
        if not host:
            raise serializers.ValidationError(
                "Enter a valid public website address, for example https://example.com."
            )
        return value

    def validate_email_domain(self, value):
        value = value.strip()
        if not value:
            return ""
        domain = extract_email_domain(value)
        if not domain:
            raise serializers.ValidationError(
                "Enter a valid email domain such as example.com, or an email address."
            )
        return domain