import { CircleAlert, CircleCheck, Info } from "lucide-react";

const VARIANTS = {
  error: {
    icon: CircleAlert,
    box: "border-red-200 bg-red-50 text-red-800",
    role: "alert",
  },
  success: {
    icon: CircleCheck,
    box: "border-emerald-200 bg-emerald-50 text-emerald-800",
    role: "status",
  },
  info: {
    icon: Info,
    box: "border-brand-200 bg-brand-50 text-brand-900",
    role: "status",
  },
};

export default function Alert({ variant = "info", children, className = "" }) {
  if (!children) return null;
  const { icon: Icon, box, role } = VARIANTS[variant];
  return (
    <div role={role} className={`flex gap-3 rounded-lg border p-3 text-sm ${box} ${className}`}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <div>{children}</div>
    </div>
  );
}