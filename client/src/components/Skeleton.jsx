// Reusable loading skeletons and empty state cards matching the MediCare Hub design.

export function CardSkeleton({ lines = 3, className = "" }) {
  return (
    <div
      aria-hidden="true"
      className={`bg-white rounded-3xl p-6 shadow-sm border border-black/5 space-y-3 ${className}`}
    >
      <div className="skeleton h-5 w-1/3 rounded-full" />
      {Array.from({ length: lines }).map((_, i) => (
        <div
          key={i}
          className={`skeleton h-3.5 rounded-full ${i === lines - 1 ? "w-2/3" : "w-full"}`}
        />
      ))}
    </div>
  );
}

export function EmptyState({ title, description, action }) {
  return (
    <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 px-5 py-7 text-center">
      <p className="text-sm font-semibold text-slate-800">{title}</p>
      {description && <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
