import os
import time

import cv2

import security
from test_api import client, no_real_gemini  # noqa: F401 (fixture)
from test_render import analysis_for, media


def finished_render(tmp_path):
    job = analysis_for(tmp_path)
    return client.post("/renders", data={"analysis_id": job}, files=media(tmp_path)).json()["id"]


def long_side(content, path):
    path.write_bytes(content)
    cap = cv2.VideoCapture(str(path))
    side = max(cap.get(cv2.CAP_PROP_FRAME_WIDTH), cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    cap.release()
    return side


def test_guests_get_a_small_preview_and_no_download(tmp_path, monkeypatch):
    monkeypatch.setenv("FIREBASE_PROJECT_ID", "demo")
    render_id = finished_render(tmp_path)
    assert long_side(client.get(f"/renders/{render_id}/video").content, tmp_path / "p.mp4") == 480
    assert client.get(f"/renders/{render_id}/download").status_code == 401
    bad = client.get(f"/renders/{render_id}/download", headers={"Authorization": "Bearer nonsense"})
    assert bad.status_code == 401


def test_signed_in_users_get_full_quality(tmp_path, monkeypatch):
    monkeypatch.setenv("FIREBASE_PROJECT_ID", "demo")
    claims = {"iss": "https://securetoken.google.com/demo", "sub": "user1"}
    monkeypatch.setattr(security.id_token, "verify_firebase_token", lambda *a, **k: claims)
    render_id = finished_render(tmp_path)
    response = client.get(f"/renders/{render_id}/download", headers={"Authorization": "Bearer ok"})
    assert long_side(response.content, tmp_path / "f.mp4") == 1280


def test_upload_limit(monkeypatch):
    monkeypatch.setenv("UPLOADS_PER_HOUR", "2")
    codes = [client.post("/analyses", files={"file": ("a.txt", b"x")}).status_code for _ in range(3)]
    assert codes == [415, 415, 429]


def test_old_files_are_deleted(tmp_path, monkeypatch):
    monkeypatch.setattr(security.tempfile, "gettempdir", lambda: str(tmp_path))
    old, new, other = tmp_path / "reclip-old", tmp_path / "reclip-new", tmp_path / "keep"
    for path in (old, new, other):
        path.mkdir()
    past = time.time() - 7200
    os.utime(old, (past, past))
    os.utime(other, (past, past))
    security.delete_leftovers()
    assert (old.exists(), new.exists(), other.exists()) == (False, True, True)
