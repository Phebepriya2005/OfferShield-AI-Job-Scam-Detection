import { useState } from "react";
import { Download, FileText } from "lucide-react";
import Alert from "./Alert";
import { reportService } from "../services/reportService";
import { parseApiError } from "../utils/errors";
import { formatBytes } from "../utils/format";

const EXTENSIONS = { "image/png": ".png", "image/jpeg": ".jpg", "application/pdf": ".pdf" };

function downloadName(item) {
  const stem = item.original_name.replace(/\.[^.]+$/, "") || "evidence";
  return `${stem}${EXTENSIONS[item.content_type] || ""}`;
}

/** Lists evidence files. They are downloaded, never opened inside the app. */
export default function EvidenceList({ items }) {
  const [downloadingId, setDownloadingId] = useState(null);
  const [error, setError] = useState("");

  async function handleDownload(item) {
    setError("");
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
      setError(parseApiError(err, "Could not download this file.").message);
    } finally {
      setDownloadingId(null);
    }
  }

  if (items.length === 0) {
    return <p className="mt-2 text-sm text-navy-500">No files were attached.</p>;
  }

  return (
    <>
      <Alert variant="error" className="mt-3">
        {error}
      </Alert>
      <ul className="mt-3 divide-y divide-navy-100 rounded-lg border border-navy-100">
        {items.map((item) => (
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
    </>
  );
}