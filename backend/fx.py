"""Frame effects. Pictures are BGR NumPy arrays."""
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

FONTS = Path(__file__).with_name("fonts")
# strength on each frame after the change
TEAR = [1.0, 0.75, 0.5, 0.28, 0.12]
FLASH = [1.0, 0.8, 0.6, 0.42, 0.26, 0.12]
SMEAR = [1.0, 0.75, 0.52, 0.32, 0.18, 0.08]
SMEAR_OUT = [0.3, 0.6, 0.9]  # the last frames of the shot before a blur or spin


def frame_picture(image: np.ndarray, size: tuple[int, int], zoom: float = 1.0,
                  dx: float = 0.0, dy: float = 0.0) -> np.ndarray:
    """Fills the frame with the picture, then zooms and moves it. Keeps a bit more of the top (faces)."""
    width, height = size
    h, w = image.shape[:2]
    scale = max(width / w, height / h) * max(1.0, zoom)
    spare_x, spare_y = w * scale - width, h * scale - height
    x = float(np.clip(spare_x * 0.5 - dx * width, 0, max(0.0, spare_x)))
    y = float(np.clip(spare_y * 0.4 - dy * height, 0, max(0.0, spare_y)))
    matrix = np.float32([[scale, 0, -x], [0, scale, -y]])
    return cv2.warpAffine(image, matrix, size, flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)


def make_grade(source: np.ndarray, look: dict, strength: float = 0.85):
    """Returns a function that gives a picture the colour and brightness measured in the reference."""
    small = cv2.resize(source, (200, 200), interpolation=cv2.INTER_AREA)
    lab = cv2.cvtColor(small, cv2.COLOR_BGR2LAB).astype(np.float32)
    have = np.percentile(lab[..., 0], [2, 25, 50, 75, 98])
    have = np.maximum.accumulate(have + np.arange(5) * 0.01)
    want = np.maximum.accumulate(np.array(look["light"], np.float32))
    steps = np.arange(256, dtype=np.float32)
    curve = np.interp(steps, np.concatenate([[0], have, [255.01]]), np.concatenate([[0], want, [255]]))
    light = np.clip(steps + (curve - steps) * strength, 0, 255).astype(np.uint8)

    a, b = lab[..., 1] - 128, lab[..., 2] - 128
    mean = (float(a.mean()), float(b.mean()))
    chroma = float(np.hypot(a, b).mean())
    ratio = float(np.clip(look["chroma"] / (chroma + 1e-3), 0.08, 1.8))
    tables = []
    for channel in range(2):
        value = (steps - 128 - mean[channel]) * ratio + look["tint"][channel]
        tables.append(np.clip(steps + (value + 128 - steps) * strength, 0, 255).astype(np.uint8))

    def grade(picture: np.ndarray) -> np.ndarray:
        channels = cv2.split(cv2.cvtColor(picture, cv2.COLOR_BGR2LAB))
        merged = cv2.merge([cv2.LUT(c, t) for c, t in zip(channels, [light, *tables])])
        return cv2.cvtColor(merged, cv2.COLOR_LAB2BGR)

    return grade


def zoomed(picture: np.ndarray, scale: float) -> np.ndarray:
    h, w = picture.shape[:2]
    matrix = cv2.getRotationMatrix2D((w / 2, h / 2), 0, scale)
    return cv2.warpAffine(picture, matrix, (w, h), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)


def edge_streaks(picture: np.ndarray, strength: float) -> np.ndarray:
    """Smears the edges outwards from the centre and leaves the middle sharp."""
    if strength <= 0.05:
        return picture
    total = picture.astype(np.float32)
    for k in range(1, 8):
        total += zoomed(picture, 1 + 0.018 * k * strength)
    blurred = total / 8
    h, w = picture.shape[:2]
    y, x = np.ogrid[0:h, 0:w]
    distance = np.hypot((x - w / 2) / (w / 2), (y - h * 0.45) / (h * 0.65)).astype(np.float32)
    mask = np.clip((distance - 0.35) / 0.4, 0, 1)[..., None]
    return (picture * (1 - mask) + blurred * mask).astype(np.uint8)


def tear(picture: np.ndarray, strength: float, seed: int) -> np.ndarray:
    """Jagged horizontal wave with a bright wash, as one shot breaks into the next."""
    h, w = picture.shape[:2]
    rng = np.random.default_rng(seed)
    band = max(2, h // 220)
    count = h // band + 2
    jagged = rng.uniform(0.25, 1.0, count) * np.where(np.arange(count) % 2, 1, -1)
    wave = np.sin(np.linspace(0, rng.uniform(4, 8) * np.pi, count) + rng.uniform(0, 6))
    shift = np.repeat((jagged * 0.07 + wave * 0.025) * w * strength, band)[:h].astype(np.float32)
    x = np.arange(w, dtype=np.float32)[None, :] + shift[:, None]
    y = np.repeat(np.arange(h, dtype=np.float32)[:, None], w, axis=1)
    out = cv2.remap(zoomed(picture, 1 + 0.08 * strength), x, y, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
    out = cv2.blur(out, (max(1, int(w * 0.035 * strength)), 1))
    # lift the bright and middle tones towards white, keep the dark subject
    bright = np.interp(np.arange(256), [0, 50, 110, 170, 255], [8, 62, 205, 248, 255])
    table = (np.arange(256) + (bright - np.arange(256)) * strength).astype(np.uint8)
    return cv2.LUT(out, table)


def zoom_blur(picture: np.ndarray, strength: float) -> np.ndarray:
    """A fast push that smears everything outwards."""
    total = np.zeros(picture.shape, np.float32)
    for k in range(8):
        total += zoomed(picture, 1 + 0.04 * k * strength)
    soft = max(1, int(picture.shape[1] * 0.02 * strength)) | 1
    return cv2.GaussianBlur((total / 8).astype(np.uint8), (soft, soft), 0)


def spin_blur(picture: np.ndarray, strength: float, direction: int) -> np.ndarray:
    """A quick swing: the picture sweeps along an arc and smears."""
    h, w = picture.shape[:2]
    total = np.zeros(picture.shape, np.float32)
    for k in range(24):
        angle = direction * strength * (6 + 0.9 * k)
        matrix = cv2.getRotationMatrix2D((w / 2, h * 1.3), angle, 1 + 0.12 * strength)
        total += cv2.warpAffine(picture, matrix, (w, h), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
    soft = max(1, int(w * 0.012 * strength)) | 1
    return cv2.GaussianBlur((total / 24).astype(np.uint8), (soft, soft), 0)


def flash(picture: np.ndarray, strength: float) -> np.ndarray:
    """A white bloom that is brightest around the edges and clears from the middle."""
    h, w = picture.shape[:2]
    soft = max(1, int(w * 0.05 * strength)) | 1
    out = cv2.GaussianBlur(picture, (soft, soft), 0).astype(np.float32)
    y, x = np.ogrid[0:h, 0:w]
    distance = np.hypot((x - w / 2) / (w / 2), (y - h / 2) / (h / 2)).astype(np.float32)
    white = np.clip(strength * (0.72 + 0.45 * distance) + max(0.0, strength - 0.8) * 1.5, 0, 1)[..., None]
    return (out + (255 - out) * white).astype(np.uint8)


def watermark_layer(text: str, size: tuple[int, int]) -> np.ndarray:
    """The user's own name, small, near the bottom."""
    width, height = size
    points = max(12, int(min(width, height) * 0.055))
    while True:
        font = ImageFont.truetype(str(FONTS / "creepster.woff"), points)
        probe = ImageDraw.Draw(Image.new("L", (1, 1)))
        if probe.textlength(text.upper(), font=font) <= width * 0.7 or points <= 12:
            break
        points -= 2
    image = Image.new("RGBA", (width, int(points * 1.8)), (0, 0, 0, 0))
    ImageDraw.Draw(image).text((width / 2, points * 0.9), text.upper(), font=font, fill=(255, 255, 255, 215),
                               anchor="mm", stroke_width=max(1, points // 24), stroke_fill=(0, 0, 0, 110))
    return cv2.cvtColor(np.array(image), cv2.COLOR_RGBA2BGRA)


def caption_layers(line: str, size: tuple[int, int]) -> list[np.ndarray]:
    """One layer per word revealed: white capitals with a red glow. Words keep their place as more appear."""
    width, height = size
    parts = line.upper().split()
    words = [p.replace("*", "") or p for p in parts]
    marked, inside = [], False
    for part in parts:  # *word* or *several words* are drawn in red
        marked.append(inside or part.startswith("*"))
        inside = marked[-1] and not part.rstrip(".,!?").endswith("*")
    points = max(12, int(min(width, height) * 0.046))
    probe = ImageDraw.Draw(Image.new("L", (1, 1)))
    while True:
        font = ImageFont.truetype(str(FONTS / "montserrat.woff"), points)
        rows: list[list[str]] = [[]]
        for word in words:
            if rows[-1] and probe.textlength(" ".join([*rows[-1], word]), font=font) > width * 0.9:
                rows.append([])
            rows[-1].append(word)
        widest = max(probe.textlength(" ".join(r), font=font) for r in rows)
        if (len(rows) <= 3 and widest <= width * 0.92) or points <= 12:
            break
        points -= 2
    tall = int(points * (1.3 * len(rows) + 2))
    places = []
    for number, row in enumerate(rows):
        x = (width - probe.textlength(" ".join(row), font=font)) / 2
        for word in row:
            places.append((x, points * (1 + 1.3 * number), word))
            x += probe.textlength(word + " ", font=font)

    layers = []
    for count in range(1, len(places) + 1):
        mask = Image.new("L", (width, tall), 0)
        draw = ImageDraw.Draw(mask)
        accent = Image.new("L", (width, tall), 0)
        for number, (x, y, word) in enumerate(places[:count]):
            draw.text((x, y), word, font=font, fill=255)
            if marked[number]:
                ImageDraw.Draw(accent).text((x, y), word, font=font, fill=255)
        core = np.array(mask, np.float32) / 255
        highlight = np.array(accent, np.float32) / 255
        red = np.array([40, 25, 225], np.float32)  # BGR
        white = np.array([238, 236, 255], np.float32)

        def halo(shape: np.ndarray, spread: float) -> np.ndarray:
            soft = Image.fromarray((shape * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(spread))
            return np.clip(np.array(soft, np.float32) / 255 * 3.2, 0, 0.95)

        # white words glow red; red words get a dark shadow, or they would vanish into the glow
        glow = halo(np.clip(core - highlight, 0, 1), points * 0.35)
        shade = halo(highlight, points * 0.14)
        behind = np.maximum(glow, shade)
        under = np.where((shade > glow)[..., None], np.array([10, 0, 40], np.float32), red)
        alpha = core + behind * (1 - core)
        letters = np.where((highlight > 0.2)[..., None], np.array([45, 35, 255], np.float32), white)
        colour = (core[..., None] * letters + (behind * (1 - core))[..., None] * under) / np.maximum(alpha, 1e-3)[..., None]
        layers.append(np.dstack([colour, alpha * 255]).astype(np.uint8))
    return layers


def fringe(picture: np.ndarray, strength: float) -> np.ndarray:
    """Pulls red and blue apart towards the edges, like a cheap wide lens. The centre stays clean."""
    blue, green, red = cv2.split(picture)
    h, w = green.shape
    out = []
    for channel, scale in ((blue, 1 - 0.008 * strength), (red, 1 + 0.014 * strength)):
        matrix = cv2.getRotationMatrix2D((w / 2, h / 2), 0, scale)
        out.append(cv2.warpAffine(channel, matrix, (w, h), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE))
    return cv2.merge([out[0], green, out[1]])


def black_and_white(picture: np.ndarray) -> np.ndarray:
    grey = cv2.convertScaleAbs(cv2.cvtColor(picture, cv2.COLOR_BGR2GRAY), alpha=1.08, beta=-6)
    return cv2.cvtColor(grey, cv2.COLOR_GRAY2BGR)


def blend(previous: np.ndarray, current: np.ndarray, kind: str, t: float) -> np.ndarray:
    """t goes from 0 (previous shot) to 1 (new shot)."""
    if kind == "slide":
        edge = int(previous.shape[1] * (1 - t))
        return np.concatenate([previous[:, previous.shape[1] - edge:], current[:, :current.shape[1] - edge]], axis=1)
    if kind == "zoom":
        previous = zoomed(previous, 1 + t)
    if kind == "fade":  # through black
        return cv2.convertScaleAbs(previous if t < 0.5 else current, alpha=abs(t - 0.5) * 2)
    return cv2.addWeighted(previous, 1 - t, current, t, 0)


def paste(picture: np.ndarray, layer: np.ndarray, top: int = 0) -> np.ndarray:
    """Puts a BGRA layer on the picture at the given height (may start above the frame)."""
    h = picture.shape[0]
    start, stop = max(0, top), min(h, top + layer.shape[0])
    if stop <= start:
        return picture
    part = layer[start - top:stop - top]
    alpha = part[..., 3:].astype(np.float32) / 255
    out = picture.copy()
    out[start:stop] = (part[..., :3] * alpha + out[start:stop] * (1 - alpha)).astype(np.uint8)
    return out


def balanced(draw: ImageDraw.ImageDraw, text: str, font, width: float) -> list[str]:
    """One line if it fits, otherwise two lines of similar length."""
    words = text.split()
    if len(words) < 2 or draw.textlength(" ".join(words), font=font) <= width:
        return [" ".join(words)]
    splits = [[" ".join(words[:i]), " ".join(words[i:])] for i in range(1, len(words))]
    return min(splits, key=lambda pair: max(draw.textlength(line, font=font) for line in pair))


def banner_layer(text: str, size: tuple[int, int], banner: dict) -> np.ndarray:
    """A full-width title strip with bold capitals."""
    width, height = size
    tall = max(20, int(height * banner["height"]))
    image = Image.new("RGBA", (width, tall), (*banner["colour"], 245))
    draw = ImageDraw.Draw(image)
    points = int(tall * 0.34)
    while True:
        font = ImageFont.truetype(str(FONTS / "montserrat.woff"), max(8, points))
        lines = balanced(draw, text.upper(), font, width * 0.9)
        fits = len(lines) * points * 1.15 <= tall * 0.9 and all(draw.textlength(s, font=font) <= width * 0.94 for s in lines)
        if fits or points <= 8:
            break
        points -= 2
    first = (tall - len(lines) * points * 1.15) / 2
    ink = (20, 16, 16) if sum(banner["colour"]) > 360 else (255, 255, 255)
    for i, line in enumerate(lines):
        draw.text((width / 2, first + i * points * 1.15), line, font=font, fill=(*ink, 255), anchor="ma")
    return cv2.cvtColor(np.array(image), cv2.COLOR_RGBA2BGRA)


def title_mask(text: str, size: tuple[int, int]) -> tuple[np.ndarray, list[tuple[int, int]]]:
    """The dripping-letter title as a grey mask, and the points drips can hang from."""
    width, height = size
    letters = text.upper()
    points = int(min(width, height) * 0.13)
    while True:
        font = ImageFont.truetype(str(FONTS / "creepster.woff"), max(10, points))
        image = Image.new("L", size, 0)
        draw = ImageDraw.Draw(image)
        gap = points * 0.14
        wide = sum(draw.textlength(c, font=font) for c in letters) + gap * max(0, len(letters) - 1)
        if wide <= width * 0.84 or points <= 10:
            break
        points -= 4
    x = (width - wide) / 2
    for letter in letters:
        draw.text((x, height / 2), letter, font=font, fill=255, anchor="lm")
        x += draw.textlength(letter, font=font) + gap
    mask = np.array(image)
    columns = np.where(mask.max(axis=0) > 128)[0]
    hooks = []
    if columns.size:
        for part in (0.55, 0.2, 0.82):
            x = int(columns[int((columns.size - 1) * part)])
            hooks.append((x, int(np.where(mask[:, x] > 128)[0].max())))
    return mask, hooks


def end_card(mask: np.ndarray, hooks: list, seconds: float, length: float, title: dict) -> np.ndarray:
    """One frame of the closing title: glow, drips, a colour change with an echo, then fade."""
    h, w = mask.shape
    colour = np.array([255, 255, 255], np.float32)
    switch = title.get("at")
    if switch is not None and seconds >= switch:
        red, green, blue = title["colour"]
        colour = np.array([blue, green, red], np.float32) * (230 / max(1, red, green, blue))

    drawn = Image.fromarray(mask)
    pen = ImageDraw.Draw(drawn)
    for i, (x, y) in enumerate(hooks):
        phase = (seconds / 1.4 + i * 0.37) % 1.0
        drop = int(np.sin(phase * np.pi) ** 2 * h * (0.2 if i == 0 else 0.08))
        thick = max(2, w // 240)
        if drop > thick:
            pen.polygon([(x - thick, y - 3), (x + thick, y - 3), (x + 1, y + drop), (x - 1, y + drop)], fill=255)
    shape = np.array(drawn).astype(np.float32) / 255
    glow = np.array(drawn.filter(ImageFilter.GaussianBlur(w * 0.01))).astype(np.float32) / 255
    light = np.clip(shape + glow * 0.6, 0, 1)
    if switch is not None and abs(seconds - switch) < 0.2:
        shifted = np.roll(light, w // 3, axis=1) + np.roll(light, -w // 3, axis=1)
        light = np.clip(light + shifted * 0.3, 0, 1)
    fade = float(np.clip((length - seconds) / 0.5, 0.3, 1))
    flicker = 0.94 + 0.06 * np.sin(seconds * 23)
    return (light[..., None] * colour * fade * flicker).astype(np.uint8)
