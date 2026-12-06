"""Saved videos in Cloudinary. Every route needs a signed-in user."""
import logging
import os
import re
import time
from typing import Callable

import cloudinary
import cloudinary.api
import cloudinary.exceptions
import cloudinary.uploader
import cloudinary.utils
from fastapi import APIRouter, Depends, HTTPException

from security import signed_in_user

ID = re.compile(r"[0-9a-f]{32}")
USER = re.compile(r"[A-Za-z0-9_-]{1,128}")
MAX_SAVED = 20
MAX_BYTES = 100 * 1000 * 1000  # video limit on Cloudinary's free plan
LINK_SECONDS = 300
SETTINGS = ("CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET")
# "authenticated" means the file cannot be opened without a signed request
ASSET = {"resource_type": "video", "type": "authenticated"}


def setup() -> None:
    if not all(os.getenv(name) for name in SETTINGS):
        raise HTTPException(503, "Video storage is not set up. Add the Cloudinary settings to backend/.env.")
    cloudinary.config(cloud_name=os.environ["CLOUDINARY_CLOUD_NAME"], api_key=os.environ["CLOUDINARY_API_KEY"],
                      api_secret=os.environ["CLOUDINARY_API_SECRET"], secure=True)


def folder_for(user: str) -> str:
    if not USER.fullmatch(user):
        raise HTTPException(403, "This account cannot store videos.")
    return f"reclip/{user}/"


def id_for(user: str, project: str) -> str:
    # The user id comes from the verified token, so people can only reach their own folder
    if not ID.fullmatch(project):
        raise HTTPException(404, "Video not found.")
    return folder_for(user) + project


def failed(action: str, error: Exception) -> HTTPException:
    logging.error("Cloudinary %s failed: %s", action, error)
    return HTTPException(502, f"Storage could not {action} the video. Try again.")


def make_storage_router(finished_video: Callable) -> APIRouter:
    router = APIRouter()

    @router.post("/renders/{render_id}/save")
    def save(render_id: str, project_id: str, user: str = Depends(signed_in_user)):
        path = finished_video(render_id)
        public_id = id_for(user, project_id)
        setup()
        if path.stat().st_size > MAX_BYTES:
            raise HTTPException(413, "This video is over 100 MB, too large to save. Download it instead.")
        try:
            found = cloudinary.api.resources(prefix=folder_for(user), max_results=MAX_SAVED + 1, **ASSET)
            saved = [item["public_id"] for item in found.get("resources", [])]
            if public_id not in saved and len(saved) >= MAX_SAVED:
                raise HTTPException(409, f"You can keep {MAX_SAVED} videos. Delete one first.")
            cloudinary.uploader.upload(str(path), public_id=public_id, overwrite=True, invalidate=True,
                                       timeout=300, **ASSET)
        except HTTPException:
            raise
        except Exception as error:
            raise failed("save", error) from error
        return {"saved": True}

    @router.get("/library/{project_id}/link")
    def link(project_id: str, user: str = Depends(signed_in_user)):
        public_id = id_for(user, project_id)
        setup()
        try:
            cloudinary.api.resource(public_id, **ASSET)
        except cloudinary.exceptions.NotFound as error:
            raise HTTPException(404, "Video not found.") from error
        except Exception as error:
            raise failed("find", error) from error
        url = cloudinary.utils.private_download_url(
            public_id, "mp4", expires_at=int(time.time()) + LINK_SECONDS, attachment=True, **ASSET)
        return {"url": url}

    @router.delete("/library/{project_id}")
    def delete(project_id: str, user: str = Depends(signed_in_user)):
        public_id = id_for(user, project_id)
        setup()
        try:
            result = cloudinary.uploader.destroy(public_id, invalidate=True, **ASSET)
        except Exception as error:
            raise failed("delete", error) from error
        if result.get("result") not in ("ok", "not found"):
            raise failed("delete", RuntimeError(result))
        return {"deleted": True}

    return router
