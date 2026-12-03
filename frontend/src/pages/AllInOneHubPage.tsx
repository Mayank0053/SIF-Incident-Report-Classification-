import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Cpu,
  Download,
  FileSpreadsheet,
  FileText,
  Loader2,
  Play,
  RefreshCw,
  Search,
  ShieldAlert,
  Sparkles,
  UploadCloud,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { safetyApi } from '../api/client';
import { IncidentItem, ModelMetrics, PredictionResult } from '../types';
import { getIncidentVisual } from '../utils/incidentImages';

const QUICK_SAMPLES = [
  {
    label: 'Conveyor LOTO',
    text: 'An employee was performing maintenance on an elevated conveyor system when the equipment unexpectedly started moving. The worker was standing near an unprotected edge without lockout tagout applied.',
  },
  {
    label: 'Roof Skylight Fall',
    text: 'A roofing technician lost balance while carrying shingles near an unguarded skylight and fell 18 feet through the roof opening onto a concrete warehouse floor.',
  },
  {
    label: '480V Arc Flash',
    text: 'An electrician was troubleshooting a 480 volt switchgear cabinet that had not been de-energized when an arc flash occurred on an energized busbar.',
  },
  {
    label: 'Office Floor Trip',
    text: 'An office clerk tripped over a loose floor mat in the main hallway while walking at normal pace, twisting her left ankle on the level tile floor.',
  },
];

export const AllInOneHubPage: React.FC = () => {
  const [summary, setSummary] = useState<any>(null);
  const [incidents, setIncidents] = useState<IncidentItem[]>([]);
  const [models, setModels] = useState<ModelMetrics[]>([]);
  const [activeModelKey, setActiveModelKey] = useState<string>('logistic_regression');
  const [loadingPage, setLoadingPage] = useState(true);

  // Analyzer state
  const [narrative, setNarrative] = useState(QUICK_SAMPLES[0].text);
  const [selectedModel, setSelectedModel] = useState<string>('logistic_regression');
  const [threshold, setThreshold] = useState<number>(0.3);
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzeError, setAnalyzeError] = useState('');
  const [prediction, setPrediction] = useState<PredictionResult | null>(null);

  // Incident feed filter
  const [feedSearch, setFeedSearch] = useState('');
  const [feedFilter, setFeedFilter] = useState<'all' | 'sif' | 'non_sif' | 'high'>('all');
  const [visibleCount, setVisibleCount] = useState<number>(24);
  const [seeding, setSeeding] = useState(false);

  // Compact Batch CSV state
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [csvCol, setCsvCol] = useState('narrative');
  const [csvIdCol, setCsvIdCol] = useState('');
  const [batchLoading, setBatchLoading] = useState(false);
  const [batchSummary, setBatchSummary] = useState<any>(null);
  const [batchError, setBatchError] = useState('');

  const loadAll = async () => {
    setLoadingPage(true);
    try {
      const [sumData, incData, perfData] = await Promise.all([
        safetyApi.getDashboardSummary(),
        safetyApi.getIncidents({ page: 1, page_size: 200 }),
        safetyApi.getModelsPerformance(),
      ]);
      setSummary(sumData);
      setIncidents(incData.items || []);
      setModels(perfData.leaderboard || []);
      const activeKey = perfData.active_model_key || 'logistic_regression';
      setActiveModelKey(activeKey);
      setSelectedModel(activeKey);
      setThreshold(perfData.active_threshold ?? 0.3);
    } catch (err) {
      console.error('Failed to load hub data:', err);
    } finally {
      setLoadingPage(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleAnalyze = async () => {
    setAnalyzeError('');
    setAnalyzing(true);
    try {
      const res = await safetyApi.predictSingle({
        narrative,
        model_key: selectedModel,
        threshold,
        save_to_db: true,
      });
      setPrediction(res);
      await loadAll();
    } catch (err: any) {
      setAnalyzeError(err?.response?.data?.detail || 'Analysis failed.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSeedDemos = async () => {
    setSeeding(true);
    try {
      await safetyApi.seedDemoExamples();
      await loadAll();
    } finally {
      setSeeding(false);
    }
  };

  const handleReviewChange = async (id: number, status: string) => {
    await safetyApi.updateReviewStatus(id, status);
    setIncidents((prev) =>
      prev.map((item) => (item.id === id ? { ...item, human_review_status: status } : item))
    );
  };

  const handleActivateModel = async (key: string, recThreshold: number) => {
    await safetyApi.activateModel(key, recThreshold);
    await loadAll();
  };

  const handleCsvFileSelect = (file: File | null) => {
    setCsvFile(file);
    setBatchError('');
    setBatchSummary(null);
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      const firstLine = String(e.target?.result || '').split(/\r?\n/)[0];
      if (firstLine) {
        const cols = firstLine
          .split(',')
          .map((c) => c.replace(/^\uFEFF/, '').replace(/^"|"$/g, '').trim())
          .filter(Boolean);
        const matchNarr = cols.find((c) => /narrative|description|report|text/i.test(c));
        if (matchNarr) setCsvCol(matchNarr);
        const matchId = cols.find((c) => /^id$|incident_id|code/i.test(c));
        setCsvIdCol(matchId || '');
      }
    };
    reader.readAsText(file.slice(0, 4096));
  };

  const handleBatchUpload = async () => {
    if (!csvFile) return;
    setBatchLoading(true);
    setBatchError('');
    try {
      const fd = new FormData();
      fd.append('file', csvFile);
      fd.append('narrative_column', csvCol);
      if (csvIdCol) fd.append('id_column', csvIdCol);
      fd.append('save_to_db', 'true');
      const res = await safetyApi.predictBatch(fd);
      setBatchSummary(res);
      await loadAll();
    } catch (err: any) {
      setBatchError(err?.response?.data?.detail || err?.message || 'Batch CSV upload failed.');
    } finally {
      setBatchLoading(false);
    }
  };

  const filteredIncidents = incidents.filter((inc) => {
    if (feedFilter === 'sif' && inc.classification !== 1) return false;
    if (feedFilter === 'non_sif' && inc.classification !== 0) return false;
    if (feedFilter === 'high' && inc.review_priority !== 'High') return false;
    if (feedSearch.trim()) {
      const q = feedSearch.toLowerCase();
      return (
        inc.incident_code.toLowerCase().includes(q) ||
        inc.narrative.toLowerCase().includes(q) ||
        inc.precursor_category.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const kpis = summary?.kpis || {};
  const predVisual = prediction
    ? getIncidentVisual(prediction.precursor_category, prediction.narrative)
    : null;

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Visual Hero Banner + Quick Jump Navigation */}
      <div className="relative rounded-2xl overflow-hidden bg-slate-900 text-white border border-slate-800 shadow-sm">
        <img
          src="/images/incidents/safety_banner.jpg"
          alt="Workplace safety inspection"
          className="absolute inset-0 w-full h-full object-cover opacity-25"
        />
        <div className="relative p-6 md:p-8 flex flex-wrap items-center justify-between gap-6">
          <div className="max-w-2xl space-y-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-teal-500/20 border border-teal-400/40 text-teal-300 text-xs font-medium">
              All-in-One Safety Intelligence Workspace
            </span>
            <h1 className="text-2xl font-bold tracking-tight">
              Single-Tab SIF Incident Analysis, Visual Case Feed & Model Control
            </h1>
            <p className="text-sm text-slate-300">
              Analyze reports, inspect real-world hazard imagery for every logged incident, run CSV batches, export PDFs, and switch supervised models without leaving this tab.
            </p>
            <div className="flex flex-wrap gap-2 pt-2">
              <a href="#hub-analyze" className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-xs font-medium">
                1. Instant Analyzer
              </a>
              <a href="#hub-incidents" className="px-3 py-1.5 rounded-lg bg-slate-800/90 hover:bg-slate-700 text-xs font-medium border border-slate-700">
                2. Incident Photo Feed ({incidents.length})
              </a>
              <a href="#hub-batch" className="px-3 py-1.5 rounded-lg bg-slate-800/90 hover:bg-slate-700 text-xs font-medium border border-slate-700">
                3. Batch CSV & Exports
              </a>
              <a href="#hub-models" className="px-3 py-1.5 rounded-lg bg-slate-800/90 hover:bg-slate-700 text-xs font-medium border border-slate-700">
                4. Model Leaderboard
              </a>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 min-w-[240px]">
            <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-700">
              <div className="text-[11px] text-slate-400">Logged Incidents</div>
              <div className="text-xl font-bold">{kpis.total_analyzed ?? 0}</div>
            </div>
            <div className="p-3 rounded-xl bg-slate-900/80 border border-red-500/40">
              <div className="text-[11px] text-red-300">SIF Precursors</div>
              <div className="text-xl font-bold text-red-400">{kpis.sif_precursors ?? 0}</div>
            </div>
            <div className="p-3 rounded-xl bg-slate-900/80 border border-amber-500/40">
              <div className="text-[11px] text-amber-300">Pending Review</div>
              <div className="text-xl font-bold text-amber-400">{kpis.manual_review_required ?? 0}</div>
            </div>
            <div className="p-3 rounded-xl bg-slate-900/80 border border-teal-500/40">
              <div className="text-[11px] text-teal-300">Model Recall</div>
              <div className="text-xl font-bold text-teal-400">
                {kpis.current_model_recall != null ? `${(kpis.current_model_recall * 100).toFixed(1)}%` : 'N/A'}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* SECTION 1: Instant Incident Analyzer */}
      <section id="hub-analyze" className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">1. Instant Incident Analyzer & Explainability</h2>
            <p className="text-xs text-slate-500">Enter any workplace incident narrative or click a sample scenario below.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {QUICK_SAMPLES.map((s) => (
              <button
                key={s.label}
                onClick={() => setNarrative(s.text)}
                className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-teal-50 hover:text-teal-700 text-xs font-medium text-slate-700 border border-slate-200"
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 space-y-3">
            <textarea
              rows={5}
              value={narrative}
              onChange={(e) => setNarrative(e.target.value)}
              placeholder="Describe what happened in the workplace incident..."
              className="w-full rounded-xl border border-slate-300 p-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
            {analyzeError && (
              <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{analyzeError}</span>
              </div>
            )}
            <div className="flex flex-wrap items-center gap-3">
              <button
                onClick={handleAnalyze}
                disabled={analyzing || narrative.trim().length < 15}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-teal-600 text-white text-sm font-medium hover:bg-teal-700 disabled:opacity-50"
              >
                {analyzing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                {analyzing ? 'Analyzing & Saving...' : 'Analyze & Add to Incident Feed'}
              </button>
              <span className="text-xs text-slate-400">{narrative.length} chars</span>
            </div>
          </div>

          <div className="bg-slate-50 rounded-xl border border-slate-200 p-4 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Supervised Model</label>
              <select
                value={selectedModel}
                onChange={(e) => {
                  const key = e.target.value;
                  setSelectedModel(key);
                  const found = models.find((m) => m.key === key);
                  if (found) setThreshold(found.recommended_threshold);
                }}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs bg-white"
              >
                {models.map((m) => (
                  <option key={m.key} value={m.key}>
                    {m.name} {m.is_recommended ? '(Recommended)' : ''}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1">
                <span>Threshold</span>
                <span className="text-teal-700">{threshold.toFixed(2)}</span>
              </div>
              <input
                type="range"
                min={0.1}
                max={0.9}
                step={0.05}
                value={threshold}
                onChange={(e) => setThreshold(parseFloat(e.target.value))}
                className="w-full accent-teal-600"
              />
            </div>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              Every analyzed report is saved to the database and immediately appears in the visual incident feed below.
            </p>
          </div>
        </div>

        {prediction && predVisual && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-5 grid grid-cols-1 lg:grid-cols-3 gap-5 items-center">
            <div className="rounded-xl overflow-hidden border border-slate-200 bg-white">
              <img src={predVisual.src} alt={predVisual.alt} className="w-full h-44 object-cover" />
              <div className="p-2.5 text-xs text-slate-600 font-medium">{predVisual.caption}</div>
            </div>
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <span
                  className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                    prediction.classification === 1
                      ? 'bg-red-100 text-red-700'
                      : 'bg-teal-100 text-teal-800'
                  }`}
                >
                  {prediction.classification_label}
                </span>
                <span className="text-xs font-bold text-slate-700">
                  {(prediction.confidence_score * 100).toFixed(1)}% confidence
                </span>
              </div>
              <p className="text-xs text-slate-700 leading-relaxed">{prediction.explanation_summary}</p>
              <p className="text-xs font-medium text-slate-800">{prediction.recommended_action}</p>
              <div className="p-2 rounded bg-amber-50 border border-amber-200 text-[11px] text-amber-900">
                {prediction.human_review_disclaimer}
              </div>
            </div>
            <div className="h-44">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={[...prediction.contributing_phrases, ...prediction.negative_phrases]}
                  layout="vertical"
                  margin={{ left: 10 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis type="number" tick={{ fontSize: 10 }} />
                  <YAxis dataKey="term" type="category" width={95} tick={{ fontSize: 10 }} />
                  <Tooltip />
                  <Bar dataKey="weight" radius={[0, 4, 4, 0]}>
                    {[...prediction.contributing_phrases, ...prediction.negative_phrases].map((e, i) => (
                      <Cell key={i} fill={e.weight >= 0 ? '#dc2626' : '#0d9488'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
      </section>

      {/* SECTION 2: Incident Visual Gallery (Every Incident with Real Web Image) */}
      <section id="hub-incidents" className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              2. Recorded Workplace Incidents & Hazard Imagery ({filteredIncidents.length})
            </h2>
            <p className="text-xs text-slate-500">
              Every logged incident is paired with a real-world safety photograph and human safety-team review status.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleSeedDemos}
              disabled={seeding}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Sparkles className="w-3.5 h-3.5 text-teal-600" />
              {seeding ? 'Loading...' : 'Ensure 10 Sample Incidents Loaded'}
            </button>
            <button
              onClick={loadAll}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingPage ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={feedSearch}
              onChange={(e) => setFeedSearch(e.target.value)}
              placeholder="Filter incidents by keyword, ID, or hazard category..."
              className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 'all', label: 'All Incidents' },
              { id: 'sif', label: 'Potential SIF' },
              { id: 'non_sif', label: 'Non-SIF' },
              { id: 'high', label: 'High Priority' },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setFeedFilter(tab.id as any)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
                  feedFilter === tab.id
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {filteredIncidents.length === 0 ? (
          <div className="p-8 text-center border border-dashed border-slate-300 rounded-xl text-xs text-slate-500">
            No incidents match the current filter. Analyze a narrative above or click "Ensure 10 Sample Incidents Loaded".
          </div>
        ) : (
          <>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredIncidents.slice(0, visibleCount).map((inc) => {
              const visual = getIncidentVisual(inc.precursor_category, inc.narrative);
              return (
                <article
                  key={inc.id}
                  className="rounded-xl border border-slate-200 overflow-hidden bg-white flex flex-col shadow-xs hover:shadow-md transition-shadow"
                >
                  <div className="relative h-40 bg-slate-100">
                    <img
                      src={visual.src}
                      alt={visual.alt}
                      className="w-full h-full object-cover"
                      loading="lazy"
                    />
                    <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-semibold shadow-xs ${
                          inc.classification === 1
                            ? 'bg-red-600 text-white'
                            : 'bg-teal-600 text-white'
                        }`}
                      >
                        {inc.classification === 1 ? 'SIF Precursor' : 'Non-SIF'}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-900/80 text-white">
                        {(inc.confidence_score * 100).toFixed(0)}%
                      </span>
                    </div>
                    <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-black/65 text-white text-[10px]">
                      {visual.caption}
                    </span>
                  </div>

                  <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-900">{inc.incident_code}</span>
                        <span
                          className={`font-semibold ${
                            inc.review_priority === 'High'
                              ? 'text-red-600'
                              : inc.review_priority === 'Medium'
                              ? 'text-amber-600'
                              : 'text-teal-700'
                          }`}
                        >
                          {inc.review_priority} Priority
                        </span>
                      </div>
                      <div className="text-[11px] font-medium text-teal-700">
                        {inc.precursor_category}
                      </div>
                      <p className="text-xs text-slate-600 line-clamp-3 leading-relaxed">
                        {inc.narrative}
                      </p>
                    </div>

                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-400">
                        {new Date(inc.created_at).toLocaleDateString()}
                      </span>
                      <select
                        value={inc.human_review_status}
                        onChange={(e) => handleReviewChange(inc.id, e.target.value)}
                        aria-label={`Human review status for ${inc.incident_code}`}
                        className="text-[11px] border border-slate-300 rounded-md px-2 py-1 bg-slate-50 text-slate-700"
                      >
                        <option value="Pending Safety Review">Pending Review</option>
                        <option value="Confirmed SIF Precursor">Confirmed SIF</option>
                        <option value="Confirmed Non-SIF">Confirmed Non-SIF</option>
                        <option value="Escalated">Escalated</option>
                        <option value="Routine Logged">Routine Logged</option>
                      </select>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
          {filteredIncidents.length > visibleCount && (
            <div className="pt-3 flex flex-wrap items-center justify-center gap-3">
              <button
                onClick={() => setVisibleCount((c) => c + 24)}
                className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700"
              >
                Show 24 More ({filteredIncidents.length - visibleCount} remaining)
              </button>
              <button
                onClick={() => setVisibleCount(filteredIncidents.length)}
                className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-xs font-medium text-white"
              >
                Show All ({filteredIncidents.length})
              </button>
            </div>
          )}
          </>
        )}
      </section>

      {/* SECTION 3 & 4: Batch CSV + Exports + Model Leaderboard */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section id="hub-batch" className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">3. Quick Batch CSV & Report Exports</h2>
              <p className="text-xs text-slate-500">Upload multi-incident CSVs or export all records immediately.</p>
            </div>
            <div className="flex gap-2">
              <a
                href={safetyApi.getExportUrl('csv')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Download className="w-3.5 h-3.5" /> CSV
              </a>
              <a
                href={safetyApi.getExportUrl('pdf')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800"
              >
                <FileText className="w-3.5 h-3.5" /> PDF
              </a>
            </div>
          </div>

          <div className="border border-dashed border-slate-300 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 bg-slate-50">
            <div className="flex items-center gap-3 min-w-0">
              <UploadCloud className="w-6 h-6 text-teal-600 shrink-0" />
              <input
                type="file"
                accept=".csv"
                onChange={(e) => handleCsvFileSelect(e.target.files?.[0] || null)}
                className="text-xs text-slate-600 file:mr-2 file:py-1 file:px-2.5 file:rounded-md file:border-0 file:bg-teal-100 file:text-teal-800 file:text-xs"
              />
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={csvCol}
                onChange={(e) => setCsvCol(e.target.value)}
                placeholder="narrative column"
                className="w-28 px-2 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
              />
              <button
                onClick={handleBatchUpload}
                disabled={!csvFile || batchLoading}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-600 text-white text-xs font-medium hover:bg-teal-700 disabled:opacity-50"
              >
                {batchLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileSpreadsheet className="w-3.5 h-3.5" />}
                Process CSV
              </button>
            </div>
          </div>

          {batchError && <p className="text-xs text-red-600">{batchError}</p>}
          {batchSummary && (
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
              Processed <strong>{batchSummary.total_rows}</strong> rows: {batchSummary.successful} saved,{' '}
              {batchSummary.duplicates_detected} duplicates skipped, {batchSummary.failed} failed.
            </div>
          )}
        </section>

        <section id="hub-models" className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">4. Supervised Model Leaderboard</h2>
              <p className="text-xs text-slate-500">Switch the active inference model with one click.</p>
            </div>
            <Cpu className="w-5 h-5 text-teal-600" />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-2 px-2.5">Model</th>
                  <th className="py-2 px-2">Recall</th>
                  <th className="py-2 px-2">F1</th>
                  <th className="py-2 px-2">PR-AUC</th>
                  <th className="py-2 px-2 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {models.map((m) => {
                  const isActive = m.key === activeModelKey;
                  return (
                    <tr key={m.key}>
                      <td className="py-2 px-2.5 font-medium text-slate-800">{m.name}</td>
                      <td className="py-2 px-2 text-teal-700 font-semibold">{(m.recall * 100).toFixed(1)}%</td>
                      <td className="py-2 px-2">{(m.f1_score * 100).toFixed(1)}%</td>
                      <td className="py-2 px-2">{m.pr_auc.toFixed(3)}</td>
                      <td className="py-2 px-2 text-right">
                        {isActive ? (
                          <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Active
                          </span>
                        ) : (
                          <button
                            onClick={() => handleActivateModel(m.key, m.recommended_threshold)}
                            className="px-2 py-0.5 rounded bg-slate-900 text-white hover:bg-slate-800 text-[11px]"
                          >
                            Activate
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
};
