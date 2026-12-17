import { useState } from "react";
import { Link, Outlet } from "react-router-dom";
import { Menu, X } from "lucide-react";
import Logo from "../components/Logo";
import { useAuth } from "../hooks/useAuth";

const NAV_LINKS = [
  { label: "How it works", href: "/#how-it-works" },
  { label: "Features", href: "/#features" },
  { label: "Why OfferShield", href: "/#why-offershield" },
  { label: "Stay safe", href: "/#stay-safe" },
];

function AuthButtons({ onNavigate }) {
  const { user } = useAuth();

  if (user) {
    return (
      <Link to="/dashboard" onClick={onNavigate} className="btn-primary">
        Go to dashboard
      </Link>
    );
  }
  return (
    <>
      <Link
        to="/login"
        onClick={onNavigate}
        className="btn text-white hover:bg-navy-800"
      >
        Log in
      </Link>
      <Link to="/register" onClick={onNavigate} className="btn-primary">
        Get started
      </Link>
    </>
  );
}

export default function PublicLayout() {
  const [menuOpen, setMenuOpen] = useState(false);
  const closeMenu = () => setMenuOpen(false);

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 border-b border-navy-800 bg-navy-950/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6 lg:px-8">
          <Link to="/" aria-label="OfferShield home">
            <Logo dark />
          </Link>

          <nav aria-label="Page sections" className="hidden items-center gap-1 md:flex">
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="rounded-md px-3 py-2 text-sm font-medium text-navy-200 hover:bg-navy-800 hover:text-white"
              >
                {link.label}
              </a>
            ))}
          </nav>

          <div className="hidden items-center gap-2 md:flex">
            <AuthButtons />
          </div>

          <button
            type="button"
            onClick={() => setMenuOpen((open) => !open)}
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
            className="rounded-md p-2 text-white hover:bg-navy-800 md:hidden"
          >
            {menuOpen ? (
              <X className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Menu className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
        </div>

        {menuOpen && (
          <div className="border-t border-navy-800 px-4 pb-4 pt-2 md:hidden">
            <nav aria-label="Page sections" className="flex flex-col">
              {NAV_LINKS.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={closeMenu}
                  className="rounded-md px-3 py-3 text-sm font-medium text-navy-200 hover:bg-navy-800 hover:text-white"
                >
                  {link.label}
                </a>
              ))}
            </nav>
            <div className="mt-3 flex flex-col gap-2">
              <AuthButtons onNavigate={closeMenu} />
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="bg-navy-950 text-navy-300">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="grid gap-10 md:grid-cols-3">
            <div>
              <Logo dark />
              <p className="mt-4 max-w-xs text-sm">
                Find Opportunities. Avoid Scams. Apply with Confidence.
              </p>
            </div>

            <div>
              <h2 className="text-sm font-semibold text-white">Explore</h2>
              <ul className="mt-4 space-y-2 text-sm">
                {NAV_LINKS.map((link) => (
                  <li key={link.href}>
                    <a href={link.href} className="hover:text-white">
                      {link.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h2 className="text-sm font-semibold text-white">Account</h2>
              <ul className="mt-4 space-y-2 text-sm">
                <li>
                  <Link to="/login" className="hover:text-white">
                    Log in
                  </Link>
                </li>
                <li>
                  <Link to="/register" className="hover:text-white">
                    Create an account
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-10 border-t border-navy-800 pt-6 text-xs leading-relaxed">
            <p>
              OfferShield gives heuristic assessments based on patterns in the text and details you
              submit. A score is not a verified probability of fraud, and it does not prove that a
              company or offer is genuine or fraudulent. Always verify an employer through
              independent, official sources.
            </p>
            <p className="mt-3">&copy; {new Date().getFullYear()} OfferShield. All rights reserved.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}