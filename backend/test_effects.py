"""A made-up reference with the same ingredients as a real edit: quick tears and a closing title."""
import json
import subprocess

import cv2
import imageio_ffmpeg
import numpy as np
from PIL import Image

import fx
from effects import snap_to_beats
from test_api import client, no_real_gemini  # noqa: F401 (fixture)
from test_render import full_video, sign_in

W, H = 288, 320


def reference(path):
    """2s still shot, six torn 0.4s shots, 1.5s title on black."""
    rng = np.random.default_rng(1)

    def scene(seed):
        small = np.random.default_rng(seed).integers(30, 220, (10, 9, 3), np.uint8)
        return cv2.resize(small, (W, H), interpolation=cv2.INTER_CUBIC)

    frames = [scene(0)] * 60
    for shot in range(6):
        picture = scene(shot + 1)
        torn = picture.copy()
        for y in range(0, H, 2):
            torn[y:y + 2] = np.roll(torn[y:y + 2], int(rng.integers(-30, 30)), axis=1)
        frames += [torn] + [picture] * 11
    title = np.zeros((H, W, 3), np.uint8)
    cv2.putText(title, "NAME", (70, 170), cv2.FONT_HERSHEY_SIMPLEX, 1.6, (255, 255, 255), 4)
    frames += [title] * 45
    process = subprocess.Popen(
        [imageio_ffmpeg.get_ffmpeg_exe(), "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "bgr24",
         "-s", f"{W}x{H}", "-r", "30", "-i", "-", "-c:v", "libx264", "-crf", "16", "-pix_fmt", "yuv420p", str(path)],
        stdin=subprocess.PIPE)
    process.communicate(b"".join(f.tobytes() for f in frames))


def test_finds_the_montage_and_title_and_rebuilds_them(tmp_path, monkeypatch):
    sign_in(monkeypatch)
    reference(tmp_path / "ref.mp4")
    job = client.post("/analyses", files={"file": ("ref.mp4", (tmp_path / "ref.mp4").read_bytes())}).json()["id"]
    sections = client.get(f"/analyses/{job}").json()["result"]["blueprint"]["sections"]
    assert [s["kind"] for s in sections] == ["clip", "montage", "end_card"]
    assert [s["enter"] for s in sections[1]["shots"]] == ["tear"] * 6

    Image.new("RGB", (400, 500), (200, 40, 40)).save(tmp_path / "a.jpg")
    Image.new("RGB", (400, 500), (40, 40, 200)).save(tmp_path / "b.jpg")
    names = ["a.jpg", "a.jpg", "b.jpg"]
    files = [("files", (n, (tmp_path / n).read_bytes())) for n in names]
    data = {"analysis_id": job, "slots": "[0, 1, 1]", "texts": json.dumps(["HELLO", "", "ADA"])}
    render_id = client.post("/renders", data=data, files=files).json()["id"]
    assert client.get(f"/renders/{render_id}").json()["status"] == "done"

    cap = full_video(tmp_path, render_id)
    assert cap.get(cv2.CAP_PROP_FRAME_COUNT) == 177
    shots = []
    for number in (60 + 8, 72 + 8):  # two montage shots use the two pictures in turn
        cap.set(cv2.CAP_PROP_POS_FRAMES, number)
        shots.append(cap.read()[1].mean(axis=(0, 1)))
    assert np.abs(shots[0] - shots[1]).sum() > 20
    cap.set(cv2.CAP_PROP_POS_FRAMES, 160)
    card = cap.read()[1]
    assert card.mean() < 30 and card.max() > 120  # the name on black
    cap.release()


def test_tear_changes_the_picture_less_each_frame():
    picture = np.tile(np.arange(0, 240, dtype=np.uint8), (200, 1))
    picture = cv2.merge([picture] * 3)
    changes = [np.abs(fx.tear(picture, s, 5).astype(int) - picture).mean() for s in fx.TEAR]
    assert changes == sorted(changes, reverse=True)


def test_cuts_move_to_nearby_beats_only():
    scenes = [{"start": 0, "end": 2}, {"start": 2, "end": 4}, {"start": 4, "end": 6}]
    snapped = snap_to_beats(scenes, [1.8, 4.9])
    assert [s["end"] for s in snapped] == [1.8, 4, 6]


def test_flash_and_blur_are_found():
    from blueprint import soft_transitions
    detail = np.random.default_rng(3).integers(20, 170, (320, 288, 3), np.uint8)
    frames = [detail] * 90
    frames[30] = np.full_like(detail, 250)
    frames[60:64] = [cv2.GaussianBlur(detail, (31, 31), 0)] * 4
    found = soft_transitions(frames, 30)
    assert [(round(f["time"], 1), f["kind"]) for f in found] == [(1.0, "flash"), (2.0, "blur")]


def test_flash_and_smears_change_the_picture():
    picture = np.random.default_rng(4).integers(0, 200, (200, 180, 3), np.uint8)
    assert fx.flash(picture, 1.0).mean() > 245
    for changed in (fx.zoom_blur(picture, 1.0), fx.spin_blur(picture, 1.0, 1)):
        assert changed.shape == picture.shape and np.abs(changed.astype(int) - picture).mean() > 10


def test_clip_sound_and_watermark_reach_the_video(tmp_path, monkeypatch):
    from analyzer import find_beats
    from test_api import make_video
    from test_render import analysis_for, media
    sign_in(monkeypatch)
    job = analysis_for(tmp_path)
    files = media(tmp_path)[:2]
    make_video(tmp_path / "talk.mp4")  # has sound
    files.append(("files", ("talk.mp4", (tmp_path / "talk.mp4").read_bytes())))
    render_id = client.post("/renders", data={"analysis_id": job, "watermark": "ADA"}, files=files).json()["id"]
    assert client.get(f"/renders/{render_id}").json()["status"] == "done"
    cap = full_video(tmp_path, render_id)
    assert cap.get(cv2.CAP_PROP_FRAME_COUNT) == 180
    cap.release()
    assert find_beats(str(tmp_path / "out.mp4"))["has_audio"]

    too_long = client.post("/renders", data={"analysis_id": job, "watermark": "x" * 21}, files=files)
    assert too_long.status_code == 422


def test_caption_lines_share_the_time_and_can_be_pinned():
    from render import caption_times
    shared = caption_times("one two three\n\nfour", 1.0, 7.0)
    assert [(w, round(a, 2), round(b, 2)) for w, a, b in shared] == [("one two three", 1.0, 5.0), ("four", 5.0, 7.0)]
    pinned = caption_times("hello\n@4 there\nfriend", 0.0, 8.0)
    assert [(round(a, 2), round(b, 2)) for _, a, b in pinned] == [(0.0, 4.0), (4.0, 6.0), (6.0, 8.0)]
    assert caption_times("late @ night\n@999 gone", 0, 5)[0][0] == "late @ night"


def test_glowing_captions_are_found_and_drawn():
    from blueprint import find_captions
    plain = np.full((320, 288, 3), (60, 90, 60), np.uint8)
    layers = fx.caption_layers("big mood for december", (288, 320))
    assert len(layers) == 4
    lettered = fx.paste(plain, layers[-1], 160 - layers[-1].shape[0] // 2)
    assert find_captions([plain] * 60, 30, 0, 2) is None
    found = find_captions([lettered] * 60, 30, 0, 2)
    assert found and abs(found["y"] - 0.5) < 0.05


def test_captions_are_burned_into_the_video(tmp_path):
    from analyzer import video_info
    from render import render
    Image.new("RGB", (288, 320), (30, 90, 30)).save(tmp_path / "a.png")
    section = {"kind": "clip", "start": 0, "end": 2.0, "shots": [{"start": 0, "end": 2.0, "enter": "cut"}],
               "look": None, "streaks": 0, "banner": None, "captions": {"y": 0.5, "from": 0.2}}
    analysis = {"width": 288, "height": 320, "blueprint": {"sections": [section], "flashes": []}}
    output = render(analysis, [tmp_path / "a.png"], None, tmp_path, lambda *a: None,
                    {"captions": ["we go post you\nsee how e fine"]})
    assert video_info(str(output))["duration"] == 2.0
    cap = cv2.VideoCapture(str(output))
    cap.set(cv2.CAP_PROP_POS_FRAMES, 30)
    middle = cap.read()[1][600:680]
    assert (middle[..., 2] > 180).sum() > 500  # red glow around the words
    cap.release()


def test_colour_fringes_are_made_and_measured():
    from blueprint import colour_split
    grey = np.random.default_rng(5).integers(0, 255, (80, 72), np.uint8)
    clean = cv2.cvtColor(cv2.resize(grey, (576, 640), interpolation=cv2.INTER_CUBIC), cv2.COLOR_GRAY2BGR)
    split = fx.fringe(clean, 1.0)
    assert abs(colour_split(clean)) < 0.3 and abs(colour_split(split)) > 0.8
    assert np.abs(split[310:330, 278:298].astype(int) - clean[310:330, 278:298]).mean() < 6  # centre stays clean


def test_black_and_white_moments_are_found():
    from blueprint import find_mono
    colour = np.full((100, 90, 3), (40, 160, 60), np.uint8)
    frames = [colour] * 20 + [fx.black_and_white(colour)] * 8 + [colour] * 32
    section = [{"kind": "clip", "start": 0, "end": 2.0}]
    assert find_mono(frames, 30, section) == [[0.667, 0.933]]
    assert find_mono([fx.black_and_white(colour)] * 60, 30, section) == []


def test_starred_words_are_red():
    plain, starred = fx.caption_layers("big mood", (576, 640))[-1], fx.caption_layers("big *mood*", (576, 640))[-1]
    pale = lambda layer: ((layer[..., 1] > 180) & (layer[..., 3] > 200)).sum()
    assert 0 < pale(starred) < pale(plain)
