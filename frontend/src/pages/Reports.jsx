import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Flag, Paperclip, Search } from "lucide-react";
import Alert from "../components/Alert";
import Pagination from "../components/Pagination";
import Spinner from "../components/Spinner";
import { ReportStatusChip, UnverifiedChip } from "../components/StatusChip";
import { reportService } from "../services/reportService";
import { formatDate } from "../utils/format";

const PAGE_SIZE = 10; // matches PAGE_SIZE in the backend settings

const STATUS_OPTIONS = [
  { value: "", label: "All statuses" },
  { value: "pending", label: "Pending review" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
  { value: "flagged", label: "Flagged" },
];
const STATUS_VALUES = STATUS_OPTIONS.map((option) => option.value).filter(Boolean);

function CommunityCard({ item }) {
  return (
    <li className="card p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <Link
            to={`/reports/${item.id}`}
            className="block truncate font-semibold text-navy-900 hover:text-brand-700 hover:underline"
          >
            {item.company_name}
          </Link>
          {item.job_title && <p className="truncate text-sm text-navy-500">{item.job_title}</p>}
        </div>
        <UnverifiedChip />
      </div>
      <p className="mt-3 line-clamp-3 whitespace-pre-wrap break-words text-sm text-navy-700">
        {item.description}
      </p>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-navy-400">
        <span className="inline-flex items-center gap-3">
          Reported {formatDate(item.created_at)}
          {item.has_evidence && (
            <span className="inline-flex items-center gap-1">
              <Paperclip className="h-3.5 w-3.5" aria-hidden="true" />
              Evidence on file
            </span>
          )}
        </span>
        <Link to={`/reports/${item.id}`} className="font-medium text-brand-700 hover:underline">
          Read more
        </Link>
      </div>
    </li>
  );
}

function MineCard({ item }) {
  const showNote = item.review_note && (item.status === "rejected" || item.status === "flagged");
  return (
    <li className="card p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <Link
            to={`/reports/${item.id}`}
            className="block truncate font-semibold text-navy-900 hover:text-brand-700 hover:underline"
          >
            {item.company_name}
          </Link>
          {item.job_title && <p className="truncate text-sm text-navy-500">{item.job_title}</p>}
        </div>
        <ReportStatusChip status={item.status} label={item.status_label} />
      </div>
      {showNote && (
        <p className="mt-3 rounded-lg bg-navy-50 p-3 text-sm text-navy-600">
          <span className="font-medium text-navy-800">Moderator note: </span>
          {item.review_note}
        </p>
      )}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-navy-400">
        <span className="inline-flex items-center gap-3">
          Submitted {formatDate(item.created_at)}
          {item.evidence.length > 0 && (
            <span className="inline-flex items-center gap-1">
              <Paperclip className="h-3.5 w-3.5" aria-hidden="true" />
              {item.evidence.length} {item.evidence.length === 1 ? "file" : "files"}
            </span>
          )}
        </span>
        <Link to={`/reports/${item.id}`} className="font-medium text-brand-700 hover:underline">
          View
        </Link>
      </div>
    </li>
  );
}

export default function Reports() {
  const [searchParams, setSearchParams] = useSearchParams();

  const tab = searchParams.get("tab") === "mine" ? "mine" : "community";
  const company = tab === "community" ? searchParams.get("company") || "" : "";
  const statusParam = searchParams.get("status");
  const statusFilter = tab === "mine" && STATUS_VALUES.includes(statusParam) ? statusParam : "";
  const page = Math.max(1, Number.parseInt(searchParams.get("page") || "1", 10) || 1);

  const [search, setSearch] = useState(company);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState({ key: "", data: null, failed: false });

  // Identifies one request. While `result.key` differs, a request is in flight.
  const requestKey = `${tab}|${company}|${statusFilter}|${page}|${attempt}`;

  useEffect(() => {
    let cancelled = false;
    const params = { page };
    if (tab === "community") {
      params.scope = "community";
      if (company) params.company = company;
    } else if (statusFilter) {
      params.status = statusFilter;
    }

    reportService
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
  }, [tab, company, statusFilter, page, requestKey, setSearchParams]);

  const loading = result.key !== requestKey;
  const failed = result.failed && !loading;
  const data = result.data;
  const items = data?.results ?? [];
  const pageCount = data ? Math.ceil(data.count / PAGE_SIZE) : 0;

  function changeTab(nextTab) {
    setSearch("");
    setSearchParams(nextTab === "mine" ? { tab: "mine" } : {});
  }

  function submitSearch(event) {
    event.preventDefault();
    const next = new URLSearchParams();
    if (search.trim()) next.set("company", search.trim());
    setSearchParams(next);
  }

  function changeStatus(value) {
    const next = new URLSearchParams({ tab: "mine" });
    if (value) next.set("status", value);
    setSearchParams(next);
  }

  function goToPage(number) {
    const next = new URLSearchParams(searchParams);
    if (number > 1) next.set("page", String(number));
    else next.delete("page");
    setSearchParams(next);
    window.scrollTo({ top: 0 });
  }

  const tabClass = (active) =>
    `rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
      active ? "bg-brand-600 text-white" : "text-navy-600 hover:bg-navy-100"
    }`;

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">Community reports</h1>
          <p className="mt-1 text-sm text-navy-500">
            Reports from job seekers about suspicious opportunities.
          </p>
        </div>
        <Link to="/reports/new" className="btn-primary">
          <Flag className="h-4 w-4" aria-hidden="true" />
          Report a posting
        </Link>
      </div>

      <div role="tablist" aria-label="Report lists" className="mt-6 inline-flex gap-1 rounded-xl bg-white p-1 shadow-card">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "community"}
          onClick={() => changeTab("community")}
          className={tabClass(tab === "community")}
        >
          Community
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "mine"}
          onClick={() => changeTab("mine")}
          className={tabClass(tab === "mine")}
        >
          My reports
        </button>
      </div>

      {tab === "community" ? (
        <>
          <Alert variant="info" className="mt-4">
            These reports come from community members. Moderators check them for policy compliance,
            but OfferShield has not verified the claims. Treat each one as a single input and verify
            employers independently.
          </Alert>
          <form onSubmit={submitSearch} className="mt-4 flex max-w-xl gap-2" role="search">
            <label htmlFor="company-search" className="sr-only">
              Search by company name
            </label>
            <input
              id="company-search"
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search by company name"
              maxLength={200}
              className="input"
            />
            <button type="submit" className="btn-secondary">
              <Search className="h-4 w-4" aria-hidden="true" />
              Search
            </button>
          </form>
        </>
      ) : (
        <div className="mt-4 flex items-center gap-2">
          <label htmlFor="status-filter" className="text-sm font-medium text-navy-700">
            Status
          </label>
          <select
            id="status-filter"
            value={statusFilter}
            onChange={(event) => changeStatus(event.target.value)}
            className="input w-auto py-2"
          >
            {STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="mt-6">
        {!data && !failed && (
          <div className="flex justify-center py-16 text-brand-600">
            <Spinner className="h-8 w-8" label="Loading reports" />
          </div>
        )}

        {failed && (
          <div className="card text-center">
            <p className="font-semibold text-navy-900">Could not load reports</p>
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
              {tab === "community"
                ? company
                  ? "No approved reports match that company"
                  : "No approved reports yet"
                : statusFilter
                  ? "No reports with that status"
                  : "You have not submitted any reports"}
            </p>
            <p className="mt-1 text-sm text-navy-500">
              {tab === "community"
                ? "Reports appear here after a moderator approves them."
                : "If you meet a suspicious posting, you can report it to warn others."}
            </p>
            {tab === "mine" && !statusFilter && (
              <Link to="/reports/new" className="btn-primary mt-4">
                Report a posting
              </Link>
            )}
          </div>
        )}

        {data && items.length > 0 && (
          <>
            <p className="mb-3 text-sm text-navy-500" aria-live="polite">
              {data.count} {data.count === 1 ? "report" : "reports"}
            </p>
            <ul
              className={`space-y-3 transition-opacity ${loading ? "opacity-50" : ""}`}
              aria-busy={loading}
            >
              {items.map((item) =>
                tab === "community" ? (
                  <CommunityCard key={item.id} item={item} />
                ) : (
                  <MineCard key={item.id} item={item} />
                ),
              )}
            </ul>
            <Pagination page={page} pageCount={pageCount} onChange={goToPage} />
          </>
        )}
      </div>
    </>
  );
}