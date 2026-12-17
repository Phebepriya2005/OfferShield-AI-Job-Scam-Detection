import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Paperclip, Search } from "lucide-react";
import Pagination from "../components/Pagination";
import Spinner from "../components/Spinner";
import { ReportStatusChip } from "../components/StatusChip";
import { moderationService } from "../services/moderationService";
import { formatDate } from "../utils/format";

const PAGE_SIZE = 10; // matches PAGE_SIZE in the backend settings

const TABS = [
  { value: "pending", label: "Pending" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
  { value: "flagged", label: "Flagged" },
  { value: "all", label: "All" },
];
const TAB_VALUES = TABS.map((tab) => tab.value);

function QueueItem({ item }) {
  return (
    <li className="card flex flex-wrap items-center gap-4 p-4 sm:p-5">
      <div className="min-w-0 flex-1 basis-64">
        <Link
          to={`/moderation/${item.id}`}
          className="block truncate font-semibold text-navy-900 hover:text-brand-700 hover:underline"
        >
          {item.company_name}
        </Link>
        {item.job_title && <p className="truncate text-sm text-navy-500">{item.job_title}</p>}
        <p className="mt-1 flex flex-wrap items-center gap-x-3 text-xs text-navy-400">
          <span>From {item.reporter_email}</span>
          <span>{formatDate(item.created_at)}</span>
          {item.evidence.length > 0 && (
            <span className="inline-flex items-center gap-1">
              <Paperclip className="h-3.5 w-3.5" aria-hidden="true" />
              {item.evidence.length} {item.evidence.length === 1 ? "file" : "files"}
            </span>
          )}
        </p>
      </div>
      <ReportStatusChip status={item.status} label={item.status_label} />
      <Link to={`/moderation/${item.id}`} className="btn-secondary">
        {item.status === "pending" ? "Review" : "Open"}
      </Link>
    </li>
  );
}

export default function Moderation() {
  const [searchParams, setSearchParams] = useSearchParams();

  const statusParam = searchParams.get("status");
  const tab = TAB_VALUES.includes(statusParam) ? statusParam : "pending";
  const query = searchParams.get("q") || "";
  const page = Math.max(1, Number.parseInt(searchParams.get("page") || "1", 10) || 1);

  const [search, setSearch] = useState(query);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState({ key: "", data: null, failed: false });

  // Identifies one request. While `result.key` differs, a request is in flight.
  const requestKey = `${tab}|${query}|${page}|${attempt}`;

  useEffect(() => {
    let cancelled = false;
    const params = { page };
    if (tab !== "all") params.status = tab;
    if (query) params.q = query;

    moderationService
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
  }, [tab, query, page, requestKey, setSearchParams]);

  const loading = result.key !== requestKey;
  const failed = result.failed && !loading;
  const data = result.data;
  const items = data?.results ?? [];
  const pageCount = data ? Math.ceil(data.count / PAGE_SIZE) : 0;

  function changeTab(value) {
    const next = new URLSearchParams();
    if (value !== "pending") next.set("status", value);
    if (query) next.set("q", query);
    setSearchParams(next);
  }

  function submitSearch(event) {
    event.preventDefault();
    const next = new URLSearchParams();
    if (tab !== "pending") next.set("status", tab);
    if (search.trim()) next.set("q", search.trim());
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
      <h1 className="text-2xl font-bold text-navy-900">Moderation</h1>
      <p className="mt-1 text-sm text-navy-500">
        Review community reports before they are shown to other users.
        {tab === "pending" && " The oldest reports are shown first."}
      </p>

      <div
        role="tablist"
        aria-label="Report status"
        className="mt-6 inline-flex flex-wrap gap-1 rounded-xl bg-white p-1 shadow-card"
      >
        {TABS.map((item) => (
          <button
            key={item.value}
            type="button"
            role="tab"
            aria-selected={tab === item.value}
            onClick={() => changeTab(item.value)}
            className={tabClass(tab === item.value)}
          >
            {item.label}
          </button>
        ))}
      </div>

      <form onSubmit={submitSearch} className="mt-4 flex max-w-xl gap-2" role="search">
        <label htmlFor="queue-search" className="sr-only">
          Search by company, job title or reporter email
        </label>
        <input
          id="queue-search"
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search company, job title or reporter email"
          maxLength={100}
          className="input"
        />
        <button type="submit" className="btn-secondary">
          <Search className="h-4 w-4" aria-hidden="true" />
          Search
        </button>
      </form>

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
              {query
                ? "No reports match your search"
                : tab === "pending"
                  ? "The queue is empty"
                  : "No reports here"}
            </p>
            <p className="mt-1 text-sm text-navy-500">
              {query
                ? "Try different words, or clear the search."
                : tab === "pending"
                  ? "Nothing is waiting for review right now."
                  : "Reports with this status will appear here."}
            </p>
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
              {items.map((item) => (
                <QueueItem key={item.id} item={item} />
              ))}
            </ul>
            <Pagination page={page} pageCount={pageCount} onChange={goToPage} />
          </>
        )}
      </div>
    </>
  );
}