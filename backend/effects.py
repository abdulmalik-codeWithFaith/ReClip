"""Text overlays and beat timing."""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

MAX_TEXT = 80


def text_image(text: str, size: tuple[int, int], target: Path) -> None:
    """A transparent picture with centred, outlined text near the bottom."""
    width, height = size
    image = Image.new("RGBA", size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(image)
    font_size = max(14, min(width, height) // 14)
    font = ImageFont.load_default(size=font_size)  # ships with Pillow, so it works on any computer

    lines = [""]
    for word in text.split():
        trial = f"{lines[-1]} {word}".strip()
        if draw.textlength(trial, font=font) <= width * 0.86:
            lines[-1] = trial
            continue
        if lines[-1]:
            lines.append("")
        for letter in word:  # a very long word is split across lines
            if draw.textlength(lines[-1] + letter, font=font) > width * 0.86:
                lines.append("")
            lines[-1] += letter

    step = int(font_size * 1.3)
    top = max(0, int(height * 0.8) - step * len(lines))
    for i, line in enumerate(lines):
        draw.text((width / 2, top + i * step), line, font=font, fill="white", anchor="ma",
                  stroke_width=max(2, font_size // 12), stroke_fill="black")
    image.save(target)


def snap_to_beats(scenes: list[dict], beats: list[float], window: float = 0.35, shortest: float = 0.4) -> list[dict]:
    """Moves each cut to a nearby beat. The video keeps its total length."""
    cuts = [scenes[0]["start"]]
    for scene in scenes[:-1]:
        cut = scene["end"]
        following = scenes[len(cuts)]["end"]
        near = [b for b in beats if abs(b - cut) <= window and cuts[-1] + shortest <= b <= following - shortest]
        cuts.append(min(near, key=lambda b: abs(b - cut)) if near else cut)
    cuts.append(scenes[-1]["end"])
    return [{"start": a, "end": b} for a, b in zip(cuts, cuts[1:])]
