import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Bookmark, BookmarkCheck, FileSearch } from "lucide-react";
import Alert from "../components/Alert";
import Pagination from "../components/Pagination";
import { RiskBadge } from "../components/RiskScore";
import Spinner from "../components/Spinner";
import { analysisService } from "../services/analysisService";
import { parseApiError } from "../utils/errors";
import { formatDate } from "../utils/format";

const PAGE_SIZE = 10; // matches PAGE_SIZE in the backend settings

const LEVEL_OPTIONS = [
  { value: "", label: "All risk levels" },
  { value: "lower", label: "Lower Risk" },
  { value: "moderate", label: "Moderate Risk" },
  { value: "high", label: "High Risk" },
  { value: "very_high", label: "Very High Risk" },
];
const LEVEL_VALUES = LEVEL_OPTIONS.map((option) => option.value).filter(Boolean);

function HistoryItem({ item, busy, onToggleSaved }) {
  return (
    <li className="card flex flex-wrap items-center gap-4 p-4 sm:p-5">
      <div className="min-w-0 flex-1 basis-60">
        <Link
          to={`/analysis/${item.id}`}
          className="block truncate font-semibold text-navy-900 hover:text-brand-700 hover:underline"
        >
          {item.job_title || "Untitled posting"}
        </Link>
        <p className="mt-0.5 truncate text-sm text-navy-500">
          {item.company_name || "Company not provided"} &middot; {formatDate(item.created_at)}
        </p>
      </div>

      <div className="flex items-center gap-3">
        <span className="text-lg font-bold text-navy-900">
          {item.risk_score}
          <span className="text-xs font-normal text-navy-400"> / 100</span>
        </span>
        <RiskBadge level={item.risk_level} label={item.risk_label} />
      </div>

      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => onToggleSaved(item)}
          disabled={busy}
          aria-label={item.is_saved ? "Remove from saved" : "Save this analysis"}
          title={item.is_saved ? "Remove from saved" : "Save this analysis"}
          className="rounded-md p-2 text-navy-400 hover:bg-navy-50 hover:text-brand-700 disabled:opacity-50"
        >
          {item.is_saved ? (
            <BookmarkCheck className="h-5 w-5 text-brand-600" aria-hidden="true" />
          ) : (
            <Bookmark className="h-5 w-5" aria-hidden="true" />
          )}
        </button>
        <Link to={`/analysis/${item.id}`} className="btn-secondary">
          View
        </Link>
      </div>
    </li>
  );
}

export default function History() {
  const [searchParams, setSearchParams] = useSearchParams();

  const levelParam = searchParams.get("risk_level");
  const riskLevel = LEVEL_VALUES.includes(levelParam) ? levelParam : "";
  const savedOnly = searchParams.get("saved") === "true";
  const page = Math.max(1, Number.parseInt(searchParams.get("page") || "1", 10) || 1);

  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState({ key: "", data: null, failed: false });
  const [busyId, setBusyId] = useState(null);
  const [actionError, setActionError] = useState("");

  // Identifies one request. While `result.key` differs, a request is in flight.
  const requestKey = `${riskLevel}|${savedOnly}|${page}|${attempt}`;

  useEffect(() => {
    let cancelled = false;
    const params = { page };
    if (riskLevel) params.risk_level = riskLevel;
    if (savedOnly) params.saved = "true";

    analysisService
      .list(params)
      .then((data) => {
        if (!cancelled) setResult({ key: requestKey, data, failed: false });
      })
      .catch((err) => {
        if (cancelled) return;
        if (err.response?.status === 404 && page > 1) {
          // The page number is beyond the last page: go back to page 1
          setSearchParams(
            (previous) => {
              const next = new URLSearchParams(previous);
              next.delete("page");
              return next;
            },
            { replace: true },
          );
          return;
        }
        setResult((current) => ({ key: requestKey, data: current.data, failed: true }));
      });

    return () => {
      cancelled = true;
    };
  }, [riskLevel, savedOnly, page, requestKey, setSearchParams]);

  const loading = result.key !== requestKey;
  const failed = result.failed && !loading;
  const data = result.data;
  const items = data?.results ?? [];
  const pageCount = data ? Math.ceil(data.count / PAGE_SIZE) : 0;
  const filtersActive = Boolean(riskLevel) || savedOnly;

  function changeFilters(changes) {
    const next = new URLSearchParams(searchParams);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    next.delete("page");
    setSearchParams(next);
  }

  function goToPage(number) {
    const next = new URLSearchParams(searchParams);
    if (number > 1) next.set("page", String(number));
    else next.delete("page");
    setSearchParams(next);
    window.scrollTo({ top: 0 });
  }

  function updateItem(id, changes) {
    setResult((current) => ({
      ...current,
      data: {
        ...current.data,
        results: current.data.results.map((entry) =>
          entry.id === id ? { ...entry, ...changes } : entry,
        ),
      },
    }));
  }

  async function handleToggleSaved(item) {
    setActionError("");
    setBusyId(item.id);
    try {
      if (item.is_saved) {
        await analysisService.unsave(item.saved_id);
        updateItem(item.id, { is_saved: false, saved_id: null });
      } else {
        const saved = await analysisService.save(item.id);
        updateItem(item.id, { is_saved: true, saved_id: saved.id });
      }
      // In the "saved only" view an un-saved item should disappear
      if (savedOnly) setAttempt((current) => current + 1);
    } catch (err) {
      setActionError(parseApiError(err).message);
      setAttempt((current) => current + 1);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">Analysis history</h1>
          <p className="mt-1 text-sm text-navy-500">
            Every posting you have analyzed. Only you can see these.
          </p>
        </div>
        <Link to="/analyze" className="btn-primary">
          <FileSearch className="h-4 w-4" aria-hidden="true" />
          New analysis
        </Link>
      </div>

      {/* Filters */}
      <div className="card mt-6 flex flex-wrap items-center gap-x-6 gap-y-3 p-4">
        <div className="flex items-center gap-2">
          <label htmlFor="risk-filter" className="text-sm font-medium text-navy-700">
            Risk level
          </label>
          <select
            id="risk-filter"
            value={riskLevel}
            onChange={(event) => changeFilters({ risk_level: event.target.value })}
            className="input w-auto py-2"
          >
            {LEVEL_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-navy-700">
          <input
            type="checkbox"
            checked={savedOnly}
            onChange={(event) => changeFilters({ saved: event.target.checked ? "true" : "" })}
            className="h-4 w-4 rounded border-navy-300 text-brand-600 focus:ring-brand-500"
          />
          Saved only
        </label>

        {filtersActive && (
          <button
            type="button"
            onClick={() => setSearchParams(new URLSearchParams())}
            className="text-sm font-medium text-brand-700 hover:underline"
          >
            Clear filters
          </button>
        )}

        {data && (
          <p className="ml-auto text-sm text-navy-500" aria-live="polite">
            {data.count} {data.count === 1 ? "analysis" : "analyses"}
          </p>
        )}
      </div>

      <Alert variant="error" className="mt-4">
        {actionError}
      </Alert>

      {/* Results */}
      <div className="mt-6">
        {!data && !failed && (
          <div className="flex justify-center py-16 text-brand-600">
            <Spinner className="h-8 w-8" label="Loading history" />
          </div>
        )}

        {failed && (
          <div className="card text-center">
            <p className="font-semibold text-navy-900">Could not load your history</p>
            <p className="mt-1 text-sm text-navy-500">Check your connection and try again.</p>
            <button
              type="button"
              className="btn-primary mt-4"
              onClick={() => setAttempt((current) => current + 1)}
            >
              Try again
            </button>
          </div>
        )}

        {data && items.length === 0 && (
          <div className="card text-center">
            <p className="font-semibold text-navy-900">
              {filtersActive ? "No analyses match these filters" : "You have not analyzed anything yet"}
            </p>
            <p className="mt-1 text-sm text-navy-500">
              {filtersActive
                ? "Try a different risk level, or clear the filters."
                : "Paste a job post to see its warning signs. Results will appear here."}
            </p>
            {!filtersActive && (
              <Link to="/analyze" className="btn-primary mt-4">
                Analyze a posting
              </Link>
            )}
          </div>
        )}

        {data && items.length > 0 && (
          <>
            <ul
              className={`space-y-3 transition-opacity ${loading ? "opacity-50" : ""}`}
              aria-busy={loading}
            >
              {items.map((item) => (
                <HistoryItem
                  key={item.id}
                  item={item}
                  busy={busyId === item.id}
                  onToggleSaved={handleToggleSaved}
                />
              ))}
            </ul>
            <Pagination page={page} pageCount={pageCount} onChange={goToPage} />
          </>
        )}
      </div>
    </>
  );
}