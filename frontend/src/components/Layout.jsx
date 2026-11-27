import { useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import {
  Activity,
  Box,
  ChevronRight,
  Cpu,
  FileCode2,
  GitBranch,
  Layers,
  LayoutDashboard,
  Lightbulb,
  Menu,
  PackageCheck,
  Settings,
  ShieldCheck,
  X
} from "lucide-react";
import StatusBadge from "./StatusBadge";

const NAV_ITEMS = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard },
  { to: "/infrastructure", label: "Infrastructure / Docker", icon: Box },
  { to: "/terraform", label: "Terraform", icon: Layers },
  { to: "/puppet", label: "Puppet Config", icon: FileCode2 },
  { to: "/deployments", label: "Software Deployment", icon: PackageCheck },
  { to: "/jenkins", label: "Jenkins CI/CD", icon: GitBranch },
  { to: "/nagios", label: "Nagios Monitoring", icon: Activity },
  { to: "/logs", label: "Logs & Audit", icon: ShieldCheck },
  { to: "/recommendations", label: "Recommendations", icon: Lightbulb },
  { to: "/settings", label: "Settings", icon: Settings }
];

export default function Layout({ children, apiHealth, lastUpdated }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const currentNav = NAV_ITEMS.find((item) => item.to === location.pathname) || NAV_ITEMS[0];

  return (
    <div className="min-h-screen bg-canvas text-slate-100 flex">
      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-[#0d1424] border-r border-panelBorder transform transition-transform lg:static lg:translate-x-0 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="h-16 px-4 flex items-center justify-between border-b border-panelBorder">
          <div className="flex items-center gap-2.5">
            <Cpu className="w-6 h-6 text-cyan-400" />
            <div>
              <p className="text-sm font-semibold leading-tight">DevOps Command</p>
              <p className="text-[11px] text-slate-400">10-Node Control Plane</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="lg:hidden p-1 text-slate-400 hover:text-white"
            aria-label="Close navigation"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="p-3 space-y-1 overflow-y-auto h-[calc(100vh-4rem)]">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === "/"}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors ${
                  isActive
                    ? "bg-cyan-500/15 text-cyan-300 border border-cyan-500/30"
                    : "text-slate-300 hover:bg-slate-800/70 hover:text-white border border-transparent"
                }`
              }
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{label}</span>
            </NavLink>
          ))}
        </nav>
      </aside>

      {/* Main column */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 px-4 lg:px-6 border-b border-panelBorder bg-[#0d1424]/80 backdrop-blur flex items-center justify-between sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-lg bg-slate-800 text-slate-300"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-1.5 text-xs text-slate-400 truncate">
              <span>Command Center</span>
              <ChevronRight className="w-3.5 h-3.5 text-slate-600" />
              <span className="text-slate-100 font-medium">{currentNav.label}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {lastUpdated && (
              <span className="text-[11px] text-slate-400 hidden md:inline">
                Updated: {new Date(lastUpdated).toLocaleTimeString()}
              </span>
            )}
            <StatusBadge
              status={apiHealth?.status === "ok" ? "connected" : "not_connected"}
              label={apiHealth?.status === "ok" ? `API: Online (${apiHealth.database_backend})` : "API: Offline"}
            />
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6 max-w-7xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
