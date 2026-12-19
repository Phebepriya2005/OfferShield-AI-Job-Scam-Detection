import { useEffect, useState } from "react";
import { notificationService } from "../services/notificationService";
import { NOTIFICATIONS_CHANGED_EVENT } from "../utils/events";

const REFRESH_MS = 60 * 1000;

/** The number of unread notifications, kept fresh without reloading the page. */
export function useUnreadCount() {
  const [count, setCount] = useState(0);

  useEffect(() => {
    let cancelled = false;

    const load = () => {
      notificationService
        .unreadCount()
        .then((value) => {
          if (!cancelled) setCount(value);
        })
        .catch(() => {
          // Keep the old number if a refresh fails (for example when offline)
        });
    };

    load();
    // Only ask while the tab is visible, so a forgotten tab does not keep calling
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") load();
    }, REFRESH_MS);
    window.addEventListener("focus", load);
    window.addEventListener(NOTIFICATIONS_CHANGED_EVENT, load);

    return () => {
      cancelled = true;
      clearInterval(timer);
      window.removeEventListener("focus", load);
      window.removeEventListener(NOTIFICATIONS_CHANGED_EVENT, load);
    };
  }, []);

  return count;
}