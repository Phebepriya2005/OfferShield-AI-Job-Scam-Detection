import { LoaderCircle } from "lucide-react";

export default function Spinner({ className = "h-5 w-5", label = "Loading" }) {
  return (
    <span role="status" className="inline-flex items-center">
      <LoaderCircle className={`animate-spin ${className}`} aria-hidden="true" />
      <span className="sr-only">{label}</span>
    </span>
  );
}

/** Full-screen loader, used while the app checks a saved login. */
export function PageLoader() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 text-brand-600">
      <Spinner className="h-8 w-8" label="Loading OfferShield" />
    </div>
  );
}

/** Loader for the content area, shown while a page's code is downloaded. */
export function ContentLoader() {
  return (
    <div className="flex justify-center py-20 text-brand-600">
      <Spinner className="h-8 w-8" label="Loading page" />
    </div>
  );
}