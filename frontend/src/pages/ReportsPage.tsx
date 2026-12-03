import React, { useEffect, useState } from 'react';
import { CheckCircle2, Download, FileText, RefreshCw, XCircle } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { safetyApi } from '../api/client';
import { DemoExampleEvaluation } from '../types';
import { getIncidentVisual } from '../utils/incidentImages';

export const ReportsPage: React.FC = () => {
  const [summary, setSummary] = useState<any>(null);
  const [categories, setCategories] = useState<any[]>([]);
  const [demoData, setDemoData] = useState<{
    total: number;
    agreements: number;
    disagreements: number;
    examples: DemoExampleEvaluation[];
  } | null>(null);
  const [loadingDemo, setLoadingDemo] = useState(false);

  const loadReports = async () => {
    setLoadingDemo(true);
    try {
      const [sum, cat, demo] = await Promise.all([
        safetyApi.getDashboardSummary(),
        safetyApi.getAnalyticsCategories(),
        safetyApi.getDemoExamples(),
      ]);
      setSummary(sum);
      setCategories(cat.categories || []);
      setDemoData(demo);
    } catch (err) {
      console.error('Failed to load reports:', err);
    } finally {
      setLoadingDemo(false);
    }
  };

  useEffect(() => {
    loadReports();
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Reports & Analytics</h1>
          <p className="text-sm text-slate-500">
            Executive safety summaries, exportable CSV/PDF reports, and live evaluation of 10 synthetic demonstration incidents
          </p>
        </div>
        <div className="flex items-center gap-3">
          <a
            href={safetyApi.getExportUrl('csv')}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="w-4 h-4" />
            Export CSV
          </a>
          <a
            href={safetyApi.getExportUrl('pdf')}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-teal-600 text-white text-xs font-medium hover:bg-teal-700"
          >
            <FileText className="w-4 h-4" />
            Download PDF Report
          </a>
        </div>
      </div>

      {/* Category Statistics */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
          <h2 className="text-sm font-semibold text-slate-800 mb-3">
            Precursor Category Breakdown
          </h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categories}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="category" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="count" fill="#0f766e" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-3">
          <h2 className="text-sm font-semibold text-slate-800">Executive Summary</h2>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <div className="text-slate-500">Total Analyzed</div>
              <div className="text-xl font-bold text-slate-900 mt-1">
                {summary?.kpis?.total_analyzed ?? 0}
              </div>
            </div>
            <div className="p-3 rounded-lg bg-red-50 border border-red-200">
              <div className="text-red-700">SIF Precursors Flagged</div>
              <div className="text-xl font-bold text-red-900 mt-1">
                {summary?.kpis?.sif_precursors ?? 0}
              </div>
            </div>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed pt-2">
            PDF and CSV exports include the analysis timestamp, active supervised model version,
            prediction confidence, and mandatory human safety-team review disclaimer.
          </p>
        </div>
      </div>

      {/* Phase 6: 10 Synthetic Demonstration Examples Live Evaluation */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-800">
              10 Synthetic Demonstration Incident Reports (Live Backend Predictions)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Clearly labeled as synthetic demonstration records (kept separate from OSHA train/test data). Predictions are computed live — never hardcoded.
            </p>
          </div>
          <div className="flex items-center gap-3">
            {demoData && (
              <span className="text-xs px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 font-medium">
                Agreements: {demoData.agreements}/{demoData.total} • Disagreements: {demoData.disagreements}
              </span>
            )}
            <button
              onClick={loadReports}
              disabled={loadingDemo}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingDemo ? 'animate-spin' : ''}`} />
              Re-evaluate Live
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">Photo</th>
                <th className="py-3 px-4">ID (Synthetic)</th>
                <th className="py-3 px-4">Narrative</th>
                <th className="py-3 px-3">Expected Demo</th>
                <th className="py-3 px-3">Actual Prediction</th>
                <th className="py-3 px-3">Confidence</th>
                <th className="py-3 px-3">Priority</th>
                <th className="py-3 px-4">Match</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(demoData?.examples || []).map((ex) => {
                const visual = getIncidentVisual(ex.predicted_category, ex.narrative);
                return (
                <tr key={ex.incident_code} className="hover:bg-slate-50 align-top">
                  <td className="py-3 px-4">
                    <img
                      src={visual.src}
                      alt={visual.alt}
                      className="w-16 h-12 rounded-lg object-cover border border-slate-200"
                    />
                  </td>
                  <td className="py-3 px-4 font-semibold text-slate-800 whitespace-nowrap">
                    {ex.incident_code}
                    <div className="text-[10px] font-normal text-slate-400">Synthetic</div>
                  </td>
                  <td className="py-3 px-4 max-w-md text-slate-600">
                    <p>{ex.narrative}</p>
                    <p className="text-[11px] text-slate-400 mt-1">{ex.explanation_summary}</p>
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap">
                    <div>{ex.expected_label}</div>
                    <div className="text-[11px] text-slate-400">{ex.expected_category}</div>
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap">
                    <span
                      className={`px-2 py-0.5 rounded-full font-medium ${
                        ex.actual_classification === 1
                          ? 'bg-red-50 text-red-700'
                          : 'bg-teal-50 text-teal-700'
                      }`}
                    >
                      {ex.actual_label}
                    </span>
                    <div className="text-[11px] text-slate-500 mt-1">{ex.predicted_category}</div>
                  </td>
                  <td className="py-3 px-3 font-medium">
                    {(ex.confidence_score * 100).toFixed(1)}%
                  </td>
                  <td className="py-3 px-3 font-semibold">{ex.review_priority}</td>
                  <td className="py-3 px-4">
                    {ex.matches_expected ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    ) : (
                      <XCircle className="w-4 h-4 text-amber-600" />
                    )}
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

