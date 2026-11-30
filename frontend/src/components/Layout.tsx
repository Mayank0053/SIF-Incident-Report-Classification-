import React, { useEffect, useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  Bell,
  Cpu,
  Database,
  FileSearch,
  FileSpreadsheet,
  History,
  Settings,
  ShieldAlert,
  UserCheck,
} from 'lucide-react';
import { safetyApi } from '../api/client';

const navItems = [
  { to: '/', label: 'Overview Dashboard', icon: Activity },
  { to: '/analyze', label: 'Analyze Incident', icon: FileSearch },
  { to: '/batch', label: 'Batch Analysis', icon: FileSpreadsheet },
  { to: '/history', label: 'Incident History', icon: History },
  { to: '/models', label: 'Model Performance', icon: Cpu },
  { to: '/reports', label: 'Reports & Analytics', icon: BarChart3 },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export const Layout: React.FC = () => {
  const [health, setHealth] = useState<{
    status: string;
    active_model_key: string;
    active_threshold: number;
  } | null>(null);
  const [backendOnline, setBackendOnline] = useState<boolean>(false);

  const checkHealth = async () => {
    try {
      const data = await safetyApi.getHealth();
      setHealth(data);
      setBackendOnline(data.status === 'healthy');
    } catch {
      setBackendOnline(false);
    }
  };

  useEffect(() => {
    checkHealth();
    const timer = setInterval(checkHealth, 15000);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Dark Navy & Slate Enterprise Sidebar */}
      <aside className="w-64 bg-slate-900 text-slate-200 flex flex-col shrink-0 border-r border-slate-800">
        <div className="h-16 px-5 flex items-center gap-3 border-b border-slate-800">
          <div className="w-9 h-9 rounded-lg bg-teal-600 flex items-center justify-center text-white shadow-sm">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div>
            <div className="text-sm font-semibold text-white tracking-tight">SIF Guard AI</div>
            <div className="text-[11px] text-slate-400">Safety Intelligence • SIH26165</div>
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-teal-600/20 text-teal-400 border border-teal-500/30'
                      : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`
                }
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800 text-xs text-slate-400 space-y-1.5">
          <div className="flex items-center gap-2 text-slate-300 font-medium">
            <Database className="w-3.5 h-3.5 text-teal-400" />
            <span>OSHA Severe Injury Corpus</span>
          </div>
          <p className="leading-relaxed text-[11px] text-slate-400">
            Decision-support only. All flagged narratives require human safety-team review.
          </p>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Navigation Bar */}
        <header className="h-16 bg-white border-b border-slate-200 px-6 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-4">
            <span className="text-sm font-semibold text-slate-800">
              Workplace Safety & SIF Precursor Platform
            </span>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${
                backendOnline
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-red-50 text-red-700 border border-red-200'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  backendOnline ? 'bg-emerald-500' : 'bg-red-500'
                }`}
              />
              {backendOnline ? 'Backend Online' : 'Backend Offline'}
            </span>
          </div>

          <div className="flex items-center gap-4">
            {health && (
              <div className="hidden md:flex items-center gap-2 px-3 py-1.5 bg-slate-100 rounded-lg text-xs text-slate-700">
                <Cpu className="w-3.5 h-3.5 text-teal-600" />
                <span>
                  Model: <strong className="font-semibold">{health.active_model_key}</strong> (Th:{' '}
                  {health.active_threshold.toFixed(2)})
                </span>
              </div>
            )}

            <button
              title="Safety Alerts"
              className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-700"
            >
              <Bell className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-2 pl-3 border-l border-slate-200">
              <div className="w-8 h-8 rounded-full bg-slate-800 text-white flex items-center justify-center text-xs font-semibold">
                <UserCheck className="w-4 h-4" />
              </div>
              <div className="hidden sm:block text-left">
                <div className="text-xs font-semibold text-slate-800">EHS Safety Lead</div>
                <div className="text-[11px] text-slate-500">Demo Workspace</div>
              </div>
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-6 overflow-y-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
};

