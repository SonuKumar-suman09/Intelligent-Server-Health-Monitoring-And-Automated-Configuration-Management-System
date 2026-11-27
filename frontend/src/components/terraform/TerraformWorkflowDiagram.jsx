import { useState, useMemo } from "react";
import {
  FileCode,
  Network,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Minimize2,
  X,
  ArrowRight,
  CheckCircle2,
  Layers,
  ChevronRight,
  Info,
  Code2,
  ExternalLink,
  ShieldCheck,
  Cpu,
  HardDrive
} from "lucide-react";

export default function TerraformWorkflowDiagram({
  filesData = {},
  graphData = {},
  loading = false,
  onSelectResource
}) {
  const [zoomLevel, setZoomLevel] = useState(1);
  const [selectedFile, setSelectedFile] = useState(null);
  const [selectedStage, setSelectedStage] = useState(null);
  const [activeView, setActiveView] = useState("stages"); // 'stages' | 'files' | 'graph'
  const [searchTerm, setSearchTerm] = useState("");

  const stages = graphData.workflow_stages || [];
  const filesList = Object.values(filesData || {});
  const graphNodes = graphData.nodes || [];
  const graphEdges = graphData.edges || [];
  const managedInstances = graphData.managed_instances || [];

  const handleZoomIn = () => setZoomLevel((prev) => Math.min(prev + 0.15, 1.6));
  const handleZoomOut = () => setZoomLevel((prev) => Math.max(prev - 0.15, 0.7));
  const handleResetZoom = () => setZoomLevel(1);

  // Group files by category
  const categorizedFiles = useMemo(() => {
    const map = {
      config: [],
      variables: [],
      data: [],
      locals: [],
      providers: [],
      versions: [],
      outputs: []
    };
    filesList.forEach((f) => {
      const cat = f.category || "config";
      if (!map[cat]) map[cat] = [];
      map[cat].push(f);
    });
    return map;
  }, [filesList]);

  const filteredFiles = useMemo(() => {
    if (!searchTerm) return filesList;
    const term = searchTerm.toLowerCase();
    return filesList.filter(
      (f) =>
        f.filename.toLowerCase().includes(term) ||
        f.purpose.toLowerCase().includes(term) ||
        (f.blocks_summary || []).some((b) => b.toLowerCase().includes(term))
    );
  }, [filesList, searchTerm]);

  return (
    <div className="space-y-4">
      {/* View Switcher & Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-3 bg-panel border border-panelBorder rounded-xl">
        <div className="flex items-center gap-2">
          <div className="inline-flex p-1 bg-slate-900 border border-slate-800 rounded-lg text-xs font-medium">
            <button
              type="button"
              onClick={() => setActiveView("stages")}
              className={`px-3 py-1.5 rounded-md transition-all ${
                activeView === "stages"
                  ? "bg-indigo-600 text-white shadow-sm"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              12-Stage Workflow
            </button>
            <button
              type="button"
              onClick={() => setActiveView("files")}
              className={`px-3 py-1.5 rounded-md transition-all ${
                activeView === "files"
                  ? "bg-indigo-600 text-white shadow-sm"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              HCL File Nodes ({filesList.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveView("graph")}
              className={`px-3 py-1.5 rounded-md transition-all ${
                activeView === "graph"
                  ? "bg-indigo-600 text-white shadow-sm"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              Resource Dependency DAG
            </button>
          </div>

          <span className="text-[11px] text-slate-500 hidden md:inline">
            {activeView === "stages" && "Logical Terraform lifecycle in this project"}
            {activeView === "files" && "Click any file node to inspect actual HCL blocks"}
            {activeView === "graph" && "Direct output from `terraform graph`"}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {activeView === "files" && (
            <input
              type="text"
              placeholder="Search files or blocks..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="px-2.5 py-1 text-xs bg-slate-900 border border-slate-800 rounded-lg text-slate-200 focus:outline-none focus:border-indigo-500"
            />
          )}

          <div className="flex items-center bg-slate-900 border border-slate-800 rounded-lg px-1.5 py-1 text-slate-400 text-xs">
            <button
              type="button"
              onClick={handleZoomOut}
              title="Zoom Out"
              className="p-1 hover:text-slate-200"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="px-1.5 font-mono text-[11px] text-slate-300">
              {Math.round(zoomLevel * 100)}%
            </span>
            <button
              type="button"
              onClick={handleZoomIn}
              title="Zoom In"
              className="p-1 hover:text-slate-200"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleResetZoom}
              title="Fit to Screen"
              className="p-1 hover:text-slate-200 border-l border-slate-800 ml-1 pl-1.5"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Canvas Container with Pan/Zoom */}
      <div className="relative bg-[#070b14] border border-panelBorder rounded-xl overflow-hidden min-h-[540px]">
        {/* Subtle Grid Background */}
        <div
          className="absolute inset-0 pointer-events-none opacity-20"
          style={{
            backgroundImage:
              "radial-gradient(circle at 1px 1px, #334155 1px, transparent 0)",
            backgroundSize: "24px 24px"
          }}
        />

        <div
          className="p-6 transition-transform duration-150 origin-top-left"
          style={{ transform: `scale(${zoomLevel})` }}
        >
          {/* VIEW 1: 12-STAGE LOGICAL WORKFLOW */}
          {activeView === "stages" && (
            <div className="space-y-8">
              <div className="flex items-center justify-between pb-2 border-b border-slate-800">
                <div>
                  <h3 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
                    <Layers className="w-4 h-4 text-indigo-400" />
                    Terraform End-to-End Orchestration Architecture
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    How Terraform evaluates, plans, and manages 9 containers in this actual project. Non-sequential Directed Graph.
                  </p>
                </div>
                <div className="flex items-center gap-3 text-[11px] text-slate-400">
                  <span className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-cyan-500/80" /> Operator
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-indigo-500/80" /> Config & DAG
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-500/80" /> Plan & Gate
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500/80" /> Infrastructure
                  </span>
                </div>
              </div>

              {/* 12 Stages Grid with Visual Connectors */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {stages.map((stage, idx) => {
                  const isSelected = selectedStage?.id === stage.id;
                  const categoryColors = {
                    "Control Plane": "border-cyan-500/40 bg-cyan-950/20 text-cyan-300",
                    "Declarative Code": "border-indigo-500/40 bg-indigo-950/20 text-indigo-300",
                    "Parameter Engine": "border-purple-500/40 bg-purple-950/20 text-purple-300",
                    "Read-Only Discovery": "border-sky-500/40 bg-sky-950/20 text-sky-300",
                    "Plugin Subsystem": "border-blue-500/40 bg-blue-950/20 text-blue-300",
                    "Graph Engine (DAG)": "border-violet-500/40 bg-violet-950/20 text-violet-300",
                    "State Management": "border-teal-500/40 bg-teal-950/20 text-teal-300",
                    "Execution Dry-Run": "border-amber-500/40 bg-amber-950/20 text-amber-300",
                    "Change Classification": "border-orange-500/40 bg-orange-950/20 text-orange-300",
                    "Security & Governance": "border-rose-500/40 bg-rose-950/20 text-rose-300",
                    "Target Environment": "border-emerald-500/40 bg-emerald-950/20 text-emerald-300",
                    "Assurance & Monitoring": "border-emerald-500/40 bg-emerald-950/20 text-emerald-300"
                  };
                  const badgeStyle = categoryColors[stage.category] || "border-slate-700 bg-slate-900 text-slate-300";

                  return (
                    <div
                      key={stage.id}
                      onClick={() => setSelectedStage(stage)}
                      className={`relative group p-4 rounded-xl border transition-all cursor-pointer ${
                        isSelected
                          ? "bg-slate-900/90 border-indigo-400 ring-2 ring-indigo-500/30 shadow-lg shadow-indigo-950/50"
                          : "bg-slate-900/50 border-slate-800/80 hover:bg-slate-900/80 hover:border-slate-700"
                      }`}
                    >
                      {/* Step Number Badge */}
                      <div className="flex items-center justify-between mb-2">
                        <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700">
                          Stage {stage.number}
                        </span>
                        <span className={`text-[10px] font-medium px-2 py-0.5 rounded-full border ${badgeStyle}`}>
                          {stage.category}
                        </span>
                      </div>

                      <h4 className="text-sm font-semibold text-slate-100 mb-1.5 group-hover:text-indigo-300 transition-colors">
                        {stage.title}
                      </h4>
                      <p className="text-xs text-slate-400 line-clamp-3 leading-relaxed mb-3">
                        {stage.description}
                      </p>

                      {/* Inputs & Outputs Pill Summary */}
                      <div className="space-y-1.5 pt-2 border-t border-slate-800/80 text-[11px]">
                        <div className="flex items-start gap-1.5 text-slate-400">
                          <span className="font-semibold text-slate-500">In:</span>
                          <span className="truncate text-slate-300">{(stage.inputs || []).join(", ")}</span>
                        </div>
                        <div className="flex items-start gap-1.5 text-slate-400">
                          <span className="font-semibold text-slate-500">Out:</span>
                          <span className="truncate text-emerald-300">{(stage.outputs || []).join(", ")}</span>
                        </div>
                      </div>

                      {/* Related Files tag */}
                      {(stage.files || []).length > 0 && (
                        <div className="mt-3 flex flex-wrap gap-1">
                          {stage.files.map((f) => (
                            <span
                              key={f}
                              onClick={(e) => {
                                e.stopPropagation();
                                const fileObj = filesData[f];
                                if (fileObj) setSelectedFile(fileObj);
                              }}
                              className="px-1.5 py-0.5 rounded bg-slate-950 border border-slate-800 font-mono text-[10px] text-indigo-300 hover:border-indigo-500 transition-colors"
                            >
                              {f}
                            </span>
                          ))}
                        </div>
                      )}

                      {/* Arrow Connector Indicator */}
                      {idx < stages.length - 1 && (
                        <div className="hidden xl:block absolute -right-3 top-1/2 -translate-y-1/2 z-10 pointer-events-none">
                          <div className="w-6 h-6 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center text-slate-400">
                            <ArrowRight className="w-3 h-3" />
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* VIEW 2: INTERACTIVE HCL FILE NODES */}
          {activeView === "files" && (
            <div className="space-y-6">
              <div className="flex items-center justify-between pb-2 border-b border-slate-800">
                <div>
                  <h3 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
                    <FileCode className="w-4 h-4 text-indigo-400" />
                    Terraform Project Manifests & Module Structure
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Click any card to inspect actual code, block declarations, and upstream/downstream connections.
                  </p>
                </div>
                <span className="text-xs text-slate-400 font-mono">
                  Showing {filteredFiles.length} of {filesList.length} files
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredFiles.map((f) => {
                  const isSelected = selectedFile?.filename === f.filename;
                  return (
                    <div
                      key={f.filename}
                      onClick={() => setSelectedFile(f)}
                      className={`p-4 rounded-xl border transition-all cursor-pointer ${
                        isSelected
                          ? "bg-slate-900 border-indigo-400 ring-2 ring-indigo-500/30 shadow-lg shadow-indigo-950/50"
                          : "bg-slate-900/60 border-slate-800 hover:bg-slate-900 hover:border-slate-700"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2 mb-2">
                        <div className="flex items-center gap-2">
                          <div className="w-7 h-7 rounded-lg bg-indigo-500/10 border border-indigo-500/30 flex items-center justify-center text-indigo-400 font-mono text-xs">
                            TF
                          </div>
                          <div>
                            <h4 className="font-mono text-xs font-semibold text-slate-100 group-hover:text-indigo-300">
                              {f.filename}
                            </h4>
                            <span className="text-[10px] text-slate-400 uppercase tracking-wider">
                              {f.category}
                            </span>
                          </div>
                        </div>
                        <span className="font-mono text-[11px] text-slate-500 bg-slate-950 px-2 py-0.5 rounded border border-slate-800">
                          {f.lines_count} lines
                        </span>
                      </div>

                      <p className="text-xs text-slate-400 line-clamp-2 leading-relaxed mb-3">
                        {f.purpose}
                      </p>

                      {/* Declared Blocks */}
                      <div className="space-y-1 pt-2 border-t border-slate-800 text-[11px]">
                        <p className="text-[10px] uppercase font-semibold text-slate-500">Declared Blocks:</p>
                        <div className="flex flex-wrap gap-1">
                          {(f.blocks_summary || []).slice(0, 3).map((b) => (
                            <span
                              key={b}
                              className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800 font-mono text-[10px] text-cyan-300 truncate max-w-full"
                            >
                              {b}
                            </span>
                          ))}
                          {(f.blocks_summary || []).length > 3 && (
                            <span className="text-[10px] text-slate-500 self-center">
                              +{f.blocks_summary.length - 3} more
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Downstream Connections */}
                      <div className="mt-3 pt-2 border-t border-slate-800 flex items-center justify-between text-[11px] text-slate-400">
                        <span className="flex items-center gap-1 text-slate-500">
                          Upstream: <span className="text-slate-300 font-mono">{f.upstream?.length || 0}</span>
                        </span>
                        <span className="flex items-center gap-1 text-indigo-400">
                          Downstream: <span className="font-mono">{f.downstream?.length || 0}</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* VIEW 3: RESOURCE DEPENDENCY DAG (terraform graph) */}
          {activeView === "graph" && (
            <div className="space-y-6">
              <div className="flex items-center justify-between pb-2 border-b border-slate-800">
                <div>
                  <h3 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
                    <Network className="w-4 h-4 text-indigo-400" />
                    Resource Dependency Directed Acyclic Graph (DAG)
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Evaluated from live `terraform graph`. Shows how child module resources resolve dependencies.
                  </p>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                    2 Root Data Sources
                  </span>
                  <span className="px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                    1 Child Module (9 Containers)
                  </span>
                </div>
              </div>

              {/* Visual DAG Representation */}
              <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-6">
                <div className="flex flex-col lg:flex-row items-center justify-between gap-6">
                  {/* Left: Data Sources */}
                  <div className="w-full lg:w-1/3 space-y-4">
                    <div className="text-xs uppercase tracking-wider font-semibold text-slate-400 flex items-center gap-2">
                      <Layers className="w-3.5 h-3.5 text-cyan-400" /> Pre-Existing Prerequisites (Data Sources)
                    </div>

                    <div className="p-3.5 rounded-xl bg-slate-950 border border-cyan-500/30 space-y-1.5 shadow-sm">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-xs font-semibold text-cyan-300">
                          data.docker_network.infra_net
                        </span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300">
                          Network
                        </span>
                      </div>
                      <p className="text-xs text-slate-400">
                        Reads existing <span className="font-mono text-slate-300">devops-infra-net</span> (Compose owned)
                      </p>
                      <div className="text-[11px] font-mono text-slate-500">
                        Output: id, name, subnet (10.240.0.0/16)
                      </div>
                    </div>

                    <div className="p-3.5 rounded-xl bg-slate-950 border border-cyan-500/30 space-y-1.5 shadow-sm">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-xs font-semibold text-cyan-300">
                          data.docker_image.managed_node
                        </span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300">
                          Image
                        </span>
                      </div>
                      <p className="text-xs text-slate-400">
                        Resolves local tag <span className="font-mono text-slate-300">custom-ubuntu24-managed-node:monitoring-v2.1</span>
                      </p>
                      <div className="text-[11px] font-mono text-slate-500">
                        Output: resolved sha256 image ID
                      </div>
                    </div>
                  </div>

                  {/* Middle: Dependency Flow Arrows */}
                  <div className="flex lg:flex-col items-center justify-center gap-2 text-indigo-400">
                    <div className="hidden lg:block w-0.5 h-12 bg-gradient-to-b from-cyan-500 to-indigo-500" />
                    <span className="text-xs font-mono px-2 py-1 rounded bg-slate-950 border border-slate-800 text-slate-400">
                      depends on
                    </span>
                    <ArrowRight className="w-5 h-5 text-indigo-400 animate-pulse" />
                    <div className="hidden lg:block w-0.5 h-12 bg-gradient-to-b from-indigo-500 to-emerald-500" />
                  </div>

                  {/* Right: Managed Nodes Module */}
                  <div className="w-full lg:w-1/2 space-y-4">
                    <div className="text-xs uppercase tracking-wider font-semibold text-slate-400 flex items-center gap-2">
                      <Layers className="w-3.5 h-3.5 text-indigo-400" /> Managed Node Resource Cluster
                    </div>

                    <div className="p-4 rounded-xl bg-slate-950 border border-indigo-500/40 space-y-3 shadow-md">
                      <div className="flex items-center justify-between">
                        <div>
                          <span className="font-mono text-xs font-semibold text-indigo-300">
                            module.managed_nodes.docker_container.this
                          </span>
                          <p className="text-xs text-slate-400 mt-0.5">
                            Dynamically provisioned via <span className="font-mono text-slate-300">for_each = var.nodes</span>
                          </p>
                        </div>
                        <span className="text-xs font-semibold px-2 py-1 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                          9 Containers
                        </span>
                      </div>

                      {/* 9 Node Cards Grid */}
                      <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-800">
                        {managedInstances.map((inst) => (
                          <div
                            key={inst.name}
                            onClick={() => onSelectResource && onSelectResource(inst)}
                            className="p-2 rounded bg-slate-900 border border-slate-800 hover:border-indigo-500 cursor-pointer text-left transition-colors"
                          >
                            <p className="font-mono text-xs font-semibold text-slate-200">{inst.name}</p>
                            <p className="text-[10px] text-slate-400 truncate">{inst.role}</p>
                            <p className="font-mono text-[10px] text-emerald-400">{inst.ip_address}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Raw Graph DOT section */}
              <div className="p-4 rounded-xl bg-slate-900/40 border border-slate-800">
                <details className="text-xs text-slate-400">
                  <summary className="cursor-pointer font-medium text-slate-300 hover:text-indigo-300 select-none">
                    View raw DOT format from `terraform graph`
                  </summary>
                  <pre className="mt-3 p-3 rounded bg-slate-950 font-mono text-[11px] text-slate-300 overflow-x-auto border border-slate-800">
                    {graphData.raw_dot}
                  </pre>
                </details>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Slide-over Detail Panel for Selected File */}
      {selectedFile && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm animate-fadeIn">
          <div className="w-full max-w-2xl bg-[#090d16] border-l border-panelBorder h-full flex flex-col shadow-2xl">
            {/* Header */}
            <div className="p-5 border-b border-panelBorder flex items-center justify-between bg-slate-900/60">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-indigo-600/20 border border-indigo-500/40 flex items-center justify-center text-indigo-400 font-mono text-xs">
                  TF
                </div>
                <div>
                  <h3 className="font-mono text-sm font-semibold text-slate-100">
                    {selectedFile.filename}
                  </h3>
                  <p className="text-xs text-slate-400">{selectedFile.purpose}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedFile(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-6">
              {/* Key Walkthrough Explanations */}
              {(selectedFile.key_explanations || []).length > 0 && (
                <div className="space-y-3">
                  <h4 className="text-xs uppercase tracking-wider font-semibold text-slate-400 flex items-center gap-2">
                    <Info className="w-3.5 h-3.5 text-indigo-400" /> Key Architectural Blocks
                  </h4>
                  <div className="space-y-2.5">
                    {selectedFile.key_explanations.map((expl, idx) => (
                      <div
                        key={idx}
                        className="p-3.5 rounded-xl bg-slate-900/80 border border-slate-800 space-y-2"
                      >
                        <p className="text-xs font-semibold text-indigo-300">{expl.section}</p>
                        <pre className="p-2 rounded bg-slate-950 font-mono text-[11px] text-cyan-300 border border-slate-800 overflow-x-auto whitespace-pre-wrap">
                          {expl.code}
                        </pre>
                        <p className="text-xs text-slate-400 leading-relaxed">{expl.explanation}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Connections */}
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded-lg bg-slate-900/60 border border-slate-800">
                  <span className="text-[10px] uppercase font-semibold text-slate-500">Upstream Dependencies:</span>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {(selectedFile.upstream || []).length > 0 ? (
                      selectedFile.upstream.map((u) => (
                        <span key={u} className="px-2 py-0.5 rounded bg-slate-950 text-slate-300 font-mono text-[11px] border border-slate-800">
                          {u}
                        </span>
                      ))
                    ) : (
                      <span className="text-xs text-slate-500 italic">None (Root Definition)</span>
                    )}
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-slate-900/60 border border-slate-800">
                  <span className="text-[10px] uppercase font-semibold text-slate-500">Downstream Consumers:</span>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {(selectedFile.downstream || []).length > 0 ? (
                      selectedFile.downstream.map((d) => (
                        <span key={d} className="px-2 py-0.5 rounded bg-slate-950 text-indigo-300 font-mono text-[11px] border border-slate-800">
                          {d}
                        </span>
                      ))
                    ) : (
                      <span className="text-xs text-slate-500 italic">Terminal Output</span>
                    )}
                  </div>
                </div>
              </div>

              {/* Full Source Code */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs uppercase tracking-wider font-semibold text-slate-400 flex items-center gap-2">
                    <Code2 className="w-3.5 h-3.5 text-indigo-400" /> Full File Content ({selectedFile.lines_count} lines)
                  </h4>
                </div>
                <div className="rounded-xl border border-slate-800 bg-[#050810] p-3 overflow-x-auto max-h-96">
                  <pre className="font-mono text-xs text-slate-300 leading-relaxed">
                    {selectedFile.content}
                  </pre>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="p-4 border-t border-panelBorder bg-slate-900/40 flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedFile(null)}
                className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200"
              >
                Close Inspector
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Slide-over Detail Panel for Selected Stage */}
      {selectedStage && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm animate-fadeIn">
          <div className="w-full max-w-lg bg-[#090d16] border-l border-panelBorder h-full flex flex-col shadow-2xl">
            <div className="p-5 border-b border-panelBorder flex items-center justify-between bg-slate-900/60">
              <div>
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                  Stage {selectedStage.number} of 12
                </span>
                <h3 className="text-base font-semibold text-slate-100 mt-1">
                  {selectedStage.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedStage(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-6">
              <div>
                <h4 className="text-xs uppercase tracking-wider font-semibold text-slate-400 mb-1">
                  Role in This Project
                </h4>
                <p className="text-sm text-slate-300 leading-relaxed bg-slate-900/60 p-3.5 rounded-xl border border-slate-800">
                  {selectedStage.description}
                </p>
              </div>

              <div className="space-y-3">
                <div className="p-3 rounded-lg bg-slate-900/60 border border-slate-800">
                  <p className="text-[10px] uppercase font-semibold text-slate-500">Inputs Consumed:</p>
                  <ul className="mt-1.5 space-y-1">
                    {(selectedStage.inputs || []).map((inp) => (
                      <li key={inp} className="text-xs text-slate-300 flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-cyan-400" />
                        {inp}
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="p-3 rounded-lg bg-slate-900/60 border border-slate-800">
                  <p className="text-[10px] uppercase font-semibold text-slate-500">Outputs Produced:</p>
                  <ul className="mt-1.5 space-y-1">
                    {(selectedStage.outputs || []).map((out) => (
                      <li key={out} className="text-xs text-emerald-300 flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                        {out}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              {(selectedStage.files || []).length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs uppercase tracking-wider font-semibold text-slate-400">
                    Manifests Evaluated During This Stage:
                  </p>
                  <div className="space-y-1.5">
                    {selectedStage.files.map((f) => (
                      <button
                        key={f}
                        type="button"
                        onClick={() => {
                          const fileObj = filesData[f];
                          if (fileObj) {
                            setSelectedStage(null);
                            setSelectedFile(fileObj);
                          }
                        }}
                        className="w-full text-left p-2.5 rounded-lg bg-slate-950 hover:bg-slate-900 border border-slate-800 flex items-center justify-between text-xs font-mono text-indigo-300 transition-colors"
                      >
                        <span>{f}</span>
                        <ChevronRight className="w-3.5 h-3.5 text-slate-500" />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="p-4 border-t border-panelBorder bg-slate-900/40 flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedStage(null)}
                className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200"
              >
                Close Stage Details
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
