import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Bookmark,
  Building2,
  FileSearch,
  ScanText,
  TriangleAlert,
  Users,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { RiskBadge } from "../components/RiskScore";
import Spinner from "../components/Spinner";
import { useAuth } from "../hooks/useAuth";
import { dashboardService } from "../services/dashboardService";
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

const QUICK_ACTIONS = [
  { to: "/screenshot", label: "Screenshot analysis", icon: ScanText },
  { to: "/company-checker", label: "Check a company", icon: Building2 },
  { to: "/reports/new", label: "Report a posting", icon: Users },
];

function StatCard({ icon: Icon, label, value, hint, tone = "brand" }) {
  const tones = {
    brand: "bg-brand-50 text-brand-700",
    warning: "bg-amber-50 text-amber-600",
  };
  return (
    <div className="card">
      <div className="flex items-center gap-3">
        <span className={`flex h-10 w-10 items-center justify-center rounded-lg ${tones[tone]}`}>
          <Icon className="h-5 w-5" aria-hidden="true" />
        </span>
        <p className="text-sm font-medium text-navy-500">{label}</p>
      </div>
      <p className="mt-4 text-3xl font-bold text-navy-900">{value}</p>
      {hint && <p className="mt-1 text-xs text-navy-400">{hint}</p>}
    </div>
  );
}

function RiskChart({ distribution }) {
  const data = distribution.map((item) => ({
    ...item,
    name: SHORT_LABELS[item.level],
  }));
  const summary = distribution.map((item) => `${item.label}: ${item.count}`).join(", ");

  return (
    <figure>
      <div className="h-64 w-full" role="img" aria-label={`Analyses by risk level. ${summary}`}>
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
      <figcaption className="mt-2 text-xs text-navy-400">
        Heuristic risk levels of your analyses. Levels are assessments, not proof of fraud.
      </figcaption>
    </figure>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const [state, setState] = useState({ status: "loading", data: null });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    dashboardService
      .getUser()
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

  const name = user.first_name || user.email;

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
        <h1 className="text-xl font-semibold text-navy-900">Could not load your dashboard</h1>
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

  const { totals, risk_distribution: distribution, reports_by_status: reports, recent_analyses: recent } =
    state.data;

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">Welcome back, {name}</h1>
          <p className="mt-1 text-sm text-navy-500">
            Check any opportunity before you share money or personal details.
          </p>
        </div>
        <Link to="/analyze" className="btn-primary px-5 py-3">
          <FileSearch className="h-4 w-4" aria-hidden="true" />
          Quick analysis
        </Link>
      </div>

      {/* Stat cards */}
      <div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={FileSearch} label="Total analyses" value={totals.analyses} />
        <StatCard
          icon={TriangleAlert}
          tone="warning"
          label="High-risk assessments"
          value={totals.high_risk}
          hint="Scored High or Very High"
        />
        <StatCard icon={Bookmark} label="Saved analyses" value={totals.saved} />
        <StatCard
          icon={Users}
          label="Community reports"
          value={totals.reports}
          hint={reports.pending > 0 ? `${reports.pending} pending review` : "Reports you submitted"}
        />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        {/* Chart */}
        <section className="card lg:col-span-2">
          <h2 className="font-semibold text-navy-900">Risk distribution</h2>
          {totals.analyses === 0 ? (
            <div className="py-12 text-center">
              <p className="text-sm text-navy-500">
                Your chart will appear after your first analysis.
              </p>
              <Link to="/analyze" className="btn-primary mt-4">
                Analyze a posting
              </Link>
            </div>
          ) : (
            <div className="mt-4">
              <RiskChart distribution={distribution} />
            </div>
          )}
        </section>

        {/* Quick actions */}
        <section className="card">
          <h2 className="font-semibold text-navy-900">Quick actions</h2>
          <ul className="mt-4 space-y-2">
            {QUICK_ACTIONS.map(({ to, label, icon: Icon }) => (
              <li key={to}>
                <Link
                  to={to}
                  className="group flex items-center gap-3 rounded-lg border border-navy-100 p-3 text-sm font-medium text-navy-800 hover:border-brand-200 hover:bg-brand-50"
                >
                  <Icon className="h-4 w-4 text-brand-600" aria-hidden="true" />
                  <span className="flex-1">{label}</span>
                  <ArrowRight
                    className="h-4 w-4 text-navy-300 transition-transform group-hover:translate-x-1"
                    aria-hidden="true"
                  />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {/* Recent analyses */}
      <section className="card mt-6">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-navy-900">Recent analyses</h2>
          {recent.length > 0 && (
            <Link to="/history" className="text-sm font-medium text-brand-700 hover:underline">
              View all
            </Link>
          )}
        </div>

        {recent.length === 0 ? (
          <p className="mt-4 text-sm text-navy-500">Nothing here yet.</p>
        ) : (
          <ul className="mt-2 divide-y divide-navy-100">
            {recent.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center gap-3 py-3">
                <div className="min-w-0 flex-1 basis-48">
                  <Link
                    to={`/analysis/${item.id}`}
                    className="block truncate font-medium text-navy-900 hover:text-brand-700 hover:underline"
                  >
                    {item.job_title || "Untitled posting"}
                  </Link>
                  <p className="truncate text-xs text-navy-400">
                    {item.company_name || "Company not provided"} &middot; {formatDate(item.created_at)}
                  </p>
                </div>
                <span className="text-sm font-semibold text-navy-800">{item.risk_score}</span>
                <RiskBadge level={item.risk_level} label={item.risk_label} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <p className="mt-6 text-xs text-navy-400">
        Risk scores are heuristic assessments, not proof that a posting or company is fraudulent.
      </p>
    </>
  );
}