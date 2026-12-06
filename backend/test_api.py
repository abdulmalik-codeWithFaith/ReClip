import subprocess

import imageio_ffmpeg
import pytest
from fastapi.testclient import TestClient

import ai
from main import app

client = TestClient(app)


@pytest.fixture(autouse=True)
def no_real_gemini(monkeypatch):
    """Tests must never spend your Gemini quota."""
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)


def make_video(path, audio=True):
    """Three 2-second shots, with a click twice a second."""
    cmd = [imageio_ffmpeg.get_ffmpeg_exe(), "-y"]
    for colour in ("red", "blue", "green"):
        cmd += ["-f", "lavfi", "-i", f"color=c={colour}:s=320x568:d=2:r=30"]
    if audio:
        cmd += ["-f", "lavfi", "-i", "aevalsrc=sin(2*PI*1000*t)*lt(mod(t\\,0.5)\\,0.05):d=6"]
    cmd += ["-filter_complex", "[0][1][2]concat=n=3:v=1:a=0[v]", "-map", "[v]"]
    if audio:
        cmd += ["-map", "3:a"]
    subprocess.run(cmd + [str(path)], check=True, capture_output=True)


def run(path):
    with open(path, "rb") as f:
        response = client.post("/analyses", files={"file": ("clip.mp4", f, "video/mp4")})
    assert response.status_code == 202
    return client.get(f"/analyses/{response.json()['id']}").json()


def test_finds_cuts_and_beats(tmp_path):
    make_video(tmp_path / "a.mp4")
    job = run(tmp_path / "a.mp4")
    assert job["status"] == "done", job
    assert [s["start"] for s in job["result"]["scenes"]] == [0.0, 2.0, 4.0]
    assert 110 < job["result"]["audio"]["tempo"] < 130


def test_video_without_sound(tmp_path):
    make_video(tmp_path / "b.mp4", audio=False)
    assert run(tmp_path / "b.mp4")["result"]["audio"]["has_audio"] is False


def test_rejects_bad_files(tmp_path):
    wrong = client.post("/analyses", files={"file": ("a.txt", b"hi", "text/plain")})
    empty = client.post("/analyses", files={"file": ("a.mp4", b"", "video/mp4")})
    assert (wrong.status_code, empty.status_code) == (415, 400)
    (tmp_path / "fake.mp4").write_bytes(b"not a video")
    assert run(tmp_path / "fake.mp4")["status"] == "failed"


class FakeClient:
    """Stands in for Gemini so the request flow can be tested offline."""
    deleted = []

    def __init__(self, api_key):
        state = type("State", (), {"name": "ACTIVE"})()
        file = type("File", (), {"name": "files/1", "uri": "u", "mime_type": "video/mp4", "state": state})()
        reply = type("Reply", (), {"output_text": '{"summary": "Three colours", "shots": []}'})()
        self.files = type("Files", (), {
            "upload": lambda _, file_=None, **kw: file,
            "delete": lambda _, name: FakeClient.deleted.append(name),
        })()
        self.interactions = type("Interactions", (), {"create": lambda _, **kw: reply})()


def test_gemini_result_and_cleanup(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "fake")
    monkeypatch.setattr(ai.genai, "Client", FakeClient)
    result = ai.describe("x.mp4", [{"start": 0, "end": 2}])
    assert result["ai"]["summary"] == "Three colours"
    assert FakeClient.deleted == ["files/1"]
