const LEVELS = {
  lower: {
    label: "Lower Risk",
    badge: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    number: "text-emerald-600",
  },
  moderate: {
    label: "Moderate Risk",
    badge: "bg-amber-50 text-amber-700 ring-amber-200",
    number: "text-amber-600",
  },
  high: {
    label: "High Risk",
    badge: "bg-orange-50 text-orange-700 ring-orange-200",
    number: "text-orange-600",
  },
  very_high: {
    label: "Very High Risk",
    badge: "bg-red-50 text-red-700 ring-red-200",
    number: "text-red-600",
  },
};

export function RiskBadge({ level, label }) {
  const style = LEVELS[level] || LEVELS.lower;
  return (
    <span
      className={`inline-flex items-center rounded-full px-3 py-1 text-sm font-semibold ring-1 ring-inset ${style.badge}`}
    >
      {label || style.label}
    </span>
  );
}

export default function RiskScore({ score, level, label }) {
  const style = LEVELS[level] || LEVELS.lower;
  const position = Math.max(0, Math.min(100, score));

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <p>
          <span className={`text-6xl font-bold leading-none ${style.number}`}>{score}</span>
          <span className="ml-1 text-lg text-navy-400">/ 100</span>
        </p>
        <RiskBadge level={level} label={label} />
      </div>

      {/* The scale matches the four risk levels: 0-29, 30-59, 60-79, 80-100 */}
      <div
        className="relative mt-5 flex h-2.5 overflow-visible rounded-full"
        role="img"
        aria-label={`Heuristic risk score ${score} out of 100: ${label || style.label}`}
      >
        <div className="h-full w-[30%] rounded-l-full bg-emerald-200" />
        <div className="h-full w-[30%] bg-amber-200" />
        <div className="h-full w-[20%] bg-orange-200" />
        <div className="h-full w-[20%] rounded-r-full bg-red-200" />
        <span
          className="absolute -top-1.5 h-5 w-1.5 -translate-x-1/2 rounded-full bg-navy-900 ring-2 ring-white"
          style={{ left: `${position}%` }}
          aria-hidden="true"
        />
      </div>
      <p className="mt-3 text-xs text-navy-400">
        0&ndash;29 Lower &middot; 30&ndash;59 Moderate &middot; 60&ndash;79 High &middot; 80&ndash;100 Very high
      </p>
    </div>
  );
}