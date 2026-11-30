# SIF Incident-Report Classification — AI-Powered Workplace Safety Intelligence Platform (SIH26165)

A full-stack, research-oriented decision-support platform for identifying **Serious Injury and Fatality (SIF) precursors** in workplace incident narratives using **strictly supervised machine learning**, phrase-level explainability, and high-recall risk prioritization.

> **Decision-Support Disclaimer:** This platform provides decision support for safety teams. Model confidence scores reflect statistical similarity to historical OSHA incident patterns, not a scientifically established probability of future injury or proof of causation. **Mandatory human safety-team review is required for every flagged report.**

---

## Architecture Overview

- **ML Pipeline (`backend/training/`)**: Strictly supervised learning (NO unsupervised clustering, topic modeling, or anomaly detection) trained on **OSHA Severe Injury Reports (Jan 2015 – Nov 2025)** with transparent OIICS-derived proxy SIF labels (zero narrative-text leakage).
- **Backend (`backend/app/`)**: FastAPI + SQLAlchemy (PostgreSQL in production, SQLite for local dev) + pre-trained model serving + SHAP / linear phrase-level Explainable AI + CSV/PDF ReportLab exports.
- **Frontend (`frontend/`)**: React + TypeScript + Vite + Tailwind CSS + Recharts + Lucide React.

---

## Local Setup & Startup

### 1. Backend Setup
```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate | Linux/Mac: source .venv/bin/activate
pip install -r requirements.txt
```

### 2. Run Supervised ML Training Pipeline (Optional — Artifacts Already Included)
```bash
python training/prepare_dataset.py
python training/train_models.py
python training/tune_threshold.py
python training/evaluate_models.py
```

### 3. Start FastAPI Backend
```bash
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```
Swagger API Docs: `http://localhost:8000/docs`

### 4. Start React Frontend
```bash
cd frontend
npm install
npm run dev
```
Frontend URL: `http://localhost:5173`

---

## Testing
```bash
cd backend
pytest tests/test_api_and_ml.py -v
```
All 8 automated tests verify preprocessing, artifact loading, `/api/health`, single prediction + DB persistence, batch CSV upload & deduplication, model performance endpoints, live evaluation of 10 synthetic demonstration examples, and CSV/PDF export.

---

## Deployment (Render)
Use the included `render.yaml` Blueprint to deploy:
1. **Managed PostgreSQL** (`sif-safety-db`)
2. **FastAPI Web Service** (`sif-safety-backend`) with `DATABASE_URL` and `CORS_ORIGINS`
3. **React Static Site** (`sif-safety-frontend`) with `VITE_API_BASE_URL`

---

## Known Limitations
- **Proxy Labels:** OSHA Severe Injury Reports do not include an explicit "SIF Precursor" column; labels were derived transparently from structured OIICS Event codes and severe outcome flags (Amputation / Loss of Eye).
- **Optional BERT:** Fine-tuned BERT (`bert_transformer`) is documented as optional and was not trained in the CPU-only environment.
- **Class Imbalance:** Because OSHA severe injury logs skew toward severe events (76.5% Class 1), class weighting (`balanced` / `scale_pos_weight`) and validation-set threshold tuning are applied.

