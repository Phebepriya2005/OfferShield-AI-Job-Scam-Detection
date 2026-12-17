import { ShieldCheck } from "lucide-react";

export default function Logo({ dark = false, className = "" }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-600 text-white">
        <ShieldCheck className="h-5 w-5" aria-hidden="true" />
      </span>
      <span className={`text-lg font-bold tracking-tight ${dark ? "text-white" : "text-navy-900"}`}>
        OfferShield
      </span>
    </span>
  );
}