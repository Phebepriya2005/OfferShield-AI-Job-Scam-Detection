import { Link } from "react-router-dom";
import { Compass } from "lucide-react";
import Logo from "../components/Logo";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-navy-950 px-6 text-center text-white">
      <Logo dark className="mb-10" />
      <Compass className="h-12 w-12 text-brand-400" aria-hidden="true" />
      <p className="mt-6 text-6xl font-bold">404</p>
      <h1 className="mt-2 text-xl font-semibold">This page could not be found</h1>
      <p className="mt-2 max-w-md text-sm text-navy-300">
        The address may be mistyped, or the page may have moved.
      </p>
      <Link to="/dashboard" className="btn-primary mt-8">
        Go to dashboard
      </Link>
    </div>
  );
}