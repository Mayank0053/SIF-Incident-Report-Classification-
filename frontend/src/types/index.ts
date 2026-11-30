export interface ContributingPhrase {
  term: string;
  weight: number;
  direction: 'positive' | 'negative';
}

export interface PredictionResult {
  id: number | null;
  incident_code: string;
  narrative: string;
  classification: number;
  classification_label: string;
  confidence_score: number;
  threshold_used: number;
  review_priority: 'High' | 'Medium' | 'Low';
  precursor_category: string;
  model_key: string;
  model_name: string;
  model_version: string;
  contributing_phrases: ContributingPhrase[];
  negative_phrases: ContributingPhrase[];
  explanation_summary: string;
  recommended_action: string;
  human_review_disclaimer: string;
  is_synthetic_demo: boolean;
  created_at: string;
}

export interface IncidentItem {
  id: number;
  incident_code: string;
  narrative: string;
  classification: number;
  classification_label: string;
  confidence_score: number;
  threshold_used: number;
  review_priority: string;
  precursor_category: string;
  model_key: string;
  model_version: string;
  human_review_status: string;
  is_synthetic_demo: boolean;
  source: string;
  created_at: string;
  contributing_phrases?: ContributingPhrase[];
  negative_phrases?: ContributingPhrase[];
  explanation_summary?: string;
  recommended_action?: string;
}

export interface ModelMetrics {
  key: string;
  name: string;
  version: string;
  status: string;
  recommended_threshold: number;
  is_recommended: boolean;
  accuracy: number;
  precision: number;
  recall: number;
  f1_score: number;
  roc_auc: number;
  pr_auc: number;
  fpr: number;
  fnr: number;
  confusion_matrix: { tn: number; fp: number; fn: number; tp: number };
  training_time_sec: number;
  inference_time_ms_per_sample: number;
  validation_metrics: { precision: number; recall: number; f1_score: number };
  threshold_sweep: Array<{ threshold: number; precision: number; recall: number; f1_score: number }>;
  pr_curve: Array<{ recall: number; precision: number }>;
}

export interface DemoExampleEvaluation {
  incident_code: string;
  is_synthetic_demo: boolean;
  narrative: string;
  expected_classification: number;
  expected_label: string;
  expected_category: string;
  actual_classification: number;
  actual_label: string;
  confidence_score: number;
  threshold_used: number;
  review_priority: string;
  predicted_category: string;
  explanation_summary: string;
  contributing_phrases: ContributingPhrase[];
  matches_expected: boolean;
  model_key: string;
  model_version: string;
}

