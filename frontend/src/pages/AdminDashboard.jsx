import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Activity, ClipboardCheck, FileSearch, TriangleAlert, Users } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import Spinner from "../components/Spinner";
import { ReportStatusChip } from "../components/StatusChip";
import { adminService } from "../services/adminService";
import { formatDate } from "../utils/format";

const LEVEL_COLORS = {
  lower: "#10b981",
  moderate: "#f59e0b",
  high: "#f97316",
  very_high: "#ef4444",
};

const SHORT_LABELS = {
  lower: "Lower",
  moderate: "Moderate",
  high: "High",
  very_high: "Very high",
};

// Each line also has its own dash pattern, so the chart does not rely on color alone
const SERIES = [
  { key: "analyses", label: "Analyses", color: "#2563eb", dash: undefined },
  { key: "reports", label: "Reports", color: "#d97706", dash: "6 3" },
  { key: "new_users", label: "New users", color: "#059669", dash: "2 3" },
];

const ROLE_LABELS = {
  job_seeker: "Job Seekers",
  moderator: "Moderators",
  admin: "Administrators",
};

const ACTION_LABELS = {
  "report.review": "Reviewed a community report",
  "user.role_change": "Changed a user's role",
  "user.deactivate": "Deactivated an account",
  "user.activate": "Reactivated an account",
};

function describeActivity(log) {
  const label = ACTION_LABELS[log.action] || log.action;
  const { from, to } = log.metadata || {};
  const change = from && to ? ` (${from.replace("_", " ")} to ${to.replace("_", " ")})` : "";
  const target = log.target_type ? ` - ${log.target_type} #${log.target_id}` : "";
  return `${label}${change}${target}`;
}

function dayLabel(isoDate) {
  return new Date(`${isoDate}T00:00:00`).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
  });
}

function StatCard({ icon: Icon, label, value, hint, to, tone = "brand" }) {
  const tones = {
    brand: "bg-brand-50 text-brand-700",
    warning: "bg-amber-50 text-amber-600",
  };
  const body = (
    <>
      <div className="flex items-center gap-3">
        <span className={`flex h-10 w-10 items-center justify-center rounded-lg ${tones[tone]}`}>
          <Icon className="h-5 w-5" aria-hidden="true" />
        </span>
        <p className="text-sm font-medium text-navy-500">{label}</p>
      </div>
      <p className="mt-4 text-3xl font-bold text-navy-900">{value}</p>
      {hint && <p className="mt-1 text-xs text-navy-400">{hint}</p>}
    </>
  );
  return to ? (
    <Link to={to} className="card block transition-shadow hover:shadow-lg">
      {body}
    </Link>
  ) : (
    <div className="card">{body}</div>
  );
}

function ActivityChart({ days }) {
  const data = days.map((day) => ({ ...day, label: dayLabel(day.date) }));
  const total = (key) => days.reduce((sum, day) => sum + day[key], 0);
  const summary = SERIES.map((series) => `${series.label}: ${total(series.key)}`).join(", ");

  return (
    <div
      className="h-72 w-full"
      role="img"
      aria-label={`Platform activity over the last 14 days. Totals: ${summary}`}
    >
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -16 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#dde6f3" />
          <XAxis
            dataKey="label"
            tickLine={false}
            axisLine={false}
            interval="preserveStartEnd"
            minTickGap={24}
            tick={{ fill: "#5b7fb8", fontSize: 12 }}
          />
          <YAxis
            allowDecimals={false}
            tickLine={false}
            axisLine={false}
            tick={{ fill: "#5b7fb8", fontSize: 12 }}
          />
          <Tooltip />
          <Legend verticalAlign="top" height={32} iconType="plainline" />
          {SERIES.map((series) => (
            <Line
              key={series.key}
              type="monotone"
              dataKey={series.key}
              name={series.label}
              stroke={series.color}
              strokeWidth={2.5}
              strokeDasharray={series.dash}
              dot={false}
              activeDot={{ r: 4 }}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

function RiskChart({ distribution }) {
  const data = distribution.map((item) => ({ ...item, name: SHORT_LABELS[item.level] }));
  const summary = distribution.map((item) => `${item.label}: ${item.count}`).join(", ");

  return (
    <div
      className="h-64 w-full"
      role="img"
      aria-label={`All analyses by risk level. ${summary}`}
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#dde6f3" />
          <XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ fill: "#5b7fb8", fontSize: 12 }} />
          <YAxis
            allowDecimals={false}
            tickLine={false}
            axisLine={false}
            tick={{ fill: "#5b7fb8", fontSize: 12 }}
          />
          <Tooltip
            cursor={{ fill: "#f1f5fb" }}
            formatter={(value) => [value, "Analyses"]}
            labelFormatter={(label) => `${label} risk`}
          />
          <Bar dataKey="count" radius={[6, 6, 0, 0]} maxBarSize={56}>
            {data.map((entry) => (
              <Cell key={entry.level} fill={LEVEL_COLORS[entry.level]} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export default function AdminDashboard() {
  const [state, setState] = useState({ status: "loading", data: null });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    adminService
      .getStats()
      .then((data) => {
        if (!cancelled) setState({ status: "ready", data });
      })
      .catch(() => {
        if (!cancelled) setState({ status: "error", data: null });
      });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  if (state.status === "loading") {
    return (
      <div className="flex justify-center py-20 text-brand-600">
        <Spinner className="h-8 w-8" label="Loading dashboard" />
      </div>
    );
  }

  if (state.status === "error") {
    return (
      <div className="card mx-auto mt-10 max-w-lg text-center">
        <h1 className="text-xl font-semibold text-navy-900">Could not load the admin dashboard</h1>
        <p className="mt-2 text-sm text-navy-500">Check your connection and try again.</p>
        <button
          type="button"
          className="btn-primary mt-6"
          onClick={() => {
            setState({ status: "loading", data: null });
            setAttempt((current) => current + 1);
          }}
        >
          Try again
        </button>
      </div>
    );
  }

  const {
    totals,
    users_by_role: usersByRole,
    risk_distribution: distribution,
    reports_by_status: reportsByStatus,
    ai_usage: aiUsage,
    daily_activity: dailyActivity,
    recent_activity: recent,
  } = state.data;
  const aiTotal = aiUsage.reduce((sum, item) => sum + item.count, 0);
  const aiAssisted = aiUsage.find((item) => item.status === "used")?.count ?? 0;

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">Admin dashboard</h1>
          <p className="mt-1 text-sm text-navy-500">Platform activity at a glance.</p>
        </div>
        <Link to="/admin/users" className="btn-primary">
          <Users className="h-4 w-4" aria-hidden="true" />
          Manage users
        </Link>
      </div>

      {/* Stat cards */}
      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <StatCard
          icon={Users}
          label="Total users"
          value={totals.users}
          hint={`${totals.active_users} active`}
          to="/admin/users"
        />
        <StatCard icon={FileSearch} label="Total analyses" value={totals.analyses} />
        <StatCard icon={ClipboardCheck} label="Community reports" value={totals.reports} />
        <StatCard
          icon={ClipboardCheck}
          tone="warning"
          label="Pending reports"
          value={totals.pending_reports}
          hint={totals.pending_reports > 0 ? "Waiting for review" : "Queue is empty"}
          to="/moderation"
        />
        <StatCard
          icon={TriangleAlert}
          tone="warning"
          label="High-risk assessments"
          value={totals.high_risk}
          hint="Scored High or Very High"
        />
      </div>

      {/* Activity chart */}
      <section className="card mt-6">
        <h2 className="font-semibold text-navy-900">Activity in the last 14 days</h2>
        <div className="mt-4">
          <ActivityChart days={dailyActivity} />
        </div>
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="card">
          <h2 className="font-semibold text-navy-900">Risk levels of all analyses</h2>
          {totals.analyses === 0 ? (
            <p className="py-12 text-center text-sm text-navy-500">No analyses yet.</p>
          ) : (
            <div className="mt-4">
              <RiskChart distribution={distribution} />
            </div>
          )}
          <p className="mt-2 text-xs text-navy-400">
            Levels are heuristic assessments, not proof of fraud.
          </p>
        </section>

        <div className="space-y-6">
          <section className="card">
            <h2 className="font-semibold text-navy-900">Users by role</h2>
            <ul className="mt-3 divide-y divide-navy-100">
              {Object.entries(usersByRole).map(([role, count]) => (
                <li key={role} className="flex items-center justify-between py-2.5 text-sm">
                  <span className="text-navy-700">{ROLE_LABELS[role] || role}</span>
                  <span className="font-semibold text-navy-900">{count}</span>
                </li>
              ))}
            </ul>
          </section>

          <section className="card">
            <h2 className="font-semibold text-navy-900">Community reports by status</h2>
            <ul className="mt-3 divide-y divide-navy-100">
              {Object.entries(reportsByStatus).map(([status, count]) => (
                <li key={status} className="flex items-center justify-between py-2.5">
                  <ReportStatusChip status={status} />
                  <span className="text-sm font-semibold text-navy-900">{count}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="card">
          <h2 className="font-semibold text-navy-900">How analyses were produced</h2>
          <ul className="mt-3 divide-y divide-navy-100">
            {aiUsage.map((item) => (
              <li key={item.status} className="flex items-center justify-between py-2.5 text-sm">
                <span className="text-navy-700">{item.label}</span>
                <span className="font-semibold text-navy-900">{item.count}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-navy-400">
            {aiAssisted === 0
              ? aiTotal === 0
                ? "No analyses yet."
                : "Every analysis so far used the rule-based engine only."
              : `${aiAssisted} of ${aiTotal} analyses had AI assistance.`}
          </p>
        </section>

        <section className="card">
          <h2 className="flex items-center gap-2 font-semibold text-navy-900">
            <Activity className="h-4 w-4 text-brand-600" aria-hidden="true" />
            Recent staff activity
          </h2>
          {recent.length === 0 ? (
            <p className="mt-4 text-sm text-navy-500">
              Moderation decisions and account changes will be listed here.
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-navy-100">
              {recent.map((log) => (
                <li key={log.id} className="py-3">
                  <p className="text-sm text-navy-800">{describeActivity(log)}</p>
                  <p className="mt-0.5 text-xs text-navy-400">
                    {log.actor_email || "System"} &middot; {formatDate(log.created_at)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}