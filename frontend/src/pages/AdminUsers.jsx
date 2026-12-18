import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowLeft, Search } from "lucide-react";
import Alert from "../components/Alert";
import Pagination from "../components/Pagination";
import Spinner from "../components/Spinner";
import { useAuth } from "../hooks/useAuth";
import { adminService } from "../services/adminService";
import { parseApiError } from "../utils/errors";
import { formatDate } from "../utils/format";

const PAGE_SIZE = 10; // matches PAGE_SIZE in the backend settings

const ROLE_OPTIONS = [
  { value: "job_seeker", label: "Job Seeker" },
  { value: "moderator", label: "Moderator" },
  { value: "admin", label: "Administrator" },
];
const ROLE_VALUES = ROLE_OPTIONS.map((option) => option.value);

const ROLE_HELP = {
  job_seeker: "Can analyze postings, check companies and submit reports.",
  moderator:
    "Can also review community reports, and see reporters' email addresses and evidence files.",
  admin: "Can also manage users and see platform statistics.",
};

const ACTIVE_OPTIONS = [
  { value: "", label: "Any status" },
  { value: "true", label: "Active" },
  { value: "false", label: "Deactivated" },
];

function roleLabel(role) {
  return ROLE_OPTIONS.find((option) => option.value === role)?.label || role;
}

function UserRow({ item, isSelf, onChanged }) {
  const [open, setOpen] = useState(false);
  const [role, setRole] = useState(item.role);
  const [saving, setSaving] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");

  const locked = isSelf || item.is_superuser;
  const fullName = [item.first_name, item.last_name].filter(Boolean).join(" ");

  async function apply(changes) {
    setError("");
    setSaving(true);
    try {
      const updated = await adminService.updateUser(item.id, changes);
      onChanged(updated);
      setRole(updated.role);
      setConfirming(false);
    } catch (err) {
      setError(parseApiError(err).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <li className="card p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-4">
        <div className="min-w-0 flex-1 basis-60">
          <p className="truncate font-semibold text-navy-900">
            {item.email}
            {isSelf && <span className="ml-2 text-xs font-normal text-navy-400">(you)</span>}
          </p>
          <p className="mt-0.5 truncate text-sm text-navy-500">
            {fullName || "No name set"} &middot; Joined {formatDate(item.date_joined)}
          </p>
          <p className="mt-0.5 text-xs text-navy-400">
            {item.last_login ? `Last login ${formatDate(item.last_login)}` : "Has not logged in yet"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-brand-50 px-2.5 py-1 text-xs font-medium text-brand-700 ring-1 ring-inset ring-brand-200">
            {roleLabel(item.role)}
          </span>
          <span
            className={`rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${
              item.is_active
                ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                : "bg-slate-100 text-slate-600 ring-slate-200"
            }`}
          >
            {item.is_active ? "Active" : "Deactivated"}
          </span>
        </div>

        <button
          type="button"
          onClick={() => {
            setOpen((current) => !current);
            setConfirming(false);
            setError("");
          }}
          aria-expanded={open}
          className="btn-secondary"
        >
          {open ? "Close" : "Manage"}
        </button>
      </div>

      {open && (
        <div className="mt-4 border-t border-navy-100 pt-4">
          {locked ? (
            <Alert variant="info">
              {isSelf
                ? "You cannot change your own account here. Another administrator can do it."
                : "Superuser accounts can only be changed in the Django admin site."}
            </Alert>
          ) : (
            <div className="grid gap-6 md:grid-cols-2">
              <div>
                <label htmlFor={`role-${item.id}`} className="text-sm font-medium text-navy-800">
                  Role
                </label>
                <div className="mt-2 flex gap-2">
                  <select
                    id={`role-${item.id}`}
                    value={role}
                    onChange={(event) => setRole(event.target.value)}
                    className="input"
                    disabled={saving}
                  >
                    {ROLE_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => apply({ role })}
                    disabled={saving || role === item.role}
                    className="btn-primary"
                  >
                    {saving ? <Spinner className="h-4 w-4" label="Saving" /> : "Save role"}
                  </button>
                </div>
                <p className="mt-2 text-xs text-navy-500">{ROLE_HELP[role]}</p>
                <p className="mt-1 text-xs text-navy-400">
                  The person sees the change after they reload the page.
                </p>
              </div>

              <div>
                <p className="text-sm font-medium text-navy-800">Account status</p>
                {item.is_active ? (
                  <>
                    <p className="mt-2 text-xs text-navy-500">
                      Deactivating signs this person out everywhere and stops them from logging in.
                      Their data is kept.
                    </p>
                    {confirming ? (
                      <div className="mt-3 flex gap-2">
                        <button
                          type="button"
                          onClick={() => apply({ is_active: false })}
                          disabled={saving}
                          className="btn bg-red-600 text-white hover:bg-red-700"
                        >
                          {saving ? "Deactivating..." : "Yes, deactivate"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirming(false)}
                          disabled={saving}
                          className="btn-secondary"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirming(true)}
                        className="btn-secondary mt-3"
                      >
                        Deactivate account
                      </button>
                    )}
                  </>
                ) : (
                  <>
                    <p className="mt-2 text-xs text-navy-500">
                      This account is deactivated. Reactivating lets the person log in again.
                    </p>
                    <button
                      type="button"
                      onClick={() => apply({ is_active: true })}
                      disabled={saving}
                      className="btn-primary mt-3"
                    >
                      {saving ? "Reactivating..." : "Reactivate account"}
                    </button>
                  </>
                )}
              </div>
            </div>
          )}
          <Alert variant="error" className="mt-4">
            {error}
          </Alert>
        </div>
      )}
    </li>
  );
}

export default function AdminUsers() {
  const { user: currentUser } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const roleParam = searchParams.get("role");
  const role = ROLE_VALUES.includes(roleParam) ? roleParam : "";
  const activeParam = searchParams.get("is_active");
  const active = activeParam === "true" || activeParam === "false" ? activeParam : "";
  const query = searchParams.get("q") || "";
  const page = Math.max(1, Number.parseInt(searchParams.get("page") || "1", 10) || 1);

  const [search, setSearch] = useState(query);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState({ key: "", data: null, failed: false });

  // Identifies one request. While `result.key` differs, a request is in flight.
  const requestKey = `${role}|${active}|${query}|${page}|${attempt}`;

  useEffect(() => {
    let cancelled = false;
    const params = { page };
    if (role) params.role = role;
    if (active) params.is_active = active;
    if (query) params.q = query;

    adminService
      .listUsers(params)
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
  }, [role, active, query, page, requestKey, setSearchParams]);

  const loading = result.key !== requestKey;
  const failed = result.failed && !loading;
  const data = result.data;
  const items = data?.results ?? [];
  const pageCount = data ? Math.ceil(data.count / PAGE_SIZE) : 0;
  const filtersActive = Boolean(role || active || query);

  function changeFilters(changes) {
    const next = new URLSearchParams(searchParams);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    next.delete("page");
    setSearchParams(next);
  }

  function submitSearch(event) {
    event.preventDefault();
    changeFilters({ q: search.trim() });
  }

  function goToPage(number) {
    const next = new URLSearchParams(searchParams);
    if (number > 1) next.set("page", String(number));
    else next.delete("page");
    setSearchParams(next);
    window.scrollTo({ top: 0 });
  }

  // Keeps the row up to date after a change, without reloading the whole list
  function handleChanged(updated) {
    setResult((current) => ({
      ...current,
      data: {
        ...current.data,
        results: current.data.results.map((entry) => (entry.id === updated.id ? updated : entry)),
      },
    }));
  }

  return (
    <>
      <Link
        to="/admin"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-700 hover:underline"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Admin dashboard
      </Link>

      <h1 className="mt-4 text-2xl font-bold text-navy-900">Users</h1>
      <p className="mt-1 text-sm text-navy-500">
        Manage roles and account access. Every change is recorded in the activity log.
      </p>

      <div className="card mt-6 flex flex-wrap items-end gap-4 p-4">
        <form onSubmit={submitSearch} className="flex min-w-60 flex-1 gap-2" role="search">
          <label htmlFor="user-search" className="sr-only">
            Search users by email or name
          </label>
          <input
            id="user-search"
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by email or name"
            maxLength={100}
            className="input"
          />
          <button type="submit" className="btn-secondary">
            <Search className="h-4 w-4" aria-hidden="true" />
            Search
          </button>
        </form>

        <div className="flex items-center gap-2">
          <label htmlFor="role-filter" className="text-sm font-medium text-navy-700">
            Role
          </label>
          <select
            id="role-filter"
            value={role}
            onChange={(event) => changeFilters({ role: event.target.value })}
            className="input w-auto py-2"
          >
            <option value="">All roles</option>
            {ROLE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="active-filter" className="text-sm font-medium text-navy-700">
            Status
          </label>
          <select
            id="active-filter"
            value={active}
            onChange={(event) => changeFilters({ is_active: event.target.value })}
            className="input w-auto py-2"
          >
            {ACTIVE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        {filtersActive && (
          <button
            type="button"
            onClick={() => {
              setSearch("");
              setSearchParams(new URLSearchParams());
            }}
            className="pb-2 text-sm font-medium text-brand-700 hover:underline"
          >
            Clear filters
          </button>
        )}
      </div>

      <div className="mt-6">
        {!data && !failed && (
          <div className="flex justify-center py-16 text-brand-600">
            <Spinner className="h-8 w-8" label="Loading users" />
          </div>
        )}

        {failed && (
          <div className="card text-center">
            <p className="font-semibold text-navy-900">Could not load users</p>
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
            <p className="font-semibold text-navy-900">No users match these filters</p>
            <p className="mt-1 text-sm text-navy-500">Try different words, or clear the filters.</p>
          </div>
        )}

        {data && items.length > 0 && (
          <>
            <p className="mb-3 text-sm text-navy-500" aria-live="polite">
              {data.count} {data.count === 1 ? "user" : "users"}
            </p>
            <ul
              className={`space-y-3 transition-opacity ${loading ? "opacity-50" : ""}`}
              aria-busy={loading}
            >
              {items.map((item) => (
                <UserRow
                  key={item.id}
                  item={item}
                  isSelf={item.id === currentUser.id}
                  onChanged={handleChanged}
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