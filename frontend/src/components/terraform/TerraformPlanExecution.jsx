import { useState } from "react";
import {
  Play,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Terminal,
  ChevronDown,
  ChevronRight,
  ShieldAlert,
  ArrowRight,
  Layers,
  Sparkles,
  RefreshCw,
  Info
} from "lucide-react";
import StatusBadge from "../StatusBadge";

export default function TerraformPlanExecution({
  stages = [],
  planning = false,
  planResult = null,
  activeStageId = null,
  onRunPlan = () => {},
  onSelectStage = () => {}
}) {
  const [selectedStageId, setSelectedStageId] = useState(null);
  const [expandedChanges, setExpandedChanges] = useState({});

  const toggleChangeExpand = (address) => {
    setExpandedChanges((prev) => ({
      ...prev,
      [address]: !prev[address]
    }));
  };

  const currentStage = stages.find((s) => s.id === (selectedStageId || activeStageId)) || stages[0];
  const parsedDiff = planResult?.diff || {};
  const summary = planResult?.summary || { add: 0, change: 0, destroy: 0 };
  const toUpdate = parsedDiff.to_update || [];
  const toCreate = parsedDiff.to_create || [];
  const toDestroy = parsedDiff.to_destroy || [];

  return (
    <div className="space-y-6">
      {/* Run Header & Status */}
      <div className="p-4 rounded-xl bg-panel border border-panelBorder flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
            <Play className="w-4 h-4 text-indigo-400" />
            Interactive 8-Stage Plan Execution Pipeline
          </h3>
          <p className="text-xs text-slate-400 mt-1">
            Real-time streaming dry-run: executes validation, graph resolution, and read-only plan without modifying infrastructure state.
          </p>
        </div>

        <button
          type="button"
          onClick={onRunPlan}
          disabled={planning}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold text-white transition-all shadow-md ${
            planning
              ? "bg-slate-700 cursor-not-allowed"
              : "bg-indigo-600 hover:bg-indigo-500 hover:shadow-indigo-500/25"
          }`}
        >
          {planning ? (
            <>
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              Executing Pipeline ({stages.filter((s) => s.status === "completed").length}/8)...
            </>
          ) : (
            <>
              <Play className="w-3.5 h-3.5" />
              Run Plan Preview
            </>
          )}
        </button>
      </div>

      {/* 8-Stage Progress Stepper Bar */}
      <div className="bg-panel border border-panelBorder rounded-xl p-4 space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
          {stages.map((stage) => {
            const isCurrent = stage.id === activeStageId;
            const isSelected = stage.id === (selectedStageId || activeStageId);
            const isCompleted = stage.status === "completed";
            const isRunning = stage.status === "running";
            const isFailed = stage.status === "failed";

            return (
              <div
                key={stage.id}
                onClick={() => setSelectedStageId(stage.id)}
                className={`p-2.5 rounded-lg border text-left cursor-pointer transition-all ${
                  isSelected
                    ? "bg-slate-800 border-indigo-500 ring-1 ring-indigo-500/40"
                    : isCompleted
                    ? "bg-slate-900/80 border-emerald-500/30 hover:bg-slate-800"
                    : isRunning
                    ? "bg-indigo-950/40 border-indigo-500 animate-pulse"
                    : isFailed
                    ? "bg-rose-950/40 border-rose-500"
                    : "bg-slate-900/40 border-slate-800 text-slate-500"
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="font-mono text-[10px] font-bold text-slate-400">
                    Step {stage.id}
                  </span>
                  {isCompleted && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />}
                  {isRunning && <RefreshCw className="w-3.5 h-3.5 text-indigo-400 animate-spin" />}
                  {isFailed && <AlertTriangle className="w-3.5 h-3.5 text-rose-400" />}
                  {!isCompleted && !isRunning && !isFailed && (
                    <Clock className="w-3.5 h-3.5 text-slate-600" />
                  )}
                </div>
                <p className="text-[11px] font-medium text-slate-200 line-clamp-1">
                  {stage.name}
                </p>
                <div className="mt-1 text-[10px] font-mono text-slate-400">
                  {stage.duration_ms !== undefined ? `${stage.duration_ms}ms` : stage.status}
                </div>
              </div>
            );
          })}
        </div>

        {/* Selected Stage Live Inspector */}
        {currentStage && (
          <div className="p-3.5 rounded-lg bg-[#070b14] border border-slate-800 space-y-2">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                  Step {currentStage.id}: {currentStage.name}
                </span>
                <span className="text-xs text-slate-400 font-mono">
                  Command: <code className="text-slate-300">{currentStage.command}</code>
                </span>
              </div>
              <div className="flex items-center gap-2 text-xs">
                {currentStage.start_time && (
                  <span className="text-slate-500 font-mono">
                    Started: {new Date(currentStage.start_time).toLocaleTimeString()}
                  </span>
                )}
                <StatusBadge
                  status={
                    currentStage.status === "completed"
                      ? "ok"
                      : currentStage.status === "running"
                      ? "warning"
                      : "unknown"
                  }
                  label={currentStage.status}
                />
              </div>
            </div>

            {currentStage.logs ? (
              <pre className="p-2.5 rounded bg-slate-950 font-mono text-[11px] text-slate-300 whitespace-pre-wrap max-h-48 overflow-y-auto border border-slate-800/80">
                {currentStage.logs}
              </pre>
            ) : (
              <p className="text-xs text-slate-500 italic p-2">Stage pending execution...</p>
            )}
          </div>
        )}
      </div>

      {/* PART 4: RESOURCE CHANGE REVIEW */}
      {planResult && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
              <Layers className="w-4 h-4 text-emerald-400" />
              Proposed Resource Changes ({toCreate.length + toUpdate.length + toDestroy.length})
            </h3>
            <span className="font-mono text-xs text-slate-400">
              Session ID: <span className="text-indigo-300">{parsedDiff.plan_id || "preview"}</span>
            </span>
          </div>

          {/* 3 Summary KPI Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-panel border border-panelBorder rounded-xl p-4 border-l-4 border-l-emerald-500 shadow-sm">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-slate-400">To Create (+)</p>
                <span className="text-xs font-mono px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300">
                  New
                </span>
              </div>
              <p className="text-3xl font-bold text-emerald-400 mt-2 font-mono">{summary.add}</p>
              <p className="text-[11px] text-slate-500 mt-1">Containers to spawn</p>
            </div>

            <div className="bg-panel border border-panelBorder rounded-xl p-4 border-l-4 border-l-amber-500 shadow-sm">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-slate-400">To Update In-Place (~)</p>
                <span className="text-xs font-mono px-2 py-0.5 rounded bg-amber-500/15 text-amber-300">
                  Reconcile
                </span>
              </div>
              <p className="text-3xl font-bold text-amber-400 mt-2 font-mono">{summary.change}</p>
              <p className="text-[11px] text-slate-500 mt-1">Containers with attribute delta</p>
            </div>

            <div className="bg-panel border border-panelBorder rounded-xl p-4 border-l-4 border-l-rose-500 shadow-sm">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-slate-400">To Destroy (-)</p>
                <span className="text-xs font-mono px-2 py-0.5 rounded bg-rose-500/15 text-rose-300">
                  Deletion
                </span>
              </div>
              <p className="text-3xl font-bold text-rose-400 mt-2 font-mono">{summary.destroy}</p>
              <p className="text-[11px] text-slate-500 mt-1">Destructive actions</p>
            </div>
          </div>

          {/* Section: Resources to Update */}
          {toUpdate.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs font-semibold text-amber-400 uppercase tracking-wider">
                <span>In-Place Container Updates (~{toUpdate.length})</span>
                <span className="text-slate-500 normal-case font-normal">
                  Zero service downtime · Continuous container execution
                </span>
              </div>

              <div className="space-y-2.5">
                {toUpdate.map((item) => {
                  const isExpanded = expandedChanges[item.address];
                  return (
                    <div
                      key={item.address}
                      className="rounded-xl border border-amber-500/30 bg-slate-900/60 overflow-hidden transition-all"
                    >
                      <div
                        onClick={() => toggleChangeExpand(item.address)}
                        className="p-3.5 flex items-center justify-between cursor-pointer hover:bg-slate-900/90"
                      >
                        <div className="flex items-center gap-3">
                          <span className="w-6 h-6 rounded-md bg-amber-500/20 text-amber-300 font-mono font-bold text-xs flex items-center justify-center">
                            ~
                          </span>
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-xs font-semibold text-slate-100">
                                {item.node_name}
                              </span>
                              <span className="text-[10px] text-slate-400">({item.role})</span>
                              <span className="font-mono text-[10px] text-emerald-400">{item.ip_address}</span>
                            </div>
                            <span className="font-mono text-[10px] text-slate-500 truncate block">
                              {item.address}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-3">
                          <span className="text-[11px] px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 font-medium">
                            {item.action_description}
                          </span>
                          {isExpanded ? (
                            <ChevronDown className="w-4 h-4 text-slate-400" />
                          ) : (
                            <ChevronRight className="w-4 h-4 text-slate-400" />
                          )}
                        </div>
                      </div>

                      {/* Expanded Change Details */}
                      {isExpanded && (
                        <div className="p-4 bg-slate-950/80 border-t border-slate-800 space-y-3 text-xs">
                          <div>
                            <span className="text-[10px] uppercase font-semibold text-slate-400">
                              Why Terraform proposes this update:
                            </span>
                            <p className="text-slate-300 mt-1 leading-relaxed bg-slate-900 p-2.5 rounded-lg border border-slate-800">
                              {item.why}
                            </p>
                          </div>

                          {/* Attributes Diff Table */}
                          {(item.attributes_changed || []).length > 0 && (
                            <div>
                              <span className="text-[10px] uppercase font-semibold text-slate-400">
                                Changed Attributes Diff:
                              </span>
                              <div className="mt-1.5 rounded-lg border border-slate-800 overflow-hidden">
                                {item.attributes_changed.map((attr, aIdx) => (
                                  <div
                                    key={aIdx}
                                    className="p-2.5 bg-slate-900/60 font-mono text-[11px] flex flex-col sm:flex-row sm:items-center justify-between gap-1 border-b border-slate-800 last:border-b-0"
                                  >
                                    <div className="flex items-center gap-1.5 text-slate-300">
                                      <span className="text-amber-400 font-bold">{attr.symbol}</span>
                                      <span className="text-cyan-300">{attr.attribute}:</span>
                                      <span className="text-slate-400">{attr.diff}</span>
                                    </div>
                                    <span className="text-[10px] text-slate-500 font-sans">
                                      {attr.reason}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* Upstream Dependencies */}
                          <div className="flex items-center gap-2 text-[11px] text-slate-400">
                            <span className="text-slate-500 font-semibold">Dependencies:</span>
                            {(item.dependencies || []).map((dep) => (
                              <span
                                key={dep}
                                className="px-1.5 py-0.5 rounded bg-slate-900 font-mono text-indigo-300 border border-slate-800"
                              >
                                {dep}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Section: Resources to Destroy (None in this plan, but shown if any) */}
          {toDestroy.length > 0 && (
            <div className="p-4 rounded-xl border border-rose-500/40 bg-rose-950/20 space-y-2">
              <h4 className="text-xs uppercase font-bold text-rose-400 flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-rose-400" />
                Destructive Actions Detected (-{toDestroy.length})
              </h4>
              <p className="text-xs text-rose-200">
                The following containers are scheduled for removal:
              </p>
              <div className="space-y-1">
                {toDestroy.map((d) => (
                  <div key={d.address} className="font-mono text-xs text-rose-300">
                    - {d.address}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
