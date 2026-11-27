import { useCallback, useEffect, useState } from "react";
import { Activity, RefreshCw } from "lucide-react";
import { apiClient } from "../api/client";
import ResourceCharts from "../components/ResourceCharts";
import StatusBadge from "../components/StatusBadge";

const TABS = [
  "Overview",
  "Hosts",
  "Services",
  "Host Groups",
  "Service Groups",
  "Alerts",
  "History",
  "Performance"
];

function formatDuration(sec) {
  if (sec === null || sec === undefined) return "—";
  if (sec < 60) return `${sec}s`;
  if (sec < 3600) return `${Math.floor(sec / 60)}m ${sec % 60}s`;
  return `${Math.floor(sec / 3600)}h ${Math.floor((sec % 3600) / 60)}m`;
}

export default function NagiosPage({ overview }) {
  const [nagios, setNagios] = useState(null);
  const [tab, setTab] = useState("Overview");
  const [selectedDetail, setSelectedDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadNagios = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await apiClient.getNagiosOverview();
      setNagios(res.data || {});
    } catch (err) {
      setError(err.message || "Failed to load Nagios status");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadNagios();
  }, [loadNagios]);

  const hosts = nagios?.hosts || [];
  const services = nagios?.services || [];
  const alerts = nagios?.alerts || [];
  const hostgroups = nagios?.hostgroups || [];
  const servicegroups = nagios?.servicegroups || [];
  const history = nagios?.history || [];
  const hostSummary = nagios?.summary?.hosts || {};
  const svcSummary = nagios?.summary?.services || {};

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-100">Nagios Monitoring Center</h1>
          <p className="text-xs text-slate-400">
            Nagios Core 4.5.2 · Source of truth: <span className="font-mono text-cyan-300">/opt/nagios/var/status.dat</span> &amp; <span className="font-mono text-cyan-300">nagios.log</span>
          </p>
        </div>
        <button
          type="button"
          onClick={loadNagios}
          disabled={loading}
          className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 border border-slate-700"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh Nagios
        </button>
      </div>

      {/* 8 Nagios Core Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-panelBorder pb-3">
        {TABS.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${
              tab === t
                ? "bg-cyan-500/15 text-cyan-300 border-cyan-500/40"
                : "bg-panel text-slate-400 border-panelBorder hover:text-slate-200"
            }`}
          >
            {t}
            {t === "Alerts" && alerts.length > 0 ? ` (${alerts.length})` : ""}
          </button>
        ))}
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-rose-500/15 border border-rose-500/30 text-sm text-rose-200">
          {error}
        </div>
      )}

      {/* Overview Tab */}
      {tab === "Overview" && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            <div className="bg-panel border border-panelBorder rounded-xl p-3.5">
              <p className="text-xs text-slate-400">Hosts UP</p>
              <p className="text-2xl font-semibold text-emerald-400 mt-1">
                {hostSummary.up ?? 0} / {hostSummary.total ?? 0}
              </p>
            </div>
            <div className="bg-panel border border-panelBorder rounded-xl p-3.5">
              <p className="text-xs text-slate-400">Services Total</p>
              <p className="text-2xl font-semibold text-slate-100 mt-1">{svcSummary.total ?? 0}</p>
            </div>
            <div className="bg-panel border border-panelBorder rounded-xl p-3.5">
              <p className="text-xs text-slate-400">OK</p>
              <p className="text-2xl font-semibold text-emerald-400 mt-1">{svcSummary.ok ?? 0}</p>
            </div>
            <div className="bg-panel border border-panelBorder rounded-xl p-3.5">
              <p className="text-xs text-slate-400">Warning</p>
              <p className="text-2xl font-semibold text-amber-400 mt-1">{svcSummary.warning ?? 0}</p>
            </div>
            <div className="bg-panel border border-panelBorder rounded-xl p-3.5">
              <p className="text-xs text-slate-400">Critical</p>
              <p className="text-2xl font-semibold text-rose-400 mt-1">{svcSummary.critical ?? 0}</p>
            </div>
          </div>

          <div className="bg-panel border border-panelBorder rounded-xl p-4">
            <h2 className="text-sm font-semibold text-slate-100 mb-3 flex items-center gap-2">
              <Activity className="w-4 h-4 text-emerald-400" /> Host Matrix
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2.5">
              {hosts.map((h) => (
                <button
                  key={h.host_name}
                  type="button"
                  onClick={() => setSelectedDetail({ type: "host", item: h })}
                  className="p-3 rounded-lg bg-slate-900/70 hover:bg-slate-900 border border-slate-800 text-left"
                >
                  <p className="font-medium text-xs text-slate-100 truncate">{h.host_name}</p>
                  <div className="mt-1.5">
                    <StatusBadge status={h.state === 0 ? "up" : "critical"} label={h.state_label} />
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Hosts Tab */}
      {tab === "Hosts" && (
        <div className="bg-panel border border-panelBorder rounded-xl overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-900/70 uppercase text-slate-400 border-b border-panelBorder">
              <tr>
                <th className="px-4 py-3">Host</th>
                <th className="px-4 py-3">State</th>
                <th className="px-4 py-3">Attempt</th>
                <th className="px-4 py-3">Duration</th>
                <th className="px-4 py-3">Last Check</th>
                <th className="px-4 py-3">Plugin Output</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-panelBorder">
              {hosts.map((h) => (
                <tr
                  key={h.host_name}
                  onClick={() => setSelectedDetail({ type: "host", item: h })}
                  className="hover:bg-slate-800/40 cursor-pointer"
                >
                  <td className="px-4 py-2.5 font-medium text-slate-100">{h.host_name}</td>
                  <td className="px-4 py-2.5">
                    <StatusBadge status={h.state === 0 ? "up" : "critical"} label={h.state_label} />
                  </td>
                  <td className="px-4 py-2.5 font-mono text-slate-300">{h.attempt}</td>
                  <td className="px-4 py-2.5 text-slate-400">{formatDuration(h.state_duration_sec)}</td>
                  <td className="px-4 py-2.5 text-slate-400">
                    {h.last_check ? new Date(h.last_check).toLocaleTimeString() : "—"}
                  </td>
                  <td className="px-4 py-2.5 text-slate-300 truncate max-w-md">{h.output}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Services / Alerts Tabs */}
      {(tab === "Services" || tab === "Alerts") && (
        <div className="bg-panel border border-panelBorder rounded-xl overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-900/70 uppercase text-slate-400 border-b border-panelBorder">
              <tr>
                <th className="px-4 py-3">Host</th>
                <th className="px-4 py-3">Service</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Attempt</th>
                <th className="px-4 py-3">Duration</th>
                <th className="px-4 py-3">Plugin Output</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-panelBorder">
              {(tab === "Alerts" ? alerts : services).map((s, idx) => (
                <tr
                  key={`${s.host_name}-${s.service_description}-${idx}`}
                  onClick={() => setSelectedDetail({ type: "service", item: s })}
                  className="hover:bg-slate-800/40 cursor-pointer"
                >
                  <td className="px-4 py-2.5 font-medium text-slate-100">{s.host_name}</td>
                  <td className="px-4 py-2.5 text-cyan-300">{s.service_description}</td>
                  <td className="px-4 py-2.5">
                    <StatusBadge
                      status={s.state === 0 ? "ok" : s.state === 1 ? "warning" : "critical"}
                      label={s.state_label}
                    />
                  </td>
                  <td className="px-4 py-2.5 font-mono text-slate-300">{s.attempt}</td>
                  <td className="px-4 py-2.5 text-slate-400">{formatDuration(s.state_duration_sec)}</td>
                  <td className="px-4 py-2.5 text-slate-300 truncate max-w-md">{s.output}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Host Groups */}
      {tab === "Host Groups" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {hostgroups.map((hg) => (
            <div key={hg.name} className="bg-panel border border-panelBorder rounded-xl p-4 space-y-2">
              <p className="font-semibold text-sm text-slate-100">{hg.name}</p>
              <p className="text-xs text-slate-400">{hg.alias}</p>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {hg.members.map((m) => (
                  <span key={m} className="px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-xs text-cyan-300">
                    {m}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Service Groups */}
      {tab === "Service Groups" && (
        <div className="bg-panel border border-panelBorder rounded-xl p-4 text-xs text-slate-400">
          {servicegroups.length === 0
            ? "0 service groups defined in Nagios objects.cache (services are grouped by host and hostgroup)."
            : JSON.stringify(servicegroups)}
        </div>
      )}

      {/* History Tab */}
      {tab === "History" && (
        <div className="bg-panel border border-panelBorder rounded-xl p-4 space-y-2">
          <p className="text-xs text-slate-400 mb-2">
            Real state-change events from <span className="font-mono">/opt/nagios/var/nagios.log</span> (no fabricated history)
          </p>
          {nagios?.history_status === "unavailable" ? (
            <p className="text-xs text-amber-300">
              Historical alert log (/opt/nagios/var/nagios.log) is currently unavailable from nagios-server.
            </p>
          ) : history.length === 0 ? (
            <p className="text-xs text-slate-500">
              Log is readable; 0 HOST ALERT or SERVICE ALERT events recorded in nagios.log.
            </p>
          ) : (
            history.map((ev, i) => (
              <div key={i} className="p-2.5 rounded-lg bg-slate-900/70 border border-slate-800 text-xs">
                <span className="font-mono text-slate-400 mr-2">
                  {ev.timestamp ? new Date(ev.timestamp).toLocaleString() : "—"}
                </span>
                <span className="text-cyan-300 font-medium mr-2">[{ev.type}]</span>
                <span className="text-slate-200">{ev.detail}</span>
              </div>
            ))
          )}
        </div>
      )}

      {/* Performance Tab */}
      {tab === "Performance" && (
        <ResourceCharts
          metrics={overview?.chart_metrics || []}
          nagiosStatus="connected"
        />
      )}

      {/* Drill-down Detail Panel */}
      {selectedDetail && (
        <div className="bg-panel border border-cyan-500/30 rounded-xl p-4 space-y-2 text-xs">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-100">
              {selectedDetail.type === "host"
                ? `Host Detail: ${selectedDetail.item.host_name}`
                : `Service Detail: ${selectedDetail.item.host_name} — ${selectedDetail.item.service_description}`}
            </h3>
            <button
              type="button"
              onClick={() => setSelectedDetail(null)}
              className="px-2.5 py-1 rounded bg-slate-800 text-slate-300"
            >
              Close
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-slate-300">
            <p><span className="text-slate-400">Check Command:</span> <span className="font-mono">{selectedDetail.item.check_command || "—"}</span></p>
            <p><span className="text-slate-400">Next Check:</span> {selectedDetail.item.next_check ? new Date(selectedDetail.item.next_check).toLocaleString() : "—"}</p>
            <p><span className="text-slate-400">Acknowledged:</span> {selectedDetail.item.acknowledged ? "Yes" : "No"}</p>
            <p><span className="text-slate-400">Scheduled Downtime Depth:</span> {selectedDetail.item.downtime_depth}</p>
          </div>
          <p className="text-slate-300"><span className="text-slate-400">Output:</span> {selectedDetail.item.output}</p>
          {selectedDetail.item.performance_data && (
            <p className="font-mono text-[11px] text-cyan-300 bg-slate-900 p-2 rounded">
              Perfdata: {selectedDetail.item.performance_data}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
