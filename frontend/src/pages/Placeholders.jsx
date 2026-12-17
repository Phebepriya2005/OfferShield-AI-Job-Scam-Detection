import { Construction } from "lucide-react";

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