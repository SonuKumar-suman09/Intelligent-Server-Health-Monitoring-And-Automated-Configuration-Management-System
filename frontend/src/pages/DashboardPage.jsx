import { Activity, AlertTriangle, Box, RefreshCw, Server, ShieldCheck } from "lucide-react";
import ResourceCharts from "../components/ResourceCharts";
import ServerTable from "../components/ServerTable";
import StatCard from "../components/StatCard";
import StatusBadge from "../components/StatusBadge";

const WORKFLOW_STEPS = [
  { step: "1. Request", detail: "Validate action & target resource" },
  { step: "2. Approval", detail: "Explicit operator gate for state changes" },
  { step: "3. Execute", detail: "Restricted backend service (no shell)" },
  { step: "4. Verify", detail: "Independent post-execution health check" },
  { step: "5. Audit", detail: "Persist ExecutionRecord to SQLite/PG" }
];

export default function DashboardPage({
  overview,
  servers,
  activities,
  search,
  onSearchChange,
  roleFilter,
  onRoleFilterChange,
  statusFilter,
  onStatusFilterChange,
  loading,
  error,
  onRefresh
}) {
  const kpis = overview?.kpis || {};
  const integrations = overview?.integrations || {};
  const alerts = overview?.alerts || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-100">Command Center Dashboard</h1>
          <p className="text-xs text-slate-400">
            Live read-only infrastructure telemetry &amp; audit control plane
          </p>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 border border-slate-700 disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh Telemetry
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-rose-500/15 border border-rose-500/30 text-sm text-rose-200">
          Failed to load backend data: {error}
        </div>
      )}

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          title="Total Managed Servers"
          value={kpis.total_managed_servers ?? "—"}
          subtitle="node-01 (Compose) + node-02..10 (Terraform)"
          icon={Server}
          accent="text-cyan-400"
        />
        <StatCard
          title="Running Containers"
          value={`${kpis.running_containers ?? "—"} / ${kpis.total_containers ?? "—"}`}
          subtitle="10 managed nodes + Puppet + Nagios"
          icon={Box}
          accent="text-emerald-400"
        />
        <StatCard
          title="Healthy Nodes"
          value={kpis.healthy_nodes ?? "—"}
          subtitle="Docker HEALTHCHECK passing"
          icon={ShieldCheck}
          accent="text-emerald-400"
        />
        <StatCard
          title="Warning / Critical Alerts"
          value={`${kpis.warning_alerts ?? 0} / ${kpis.critical_alerts ?? 0}`}
          subtitle={`${kpis.nagios_services_ok ?? 0} of ${kpis.nagios_services_total ?? 0} Nagios services OK`}
          icon={AlertTriangle}
          accent="text-amber-400"
        />
      </div>

      {/* Charts + Infrastructure Status */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2">
          <ResourceCharts
            metrics={overview?.chart_metrics || []}
            nagiosStatus={integrations?.nagios?.status}
          />
        </div>

        <div className="bg-panel border border-panelBorder rounded-xl p-4 flex flex-col justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">Infrastructure Status</h2>
            <p className="text-xs text-slate-400 mb-4">Live integration connectivity</p>
            <div className="space-y-2.5">
              {Object.values(integrations).map((item) => (
                <div
                  key={item.name}
                  className="flex items-center justify-between p-2.5 rounded-lg bg-slate-900/60 border border-slate-800"
                >
                  <div>
                    <p className="text-sm font-medium capitalize text-slate-200">{item.name}</p>
                    <p className="text-[11px] text-slate-400 truncate max-w-[190px]">{item.message}</p>
                  </div>
                  <StatusBadge status={item.status} />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Server Inventory Table */}
      <ServerTable
        servers={servers}
        search={search}
        onSearchChange={onSearchChange}
        roleFilter={roleFilter}
        onRoleFilterChange={onRoleFilterChange}
        statusFilter={statusFilter}
        onStatusFilterChange={onStatusFilterChange}
        loading={loading}
      />

      {/* Recent Activities & Verification Workflow */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-panel border border-panelBorder rounded-xl p-4">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-100">Recent Activities (Audit DB)</h2>
              <p className="text-xs text-slate-400">Persisted ExecutionRecord history</p>
            </div>
            <Activity className="w-4 h-4 text-cyan-400" />
          </div>
          {activities.length === 0 ? (
            <div className="p-4 rounded-lg border border-dashed border-slate-700 text-xs text-slate-400">
              No execution records persisted yet. Phase 1 operates in strict read-only inspection mode.
            </div>
          ) : (
            <div className="space-y-2">
              {activities.slice(0, 5).map((act) => (
                <div
                  key={act.action_id}
                  className="p-2.5 rounded-lg bg-slate-900/60 border border-slate-800 flex items-center justify-between text-xs"
                >
                  <div>
                    <p className="font-medium text-slate-200">
                      {act.technology}: {act.operation}
                    </p>
                    <p className="text-slate-400">Target: {act.target_resource}</p>
                  </div>
                  <StatusBadge status={act.verification_result} />
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-panel border border-panelBorder rounded-xl p-4">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-100">
                Action Execution &amp; Verification Workflow
              </h2>
              <p className="text-xs text-slate-400">Phase 2 gated execution architecture</p>
            </div>
            <StatusBadge status="sample" label="Read-Only in Phase 1" />
          </div>
          <div className="space-y-2">
            {WORKFLOW_STEPS.map((s) => (
              <div
                key={s.step}
                className="flex items-center justify-between p-2.5 rounded-lg bg-slate-900/60 border border-slate-800 text-xs"
              >
                <span className="font-medium text-cyan-300">{s.step}</span>
                <span className="text-slate-400">{s.detail}</span>
              </div>
            ))}
          </div>
          {alerts.length > 0 && (
            <p className="mt-3 text-xs text-amber-300">
              Active Nagios alerts detected ({alerts.length}): inspect Nagios Monitoring or Recommendations.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
