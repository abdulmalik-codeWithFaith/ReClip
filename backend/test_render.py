import cv2
import numpy as np
from PIL import Image

import security
from test_api import client, make_video, no_real_gemini  # noqa: F401 (fixture)


def analysis_for(tmp_path):
    make_video(tmp_path / "ref.mp4")
    with open(tmp_path / "ref.mp4", "rb") as f:
        return client.post("/analyses", files={"file": ("ref.mp4", f, "video/mp4")}).json()["id"]


def media(tmp_path):
    Image.new("RGB", (400, 300), "yellow").save(tmp_path / "a.jpg")
    Image.new("RGB", (300, 500), "white").save(tmp_path / "b.png")
    make_video(tmp_path / "c.mp4", audio=False)
    return [("files", (n, (tmp_path / n).read_bytes())) for n in ("a.jpg", "b.png", "c.mp4")]


def sign_in(monkeypatch, user="user1"):
    monkeypatch.setenv("FIREBASE_PROJECT_ID", "demo")
    claims = {"iss": "https://securetoken.google.com/demo", "sub": user}
    monkeypatch.setattr(security.id_token, "verify_firebase_token", lambda *a, **k: claims)


def full_video(tmp_path, render_id):
    response = client.get(f"/renders/{render_id}/download", headers={"Authorization": "Bearer ok"})
    (tmp_path / "out.mp4").write_bytes(response.content)
    return cv2.VideoCapture(str(tmp_path / "out.mp4"))


def test_renders_a_video_with_the_reference_timing(tmp_path, monkeypatch):
    sign_in(monkeypatch)
    job = analysis_for(tmp_path)
    make_video(tmp_path / "song.mp4")
    from render import ffmpeg
    ffmpeg("-i", str(tmp_path / "song.mp4"), "-vn", str(tmp_path / "song.wav"))
    files = media(tmp_path) + [("music", ("song.wav", (tmp_path / "song.wav").read_bytes()))]
    render_id = client.post("/renders", data={"analysis_id": job, "beat_sync": "true"}, files=files).json()["id"]
    assert client.get(f"/renders/{render_id}").json()["status"] == "done"

    cap = full_video(tmp_path, render_id)
    assert cap.get(cv2.CAP_PROP_FRAME_COUNT) == 180  # 6 seconds at 30 fps
    assert cap.get(cv2.CAP_PROP_FRAME_HEIGHT) == 1280
    cap.release()


def test_rejects_wrong_requests(tmp_path):
    job = analysis_for(tmp_path)
    too_few = client.post("/renders", data={"analysis_id": job}, files=media(tmp_path)[:2])
    unknown = client.post("/renders", data={"analysis_id": "nope"}, files=media(tmp_path))
    assert (too_few.status_code, unknown.status_code) == (400, 404)
    for data in ({"slots": "[0, 0, 0]"}, {"slots": "[0, 1, 9]"}, {"slots": "[0, 1]"},
                 {"texts": '["only one"]'}, {"texts": '["%s", "", ""]' % ("x" * 81)}):
        response = client.post("/renders", data={"analysis_id": job, **data}, files=media(tmp_path))
        assert response.status_code == 400, data
    broken = media(tmp_path)[:2] + [("files", ("x.mp4", b"#EXTM3U\n/etc/passwd\n"))]
    render_id = client.post("/renders", data={"analysis_id": job}, files=broken).json()["id"]
    assert client.get(f"/renders/{render_id}").json()["status"] == "failed"
