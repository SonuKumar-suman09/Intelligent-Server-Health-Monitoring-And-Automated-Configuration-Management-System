import { useState, useMemo } from "react";
import {
  Terminal,
  Copy,
  Download,
  Search,
  Check,
  Maximize2,
  Minimize2,
  Filter,
  ShieldCheck,
  RefreshCw
} from "lucide-react";

export default function TerraformTerminalLogs({
  rawOutput = "",
  stages = [],
  exitCode = 0,
  timestamp = null
}) {
  const [searchTerm, setSearchTerm] = useState("");
  const [copied, setCopied] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [activeGroup, setActiveGroup] = useState("all"); // 'all' | 'plan' | 'validate' | 'stages'

  // Assemble logs with timestamps
  const structuredLogs = useMemo(() => {
    const list = [];
    const baseTime = timestamp ? new Date(timestamp).getTime() : Date.now();

    // Add stage execution logs
    stages.forEach((s, idx) => {
      if (s.logs) {
        const stageTime = new Date(baseTime + idx * 500).toLocaleTimeString();
        s.logs.splitlines ? s.logs.splitlines() : s.logs.split("\n").forEach((line) => {
          if (line.trim()) {
            list.push({
              time: stageTime,
              group: s.name.toLowerCase().includes("validation") ? "validate" : "stages",
              stage: s.name,
              text: line,
              isError: line.toLowerCase().includes("error") || line.toLowerCase().includes("failed"),
              isWarning: line.toLowerCase().includes("warning"),
              isSuccess: line.toLowerCase().includes("success") || line.toLowerCase().includes("passed") || line.toLowerCase().includes("completed")
            });
          }
        });
      }
    });

    // Add raw plan output lines
    if (rawOutput) {
      rawOutput.split("\n").forEach((line, idx) => {
        if (line.trim()) {
          const lineTime = new Date(baseTime + 3000 + idx * 10).toLocaleTimeString();
          list.push({
            time: lineTime,
            group: "plan",
            stage: "Terraform Plan",
            text: line,
            isError: line.toLowerCase().includes("error:"),
            isWarning: line.toLowerCase().includes("warning:"),
            isSuccess: line.includes("Plan:") || line.includes("Read complete") || line.includes("Refreshing state")
          });
        }
      });
    }

    return list;
  }, [rawOutput, stages, timestamp]);

  const filteredLogs = useMemo(() => {
    let result = structuredLogs;
    if (activeGroup !== "all") {
      result = result.filter((l) => l.group === activeGroup);
    }
    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      result = result.filter((l) => l.text.toLowerCase().includes(term) || l.stage.toLowerCase().includes(term));
    }
    return result;
  }, [structuredLogs, activeGroup, searchTerm]);

  const handleCopy = () => {
    const text = filteredLogs.map((l) => `[${l.time}] [${l.stage}] ${l.text}`).join("\n");
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = () => {
    const text = filteredLogs.map((l) => `[${l.time}] [${l.stage}] ${l.text}`).join("\n");
    const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `terraform-execution-${Date.now()}.log`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      {/* Header & Controls */}
      <div className="p-3.5 bg-panel border border-panelBorder rounded-xl flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Terminal className="w-4 h-4 text-indigo-400" />
          <h3 className="text-sm font-semibold text-slate-100">
            Terraform Command & Execution Terminal
          </h3>
          <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-400">
            Exit Code: {exitCode}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Group Filter */}
          <div className="inline-flex p-0.5 bg-slate-900 border border-slate-800 rounded-lg text-xs">
            <button
              type="button"
              onClick={() => setActiveGroup("all")}
              className={`px-2.5 py-1 rounded-md ${
                activeGroup === "all" ? "bg-indigo-600 text-white" : "text-slate-400 hover:text-slate-200"
              }`}
            >
              All ({structuredLogs.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveGroup("plan")}
              className={`px-2.5 py-1 rounded-md ${
                activeGroup === "plan" ? "bg-indigo-600 text-white" : "text-slate-400 hover:text-slate-200"
              }`}
            >
              Plan Output
            </button>
            <button
              type="button"
              onClick={() => setActiveGroup("validate")}
              className={`px-2.5 py-1 rounded-md ${
                activeGroup === "validate" ? "bg-indigo-600 text-white" : "text-slate-400 hover:text-slate-200"
              }`}
            >
              Validation
            </button>
          </div>

          {/* Search Box */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Filter logs..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-8 pr-3 py-1 text-xs bg-slate-900 border border-slate-800 rounded-lg text-slate-200 focus:outline-none focus:border-indigo-500 w-36 sm:w-48"
            />
          </div>

          {/* Copy Button */}
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium border border-slate-700"
            title="Copy logs to clipboard"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? "Copied!" : "Copy"}
          </button>

          {/* Download Button */}
          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium border border-slate-700"
            title="Download log file"
          >
            <Download className="w-3.5 h-3.5" />
            Download
          </button>

          {/* Expand/Collapse */}
          <button
            type="button"
            onClick={() => setIsExpanded(!isExpanded)}
            className="p-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700"
            title={isExpanded ? "Collapse" : "Expand"}
          >
            {isExpanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Terminal Display */}
      <div
        className={`rounded-xl border border-slate-800 bg-[#040711] overflow-hidden flex flex-col font-mono text-xs transition-all ${
          isExpanded ? "h-[650px]" : "h-[380px]"
        }`}
      >
        {/* Terminal Header Bar */}
        <div className="px-4 py-2 bg-slate-900/80 border-b border-slate-800/80 flex items-center justify-between text-[11px] text-slate-400">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500/80 inline-block" />
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500/80 inline-block" />
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500/80 inline-block" />
            <span className="ml-2 font-mono text-slate-400">hashicorp/terraform:v1.17.2 — /app/terraform</span>
          </div>
          <span>{filteredLogs.length} lines logged</span>
        </div>

        {/* Log Lines Area */}
        <div className="flex-1 p-3.5 overflow-y-auto space-y-1 select-text">
          {filteredLogs.length > 0 ? (
            filteredLogs.map((log, idx) => (
              <div
                key={idx}
                className={`flex items-start gap-2 leading-relaxed ${
                  log.isError
                    ? "text-rose-400 bg-rose-950/20 px-1 rounded"
                    : log.isWarning
                    ? "text-amber-300 bg-amber-950/20 px-1 rounded"
                    : log.text.startsWith("~")
                    ? "text-amber-300"
                    : log.text.startsWith("+")
                    ? "text-emerald-400"
                    : log.text.startsWith("-")
                    ? "text-rose-400"
                    : "text-slate-300"
                }`}
              >
                <span className="text-slate-600 select-none text-[10px] w-16 shrink-0">{log.time}</span>
                <span className="text-slate-500 select-none text-[10px] w-24 shrink-0 truncate">[{log.stage}]</span>
                <span className="whitespace-pre-wrap break-all flex-1">{log.text}</span>
              </div>
            ))
          ) : (
            <div className="p-8 text-center text-slate-500 italic">
              No logs matched the filter "{searchTerm}".
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
