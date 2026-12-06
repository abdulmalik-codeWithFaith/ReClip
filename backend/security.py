"""Sign-in checks, upload limits and cleanup of guest files."""
import logging
import os
import shutil
import tempfile
import time
from collections import defaultdict, deque
from pathlib import Path
from threading import Lock

from fastapi import Header, HTTPException, Request
from fastapi.responses import JSONResponse
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token

MB = 1024 * 1024
KEEP_SECONDS = 60 * 60
# Largest request body for each upload route (file limits plus a little for form data)
BODY_LIMITS = {"/analyses": 101 * MB, "/renders": 535 * MB}

_hits: dict[tuple[str, str], deque] = defaultdict(deque)
_lock = Lock()


def reset_limits() -> None:
    _hits.clear()


def allow(ip: str, route: str) -> bool:
    limit = int(os.getenv("UPLOADS_PER_HOUR", "10"))
    now = time.time()
    with _lock:
        hits = _hits[(ip, route)]
        while hits and now - hits[0] > 3600:
            hits.popleft()
        if len(hits) >= limit:
            return False
        hits.append(now)
        return True


async def guard_uploads(request: Request, call_next):
    """Runs before the upload is read, so oversized or repeated requests cost little."""
    route = request.url.path.rstrip("/")
    if request.method == "POST" and route in BODY_LIMITS:
        length = request.headers.get("content-length", "")
        if not length.isdigit():
            return JSONResponse({"detail": "The upload size is missing."}, 411)
        if int(length) > BODY_LIMITS[route]:
            return JSONResponse({"detail": "That upload is too large."}, 413)
        # Behind a hosting proxy, configure uvicorn --forwarded-allow-ips so this is the real visitor
        ip = request.client.host if request.client else "unknown"
        if not allow(ip, route):
            return JSONResponse({"detail": "Too many uploads. Try again in an hour."}, 429)
    return await call_next(request)


def signed_in_user(authorization: str = Header(default="")) -> str:
    """Returns the Firebase user id, or refuses the request."""
    project = os.getenv("FIREBASE_PROJECT_ID")
    if not project:
        raise HTTPException(503, "Add FIREBASE_PROJECT_ID to backend/.env, then restart the engine.")
    scheme, _, token = authorization.partition(" ")
    if scheme.lower() != "bearer" or not token:
        raise HTTPException(401, "Sign in to download your video.")
    try:
        claims = id_token.verify_firebase_token(token, google_requests.Request(), audience=project)
        if not claims or claims.get("iss") != f"https://securetoken.google.com/{project}" or not claims.get("sub"):
            raise ValueError("Wrong issuer or user")
    except Exception as error:
        logging.warning("Rejected sign-in token: %s", error)
        raise HTTPException(401, "Your sign-in could not be checked. Sign in again.") from error
    return claims["sub"]


def delete_leftovers() -> None:
    """Removes ReClip temp files older than an hour, including ones left by a restart."""
    for path in Path(tempfile.gettempdir()).glob("reclip-*"):
        try:
            if time.time() - path.stat().st_mtime > KEEP_SECONDS:
                shutil.rmtree(path) if path.is_dir() else path.unlink()
        except OSError:
            logging.warning("Could not delete %s", path)
