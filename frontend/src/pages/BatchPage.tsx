import React, { useState } from 'react';
import {
  AlertCircle,
  Download,
  FileSpreadsheet,
  Loader2,
  UploadCloud,
} from 'lucide-react';
import { safetyApi } from '../api/client';

export const BatchPage: React.FC = () => {
  const [file, setFile] = useState<File | null>(null);
  const [headers, setHeaders] = useState<string[]>([]);
  const [narrativeCol, setNarrativeCol] = useState('narrative');
  const [idCol, setIdCol] = useState('');
  const [saveToDb, setSaveToDb] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [batchResult, setBatchResult] = useState<any>(null);
  const [filterClass, setFilterClass] = useState<'all' | '1' | '0'>('all');

  const handleFileSelect = (selected: File | null) => {
    setFile(selected);
    setBatchResult(null);
    setError('');
    if (!selected) {
      setHeaders([]);
      return;
    }
    const reader = new FileReader();
    reader.onload = (e) => {
      const firstLine = String(e.target?.result || '').split(/\r?\n/)[0];
      if (firstLine) {
        const cols = firstLine
          .split(',')
          .map((c) => c.replace(/^\uFEFF/, '').replace(/^"|"$/g, '').trim())
          .filter(Boolean);
        setHeaders(cols);
        const matchNarr = cols.find((c) => /narrative|description|report|text/i.test(c));
        if (matchNarr) setNarrativeCol(matchNarr);
        const matchId = cols.find((c) => /^id$|incident_id|code/i.test(c));
        if (matchId) setIdCol(matchId);
      }
    };
    reader.readAsText(selected.slice(0, 4096));
  };

  const handleSubmit = async () => {
    if (!file) return;
    setLoading(true);
    setError('');
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('narrative_column', narrativeCol);
      if (idCol) fd.append('id_column', idCol);
      fd.append('save_to_db', String(saveToDb));
      const res = await safetyApi.predictBatch(fd);
      setBatchResult(res);
    } catch (err: any) {
      setError(err?.response?.data?.detail || err?.message || 'Batch processing failed.');
    } finally {
      setLoading(false);
    }
  };

  const downloadResultsCsv = () => {
    if (!batchResult?.results) return;
    const rows = [
      ['Row', 'Incident Code', 'Status', 'Classification', 'Confidence', 'Priority', 'Category', 'Error'],
      ...batchResult.results.map((r: any) => [
        r.row_index,
        r.incident_code,
        r.status,
        r.classification_label || '',
        r.confidence_score ?? '',
        r.review_priority || '',
        r.precursor_category || '',
        r.error || '',
      ]),
    ];
    const csv = rows.map((row) => row.map((v: any) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'batch_sif_predictions.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const filteredResults = (batchResult?.results || []).filter((r: any) => {
    if (filterClass === 'all') return true;
    return String(r.classification) === filterClass;
  });

  return (
    <div className="space-y-6 max-w-6xl">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Batch CSV Analysis</h1>
        <p className="text-sm text-slate-500">
          Upload workplace incident CSVs for backend validation, deduplication, and supervised SIF classification
        </p>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs space-y-5">
        <div className="border-2 border-dashed border-slate-300 rounded-xl p-6 text-center hover:border-teal-500 transition-colors">
          <UploadCloud className="w-8 h-8 text-teal-600 mx-auto mb-2" />
          <p className="text-sm font-medium text-slate-700">
            {file ? file.name : 'Select a CSV file containing incident narratives (max 10 MB, 1000 rows)'}
          </p>
          <input
            type="file"
            accept=".csv"
            onChange={(e) => handleFileSelect(e.target.files?.[0] || null)}
            className="mt-3 text-xs text-slate-500 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-medium file:bg-teal-50 file:text-teal-700 hover:file:bg-teal-100"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Narrative Column Name
            </label>
            {headers.length > 0 ? (
              <select
                value={narrativeCol}
                onChange={(e) => setNarrativeCol(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                {headers.map((h) => (
                  <option key={h} value={h}>{h}</option>
                ))}
              </select>
            ) : (
              <input
                type="text"
                value={narrativeCol}
                onChange={(e) => setNarrativeCol(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Incident ID Column (Optional)
            </label>
            {headers.length > 0 ? (
              <select
                value={idCol}
                onChange={(e) => setIdCol(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="">Auto-generate IDs</option>
                {headers.map((h) => (
                  <option key={h} value={h}>{h}</option>
                ))}
              </select>
            ) : (
              <input
                type="text"
                value={idCol}
                onChange={(e) => setIdCol(e.target.value)}
                placeholder="Optional"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            )}
          </div>

          <div className="flex items-end">
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 pb-2.5">
              <input
                type="checkbox"
                checked={saveToDb}
                onChange={(e) => setSaveToDb(e.target.checked)}
                className="rounded border-slate-300 text-teal-600"
              />
              Persist results to database
            </label>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <button
          onClick={handleSubmit}
          disabled={!file || loading}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-teal-600 text-white text-sm font-medium hover:bg-teal-700 disabled:opacity-50"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileSpreadsheet className="w-4 h-4" />}
          {loading ? 'Processing Batch...' : 'Run Batch Classification'}
        </button>
      </div>

      {batchResult && (
        <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap gap-3 text-xs">
              <span className="px-3 py-1.5 rounded-lg bg-slate-100 font-medium">
                Total: {batchResult.total_rows}
              </span>
              <span className="px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 font-medium">
                Successful: {batchResult.successful}
              </span>
              <span className="px-3 py-1.5 rounded-lg bg-amber-50 text-amber-700 font-medium">
                Duplicates: {batchResult.duplicates_detected}
              </span>
              <span className="px-3 py-1.5 rounded-lg bg-red-50 text-red-700 font-medium">
                Failed: {batchResult.failed}
              </span>
            </div>

            <div className="flex items-center gap-3">
              <select
                value={filterClass}
                onChange={(e) => setFilterClass(e.target.value as any)}
                className="text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white"
              >
                <option value="all">All Results</option>
                <option value="1">Potential SIF Precursors Only</option>
                <option value="0">Non-SIF Only</option>
              </select>
              <button
                onClick={downloadResultsCsv}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Download className="w-3.5 h-3.5" />
                Export CSV
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-3">Row</th>
                  <th className="py-2.5 px-3">Incident ID</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3">Classification</th>
                  <th className="py-2.5 px-3">Confidence</th>
                  <th className="py-2.5 px-3">Priority</th>
                  <th className="py-2.5 px-3">Category</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredResults.map((r: any) => (
                  <tr key={r.row_index} className="hover:bg-slate-50">
                    <td className="py-2.5 px-3 text-slate-500">{r.row_index}</td>
                    <td className="py-2.5 px-3 font-medium text-slate-800">{r.incident_code}</td>
                    <td className="py-2.5 px-3">{r.status}</td>
                    <td className="py-2.5 px-3">
                      {r.status === 'success' ? (
                        <span
                          className={`px-2 py-0.5 rounded-full font-medium ${
                            r.classification === 1
                              ? 'bg-red-50 text-red-700'
                              : 'bg-teal-50 text-teal-700'
                          }`}
                        >
                          {r.classification_label}
                        </span>
                      ) : (
                        <span className="text-red-600">{r.error}</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3">
                      {r.confidence_score != null ? `${(r.confidence_score * 100).toFixed(1)}%` : '-'}
                    </td>
                    <td className="py-2.5 px-3">{r.review_priority || '-'}</td>
                    <td className="py-2.5 px-3">{r.precursor_category || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

