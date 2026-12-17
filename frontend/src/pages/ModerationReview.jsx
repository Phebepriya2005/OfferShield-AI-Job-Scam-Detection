import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import Alert from "../components/Alert";
import EvidenceList from "../components/EvidenceList";
import Spinner from "../components/Spinner";
import { ReportStatusChip } from "../components/StatusChip";
import TextAreaField from "../components/TextAreaField";
import { useAuth } from "../hooks/useAuth";
import { moderationService } from "../services/moderationService";
import { parseApiError } from "../utils/errors";
import { formatDate } from "../utils/format";

const DECISIONS = [
  {
    value: "approved",
    label: "Approve",
    help: "Shown to the community as an unverified user report, without the reporter's name.",
  },
  {
    value: "rejected",
    label: "Reject",
    help: "Not shown to others. The reporter can read your reason.",
  },
  {
    value: "flagged",
    label: "Flag as abusive or misleading",
    help: "Not shown to others. The reporter can read your reason.",
  },
  {
    value: "pending",
    label: "Return to pending",
    help: "Clears the previous decision so the report can be reviewed again.",
  },
];

const NEEDS_REASON = ["rejected", "flagged"];

function CenteredMessage({ title, children }) {
  return (
    <div className="card mx-auto mt-10 max-w-lg text-center">
      <h1 className="text-xl font-semibold text-navy-900">{title}</h1>
      <div className="mt-2 text-sm text-navy-500">{children}</div>
    </div>
  );
}

export default function ModerationReview() {
  const { id } = useParams();
  const { user } = useAuth();

  const [report, setReport] = useState(null);
  const [status, setStatus] = useState("loading"); // loading | ready | notfound | error
  const [attempt, setAttempt] = useState(0);

  const [decision, setDecision] = useState("");
  const [note, setNote] = useState("");
  const [noteError, setNoteError] = useState("");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    moderationService
      .get(id)
      .then((data) => {
        if (cancelled) return;
        setReport(data);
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

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setSaved(false);

    if (!decision) return;
    if (NEEDS_REASON.includes(decision) && !note.trim()) {
      setNoteError("Add a short reason. The reporter can read it.");
      return;
    }

    setSubmitting(true);
    try {
      const updated = await moderationService.review(report.id, {
        status: decision,
        review_note: note.trim(),
      });
      setReport(updated);
      setDecision("");
      setNote("");
      setNoteError("");
      setSaved(true);
    } catch (err) {
      const parsed = parseApiError(err);
      setNoteError(parsed.fields.review_note || "");
      setError(parsed.message || (parsed.fields.status ? "Choose a valid decision." : ""));
    } finally {
      setSubmitting(false);
    }
  }

  if (status === "loading") {
    return (
      <div className="flex justify-center py-20 text-brand-600">
        <Spinner className="h-8 w-8" label="Loading report" />
      </div>
    );
  }

  if (status === "notfound") {
    return (
      <CenteredMessage title="Report not found">
        <p>It may have been removed.</p>
        <Link to="/moderation" className="btn-primary mt-6">
          Back to the queue
        </Link>
      </CenteredMessage>
    );
  }

  if (status === "error") {
    return (
      <CenteredMessage title="Could not load this report">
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

  const isOwn = report.reporter_email === user.email;
  const options = DECISIONS.filter(
    (option) => option.value !== report.status && (option.value !== "pending" || report.status !== "pending"),
  );

  return (
    <>
      <Link
        to="/moderation"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-700 hover:underline"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back to the queue
      </Link>

      <div className="mt-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold text-navy-900">{report.company_name}</h1>
          {report.job_title && <p className="mt-1 text-navy-500">{report.job_title}</p>}
          <p className="mt-1 text-xs text-navy-400">
            Submitted {formatDate(report.created_at)} &middot; From {report.reporter_email}
          </p>
        </div>
        <ReportStatusChip status={report.status} label={report.status_label} />
      </div>

      {report.reviewed_by_email && (
        <Alert variant="info" className="mt-4">
          Last reviewed by {report.reviewed_by_email} on {formatDate(report.reviewed_at)}.
          {report.review_note && <> Note: {report.review_note}</>}
        </Alert>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-5">
        <div className="space-y-4 lg:col-span-3">
          <section className="card">
            <h2 className="font-semibold text-navy-900">What the reporter says happened</h2>
            <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-relaxed text-navy-700">
              {report.description}
            </p>
          </section>

          {report.ad_details && (
            <section className="card">
              <h2 className="font-semibold text-navy-900">Details from the advertisement</h2>
              <p className="mt-3 whitespace-pre-wrap break-words text-sm text-navy-700">
                {report.ad_details}
              </p>
            </section>
          )}

          <section className="card">
            <h2 className="font-semibold text-navy-900">Evidence</h2>
            <EvidenceList items={report.evidence} />
            <p className="mt-3 text-xs text-navy-400">
              Files download instead of opening in the browser. Treat them as untrusted and open
              them with care.
            </p>
          </section>
        </div>

        <section className="card h-fit lg:col-span-2">
          <h2 className="font-semibold text-navy-900">Your decision</h2>

          {isOwn ? (
            <Alert variant="info" className="mt-4">
              You submitted this report, so another moderator or an administrator must review it.
            </Alert>
          ) : (
            <form onSubmit={handleSubmit} className="mt-4 space-y-5" noValidate>
              {saved && <Alert variant="success">Decision saved.</Alert>}
              <Alert variant="error">{error}</Alert>

              <fieldset>
                <legend className="text-sm font-medium text-navy-800">Decision</legend>
                <div className="mt-3 space-y-2">
                  {options.map((option) => (
                    <label
                      key={option.value}
                      className={`flex cursor-pointer gap-3 rounded-lg border p-3 ${
                        decision === option.value
                          ? "border-brand-500 bg-brand-50"
                          : "border-navy-100 hover:bg-navy-50"
                      }`}
                    >
                      <input
                        type="radio"
                        name="decision"
                        value={option.value}
                        checked={decision === option.value}
                        onChange={() => {
                          setDecision(option.value);
                          setNoteError("");
                          setSaved(false);
                        }}
                        className="mt-1 h-4 w-4 text-brand-600 focus:ring-brand-500"
                      />
                      <span>
                        <span className="block text-sm font-medium text-navy-900">{option.label}</span>
                        <span className="block text-xs text-navy-500">{option.help}</span>
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>

              <TextAreaField
                label={`Note to the reporter${NEEDS_REASON.includes(decision) ? " *" : ""}`}
                name="review_note"
                rows={4}
                value={note}
                onChange={(event) => {
                  setNote(event.target.value);
                  setNoteError("");
                }}
                error={noteError}
                maxLength={500}
                hint={
                  NEEDS_REASON.includes(decision)
                    ? "Required. Keep it short and factual."
                    : "Optional. The reporter can read it."
                }
              />

              <button type="submit" className="btn-primary w-full" disabled={!decision || submitting}>
                {submitting ? <Spinner className="h-4 w-4" label="Saving" /> : "Save decision"}
              </button>
            </form>
          )}
        </section>
      </div>
    </>
  );
}