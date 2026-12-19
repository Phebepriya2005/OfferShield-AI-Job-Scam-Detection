import { useEffect, useState } from "react";
import { NavLink, Outlet } from "react-router-dom";
import {
  BookOpen,
  Building2,
  ClipboardCheck,
  FileSearch,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  ScanText,
  ShieldAlert,
  User,
  Users,
  UsersRound,
  X,
} from "lucide-react";
import Logo from "../components/Logo";
import NotificationBell from "../components/NotificationBell";
import { useAuth } from "../hooks/useAuth";
import { useUnreadCount } from "../hooks/useUnreadCount";

const MAIN_ITEMS = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/analyze", label: "Analyze a posting", icon: FileSearch },
  { to: "/screenshot", label: "Screenshot analysis", icon: ScanText },
  { to: "/company-checker", label: "Company checker", icon: Building2 },
  { to: "/reports", label: "Community reports", icon: Users },
  { to: "/history", label: "Analysis history", icon: History },
  { to: "/resources", label: "Safety resources", icon: BookOpen },
];

const STAFF_ITEMS = [
  { to: "/moderation", label: "Moderation", icon: ClipboardCheck, roles: ["moderator", "admin"] },
  { to: "/admin", label: "Admin dashboard", icon: ShieldAlert, roles: ["admin"], end: true },
  { to: "/admin/users", label: "Users", icon: UsersRound, roles: ["admin"] },
];

const ROLE_LABELS = {
  job_seeker: "Job Seeker",
  moderator: "Moderator",
  admin: "Administrator",
};

function SidebarLink({ item, onNavigate }) {
  const Icon = item.icon;
  return (
    <NavLink
      to={item.to}
      end={item.end}
      onClick={onNavigate}
      className={({ isActive }) =>
        `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
          isActive
            ? "bg-brand-600 text-white"
            : "text-navy-200 hover:bg-navy-800 hover:text-white"
        }`
      }
    >
      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
      {item.label}
    </NavLink>
  );
}

function SidebarContent({ onNavigate }) {
  const { user, logout } = useAuth();
  const staffItems = STAFF_ITEMS.filter((item) => item.roles.includes(user.role));
  const displayName = user.first_name || user.email;

  return (
    <div className="flex h-full flex-col bg-navy-950 text-white">
      <div className="px-5 py-5">
        <Logo dark />
      </div>

      <nav aria-label="Main navigation" className="flex-1 space-y-1 overflow-y-auto px-3">
        {MAIN_ITEMS.map((item) => (
          <SidebarLink key={item.to} item={item} onNavigate={onNavigate} />
        ))}

        {staffItems.length > 0 && (
          <>
            <p className="px-3 pb-1 pt-5 text-xs font-semibold uppercase tracking-wider text-navy-400">
              Staff
            </p>
            {staffItems.map((item) => (
              <SidebarLink key={item.to} item={item} onNavigate={onNavigate} />
            ))}
          </>
        )}
      </nav>

      <div className="space-y-1 border-t border-navy-800 p-3">
        <SidebarLink
          item={{ to: "/feedback", label: "Send feedback", icon: MessageSquare }}
          onNavigate={onNavigate}
        />
        <SidebarLink
          item={{ to: "/profile", label: "My profile", icon: User }}
          onNavigate={onNavigate}
        />
        <div className="mt-3 flex items-center gap-3 rounded-lg bg-navy-900 p-3">
          <span
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-600 text-sm font-semibold uppercase"
            aria-hidden="true"
          >
            {displayName.charAt(0)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{displayName}</p>
            <p className="truncate text-xs text-navy-300">{ROLE_LABELS[user.role] || user.role}</p>
          </div>
          <button
            type="button"
            onClick={logout}
            aria-label="Log out"
            title="Log out"
            className="rounded-md p-2 text-navy-300 hover:bg-navy-800 hover:text-white"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}

export default function AppLayout() {
  const [menuOpen, setMenuOpen] = useState(false);
  const unreadCount = useUnreadCount();

  // Close the mobile menu with the Escape key
  useEffect(() => {
    if (!menuOpen) return undefined;
    const handleKey = (event) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [menuOpen]);

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 hidden w-64 lg:block">
        <SidebarContent />
      </aside>

      {/* Mobile top bar */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-navy-800 bg-navy-950 px-4 py-3 lg:hidden">
        <Logo dark />
        <div className="flex items-center gap-1">
          <NotificationBell count={unreadCount} tone="dark" />
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-label="Open menu"
            className="rounded-md p-2 text-white hover:bg-navy-800"
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* Mobile drawer */}
      {menuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button
            type="button"
            aria-label="Close menu"
            onClick={() => setMenuOpen(false)}
            className="absolute inset-0 bg-navy-950/60"
          />
          <div className="relative h-full w-72 max-w-[85%]">
            <SidebarContent onNavigate={() => setMenuOpen(false)} />
            <button
              type="button"
              onClick={() => setMenuOpen(false)}
              aria-label="Close menu"
              className="absolute right-3 top-4 rounded-md p-2 text-navy-200 hover:bg-navy-800 hover:text-white"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      <main className="lg:pl-64">
        <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
          {/* Desktop: the bell sits at the top right of the content */}
          <div className="mb-2 hidden justify-end lg:flex">
            <NotificationBell count={unreadCount} tone="light" />
          </div>
          <Outlet />
        </div>
      </main>
    </div>
  );
}