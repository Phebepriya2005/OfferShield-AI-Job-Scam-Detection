from rest_framework import permissions
from rest_framework.response import Response
from rest_framework.throttling import UserRateThrottle
from rest_framework.views import APIView

from .checker import check_company
from .models import Company, CompanyVerification
from .serializers import CompanyCheckInputSerializer


class CompanyCheckThrottle(UserRateThrottle):
    """Company checks contact other websites, so they get their own limit."""

    scope = "company_check"
    rate = "20/hour"


def find_or_create_company(name, website, email_domain):
    normalized = " ".join(name.lower().split())
    company = Company.objects.filter(normalized_name=normalized).first()
    if company is None:
        if website and "://" not in website:
            website = "https://" + website
        company = Company.objects.create(
            name=name, website=website, email_domain=email_domain
        )
    return company


class CompanyCheckView(APIView):
    """POST /api/company/check/ - run automated checks on a company."""

    permission_classes = [permissions.IsAuthenticated]
    throttle_classes = [UserRateThrottle, CompanyCheckThrottle]

    def post(self, request):
        serializer = CompanyCheckInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        website = data.get("website", "")
        email_domain = data.get("email_domain", "")
        report = check_company(website, email_domain)
        statuses = {item.key: item.status for item in report.checks}

        company = find_or_create_company(data["company_name"], website, email_domain)
        verification = CompanyVerification.objects.create(
            company=company,
            checked_by=request.user,
            website_status=statuses["website"],
            https_status=statuses["https"],
            domain_status=statuses["domain"],
            email_domain_status=statuses["email_domain"],
            notes=report.summary,
        )

        response = report.to_dict()
        response["company"] = {"id": company.pk, "name": company.name}
        response["verification_id"] = verification.pk
        response["checked_at"] = verification.checked_at
        return Response(response)