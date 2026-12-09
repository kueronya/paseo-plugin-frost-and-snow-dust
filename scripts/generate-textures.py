"""Generate the plugin's original frost and snow masks with Python and Pillow."""

import base64
import io
import math
from pathlib import Path
from random import Random

from PIL import Image, ImageDraw

SCALE = 2


def mask(width, height):
    return Image.new("L", (width * SCALE, height * SCALE))


def dot(draw, x, y, radius, alpha):
    draw.ellipse(
        tuple(round(n * SCALE) for n in (x - radius, y - radius, x + radius, y + radius)),
        fill=alpha,
    )


def ridge():
    width, height = 283, 8
    resolution = SCALE * 2
    image = Image.new("L", (width * resolution, height * resolution))
    for column in range(image.width):
        phase = math.tau * column / image.width
        top = 4.65 + 0.5 * math.sin(phase * 9) + 0.2 * math.sin(phase * 19 + 1)
        top += 0.06 * math.cos(phase * 37)
        for row in range(image.height):
            y = row / resolution
            below = y - top
            coverage = max(0, min(1, (below + 0.7) / 1.05))
            edge = coverage * coverage * (3 - 2 * coverage)
            # Keep the lower edge filled so the scaled ridge sits on the rim.
            body = 158 - 32 * max(0, y - 6.5)
            shine = 46 * math.exp(-((below - 0.45) * 2.8) ** 2)
            image.putpixel((column, row), round(edge * (body + shine)))
    return image.resize((width * SCALE, height * SCALE), Image.Resampling.BOX)


def crystals(seed, width, height):
    rnd = Random(seed)
    image = mask(width, height)
    draw = ImageDraw.Draw(image)
    for _ in range(510):
        x = rnd.uniform(0, width)
        y = rnd.uniform(0, height)
        reach = ((x / width) ** 1.5 + (y / height) ** 1.5) ** 0.67
        if rnd.random() > max(0, 1 - reach) ** 1.35:
            continue
        impact = 1 - min(1, reach)
        dot(draw, x, y, rnd.uniform(0.10, 0.64), round(rnd.uniform(30, 176) * impact))

    # Fine branching ice needles grow inward from clusters along the two edges.
    for cluster in range(31):
        spread = rnd.random() ** 1.6
        x, y = (spread * width, 0) if cluster % 3 else (0, spread * height)
        angle = rnd.uniform(0.4, 1.8) if cluster % 3 else rnd.uniform(-0.2, 0.9)
        length = rnd.uniform(3, 17) * (1 - 0.73 * spread)
        opacity = rnd.randint(42, 133)
        dx, dy = math.cos(angle), math.sin(angle)
        draw.line((x * SCALE, y * SCALE, (x + dx * length) * SCALE, (y + dy * length) * SCALE), fill=opacity)
        for branch in (0.32, 0.54, 0.73):
            start_x, start_y = x + dx * length * branch, y + dy * length * branch
            for direction in (-1, 1):
                tilt = angle + direction * 0.75
                twig = length * (1 - branch) * rnd.uniform(0.22, 0.56)
                end_x = start_x + math.cos(tilt) * twig
                end_y = start_y + math.sin(tilt) * twig
                draw.line((start_x * SCALE, start_y * SCALE, end_x * SCALE, end_y * SCALE), fill=round(opacity * 0.54))
    return image


def right_edge_etching():
    width, height = 96, 78
    resolution = SCALE * 2
    image = Image.new("L", (width * resolution, height * resolution))
    draw = ImageDraw.Draw(image)
    rnd = Random(507)

    def scratch(x, y, dx, dy, opacity):
        bend_x = x + dx * 0.62 + rnd.uniform(-0.45, 0.45)
        bend_y = y + dy * 0.62
        points = tuple(round(n * resolution) for n in (x, y, bend_x, bend_y, x + dx, y + dy))
        draw.line(points[:4], fill=opacity, width=round(resolution * 0.48))
        draw.line(points[2:], fill=round(opacity * 0.55), width=round(resolution * 0.30))

    for _ in range(29):
        x = width - 3 - rnd.random() ** 2.2 * (width - 12)
        y = rnd.uniform(1, 13)
        scratch(x, y, rnd.uniform(-2.6, 0.9), rnd.uniform(1.7, 7.5), rnd.randint(74, 139))

    for _ in range(24):
        x = width - rnd.uniform(1, 15)
        y = 6 + rnd.random() ** 1.65 * 64
        opacity = round(rnd.randint(80, 145) * (1 - 0.71 * y / height))
        scratch(x, y, -rnd.uniform(1.2, 5.5), rnd.uniform(-2, 3.4), opacity)

    for _ in range(90):
        x = (width - rnd.random() ** 2.0 * 48) * resolution
        y = rnd.random() ** 1.6 * (height - 5) * resolution
        radius = rnd.uniform(0.18, 0.45) * resolution
        draw.ellipse((x - radius, y - radius, x + radius, y + radius), fill=rnd.randint(35, 100))

    return image.resize((width * SCALE, height * SCALE), Image.Resampling.LANCZOS)


def flurries(seed, width, height, count, size, opacity):
    rnd = Random(seed)
    image = mask(width, height)
    draw = ImageDraw.Draw(image)
    for _ in range(count):
        x, y = rnd.uniform(2, width - 2), rnd.uniform(2, height - 2)
        radius = rnd.uniform(*size)
        alpha = rnd.randint(*opacity)
        dot(draw, x, y, radius + 0.43, round(alpha * 0.23))
        dot(draw, x, y, radius, alpha)
    return image


def data_url(image):
    masked = Image.merge("LA", (Image.new("L", image.size, 255), image))
    buffer = io.BytesIO()
    masked.save(buffer, "PNG", optimize=True)
    return "data:image/png;base64," + base64.b64encode(buffer.getvalue()).decode("ascii")


textures = {
    "snowcap": ridge(),
    "upperRightCrystals": crystals(122, 147, 54).transpose(Image.Transpose.FLIP_LEFT_RIGHT),
    "rightEdgeEtch": right_edge_etching(),
    "lowerLeftCrystals": crystals(441, 111, 58).transpose(Image.Transpose.FLIP_TOP_BOTTOM),
    "distantSnow": flurries(616, 299, 103, 22, (0.18, 0.47), (100, 185)),
    "nearSnow": flurries(854, 379, 137, 21, (0.4, 0.95), (140, 241)),
}
output = ["// Generated by scripts/generate-textures.py. The textures are alpha masks."]
for name, image in textures.items():
    output.append(f'export const {name} = "{data_url(image)}";')
destination = Path(__file__).resolve().parents[1] / "client" / "textures.ts"
destination.write_text("\n".join(output) + "\n", encoding="utf-8", newline="\n")
