import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Lightbulb, Wand2 } from "lucide-react";
import Alert from "../components/Alert";
import FormField from "../components/FormField";
import Spinner from "../components/Spinner";
import TextAreaField from "../components/TextAreaField";
import { analysisService } from "../services/analysisService";
import { parseApiError } from "../utils/errors";

const MIN_DESCRIPTION = 20;
const MAX_DESCRIPTION = 20000;

const EMPTY_FORM = {
  job_title: "",
  company_name: "",
  description: "",
  salary: "",
  experience: "",
  fee_info: "",
  application_url: "",
  contact_email: "",
  contact_phone: "",
  extra_details: "",
};

// A made-up posting for demonstrations. It does not describe a real company.
const EXAMPLE = {
  job_title: "Work From Home Data Entry",
  company_name: "Global Jobs Hub",
  description:
    "URGENT HIRING! Earn Rs 5000 per day from home. 100% job guarantee. No interview required. " +
    "Pay Rs 1500 registration fee to confirm your seat. Send your Aadhaar and bank details on " +
    "WhatsApp. Limited seats, hurry!",
  salary: "Rs 150000 per month",
  experience: "Freshers",
  fee_info: "Rs 1500",
  application_url: "http://bit.ly/globaljobs",
  contact_email: "globaljobshub@gmail.com",
  contact_phone: "",
  extra_details: "",
};

const TIPS = [
  "Paste the full text of the posting or message, including any fee or contact details.",
  "Add the application link and recruiter email if you have them. They are checked too.",
  "Remove your own personal details (phone number, ID numbers) before pasting.",
  "A result is a heuristic assessment. It cannot confirm that an offer is genuine.",
];

export default function AnalyzePosting() {
  const navigate = useNavigate();
  const [form, setForm] = useState(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
    setFieldErrors((current) => ({ ...current, [name]: "" }));
  };

  const loadExample = () => {
    setForm(EXAMPLE);
    setFieldErrors({});
    setError("");
  };

  const descriptionLength = form.description.trim().length;

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");

    if (descriptionLength < MIN_DESCRIPTION) {
      setFieldErrors({
        description: `Add a little more detail (at least ${MIN_DESCRIPTION} characters).`,
      });
      return;
    }

    const payload = Object.fromEntries(
      Object.entries(form).map(([key, value]) => [key, value.trim()]),
    );

    setSubmitting(true);
    try {
      const result = await analysisService.create(payload);
      navigate(`/analysis/${result.id}`);
    } catch (err) {
      if (err.response?.status === 429) {
        setError("You have reached the limit of 30 analyses per hour. Please try again later.");
      } else {
        const parsed = parseApiError(err);
        setFieldErrors(parsed.fields);
        setError(parsed.message);
      }
      setSubmitting(false);
    }
  }

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">Analyze a posting</h1>
          <p className="mt-1 text-sm text-navy-500">
            Paste a job post or recruiter message to see its warning signs.
          </p>
        </div>
        <button type="button" onClick={loadExample} className="btn-secondary">
          <Wand2 className="h-4 w-4" aria-hidden="true" />
          Try an example
        </button>
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-3">
        <form onSubmit={handleSubmit} className="space-y-8 lg:col-span-2" noValidate>
          <Alert variant="error">{error}</Alert>

          <section className="card space-y-5">
            <h2 className="font-semibold text-navy-900">The posting</h2>
            <div className="grid gap-5 sm:grid-cols-2">
              <FormField
                label="Job title"
                name="job_title"
                value={form.job_title}
                onChange={handleChange}
                error={fieldErrors.job_title}
                maxLength={200}
              />
              <FormField
                label="Company name"
                name="company_name"
                value={form.company_name}
                onChange={handleChange}
                error={fieldErrors.company_name}
                maxLength={200}
              />
            </div>
            <TextAreaField
              label="Job description or message *"
              name="description"
              rows={9}
              value={form.description}
              onChange={handleChange}
              error={fieldErrors.description}
              maxLength={MAX_DESCRIPTION}
              hint="Required. The more of the original text you include, the better the check."
              required
            />
          </section>

          <section className="card space-y-5">
            <h2 className="font-semibold text-navy-900">Pay and requirements</h2>
            <div className="grid gap-5 sm:grid-cols-2">
              <FormField
                label="Salary or stipend"
                name="salary"
                value={form.salary}
                onChange={handleChange}
                error={fieldErrors.salary}
                placeholder="e.g. Rs 25,000 per month"
                maxLength={100}
              />
              <FormField
                label="Experience required"
                name="experience"
                value={form.experience}
                onChange={handleChange}
                error={fieldErrors.experience}
                placeholder="e.g. Freshers, 0-1 years"
                maxLength={100}
              />
            </div>
            <FormField
              label="Registration or training fee"
              name="fee_info"
              value={form.fee_info}
              onChange={handleChange}
              error={fieldErrors.fee_info}
              hint="Any amount you are asked to pay. Leave empty if none was mentioned."
              maxLength={300}
            />
          </section>

          <section className="card space-y-5">
            <h2 className="font-semibold text-navy-900">Contact and links</h2>
            <FormField
              label="Application link"
              name="application_url"
              value={form.application_url}
              onChange={handleChange}
              error={fieldErrors.application_url}
              placeholder="https://..."
              hint="This link is only analyzed as text. OfferShield never opens it."
              maxLength={500}
            />
            <div className="grid gap-5 sm:grid-cols-2">
              <FormField
                label="Recruiter email"
                name="contact_email"
                type="email"
                value={form.contact_email}
                onChange={handleChange}
                error={fieldErrors.contact_email}
                maxLength={254}
              />
              <FormField
                label="Recruiter phone"
                name="contact_phone"
                value={form.contact_phone}
                onChange={handleChange}
                error={fieldErrors.contact_phone}
                maxLength={30}
              />
            </div>
          </section>

          <section className="card">
            <TextAreaField
              label="Anything else?"
              name="extra_details"
              rows={4}
              value={form.extra_details}
              onChange={handleChange}
              error={fieldErrors.extra_details}
              maxLength={5000}
              hint="Optional. For example, what the recruiter told you in chat."
            />
          </section>

          <button
            type="submit"
            className="btn-primary w-full px-6 py-3 sm:w-auto"
            disabled={submitting || descriptionLength < MIN_DESCRIPTION}
          >
            {submitting ? <Spinner className="h-4 w-4" label="Analyzing" /> : "Analyze posting"}
          </button>
        </form>

        <aside className="lg:col-span-1">
          <div className="card lg:sticky lg:top-8">
            <h2 className="flex items-center gap-2 font-semibold text-navy-900">
              <Lightbulb className="h-4 w-4 text-brand-600" aria-hidden="true" />
              Tips for a better check
            </h2>
            <ul className="mt-4 list-disc space-y-3 pl-5 text-sm text-navy-500">
              {TIPS.map((tip) => (
                <li key={tip}>{tip}</li>
              ))}
            </ul>
          </div>
        </aside>
      </div>
    </>
  );
}