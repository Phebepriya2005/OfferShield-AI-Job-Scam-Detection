import { useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { ArrowLeft, Download, FileText, Paperclip } from "lucide-react";
import Alert from "../components/Alert";
import Spinner from "../components/Spinner";
import { ReportStatusChip, UnverifiedChip } from "../components/StatusChip";
import { reportService } from "../services/reportService";
import { parseApiError } from "../utils/errors";
import { formatBytes, formatDate } from "../utils/format";

const STATUS_EXPLANATIONS = {
  pending: "A moderator will review this report before anything is shown to other users.",
  approved:
    "A moderator approved this report. It is shown to the community as an unverified user report, without the reporter's name.",
  rejected: "A moderator did not approve this report, so it is not shown to other users.",
  flagged: "A moderator flagged this report, so it is not shown to other users.",
};

const EXTENSIONS = { "image/png": ".png", "image/jpeg": ".jpg", "application/pdf": ".pdf" };

function downloadName(item) {
  const stem = item.original_name.replace(/\.[^.]+$/, "") || "evidence";
  return `${stem}${EXTENSIONS[item.content_type] || ""}`;
}

function CenteredMessage({ title, children }) {
  return (
    <div className="card mx-auto mt-10 max-w-lg text-center">
      <h1 className="text-xl font-semibold text-navy-900">{title}</h1>
      <div className="mt-2 text-sm text-navy-500">{children}</div>
    </div>
  );
}

export default function ReportDetail() {
  const { id } = useParams();
  const location = useLocation();
  const justSubmitted = Boolean(location.state?.justSubmitted);

  const [report, setReport] = useState(null);
  const [status, setStatus] = useState("loading"); // loading | ready | notfound | error
  const [attempt, setAttempt] = useState(0);
  const [downloadingId, setDownloadingId] = useState(null);
  const [downloadError, setDownloadError] = useState("");

  useEffect(() => {
    let cancelled = false;
    reportService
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

  async function handleDownload(item) {
    setDownloadError("");
    setDownloadingId(item.id);
    try {
      const blob = await reportService.downloadEvidence(item.download_url);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = downloadName(item);
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setDownloadError(parseApiError(err, "Could not download this file.").message);
    } finally {
      setDownloadingId(null);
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
        <p>It may not exist, or it is not available to you.</p>
        <Link to="/reports" className="btn-primary mt-6">
          Back to reports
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

  // The owner and moderators receive a status. Other users get the limited public view.
  const isPublicView = !("status" in report);
  const evidence = Array.isArray(report.evidence) ? report.evidence : [];

  return (
    <>
      <Link
        to="/reports"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-700 hover:underline"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back to reports
      </Link>

      {justSubmitted && (
        <Alert variant="success" className="mt-4">
          Thank you. Your report was submitted and is waiting for moderator review.
        </Alert>
      )}

      <div className="mt-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold text-navy-900">{report.company_name}</h1>
          {report.job_title && <p className="mt-1 text-navy-500">{report.job_title}</p>}
          <p className="mt-1 text-xs text-navy-400">
            {isPublicView ? "Reported" : "Submitted"} {formatDate(report.created_at)}
            {report.reporter_email && <> &middot; By {report.reporter_email}</>}
          </p>
        </div>
        {isPublicView ? (
          <UnverifiedChip />
        ) : (
          <ReportStatusChip status={report.status} label={report.status_label} />
        )}
      </div>

      {isPublicView ? (
        <Alert variant="info" className="mt-4">
          {report.notice}
        </Alert>
      ) : (
        <Alert variant="info" className="mt-4">
          {STATUS_EXPLANATIONS[report.status]}
        </Alert>
      )}

      {!isPublicView && report.review_note && (
        <section className="card mt-4">
          <h2 className="font-semibold text-navy-900">Moderator note</h2>
          <p className="mt-2 whitespace-pre-wrap break-words text-sm text-navy-700">
            {report.review_note}
          </p>
        </section>
      )}

      <section className="card mt-4">
        <h2 className="font-semibold text-navy-900">What the reporter says happened</h2>
        <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-relaxed text-navy-700">
          {report.description}
        </p>
      </section>

      {!isPublicView && report.ad_details && (
        <section className="card mt-4">
          <h2 className="font-semibold text-navy-900">Details from the advertisement</h2>
          <p className="mt-3 whitespace-pre-wrap break-words text-sm text-navy-700">
            {report.ad_details}
          </p>
        </section>
      )}

      {isPublicView && report.has_evidence && (
        <p className="mt-4 flex items-center gap-2 text-sm text-navy-500">
          <Paperclip className="h-4 w-4" aria-hidden="true" />
          Evidence was attached. It is private and only visible to moderators.
        </p>
      )}

      {!isPublicView && (
        <section className="card mt-4">
          <h2 className="font-semibold text-navy-900">Evidence</h2>
          <Alert variant="error" className="mt-3">
            {downloadError}
          </Alert>
          {evidence.length === 0 ? (
            <p className="mt-2 text-sm text-navy-500">No files were attached.</p>
          ) : (
            <ul className="mt-3 divide-y divide-navy-100 rounded-lg border border-navy-100">
              {evidence.map((item) => (
                <li key={item.id} className="flex items-center gap-3 p-3">
                  <FileText className="h-5 w-5 shrink-0 text-navy-400" aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-navy-800">{item.original_name}</p>
                    <p className="text-xs text-navy-400">{formatBytes(item.size)}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDownload(item)}
                    disabled={downloadingId === item.id}
                    className="btn-secondary"
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                    {downloadingId === item.id ? "Downloading..." : "Download"}
                  </button>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 text-xs text-navy-400">
            Files are downloaded rather than opened in the browser, on purpose.
          </p>
        </section>
      )}
    </>
  );
}