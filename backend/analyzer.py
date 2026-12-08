"""Finds the cuts and beats in a video. No AI model yet."""
import subprocess
import tempfile
from pathlib import Path

import cv2
import imageio_ffmpeg
import librosa
import numpy as np
from scenedetect import ContentDetector, detect

import blueprint

MAX_SECONDS = 35   # frames are held in memory while measuring, so length is limited


def video_info(path: str) -> dict:
    cap = cv2.VideoCapture(path)
    try:
        fps = cap.get(cv2.CAP_PROP_FPS)
        frames = cap.get(cv2.CAP_PROP_FRAME_COUNT)
        width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
        height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    finally:
        cap.release()
    if fps <= 0 or frames <= 0:
        raise ValueError("This file could not be read as a video.")
    return {"duration": round(frames / fps, 2), "width": width, "height": height}


def find_scenes(path: str, duration: float) -> list[dict]:
    scenes = detect(path, ContentDetector())
    if not scenes:  # no cuts: the whole video is one scene
        return [{"start": 0.0, "end": duration}]
    return [{"start": round(a.seconds, 2), "end": round(b.seconds, 2)} for a, b in scenes]


def find_beats(path: str, input_format: str | None = None) -> dict:
    with tempfile.TemporaryDirectory() as folder:
        wav = Path(folder) / "audio.wav"
        result = subprocess.run(
            [imageio_ffmpeg.get_ffmpeg_exe(), "-y", *(["-f", input_format] if input_format else []), "-i", path, "-vn", "-ac", "1",
             "-ar", "22050", "-t", str(MAX_SECONDS), str(wav)],
            capture_output=True, timeout=120,
        )
        if result.returncode != 0 or not wav.exists():  # usually means no audio track
            return {"has_audio": False, "tempo": None, "beats": []}
        samples, rate = librosa.load(wav, sr=None)
    if samples.size == 0 or not np.any(samples):
        return {"has_audio": False, "tempo": None, "beats": []}
    tempo, beats = librosa.beat.beat_track(y=samples, sr=rate, units="time")
    value = float(np.atleast_1d(tempo)[0])
    return {
        "has_audio": True,
        "tempo": round(value, 1) if value > 0 else None,
        "beats": [round(float(b), 2) for b in beats],
    }


def in_own_process(function, *args):
    from concurrent.futures import ProcessPoolExecutor
    from multiprocessing import get_context
    with ProcessPoolExecutor(max_workers=1, mp_context=get_context("spawn")) as pool:
        return pool.submit(function, *args).result()


def analyze(path: str) -> dict:
    info = video_info(path)
    if info["duration"] > MAX_SECONDS:
        raise ValueError(f"Videos must be {MAX_SECONDS} seconds or shorter.")
    cuts = [scene["start"] for scene in find_scenes(path, info["duration"])[1:]]
    # Each heavy step runs in its own short-lived process, so its memory is returned
    # to the computer before the next one starts. This keeps small servers from crashing.
    plan = in_own_process(blueprint.build, path, info["duration"], cuts)
    shots = [{"start": s["start"], "end": s["end"]} for section in plan["sections"] for s in section["shots"]]
    return {**info, "scenes": shots, "blueprint": plan, "audio": in_own_process(find_beats, path)}
