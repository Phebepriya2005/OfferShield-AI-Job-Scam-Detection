import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Bell, CheckCheck, Trash2 } from "lucide-react";
import Alert from "../components/Alert";
import Pagination from "../components/Pagination";
import Spinner from "../components/Spinner";
import { notificationService } from "../services/notificationService";
import { parseApiError } from "../utils/errors";
import { announceNotificationsChanged } from "../utils/events";
import { formatDate } from "../utils/format";
import { safeInternalPath } from "../utils/links";

const PAGE_SIZE = 10; // matches PAGE_SIZE in the backend settings

function NotificationItem({ item, busy, onToggleRead, onDelete, onOpen }) {
  // Only links inside this app become clickable
  const link = safeInternalPath(item.link);

  return (
    <li
      className={`card flex flex-wrap items-start gap-4 p-4 sm:p-5 ${
        item.is_read ? "" : "border-l-4 border-l-brand-500"
      }`}
    >
      <div className="min-w-0 flex-1 basis-60">
        <div className="flex flex-wrap items-center gap-2">
          <p className={`text-navy-900 ${item.is_read ? "font-medium" : "font-semibold"}`}>
            {item.title}
          </p>
          {!item.is_read && (
            <span className="rounded-full bg-brand-50 px-2 py-0.5 text-xs font-medium text-brand-700 ring-1 ring-inset ring-brand-200">
              New
            </span>
          )}
        </div>
        <p className="mt-1 break-words text-sm text-navy-600">{item.message}</p>
        <p className="mt-2 text-xs text-navy-400">{formatDate(item.created_at)}</p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {link && (
          <Link
            to={link}
            onClick={() => onOpen(item)}
            aria-label={`Open: ${item.title}`}
            className="btn-secondary"
          >
            Open
          </Link>
        )}
        <button
          type="button"
          onClick={() => onToggleRead(item)}
          disabled={busy}
          aria-label={
            item.is_read ? `Mark as unread: ${item.title}` : `Mark as read: ${item.title}`
          }
          className="btn-secondary"
        >
          {item.is_read ? "Mark as unread" : "Mark as read"}
        </button>
        <button
          type="button"
          onClick={() => onDelete(item)}
          disabled={busy}
          aria-label={`Delete notification: ${item.title}`}
          className="rounded-md p-2 text-navy-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
        >
          <Trash2 className="h-4 w-4" aria-hidden="true" />
          <span className="sr-only">Delete</span>
        </button>
      </div>
    </li>
  );
}

export default function Notifications() {
  const [searchParams, setSearchParams] = useSearchParams();

  const unreadOnly = searchParams.get("unread") === "true";
  const page = Math.max(1, Number.parseInt(searchParams.get("page") || "1", 10) || 1);

  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState({ key: "", data: null, failed: false });
  const [busyId, setBusyId] = useState(null);
  const [markingAll, setMarkingAll] = useState(false);
  const [actionError, setActionError] = useState("");

  // Identifies one request. While `result.key` differs, a request is in flight.
  const requestKey = `${unreadOnly}|${page}|${attempt}`;
  const refresh = () => setAttempt((current) => current + 1);

  useEffect(() => {
    let cancelled = false;
    const params = { page };
    if (unreadOnly) params.unread = "true";

    notificationService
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
  }, [unreadOnly, page, requestKey, setSearchParams]);

  const loading = result.key !== requestKey;
  const failed = result.failed && !loading;
  const data = result.data;
  const items = data?.results ?? [];
  const pageCount = data ? Math.ceil(data.count / PAGE_SIZE) : 0;

  function changeFilter(onlyUnread) {
    setSearchParams(onlyUnread ? { unread: "true" } : {});
  }

  function goToPage(number) {
    const next = new URLSearchParams(searchParams);
    if (number > 1) next.set("page", String(number));
    else next.delete("page");
    setSearchParams(next);
    window.scrollTo({ top: 0 });
  }

  async function handleToggleRead(item) {
    setActionError("");
    setBusyId(item.id);
    const makeRead = !item.is_read;
    try {
      const updated = await notificationService.setRead(item.id, makeRead);
      announceNotificationsChanged();
      if (unreadOnly && makeRead) {
        refresh(); // it no longer belongs in the unread list
      } else {
        setResult((current) => ({
          ...current,
          data: {
            ...current.data,
            results: current.data.results.map((entry) =>
              entry.id === item.id ? { ...entry, ...updated } : entry,
            ),
          },
        }));
      }
    } catch (err) {
      setActionError(parseApiError(err).message);
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(item) {
    setActionError("");
    setBusyId(item.id);
    try {
      await notificationService.remove(item.id);
      announceNotificationsChanged();
      refresh();
    } catch (err) {
      setActionError(parseApiError(err).message);
    } finally {
      setBusyId(null);
    }
  }

  async function handleMarkAll() {
    setActionError("");
    setMarkingAll(true);
    try {
      await notificationService.markAllRead();
      announceNotificationsChanged();
      refresh();
    } catch (err) {
      setActionError(parseApiError(err).message);
    } finally {
      setMarkingAll(false);
    }
  }

  function handleOpen(item) {
    // Opening a notification marks it as read. The page is already changing,
    // so this runs in the background.
    if (!item.is_read) {
      notificationService
        .setRead(item.id, true)
        .then(announceNotificationsChanged)
        .catch(() => {});
    }
  }

  const tabClass = (active) =>
    `rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
      active ? "bg-brand-600 text-white" : "text-navy-600 hover:bg-navy-100"
    }`;

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">Notifications</h1>
          <p className="mt-1 text-sm text-navy-500">
            Updates about your reports and your account.
          </p>
        </div>
        <button
          type="button"
          onClick={handleMarkAll}
          disabled={markingAll}
          className="btn-secondary"
        >
          <CheckCheck className="h-4 w-4" aria-hidden="true" />
          Mark all as read
        </button>
      </div>

      <div
        role="tablist"
        aria-label="Notification filter"
        className="mt-6 inline-flex gap-1 rounded-xl bg-white p-1 shadow-card"
      >
        <button
          type="button"
          role="tab"
          aria-selected={!unreadOnly}
          onClick={() => changeFilter(false)}
          className={tabClass(!unreadOnly)}
        >
          All
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={unreadOnly}
          onClick={() => changeFilter(true)}
          className={tabClass(unreadOnly)}
        >
          Unread
        </button>
      </div>

      <Alert variant="error" className="mt-4">
        {actionError}
      </Alert>

      <div className="mt-6">
        {!data && !failed && (
          <div className="flex justify-center py-16 text-brand-600">
            <Spinner className="h-8 w-8" label="Loading notifications" />
          </div>
        )}

        {failed && (
          <div className="card text-center">
            <p className="font-semibold text-navy-900">Could not load notifications</p>
            <p className="mt-1 text-sm text-navy-500">Check your connection and try again.</p>
            <button type="button" className="btn-primary mt-4" onClick={refresh}>
              Try again
            </button>
          </div>
        )}

        {data && items.length === 0 && (
          <div className="card text-center">
            <Bell className="mx-auto h-10 w-10 text-navy-300" aria-hidden="true" />
            <p className="mt-3 font-semibold text-navy-900">
              {unreadOnly ? "You are all caught up" : "No notifications yet"}
            </p>
            <p className="mt-1 text-sm text-navy-500">
              {unreadOnly
                ? "There is nothing new to read."
                : "You will see updates here, for example when a moderator reviews one of your reports."}
            </p>
          </div>
        )}

        {data && items.length > 0 && (
          <>
            <p className="mb-3 text-sm text-navy-500" aria-live="polite">
              {data.count} {data.count === 1 ? "notification" : "notifications"}
            </p>
            <ul
              className={`space-y-3 transition-opacity ${loading ? "opacity-50" : ""}`}
              aria-busy={loading}
            >
              {items.map((item) => (
                <NotificationItem
                  key={item.id}
                  item={item}
                  busy={busyId === item.id}
                  onToggleRead={handleToggleRead}
                  onDelete={handleDelete}
                  onOpen={handleOpen}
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