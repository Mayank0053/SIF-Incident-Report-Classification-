import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eraser,
  Loader2,
  Play,
  ShieldAlert,
  SlidersHorizontal,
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
import { PredictionResult } from '../types';
import { getIncidentVisual } from '../utils/incidentImages';

const PRESET_EXAMPLES = [
  {
    label: 'Conveyor Maintenance (Prompt Example)',
    text: 'An employee was performing maintenance on an elevated conveyor system when the equipment unexpectedly started moving. The worker was standing near an unprotected edge while attempting to inspect the machinery.',
  },
  {
    label: 'Fall from Roof Skylight (SIF)',
    text: 'A roofing technician lost balance while carrying shingles near an unguarded skylight and fell 18 feet through the roof opening onto a concrete warehouse floor, sustaining multiple rib fractures.',
  },
  {
    label: '480V Switchgear Arc Flash (SIF)',
    text: 'An electrician was troubleshooting a 480 volt switchgear cabinet that had not been de-energized. An arc flash occurred when a metal wrench contacted an energized busbar.',
  },
  {
    label: 'Office Floor Mat Trip (Non-SIF)',
    text: 'An office clerk tripped over a loose floor mat in the main hallway while walking at normal pace to the break room, twisting her left ankle on the level tile floor. First aid ice pack was applied.',
  },
];

export const AnalyzePage: React.FC = () => {
  const [narrative, setNarrative] = useState(PRESET_EXAMPLES[0].text);
  const [models, setModels] = useState<any[]>([]);
  const [selectedModel, setSelectedModel] = useState<string>('');
  const [threshold, setThreshold] = useState<number>(0.3);
  const [saveToDb, setSaveToDb] = useState<boolean>(true);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>('');
  const [result, setResult] = useState<PredictionResult | null>(null);

  useEffect(() => {
    safetyApi
      .getModels()
      .then((data) => {
        setModels(data.models || []);
        setSelectedModel(data.active_model_key || 'logistic_regression');
        setThreshold(data.active_threshold ?? 0.3);
      })
      .catch(() => {
        setError('Unable to reach the backend model API. Check that the FastAPI server is running and VITE_API_BASE_URL is configured.');
      });
  }, []);

  const handleModelChange = (key: string) => {
    setSelectedModel(key);
    const found = models.find((m) => m.key === key);
    if (found) setThreshold(found.recommended_threshold);
  };

  const handleAnalyze = async () => {
    setError('');
    setLoading(true);
    try {
      const res = await safetyApi.predictSingle({
        narrative,
        model_key: selectedModel || undefined,
        threshold,
        save_to_db: saveToDb,
      });
      setResult(res);
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Prediction request failed.');
    } finally {
      setLoading(false);
    }
  };

  const chartData = result
    ? [
        ...result.contributing_phrases.map((p) => ({
          term: p.term,
          weight: p.weight,
        })),
        ...result.negative_phrases.map((p) => ({
          term: p.term,
          weight: p.weight,
        })),
      ]
    : [];

  return (
    <div className="space-y-6 max-w-6xl">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Analyze Incident Narrative</h1>
        <p className="text-sm text-slate-500">
          Supervised NLP classification with phrase-level explainability and configurable high-recall threshold
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Input Workspace */}
        <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-sm font-semibold text-slate-800">
              Incident Report Narrative
            </label>
            <select
              onChange={(e) => {
                if (e.target.value) setNarrative(e.target.value);
              }}
              defaultValue=""
              className="text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-slate-50 text-slate-700"
            >
              <option value="" disabled>
                Load Example Report...
              </option>
              {PRESET_EXAMPLES.map((ex) => (
                <option key={ex.label} value={ex.text}>
                  {ex.label}
                </option>
              ))}
            </select>
          </div>

          <textarea
            rows={7}
            value={narrative}
            onChange={(e) => setNarrative(e.target.value)}
            placeholder="Enter workplace incident narrative..."
            className="w-full rounded-lg border border-slate-300 p-3.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500"
          />

          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
            <span>{narrative.length} characters</span>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={saveToDb}
                onChange={(e) => setSaveToDb(e.target.checked)}
                className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
              />
              <span>Save assessment to Incident History database</span>
            </label>
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex items-center gap-3 pt-1">
            <button
              onClick={handleAnalyze}
              disabled={loading || narrative.trim().length < 15}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-teal-600 text-white text-sm font-medium hover:bg-teal-700 disabled:opacity-50 shadow-xs"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
              {loading ? 'Analyzing Narrative...' : 'Analyze Incident'}
            </button>
            <button
              onClick={() => {
                setNarrative('');
                setResult(null);
                setError('');
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-slate-300 text-slate-700 text-sm font-medium hover:bg-slate-50"
            >
              <Eraser className="w-4 h-4" />
              Clear
            </button>
          </div>
        </div>

        {/* Model & Threshold Controls */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
            <SlidersHorizontal className="w-4 h-4 text-teal-600" />
            <span>Inference Configuration</span>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">
              Supervised Model
            </label>
            <select
              value={selectedModel}
              onChange={(e) => handleModelChange(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-800 bg-white"
            >
              {models.map((m) => (
                <option key={m.key} value={m.key}>
                  {m.name} {m.is_recommended ? '(Recommended)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs font-medium text-slate-600 mb-1.5">
              <span>Decision Threshold</span>
              <span className="font-semibold text-teal-700">{threshold.toFixed(2)}</span>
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
            <div className="flex justify-between text-[11px] text-slate-400 mt-1">
              <span>0.10 (Max Recall)</span>
              <span>0.90 (High Precision)</span>
            </div>
          </div>

          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-600 leading-relaxed">
            Lower thresholds prioritize <strong>high recall</strong> so potential SIF precursors are not missed, at the cost of more manual safety reviews.
          </div>
        </div>
      </div>

      {/* Prediction Result & Explainability */}
      {result && (
        <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-3">
              {result.classification === 1 ? (
                <div className="w-10 h-10 rounded-lg bg-red-100 text-red-600 flex items-center justify-center">
                  <ShieldAlert className="w-5 h-5" />
                </div>
              ) : (
                <div className="w-10 h-10 rounded-lg bg-teal-100 text-teal-700 flex items-center justify-center">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
              )}
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-semibold text-slate-900">
                    {result.classification_label}
                  </h2>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                      result.review_priority === 'High'
                        ? 'bg-red-100 text-red-700'
                        : result.review_priority === 'Medium'
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-teal-100 text-teal-800'
                    }`}
                  >
                    {result.review_priority} Priority
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  ID: {result.incident_code} • Model: {result.model_name} (v{result.model_version}) •{' '}
                  {new Date(result.created_at).toLocaleString()}
                </p>
              </div>
            </div>

            <div className="text-right">
              <div className="text-xs text-slate-500">Model Confidence Score</div>
              <div className="text-2xl font-bold text-slate-900">
                {(result.confidence_score * 100).toFixed(1)}%
              </div>
              <div className="text-xs text-slate-500">
                Category: <strong className="text-slate-700">{result.precursor_category}</strong>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-50">
              {(() => {
                const visual = getIncidentVisual(result.precursor_category, result.narrative);
                return (
                  <>
                    <img src={visual.src} alt={visual.alt} className="w-full h-48 object-cover" />
                    <div className="p-3 text-xs text-slate-600">
                      <div className="font-semibold text-slate-800">Matched Hazard Context</div>
                      <div>{visual.caption}</div>
                    </div>
                  </>
                );
              })()}
            </div>
            <div className="space-y-4">
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                  Explanation Summary
                </h3>
                <p className="text-sm text-slate-700 leading-relaxed">
                  {result.explanation_summary}
                </p>
              </div>

              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                  Suggested Manual Safety Action
                </h3>
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-sm text-slate-800">
                  {result.recommended_action}
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {result.contributing_phrases.map((p) => (
                  <span
                    key={p.term}
                    className="px-2.5 py-1 rounded-md bg-red-50 border border-red-200 text-xs font-medium text-red-700"
                  >
                    + {p.term} ({p.weight.toFixed(3)})
                  </span>
                ))}
                {result.negative_phrases.map((p) => (
                  <span
                    key={p.term}
                    className="px-2.5 py-1 rounded-md bg-teal-50 border border-teal-200 text-xs font-medium text-teal-700"
                  >
                    {p.term} ({p.weight.toFixed(3)})
                  </span>
                ))}
              </div>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                Term-Level Feature Contributions
              </h3>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} layout="vertical" margin={{ left: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis type="number" tick={{ fontSize: 11 }} />
                    <YAxis dataKey="term" type="category" width={110} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="weight" radius={[0, 4, 4, 0]}>
                      {chartData.map((entry, idx) => (
                        <Cell key={idx} fill={entry.weight >= 0 ? '#dc2626' : '#0d9488'} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
            <strong>Human-in-the-Loop Requirement:</strong> {result.human_review_disclaimer}
          </div>
        </div>
      )}
    </div>
  );
};

