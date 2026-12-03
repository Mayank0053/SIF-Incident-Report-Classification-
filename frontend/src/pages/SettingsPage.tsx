import React, { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { safetyApi } from '../api/client';

export const SettingsPage: React.FC = () => {
  const [models, setModels] = useState<any[]>([]);
  const [activeKey, setActiveKey] = useState('');
  const [threshold, setThreshold] = useState(0.3);
  const [savedMsg, setSavedMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    safetyApi
      .getModels()
      .then((data) => {
        setModels(data.models || []);
        setActiveKey(data.active_model_key || '');
        setThreshold(data.active_threshold ?? 0.3);
      })
      .catch(() => {
        setErrorMsg('Unable to load model settings from the backend API.');
      });
  }, []);

  const handleSave = async () => {
    setSavedMsg('');
    setErrorMsg('');
    try {
      await safetyApi.activateModel(activeKey, threshold);
      setSavedMsg('Active model and operating threshold persisted to database.');
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.detail || 'Failed to save settings to the backend.');
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Platform Settings</h1>
        <p className="text-sm text-slate-500">
          Configure the default supervised model and high-recall operating threshold
        </p>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs space-y-5">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
            Default Active Supervised Model
          </label>
          <select
            value={activeKey}
            onChange={(e) => setActiveKey(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
          >
            {models.map((m) => (
              <option key={m.key} value={m.key}>
                {m.name} (Recall: {(m.recall * 100).toFixed(1)}%, F1: {(m.f1_score * 100).toFixed(1)}%)
              </option>
            ))}
          </select>
        </div>

        <div>
          <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1.5">
            <span>Global Operating Threshold</span>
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

        {errorMsg && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
            {errorMsg}
          </div>
        )}

        {savedMsg && (
          <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
            {savedMsg}
          </div>
        )}

        <button
          onClick={handleSave}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-teal-600 text-white text-sm font-medium hover:bg-teal-700"
        >
          <Save className="w-4 h-4" />
          Save Configuration
        </button>
      </div>
    </div>
  );
};

