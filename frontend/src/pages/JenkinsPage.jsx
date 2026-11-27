import { useCallback, useEffect, useState } from "react";
import { GitBranch, Play, RefreshCw, Terminal } from "lucide-react";
import { apiClient } from "../api/client";
import OperatorAuthBanner, { OPERATOR_TOKEN_KEY } from "../components/OperatorAuthBanner";
import StatusBadge from "../components/StatusBadge";

export default function JenkinsPage() {
  const [jenkins, setJenkins] = useState(null);
  const [consoleData, setConsoleData] = useState(null);
  const [loadedAt, setLoadedAt] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const loadJenkins = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await apiClient.getJenkinsOverview();
      setJenkins(res);
      setLoadedAt(new Date().toISOString());
    } catch (err) {
      setError(err.message || "Failed to load Jenkins overview");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadJenkins();
  }, [loadJenkins]);

  const handleInspectBuild = async (jobName, buildNum) => {
    setError("");
    try {
      const res = await apiClient.getJenkinsConsole(jobName, buildNum);
      setConsoleData(res);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleTrigger = async (jobName) => {
    const token = sessionStorage.getItem(OPERATOR_TOKEN_KEY) || "";
    if (!token) {
      setError("Unlock operator session above before triggering builds.");
      return;
    }
    if (!window.confirm(`Confirm triggering parameterized validation build on '${jobName}'?`)) {
      return;
    }
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const res = await apiClient.triggerJenkinsBuild(jobName, token);
      setMessage(res.message);
      await loadJenkins();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const data = jenkins?.data || {};
  const primary = data.primary_job;
  const builds = primary?.builds || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-100">Jenkins CI/CD</h1>
          <p className="text-xs text-slate-400">
            Source: Windows Jenkins Service ({data.url || "http://127.0.0.1:8080"}) · {jenkins?.message || "Checking..."}
            {loadedAt ? ` · Updated ${new Date(loadedAt).toLocaleTimeString()}` : ""}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <StatusBadge status={jenkins?.status || "not_connected"} />
          <button
            type="button"
            onClick={loadJenkins}
            disabled={loading}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 border border-slate-700"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </div>

      <OperatorAuthBanner actionLabel="Jenkins parameterized build trigger" />

      {error && (
        <div className="p-3 rounded-lg bg-rose-500/15 border border-rose-500/30 text-sm text-rose-200">
          {error}
        </div>
      )}
      {message && (
        <div className="p-3 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-sm text-emerald-200">
          {message}
        </div>
      )}

      {/* Jobs Inventory */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {(data.jobs || []).map((job) => (
          <div key={job.name} className="bg-panel border border-panelBorder rounded-xl p-4 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <GitBranch className="w-4 h-4 text-cyan-400" />
              <div>
                <p className="font-medium text-sm text-slate-100">{job.name}</p>
                <p className="text-[11px] font-mono text-slate-400">State: {job.color || "—"}</p>
              </div>
            </div>
            {job.name === "Devops-Project-CI" && (
              <button
                type="button"
                disabled={busy}
                onClick={() => handleTrigger(job.name)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-cyan-600 hover:bg-cyan-500 text-xs font-medium text-white"
              >
                <Play className="w-3 h-3" /> Build
              </button>
            )}
          </div>
        ))}
      </div>

      {/* Build History */}
      {primary && (
        <div className="bg-panel border border-panelBorder rounded-xl overflow-x-auto">
          <div className="p-4 border-b border-panelBorder flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-100">
              {primary.name} — Build History
            </h2>
            <span className="text-xs text-slate-400">Click Inspect to view stages &amp; console output</span>
          </div>
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-900/70 uppercase text-slate-400 border-b border-panelBorder">
              <tr>
                <th className="px-4 py-2.5">Build #</th>
                <th className="px-4 py-2.5">Result</th>
                <th className="px-4 py-2.5">Duration</th>
                <th className="px-4 py-2.5">Started</th>
                <th className="px-4 py-2.5">Cause</th>
                <th className="px-4 py-2.5 text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-panelBorder">
              {builds.map((b) => (
                <tr key={b.number} className="hover:bg-slate-800/40">
                  <td className="px-4 py-2.5 font-mono font-medium text-slate-100">#{b.number}</td>
                  <td className="px-4 py-2.5">
                    <StatusBadge
                      status={b.result === "SUCCESS" ? "ok" : b.result === "FAILURE" ? "failed" : "pending"}
                      label={b.result || "UNKNOWN"}
                    />
                  </td>
                  <td className="px-4 py-2.5 text-slate-300">{Math.round((b.duration_ms || 0) / 1000)}s</td>
                  <td className="px-4 py-2.5 text-slate-400">
                    {b.timestamp ? new Date(b.timestamp).toLocaleString() : "—"}
                  </td>
                  <td className="px-4 py-2.5 text-slate-300">{(b.causes || []).join("; ") || "—"}</td>
                  <td className="px-4 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => handleInspectBuild(primary.name, b.number)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-slate-700"
                    >
                      <Terminal className="w-3 h-3" /> Console
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {consoleData && (
        <div className="bg-panel border border-cyan-500/30 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-100">
              {consoleData.job_name} #{consoleData.build_number} — Stages &amp; Console
            </h3>
            <button
              type="button"
              onClick={() => setConsoleData(null)}
              className="px-2.5 py-1 rounded bg-slate-800 text-xs text-slate-300"
            >
              Close
            </button>
          </div>
          {consoleData.stages?.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {consoleData.stages.map((st) => (
                <div key={st.id} className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800 text-xs flex items-center gap-2">
                  <span className="text-slate-200">{st.name}</span>
                  <StatusBadge status={st.status === "SUCCESS" ? "ok" : "failed"} label={st.status} />
                </div>
              ))}
            </div>
          )}
          <pre className="p-3 rounded-lg bg-[#070b14] border border-slate-800 text-[11px] font-mono text-slate-300 max-h-72 overflow-y-auto whitespace-pre-wrap">
            {consoleData.console_text}
          </pre>
        </div>
      )}
    </div>
  );
}
