import { CircleCheck, CircleHelp, CircleX, Clock, Flag, Info, TriangleAlert } from "lucide-react";

const CHIP = "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset";

const REPORT_STATUSES = {
  pending: { label: "Pending review", style: "bg-amber-50 text-amber-700 ring-amber-200", icon: Clock },
  approved: { label: "Approved", style: "bg-emerald-50 text-emerald-700 ring-emerald-200", icon: CircleCheck },
  rejected: { label: "Rejected", style: "bg-red-50 text-red-700 ring-red-200", icon: CircleX },
  flagged: { label: "Flagged", style: "bg-orange-50 text-orange-700 ring-orange-200", icon: Flag },
};

const CHECK_STATUSES = {
  verified: { style: "bg-emerald-50 text-emerald-700 ring-emerald-200", icon: CircleCheck },
  unavailable: { style: "bg-slate-100 text-slate-600 ring-slate-200", icon: CircleHelp },
  unverified: { style: "bg-amber-50 text-amber-700 ring-amber-200", icon: TriangleAlert },
};

export function ReportStatusChip({ status, label }) {
  const config = REPORT_STATUSES[status] || REPORT_STATUSES.pending;
  const Icon = config.icon;
  return (
    <span className={`${CHIP} ${config.style}`}>
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      {label || config.label}
    </span>
  );
}

export function CheckStatusChip({ status, label }) {
  const config = CHECK_STATUSES[status] || CHECK_STATUSES.unverified;
  const Icon = config.icon;
  return (
    <span className={`${CHIP} ${config.style}`}>
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      {label}
    </span>
  );
}

export function UnverifiedChip() {
  return (
    <span className={`${CHIP} bg-slate-100 text-slate-600 ring-slate-200`}>
      <Info className="h-3.5 w-3.5" aria-hidden="true" />
      Unverified user report
    </span>
  );
}