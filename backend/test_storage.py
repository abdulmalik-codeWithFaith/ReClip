import pytest

import security
import storage
from test_api import client, no_real_gemini  # noqa: F401 (fixture)
from test_render import analysis_for, media

PROJECT = "a" * 32
AUTH = {"Authorization": "Bearer ok"}


class FakeCloud:
    """Replaces Cloudinary's network calls. Links are still signed by the real SDK."""
    objects: dict = {}

    def resources(self, prefix, max_results, **options):
        return {"resources": [{"public_id": k} for k in self.objects if k.startswith(prefix)]}

    def resource(self, public_id, **options):
        if public_id not in self.objects:
            raise storage.cloudinary.exceptions.NotFound("missing")

    def upload(self, path, public_id, **options):
        assert options["type"] == "authenticated" and options["resource_type"] == "video"
        self.objects[public_id] = open(path, "rb").read()

    def destroy(self, public_id, **options):
        return {"result": "ok" if self.objects.pop(public_id, None) else "not found"}


@pytest.fixture
def signed_in(monkeypatch):
    FakeCloud.objects = {}
    fake = FakeCloud()
    user = {"sub": "alice"}
    monkeypatch.setenv("FIREBASE_PROJECT_ID", "demo")
    for name in storage.SETTINGS:
        monkeypatch.setenv(name, "test")
    monkeypatch.setattr(security.id_token, "verify_firebase_token",
                        lambda *a, **k: {"iss": "https://securetoken.google.com/demo", **user})
    monkeypatch.setattr(storage.cloudinary.api, "resources", fake.resources)
    monkeypatch.setattr(storage.cloudinary.api, "resource", fake.resource)
    monkeypatch.setattr(storage.cloudinary.uploader, "upload", fake.upload)
    monkeypatch.setattr(storage.cloudinary.uploader, "destroy", fake.destroy)
    return user


def test_save_link_delete_and_privacy(tmp_path, signed_in):
    job = analysis_for(tmp_path)
    render_id = client.post("/renders", data={"analysis_id": job}, files=media(tmp_path)).json()["id"]
    url = f"/renders/{render_id}/save?project_id={PROJECT}"
    assert client.post(url).status_code == 401
    assert client.post(url, headers=AUTH).status_code == 200
    assert list(FakeCloud.objects) == [f"reclip/alice/{PROJECT}"]
    link = client.get(f"/library/{PROJECT}/link", headers=AUTH).json()["url"]
    assert "/video/download?" in link and "expires_at=" in link and "signature=" in link
    assert "type=authenticated" in link

    signed_in["sub"] = "mallory"  # another account cannot reach alice's video
    assert client.get(f"/library/{PROJECT}/link", headers=AUTH).status_code == 404
    client.delete(f"/library/{PROJECT}", headers=AUTH)
    assert len(FakeCloud.objects) == 1

    signed_in["sub"] = "alice"
    assert client.delete(f"/library/{PROJECT}", headers=AUTH).status_code == 200
    assert FakeCloud.objects == {}


def test_bad_ids_are_refused(signed_in):
    assert client.get("/library/..%2Fbob/link", headers=AUTH).status_code == 404
    assert client.delete("/library/NOT-AN-ID", headers=AUTH).status_code == 404


def test_missing_settings(monkeypatch, signed_in):
    for name in storage.SETTINGS:
        monkeypatch.delenv(name, raising=False)
    assert client.delete(f"/library/{PROJECT}", headers=AUTH).status_code == 503
