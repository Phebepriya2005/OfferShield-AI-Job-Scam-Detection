import { useState } from "react";
import { Link } from "react-router-dom";
import { Building2, FileSearch, Flag } from "lucide-react";
import Alert from "../components/Alert";
import FormField from "../components/FormField";
import { CheckStatusChip } from "../components/StatusChip";
import Spinner from "../components/Spinner";
import { companyService } from "../services/companyService";
import { parseApiError } from "../utils/errors";
import { formatDate } from "../utils/format";

const EMPTY_FORM = { company_name: "", website: "", email_domain: "" };

export default function CompanyChecker() {
  const [form, setForm] = useState(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [report, setReport] = useState(null);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
    setFieldErrors((current) => ({ ...current, [name]: "" }));
  };

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");

    if (!form.company_name.trim()) {
      setFieldErrors({ company_name: "Enter the company name." });
      return;
    }

    setSubmitting(true);
    try {
      const data = await companyService.check({
        company_name: form.company_name.trim(),
        website: form.website.trim(),
        email_domain: form.email_domain.trim(),
      });
      setReport(data);
      setFieldErrors({});
    } catch (err) {
      if (err.response?.status === 429) {
        setError("You have reached the limit of 20 company checks per hour. Please try again later.");
      } else {
        const parsed = parseApiError(err);
        setFieldErrors(parsed.fields);
        setError(parsed.message);
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <h1 className="text-2xl font-bold text-navy-900">Company checker</h1>
      <p className="mt-1 max-w-2xl text-sm text-navy-500">
        Run a few technical checks on a company&apos;s website and email domain. These checks look
        at facts only. They cannot tell you whether a company is genuine.
      </p>

      <div className="mt-8 grid gap-6 lg:grid-cols-5">
        {/* Form */}
        <form onSubmit={handleSubmit} className="card space-y-5 lg:col-span-2" noValidate>
          <Alert variant="error">{error}</Alert>

          <FormField
            label="Company name *"
            name="company_name"
            value={form.company_name}
            onChange={handleChange}
            error={fieldErrors.company_name}
            maxLength={200}
            required
          />
          <FormField
            label="Company website"
            name="website"
            value={form.website}
            onChange={handleChange}
            error={fieldErrors.website}
            placeholder="https://example.com"
            hint="Public websites only. OfferShield never opens it in your browser."
            maxLength={190}
          />
          <FormField
            label="Email domain or address"
            name="email_domain"
            value={form.email_domain}
            onChange={handleChange}
            error={fieldErrors.email_domain}
            placeholder="example.com or careers@example.com"
            hint="The email the recruiter used to contact you."
            maxLength={254}
          />

          <button type="submit" className="btn-primary w-full" disabled={submitting}>
            {submitting ? <Spinner className="h-4 w-4" label="Checking" /> : "Run checks"}
          </button>
          {submitting && (
            <p className="text-center text-xs text-navy-500" aria-live="polite">
              Checking the website. This can take up to 15 seconds.
            </p>
          )}
        </form>

        {/* Results */}
        <div className="lg:col-span-3">
          {!report ? (
            <div className="card flex h-full min-h-48 flex-col items-center justify-center text-center">
              <Building2 className="h-10 w-10 text-navy-300" aria-hidden="true" />
              <p className="mt-3 font-medium text-navy-700">Results will appear here</p>
              <p className="mt-1 max-w-sm text-sm text-navy-500">
                Add the company details you have. The more you provide, the more can be checked.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <section className="card">
                <h2 className="text-lg font-semibold text-navy-900">{report.company.name}</h2>
                <p className="mt-1 text-xs text-navy-400">Checked {formatDate(report.checked_at)}</p>
                <p className="mt-3 text-sm text-navy-600">{report.summary}</p>
              </section>

              <ul className="grid gap-4 sm:grid-cols-2">
                {report.checks.map((check) => (
                  <li key={check.key} className="card">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <h3 className="font-semibold text-navy-900">{check.title}</h3>
                      <CheckStatusChip status={check.status} label={check.status_label} />
                    </div>
                    <p className="mt-3 text-sm text-navy-600">{check.detail}</p>
                  </li>
                ))}
              </ul>

              {report.missing_information.length > 0 && (
                <section className="card">
                  <h3 className="font-semibold text-navy-900">Information not provided</h3>
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-navy-600">
                    {report.missing_information.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </section>
              )}

              <Alert variant="info">{report.disclaimer}</Alert>

              <div className="flex flex-wrap gap-3">
                <Link to="/analyze" className="btn-secondary">
                  <FileSearch className="h-4 w-4" aria-hidden="true" />
                  Analyze a posting
                </Link>
                <Link
                  to={`/reports/new?company=${encodeURIComponent(report.company.name)}`}
                  className="btn-secondary"
                >
                  <Flag className="h-4 w-4" aria-hidden="true" />
                  Report this company
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}