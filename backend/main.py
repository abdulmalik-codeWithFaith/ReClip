"""ReClip API. Run with: uvicorn main:app --reload"""
import asyncio
import logging
import tempfile
import uuid
from contextlib import asynccontextmanager
from pathlib import Path
from threading import Lock, Semaphore

from dotenv import load_dotenv
from fastapi import BackgroundTasks, FastAPI, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware

from ai import describe
from analyzer import analyze
from render_api import make_router
from security import guard_uploads
from storage import make_storage_router

load_dotenv(Path(__file__).with_name(".env"))

MAX_BYTES = 100 * 1024 * 1024
MAX_JOBS = 200
ALLOWED = {".mp4", ".mov", ".webm", ".m4v"}

jobs: dict[str, dict] = {}
renders = make_router(jobs)


@asynccontextmanager
async def lifespan(_: FastAPI):
    async def clean_forever():
        while True:
            try:
                await asyncio.to_thread(renders.cleanup)
            except Exception:
                logging.exception("Cleanup failed")
            await asyncio.sleep(600)

    task = asyncio.create_task(clean_forever())
    yield
    task.cancel()


app = FastAPI(title="ReClip API", lifespan=lifespan)
app.middleware("http")(guard_uploads)  # added before CORS so refusals still reach the browser
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "https://re-clip-ai.vercel.app"],
    allow_methods=["GET", "POST", "DELETE"],
    allow_headers=["*"],
)

# Kept in memory for development. Redis + Celery will replace this.
jobs_lock = Lock()
workers = Semaphore(1)  # one video at a time keeps memory low
app.include_router(renders)
app.include_router(make_storage_router(renders.finished_path))


def run_job(job_id: str, path: Path) -> None:
    try:
        with workers:
            jobs[job_id] = {"status": "processing"}
            result = analyze(str(path))
            result.update(describe(str(path), result["blueprint"]["sections"]))
            jobs[job_id] = {"status": "done", "result": result}
    except ValueError as error:
        jobs[job_id] = {"status": "failed", "error": str(error)}
    except Exception:
        logging.exception("Analysis failed for job %s", job_id)
        jobs[job_id] = {"status": "failed", "error": "The video could not be analysed."}
    finally:
        path.unlink(missing_ok=True)  # never keep guest uploads


@app.get("/health")
def health():
    return {"ok": True}


@app.post("/analyses", status_code=202)
def create_analysis(file: UploadFile, background: BackgroundTasks):
    suffix = Path(file.filename or "").suffix.lower()
    if suffix not in ALLOWED:
        raise HTTPException(415, "Upload an MP4, MOV, M4V or WebM video.")

    # The file name from the user is never used as a path
    target = Path(tempfile.gettempdir()) / f"reclip-{uuid.uuid4().hex}{suffix}"
    size = 0
    with target.open("wb") as out:
        while chunk := file.file.read(1024 * 1024):
            size += len(chunk)
            if size > MAX_BYTES:
                break
            out.write(chunk)
    if size == 0 or size > MAX_BYTES:
        target.unlink(missing_ok=True)
        if size == 0:
            raise HTTPException(400, "That file is empty.")
        raise HTTPException(413, "Videos must be 100 MB or smaller.")

    job_id = uuid.uuid4().hex
    with jobs_lock:
        while len(jobs) >= MAX_JOBS:
            jobs.pop(next(iter(jobs)))
        jobs[job_id] = {"status": "queued"}
    background.add_task(run_job, job_id, target)
    return {"id": job_id}


@app.get("/analyses/{job_id}")
def get_analysis(job_id: str):
    job = jobs.get(job_id)
    if not job:
        raise HTTPException(404, "Analysis not found.")
    return job
