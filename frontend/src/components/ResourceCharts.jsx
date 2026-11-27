import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";

export default function ResourceCharts({ metrics = [], nagiosStatus }) {
  const hasRealData = metrics.some(
    (m) => m.cpu_pct !== null || m.memory_pct !== null || m.disk_pct !== null
  );

  return (
    <div className="bg-panel border border-panelBorder rounded-xl p-4">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-100">
            Per-Node CPU, Memory &amp; Disk Utilization (%)
          </h2>
          <p className="text-xs text-slate-400">
            Live cgroup v2 &amp; NRPE telemetry parsed from Nagios status.dat
          </p>
        </div>
        <span className="text-xs px-2 py-1 rounded bg-slate-800 text-slate-300">
          Nagios: {nagiosStatus || "unknown"}
        </span>
      </div>

      {!hasRealData ? (
        <div className="h-64 flex items-center justify-center border border-dashed border-slate-700 rounded-lg text-sm text-slate-400">
          No live telemetry available (Nagios integration is {nagiosStatus || "not_connected"}).
        </div>
      ) : (
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={metrics} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" />
              <XAxis dataKey="name" stroke="#94a3b8" fontSize={12} />
              <YAxis stroke="#94a3b8" fontSize={12} domain={[0, 100]} />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#0f172a",
                  borderColor: "#334155",
                  color: "#f8fafc"
                }}
              />
              <Legend />
              <Bar dataKey="cpu_pct" name="CPU (Cgroup %)" fill="#22d3ee" radius={[4, 4, 0, 0]} />
              <Bar dataKey="memory_pct" name="Memory (Cgroup %)" fill="#34d399" radius={[4, 4, 0, 0]} />
              <Bar dataKey="disk_pct" name="Disk (%)" fill="#fbbf24" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
