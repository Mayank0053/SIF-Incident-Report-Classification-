import axios from 'axios';

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000';

export const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
});

export const safetyApi = {
  getHealth: () => api.get('/api/health').then((r) => r.data),
  getDashboardSummary: () => api.get('/api/dashboard/summary').then((r) => r.data),
  predictSingle: (payload: {
    narrative: string;
    model_key?: string;
    threshold?: number;
    save_to_db?: boolean;
    is_synthetic_demo?: boolean;
  }) => api.post('/api/predict', payload).then((r) => r.data),

  predictBatch: (formData: FormData) =>
    api
      .post('/api/predict/batch', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      .then((r) => r.data),

  getIncidents: (params: Record<string, string | number | undefined>) =>
    api.get('/api/incidents', { params }).then((r) => r.data),
  getIncidentDetail: (id: number) =>
    api.get(`/api/incidents/${id}`).then((r) => r.data),
  updateReviewStatus: (id: number, human_review_status: string) =>
    api.patch(`/api/incidents/${id}/review`, { human_review_status }).then((r) => r.data),
  deleteIncident: (id: number) =>
    api.delete(`/api/incidents/${id}`).then((r) => r.data),

  getModels: () => api.get('/api/models').then((r) => r.data),
  getModelsPerformance: () => api.get('/api/models/performance').then((r) => r.data),
  getActiveModel: () => api.get('/api/models/active').then((r) => r.data),
  activateModel: (model_key: string, threshold?: number) =>
    api.post('/api/models/activate', { model_key, threshold }).then((r) => r.data),

  getDatasetStatus: () => api.get('/api/datasets/status').then((r) => r.data),
  getAnalyticsTrends: () => api.get('/api/analytics/trends').then((r) => r.data),
  getAnalyticsCategories: () => api.get('/api/analytics/categories').then((r) => r.data),

  getDemoExamples: () => api.get('/api/demo/examples').then((r) => r.data),
  seedDemoExamples: () => api.post('/api/demo/seed').then((r) => r.data),

  getExportUrl: (format: 'csv' | 'pdf') =>
    `${API_BASE_URL}/api/reports/export?format=${format}`,
};

