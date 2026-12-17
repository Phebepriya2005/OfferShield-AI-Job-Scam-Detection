import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Bookmark,
  BookmarkCheck,
  Building2,
  ChevronDown,
  CircleCheck,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import Alert from "../components/Alert";
import RiskScore from "../components/RiskScore";
import Spinner from "../components/Spinner";
import { analysisService } from "../services/analysisService";
import { parseApiError } from "../utils/errors";

const INITIAL_RECOMMENDATIONS = 5;

const CONFIDENCE_TEXT = {
  limited: "Limited. This assessment only looks at the text and details you submitted.",
  moderate:
    "Moderate. You provided a fairly complete posting, so more checks could run. It is still not verification.",
};

const SEVERITY_STYLES = {
  high: "bg-red-50 text-red-700 ring-red-200",
  medium: "bg-amber-50 text-amber-700 ring-amber-200",
  low: "bg-slate-100 text-slate-600 ring-slate-200",
};

const SOURCE_LABELS = {
  rule_based: "Automated rule",
  ai_generated: "AI-generated",
};

const SUBMITTED_FIELDS = [
  ["job_title", "Job title"],
  ["company_name", "Company"],
  ["salary", "Salary"],
  ["experience", "Experience"],
  ["fee_info", "Fee information"],
  ["application_url", "Application link"],
  ["contact_email", "Recruiter email"],
  ["contact_phone", "Recruiter phone"],
  ["description", "Description"],
  ["extra_details", "Additional details"],
];

function formatDate(value) {
  return new Date(value).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
}

function SeverityChip({ severity }) {
  return (
    <span
      className={`rounded-full px-2 py-0.5 text-xs font-medium capitalize ring-1 ring-inset ${
        SEVERITY_STYLES[severity] || SEVERITY_STYLES.low
      }`}
    >
      {severity}
    </span>
  );
}

function CenteredMessage({ title, children }) {
  return (
    <div className="card mx-auto mt-10 max-w-lg text-center">
      <h1 className="text-xl font-semibold text-navy-900">{title}</h1>
      <div className="mt-2 text-sm text-navy-500">{children}</div>
    </div>
  );
}

export default function AnalysisResult() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [analysis, setAnalysis] = useState(null);
  const [status, setStatus] = useState("loading"); // loading | ready | notfound | error
  const [attempt, setAttempt] = useState(0);
  const [showAll, setShowAll] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [actionError, setActionError] = useState("");

  useEffect(() => {
    let cancelled = false;
    analysisService
      .get(id)
      .then((data) => {
        if (cancelled) return;
        setAnalysis(data);
        setStatus("ready");
      })
      .catch((err) => {
        if (cancelled) return;
        setStatus(err.response?.status === 404 ? "notfound" : "error");
      });
    return () => {
      cancelled = true;
    };
  }, [id, attempt]);

  async function handleSave() {
    setActionError("");
    setSaving(true);
    try {
      await analysisService.save(analysis.id);
      setAnalysis((current) => ({ ...current, is_saved: true }));
    } catch (err) {
      const parsed = parseApiError(err);
      if (parsed.fields.analysis?.includes("already saved")) {
        setAnalysis((current) => ({ ...current, is_saved: true }));
      } else {
        setActionError(parsed.message || parsed.fields.analysis || "Could not save this analysis.");
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    setActionError("");
    setDeleting(true);
    try {
      await analysisService.remove(analysis.id);
      navigate("/dashboard", { replace: true });
    } catch (err) {
      setActionError(parseApiError(err).message);
      setDeleting(false);
      setConfirmingDelete(false);
    }
  }

  if (status === "loading") {
    return (
      <div className="flex justify-center py-20 text-brand-600">
        <Spinner className="h-8 w-8" label="Loading analysis" />
      </div>
    );
  }

  if (status === "notfound") {
    return (
      <CenteredMessage title="Analysis not found">
        <p>It may have been deleted, or it may belong to another account.</p>
        <Link to="/analyze" className="btn-primary mt-6">
          Analyze a posting
        </Link>
      </CenteredMessage>
    );
  }

  if (status === "error") {
    return (
      <CenteredMessage title="Could not load this analysis">
        <p>Check your connection and try again.</p>
        <button
          type="button"
          className="btn-primary mt-6"
          onClick={() => {
            setStatus("loading");
            setAttempt((current) => current + 1);
          }}
        >
          Try again
        </button>
      </CenteredMessage>
    );
  }

  const warnings = analysis.warnings || [];
  const recommendations = analysis.recommendations || [];
  const visibleRecommendations = showAll
    ? recommendations
    : recommendations.slice(0, INITIAL_RECOMMENDATIONS);
  const hiddenCount = recommendations.length - visibleRecommendations.length;
  const submitted = SUBMITTED_FIELDS.filter(([key]) => analysis[key]);

  return (
    <>
      <Link
        to="/analyze"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-700 hover:underline"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Analyze another posting
      </Link>

      <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">
            {analysis.job_title || "Untitled posting"}
          </h1>
          <p className="mt-1 text-sm text-navy-500">
            {analysis.company_name || "Company not provided"} &middot; Analyzed{" "}
            {formatDate(analysis.created_at)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleSave}
            disabled={analysis.is_saved || saving}
            className="btn-secondary"
          >
            {analysis.is_saved ? (
              <BookmarkCheck className="h-4 w-4 text-brand-600" aria-hidden="true" />
            ) : (
              <Bookmark className="h-4 w-4" aria-hidden="true" />
            )}
            {analysis.is_saved ? "Saved" : saving ? "Saving..." : "Save"}
          </button>
          <Link to="/company-checker" className="btn-secondary">
            <Building2 className="h-4 w-4" aria-hidden="true" />
            Check the company
          </Link>
        </div>
      </div>

      <Alert variant="error" className="mt-4">
        {actionError}
      </Alert>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {/* Score and explanation */}
          <section className="card">
            <RiskScore
              score={analysis.risk_score}
              level={analysis.risk_level}
              label={analysis.risk_label}
            />
            <p className="mt-6 text-sm leading-relaxed text-navy-700">{analysis.explanation}</p>
            <div className="mt-5 rounded-lg bg-navy-50 p-4 text-sm text-navy-600">
              <p>
                <span className="font-semibold text-navy-800">Confidence: </span>
                {CONFIDENCE_TEXT[analysis.confidence] || CONFIDENCE_TEXT.limited}
              </p>
            </div>
          </section>

          <Alert variant="info">{analysis.disclaimer}</Alert>

          {/* Warning signs */}
          <section className="card">
            <h2 className="font-semibold text-navy-900">
              Warning signs{warnings.length > 0 && ` (${warnings.length})`}
            </h2>

            {warnings.length === 0 ? (
              <div className="mt-4 flex gap-3 text-sm text-navy-600">
                <CircleCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" aria-hidden="true" />
                <p>
                  No common warning signs were found in what you submitted. That does not confirm
                  the opportunity is genuine, so still verify the employer independently.
                </p>
              </div>
            ) : (
              <ul className="mt-4 divide-y divide-navy-100">
                {warnings.map((warning) => (
                  <li key={`${warning.category}-${warning.message}`} className="flex gap-3 py-3">
                    <TriangleAlert
                      className="mt-0.5 h-4 w-4 shrink-0 text-amber-500"
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm text-navy-800">{warning.message}</p>
                      <p className="mt-1 text-xs text-navy-400">
                        {warning.category} &middot;{" "}
                        {SOURCE_LABELS[warning.source] || warning.source}
                      </p>
                    </div>
                    <SeverityChip severity={warning.severity} />
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Recommendations */}
          <section className="card">
            <h2 className="font-semibold text-navy-900">What to do next</h2>
            <ol className="mt-4 space-y-3">
              {visibleRecommendations.map((text, index) => (
                <li key={text} className="flex gap-3 text-sm text-navy-700">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-50 text-xs font-semibold text-brand-700">
                    {index + 1}
                  </span>
                  <span>{text}</span>
                </li>
              ))}
            </ol>
            {recommendations.length > INITIAL_RECOMMENDATIONS && (
              <button
                type="button"
                onClick={() => setShowAll((current) => !current)}
                className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-brand-700 hover:underline"
              >
                {showAll ? "Show fewer" : `Show ${hiddenCount} more`}
                <ChevronDown
                  className={`h-4 w-4 transition-transform ${showAll ? "rotate-180" : ""}`}
                  aria-hidden="true"
                />
              </button>
            )}
          </section>
        </div>

        <div className="space-y-6">
          {/* Missing information */}
          {analysis.missing_information?.length > 0 && (
            <section className="card">
              <h2 className="font-semibold text-navy-900">Information that is missing</h2>
              <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-navy-600">
                {analysis.missing_information.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
              <p className="mt-3 text-xs text-navy-400">
                Missing details are not proof of a problem, but they limit what can be checked.
              </p>
            </section>
          )}

          {/* What was submitted: shown as plain text only */}
          <section className="card">
            <details>
              <summary className="cursor-pointer font-semibold text-navy-900">
                What you submitted
              </summary>
              <dl className="mt-4 space-y-4 text-sm">
                {submitted.map(([key, label]) => (
                  <div key={key}>
                    <dt className="text-xs font-medium uppercase tracking-wide text-navy-400">
                      {label}
                    </dt>
                    <dd className="mt-1 whitespace-pre-wrap break-words text-navy-700">
                      {analysis[key]}
                    </dd>
                  </div>
                ))}
              </dl>
              <p className="mt-4 text-xs text-navy-400">
                Links are shown as text on purpose. Do not open links from a posting you are
                unsure about.
              </p>
            </details>
          </section>

          {/* Delete */}
          <section className="card">
            <h2 className="font-semibold text-navy-900">Delete this analysis</h2>
            <p className="mt-1 text-sm text-navy-500">
              This removes it from your history. It cannot be undone.
            </p>
            {confirmingDelete ? (
              <div className="mt-4 flex gap-2">
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={deleting}
                  className="btn bg-red-600 text-white hover:bg-red-700"
                >
                  {deleting ? "Deleting..." : "Yes, delete"}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(false)}
                  disabled={deleting}
                  className="btn-secondary"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmingDelete(true)}
                className="btn-secondary mt-4"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                Delete
              </button>
            )}
          </section>
        </div>
      </div>
    </>
  );
}