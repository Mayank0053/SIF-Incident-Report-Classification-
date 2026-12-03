import React, { useEffect, useState } from 'react';
import { CheckCircle2, Cpu, Info } from 'lucide-react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { safetyApi } from '../api/client';
import { ModelMetrics } from '../types';

export const ModelsPage: React.FC = () => {
  const [perf, setPerf] = useState<any>(null);
  const [dataset, setDataset] = useState<any>(null);
  const [selectedKey, setSelectedKey] = useState<string>('logistic_regression');
  const [activating, setActivating] = useState(false);
  const [loadError, setLoadError] = useState('');

  const loadAll = async () => {
    setLoadError('');
    try {
      const [p, d] = await Promise.all([
        safetyApi.getModelsPerformance(),
        safetyApi.getDatasetStatus(),
      ]);
      setPerf(p);
      setDataset(d);
      if (p.active_model_key) setSelectedKey(p.active_model_key);
    } catch (err: any) {
      setLoadError(err?.response?.data?.detail || 'Unable to load model metrics from the backend API.');
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleActivate = async (key: string) => {
    setActivating(true);
    try {
      await safetyApi.activateModel(key);
      await loadAll();
    } finally {
      setActivating(false);
    }
  };

  if (loadError) {
    return (
      <div className="bg-white rounded-xl border border-red-200 p-6 text-sm text-red-700 space-y-3">
        <div>{loadError}</div>
        <button
          onClick={loadAll}
          className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium"
        >
          Retry
        </button>
      </div>
    );
  }

  if (!perf) {
    return <div className="p-8 text-sm text-slate-500">Loading model evaluation metrics...</div>;
  }

  const leaderboard: ModelMetrics[] = perf.leaderboard || [];
  const activeDetail = leaderboard.find((m) => m.key === selectedKey) || leaderboard[0];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Supervised Model Performance</h1>
        <p className="text-sm text-slate-500">
          Held-out test set evaluation ({perf.test_samples} OSHA narratives) • Selection criterion: {perf.selection_criterion}
        </p>
      </div>

      {/* Leaderboard */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-800">Model Comparison Leaderboard</h2>
          <span className="text-xs text-slate-500">
            Active Model: <strong className="text-teal-700">{perf.active_model_key}</strong>
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">Model</th>
                <th className="py-3 px-3">Threshold</th>
                <th className="py-3 px-3">Recall (SIF)</th>
                <th className="py-3 px-3">Precision</th>
                <th className="py-3 px-3">F1-Score</th>
                <th className="py-3 px-3">Accuracy</th>
                <th className="py-3 px-3">ROC-AUC</th>
                <th className="py-3 px-3">PR-AUC</th>
                <th className="py-3 px-3">Train (s)</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {leaderboard.map((m) => {
                const isActive = m.key === perf.active_model_key;
                return (
                  <tr
                    key={m.key}
                    onClick={() => setSelectedKey(m.key)}
                    className={`cursor-pointer transition-colors ${
                      selectedKey === m.key ? 'bg-teal-50/50' : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="py-3 px-4 font-medium text-slate-900">
                      <div className="flex items-center gap-2">
                        <span>{m.name}</span>
                        {m.is_recommended && (
                          <span className="px-1.5 py-0.5 rounded bg-teal-100 text-teal-800 text-[10px] font-semibold">
                            Recommended
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-3">{m.recommended_threshold.toFixed(2)}</td>
                    <td className="py-3 px-3 font-semibold text-teal-700">
                      {(m.recall * 100).toFixed(2)}%
                    </td>
                    <td className="py-3 px-3">{(m.precision * 100).toFixed(2)}%</td>
                    <td className="py-3 px-3 font-medium">{(m.f1_score * 100).toFixed(2)}%</td>
                    <td className="py-3 px-3">{(m.accuracy * 100).toFixed(2)}%</td>
                    <td className="py-3 px-3">{m.roc_auc.toFixed(4)}</td>
                    <td className="py-3 px-3">{m.pr_auc.toFixed(4)}</td>
                    <td className="py-3 px-3">{m.training_time_sec}s</td>
                    <td className="py-3 px-4 text-right">
                      {isActive ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Active
                        </span>
                      ) : (
                        <button
                          disabled={activating}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleActivate(m.key);
                          }}
                          className="px-2.5 py-1 rounded bg-slate-900 text-white hover:bg-slate-800 text-[11px]"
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
        {perf.optional_bert && (
          <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 text-xs text-slate-600 flex items-center gap-2">
            <Info className="w-4 h-4 text-slate-400 shrink-0" />
            <span>
              <strong>Optional Fine-tuned BERT:</strong> {perf.optional_bert.reason}
            </span>
          </div>
        )}
      </div>

      {/* Selected Model Diagnostics: Confusion Matrix, PR Curve, Threshold Sweep */}
      {activeDetail && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-4">
            <h3 className="text-sm font-semibold text-slate-800">
              Confusion Matrix — {activeDetail.name}
            </h3>
            <div className="grid grid-cols-2 gap-3 text-center">
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200">
                <div className="text-[11px] text-emerald-700 font-medium">True Negative (TN)</div>
                <div className="text-xl font-bold text-emerald-900">
                  {activeDetail.confusion_matrix.tn}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-amber-50 border border-amber-200">
                <div className="text-[11px] text-amber-700 font-medium">False Positive (FP)</div>
                <div className="text-xl font-bold text-amber-900">
                  {activeDetail.confusion_matrix.fp}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-red-50 border border-red-200">
                <div className="text-[11px] text-red-700 font-medium">False Negative (FN)</div>
                <div className="text-xl font-bold text-red-900">
                  {activeDetail.confusion_matrix.fn}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-teal-50 border border-teal-200">
                <div className="text-[11px] text-teal-700 font-medium">True Positive (TP)</div>
                <div className="text-xl font-bold text-teal-900">
                  {activeDetail.confusion_matrix.tp}
                </div>
              </div>
            </div>
            <div className="text-xs text-slate-600 space-y-1 pt-2 border-t border-slate-100">
              <div>False Positive Rate (FPR): <strong>{(activeDetail.fpr * 100).toFixed(2)}%</strong></div>
              <div>False Negative Rate (FNR): <strong>{(activeDetail.fnr * 100).toFixed(2)}%</strong></div>
              <div>Inference Speed: <strong>{activeDetail.inference_time_ms_per_sample} ms / report</strong></div>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
            <h3 className="text-sm font-semibold text-slate-800 mb-3">
              Precision-Recall Trade-off (Validation Sweep)
            </h3>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={activeDetail.threshold_sweep}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="threshold" tick={{ fontSize: 11 }} />
                  <YAxis domain={[0.4, 1]} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Line type="monotone" dataKey="recall" stroke="#dc2626" name="Recall" strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="precision" stroke="#0d9488" name="Precision" strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="f1_score" stroke="#334155" name="F1 Score" strokeWidth={2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
              <Cpu className="w-4 h-4 text-teal-600" />
              <span>Dataset & Split Statistics</span>
            </div>
            {dataset && (
              <div className="text-xs text-slate-600 space-y-1.5">
                <p><strong>Source:</strong> {dataset.dataset_name}</p>
                <p><strong>Raw Records:</strong> {dataset.raw_records?.toLocaleString()}</p>
                <p><strong>Duplicates Removed:</strong> {dataset.duplicates_removed?.toLocaleString()}</p>
                <p><strong>Train / Val / Test:</strong> {dataset.splits?.train} / {dataset.splits?.validation} / {dataset.splits?.test}</p>
                <p><strong>Positive Rate (SIF):</strong> {(dataset.class_distribution?.positive_rate * 100).toFixed(1)}%</p>
                <p className="text-[11px] text-slate-500 pt-2 border-t border-slate-100 leading-relaxed">
                  {dataset.label_methodology}
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

