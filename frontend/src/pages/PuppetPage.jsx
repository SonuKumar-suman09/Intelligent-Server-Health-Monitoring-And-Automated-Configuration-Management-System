import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, FileCode2, Play, RefreshCw, ShieldCheck } from "lucide-react";
import { apiClient } from "../api/client";
import OperatorAuthBanner, { OPERATOR_TOKEN_KEY } from "../components/OperatorAuthBanner";
import StatusBadge from "../components/StatusBadge";

export default function PuppetPage() {
  const [puppet, setPuppet] = useState(null);
  const [noopOutput, setNoopOutput] = useState(null);
  const [applyResult, setApplyResult] = useState(null);
  const [loadedAt, setLoadedAt] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busyNode, setBusyNode] = useState("");
  const [error, setError] = useState("");

  const loadPuppet = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await apiClient.getPuppetOverview();
      setPuppet(res.data || {});
      setLoadedAt(new Date().toISOString());
    } catch (err) {
      setError(err.message || "Failed to load Puppet overview");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPuppet();
  }, [loadPuppet]);

  const handleNoop = async (nodeName) => {
    const token = sessionStorage.getItem(OPERATOR_TOKEN_KEY) || "";
    if (!token) {
      setError("Unlock operator session above to run Puppet --noop preview.");
      return;
    }
    setBusyNode(nodeName);
    setError("");
    try {
      const res = await apiClient.runPuppetNoop(nodeName, token);
      setNoopOutput(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyNode("");
    }
  };

  const handleApply = async (nodeName) => {
    const token = sessionStorage.getItem(OPERATOR_TOKEN_KEY) || "";
    if (!token) {
      setError("Unlock operator session above to run controlled Puppet agent apply.");
      return;
    }
    if (!window.confirm(`Approve and execute controlled Puppet agent run (--no-noop) on '${nodeName}'?`)) {
      return;
    }
    setBusyNode(nodeName);
    setError("");
    try {
      const res = await apiClient.runPuppetApply(nodeName, token);
      setApplyResult(res);
      await loadPuppet();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyNode("");
    }
  };

  const roles = puppet?.roles || {};
  const reports = puppet?.reports || {};
  const modules = puppet?.modules || [];
  const reportCount = Object.keys(reports).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-100">Puppet Configuration Center</h1>
          <p className="text-xs text-slate-400">
            Source: Puppet Server 8.7.0 (CA + YAML Reports) · autosign = false · agent autostart = false
            {loadedAt ? ` · Updated ${new Date(loadedAt).toLocaleTimeString()}` : ""}
          </p>
        </div>
        <button
          type="button"
          onClick={loadPuppet}
          disabled={loading}
          className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 border border-slate-700"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh Puppet
        </button>
      </div>

      {/* Puppet Enterprise-inspired Summary Counters */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-panel border border-panelBorder rounded-xl p-4">
          <p className="text-xs text-slate-400">Signed CA Certificates</p>
          <p className="text-2xl font-semibold text-emerald-400 mt-1">{puppet?.signed_count ?? 0}</p>
          <p className="text-[11px] text-slate-500 mt-1">10 managed nodes + puppet.infra.internal</p>
        </div>
        <div className="bg-panel border border-panelBorder rounded-xl p-4">
          <p className="text-xs text-slate-400">Controlled Mode (autostart=false)</p>
          <p className="text-2xl font-semibold text-cyan-400 mt-1">{Object.keys(roles).length}</p>
          <p className="text-[11px] text-slate-500 mt-1">Protects 7.61 GiB Docker Desktop RAM budget</p>
        </div>
        <div className="bg-panel border border-panelBorder rounded-xl p-4">
          <p className="text-xs text-slate-400">YAML Reports Captured</p>
          <p className="text-2xl font-semibold text-slate-100 mt-1">{reportCount}</p>
          <p className="text-[11px] text-slate-500 mt-1">From /opt/puppetlabs/server/data/puppetserver/reports</p>
        </div>
      </div>

      <OperatorAuthBanner actionLabel="Puppet --noop preview and controlled agent execution" />

      {error && (
        <div className="p-3 rounded-lg bg-rose-500/15 border border-rose-500/30 text-sm text-rose-200">
          {error}
        </div>
      )}

      {/* Node Inventory + Last Run Reports */}
      <div className="bg-panel border border-panelBorder rounded-xl overflow-x-auto">
        <div className="p-4 border-b border-panelBorder flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-100">Agent Inventory, Classifications &amp; Reports</h2>
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
        </div>
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-900/70 uppercase text-slate-400 border-b border-panelBorder">
            <tr>
              <th className="px-4 py-2.5">Node</th>
              <th className="px-4 py-2.5">Assigned Classes</th>
              <th className="px-4 py-2.5">Last Report Status</th>
              <th className="px-4 py-2.5">Resources (Chg / Fail / Total)</th>
              <th className="px-4 py-2.5 text-right">Catalog Preview</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-panelBorder">
            {Object.entries(roles).map(([node, classes]) => {
              const rep = reports[node];
              return (
                <tr key={node} className="hover:bg-slate-800/40">
                  <td className="px-4 py-2.5 font-medium text-slate-100">{node}</td>
                  <td className="px-4 py-2.5 font-mono text-cyan-300">{classes.join(", ")}</td>
                  <td className="px-4 py-2.5">
                    {rep ? (
                      <StatusBadge
                        status={rep.status === "failed" ? "failed" : "ok"}
                        label={`${rep.status} (${rep.time || ""})`}
                      />
                    ) : (
                      <span className="text-slate-500">No --report run yet</span>
                    )}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-slate-300">
                    {rep ? `${rep.changed} / ${rep.failed} / ${rep.total}` : "—"}
                  </td>
                  <td className="px-4 py-2.5 text-right space-x-2">
                    <button
                      type="button"
                      disabled={busyNode === node}
                      onClick={() => handleNoop(node)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-slate-700"
                    >
                      <Play className="w-3 h-3" />
                      {busyNode === node ? "Running..." : "--noop Preview"}
                    </button>
                    <button
                      type="button"
                      disabled={busyNode === node}
                      onClick={() => handleApply(node)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/30"
                    >
                      <CheckCircle2 className="w-3 h-3" />
                      Approve &amp; Apply
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {noopOutput && (
        <div className="bg-panel border border-cyan-500/30 rounded-xl p-4 space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-100">
              Puppet Catalog Preview (--noop): {noopOutput.node}
            </h2>
            <StatusBadge status={noopOutput.exit_code === 0 ? "ok" : "warning"} label={`Exit: ${noopOutput.exit_code}`} />
          </div>
          <pre className="p-3 rounded-lg bg-[#070b14] border border-slate-800 text-[11px] font-mono text-slate-300 max-h-64 overflow-y-auto whitespace-pre-wrap">
            {noopOutput.output}
          </pre>
        </div>
      )}

      {applyResult && (
        <div className="bg-panel border border-emerald-500/30 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-100">
              Controlled Puppet Execution &amp; Verification: {applyResult.node}
            </h2>
            <StatusBadge
              status={applyResult.verified ? "ok" : "critical"}
              label={applyResult.verified ? `Verified (Exit ${applyResult.exit_code})` : `Failed (Exit ${applyResult.exit_code})`}
            />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-lg bg-slate-900/70 border border-slate-800">
              <p className="text-slate-400 font-medium mb-1">Before Execution (Pre-Report)</p>
              <p className="text-slate-300">
                Status: {applyResult.pre_report?.status || "no_prior_report"} · Changed:{" "}
                {applyResult.pre_report?.changed ?? "—"} · Failed: {applyResult.pre_report?.failed ?? "—"}
              </p>
            </div>
            <div className="p-3 rounded-lg bg-slate-900/70 border border-slate-800">
              <p className="text-slate-400 font-medium mb-1">After Execution (Post-Report Evidence)</p>
              <p className="text-slate-300">
                Status: {applyResult.post_report?.status || "—"} · Changed:{" "}
                {applyResult.post_report?.changed ?? "—"} · Failed: {applyResult.post_report?.failed ?? "—"}
              </p>
              <p className="text-[11px] font-mono text-cyan-300 truncate mt-1">
                {applyResult.post_report?.report_file || "—"}
              </p>
            </div>
          </div>
          <pre className="p-3 rounded-lg bg-[#070b14] border border-slate-800 text-[11px] font-mono text-slate-300 max-h-64 overflow-y-auto whitespace-pre-wrap">
            {applyResult.output}
          </pre>
        </div>
      )}

      {/* Modules & Managed Resources */}
      <div className="bg-panel border border-panelBorder rounded-xl p-4 space-y-3">
        <h2 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
          <FileCode2 className="w-4 h-4 text-cyan-400" /> Puppet Modules &amp; Declared Resources
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {modules.map((m) => (
            <div key={m.name} className="p-3 rounded-lg bg-slate-900/70 border border-slate-800 space-y-1.5 text-xs">
              <p className="font-medium text-cyan-300">{m.name}</p>
              <p className="text-slate-400">Manifests: {m.manifests.join(", ") || "—"}</p>
              <div className="flex flex-wrap gap-1 pt-1">
                {m.resources.map((r) => (
                  <span key={r} className="px-1.5 py-0.5 rounded bg-slate-800 font-mono text-[10px] text-slate-300">
                    {r}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
