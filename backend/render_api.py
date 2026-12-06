"""Upload media, follow the render, fetch the finished video."""
import json
import logging
import shutil
import tempfile
import time
import uuid
from pathlib import Path
from threading import Lock, Semaphore
from typing import Callable

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse

from effects import MAX_TEXT
from render import FORMATS, PHOTO_TYPES, media_sections, render
from security import KEEP_SECONDS, delete_leftovers, signed_in_user

MB = 1024 * 1024
VIDEO_TYPES = {".mp4", ".mov", ".m4v", ".webm"}
MUSIC_TYPES = {".mp3", ".m4a", ".wav"}
assert (VIDEO_TYPES | MUSIC_TYPES) <= set(FORMATS)
MAX_SECTIONS = 40
MAX_FILES = 60
MAX_CAPTIONS = 600
MAX_TOTAL = 500 * MB
MAX_RENDERS = 20


def save(upload: UploadFile, folder: Path, name: str, allowed: set[str], limit: int) -> Path:
    suffix = Path(upload.filename or "").suffix.lower()
    if suffix not in allowed:
        raise HTTPException(415, f"{upload.filename} is not a supported file type.")
    target = folder / f"{name}{suffix}"  # the user's file name is never used as a path
    size = 0
    with target.open("wb") as out:
        while chunk := upload.file.read(MB):
            size += len(chunk)
            if size > limit:
                raise HTTPException(413, f"{upload.filename} is over {limit // MB} MB.")
            out.write(chunk)
    if size == 0:
        raise HTTPException(400, f"{upload.filename} is empty.")
    return target


def read_list(raw: str, count: int, valid: Callable[[object], bool], name: str) -> list | None:
    """Checks a JSON list sent by the browser. Empty means 'not given'."""
    if not raw:
        return None
    try:
        values = json.loads(raw)
    except (json.JSONDecodeError, RecursionError):
        values = None
    if not isinstance(values, list) or len(values) != count or not all(valid(v) for v in values):
        raise HTTPException(400, f"The {name} are not valid.")
    return values


def make_router(analyses: dict) -> APIRouter:
    router = APIRouter(prefix="/renders")
    renders: dict[str, dict] = {}
    lock = Lock()
    worker = Semaphore(1)

    def forget_old() -> None:
        """Deletes guest videos after an hour."""
        with lock:
            for key, item in list(renders.items()):
                finished = item["status"] in ("done", "failed")
                if finished and time.time() - item["created"] > KEEP_SECONDS:
                    shutil.rmtree(item["folder"], ignore_errors=True)
                    del renders[key]

    def run(render_id: str, analysis: dict, media: list[Path], music: Path | None, options: dict) -> None:
        item = renders[render_id]
        try:
            with worker:
                item["status"] = "processing"
                render(analysis, media, music, item["folder"],
                       lambda done, total: item.update(done=done, total=total), options)
                item["status"] = "done"
        except ValueError as error:
            logging.warning("Render %s failed: %s", render_id, error.__cause__ or error)
            item.update(status="failed", error=str(error))
        except Exception:
            logging.exception("Render %s failed", render_id)
            item.update(status="failed", error="The video could not be made.")
        finally:
            for path in item["folder"].iterdir():  # keep only the finished video
                if path.name not in ("output.mp4", "preview.mp4"):
                    path.unlink(missing_ok=True)

    @router.post("", status_code=202)
    def create(background: BackgroundTasks, analysis_id: str = Form(...),
               files: list[UploadFile] = File(...), music: UploadFile | None = File(None),
               texts: str = Form(""), captions: str = Form(""), slots: str = Form(""), beat_sync: bool = Form(False),
               watermark: str = Form("", max_length=20), clip_sound: bool = Form(True)):
        forget_old()
        job = analyses.get(analysis_id)
        if not job or job["status"] != "done":
            raise HTTPException(404, "This analysis is no longer available. Upload the reference video again.")
        analysis = job["result"]
        sections = analysis["blueprint"]["sections"]
        needed = media_sections(analysis)
        if len(sections) > MAX_SECTIONS:
            raise HTTPException(400, "This video has too many separate parts to rebuild yet.")
        if not len(needed) <= len(files) <= MAX_FILES:
            raise HTTPException(400, f"Add between {len(needed)} and {MAX_FILES} photos or clips.")
        places = read_list(slots, len(files), lambda v: type(v) is int and v in needed, "slots")
        if (places is None and len(files) != len(needed)) or (places is not None and set(places) != set(needed)):
            raise HTTPException(400, "Add at least one photo or clip to every part of the video.")
        options = {
            "texts": read_list(texts, len(sections), lambda v: isinstance(v, str) and len(v) <= MAX_TEXT, "texts"),
            "slots": places,
            "captions": read_list(captions, len(sections),
                                  lambda v: isinstance(v, str) and len(v) <= MAX_CAPTIONS, "captions"),
            "beat_sync": beat_sync,
            "watermark": watermark,
            "clip_sound": clip_sound,
        }
        if len(renders) >= MAX_RENDERS:
            raise HTTPException(429, "The engine is busy. Try again later.")

        folder = Path(tempfile.mkdtemp(prefix="reclip-render-"))
        try:
            media, total = [], 0
            for i, upload in enumerate(files):
                is_photo = Path(upload.filename or "").suffix.lower() in PHOTO_TYPES
                path = save(upload, folder, f"media{i:03}", PHOTO_TYPES | VIDEO_TYPES,
                            20 * MB if is_photo else 200 * MB)
                total += path.stat().st_size
                if total > MAX_TOTAL:
                    raise HTTPException(413, "Your files are over 500 MB in total.")
                media.append(path)
            track = save(music, folder, "music", MUSIC_TYPES, 30 * MB) if music else None
        except Exception:
            shutil.rmtree(folder, ignore_errors=True)
            raise

        render_id = uuid.uuid4().hex
        with lock:
            renders[render_id] = {"status": "queued", "done": 0, "total": max(1, round(analysis["duration"] * 30)),
                                  "folder": folder, "created": time.time()}
        background.add_task(run, render_id, analysis, media, track, options)
        return {"id": render_id}

    def find(render_id: str) -> dict:
        item = renders.get(render_id)
        if not item:
            raise HTTPException(404, "Render not found. It may have expired.")
        return item

    @router.get("/{render_id}")
    def status(render_id: str):
        item = find(render_id)
        return {k: item[k] for k in ("status", "done", "total", "error") if k in item}

    def finished_file(render_id: str, name: str) -> FileResponse:
        item = find(render_id)
        if item["status"] != "done":
            raise HTTPException(409, "The video is not ready.")
        return FileResponse(item["folder"] / name, media_type="video/mp4")

    @router.get("/{render_id}/video")
    def preview(render_id: str):
        return finished_file(render_id, "preview.mp4")

    @router.get("/{render_id}/download")
    def download(render_id: str, user: str = Depends(signed_in_user)):
        return finished_file(render_id, "output.mp4")

    def cleanup() -> None:
        forget_old()
        delete_leftovers()

    def finished_path(render_id: str) -> Path:
        item = find(render_id)
        if item["status"] != "done":
            raise HTTPException(409, "The video is not ready.")
        return item["folder"] / "output.mp4"

    router.cleanup = cleanup
    router.finished_path = finished_path
    return router
