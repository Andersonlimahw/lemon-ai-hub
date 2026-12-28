"""
Puts real screens into the empty devices of assets/devices.

  python3 compose.py app tides front.png left.png right.png --finish silver --out img

writes the four pictures one app needs: tides-front, tides-left and tides-right
for its field, and tides-turned for the shelf. A screen is 1320 x 2868 px, with
no cut-out of its own: the camera of this phone is drawn here.

  python3 compose.py mac silver --renders DIR --out DIR

is only for a new render of the MacBook. It opens the window in the lid and
prints the measures that showcase.css takes from the picture.

Needs Pillow and NumPy.
"""
import argparse
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

DEVICES = Path(__file__).resolve().parent.parent / "assets" / "devices"
SCREEN = (1320, 2868)
# The picture runs this far under the bezel, so the cut never shows a gap.
BLEED = 6


def polygon_mask(size, points, oversample=4):
    big = Image.new("L", (size[0] * oversample, size[1] * oversample), 0)
    ImageDraw.Draw(big).polygon([(x * oversample, y * oversample) for x, y in points], fill=255)
    return np.asarray(big.resize(size, Image.LANCZOS)).astype(np.float32) / 255


def homography(source, target):
    """The coefficients Pillow needs to map each target point back to its source point."""
    rows, values = [], []
    for (x, y), (u, v) in zip(target, source):
        rows.append([x, y, 1, 0, 0, 0, -u * x, -u * y])
        rows.append([0, 0, 0, x, y, 1, -v * x, -v * y])
        values += [u, v]
    return np.linalg.solve(np.array(rows, float), np.array(values, float))


def load_screen(path):
    screen = Image.open(path).convert("RGB")
    if abs(screen.height * SCREEN[0] / (screen.width * SCREEN[1]) - 1) > 0.01:
        sys.exit(f"{path} is {screen.width} x {screen.height} px. Take it again at {SCREEN[0]} x {SCREEN[1]} (440 x 956 at triple density).")
    return screen if screen.size == SCREEN else screen.resize(SCREEN, Image.LANCZOS)


def with_island(screen):
    """Draws the cut-out of the iPhone 18 Pro Max: 16 x 6.45 mm at 460 ppi."""
    k = 4
    left, top, width, height = 55.1, 42.6, 289.8, 116.8
    big = Image.new("RGBA", (400 * k, 200 * k), (0, 0, 0, 0))
    draw = ImageDraw.Draw(big)
    draw.rounded_rectangle([left * k, top * k, (left + width) * k, (top + height) * k], height / 2 * k, fill=(0, 0, 0, 255))
    # The front camera: a lens that is barely visible in the black.
    x, y = left + width - height / 2, top + height / 2
    for radius, colour in ((29, (9, 10, 14)), (23, (13, 16, 26)), (15, (17, 23, 42)), (8, (8, 10, 18))):
        draw.ellipse([(x - radius) * k, (y - radius) * k, (x + radius) * k, (y + radius) * k], fill=(*colour, 255))
    draw.ellipse([(x - 9) * k, (y - 12) * k, (x - 3) * k, (y - 6) * k], fill=(70, 84, 120, 255))
    out = screen.convert("RGBA")
    out.alpha_composite(big.resize((400, 200), Image.LANCZOS), (screen.width // 2 - 200, 0))
    return out.convert("RGB")


def warp(screen, corners, size, oversample=3):
    """Puts the screen on its corners at three times the size, then scales down."""
    edge = np.asarray(screen)
    screen = Image.fromarray(np.pad(edge, ((BLEED, BLEED), (BLEED, BLEED), (0, 0)), mode="edge"))
    corners = np.array(corners)
    across = (corners[1] - corners[0]) / edge.shape[1] * BLEED
    down = (corners[3] - corners[0]) / edge.shape[0] * BLEED
    corners = corners + [-across - down, across - down, across + down, down - across]
    # Bring the source near its final size first, so nothing aliases.
    span = max(np.hypot(*(corners[1] - corners[0])), 1) * oversample
    factor = min(1.0, span * 1.05 / screen.width)
    if factor < 0.95:
        screen = screen.resize((round(screen.width * factor), round(screen.height * factor)), Image.LANCZOS)
    w, h = screen.size
    big = (size[0] * oversample, size[1] * oversample)
    coefficients = homography([(0, 0), (w, 0), (w, h), (0, h)], corners * oversample)
    return screen.transform(big, Image.PERSPECTIVE, coefficients, Image.BICUBIC).resize(size, Image.LANCZOS)


def phone(devices, finish, view, screen):
    body = Image.open(next(devices.glob(f"phone-{finish}-{view}.*"))).convert("RGBA")
    outline = json.loads((devices / f"phone-{view}.json").read_text())
    if list(body.size) != outline["size"]:
        sys.exit(f"phone-{finish}-{view} is {body.size}, but its outline was measured at {outline['size']}. Render them together.")
    picture = np.asarray(warp(screen, outline["corners"], body.size)).astype(np.float32)
    window = polygon_mask(body.size, outline["display"])[..., None]
    if view != "front":
        # A trace of the studio stays on the glass of a turned phone.
        glare = np.asarray(body.convert("RGB").filter(ImageFilter.GaussianBlur(70))).astype(np.float32)
        picture = 255 - (255 - picture) * (255 - glare * 0.16) / 255
    base = np.asarray(body).astype(np.float32)
    colour = base[..., :3] * (1 - window) + picture * window
    alpha = np.maximum(base[..., 3:], window * 255)
    return Image.fromarray(np.concatenate([colour, alpha], axis=2).clip(0, 255).astype(np.uint8), "RGBA")


def save(image, path):
    image.save(path, quality=90, method=6, alpha_quality=100)
    print(f"{path}  {image.width} x {image.height}  {path.stat().st_size // 1024} KB")


def compose_app(args):
    finishes = sorted({file.stem.split("-", 1)[1].rsplit("-", 1)[0] for file in args.devices.glob("phone-*-front.*")})
    if args.finish not in finishes:
        sys.exit(f"No phone in {args.finish!r}. Finishes in {args.devices}: {', '.join(finishes) or 'none'}.")
    front, left, right = (with_island(load_screen(path)) for path in (args.front, args.left, args.right))
    for name, view, screen in (("front", "front", front), ("left", "left", left), ("right", "right", right), ("turned", "right", front)):
        save(phone(args.devices, args.finish, view, screen), args.out / f"{args.id}-{name}.webp")


def cut_mac(args):
    outline = json.loads((args.renders / "mac.json").read_text())
    lid = Image.open(args.renders / f"mac-{args.finish}-lid.png").convert("RGBA")
    base = Image.open(args.renders / f"mac-{args.finish}-base.png").convert("RGBA")
    pixels = np.asarray(lid).astype(np.float32).copy()
    island = polygon_mask(lid.size, outline["island"])
    pixels[..., 3] *= 1 - polygon_mask(lid.size, outline["display"]) * (1 - island)
    pixels[..., :3] *= 1 - island[..., None]
    lid = Image.fromarray(pixels.clip(0, 255).astype(np.uint8), "RGBA")
    boxes = {}
    for part, image in (("lid", lid), ("base", base)):
        boxes[part] = image.getchannel("A").point(lambda value: 255 if value > 3 else 0).getbbox()
        save(image.crop(boxes[part]), args.out / f"mac-{args.finish}-{part}.webp")
    (x0, y0, x1, y1), (bx0, _, bx1, by1) = boxes["lid"], boxes["base"]
    lid_w, lid_h, base_w = x1 - x0, y1 - y0, bx1 - bx0
    across, down = zip(*outline["corners"])
    # The page behind the window reaches 2 px under the bezel, so no light gets through.
    left, right, top, bottom = min(across) - 2, max(across) + 2, min(down) - 2, max(down) + 2
    print(f"""
.ds-mac         aspect-ratio: {base_w} / {by1 - y0}
.ds-mac-body    perspective: {100 * outline['distance_over_width'] * lid_w / base_w:.0f}cqi
.ds-mac-lid     inset-inline-start: {100 * (x0 - bx0) / base_w:.2f}%; inline-size: {100 * lid_w / base_w:.2f}%; aspect-ratio: {lid_w} / {lid_h}
.ds-mac-screen  inset-block-start: {100 * (top - y0) / lid_h:.2f}%; inset-inline-start: {100 * (left - x0) / lid_w:.2f}%
                inline-size: {100 * (right - left) / lid_w:.2f}%; block-size: {100 * (bottom - top) / lid_h:.2f}%""")


def main():
    parser = argparse.ArgumentParser(description="Puts real screens into the empty devices.")
    commands = parser.add_subparsers(required=True, metavar="app | mac")
    app = commands.add_parser("app", help="the four pictures of one app")
    app.add_argument("id", help="start of the file names")
    for view in ("front", "left", "right"):
        app.add_argument(view, type=Path, help=f"screen of the {view} phone, {SCREEN[0]} x {SCREEN[1]} px")
    app.add_argument("--finish", default="silver", help="black, silver, glacier or burgundy")
    app.add_argument("--devices", type=Path, default=DEVICES, help="folder with the empty phones")
    app.set_defaults(run=compose_app)
    mac = commands.add_parser("mac", help="open the window in a new render of the MacBook")
    mac.add_argument("finish")
    mac.add_argument("--renders", type=Path, required=True, help="folder devices.py wrote to")
    mac.set_defaults(run=cut_mac)
    for command in (app, mac):
        command.add_argument("--out", type=Path, default=Path("."), help="folder for the pictures")
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    args.run(args)


if __name__ == "__main__":
    main()
