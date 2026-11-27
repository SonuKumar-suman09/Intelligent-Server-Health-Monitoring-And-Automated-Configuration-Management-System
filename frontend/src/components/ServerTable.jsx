import StatusBadge from "./StatusBadge";

const ROLES = [
  "",
  "nginx_web",
  "postgres_db",
  "nodejs_app",
  "redis_cache",
  "worker_node",
  "backup_node"
];

export default function ServerTable({
  servers = [],
  search = "",
  onSearchChange,
  roleFilter = "",
  onRoleFilterChange,
  statusFilter = "",
  onStatusFilterChange,
  loading = false
}) {
  return (
    <div className="bg-panel border border-panelBorder rounded-xl overflow-hidden">
      <div className="p-4 border-b border-panelBorder flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-100">Managed Server Inventory</h2>
          <p className="text-xs text-slate-400">
            Showing {servers.length} nodes (Docker + Terraform + Puppet + Nagios)
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {onRoleFilterChange && (
            <select
              value={roleFilter}
              onChange={(e) => onRoleFilterChange(e.target.value)}
              className="px-2.5 py-1.5 text-xs rounded-lg bg-slate-900 border border-slate-700 text-slate-200 focus:outline-none focus:border-cyan-500"
            >
              {ROLES.map((r) => (
                <option key={r || "all"} value={r}>
                  {r ? `Role: ${r}` : "All Roles"}
                </option>
              ))}
            </select>
          )}
          {onStatusFilterChange && (
            <select
              value={statusFilter}
              onChange={(e) => onStatusFilterChange(e.target.value)}
              className="px-2.5 py-1.5 text-xs rounded-lg bg-slate-900 border border-slate-700 text-slate-200 focus:outline-none focus:border-cyan-500"
            >
              <option value="">All Health</option>
              <option value="healthy">Healthy</option>
              <option value="unhealthy">Unhealthy</option>
            </select>
          )}
          {onSearchChange && (
            <input
              type="text"
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Filter node, IP, or role..."
              className="px-3 py-1.5 text-xs rounded-lg bg-slate-900 border border-slate-700 text-slate-100 placeholder-slate-500 focus:outline-none focus:border-cyan-500"
            />
          )}
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-900/70 text-xs uppercase text-slate-400 border-b border-panelBorder">
            <tr>
              <th className="px-4 py-3">Node</th>
              <th className="px-4 py-3">IP Address</th>
              <th className="px-4 py-3">Role</th>
              <th className="px-4 py-3">Provisioner</th>
              <th className="px-4 py-3">Health</th>
              <th className="px-4 py-3">CPU</th>
              <th className="px-4 py-3">Memory</th>
              <th className="px-4 py-3">Alerts</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-panelBorder">
            {loading && servers.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                  Loading live server inventory...
                </td>
              </tr>
            ) : servers.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                  No managed nodes match the current filters.
                </td>
              </tr>
            ) : (
              servers.map((srv) => (
                <tr key={srv.name} className="hover:bg-slate-800/40">
                  <td className="px-4 py-3 font-medium text-slate-100">{srv.name}</td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-300">{srv.ip_address || "—"}</td>
                  <td className="px-4 py-3 text-slate-300">{srv.role}</td>
                  <td className="px-4 py-3 text-xs text-slate-400">{srv.provisioner}</td>
                  <td className="px-4 py-3">
                    <StatusBadge status={srv.health} />
                  </td>
                  <td className="px-4 py-3 text-slate-300">
                    {srv.cpu_pct !== null && srv.cpu_pct !== undefined ? `${srv.cpu_pct}%` : "N/A"}
                  </td>
                  <td className="px-4 py-3 text-slate-300">
                    {srv.memory_pct !== null && srv.memory_pct !== undefined ? `${srv.memory_pct}%` : "N/A"}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge
                      status={srv.alert_count > 0 ? "warning" : "ok"}
                      label={srv.alert_count > 0 ? `${srv.alert_count} alert(s)` : "0"}
                    />
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
