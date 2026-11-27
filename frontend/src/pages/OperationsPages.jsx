import { useCallback, useEffect, useState } from "react";
import { Lightbulb, RefreshCw, ShieldCheck } from "lucide-react";
import { apiClient } from "../api/client";
import StatusBadge from "../components/StatusBadge";

export function LogsAuditPage({ activities: initialActivities = [] }) {
  const [activities, setActivities] = useState(initialActivities);
  const [techFilter, setTechFilter] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);

  const loadAudit = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient.getActivities(50, {
        ...(techFilter ? { technology: techFilter } : {}),
        ...(search ? { search } : {})
      });
      setActivities(res.activities || []);
    } finally {
      setLoading(false);
    }
  }, [techFilter, search]);

  useEffect(() => {
    loadAudit();
  }, [loadAudit]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-100">Logs &amp; Audit Trail</h1>
          <p className="text-xs text-slate-400">
            Searchable ExecutionRecord audit store (secrets automatically redacted)
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={techFilter}
            onChange={(e) => setTechFilter(e.target.value)}
            className="px-2.5 py-1.5 text-xs rounded-lg bg-slate-900 border border-slate-700 text-slate-200"
          >
            <option value="">All Technologies</option>
            <option value="puppet">Puppet</option>
            <option value="docker">Docker</option>
            <option value="terraform">Terraform</option>
            <option value="nagios">Nagios</option>
          </select>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search action_id, operation, node..."
            className="px-3 py-1.5 text-xs rounded-lg bg-slate-900 border border-slate-700 text-slate-100"
          />
          <button
            type="button"
            onClick={loadAudit}
            className="px-3 py-1.5 rounded-lg bg-slate-800 text-xs text-slate-200 border border-slate-700"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      <div className="bg-panel border border-panelBorder rounded-xl overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-900/70 uppercase text-slate-400 border-b border-panelBorder">
            <tr>
              <th className="px-4 py-3">Action ID / Time</th>
              <th className="px-4 py-3">Actor / Tech</th>
              <th className="px-4 py-3">Operation &amp; Target</th>
              <th className="px-4 py-3">Approval</th>
              <th className="px-4 py-3">Exit</th>
              <th className="px-4 py-3">Verification</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-panelBorder">
            {activities.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                  No audit records match the current filter.
                </td>
              </tr>
            ) : (
              activities.map((a) => (
                <tr key={a.action_id} className="hover:bg-slate-800/40">
                  <td className="px-4 py-2.5">
                    <p className="font-mono text-cyan-300">{a.action_id.slice(0, 12)}...</p>
                    <p className="text-[11px] text-slate-500">
                      {a.started_at ? new Date(a.started_at).toLocaleString() : "—"}
                    </p>
                  </td>
                  <td className="px-4 py-2.5">
                    <p className="font-medium text-slate-200">{a.requested_by}</p>
                    <p className="text-[11px] uppercase text-slate-400">{a.technology}</p>
                  </td>
                  <td className="px-4 py-2.5">
                    <p className="text-slate-100">{a.operation}</p>
                    <p className="text-[11px] text-slate-400">{a.target_resource}</p>
                  </td>
                  <td className="px-4 py-2.5"><StatusBadge status={a.approval_status} /></td>
                  <td className="px-4 py-2.5 font-mono">{a.exit_code ?? "—"}</td>
                  <td className="px-4 py-2.5"><StatusBadge status={a.verification_result} /></td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function RecommendationsPage() {
  const [recs, setRecs] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiClient
      .getRecommendations()
      .then((res) => setRecs(res.recommendations || []))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-slate-100">Operational Recommendations</h1>
        <p className="text-xs text-slate-400">
          Evidence-backed suggestions derived from live Nagios, Terraform, and Puppet state (never auto-applied)
        </p>
      </div>

      {loading ? (
        <div className="bg-panel border border-panelBorder rounded-xl p-6 text-sm text-slate-400">
          Analyzing live telemetry...
        </div>
      ) : (
        <div className="space-y-3">
          {recs.map((r) => (
            <div key={r.id} className="bg-panel border border-panelBorder rounded-xl p-4 space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Lightbulb className="w-4 h-4 text-amber-400" />
                  <h2 className="text-sm font-semibold text-slate-100">Affected: {r.affected_node}</h2>
                </div>
                <StatusBadge
                  status={r.risk_level === "medium" ? "warning" : "ok"}
                  label={`Risk: ${r.risk_level}`}
                />
              </div>
              <p className="text-xs font-mono text-cyan-300 bg-slate-900/80 p-2 rounded">
                Evidence: {r.evidence}
              </p>
              <p className="text-xs text-slate-300"><span className="text-slate-400">Why:</span> {r.reason}</p>
              <p className="text-xs text-slate-200"><span className="text-slate-400">Suggested Action:</span> {r.suggested_action}</p>
              <p className="text-xs text-emerald-300"><span className="text-slate-400">Expected Impact:</span> {r.expected_impact}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function SettingsPage() {
  const [settings, setSettings] = useState(null);

  useEffect(() => {
    apiClient.getSettings().then(setSettings).catch(() => {});
  }, []);

  const creds = settings?.credentials || {};
  const policies = settings?.approval_policies || {};
  const budget = settings?.resource_budget || {};
  const thresholds = settings?.monitoring_thresholds || {};

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-100">System Configuration &amp; Guardrails</h1>
        <p className="text-xs text-slate-400">
          Integration connectivity, masked credential status, approval gates, and resource budget
        </p>
      </div>

      {/* Integration Partner Cards (inspired by DeepOps Mission Control) */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {Object.values(settings?.integrations || {}).map((item) => (
          <div key={item.name} className="bg-panel border border-panelBorder rounded-xl p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold capitalize text-sm text-slate-100">{item.name}</span>
              <StatusBadge status={item.status} />
            </div>
            <p className="text-xs text-slate-400">{item.message}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-panel border border-panelBorder rounded-xl p-4 space-y-2 text-xs">
          <h2 className="text-sm font-semibold text-slate-100 flex items-center gap-2 mb-2">
            <ShieldCheck className="w-4 h-4 text-emerald-400" /> Masked Credentials &amp; Approval Policies
          </h2>
          <p>Jenkins Username: <span className="font-mono text-cyan-300">{creds.jenkins_username_configured ? "CONFIGURED (MASKED)" : "NOT SET"}</span></p>
          <p>Jenkins API Token: <span className="font-mono text-cyan-300">{creds.jenkins_api_token_configured ? "CONFIGURED (MASKED)" : "NOT SET"}</span></p>
          <p>Operator API Token: <span className="font-mono text-cyan-300">{creds.operator_api_token_configured ? "CONFIGURED (MASKED)" : "NOT SET"}</span></p>
          <p className="pt-2">Software Deployment Approval: <span className="text-emerald-300">{String(policies.require_approval_for_software_deployments)}</span></p>
          <p>External Container Deletion Allowed: <span className="text-rose-300">{String(policies.allow_external_container_deletion)}</span></p>
        </div>

        <div className="bg-panel border border-panelBorder rounded-xl p-4 space-y-2 text-xs">
          <h2 className="text-sm font-semibold text-slate-100 mb-2">Resource Budget &amp; Monitoring Thresholds</h2>
          <p>Database Backend: <span className="font-mono text-cyan-300">{settings?.database_backend || "sqlite"}</span> (PostgreSQL-ready)</p>
          <p>Docker Desktop RAM Budget: <span className="font-mono">{budget.docker_desktop_memory_gib ?? 7.61} GiB</span></p>
          <p>Puppet Agent Autostart: <span className="font-mono">{String(budget.puppet_agent_autostart ?? false)}</span></p>
          <p>CPU Cgroup Warn / Crit: <span className="font-mono">{thresholds.cpu_cgroup_warning_pct ?? 80}% / {thresholds.cpu_cgroup_critical_pct ?? 90}%</span></p>
          <p>Throttled Periods Warn / Crit: <span className="font-mono">{thresholds.throttled_periods_warning_pct ?? 25}% / {thresholds.throttled_periods_critical_pct ?? 50}%</span></p>
        </div>
      </div>
    </div>
  );
}
