"""
SignalRank — FastAPI Main App
Start with: uvicorn api.main:app --reload --host 0.0.0.0 --port 8000
(run from the project root directory)
"""
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from .interview_loop import router as interview_router
from .score_interview import router as score_router
from .learn_model import router as learn_router
from .vet_resume import router as vet_router
from .mock_interview import router as mock_router
from .jobs import router as jobs_router

app = FastAPI(
    title="SignalRank API",
    description="AI-powered hiring platform backend",
    version="2.0.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(interview_router)
app.include_router(score_router)
app.include_router(learn_router)
app.include_router(vet_router)
app.include_router(mock_router)
app.include_router(jobs_router)


@app.get("/health")
async def health():
    return {"status": "ok", "message": "SignalRank API running"}
