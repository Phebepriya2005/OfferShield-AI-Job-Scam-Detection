import { Link } from "react-router-dom";
import { Bell } from "lucide-react";

const TONES = {
  light: "text-navy-600 hover:bg-navy-100 hover:text-navy-900",
  dark: "text-white hover:bg-navy-800",
};

export default function NotificationBell({ count = 0, tone = "light", className = "" }) {
  const label = count > 0 ? `Notifications, ${count} unread` : "Notifications";

  return (
    <Link
      to="/notifications"
      aria-label={label}
      title="Notifications"
      className={`relative inline-flex h-10 w-10 items-center justify-center rounded-lg ${TONES[tone]} ${className}`}
    >
      <Bell className="h-5 w-5" aria-hidden="true" />
      {count > 0 && (
        <span
          className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-xs font-semibold text-white"
          aria-hidden="true"
        >
          {count > 99 ? "99+" : count}
        </span>
      )}
    </Link>
  );
}