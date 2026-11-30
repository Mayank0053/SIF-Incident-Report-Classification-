# Research & Technical Documentation
## SIF Incident-Report Classification: High-Recall Supervised Learning & Explainable Precursor Prioritization

### 1. Abstract
Workplace incident-reporting systems accumulate thousands of free-text narratives that frequently conceal high-energy Serious Injury and Fatality (SIF) precursors among routine low-severity events. This work presents a full-stack, strictly supervised machine learning platform trained on 35,000 deduplicated records from the official U.S. OSHA Severe Injury Reports corpus (105,996 raw records, Jan 2015 – Nov 2025). Five supervised classifiers—TF-IDF + Logistic Regression, Calibrated Linear SVM, Multinomial Naive Bayes, Random Forest, and XGBoost—are trained with class-imbalance handling and validation-set high-recall threshold optimization, paired with a secondary precursor-category classifier and phrase-level Explainable AI (XAI).

### 2. Introduction & 3. Problem Statement
Manual triage of safety narratives is slow, inconsistent, and prone to alert fatigue. Missing a single SIF precursor (false negative) carries severe human and operational consequences, whereas excessive false positives overwhelm safety teams.

### 4. Existing System Limitations
1. **Keyword-only rule engines** fail on paraphrased or context-dependent narratives.
2. **Unsupervised topic/clustering methods** cannot guarantee alignment with safety-defined SIF precursor criteria and lack calibrated risk scores.
3. **Black-box classifiers** without phrase-level explanations fail to earn safety-team trust.

### 5. Proposed System & 6. Research Objectives
We implement a **High-Recall SIF Precursor Prioritization and Explainable Incident Review Framework** that:
- Uses strictly supervised classification (no unsupervised learning).
- Tunes operating thresholds strictly on the validation split to achieve Recall >= 0.88 while maximizing F1.
- Provides phrase-level positive/negative evidence and mandatory human-in-the-loop review workflows.

### 7. Dataset Description
- **Source:** U.S. Department of Labor / OSHA Severe Injury Reports (`January2015toNovember2025.csv`, 105,996 records, 28 columns).
- **Cleaning & Deduplication:** Filtered empty/short narratives (< 20 chars) and exact duplicates after normalization; stratified sample of 35,000 unique narratives split 70/15/15 into Train (24,500), Validation (5,250), and Test (5,250).
- **Transparent Proxy Labeling:** Derived strictly from structured OIICS `Event` codes, `EventTitle`, `SourceTitle`, and `Amputation` / `Loss of Eye` flags—never from `Final Narrative`—preventing target leakage. Class 1 (Potential SIF Precursor): 76.5% (26,785); Class 0 (Non-SIF): 23.5% (8,215).

### 8. Data Preprocessing Methodology
Shared `clean_narrative()` function across training and serving: HTML/control-character sanitization, lowercasing, unit normalization (`12 ft` -> `12 feet`, `480v` -> `480 volts`), LOTO normalization (`lockout tagout loto`), and preservation of compound safety terms (`struck-by`, `caught-in`).

### 9. Supervised Learning Methodology & 10. Model Architecture
All models share a TF-IDF n-gram (1,2) representation (`sublinear_tf=True`, `min_df=3`, `max_df=0.95`):
1. **TF-IDF + Logistic Regression** (`class_weight='balanced'`, `C=1.5`)
2. **TF-IDF + Linear SVM** (`CalibratedClassifierCV` with 3-fold sigmoid calibration)
3. **TF-IDF + Multinomial Naive Bayes** (`alpha=0.5`)
4. **TF-IDF + Random Forest** (`n_estimators=150`, `max_depth=35`, `class_weight='balanced'`)
5. **TF-IDF + XGBoost** (`n_estimators=200`, `max_depth=6`, `scale_pos_weight=neg/pos`)
6. **Optional Fine-tuned BERT:** Documented as optional; not executed in CPU-only runtime.

### 11. Mathematical Formulation
For linear/calibrated models, TF-IDF vector $x \in \mathbb{R}^d$ maps to log-odds $z = w^\top x + b$ and probability $P(y=1 \mid x) = \sigma(z) = \frac{1}{1 + e^{-z}}$. Decision rule: $\hat{y} = \mathbb{I}[P(y=1 \mid x) \ge \tau]$, where $\tau$ is selected on validation data:
$$\tau^* = \arg\max_{\tau \in [0.20, 0.80]} F_1(\tau) \quad \text{subject to} \quad \text{Recall}(\tau) \ge 0.88$$

### 12. Model Comparison & 21. Experimental Results (Held-Out Test Set, $N = 5,250$)
| Model | Val-Tuned Threshold | Recall (SIF) | Precision | F1-Score | ROC-AUC | PR-AUC | Train Time |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **TF-IDF + Logistic Regression** *(Recommended)* | **0.30** | **0.9422** | **0.9092** | **0.9254** | **0.9268** | **0.9756** | 2.55s |
| TF-IDF + Linear SVM (Calibrated) | 0.50 | 0.9447 | 0.9046 | 0.9243 | 0.9240 | 0.9738 | 2.95s |
| TF-IDF + XGBoost | 0.25 | 0.9574 | 0.8921 | 0.9236 | 0.9264 | 0.9756 | 40.00s |
| TF-IDF + Multinomial Naive Bayes | 0.40 | 0.9442 | 0.8963 | 0.9196 | 0.9130 | 0.9706 | 2.23s |
| TF-IDF + Random Forest | 0.40 | 0.9258 | 0.8961 | 0.9107 | 0.9067 | 0.9687 | 5.05s |

### 13. Evaluation Methodology, 14. Precision-Recall Trade-off & 15. Threshold Selection
Validation-only threshold sweeps prevent test-set leakage. Safety teams can adjust the operating threshold dynamically via UI/API.

### 16. Explainable AI Methodology
- **Linear/Calibrated/NB models:** Exact feature contribution $\phi_j = x_j \cdot w_j$ (or log-likelihood ratio for NB).
- **Tree models (XGBoost/RF):** `shap.TreeExplainer` for single-narrative explanations, falling back to TF-IDF-weighted feature importance in high-throughput batch mode.
- Explanations highlight contributing phrases without claiming causal proof.

### 17. System, 18. Frontend, 19. Backend & 20. API Architecture
- **Backend:** FastAPI REST service (`backend/app/main.py`) with SQLAlchemy ORM (`IncidentRecord`, `ActiveModelConfig`), ReportLab PDF export, SlowAPI rate limiting, and input sanitization.
- **Frontend:** React + TypeScript + Vite + Tailwind CSS + Recharts 7-page enterprise dashboard.

### 22. Limitations & 23. Future Scope
- **Limitations:** OIICS proxy labels vs. human-adjudicated SIF ground truth; CPU-only environment precluded BERT fine-tuning; severe-injury corpus baseline positive rate (76.5%) differs from general near-miss logs.
- **Future Scope (Planned, Not Yet Implemented):** GPU fine-tuning of Domain-Adapted RoBERTa/DeBERTa; active-learning feedback loop from human safety-team review decisions stored in `human_review_status`.

### 24. References
1. U.S. Department of Labor, OSHA Severe Injury Reporting Program (2015–2025).
2. Edison Electric Institute (EEI) & Campbell Institute, *Serious Injury and Fatality (SIF) Prevention Model*.
3. Lundberg & Lee (2017), *A Unified Approach to Interpreting Model Predictions (SHAP)*, NeurIPS.

---

## Phase 11: Innovation & Patent-Oriented Technical Contribution
Simply combining TF-IDF, XGBoost, and BERT is **not** a patentable invention. Instead, our technical investigation centers on a **High-Recall SIF Precursor Prioritization and Explainable Incident Review Framework** integrating:
1. **Leakage-Free OIICS-to-Narrative Proxy Supervision** for severe injury corpora lacking explicit SIF tags.
2. **Recall-Constrained Dynamic Threshold Governance** ($\tau^*$ constrained by minimum recall $\ge 0.88$ on validation data, decoupled from test evaluation).
3. **Dual-Stage Hierarchical Classification + Phrase-Level Evidence** (binary SIF risk + secondary precursor taxonomy + exact/SHAP term attribution + mandatory human-review state tracking).
*Note: Patentability is not guaranteed; formal prior-art search against industrial EHS NLP triage systems (e.g., OSHA/NIOSH safety narrative classifiers) is required before filing.*

