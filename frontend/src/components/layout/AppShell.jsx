import { useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { UserButton } from "@clerk/react";
import { useQuery } from "@tanstack/react-query";
import axios from "axios";
import { KeyRound, LayoutDashboard, Menu, ScanSearch, Sparkles, UserCheck, X } from "lucide-react";
import { API } from "@/lib/api";
import { cn } from "@/lib/utils";

const NAV = [
  { to: "/", label: "Overview", icon: LayoutDashboard, testid: "nav-item-overview", end: true },
  { to: "/profile", label: "My Profile", icon: UserCheck, testid: "nav-item-profile" },
  { to: "/jobs", label: "Job Analysis", icon: ScanSearch, testid: "nav-item-job-analysis" },
  { to: "/assistant", label: "Application Assistant", icon: Sparkles, testid: "nav-item-application-assistant" },
  { to: "/settings", label: "Settings & Extension", icon: KeyRound, testid: "nav-item-settings" },
];

function HealthBadge() {
  const { data, isError } = useQuery({
    queryKey: ["health"],
    queryFn: async () => (await axios.get(`${API}/health`, { timeout: 8000 })).data,
    refetchInterval: 60000,
  });
  const ok = data?.status === "ok" && !isError;
  return (
    <span data-testid="api-status-badge" className="inline-flex items-center gap-1.5 rounded-md border border-border px-2 py-1 font-mono text-[11px] text-muted-foreground">
      <span className={cn("h-1.5 w-1.5 rounded-full", ok ? "bg-emerald-500" : data || isError ? "bg-red-500" : "bg-slate-500")} />
      {ok ? "API online" : isError || data ? "API degraded" : "checking"}
    </span>
  );
}

function Sidebar({ onNavigate }) {
  return (
    <nav className="flex h-full flex-col gap-1 p-3">
      <div className="mb-6 flex items-center gap-2.5 px-2 pt-2 font-display text-[15px] font-semibold">
        <span className="grid h-7 w-7 place-items-center rounded-md border border-blue-500/40 bg-blue-500/10 text-blue-400">S</span>
        SmartApply AI
      </div>
      {NAV.map(({ to, label, icon: Icon, testid, end }) => (
        <NavLink key={to} to={to} end={end} onClick={onNavigate} data-testid={testid}
          className={({ isActive }) => cn("flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm transition-colors",
            isActive ? "bg-accent text-foreground" : "text-muted-foreground hover:bg-secondary hover:text-foreground")}>
          <Icon className="h-4 w-4" /> {label}
        </NavLink>
      ))}
      <div className="mt-auto rounded-md border border-border p-3 text-xs text-muted-foreground">
        SmartApply never submits an application. You review and submit every form yourself.
      </div>
    </nav>
  );
}

export default function AppShell() {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const current = NAV.find((n) => (n.end ? pathname === n.to : pathname.startsWith(n.to)));
  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 hidden h-screen w-[248px] flex-none border-r border-border bg-card lg:block"><Sidebar /></aside>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/60" onClick={() => setOpen(false)} />
          <aside className="absolute left-0 top-0 h-full w-[260px] border-r border-border bg-card"><Sidebar onNavigate={() => setOpen(false)} /></aside>
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-border bg-background/95 px-4 backdrop-blur sm:px-8">
          <div className="flex items-center gap-3">
            <button className="rounded-md p-1.5 text-muted-foreground hover:bg-secondary lg:hidden" onClick={() => setOpen(true)} data-testid="mobile-nav-toggle" aria-label="Open navigation">
              {open ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
            <span className="text-sm text-muted-foreground">SmartApply <span className="mx-1.5 text-border">/</span><span className="text-foreground">{current?.label || "Overview"}</span></span>
          </div>
          <div className="flex items-center gap-3">
            <HealthBadge />
            <div data-testid="user-menu"><UserButton /></div>
          </div>
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-8 fade-up" key={pathname}>
          <Outlet />
        </main>
      </div>
    </div>
  );
}
