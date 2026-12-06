"""Rebuilds the reference's edit with the user's media, frame by frame."""
import re
import subprocess
from pathlib import Path
from typing import Callable

import cv2
import imageio_ffmpeg
import numpy as np
from PIL import Image, ImageOps

import fx
from analyzer import find_beats
from effects import snap_to_beats, text_image

FPS = 30
BLEND_KINDS = {"fade", "cross_fade", "slide", "zoom"}
PHOTO_TYPES = {".jpg", ".jpeg", ".png", ".webp"}
# The input format is forced, so a disguised playlist cannot make FFmpeg open other files
FORMATS = {".mp4": "mov", ".mov": "mov", ".m4v": "mov", ".m4a": "mov",
           ".webm": "matroska", ".mp3": "mp3", ".wav": "wav"}
# (zoom, move right, move down): repeated pictures are framed differently each time
FRAMINGS = [(1.0, 0, 0), (1.25, 0, 0.04), (1.08, 0.04, 0), (1.45, 0, 0.08), (1.0, 0, 0), (1.18, -0.05, 0.02), (1.32, 0.03, 0.05)]


def ffmpeg(*args: str) -> None:
    result = subprocess.run(
        [imageio_ffmpeg.get_ffmpeg_exe(), "-y", "-hide_banner", "-loglevel", "error", *args],
        capture_output=True, text=True, errors="replace", timeout=300,
    )
    if result.returncode != 0:
        raise RuntimeError(result.stderr[-1500:])


def output_size(width: int, height: int) -> tuple[int, int]:
    """Same shape as the reference, longest side 1280, even numbers."""
    scale = 1280 / max(width, height)
    return max(2, round(width * scale / 2) * 2), max(2, round(height * scale / 2) * 2)


def media_sections(analysis: dict) -> list[int]:
    """Which sections need photos or clips (a closing title only needs words)."""
    return [i for i, s in enumerate(analysis["blueprint"]["sections"]) if s["kind"] != "end_card"]


class Photo:
    def __init__(self, path: Path, size: tuple[int, int]):
        with Image.open(path) as image:  # also applies the phone's rotation tag
            picture = ImageOps.exif_transpose(image).convert("RGB")
        picture.thumbnail((max(size) * 2, max(size) * 2))
        self.picture = cv2.cvtColor(np.array(picture), cv2.COLOR_RGB2BGR)

    def next(self) -> np.ndarray:
        return self.picture

    def close(self) -> None:
        pass


class Clip:
    """Reads a video one frame at a time. A short clip holds its last frame."""

    def __init__(self, path: Path, size: tuple[int, int]):
        width, height = size
        self.shape = (height, width, 3)
        self.process = subprocess.Popen(
            [imageio_ffmpeg.get_ffmpeg_exe(), "-hide_banner", "-loglevel", "error",
             "-f", FORMATS[path.suffix.lower()], "-i", str(path), "-an", "-t", "90",
             "-vf", f"fps={FPS},scale={width}:{height}:force_original_aspect_ratio=increase,crop={width}:{height}",
             "-f", "rawvideo", "-pix_fmt", "bgr24", "-"],
            stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
        self.picture = None
        if not self._read():
            self.close()
            raise ValueError("The clip has no frames.")
        self.unused = True  # the first frame has not been shown yet

    def _read(self) -> bool:
        raw = self.process.stdout.read(self.shape[0] * self.shape[1] * 3)
        if len(raw) != self.shape[0] * self.shape[1] * 3:
            return False
        self.picture = np.frombuffer(raw, np.uint8).reshape(self.shape)
        return True

    def next(self) -> np.ndarray:
        if not self.unused:
            self._read()
        self.unused = False
        return self.picture

    def close(self) -> None:
        self.process.kill()
        self.process.wait()
        self.process.stdout.close()


def timed_sections(sections: list[dict], beats: list[float]) -> list[dict]:
    """Moves every cut to a nearby beat of the user's music."""
    shots = [shot for section in sections for shot in section["shots"]]
    moved = iter(snap_to_beats(shots, beats, window=0.15, shortest=0.2))
    result = []
    for section in sections:
        inside = [{**shot, **next(moved)} for shot in section["shots"]]
        result.append({**section, "shots": inside, "start": inside[0]["start"], "end": inside[-1]["end"]})
    return result


def banner_top(banner: dict, seconds: float, tall: int) -> int | None:
    """Slides down, holds, slides back up."""
    start, full, until = banner["from"], banner["full"], banner["until"]
    if not start <= seconds < until:
        return None
    arrive = min(1.0, (seconds - start + 1 / FPS) / max(0.1, full - start))
    leave = min(1.0, (until - seconds) / 0.25)
    shown = (1 - (1 - arrive) ** 3) * leave
    return int(-tall * (1 - shown))


def transition_in(picture: np.ndarray, kind: str, age: int, seed: int) -> np.ndarray:
    """The first frames of a shot."""
    if kind == "tear" and age < len(fx.TEAR):
        return fx.tear(picture, fx.TEAR[age], seed)
    if kind == "flash" and age < len(fx.FLASH):
        return fx.flash(picture, fx.FLASH[age])
    if kind == "blur" and age < len(fx.SMEAR):
        return fx.zoom_blur(picture, fx.SMEAR[age])
    if kind == "spin" and age < len(fx.SMEAR):
        return fx.spin_blur(picture, fx.SMEAR[age], -1)
    return picture


def transition_out(picture: np.ndarray, kind: str | None, left: int) -> np.ndarray:
    """The last frames of a shot, leading into a blur or spin."""
    if kind in ("blur", "spin") and left < len(fx.SMEAR_OUT):
        strength = fx.SMEAR_OUT[-1 - left]
        return fx.zoom_blur(picture, strength) if kind == "blur" else fx.spin_blur(picture, strength, 1)
    return picture


def clip_sound(source: Path, target: Path, seconds: float) -> bool:
    """Copies the sound of the user's clip for as long as it is on screen. False if it has none."""
    try:
        ffmpeg("-f", FORMATS[source.suffix.lower()], "-i", str(source), "-vn", "-t", f"{seconds:.3f}",
               "-ac", "2", "-ar", "44100", str(target))
    except Exception:
        return False
    return target.exists()


def add_sound(silent: Path, music: Path | None, voices: list[tuple[Path, float, float]], length: float,
              output: Path) -> None:
    """Joins the picture with the music and the clips' own sound. Music is quieter while a clip talks."""
    if not music and not voices:
        ffmpeg("-i", str(silent), "-c", "copy", "-movflags", "+faststart", str(output))
        return
    inputs, graph, names = ["-i", str(silent)], [], []
    if music:
        inputs += ["-f", FORMATS[music.suffix.lower()], "-i", str(music)]
        quiet = "".join(f",volume=0.25:enable='between(t,{start:.3f},{start + long:.3f})'" for _, start, long in voices)
        graph.append(f"[1:a]aresample=44100,aformat=channel_layouts=stereo{quiet}[m]")
        names.append("[m]")
    for number, (path, start, _) in enumerate(voices):
        index = number + (2 if music else 1)
        inputs += ["-i", str(path)]
        graph.append(f"[{index}:a]adelay={int(start * 1000)}:all=1[v{number}]")
        names.append(f"[v{number}]")
    graph.append(f"{''.join(names)}amix=inputs={len(names)}:normalize=0:duration=longest,apad[a]")
    ffmpeg(*inputs, "-filter_complex", ";".join(graph), "-map", "0:v:0", "-map", "[a]",
           "-c:v", "copy", "-c:a", "aac", "-t", f"{length:.3f}", "-movflags", "+faststart", str(output))


def caption_times(text: str, start: float, end: float) -> list[tuple[str, float, float]]:
    """One caption per line. '@2.5 words' starts a line at 2.5s; other lines share the time by length."""
    lines: list[tuple[str, float | None]] = []
    for raw in text.splitlines()[:20]:
        match = re.match(r"\s*@(\d{1,3}(?:\.\d{1,2})?)\s+(.*)", raw)
        words, at = (match.group(2), float(match.group(1))) if match else (raw, None)
        if words.strip():
            lines.append((words.strip(), None if at is None else min(max(at, 0.0), end)))
    starts: list[float] = []
    clock, i = start, 0
    while i < len(lines):
        clock = max(clock, lines[i][1]) if lines[i][1] is not None else clock
        # this line and the untimed ones after it share the time up to the next timed line
        j = i + 1
        while j < len(lines) and lines[j][1] is None:
            j += 1
        until = max(clock, lines[j][1]) if j < len(lines) else end
        weights = [len(words.split()) + 1 for words, _ in lines[i:j]]
        for weight in weights:
            starts.append(clock)
            clock += (until - starts[i]) * weight / sum(weights)
        clock, i = until, j
    ends = [*starts[1:], end]
    return [(words, a, b) for (words, _), a, b in zip(lines, starts, ends) if b - a > 0.05]


def render(analysis: dict, media: list[Path], music: Path | None, folder: Path,
           progress: Callable[[int, int], None], options: dict | None = None) -> Path:
    options = options or {}
    blueprint = analysis["blueprint"]
    sections = blueprint["sections"]
    needed = media_sections(analysis)
    slots = options.get("slots") or (needed if len(media) == len(needed) else [])
    if len(slots) != len(media) or set(slots) != set(needed):
        raise ValueError("Add at least one photo or clip to every part of the video.")
    texts = options.get("texts") or [""] * len(sections)
    if music and options.get("beat_sync"):
        sections = timed_sections(sections, find_beats(str(music), FORMATS[music.suffix.lower()])["beats"])
    size = output_size(analysis["width"], analysis["height"])
    total = max(1, round(sections[-1]["end"] * FPS))
    spoken = options.get("captions") or [""] * len(sections)
    mono = [(round(a * FPS), round(b * FPS)) for a, b in blueprint.get("mono", [])]
    flashes = {round(t * FPS) for t in blueprint.get("flashes", [])}
    described = {s["number"]: s for s in (analysis.get("ai") or {}).get("shots", [])}

    mark = (options.get("watermark") or "").strip()
    stamp = fx.watermark_layer(mark, size) if mark else None
    voices: list[tuple[Path, float, float]] = []
    silent = folder / "silent.mp4"
    encoder = subprocess.Popen(
        [imageio_ffmpeg.get_ffmpeg_exe(), "-y", "-hide_banner", "-loglevel", "error",
         "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{size[0]}x{size[1]}", "-r", str(FPS), "-i", "-",
         "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p", str(silent)],
        stdin=subprocess.PIPE, stderr=subprocess.DEVNULL)
    written = 0
    last = None  # the final frame of the previous section
    try:
        for number, section in enumerate(sections):
            first, stop = round(section["start"] * FPS), round(section["end"] * FPS)
            text = texts[number].strip()
            if section["kind"] == "end_card":
                mask, hooks = fx.title_mask(text, size)
                for n in range(first, stop):
                    seconds = (n - first) / FPS
                    encoder.stdin.write(fx.end_card(mask, hooks, seconds, (stop - first) / FPS, section["title"]).tobytes())
                    written += 1
                    progress(written, total)
                continue

            sources = []
            previous = last
            try:
                for index, (path, slot) in enumerate(zip(media, slots)):
                    if slot != number:
                        continue
                    try:
                        source = (Photo if path.suffix.lower() in PHOTO_TYPES else Clip)(path, size)
                        sample = source.picture
                        look = section.get("look")
                        # a strongly faded look is a deliberate effect; ordinary colour is only nudged
                        grade = (fx.make_grade(sample, look, 0.85 if look["chroma"] < 10 else 0.4)
                                 if look else (lambda p: p))
                    except Exception as error:
                        raise ValueError(f"File {index + 1} could not be read. Try a different photo or clip.") from error
                    sources.append((source, grade))
                    # sound is kept for single clips; in a fast part it would only be chopped noise
                    if section["kind"] == "clip" and isinstance(source, Clip) and options.get("clip_sound", True):
                        voice = folder / f"voice{number}.wav"
                        long = section["end"] - section["start"]
                        if clip_sound(path, voice, long):
                            voices.append((voice, section["start"], long))

                banner = section.get("banner")
                layer = None
                if banner and text:
                    layer = fx.banner_layer(text, size, banner)
                glowing = []  # (start, end, layers) in seconds from the start of this part
                if section.get("captions") and spoken[number].strip():
                    for words, a, b in caption_times(spoken[number], section["captions"]["from"],
                                                     section["end"] - section["start"]):
                        glowing.append((a, b, fx.caption_layers(words, size)))
                caption = None
                if text and not banner:
                    text_image(text, size, folder / "caption.png")
                    caption = cv2.imread(str(folder / "caption.png"), cv2.IMREAD_UNCHANGED)

                info = described.get(number, {})  # how the section before this one ends
                entry = info.get("transition_out") if info.get("transition_out") in BLEND_KINDS else None
                zooms = "zoom" in described.get(number + 1, {}).get("motion", "").lower()
                for k, shot in enumerate(section["shots"]):
                    source, grade = sources[k % len(sources)]
                    montage = section["kind"] == "montage"
                    zoom, dx, dy = FRAMINGS[(k + k // len(sources)) % len(FRAMINGS)] if montage else (1.0, 0, 0)
                    start, end = round(shot["start"] * FPS), round(shot["end"] * FPS)
                    for n in range(start, end):
                        t = (n - start) / max(1, end - start)
                        push = 0.05 if montage else (0.18 if zooms else 0.1)
                        picture = grade(fx.frame_picture(source.next(), size, zoom * (1 + push * t), dx, dy))
                        picture = fx.edge_streaks(picture, section.get("streaks", 0))
                        if shot.get("fringe"):
                            picture = fx.fringe(picture, shot["fringe"])
                        age = n - start
                        if k == 0 and entry and shot["enter"] == "cut" and previous is not None and n - first < 10:
                            picture = fx.blend(previous, picture, entry, (n - first + 1) / 11)
                        picture = transition_in(picture, shot["enter"], age, n)
                        following = (section["shots"][k + 1] if k + 1 < len(section["shots"])
                                     else sections[number + 1]["shots"][0] if number + 1 < len(sections) else None)
                        picture = transition_out(picture, following and following["enter"], end - 1 - n)
                        if any(a <= n < b for a, b in mono):
                            picture = fx.black_and_white(picture)
                        seconds = n / FPS - section["start"]
                        if layer is not None and (top := banner_top(banner, seconds, layer.shape[0])) is not None:
                            picture = fx.paste(picture, layer, top)
                        for a, b, layers in glowing:
                            if a <= seconds < b:
                                # words arrive one by one over the first half, then the line holds
                                shown = int((seconds - a) / max(0.1, (b - a) * 0.5) * len(layers))
                                line = layers[min(shown, len(layers) - 1)]
                                picture = fx.paste(picture, line,
                                                   int(size[1] * section["captions"]["y"]) - line.shape[0] // 2)
                        if caption is not None:
                            picture = fx.paste(picture, caption)
                        last = picture
                        if n in flashes:
                            picture = np.zeros_like(picture)
                        if stamp is not None:
                            picture = fx.paste(picture, stamp, int(size[1] * 0.93) - stamp.shape[0] // 2)
                        encoder.stdin.write(picture.tobytes())
                        written += 1
                        progress(written, total)
            finally:
                for source, _ in sources:
                    source.close()
        encoder.stdin.close()
        if encoder.wait(timeout=300) != 0:
            raise RuntimeError("encoder failed")
    finally:
        if encoder.poll() is None:
            encoder.kill()

    output = folder / "output.mp4"
    try:
        add_sound(silent, music, voices, written / FPS, output)
    except Exception as error:
        raise ValueError("The music file could not be read." if music else "The sound could not be added.") from error
    # Guests watch this small copy. The full video needs a sign-in.
    small = "scale='if(gt(iw,ih),480,-2)':'if(gt(iw,ih),-2,480)'"
    ffmpeg("-i", str(output), "-vf", small, "-c:v", "libx264", "-preset", "veryfast", "-crf", "28",
           "-c:a", "aac", "-b:a", "96k", "-movflags", "+faststart", str(folder / "preview.mp4"))
    return output
