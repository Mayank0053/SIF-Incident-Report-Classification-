import React, { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  Cpu,
  Database,
  Download,
  FileSearch,
  FileSpreadsheet,
  History,
  Layers,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  ShieldAlert,
  UserCheck,
  X,
} from 'lucide-react';
import { API_BASE_URL, safetyApi } from '../api/client';

const navItems = [
  { to: '/hub', label: 'All-in-One Hub', desc: 'Everything in one view', icon: Layers },
  { to: '/', label: 'Overview Dashboard', desc: 'KPIs & risk trends', icon: Activity },
  { to: '/analyze', label: 'Analyze Incident', desc: 'Single narrative AI', icon: FileSearch },
  { to: '/batch', label: 'Batch Analysis', desc: 'Bulk CSV upload', icon: FileSpreadsheet },
  { to: '/history', label: 'Incident History', desc: 'Searchable case log', icon: History },
  { to: '/models', label: 'Model Performance', desc: 'Metrics & thresholds', icon: Cpu },
  { to: '/reports', label: 'Reports & Analytics', desc: 'Exports & 10 demos', icon: BarChart3 },
  { to: '/settings', label: 'Settings', desc: 'Model & system config', icon: Settings },
];

export const Layout: React.FC = () => {
  const navigate = useNavigate();
  const [health, setHealth] = useState<{
    status: string;
    active_model_key: string;
    active_threshold: number;
  } | null>(null);
  const [backendOnline, setBackendOnline] = useState<boolean>(false);
  const [healthChecked, setHealthChecked] = useState<boolean>(false);
  const [collapsed, setCollapsed] = useState<boolean>(false);
  const [mobileOpen, setMobileOpen] = useState<boolean>(false);
  const [quickQuery, setQuickQuery] = useState<string>('');

  const checkHealth = async () => {
    try {
      const data = await safetyApi.getHealth();
      setHealth(data);
      setBackendOnline(data.status === 'healthy');
    } catch {
      setBackendOnline(false);
    } finally {
      setHealthChecked(true);
    }
  };

  useEffect(() => {
    checkHealth();
    const timer = setInterval(checkHealth, 15000);
    return () => clearInterval(timer);
  }, []);

  const handleQuickJump = (e: React.FormEvent) => {
    e.preventDefault();
    const q = quickQuery.trim();
    if (!q) return;
    navigate(`/history?q=${encodeURIComponent(q)}`);
    setQuickQuery('');
  };

  return (
    <div
      className="min-h-screen flex text-slate-900 bg-slate-900 bg-cover bg-center bg-fixed"
      style={{ backgroundImage: "url('/images/incident-bg.jpg')" }}
    >
      {/* Mobile Sidebar Backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 bg-slate-900/60 z-40 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Dark Navy & Slate Enterprise Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 lg:static bg-slate-900/95 backdrop-blur-md text-slate-200 flex flex-col shrink-0 border-r border-slate-800 transition-all duration-200 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        } ${collapsed ? 'lg:w-20' : 'w-68'}`}
      >
        <div className="h-16 px-4 flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-teal-600 flex items-center justify-center text-white shadow-sm shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <div className="text-sm font-semibold text-white tracking-tight truncate">
                  SIF Guard AI
                </div>
                <div className="text-[11px] text-slate-400 truncate">
                  Safety Intelligence • SIH26165
                </div>
              </div>
            )}
          </div>
          <button
            onClick={() => setMobileOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white"
            aria-label="Close navigation menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1.5 overflow-y-auto" aria-label="Primary Navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                onClick={() => setMobileOpen(false)}
                title={collapsed ? `${item.label} — ${item.desc}` : undefined}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-teal-600/20 text-teal-300 border border-teal-500/40'
                      : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`
                }
              >
                <Icon className="w-4 h-4 shrink-0" />
                {!collapsed && (
                  <div className="min-w-0">
                    <div className="leading-tight truncate">{item.label}</div>
                    <div className="text-[11px] text-slate-400 font-normal truncate">
                      {item.desc}
                    </div>
                  </div>
                )}
              </NavLink>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-800 space-y-2">
          <button
            onClick={() => setCollapsed((c) => !c)}
            className="hidden lg:flex w-full items-center justify-center gap-2 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-300"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? (
              <PanelLeftOpen className="w-4 h-4" />
            ) : (
              <>
                <PanelLeftClose className="w-4 h-4" />
                <span>Compact Sidebar</span>
              </>
            )}
          </button>
          {!collapsed && (
            <div className="px-1 text-[11px] text-slate-400 space-y-1">
              <div className="flex items-center gap-1.5 text-slate-300 font-medium">
                <Database className="w-3.5 h-3.5 text-teal-400 shrink-0" />
                <span>OSHA Severe Injury Corpus</span>
              </div>
              <p className="leading-relaxed">
                Decision-support only. Human safety review required.
              </p>
            </div>
          )}
        </div>
      </aside>

      {/* Main Content Shell with Translucent Backdrop over Incident Background */}
      <div className="flex-1 flex flex-col min-w-0 bg-slate-100/75 backdrop-blur-[1.5px]">
        {/* Top Accessible Quick-Action Navigation Bar */}
        <header className="bg-white/92 backdrop-blur-md border-b border-slate-200/90 px-4 lg:px-6 py-3 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div>
              <span className="text-sm font-semibold text-slate-900 block leading-tight">
                Workplace Safety & SIF Precursor Platform
              </span>
              <span
                className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${
                  backendOnline ? 'text-emerald-700' : 'text-red-700'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    backendOnline ? 'bg-emerald-500' : 'bg-red-500'
                  }`}
                />
                {backendOnline ? 'Backend Online' : 'Backend Offline'}
                {health && ` • ${health.active_model_key} (Th: ${health.active_threshold.toFixed(2)})`}
              </span>
            </div>
          </div>

          {/* Easy-Access Quick Search + One-Click Action Pills */}
          <div className="flex flex-wrap items-center gap-2">
            <form onSubmit={handleQuickJump} className="relative hidden sm:block">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
              <input
                type="text"
                value={quickQuery}
                onChange={(e) => setQuickQuery(e.target.value)}
                placeholder="Quick search incidents..."
                aria-label="Quick search incidents"
                className="pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500 w-48"
              />
            </form>

            <NavLink
              to="/hub"
              className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 inline-flex items-center gap-1.5"
            >
              <Layers className="w-3.5 h-3.5 text-teal-400" />
              All-in-One Hub
            </NavLink>

            <NavLink
              to="/analyze"
              className="px-3 py-1.5 rounded-lg bg-teal-600 text-white text-xs font-medium hover:bg-teal-700 inline-flex items-center gap-1.5"
            >
              <FileSearch className="w-3.5 h-3.5" />
              Quick Analyze
            </NavLink>

            <a
              href={safetyApi.getExportUrl('pdf')}
              className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50"
            >
              <Download className="w-3.5 h-3.5" />
              PDF
            </a>

            <div className="hidden xl:flex items-center gap-2 pl-2 border-l border-slate-200">
              <div className="w-7 h-7 rounded-full bg-slate-800 text-white flex items-center justify-center text-xs">
                <UserCheck className="w-3.5 h-3.5" />
              </div>
              <span className="text-xs font-medium text-slate-700">EHS Lead</span>
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-4 lg:p-6 overflow-y-auto space-y-4">
          {healthChecked && !backendOnline && (
            <div className="rounded-xl border border-amber-300 bg-amber-50/95 px-4 py-3 text-xs text-amber-900 shadow-xs">
              <strong>Backend API unreachable ({API_BASE_URL}):</strong> Static hosting (such as Netlify) serves only the React frontend. Deploy the FastAPI backend (e.g. Render Web Service via <code>render.yaml</code>) and set <code>VITE_API_BASE_URL</code> in your hosting environment variables, or start the local backend on port 8000.
            </div>
          )}
          <Outlet />
        </main>
      </div>
    </div>
  );
};
