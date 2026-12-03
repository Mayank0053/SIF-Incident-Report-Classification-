import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Download, Eye, Search, Trash2, X } from 'lucide-react';
import { safetyApi } from '../api/client';
import { IncidentItem } from '../types';
import { getIncidentVisual } from '../utils/incidentImages';

export const HistoryPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const initialQ = searchParams.get('q') || '';
  const [items, setItems] = useState<IncidentItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState(initialQ);
  const [classification, setClassification] = useState<string>('');
  const [priority, setPriority] = useState<string>('');
  const [selected, setSelected] = useState<IncidentItem | null>(null);
  const [loading, setLoading] = useState(false);

  const fetchIncidents = async () => {
    setLoading(true);
    try {
      const data = await safetyApi.getIncidents({
        page,
        page_size: 15,
        search: search || undefined,
        classification: classification !== '' ? Number(classification) : undefined,
        priority: priority || undefined,
      });
      setItems(data.items || []);
      setTotal(data.total || 0);
    } catch (err) {
      console.error('Failed to fetch incidents:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const qParam = searchParams.get('q') || '';
    if (qParam !== search) {
      setSearch(qParam);
      setPage(1);
    }
  }, [searchParams]);

  useEffect(() => {
    fetchIncidents();
  }, [page, classification, priority, search]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    fetchIncidents();
  };

  const openDetail = async (id: number) => {
    const detail = await safetyApi.getIncidentDetail(id);
    setSelected(detail);
  };

  const handleReviewChange = async (id: number, status: string) => {
    await safetyApi.updateReviewStatus(id, status);
    if (selected && selected.id === id) {
      setSelected({ ...selected, human_review_status: status });
    }
    fetchIncidents();
  };

  const handleDelete = async (id: number) => {
    await safetyApi.deleteIncident(id);
    if (selected?.id === id) setSelected(null);
    fetchIncidents();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Incident History Repository</h1>
          <p className="text-sm text-slate-500">
            Searchable database of analyzed workplace incident reports and human safety-review statuses
          </p>
        </div>
        <a
          href={safetyApi.getExportUrl('csv')}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <Download className="w-4 h-4" />
          Export CSV
        </a>
      </div>

      {/* Filters */}
      <form
        onSubmit={handleSearchSubmit}
        className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs flex flex-wrap items-center gap-3"
      >
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search incident ID, narrative text, or category..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
          />
        </div>
        <select
          value={classification}
          onChange={(e) => {
            setClassification(e.target.value);
            setPage(1);
          }}
          className="text-sm border border-slate-300 rounded-lg px-3 py-2 bg-white"
        >
          <option value="">All Classifications</option>
          <option value="1">Potential SIF Precursor</option>
          <option value="0">No Identified SIF Precursor</option>
        </select>
        <select
          value={priority}
          onChange={(e) => {
            setPriority(e.target.value);
            setPage(1);
          }}
          className="text-sm border border-slate-300 rounded-lg px-3 py-2 bg-white"
        >
          <option value="">All Priorities</option>
          <option value="High">High Priority</option>
          <option value="Medium">Medium Priority</option>
          <option value="Low">Low Priority</option>
        </select>
        <button
          type="submit"
          className="px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-medium hover:bg-slate-800"
        >
          Search
        </button>
      </form>

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">Photo</th>
                <th className="py-3 px-4">Incident ID</th>
                <th className="py-3 px-4">Narrative Summary</th>
                <th className="py-3 px-4">Classification</th>
                <th className="py-3 px-4">Score</th>
                <th className="py-3 px-4">Priority</th>
                <th className="py-3 px-4">Review Status</th>
                <th className="py-3 px-4">Analyzed</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-slate-500">
                    Loading incident history...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-slate-500">
                    No matching incident records found.
                  </td>
                </tr>
              ) : (
                items.map((item) => {
                  const visual = getIncidentVisual(item.precursor_category, item.narrative);
                  return (
                  <tr key={item.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4">
                      <img
                        src={visual.src}
                        alt={visual.alt}
                        className="w-12 h-10 rounded-md object-cover border border-slate-200"
                      />
                    </td>
                    <td className="py-3 px-4 font-semibold text-slate-800 whitespace-nowrap">
                      {item.incident_code}
                      {item.is_synthetic_demo && (
                        <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-normal">
                          Demo
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 max-w-xs truncate text-slate-600">
                      {item.narrative}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={`px-2 py-0.5 rounded-full font-medium ${
                          item.classification === 1
                            ? 'bg-red-50 text-red-700'
                            : 'bg-teal-50 text-teal-700'
                        }`}
                      >
                        {item.classification === 1 ? 'SIF Precursor' : 'Non-SIF'}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-medium">
                      {(item.confidence_score * 100).toFixed(1)}%
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`font-semibold ${
                          item.review_priority === 'High'
                            ? 'text-red-600'
                            : item.review_priority === 'Medium'
                            ? 'text-amber-600'
                            : 'text-slate-600'
                        }`}
                      >
                        {item.review_priority}
                      </span>
                    </td>
                    <td className="py-3 px-4">{item.human_review_status}</td>
                    <td className="py-3 px-4 text-slate-500 whitespace-nowrap">
                      {new Date(item.created_at).toLocaleDateString()}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                      <button
                        onClick={() => openDetail(item.id)}
                        className="p-1.5 rounded hover:bg-slate-100 text-slate-600"
                        title="View Details"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleDelete(item.id)}
                        className="p-1.5 rounded hover:bg-red-50 text-red-600"
                        title="Delete Record"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
          <span>Total records: {total}</span>
          <div className="flex items-center gap-2">
            <button
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="px-2.5 py-1 rounded border border-slate-300 disabled:opacity-40"
            >
              Previous
            </button>
            <span>Page {page}</span>
            <button
              disabled={page * 15 >= total}
              onClick={() => setPage((p) => p + 1)}
              className="px-2.5 py-1 rounded border border-slate-300 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* Detail Modal */}
      {selected && (
        <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl max-w-2xl w-full p-6 space-y-4 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  {selected.incident_code} — {selected.classification_label}
                </h3>
                <p className="text-xs text-slate-500">
                  Model: {selected.model_key} (v{selected.model_version}) • Score:{' '}
                  {(selected.confidence_score * 100).toFixed(1)}%
                </p>
              </div>
              <button onClick={() => setSelected(null)} className="p-1 text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="rounded-xl overflow-hidden border border-slate-200">
              {(() => {
                const visual = getIncidentVisual(selected.precursor_category, selected.narrative);
                return (
                  <img src={visual.src} alt={visual.alt} className="w-full h-44 object-cover" />
                );
              })()}
            </div>

            <div className="text-sm text-slate-800 bg-slate-50 p-3.5 rounded-lg border border-slate-200">
              {selected.narrative}
            </div>

            <div className="text-xs text-slate-700 space-y-1">
              <p><strong>Precursor Category:</strong> {selected.precursor_category}</p>
              <p><strong>Explanation:</strong> {selected.explanation_summary}</p>
              <p><strong>Recommended Action:</strong> {selected.recommended_action}</p>
            </div>

            <div className="pt-2 border-t border-slate-200 flex items-center justify-between gap-3">
              <label className="text-xs font-semibold text-slate-700">
                Human Safety-Team Review Status:
              </label>
              <select
                value={selected.human_review_status}
                onChange={(e) => handleReviewChange(selected.id, e.target.value)}
                className="text-xs border border-slate-300 rounded-lg px-3 py-1.5 bg-white"
              >
                <option value="Pending Safety Review">Pending Safety Review</option>
                <option value="Confirmed SIF Precursor">Confirmed SIF Precursor</option>
                <option value="Confirmed Non-SIF">Confirmed Non-SIF</option>
                <option value="Escalated">Escalated</option>
              </select>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

