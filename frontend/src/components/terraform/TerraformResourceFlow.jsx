import { useState } from "react";
import {
  Layers,
  Container,
  Cpu,
  HardDrive,
  CheckCircle2,
  ShieldAlert,
  X,
  ExternalLink,
  Lock,
  ArrowRight,
  Info,
  Server
} from "lucide-react";
import StatusBadge from "../StatusBadge";

export default function TerraformResourceFlow({
  managedNodes = [],
  composeOwned = [],
  driftItems = [],
  selectedResource = null,
  onSelectResource = () => {}
}) {
  const [activeTab, setActiveTab] = useState("all"); // 'all' | 'terraform' | 'compose'

  const composeServers = [
    {
      name: "node-01",
      role: "nginx-web",
      ip_address: "10.240.0.101",
      container_id: "node-01",
      memory_mb: 512,
      cpus: "1.0",
      ownership: "docker-compose",
      live_status: "running",
      in_sync: true,
      reason: "Compose-managed primary web ingress. Explicitly excluded from Terraform by validation condition: !contains(keys(var.nodes), 'node-01')."
    },
    {
      name: "puppet-server",
      role: "configuration-master",
      ip_address: "10.240.0.10",
      container_id: "puppet-server",
      memory_mb: 2048,
      cpus: "2.0",
      ownership: "docker-compose",
      live_status: "running",
      in_sync: true,
      reason: "Puppet Master and Root CA server. Managed by docker-compose.yml on devops-infra-net."
    },
    {
      name: "nagios-server",
      role: "monitoring-server",
      ip_address: "10.240.0.20",
      container_id: "nagios-server",
      memory_mb: 512,
      cpus: "0.5",
      ownership: "docker-compose",
      live_status: "running",
      in_sync: true,
      reason: "Nagios Core 4 monitoring host. Managed by docker-compose.yml on devops-infra-net."
    }
  ];

  return (
    <div className="space-y-6">
      {/* Ownership Boundary Explanation Banner */}
      <div className="p-4 rounded-xl bg-slate-900/80 border border-panelBorder flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
            <Layers className="w-4 h-4 text-indigo-400" />
            Infrastructure Ownership Boundaries
          </h3>
          <p className="text-xs text-slate-400 mt-1 max-w-3xl leading-relaxed">
            Terraform manages <strong className="text-emerald-400">9 containers (node-02 through node-10)</strong> via{" "}
            <span className="font-mono text-slate-300">modules/managed_nodes</span>. Docker Compose manages{" "}
            <strong className="text-cyan-400">3 core containers (node-01, puppet-server, nagios-server)</strong>.
            Terraform configuration strictly enforces this boundary and never touches Compose resources.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="px-3 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-center">
            <span className="block text-xs font-semibold text-emerald-400 font-mono">
              {managedNodes.length} Nodes
            </span>
            <span className="text-[10px] text-slate-400 uppercase tracking-wider">Terraform</span>
          </div>
          <div className="px-3 py-1.5 rounded-lg bg-cyan-500/15 border border-cyan-500/30 text-center">
            <span className="block text-xs font-semibold text-cyan-400 font-mono">
              {composeServers.length} Nodes
            </span>
            <span className="text-[10px] text-slate-400 uppercase tracking-wider">Compose</span>
          </div>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-2 border-b border-panelBorder pb-3">
        <button
          type="button"
          onClick={() => setActiveTab("all")}
          className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
            activeTab === "all"
              ? "bg-slate-800 text-slate-100 border border-slate-700"
              : "text-slate-400 hover:text-slate-200"
          }`}
        >
          All Project Infrastructure (12)
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("terraform")}
          className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
            activeTab === "terraform"
              ? "bg-emerald-950/40 text-emerald-300 border border-emerald-500/40"
              : "text-slate-400 hover:text-slate-200"
          }`}
        >
          Terraform Managed (9)
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("compose")}
          className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
            activeTab === "compose"
              ? "bg-cyan-950/40 text-cyan-300 border border-cyan-500/40"
              : "text-slate-400 hover:text-slate-200"
          }`}
        >
          Docker Compose Owned (3 Excluded)
        </button>
      </div>

      {/* Grid of Resource Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {/* Terraform Managed Nodes */}
        {(activeTab === "all" || activeTab === "terraform") &&
          managedNodes.map((n) => {
            const isSelected = selectedResource?.name === n.name;
            return (
              <div
                key={n.name}
                onClick={() => onSelectResource(n)}
                className={`p-4 rounded-xl border transition-all cursor-pointer relative ${
                  isSelected
                    ? "bg-slate-900 border-emerald-400 ring-2 ring-emerald-500/30 shadow-lg shadow-emerald-950/50"
                    : "bg-slate-900/60 border-slate-800 hover:bg-slate-900 hover:border-slate-700"
                }`}
              >
                {/* Header */}
                <div className="flex items-start justify-between mb-2">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                      <Container className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="font-mono text-sm font-semibold text-slate-100 flex items-center gap-1.5">
                        {n.name}
                        <span className="text-[10px] font-sans font-normal px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                          Terraform
                        </span>
                      </h4>
                      <p className="text-[11px] text-slate-400">{n.role}</p>
                    </div>
                  </div>
                  <StatusBadge status={n.live_status || "unknown"} />
                </div>

                {/* Resource Address */}
                <div className="mb-3 px-2 py-1 rounded bg-slate-950 border border-slate-800 text-[10px] font-mono text-indigo-300 truncate">
                  module.managed_nodes.docker_container.this["{n.name}"]
                </div>

                {/* Specifications Grid */}
                <div className="grid grid-cols-2 gap-2 text-xs pt-2 border-t border-slate-800/80 mb-3">
                  <div>
                    <span className="text-[10px] text-slate-500 uppercase font-semibold">Static IP:</span>
                    <p className="font-mono text-slate-200 mt-0.5">{n.live_ip || "—"}</p>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 uppercase font-semibold">Network:</span>
                    <p className="font-mono text-slate-200 mt-0.5">devops-infra-net</p>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 uppercase font-semibold">Allocated Memory:</span>
                    <p className="font-mono text-slate-200 mt-0.5">{n.memory_mb} MB</p>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 uppercase font-semibold">Allocated CPU:</span>
                    <p className="font-mono text-slate-200 mt-0.5">{n.cpus || "0.5"} cores</p>
                  </div>
                </div>

                {/* Sync & State Status */}
                <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between text-[11px]">
                  <span className="text-slate-400 font-mono">
                    ID: <span className="text-slate-300">{n.container_id}</span>
                  </span>
                  {n.in_sync ? (
                    <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
                      <CheckCircle2 className="w-3.5 h-3.5" /> In Sync
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-amber-400 font-medium">
                      <ShieldAlert className="w-3.5 h-3.5" /> State Drift
                    </span>
                  )}
                </div>
              </div>
            );
          })}

        {/* Compose Owned Nodes */}
        {(activeTab === "all" || activeTab === "compose") &&
          composeServers.map((s) => (
            <div
              key={s.name}
              className="p-4 rounded-xl border border-cyan-500/20 bg-slate-900/40 relative opacity-85 hover:opacity-100 transition-opacity"
            >
              <div className="flex items-start justify-between mb-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
                    <Server className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="font-mono text-sm font-semibold text-slate-100 flex items-center gap-1.5">
                      {s.name}
                      <span className="text-[10px] font-sans font-normal px-1.5 py-0.2 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
                        Compose Owned
                      </span>
                    </h4>
                    <p className="text-[11px] text-slate-400">{s.role}</p>
                  </div>
                </div>
                <StatusBadge status="running" />
              </div>

              <div className="mb-3 px-2 py-1 rounded bg-slate-950 border border-slate-800 text-[10px] font-mono text-cyan-300 truncate flex items-center justify-between">
                <span>Excluded from Terraform</span>
                <Lock className="w-3 h-3 text-cyan-400" />
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs pt-2 border-t border-slate-800/80 mb-3">
                <div>
                  <span className="text-[10px] text-slate-500 uppercase font-semibold">Static IP:</span>
                  <p className="font-mono text-slate-200 mt-0.5">{s.ip_address}</p>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 uppercase font-semibold">Network:</span>
                  <p className="font-mono text-slate-200 mt-0.5">devops-infra-net</p>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 uppercase font-semibold">Allocated Memory:</span>
                  <p className="font-mono text-slate-200 mt-0.5">{s.memory_mb} MB</p>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 uppercase font-semibold">Allocated CPU:</span>
                  <p className="font-mono text-slate-200 mt-0.5">{s.cpus} cores</p>
                </div>
              </div>

              <p className="pt-2 border-t border-slate-800/80 text-[11px] text-slate-400 leading-relaxed">
                {s.reason}
              </p>
            </div>
          ))}
      </div>

      {/* Selected Resource Detail Modal */}
      {selectedResource && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm animate-fadeIn">
          <div className="w-full max-w-lg bg-[#090d16] border-l border-panelBorder h-full flex flex-col shadow-2xl">
            <div className="p-5 border-b border-panelBorder flex items-center justify-between bg-slate-900/60">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400">
                  <Container className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-mono text-sm font-semibold text-slate-100">
                    {selectedResource.name}
                  </h3>
                  <p className="text-xs text-slate-400">Terraform Managed Resource Address</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onSelectResource(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-6">
              {/* Resource Address Card */}
              <div className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 space-y-1">
                <span className="text-[10px] uppercase font-semibold text-slate-500">
                  Terraform State Resource Address:
                </span>
                <p className="font-mono text-xs text-indigo-300 break-all">
                  module.managed_nodes.docker_container.this["{selectedResource.name}"]
                </p>
              </div>

              {/* Attributes Table */}
              <div className="space-y-2">
                <h4 className="text-xs uppercase tracking-wider font-semibold text-slate-400">
                  Container State Attributes
                </h4>
                <div className="rounded-xl border border-slate-800 overflow-hidden divide-y divide-slate-800 text-xs">
                  <div className="p-2.5 bg-slate-950 flex justify-between">
                    <span className="text-slate-400">Container ID:</span>
                    <span className="font-mono text-slate-200">{selectedResource.container_id}</span>
                  </div>
                  <div className="p-2.5 bg-slate-950 flex justify-between">
                    <span className="text-slate-400">Hostname:</span>
                    <span className="font-mono text-slate-200">
                      {selectedResource.hostname || `${selectedResource.name}.infra.internal`}
                    </span>
                  </div>
                  <div className="p-2.5 bg-slate-950 flex justify-between">
                    <span className="text-slate-400">Assigned IPv4:</span>
                    <span className="font-mono text-emerald-400">{selectedResource.live_ip}</span>
                  </div>
                  <div className="p-2.5 bg-slate-950 flex justify-between">
                    <span className="text-slate-400">Attached Network:</span>
                    <span className="font-mono text-slate-200">devops-infra-net</span>
                  </div>
                  <div className="p-2.5 bg-slate-950 flex justify-between">
                    <span className="text-slate-400">Role / Workload:</span>
                    <span className="font-mono text-cyan-300">{selectedResource.role}</span>
                  </div>
                  <div className="p-2.5 bg-slate-950 flex justify-between">
                    <span className="text-slate-400">Memory Limit:</span>
                    <span className="font-mono text-slate-200">{selectedResource.memory_mb} MB</span>
                  </div>
                  <div className="p-2.5 bg-slate-950 flex justify-between">
                    <span className="text-slate-400">CPU Allocation:</span>
                    <span className="font-mono text-slate-200">{selectedResource.cpus} cores</span>
                  </div>
                  <div className="p-2.5 bg-slate-950 flex justify-between">
                    <span className="text-slate-400">Provider Plugin:</span>
                    <span className="font-mono text-slate-300">registry.terraform.io/kreuzwerker/docker</span>
                  </div>
                </div>
              </div>

              {/* Exact HCL Declaration */}
              <div className="space-y-2">
                <h4 className="text-xs uppercase tracking-wider font-semibold text-slate-400 flex items-center gap-1.5">
                  <Info className="w-3.5 h-3.5 text-indigo-400" />
                  HCL Instantiation in modules/managed_nodes/main.tf
                </h4>
                <pre className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 font-mono text-[11px] text-slate-300 leading-relaxed overflow-x-auto whitespace-pre-wrap">
{`resource "docker_container" "this" {
  name     = "${selectedResource.name}"
  hostname = "${selectedResource.hostname || `${selectedResource.name}.infra.internal`}"
  image    = var.image_id
  restart  = "unless-stopped"
  must_run = true

  memory = ${selectedResource.memory_mb}
  cpus   = "${selectedResource.cpus || "0.5"}"

  networks_advanced {
    name         = var.network_name
    ipv4_address = "${selectedResource.live_ip}"
    aliases      = ["${selectedResource.name}", "${selectedResource.name}.infra.internal"]
  }

  labels {
    label = "managed_by"
    value = "terraform"
  }
}`}
                </pre>
              </div>
            </div>

            <div className="p-4 border-t border-panelBorder bg-slate-900/40 flex justify-end">
              <button
                type="button"
                onClick={() => onSelectResource(null)}
                className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200"
              >
                Close Resource
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
