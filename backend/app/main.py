"""Main FastAPI Application Entrypoint for SIF Safety Intelligence Platform."""
import hashlib
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.util import get_remote_address

from app.config import settings
from app.database import Base, SessionLocal, engine
from app.ml.model_manager import model_manager
from app.models.db_models import ActiveModelConfig
from app.routes import analytics, incidents, models, prediction
from app.schemas.api_schemas import LoginRequest, LoginResponse

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger(__name__)

limiter = Limiter(key_func=get_remote_address)


@asynccontextmanager
async def lifespan(app: FastAPI):
    # 1. Initialize database tables
    Base.metadata.create_all(bind=engine)
    # 2. Load pre-trained ML model artifacts (no retraining on startup)
    model_manager.load_artifacts()

    # 3. Sync persisted active model config from DB if present
    db = SessionLocal()
    try:
        cfg = db.query(ActiveModelConfig).first()
        if cfg and cfg.active_model_key in model_manager.pipelines:
            model_manager.active_model_key = cfg.active_model_key
            model_manager.active_threshold = cfg.active_threshold
        elif model_manager.is_loaded and not cfg:
            db.add(
                ActiveModelConfig(
                    active_model_key=model_manager.active_model_key,
                    active_threshold=model_manager.active_threshold,
                )
            )
            db.commit()
    finally:
        db.close()

    yield


app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    description=(
        "Supervised Machine Learning API for identifying Serious Injury and Fatality (SIF) "
        "precursors in workplace incident narratives with phrase-level explainability."
    ),
    lifespan=lifespan,
)

app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_origin_regex=settings.CORS_ORIGIN_REGEX,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(prediction.router)
app.include_router(incidents.router)
app.include_router(models.router)
app.include_router(analytics.router)


@app.get("/api/health", tags=["Health"])
def health_check():
    return {
        "status": "healthy" if model_manager.is_loaded else "degraded",
        "app_name": settings.APP_NAME,
        "version": settings.APP_VERSION,
        "environment": settings.ENVIRONMENT,
        "models_loaded": len(model_manager.pipelines),
        "active_model_key": model_manager.active_model_key,
        "active_threshold": model_manager.active_threshold,
    }


@app.post("/api/auth/login", response_model=LoginResponse, tags=["Auth"])
def demo_login(payload: LoginRequest):
    if (
        payload.username != settings.DEMO_AUTH_USERNAME
        or payload.password != settings.DEMO_AUTH_PASSWORD
    ):
        raise HTTPException(status_code=401, detail="Invalid credentials.")
    token = hashlib.sha256(f"{payload.username}:{settings.AUTH_TOKEN_SECRET}".encode()).hexdigest()
    return LoginResponse(
        access_token=token,
        user={
            "username": payload.username,
            "name": "Safety Operations Lead",
            "role": "EHS Administrator",
        },
    )

