import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Lock, Play, RefreshCw, ShieldCheck, Unlock } from "lucide-react";
import { apiClient } from "../api/client";
import StatusBadge from "../components/StatusBadge";

const STORAGE_KEY = "dcc_operator_token";

export default function SoftwareDeploymentPage() {
  const [catalog, setCatalog] = useState([]);
  const [nodes, setNodes] = useState([]);
  const [history, setHistory] = useState([]);
  const [pkgSearch, setPkgSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [selectedPkg, setSelectedPkg] = useState("htop");
  const [operation, setOperation] = useState("install");
  const [selectedNodes, setSelectedNodes] = useState(["node-09"]);
  const [tokenInput, setTokenInput] = useState("");
  const [operatorToken, setOperatorToken] = useState(() => sessionStorage.getItem(STORAGE_KEY) || "");
  const [preview, setPreview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [catRes, nodesRes, histRes] = await Promise.all([
        apiClient.getSoftwareCatalog(),
        apiClient.getSoftwareNodes(),
        apiClient.getDeploymentHistory(15)
      ]);
      setCatalog(catRes.packages || []);
      setNodes(nodesRes.nodes || []);
      setHistory(histRes.deployments || []);
    } catch (err) {
      setError(err.message || "Failed to load Software Deployment data");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const categories = useMemo(
    () => ["All", ...Array.from(new Set(catalog.map((p) => p.category)))],
    [catalog]
  );

  const filteredCatalog = useMemo(
    () =>
      catalog.filter((p) => {
        const matchesCat = categoryFilter === "All" || p.category === categoryFilter;
        const q = pkgSearch.trim().toLowerCase();
        const matchesSearch =
          !q || p.name.toLowerCase().includes(q) || p.description.toLowerCase().includes(q);
        return matchesCat && matchesSearch;
      }),
    [catalog, categoryFilter, pkgSearch]
  );

  const activePkgMeta = catalog.find((p) => p.name === selectedPkg);

  const handleUnlock = async (e) => {
    e.preventDefault();
    setError("");
    try {
      await apiClient.verifyOperatorToken(tokenInput.trim());
      sessionStorage.setItem(STORAGE_KEY, tokenInput.trim());
      setOperatorToken(tokenInput.trim());
      setTokenInput("");
    } catch (err) {
      setError(err.message || "Operator token rejected");
    }
  };

  const handleLock = () => {
    sessionStorage.removeItem(STORAGE_KEY);
    setOperatorToken("");
  };

  const toggleNode = (name) => {
    setSelectedNodes((prev) =>
      prev.includes(name) ? prev.filter((n) => n !== name) : [...prev, name].sort()
    );
  };

  const selectAllNodes = () => setSelectedNodes(nodes.map((n) => n.name));
  const clearNodes = () => setSelectedNodes([]);

  const handlePreview = async () => {
    if (!operatorToken || selectedNodes.length === 0) return;
    setBusy(true);
    setError("");
    try {
      const res = await apiClient.previewDeployment(
        {
          package_name: selectedPkg,
          operation,
          target_nodes: selectedNodes.length === nodes.length ? "all" : selectedNodes,
          requested_by: "operator"
        },
        operatorToken
      );
      setPreview(res);
      await loadAll();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleApprove = async (decision) => {
    if (!preview || !operatorToken) return;
    setBusy(true);
    setError("");
    try {
      const res = await apiClient.approveDeployment(
        preview.action_id,
        { approved_by: "operator", decision },
        operatorToken
      );
      setPreview(res);
      await loadAll();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleExecute = async () => {
    if (!preview || !operatorToken) return;
    setBusy(true);
    setError("");
    try {
      const res = await apiClient.executeDeployment(preview.action_id, operatorToken);
      setPreview(res);
      await loadAll();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const hasBlockingConflicts = (preview?.conflicts || []).some((c) => c.severity === "blocking");

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-100">Software Deployment Manager</h1>
          <p className="text-xs text-slate-400">
            Puppet-backed package lifecycle (Preview → Explicit Approval → Agent Execution → Independent Verification)
          </p>
        </div>
        <button
          type="button"
          onClick={loadAll}
          disabled={loading || busy}
          className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 border border-slate-700"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh Node Packages
        </button>
      </div>

      {/* Operator Auth Bar */}
      <div className="bg-panel border border-panelBorder rounded-xl p-4 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div className="flex items-center gap-2.5 text-sm">
          {operatorToken ? (
            <Unlock className="w-4 h-4 text-emerald-400" />
          ) : (
            <Lock className="w-4 h-4 text-amber-400" />
          )}
          <span className="text-slate-200">
            {operatorToken
              ? "Operator session unlocked (authorized for preview, approval, and execution)"
              : "Operator authentication required for deployment actions"}
          </span>
        </div>
        {operatorToken ? (
          <button
            type="button"
            onClick={handleLock}
            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-300 border border-slate-700"
          >
            Lock Session
          </button>
        ) : (
          <form onSubmit={handleUnlock} className="flex items-center gap-2">
            <input
              type="password"
              value={tokenInput}
              onChange={(e) => setTokenInput(e.target.value)}
              placeholder="Enter COMMAND_CENTER_API_TOKEN"
              className="px-3 py-1.5 text-xs rounded-lg bg-slate-900 border border-slate-700 text-slate-100 w-60"
            />
            <button
              type="submit"
              className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-xs font-medium text-white"
            >
              Unlock
            </button>
          </form>
        )}
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-rose-500/15 border border-rose-500/30 text-sm text-rose-200">
          {error}
        </div>
      )}

      {/* Catalog + Node Selection */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Catalog */}
        <div className="bg-panel border border-panelBorder rounded-xl p-4 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-100">1. Verified Ubuntu 24.04 Catalog</h2>
            <div className="flex items-center gap-2">
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="px-2.5 py-1 text-xs rounded-lg bg-slate-900 border border-slate-700 text-slate-200"
              >
                {categories.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
              <input
                type="text"
                value={pkgSearch}
                onChange={(e) => setPkgSearch(e.target.value)}
                placeholder="Search package..."
                className="px-2.5 py-1 text-xs rounded-lg bg-slate-900 border border-slate-700 text-slate-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {filteredCatalog.map((pkg) => {
              const active = pkg.name === selectedPkg;
              return (
                <button
                  key={pkg.name}
                  type="button"
                  onClick={() => setSelectedPkg(pkg.name)}
                  className={`text-left p-3 rounded-lg border transition-colors ${
                    active
                      ? "bg-cyan-500/15 border-cyan-500/50"
                      : "bg-slate-900/60 border-slate-800 hover:border-slate-700"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-sm text-slate-100">{pkg.name}</span>
                    <span className="text-[11px] text-cyan-300">{pkg.category}</span>
                  </div>
                  <p className="text-[11px] font-mono text-slate-400 mt-1">{pkg.candidate_version}</p>
                  <p className="text-xs text-slate-400 mt-1 line-clamp-2">{pkg.description}</p>
                </button>
              );
            })}
          </div>

          {activePkgMeta && (
            <div className="p-3 rounded-lg bg-slate-900/80 border border-slate-800 text-xs text-slate-300 space-y-1">
              <p>
                <span className="text-slate-400">Recommended roles:</span>{" "}
                {activePkgMeta.recommended_roles?.length ? activePkgMeta.recommended_roles.join(", ") : "Optional / ad-hoc"}
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-2">
                <span className="text-slate-400">Operation:</span>
                {["install", "update", "remove"].map((op) => (
                  <button
                    key={op}
                    type="button"
                    onClick={() => setOperation(op)}
                    className={`px-3 py-1 rounded text-xs capitalize border ${
                      operation === op
                        ? "bg-cyan-600 text-white border-cyan-500"
                        : "bg-slate-800 text-slate-300 border-slate-700"
                    }`}
                  >
                    {op}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Target Nodes */}
        <div className="bg-panel border border-panelBorder rounded-xl p-4 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-100">
              2. Target Managed Nodes ({selectedNodes.length} / {nodes.length} selected)
            </h2>
            <div className="flex items-center gap-2 text-xs">
              <button
                type="button"
                onClick={selectAllNodes}
                className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-slate-700"
              >
                All 10 Servers
              </button>
              <button
                type="button"
                onClick={clearNodes}
                className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700"
              >
                Clear
              </button>
            </div>
          </div>

          <div className="space-y-1.5 max-h-80 overflow-y-auto pr-1">
            {nodes.map((node) => {
              const checked = selectedNodes.includes(node.name);
              const installedVer = node.packages?.[selectedPkg];
              return (
                <label
                  key={node.name}
                  className={`flex items-center justify-between p-2.5 rounded-lg border cursor-pointer text-xs ${
                    checked
                      ? "bg-cyan-500/10 border-cyan-500/40"
                      : "bg-slate-900/60 border-slate-800"
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleNode(node.name)}
                      className="rounded border-slate-600 bg-slate-900"
                    />
                    <div>
                      <span className="font-medium text-slate-100">{node.name}</span>
                      <span className="ml-2 text-slate-400">({node.role})</span>
                    </div>
                  </div>
                  <StatusBadge
                    status={installedVer ? "ok" : "not_connected"}
                    label={installedVer ? `${selectedPkg}: ${installedVer}` : "not installed"}
                  />
                </label>
              );
            })}
          </div>

          <button
            type="button"
            disabled={!operatorToken || selectedNodes.length === 0 || busy}
            onClick={handlePreview}
            className="w-full py-2.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-40 text-sm font-medium text-white"
          >
            {busy ? "Generating Preview..." : `Preview ${operation.toUpperCase()} of ${selectedPkg}`}
          </button>
        </div>
      </div>

      {/* Preview, Approval & Execution Panel */}
      {preview && (
        <div className="bg-panel border border-panelBorder rounded-xl p-4 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-100">
                3. Deployment Preview &amp; Verification ({preview.operation.toUpperCase()} {preview.package_name})
              </h2>
              <p className="text-xs font-mono text-slate-400">Action ID: {preview.action_id}</p>
            </div>
            <div className="flex items-center gap-2">
              <StatusBadge status={preview.approval_status} label={`Approval: ${preview.approval_status}`} />
              <StatusBadge status={preview.overall_status} label={`Status: ${preview.overall_status}`} />
            </div>
          </div>

          {(preview.conflicts || []).length > 0 && (
            <div className="space-y-1.5">
              {preview.conflicts.map((c, i) => (
                <div
                  key={i}
                  className={`p-2.5 rounded-lg border text-xs flex items-center gap-2 ${
                    c.severity === "blocking"
                      ? "bg-rose-500/15 border-rose-500/30 text-rose-200"
                      : "bg-amber-500/15 border-amber-500/30 text-amber-200"
                  }`}
                >
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>[{c.severity.toUpperCase()}] {c.message}</span>
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            {preview.approval_status === "pending" && (
              <>
                <button
                  type="button"
                  disabled={busy || hasBlockingConflicts}
                  onClick={() => handleApprove("approved")}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-xs font-medium text-white"
                >
                  <ShieldCheck className="w-4 h-4" />
                  Approve Deployment
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleApprove("rejected")}
                  className="px-3 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-600 text-xs font-medium text-white"
                >
                  Reject
                </button>
              </>
            )}
            {preview.approval_status === "approved" && preview.overall_status === "PENDING" && (
              <button
                type="button"
                disabled={busy}
                onClick={handleExecute}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-xs font-medium text-white"
              >
                <Play className="w-3.5 h-3.5" />
                {busy ? "Executing Puppet & Verifying..." : "Execute via Puppet"}
              </button>
            )}
          </div>

          {/* Per-node results */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-900/70 text-slate-400 uppercase border-b border-panelBorder">
                <tr>
                  <th className="px-3 py-2">Node</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Pre-State</th>
                  <th className="px-3 py-2">Post-State</th>
                  <th className="px-3 py-2">Puppet RC</th>
                  <th className="px-3 py-2">Verification &amp; Report</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-panelBorder">
                {(preview.node_results || []).map((nr) => (
                  <tr key={nr.node_name}>
                    <td className="px-3 py-2 font-medium text-slate-100">{nr.node_name}</td>
                    <td className="px-3 py-2"><StatusBadge status={nr.status} /></td>
                    <td className="px-3 py-2 font-mono text-slate-400">
                      {nr.pre_state?.installed_version || "absent"}
                    </td>
                    <td className="px-3 py-2 font-mono text-slate-200">
                      {nr.post_state?.installed_version || "—"}
                    </td>
                    <td className="px-3 py-2 font-mono">{nr.puppet_exit_code ?? "—"}</td>
                    <td className="px-3 py-2 text-slate-300">
                      <p>{nr.verification_detail || "Awaiting execution"}</p>
                      {nr.puppet_report_ref && (
                        <p className="font-mono text-[10px] text-cyan-400 mt-0.5">{nr.puppet_report_ref}</p>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* History */}
      <div className="bg-panel border border-panelBorder rounded-xl p-4">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold text-slate-100">Deployment History &amp; Evidence</h2>
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
        </div>
        {history.length === 0 ? (
          <p className="text-xs text-slate-400">No deployments recorded yet.</p>
        ) : (
          <div className="space-y-2 text-xs">
            {history.map((h) => (
              <button
                key={h.action_id}
                type="button"
                onClick={() => setPreview(h)}
                className="w-full text-left p-3 rounded-lg bg-slate-900/60 hover:bg-slate-900 border border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
              >
                <div>
                  <p className="font-medium text-slate-200">
                    {h.operation.toUpperCase()} {h.package_name} → {(h.target_nodes || []).join(", ")}
                  </p>
                  <p className="font-mono text-[11px] text-slate-400">{h.action_id}</p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={h.approval_status} />
                  <StatusBadge status={h.overall_status} />
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
