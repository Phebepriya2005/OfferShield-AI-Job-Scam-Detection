import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, FileText, Paperclip, X } from "lucide-react";
import Alert from "../components/Alert";
import FormField from "../components/FormField";
import Spinner from "../components/Spinner";
import TextAreaField from "../components/TextAreaField";
import { reportService } from "../services/reportService";
import { parseApiError } from "../utils/errors";
import { formatBytes } from "../utils/format";

const MAX_FILES = 3;
const MAX_MB = 5;
const MAX_BYTES = MAX_MB * 1024 * 1024;
const ACCEPTED_TYPES = ["image/png", "image/jpeg", "application/pdf"];
const ACCEPTED_EXTENSIONS = [".png", ".jpg", ".jpeg", ".pdf"];
const MIN_DESCRIPTION = 20;

// The browser check is only for convenience. The server checks the real file content.
function fileProblem(file) {
  const lowerName = file.name.toLowerCase();
  const typeOk =
    ACCEPTED_TYPES.includes(file.type) ||
    (!file.type && ACCEPTED_EXTENSIONS.some((extension) => lowerName.endsWith(extension)));
  if (!typeOk) return `${file.name}: only JPG, PNG and PDF files are accepted.`;
  if (file.size === 0) return `${file.name}: the file is empty.`;
  if (file.size > MAX_BYTES) return `${file.name}: must be ${MAX_MB} MB or smaller.`;
  return "";
}

export default function ReportNew() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [form, setForm] = useState({
    company_name: (searchParams.get("company") || "").slice(0, 200),
    job_title: "",
    ad_details: "",
    description: "",
  });
  const [files, setFiles] = useState([]);
  const [fileError, setFileError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
    setFieldErrors((current) => ({ ...current, [name]: "" }));
  };

  function handleFiles(event) {
    const picked = Array.from(event.target.files || []);
    event.target.value = ""; // lets the same file be chosen again later

    let problem = "";
    const accepted = [];
    for (const file of picked) {
      const issue = fileProblem(file);
      if (issue) {
        problem = problem || issue;
        continue;
      }
      const alreadyAdded = [...files, ...accepted].some(
        (existing) => existing.name === file.name && existing.size === file.size,
      );
      if (!alreadyAdded) accepted.push(file);
    }

    const room = MAX_FILES - files.length;
    if (accepted.length > room) {
      problem = problem || `You can attach up to ${MAX_FILES} files.`;
    }
    setFiles((current) => [...current, ...accepted.slice(0, room)]);
    setFileError(problem);
    setFieldErrors((current) => ({ ...current, evidence: "" }));
  }

  function removeFile(index) {
    setFiles((current) => current.filter((_, position) => position !== index));
    setFileError("");
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");

    const problems = {};
    if (!form.company_name.trim()) problems.company_name = "Enter the company name.";
    if (form.description.trim().length < MIN_DESCRIPTION) {
      problems.description = `Describe what happened (at least ${MIN_DESCRIPTION} characters).`;
    }
    setFieldErrors(problems);
    if (Object.keys(problems).length > 0) return;

    const body = new FormData();
    body.append("company_name", form.company_name.trim());
    body.append("job_title", form.job_title.trim());
    body.append("ad_details", form.ad_details.trim());
    body.append("description", form.description.trim());
    files.forEach((file) => body.append("evidence", file));

    setSubmitting(true);
    try {
      const created = await reportService.create(body);
      navigate(`/reports/${created.id}`, { state: { justSubmitted: true } });
    } catch (err) {
      if (err.response?.status === 429) {
        setError("You have reached the limit of 10 reports per hour. Please try again later.");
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
      <Link
        to="/reports"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-700 hover:underline"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back to reports
      </Link>

      <h1 className="mt-4 text-2xl font-bold text-navy-900">Report a posting</h1>
      <p className="mt-1 max-w-2xl text-sm text-navy-500">
        Tell the community about a suspicious opportunity. A moderator reviews every report before
        anything is shown to others.
      </p>

      <div className="mt-8 grid gap-8 lg:grid-cols-3">
        <form onSubmit={handleSubmit} className="space-y-6 lg:col-span-2" noValidate>
          <Alert variant="error">{error}</Alert>

          <section className="card space-y-5">
            <div className="grid gap-5 sm:grid-cols-2">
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
                label="Job title"
                name="job_title"
                value={form.job_title}
                onChange={handleChange}
                error={fieldErrors.job_title}
                maxLength={200}
              />
            </div>
            <TextAreaField
              label="What happened? *"
              name="description"
              rows={6}
              value={form.description}
              onChange={handleChange}
              error={fieldErrors.description}
              maxLength={5000}
              hint="Describe what you saw or were asked to do, in your own words. Stick to facts."
              required
            />
            <TextAreaField
              label="Details from the advertisement"
              name="ad_details"
              rows={4}
              value={form.ad_details}
              onChange={handleChange}
              error={fieldErrors.ad_details}
              maxLength={10000}
              hint="Optional. Where you saw it, and any text from the ad."
            />
          </section>

          <section className="card">
            <h2 className="font-semibold text-navy-900">Evidence (optional)</h2>
            <p className="mt-1 text-sm text-navy-500">
              Up to {MAX_FILES} files (JPG, PNG or PDF, {MAX_MB} MB each), such as screenshots of the
              ad or messages. Only you and moderators can see them.
            </p>

            <div className="mt-4">
              <label
                className={`btn-secondary cursor-pointer ${
                  files.length >= MAX_FILES ? "pointer-events-none opacity-50" : ""
                }`}
              >
                <Paperclip className="h-4 w-4" aria-hidden="true" />
                Add files
                <input
                  type="file"
                  className="sr-only"
                  accept=".png,.jpg,.jpeg,.pdf,image/png,image/jpeg,application/pdf"
                  multiple
                  onChange={handleFiles}
                  disabled={files.length >= MAX_FILES}
                />
              </label>
            </div>

            {(fileError || fieldErrors.evidence) && (
              <p role="alert" className="mt-3 text-sm text-red-600">
                {fileError || fieldErrors.evidence}
              </p>
            )}

            {files.length > 0 && (
              <ul className="mt-4 divide-y divide-navy-100 rounded-lg border border-navy-100">
                {files.map((file, index) => (
                  <li key={`${file.name}-${file.size}`} className="flex items-center gap-3 p-3">
                    <FileText className="h-5 w-5 shrink-0 text-navy-400" aria-hidden="true" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-navy-800">{file.name}</p>
                      <p className="text-xs text-navy-400">{formatBytes(file.size)}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeFile(index)}
                      aria-label={`Remove ${file.name}`}
                      className="rounded-md p-1.5 text-navy-400 hover:bg-navy-50 hover:text-red-600"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <button type="submit" className="btn-primary px-6 py-3" disabled={submitting}>
            {submitting ? <Spinner className="h-4 w-4" label="Submitting" /> : "Submit report"}
          </button>
        </form>

        <aside className="lg:col-span-1">
          <div className="card lg:sticky lg:top-8">
            <h2 className="font-semibold text-navy-900">Before you submit</h2>
            <ul className="mt-4 list-disc space-y-3 pl-5 text-sm text-navy-500">
              <li>Describe only what you experienced. Reports are unverified claims.</li>
              <li>Do not include your own phone number, ID numbers or bank details.</li>
              <li>Do not name or accuse individual people. Stick to the company and the posting.</li>
              <li>You can report the same company and job only once.</li>
              <li>
                If you lost money, contact your bank first and report cyber fraud on helpline 1930
                (India).
              </li>
            </ul>
          </div>
        </aside>
      </div>
    </>
  );
}