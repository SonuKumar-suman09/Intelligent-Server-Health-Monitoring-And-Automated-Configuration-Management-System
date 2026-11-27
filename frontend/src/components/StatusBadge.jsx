export default function StatusBadge({ status, label }) {
  const normalized = String(status || "unknown").toLowerCase();
  const styles = {
    ok: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
    healthy: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
    connected: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
    running: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
    up: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
    passed: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
    verified: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
    approved: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
    warning: "bg-amber-500/15 text-amber-300 border-amber-500/30",
    auth_required: "bg-amber-500/15 text-amber-300 border-amber-500/30",
    pending: "bg-amber-500/15 text-amber-300 border-amber-500/30",
    unverified: "bg-amber-500/15 text-amber-300 border-amber-500/30",
    critical: "bg-rose-500/15 text-rose-300 border-rose-500/30",
    failed: "bg-rose-500/15 text-rose-300 border-rose-500/30",
    blocked: "bg-rose-500/15 text-rose-300 border-rose-500/30",
    rejected: "bg-rose-500/15 text-rose-300 border-rose-500/30",
    error: "bg-rose-500/15 text-rose-300 border-rose-500/30",
    skipped: "bg-slate-700/50 text-slate-300 border-slate-600",
    not_connected: "bg-slate-700/50 text-slate-300 border-slate-600",
    sample: "bg-cyan-500/15 text-cyan-300 border-cyan-500/30"
  };

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${
        styles[normalized] || "bg-slate-800 text-slate-300 border-slate-700"
      }`}
    >
      {label || status}
    </span>
  );
}
