import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Cpu,
  FileSearch,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { safetyApi } from '../api/client';
import { getIncidentVisual } from '../utils/incidentImages';

const RISK_COLORS: Record<string, string> = {
  High: '#dc2626',
  Medium: '#d97706',
  Low: '#0d9488',
};

export const DashboardPage: React.FC = () => {
  const [summary, setSummary] = useState<any>(null);
  const [categories, setCategories] = useState<any[]>([]);
  const [trends, setTrends] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [sumData, catData, trendData] = await Promise.all([
        safetyApi.getDashboardSummary(),
        safetyApi.getAnalyticsCategories(),
        safetyApi.getAnalyticsTrends(),
      ]);
      setSummary(sumData);
      setCategories(catData.categories || []);
      setTrends(trendData.trends || []);
    } catch (err) {
      console.error('Failed to load dashboard data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleSeedDemos = async () => {
    setSeeding(true);
    try {
      await safetyApi.seedDemoExamples();
      await loadData();
    } finally {
      setSeeding(false);
    }
  };

  if (loading) {
    return <div className="p-8 text-sm text-slate-500">Loading live safety intelligence metrics...</div>;
  }

  const kpis = summary?.kpis || {};

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Safety Intelligence Overview</h1>
          <p className="text-sm text-slate-500">
            Real-time SIF precursor triage metrics and supervised model status
          </p>
        </div>
        <div className="flex items-center gap-3">
          {kpis.total_analyzed === 0 && (
            <button
              onClick={handleSeedDemos}
              disabled={seeding}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-sm font-medium hover:bg-slate-50 disabled:opacity-50"
            >
              <Sparkles className="w-4 h-4 text-teal-600" />
              {seeding ? 'Evaluating 10 Demos...' : 'Load 10 Synthetic Demo Reports'}
            </button>
          )}
          <Link
            to="/analyze"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-teal-600 text-white text-sm font-medium hover:bg-teal-700 shadow-sm"
          >
            <FileSearch className="w-4 h-4" />
            Quick Analyze
          </Link>
        </div>
      </div>

      {/* Top 5 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Total Reports Analyzed</span>
            <ClipboardList className="w-4 h-4 text-slate-400" />
          </div>
          <div className="mt-2 text-2xl font-semibold text-slate-900">
            {kpis.total_analyzed ?? 0}
          </div>
          <div className="mt-1 text-xs text-slate-500">Persisted in database</div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Potential SIF Precursors</span>
            <ShieldAlert className="w-4 h-4 text-red-500" />
          </div>
          <div className="mt-2 text-2xl font-semibold text-red-600">
            {kpis.sif_precursors ?? 0}
          </div>
          <div className="mt-1 text-xs text-slate-500">Flagged for hazard review</div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Manual Review Required</span>
            <AlertTriangle className="w-4 h-4 text-amber-500" />
          </div>
          <div className="mt-2 text-2xl font-semibold text-amber-600">
            {kpis.manual_review_required ?? 0}
          </div>
          <div className="mt-1 text-xs text-slate-500">Pending safety-team sign-off</div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Current Model Recall</span>
            <Cpu className="w-4 h-4 text-teal-600" />
          </div>
          <div className="mt-2 text-2xl font-semibold text-slate-900">
            {kpis.current_model_recall != null
              ? `${(kpis.current_model_recall * 100).toFixed(1)}%`
              : 'N/A'}
          </div>
          <div className="mt-1 text-xs text-slate-500">Test-set SIF sensitivity</div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Prediction Availability</span>
            <CheckCircle2
              className={`w-4 h-4 ${
                kpis.prediction_available ? 'text-emerald-500' : 'text-red-500'
              }`}
            />
          </div>
          <div className="mt-2 text-2xl font-semibold text-slate-900">
            {kpis.prediction_available ? 'Online' : 'Offline'}
          </div>
          <div className="mt-1 text-xs text-slate-500 truncate">
            {summary?.active_model?.name || 'No model'}
          </div>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
          <h2 className="text-sm font-semibold text-slate-800 mb-4">
            Classification Distribution
          </h2>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={summary?.classification_distribution || []}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={48}
                  outerRadius={78}
                  paddingAngle={3}
                >
                  <Cell fill="#dc2626" />
                  <Cell fill="#0d9488" />
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="flex justify-center gap-4 text-xs text-slate-600 mt-2">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-red-600" /> SIF Precursor
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-teal-600" /> Non-SIF
            </span>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
          <h2 className="text-sm font-semibold text-slate-800 mb-4">
            Precursor Category Distribution
          </h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categories.slice(0, 6)} layout="vertical" margin={{ left: 10 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis type="number" tick={{ fontSize: 11 }} />
                <YAxis dataKey="category" type="category" width={125} tick={{ fontSize: 10 }} />
                <Tooltip />
                <Bar dataKey="count" fill="#0f766e" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
          <h2 className="text-sm font-semibold text-slate-800 mb-4">
            Risk-Level & Monthly Trend
          </h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={summary?.risk_distribution || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="level" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                  {(summary?.risk_distribution || []).map((entry: any) => (
                    <Cell key={entry.level} fill={RISK_COLORS[entry.level] || '#64748b'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Bottom Tables: High Priority & Recent Assessments */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-slate-800">
              Latest High-Priority Reports
            </h2>
            <Link to="/history" className="text-xs font-medium text-teal-600 hover:underline flex items-center gap-1">
              View All <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
          <div className="space-y-3">
            {(summary?.high_priority_reports || []).length === 0 ? (
              <p className="text-xs text-slate-500">No high-priority reports logged yet.</p>
            ) : (
              summary.high_priority_reports.map((r: any) => {
                const visual = getIncidentVisual(r.precursor_category, r.narrative);
                return (
                  <div key={r.id} className="p-3 rounded-lg border border-red-100 bg-red-50/40 flex items-start gap-3">
                    <img
                      src={visual.src}
                      alt={visual.alt}
                      className="w-16 h-14 rounded-lg object-cover shrink-0 border border-red-200"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between text-xs mb-1 gap-2">
                        <span className="font-semibold text-slate-800">{r.incident_code}</span>
                        <span className="px-2 py-0.5 rounded-full bg-red-100 text-red-700 font-medium truncate">
                          {(r.confidence_score * 100).toFixed(1)}% • {r.precursor_category}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 line-clamp-2">{r.narrative}</p>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-slate-800">Recent Incident Assessments</h2>
            <span className="text-xs text-slate-500">
              {trends.length} active period(s)
            </span>
          </div>
          <div className="divide-y divide-slate-100">
            {(summary?.recent_assessments || []).length === 0 ? (
              <p className="text-xs text-slate-500">No assessments recorded yet.</p>
            ) : (
              summary.recent_assessments.slice(0, 5).map((r: any) => {
                const visual = getIncidentVisual(r.precursor_category, r.narrative);
                return (
                  <div key={r.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={visual.src}
                        alt={visual.alt}
                        className="w-11 h-11 rounded-lg object-cover shrink-0 border border-slate-200"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-slate-800">{r.incident_code}</span>
                          {r.is_synthetic_demo && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                              Synthetic Demo
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 truncate">{r.narrative}</p>
                      </div>
                    </div>
                    <span
                      className={`shrink-0 px-2 py-0.5 rounded-full text-xs font-medium ${
                        r.classification === 1
                          ? 'bg-red-50 text-red-700 border border-red-200'
                          : 'bg-teal-50 text-teal-700 border border-teal-200'
                      }`}
                    >
                      {r.classification === 1 ? 'SIF Precursor' : 'Non-SIF'}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

