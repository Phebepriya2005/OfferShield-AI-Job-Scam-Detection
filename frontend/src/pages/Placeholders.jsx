import { Link } from "react-router-dom";
import { ArrowRight, Construction, FileSearch, ScanText, Building2, Users } from "lucide-react";
import { useAuth } from "../hooks/useAuth";

export function ComingSoon({ title, description }) {
  return (
    <div className="card mx-auto mt-6 max-w-xl text-center">
      <Construction className="mx-auto h-10 w-10 text-brand-600" aria-hidden="true" />
      <h1 className="mt-4 text-xl font-semibold text-navy-900">{title}</h1>
      <p className="mt-2 text-sm text-navy-500">{description}</p>
      <p className="mt-4 text-xs font-medium uppercase tracking-wide text-navy-400">
        Coming in a later part of Phase 7
      </p>
    </div>
  );
}

const QUICK_LINKS = [
  {
    to: "/analyze",
    title: "Analyze a posting",
    text: "Paste a job description and see the warning signs.",
    icon: FileSearch,
  },
  {
    to: "/screenshot",
    title: "Analyze a screenshot",
    text: "Upload a screenshot of a job ad.",
    icon: ScanText,
  },
  {
    to: "/company-checker",
    title: "Check a company",
    text: "Run technical checks on a website and email domain.",
    icon: Building2,
  },
  {
    to: "/reports",
    title: "Community reports",
    text: "See reports from other job seekers, or file your own.",
    icon: Users,
  },
];

export function DashboardPlaceholder() {
  const { user } = useAuth();
  const name = user.first_name || user.email;

  return (
    <>
      <h1 className="text-2xl font-bold text-navy-900">Welcome, {name}</h1>
      <p className="mt-1 text-sm text-navy-500">
        Check any opportunity before you share money or personal details.
      </p>

      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        {QUICK_LINKS.map(({ to, title, text, icon: Icon }) => (
          <Link
            key={to}
            to={to}
            className="card group flex items-start gap-4 transition-shadow hover:shadow-lg"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
              <Icon className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="flex-1">
              <span className="block font-semibold text-navy-900">{title}</span>
              <span className="mt-0.5 block text-sm text-navy-500">{text}</span>
            </span>
            <ArrowRight
              className="mt-1 h-4 w-4 text-navy-300 transition-transform group-hover:translate-x-1"
              aria-hidden="true"
            />
          </Link>
        ))}
      </div>

      <p className="card mt-8 text-sm text-navy-500">
        Statistics and charts will appear here once the dashboard is built. Risk scores are
        heuristic assessments, not proof that a posting or company is fraudulent.
      </p>
    </>
  );
}