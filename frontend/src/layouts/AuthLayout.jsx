import { Link, Outlet } from "react-router-dom";
import { CircleCheck } from "lucide-react";
import Logo from "../components/Logo";

const POINTS = [
  "Check job and internship posts for common scam warning signs",
  "See clearly why a posting looks risky, in plain language",
  "Learn which independent steps to take before you apply",
];

export default function AuthLayout() {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <aside className="hidden flex-col justify-between bg-navy-950 p-12 text-white lg:flex">
        <Link to="/" aria-label="OfferShield home">
          <Logo dark />
        </Link>

        <div>
          <h2 className="text-3xl font-bold leading-tight">
            Find Opportunities.
            <br />
            Avoid Scams.
            <br />
            <span className="text-brand-400">Apply with Confidence.</span>
          </h2>
          <ul className="mt-8 space-y-4">
            {POINTS.map((point) => (
              <li key={point} className="flex gap-3 text-navy-200">
                <CircleCheck className="mt-0.5 h-5 w-5 shrink-0 text-brand-400" aria-hidden="true" />
                <span>{point}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className="text-sm text-navy-300">
          Risk scores are heuristic assessments, not proof that an offer is fraudulent.
        </p>
      </aside>

      <main className="flex items-center justify-center bg-white px-6 py-12">
        <div className="w-full max-w-md">
          <Link to="/" className="mb-8 inline-block lg:hidden" aria-label="OfferShield home">
            <Logo />
          </Link>
          <Outlet />
        </div>
      </main>
    </div>
  );
}