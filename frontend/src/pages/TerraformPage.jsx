import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  FileCode,
  Layers,
  Play,
  RefreshCw,
  ShieldAlert,
  Network,
  Cpu,
  Terminal,
  ShieldCheck,
  Activity,
  Server,
  Sparkles
} from "lucide-react";
import { apiClient } from "../api/client";
import OperatorAuthBanner, { OPERATOR_TOKEN_KEY } from "../components/OperatorAuthBanner";
import StatusBadge from "../components/StatusBadge";
import TerraformWorkflowDiagram from "../components/terraform/TerraformWorkflowDiagram";
import TerraformResourceFlow from "../components/terraform/TerraformResourceFlow";
import TerraformPlanExecution from "../components/terraform/TerraformPlanExecution";
import TerraformApprovalGate from "../components/terraform/TerraformApprovalGate";
import TerraformTerminalLogs from "../components/terraform/TerraformTerminalLogs";

const DEFAULT_STAGES = [
  { id: 1, name: "Configuration Validation", command: "terraform validate -json", status: "pending" },
  { id: 2, name: "Provider Initialization", command: "terraform providers / version", status: "pending" },
  { id: 3, name: "Variable Resolution", command: "evaluate variables.tf rules & constraints", status: "pending" },
  { id: 4, name: "State Inspection", command: "read terraform.tfstate & check drift", status: "pending" },
  { id: 5, name: "Dependency Graph Analysis", command: "terraform graph", status: "pending" },
  { id: 6, name: "Terraform Plan Generation", command: "terraform plan -no-color -input=false -lock=false", status: "pending" },
  { id: 7, name: "Change Classification", command: "parse resource additions, updates, deletions", status: "pending" },
  { id: 8, name: "Plan Review & Gate Preparation", command: "package plan session & verification token", status: "pending" }
];

export default function TerraformPage() {
  const [tf, setTf] = useState(null);
  const [filesData, setFilesData] = useState({});
  const [graphData, setGraphData] = useState({});
  const [planResult, setPlanResult] = useState(null);
  const [executionStages, setExecutionStages] = useState(DEFAULT_STAGES);
  const [activeStageId, setActiveStageId] = useState(null);
  const [selectedResource, setSelectedResource] = useState(null);
  const [activeTab, setActiveTab] = useState("workflow"); // 'workflow' | 'resources' | 'plan' | 'approval' | 'drift' | 'logs'
  const [loadedAt, setLoadedAt] = useState(null);
  const [loading, setLoading] = useState(true);
  const [planning, setPlanning] = useState(false);
  const [error, setError] = useState("");

  const loadTerraform = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [overviewRes, filesRes, graphRes] = await Promise.all([
        apiClient.getTerraformOverview(),
        apiClient.getTerraformFiles().catch(() => ({ files: {} })),
        apiClient.getTerraformGraph().catch(() => ({ nodes: [], edges: [], workflow_stages: [] }))
      ]);
      setTf(overviewRes.data || {});
      setFilesData(filesRes.files || {});
      setGraphData(graphRes || {});
      setLoadedAt(new Date().toISOString());
    } catch (err) {
      setError(err.message || "Failed to load Terraform overview");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTerraform();
  }, [loadTerraform]);

  // Real-time streaming Plan Preview execution
  const handleRunPlanPreview = async () => {
    const token = sessionStorage.getItem(OPERATOR_TOKEN_KEY) || "";
    if (!token) {
      setError("Unlock operator session above to execute Terraform Plan Preview.");
      return;
    }

    setPlanning(true);
    setError("");
    setActiveTab("plan");

    // Reset stages to pending
    setExecutionStages(DEFAULT_STAGES.map((s) => ({ ...s, status: "pending", logs: undefined, duration_ms: undefined })));

    try {
      if (apiClient.streamTerraformPlan) {
        await apiClient.streamTerraformPlan(
          token,
          (event) => {
            if (event.type === "stage_start") {
              setActiveStageId(event.stage_id);
              setExecutionStages((prev) =>
                prev.map((s) =>
                  s.id === event.stage_id
                    ? { ...s, status: "running", start_time: event.start_time, command: event.command || s.command }
                    : s
                )
              );
            } else if (event.type === "stage_complete") {
              setExecutionStages((prev) =>
                prev.map((s) =>
                  s.id === event.stage_id
                    ? {
                        ...s,
                        status: event.status || "completed",
                        duration_ms: event.duration_ms,
                        logs: event.logs,
                        data: event.data
                      }
                    : s
                )
              );
            } else if (event.type === "pipeline_complete") {
              setPlanResult({
                exit_code: 0,
                summary: event.summary,
                diff: event.parsed_diff,
                output: event.raw_output
              });
              setActiveStageId(8);
            }
          },
          (err) => {
            setError(err.message || "Plan execution streaming error");
          }
        );
      } else {
        // Fallback to standard endpoint
        const res = await apiClient.runTerraformPlan(token);
        setPlanResult(res);
      }
    } catch (err) {
      setError(err.message || "Failed to run plan preview");
    } finally {
      setPlanning(false);
    }
  };

  const nodes = tf?.managed_nodes || [];
  const driftItems = tf?.drift_items || [];
  const summary = planResult?.summary || { add: 0, change: 0, destroy: 0 };

  return (
    <div className="space-y-6">
      {/* Top Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-100 flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
            Terraform Control Center
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Manifests: <span className="font-mono text-cyan-300">{tf?.working_dir || "/app/terraform"}</span> ·
            State: <span className="font-mono text-slate-300">terraform.tfstate</span> ·
            Terraform <span className="font-mono text-indigo-300">v{tf?.terraform_version || "1.17.2"}</span> ·
            Serial <span className="font-mono text-slate-300">#{tf?.serial ?? "20"}</span>
            {loadedAt ? ` · Updated ${new Date(loadedAt).toLocaleTimeString()}` : ""}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadTerraform}
            disabled={loading}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 border border-slate-700 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh State
          </button>
          <button
            type="button"
            onClick={handleRunPlanPreview}
            disabled={planning}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold text-white shadow-md transition-all ${
              planning
                ? "bg-slate-700 cursor-not-allowed"
                : "bg-indigo-600 hover:bg-indigo-500 hover:shadow-indigo-500/25"
            }`}
          >
            <Play className={`w-3.5 h-3.5 ${planning ? "animate-spin" : ""}`} />
            {planning ? "Executing Dry-Run..." : "Run Plan Preview"}
          </button>
        </div>
      </div>

      {/* Operator Session Banner */}
      <OperatorAuthBanner actionLabel="Terraform Plan Preview & Governance" />

      {/* Top Level KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div
          onClick={() => setActiveTab("resources")}
          className="bg-panel border border-panelBorder rounded-xl p-4 cursor-pointer hover:border-slate-700 transition-all border-l-4 border-l-emerald-500"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-400">Terraform Managed</span>
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
          </div>
          <p className="text-2xl font-bold text-slate-100 font-mono mt-1">{nodes.length}</p>
          <p className="text-[11px] text-slate-500 mt-0.5">node-02 .. node-10</p>
        </div>

        <div
          onClick={() => setActiveTab("resources")}
          className="bg-panel border border-panelBorder rounded-xl p-4 cursor-pointer hover:border-slate-700 transition-all border-l-4 border-l-cyan-500"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-400">Compose Owned</span>
            <span className="w-2 h-2 rounded-full bg-cyan-400" />
          </div>
          <p className="text-2xl font-bold text-slate-100 font-mono mt-1">3</p>
          <p className="text-[11px] text-slate-500 mt-0.5">node-01, puppet, nagios</p>
        </div>

        <div
          onClick={() => setActiveTab("drift")}
          className="bg-panel border border-panelBorder rounded-xl p-4 cursor-pointer hover:border-slate-700 transition-all border-l-4 border-l-indigo-500"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-400">State vs Live Drift</span>
            <span className={`w-2 h-2 rounded-full ${driftItems.length === 0 ? "bg-emerald-400" : "bg-amber-400"}`} />
          </div>
          <p className="text-2xl font-bold text-slate-100 font-mono mt-1">{driftItems.length}</p>
          <p className="text-[11px] text-emerald-400 mt-0.5">0 Configuration Drift</p>
        </div>

        <div
          onClick={() => setActiveTab("plan")}
          className="bg-panel border border-panelBorder rounded-xl p-4 cursor-pointer hover:border-slate-700 transition-all border-l-4 border-l-purple-500"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-400">Plan Status</span>
            <span className="w-2 h-2 rounded-full bg-purple-400" />
          </div>
          <p className="text-2xl font-bold text-slate-100 font-mono mt-1">
            {planResult ? `+${summary.add} ~${summary.change} -${summary.destroy}` : "Ready"}
          </p>
          <p className="text-[11px] text-indigo-300 mt-0.5">
            {planResult ? "Plan preview completed" : "Click Run Plan Preview"}
          </p>
        </div>
      </div>

      {/* Error Alert */}
      {error && (
        <div className="p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-xs text-rose-200 flex items-center justify-between">
          <span>{error}</span>
          <button type="button" onClick={() => setError("")} className="text-rose-400 hover:text-rose-200">
            Dismiss
          </button>
        </div>
      )}

      {/* Main Navigation Tabs */}
      <div className="flex items-center gap-1.5 border-b border-panelBorder overflow-x-auto pb-1 text-xs">
        <button
          type="button"
          onClick={() => setActiveTab("workflow")}
          className={`px-3.5 py-2 rounded-lg font-medium transition-all flex items-center gap-2 whitespace-nowrap ${
            activeTab === "workflow"
              ? "bg-indigo-600 text-white shadow-sm"
              : "text-slate-400 hover:text-slate-200 hover:bg-slate-900"
          }`}
        >
          <Network className="w-3.5 h-3.5" />
          1. Visual Workflow & Graph
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("resources")}
          className={`px-3.5 py-2 rounded-lg font-medium transition-all flex items-center gap-2 whitespace-nowrap ${
            activeTab === "resources"
              ? "bg-indigo-600 text-white shadow-sm"
              : "text-slate-400 hover:text-slate-200 hover:bg-slate-900"
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          2. Infrastructure Provisioning
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("plan")}
          className={`px-3.5 py-2 rounded-lg font-medium transition-all flex items-center gap-2 whitespace-nowrap ${
            activeTab === "plan"
              ? "bg-indigo-600 text-white shadow-sm"
              : "text-slate-400 hover:text-slate-200 hover:bg-slate-900"
          }`}
        >
          <Play className="w-3.5 h-3.5" />
          3. Plan Execution & Review
          {planResult && (
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("approval")}
          className={`px-3.5 py-2 rounded-lg font-medium transition-all flex items-center gap-2 whitespace-nowrap ${
            activeTab === "approval"
              ? "bg-indigo-600 text-white shadow-sm"
              : "text-slate-400 hover:text-slate-200 hover:bg-slate-900"
          }`}
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          4. Approval Gate
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("drift")}
          className={`px-3.5 py-2 rounded-lg font-medium transition-all flex items-center gap-2 whitespace-nowrap ${
            activeTab === "drift"
              ? "bg-indigo-600 text-white shadow-sm"
              : "text-slate-400 hover:text-slate-200 hover:bg-slate-900"
          }`}
        >
          <FileCode className="w-3.5 h-3.5" />
          5. State & Drift Analysis
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("logs")}
          className={`px-3.5 py-2 rounded-lg font-medium transition-all flex items-center gap-2 whitespace-nowrap ${
            activeTab === "logs"
              ? "bg-indigo-600 text-white shadow-sm"
              : "text-slate-400 hover:text-slate-200 hover:bg-slate-900"
          }`}
        >
          <Terminal className="w-3.5 h-3.5" />
          6. Terminal Logs
        </button>
      </div>

      {/* TAB CONTENT: TAB 1 - WORKFLOW & GRAPH */}
      {activeTab === "workflow" && (
        <TerraformWorkflowDiagram
          filesData={filesData}
          graphData={graphData}
          loading={loading}
          onSelectResource={(inst) => {
            const found = nodes.find((n) => n.name === inst.name);
            if (found) {
              setSelectedResource(found);
              setActiveTab("resources");
            }
          }}
        />
      )}

      {/* TAB CONTENT: TAB 2 - INFRASTRUCTURE PROVISIONING */}
      {activeTab === "resources" && (
        <TerraformResourceFlow
          managedNodes={nodes}
          composeOwned={tf?.compose_owned || []}
          driftItems={driftItems}
          selectedResource={selectedResource}
          onSelectResource={setSelectedResource}
        />
      )}

      {/* TAB CONTENT: TAB 3 - PLAN EXECUTION & CHANGE REVIEW */}
      {activeTab === "plan" && (
        <TerraformPlanExecution
          stages={executionStages}
          planning={planning}
          planResult={planResult}
          activeStageId={activeStageId}
          onRunPlan={handleRunPlanPreview}
        />
      )}

      {/* TAB CONTENT: TAB 4 - APPROVAL GATE */}
      {activeTab === "approval" && (
        <TerraformApprovalGate
          planResult={planResult}
          onCancel={() => {
            setPlanResult(null);
            setActiveTab("workflow");
          }}
        />
      )}

      {/* TAB CONTENT: TAB 5 - STATE & DRIFT ANALYSIS */}
      {activeTab === "drift" && (
        <div className="space-y-6">
          <div className="bg-panel border border-panelBorder rounded-xl overflow-hidden">
            <div className="p-4 border-b border-panelBorder flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-100">
                  State vs Live Infrastructure Drift Verification
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Compares recorded container IDs and network attributes in <span className="font-mono text-cyan-300">terraform.tfstate</span> directly with live Docker daemon responses.
                </p>
              </div>
              <StatusBadge
                status={driftItems.length === 0 ? "ok" : "warning"}
                label={driftItems.length === 0 ? "0 Drift Detected" : `${driftItems.length} Drift`}
              />
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-900/70 uppercase text-slate-400 border-b border-panelBorder">
                  <tr>
                    <th className="px-4 py-3">Resource Address</th>
                    <th className="px-4 py-3">Node Name</th>
                    <th className="px-4 py-3">State Container ID</th>
                    <th className="px-4 py-3">Live IP Address</th>
                    <th className="px-4 py-3">Live Status</th>
                    <th className="px-4 py-3">Reconciliation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-panelBorder">
                  {nodes.map((n) => (
                    <tr key={n.name} className="hover:bg-slate-900/40">
                      <td className="px-4 py-3 font-mono text-[11px] text-indigo-300">
                        module.managed_nodes.docker_container.this["{n.name}"]
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-100">{n.name}</td>
                      <td className="px-4 py-3 font-mono text-slate-400">{n.container_id}</td>
                      <td className="px-4 py-3 font-mono text-slate-300">{n.live_ip || "—"}</td>
                      <td className="px-4 py-3">
                        <StatusBadge status={n.live_status || "unknown"} />
                      </td>
                      <td className="px-4 py-3">
                        {n.in_sync ? (
                          <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
                            <CheckCircle2 className="w-3.5 h-3.5" /> In Sync
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-amber-400 font-medium">
                            <ShieldAlert className="w-3.5 h-3.5" /> Drift
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB CONTENT: TAB 6 - TERMINAL & LOGS */}
      {activeTab === "logs" && (
        <TerraformTerminalLogs
          rawOutput={planResult?.output || ""}
          stages={executionStages}
          exitCode={planResult?.exit_code || 0}
          timestamp={loadedAt}
        />
      )}
    </div>
  );
}
