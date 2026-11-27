import { useCallback, useEffect, useMemo, useState } from "react";
import { Box, Eye, FileText, Play, RefreshCw, RotateCw, ShieldAlert, Square } from "lucide-react";
import { apiClient } from "../api/client";
import OperatorAuthBanner, { OPERATOR_TOKEN_KEY } from "../components/OperatorAuthBanner";
import StatusBadge from "../components/StatusBadge";

export default function DockerPage() {
  const [data, setData] = useState(null);
  const [tab, setTab] = useState("project"); // project | external
  const [filter, setFilter] = useState("");
  const [selectedContainer, setSelectedContainer] = useState(null);
  const [logs, setLogs] = useState("");
  const [loadedAt, setLoadedAt] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const loadContainers = useCallback(async (showExt = false) => {
    setLoading(true);
    setError("");
    try {
      const res = await apiClient.getDockerContainers(showExt);
      setData(res.data || {});
      setLoadedAt(new Date().toISOString());
    } catch (err) {
      setError(err.message || "Failed to load Docker inventory");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadContainers(tab === "external");
  }, [loadContainers, tab]);

  const activeList = useMemo(() => {
    const raw =
      tab === "external"
        ? data?.external_containers || []
        : data?.project_containers || [];
    const q = filter.trim().toLowerCase();
    if (!q) return raw;
    return raw.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.ip_address || "").toLowerCase().includes(q) ||
        (c.ownership_source || "").toLowerCase().includes(q)
    );
  }, [data, tab, filter]);

  const handleViewLogs = async (container) => {
    setSelectedContainer(container);
    setLogs("Loading logs...");
    try {
      const res = await apiClient.getContainerLogs(container.name);
      setLogs(res.logs || "(empty log output)");
    } catch (err) {
      setLogs(`Unable to load logs: ${err.message}`);
    }
  };

  const handleControl = async (container, action) => {
    const token = sessionStorage.getItem(OPERATOR_TOKEN_KEY) || "";
    if (!token) {
      setError("Unlock operator session above before controlling containers.");
      return;
    }
    if (!window.confirm(`Confirm ${action.toUpperCase()} on project container '${container.name}'?`)) {
      return;
    }
    setBusy(true);
    setError("");
    try {
      await apiClient.controlContainer(container.name, action, token);
      await loadContainers(tab === "external");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const summary = data?.summary || {};

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-100">Infrastructure / Docker</h1>
          <p className="text-xs text-slate-400">
            Source: Docker Engine (`docker inspect` + `docker stats`) · Project network <span className="font-mono text-cyan-300">devops-infra-net</span>
            {loadedAt ? ` · Updated ${new Date(loadedAt).toLocaleTimeString()}` : ""}
          </p>
        </div>
        <button
          type="button"
          onClick={() => loadContainers(tab === "external")}
          disabled={loading}
          className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 border border-slate-700"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh Docker
        </button>
      </div>

      {/* Tabs + Filter */}
      <OperatorAuthBanner actionLabel="project container start/stop/restart" />

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTab("project")}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${
              tab === "project"
                ? "bg-cyan-500/15 text-cyan-300 border-cyan-500/40"
                : "bg-panel text-slate-400 border-panelBorder hover:text-slate-200"
            }`}
          >
            Project Containers ({summary.total ?? 12})
          </button>
          <button
            type="button"
            onClick={() => setTab("external")}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${
              tab === "external"
                ? "bg-amber-500/15 text-amber-300 border-amber-500/40"
                : "bg-panel text-slate-400 border-panelBorder hover:text-slate-200"
            }`}
          >
            External / Unmanaged ({summary.external_total ?? 0})
          </button>
        </div>

        <input
          type="text"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="Filter container, IP, or owner..."
          className="px-3 py-1.5 text-xs rounded-lg bg-slate-900 border border-slate-700 text-slate-100"
        />
      </div>

      {tab === "external" && (
        <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <span>
            Diagnostic View Only: External containers belong to other Docker Desktop projects and are strictly protected from modification or deletion.
          </span>
        </div>
      )}

      {error && (
        <div className="p-3 rounded-lg bg-rose-500/15 border border-rose-500/30 text-sm text-rose-200">
          {error}
        </div>
      )}

      {/* Container Table */}
      <div className="bg-panel border border-panelBorder rounded-xl overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-900/70 uppercase text-slate-400 border-b border-panelBorder">
            <tr>
              <th className="px-4 py-3">Container</th>
              <th className="px-4 py-3">Owner</th>
              <th className="px-4 py-3">IPv4</th>
              <th className="px-4 py-3">Status / Health</th>
              <th className="px-4 py-3">Live CPU / Mem</th>
              <th className="px-4 py-3">Limits</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-panelBorder">
            {activeList.map((c) => (
              <tr key={c.id + c.name} className="hover:bg-slate-800/40">
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2">
                    <Box className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                    <div>
                      <p className="font-medium text-slate-100">{c.name}</p>
                      <p className="font-mono text-[10px] text-slate-500">{c.id} · {c.image}</p>
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3">
                  <StatusBadge
                    status={c.project_owned ? "connected" : "not_connected"}
                    label={c.ownership_source}
                  />
                </td>
                <td className="px-4 py-3 font-mono text-slate-300">{c.ip_address || "—"}</td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-1.5">
                    <StatusBadge status={c.status} />
                    {c.health !== "none" && <StatusBadge status={c.health} />}
                  </div>
                </td>
                <td className="px-4 py-3 font-mono text-slate-300">
                  {c.stats ? `${c.stats.cpu_perc} · ${c.stats.mem_usage}` : "—"}
                </td>
                <td className="px-4 py-3 text-slate-400">
                  {c.cpu_limit_cores ? `${c.cpu_limit_cores} CPU` : "—"} / {c.memory_limit_mb ? `${c.memory_limit_mb} MiB` : "—"}
                </td>
                <td className="px-4 py-3 text-right">
                  {c.project_owned ? (
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleViewLogs(c)}
                        title="Inspect Logs"
                        className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300"
                      >
                        <FileText className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleControl(c, "restart")}
                        title="Restart Container"
                        className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-cyan-300"
                      >
                        <RotateCw className="w-3.5 h-3.5" />
                      </button>
                      {c.status !== "running" ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleControl(c, "start")}
                          title="Start Container"
                          className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-emerald-300"
                        >
                          <Play className="w-3.5 h-3.5" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleControl(c, "stop")}
                          title="Stop Container"
                          className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-amber-300"
                        >
                          <Square className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                      <Eye className="w-3 h-3" /> Read-Only
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Container Details & Logs Drawer */}
      {selectedContainer && (
        <div className="bg-panel border border-cyan-500/30 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-100">
                Container Logs &amp; Details: {selectedContainer.name}
              </h2>
              <p className="text-xs text-slate-400">
                ID: {selectedContainer.id} | Network: {selectedContainer.network} ({selectedContainer.ip_address})
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedContainer(null)}
              className="px-2.5 py-1 rounded bg-slate-800 text-xs text-slate-300"
            >
              Close
            </button>
          </div>
          <pre className="p-3 rounded-lg bg-[#070b14] border border-slate-800 text-[11px] font-mono text-slate-300 max-h-64 overflow-y-auto whitespace-pre-wrap">
            {logs}
          </pre>
        </div>
      )}
    </div>
  );
}
