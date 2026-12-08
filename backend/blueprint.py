"""Measures how the reference was edited: quick cuts, tear transitions, colour, banner and end card."""
import cv2
import numpy as np

WIDTH = 240
FRINGE_WIDTH = 576   # colour fringes are only a few pixels wide, so they need a larger copy
MIN_GAP = 0.2        # two changes closer than this are one change
QUICK = 2.5          # a run of shots shorter than this is one montage
PERCENTILES = [2, 25, 50, 75, 98]


def read_frames(path: str, limit: int = 5400) -> tuple[list[np.ndarray], float]:
    cap = cv2.VideoCapture(path)
    fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
    frames = []
    try:
        while len(frames) < limit:
            ok, frame = cap.read()
            if not ok:
                break
            height = max(2, round(frame.shape[0] * WIDTH / frame.shape[1]))
            frames.append(cv2.resize(frame, (WIDTH, min(height, WIDTH * 3)), interpolation=cv2.INTER_AREA))
    finally:
        cap.release()
    return frames, fps


def tear_score(gray: np.ndarray) -> float:
    """High when the picture is sliced into jagged horizontal strips."""
    g = gray.astype(np.float32)
    rows = np.abs(np.diff(g, axis=0)).mean()
    columns = np.abs(np.diff(g, axis=1)).mean()
    return float(rows / (columns + 1.0))


def soft_transitions(frames: list[np.ndarray], fps: float) -> list[dict]:
    """White flashes, and short bursts of heavy blur (with or without a spin)."""
    # one picture at a time: keeping a float copy of every frame needs gigabytes
    bright = np.zeros(len(frames))
    sharp = np.zeros(len(frames))
    for k, frame in enumerate(frames):
        gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
        bright[k] = gray.mean()
        sharp[k] = cv2.Laplacian(gray, cv2.CV_32F).var()
    span = int(fps * 0.7)
    found = []

    for i in range(3, len(frames)):
        before = float(np.median(bright[max(0, i - 9):i - 2]))
        if bright[i] > 190 and bright[i] - before > 45 and bright[i] - bright[i - 1] > 20:
            found.append({"time": i / fps, "kind": "flash", "from": i, "to": i + 5})

    soft = np.zeros(len(frames), bool)
    for i in range(len(frames)):
        usual = float(np.median(sharp[max(0, i - span):i + span]))
        soft[i] = bright[i] > 25 and usual > 60 and sharp[i] < 0.15 * usual
    i = 0
    while i < len(frames):
        if not soft[i]:
            i += 1
            continue
        j = i
        while j < len(frames) and soft[j]:
            j += 1
        flashed = any(f["from"] - 6 <= j and i <= f["to"] + 2 for f in found if f["kind"] == "flash")
        if 2 <= j - i <= fps * 0.6 and not flashed:
            deepest = i + int(np.argmin(sharp[i:j]))
            turning = max(spin_score(cv2.cvtColor(frames[k], cv2.COLOR_BGR2GRAY).astype(np.float32)) for k in range(i, j))
            found.append({"time": deepest / fps, "kind": "spin" if turning > 2.5 else "blur", "from": i, "to": j})
        i = j
    return found


def spin_score(gray: np.ndarray) -> float:
    """High when detail is smeared sideways in sweeping arcs, as in a spin."""
    across = np.abs(cv2.Sobel(gray, cv2.CV_32F, 1, 0)).mean()
    down = np.abs(cv2.Sobel(gray, cv2.CV_32F, 0, 1)).mean()
    return float(down / (across + 1e-6))


def find_changes(frames: list[np.ndarray], fps: float, cuts: list[float]) -> list[dict]:
    """Where the picture changes, and whether it tears or simply jumps."""
    scores = [tear_score(cv2.cvtColor(f, cv2.COLOR_BGR2GRAY)) for f in frames]
    found = []
    for i in range(1, len(scores)):
        if scores[i - 1] < 0.1 and frames[i - 1].mean() < 8 and scores[i] > 1.2:  # tear after a black flash
            found.append({"time": i / fps, "kind": "tear"})
            continue
        before = float(np.median(scores[max(0, i - 6):i]))
        if scores[i] > 2.0 and scores[i] > 2.0 * before and scores[i] > 1.5 * scores[i - 1]:
            found.append({"time": i / fps, "kind": "tear"})
    for soft in soft_transitions(frames, fps):
        if any(abs(soft["time"] - c["time"]) < MIN_GAP for c in found):
            continue
        # if a hard cut sits inside the flash or blur, that is the exact moment
        near = [t for t in cuts if (soft["from"] - 4) / fps <= t <= (soft["to"] + 4) / fps]
        time = min(near, key=lambda t: abs(t - soft["time"])) if near else soft["time"]
        found.append({"time": time, "kind": soft["kind"]})
    for time in cuts:
        if all(abs(time - c["time"]) >= MIN_GAP for c in found):
            found.append({"time": time, "kind": "cut"})
    changes: list[dict] = []
    for change in sorted(found, key=lambda c: c["time"]):
        if change["time"] >= MIN_GAP and (not changes or change["time"] - changes[-1]["time"] >= MIN_GAP):
            changes.append(change)
    return changes


def is_title_on_black(frame: np.ndarray) -> bool:
    gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
    return bool((gray < 40).mean() > 0.9 and gray.max() > 70)


def end_card_start(frames: list[np.ndarray], fps: float) -> float | None:
    """A closing title: the video ends on at least a second of mostly black frames with something bright."""
    start = len(frames)
    misses = 0
    for i in range(len(frames) - 1, -1, -1):
        gray = cv2.cvtColor(frames[i], cv2.COLOR_BGR2GRAY)
        if (gray < 40).mean() > 0.9:
            misses = 0
            if is_title_on_black(frames[i]):
                start = i
        else:
            misses += 1
            if misses > 2:
                break
    if len(frames) - start < fps or start == 0:
        return None
    return start / fps


def end_card_colour(frames: list[np.ndarray], fps: float, start: float) -> dict:
    """Notices if the title changes to a strong colour part of the way through."""
    for i in range(int(start * fps), len(frames)):
        hsv = cv2.cvtColor(frames[i], cv2.COLOR_BGR2HSV)
        bright = hsv[..., 2] > 100
        if bright.sum() > 40 and np.median(hsv[..., 1][bright]) > 140:
            blue, green, red = np.median(frames[i][bright], axis=0)
            return {"at": round(i / fps - start, 2), "colour": [int(red), int(green), int(blue)]}
    return {"at": None, "colour": None}


def colour_look(samples: list[np.ndarray]) -> dict:
    lab = np.concatenate([cv2.cvtColor(f, cv2.COLOR_BGR2LAB).reshape(-1, 3) for f in samples]).astype(np.float32)
    light = np.percentile(lab[:, 0], PERCENTILES)
    a, b = lab[:, 1] - 128, lab[:, 2] - 128
    return {"light": [round(float(v), 1) for v in light],
            "tint": [round(float(a.mean()), 2), round(float(b.mean()), 2)],
            "chroma": round(float(np.hypot(a, b).mean()), 2)}


def edge_streaks(samples: list[np.ndarray]) -> float:
    """0 to 1: how strongly the edges of the picture are smeared outwards from the centre."""
    ratios = []
    for frame in samples:
        gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY).astype(np.float32)
        h, w = gray.shape
        gx, gy = cv2.Sobel(gray, cv2.CV_32F, 1, 0), cv2.Sobel(gray, cv2.CV_32F, 0, 1)
        y, x = np.mgrid[0:h, 0:w].astype(np.float32)
        x, y = (x - w / 2) / (w / 2), (y - h / 2) / (h / 2)
        length = np.hypot(x, y) + 1e-6
        outer = length > 0.8
        along = np.abs(gx * x / length + gy * y / length)[outer].mean()
        across = np.abs(-gx * y / length + gy * x / length)[outer].mean()
        ratios.append(across / (along + 1e-6))
    # streaks pointing outwards change fast across the ray and slowly along it
    return round(float(np.clip((np.median(ratios) - 1.02) / 0.3, 0, 1)), 2)


def banner_bottom(frame: np.ndarray) -> tuple[int, list[int]]:
    """Height of a pale full-width strip at the top (0 if none), and its colour. Letters may cover part of it."""
    h, w = frame.shape[:2]
    limit = int(h * 0.35)
    top = frame[:limit].astype(np.float32)
    rim = max(3, w // 100)
    ends = np.concatenate([top[:, :rim], top[:, -rim:]], axis=1)
    # the far left and right of a strip show its colour even where wide lettering fills the middle
    edge = np.median(ends, axis=1)
    reaches = (np.abs(ends - edge[:, None]).max(axis=2) < 18).mean(axis=1)
    covered = (np.abs(top - edge[:, None]).max(axis=2) < 18).mean(axis=1)
    rows = (edge.mean(axis=1) > 165) & (np.ptp(edge, axis=1) < 18) & (covered > 0.08) & (reaches > 0.85)
    bottom = 0
    for i in range(limit):
        if rows[i]:
            bottom = i + 1
        elif i - bottom > 2:
            break
    # a strip has an edge; a white flash or a pale sky carries on past the search area
    if bottom < h * 0.05 or bottom >= limit - 3:
        return 0, [0, 0, 0]
    blue, green, red = np.median(edge[:bottom], axis=0)
    return bottom, [int(red), int(green), int(blue)]


def find_banner(frames: list[np.ndarray], fps: float, start: float, end: float) -> dict | None:
    part = frames[int(start * fps):int(end * fps)]
    measured = [banner_bottom(f) for f in part]
    heights = [m[0] for m in measured]
    full = max(heights, default=0)
    seen = [i for i, h in enumerate(heights) if h > 0]
    solid = [i for i, h in enumerate(heights) if full and h >= full * 0.9]
    # it must end before the shot does, or be clearly separate from a pale sky: it has dark letters on it
    if len(solid) < fps * 0.5:
        return None
    inside = part[solid[len(solid) // 2]][:full]
    letters = (cv2.cvtColor(inside, cv2.COLOR_BGR2GRAY) < 90).mean()
    if not 0.02 < letters < 0.5:
        return None
    return {"height": round(full / frames[0].shape[0], 3), "colour": measured[solid[len(solid) // 2]][1],
            "from": round(seen[0] / fps, 2), "full": round(solid[0] / fps, 2),
            "until": round((seen[-1] + 1) / fps, 2)}


def black_flashes(frames: list[np.ndarray], fps: float, until: float) -> list[float]:
    dark = [float(f.mean()) < 8 for f in frames]
    return [round(i / fps, 3) for i in range(1, int(until * fps) - 1)
            if dark[i] and not dark[i - 1] and not (dark[i + 1] and i + 2 < len(dark) and dark[i + 2])]


def glow_text_row(frame: np.ndarray) -> float | None:
    """Height (0 to 1) of a line of light lettering with a red glow near the middle, if there is one."""
    h = frame.shape[0]
    top = int(h * 0.3)
    band = frame[top:int(h * 0.7)].astype(np.int16)
    blue, green, red = band[..., 0], band[..., 1], band[..., 2]
    glow = ((red - green > 45) & (red - blue > 30) & (red > 90)).astype(np.uint8)
    light = (red > 200) & (green > 150) & (blue > 150)
    letters = (light & (cv2.dilate(glow, np.ones((5, 5), np.uint8)) > 0)).astype(np.int8)
    rows = np.abs(np.diff(letters, axis=1)).sum(axis=1) >= 14  # many strokes across one row
    best, start = (0, 0), None
    for i, on in enumerate([*rows, False]):
        if on and start is None:
            start = i
        elif not on and start is not None:
            if i - start > best[1] - best[0]:
                best = (start, i)
            start = None
    tall = best[1] - best[0]
    return float((top + sum(best) / 2) / h) if 4 <= tall <= h * 0.06 else None


def find_captions(frames: list[np.ndarray], fps: float, start: float, end: float) -> dict | None:
    """Glowing captions: present for much of a shot, at a steady height."""
    indexes = range(int(start * fps), min(len(frames), int(end * fps)), 5)
    rows = [(i, glow_text_row(frames[i])) for i in indexes]
    hits = [(i, y) for i, y in rows if y is not None]
    if not hits or len(hits) < 0.4 * len(rows):
        return None
    heights = np.array([y for _, y in hits])
    middle = float(np.median(heights))
    if (np.abs(heights - middle) < 0.04).mean() < 0.6:
        return None
    return {"y": round(middle, 3), "from": round(max(0.0, hits[0][0] / fps - start), 2)}


def colour_split(frame: np.ndarray) -> float | None:
    """How far apart (in pixels) red and blue sit near the edges, measured outwards from the centre."""
    h, w = frame.shape[:2]
    size = min(96, h, w)
    blue, _, red = cv2.split(frame.astype(np.float32))
    window = cv2.createHanningWindow((size, size), cv2.CV_32F)
    shifts = []
    for cy in (0.12, 0.3, 0.5, 0.7, 0.88):
        for cx in (0.12, 0.88):
            x = max(0, min(w - size, int(cx * w - size / 2)))
            y = max(0, min(h - size, int(cy * h - size / 2)))
            r, b = red[y:y + size, x:x + size], blue[y:y + size, x:x + size]
            if r.std() < 12:
                continue  # nothing to compare in a flat patch
            (dx, dy), response = cv2.phaseCorrelate(cv2.Laplacian(b, cv2.CV_32F), cv2.Laplacian(r, cv2.CV_32F), window)
            length = np.hypot(cx - 0.5, cy - 0.5)
            if response > 0.08 and abs(dx) < 12 and abs(dy) < 12:
                shifts.append((dx * (cx - 0.5) + dy * (cy - 0.5)) / length)
    return float(np.median(shifts)) if len(shifts) >= 3 else None


def find_fringes(path: str, shots: list[dict]) -> None:
    """Marks the shots that have coloured edge fringes."""
    cap = cv2.VideoCapture(path)
    try:
        for shot in shots:
            values = []
            for part in (0.35, 0.5, 0.65):
                cap.set(cv2.CAP_PROP_POS_MSEC, 1000 * (shot["start"] + (shot["end"] - shot["start"]) * part))
                ok, frame = cap.read()
                if not ok:
                    continue
                height = max(2, round(frame.shape[0] * FRINGE_WIDTH / frame.shape[1]))
                value = colour_split(cv2.resize(frame, (FRINGE_WIDTH, min(height, FRINGE_WIDTH * 3))))
                if value is not None:
                    values.append(abs(value))
            split = float(np.median(values)) if values else 0.0
            shot["fringe"] = round(min(1.0, split / 1.4), 2) if split >= 0.35 else 0
    finally:
        cap.release()


def find_mono(frames: list[np.ndarray], fps: float, sections: list[dict]) -> list[list[float]]:
    """Short black-and-white moments inside otherwise colourful footage."""
    colour = [float(cv2.cvtColor(f, cv2.COLOR_BGR2HSV)[..., 1].mean()) for f in frames]
    found = []
    for section in sections:
        if section["kind"] == "end_card":
            continue
        first, stop = int(section["start"] * fps), min(len(frames), int(section["end"] * fps))
        usual = float(np.median(colour[first:stop])) if stop > first else 0
        if usual < 40:
            continue  # the whole part is pale, so that is its look, not a flicker
        # one continuous shot is steady, so a smaller drop is enough to notice there
        limit = (0.55 if section["kind"] == "clip" else 0.22) * usual
        start = None
        for i in range(first, stop + 1):
            grey = i < stop and colour[i] < limit and 35 < frames[i].mean() < 215
            if grey and start is None:
                start = i
            elif not grey and start is not None:
                # it switches on and off at once, it does not fade
                sharp = ((start == first or colour[start - 1] > 1.5 * colour[start])
                         and (i >= stop or colour[i] > 1.5 * colour[i - 1]))
                if sharp and 3 <= i - start <= fps * 2:
                    found.append([round(start / fps, 3), round(i / fps, 3)])
                start = None
    return found


def build(path: str, duration: float, cuts: list[float]) -> dict:
    """Returns {'sections': [...], 'flashes': [...]}. A section is one thing the user fills."""
    frames, fps = read_frames(path)
    if not frames:
        raise ValueError("This file could not be read as a video.")
    card = end_card_start(frames, fps)
    stop = card if card is not None else duration
    changes = [c for c in find_changes(frames, fps, cuts) if c["time"] < stop - MIN_GAP]

    edges = [0.0] + [c["time"] for c in changes] + [stop]
    kinds = ["cut"] + [c["kind"] for c in changes]
    shots = [{"start": round(a, 2), "end": round(b, 2), "enter": kind}
             for a, b, kind in zip(edges, edges[1:], kinds)]

    # A run of four or more quick shots is a montage; every other shot stands alone
    quick = [s["end"] - s["start"] < QUICK for s in shots]
    groups: list[tuple[str, list[dict]]] = []
    i = 0
    while i < len(shots):
        j = i
        while j < len(shots) and quick[j]:
            j += 1
        # a shot far longer than the ones after it is an opening, not part of the fast run
        if j - i >= 5:
            first = shots[i]["end"] - shots[i]["start"]
            rest = float(np.median([x["end"] - x["start"] for x in shots[i + 1:j]]))
            if first >= 1.5 and first > 2.5 * rest:
                groups.append(("clip", [shots[i]]))
                i += 1
        if j - i >= 4:
            groups.append(("montage", shots[i:j]))
            i = j
        else:
            groups.append(("clip", [shots[i]]))
            i += 1

    sections = []
    for kind, inside in groups:
        start, end = inside[0]["start"], inside[-1]["end"]
        samples = []
        for shot in inside:  # the settled part of each shot, away from the transition
            for part in (0.6, 0.85):
                index = int((shot["start"] + (shot["end"] - shot["start"]) * part) * fps)
                frame = frames[min(index, len(frames) - 1)]
                if frame.mean() > 8:
                    samples.append(frame)
        samples = samples or [frames[min(int(start * fps), len(frames) - 1)]]
        banner = find_banner(frames, fps, start, end) if kind == "clip" else None
        if banner:  # measure the colours below the banner
            samples = [f[int(f.shape[0] * banner["height"]):] for f in samples]
        sections.append({"kind": kind, "start": start, "end": end, "shots": inside,
                         "look": colour_look(samples), "streaks": edge_streaks(samples), "banner": banner,
                         "captions": find_captions(frames, fps, start, end) if kind == "clip" else None})
    if card is not None:
        sections.append({"kind": "end_card", "start": round(card, 2), "end": duration,
                         "shots": [{"start": round(card, 2), "end": duration, "enter": "cut"}],
                         "look": None, "streaks": 0, "banner": None, "captions": None,
                         "title": end_card_colour(frames, fps, card)})
    find_fringes(path, [shot for s in sections if s["kind"] != "end_card" for shot in s["shots"]])
    mono = find_mono(frames, fps, sections)
    for section in sections:
        section["mono"] = [[a, b] for a, b in mono if section["start"] <= a < section["end"]]
    return {"sections": sections, "flashes": black_flashes(frames, fps, stop), "mono": mono}
