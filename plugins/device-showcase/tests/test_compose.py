import argparse
import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

import compose  # noqa: E402

VIEWS = ("front", "left", "right")
FINISHES = ("black", "silver", "glacier", "burgundy")
MAGENTA = (255, 0, 255)


class ShippedDevices(unittest.TestCase):
    def test_every_phone_matches_its_outline(self):
        for view in VIEWS:
            outline = json.loads((compose.DEVICES / f"phone-{view}.json").read_text())
            for finish in FINISHES:
                with self.subTest(finish=finish, view=view):
                    with Image.open(compose.DEVICES / f"phone-{finish}-{view}.webp") as body:
                        self.assertEqual(list(body.size), outline["size"])
                        self.assertEqual(body.mode, "RGBA")


class Phone(unittest.TestCase):
    def test_the_screen_fills_the_display_and_nothing_else(self):
        screen = Image.new("RGB", compose.SCREEN, MAGENTA)
        for view in VIEWS:
            with self.subTest(view=view):
                outline = json.loads((compose.DEVICES / f"phone-{view}.json").read_text())
                picture = np.asarray(compose.phone(compose.DEVICES, "silver", view, screen)).astype(int)
                display = compose.polygon_mask(outline["size"], outline["display"])
                is_magenta = (picture[..., 0] > 200) & (picture[..., 1] < 90) & (picture[..., 2] > 200)
                self.assertTrue(is_magenta[display == 1].all())
                self.assertFalse(is_magenta[display == 0].any())
                self.assertEqual(picture[0, 0, 3], 0)

    def test_the_screen_stands_the_right_way_up(self):
        screen = Image.new("RGB", compose.SCREEN, "white")
        screen.paste("red", (0, 0, compose.SCREEN[0] // 2, compose.SCREEN[1] // 2))
        for view in VIEWS:
            with self.subTest(view=view):
                corners = np.array(json.loads((compose.DEVICES / f"phone-{view}.json").read_text())["corners"])
                picture = compose.phone(compose.DEVICES, "black", view, screen).convert("RGB")
                near = [corners[index] * 0.8 + corners.mean(axis=0) * 0.2 for index in range(4)]
                colours = ["red" if picture.getpixel((round(x), round(y)))[1] < 90 else "white" for x, y in near]
                self.assertEqual(colours, ["red", "white", "white", "white"])


class Screen(unittest.TestCase):
    def test_the_camera_covers_only_its_place(self):
        screen = np.asarray(compose.with_island(Image.new("RGB", compose.SCREEN, MAGENTA)))
        self.assertLess(screen[100, compose.SCREEN[0] // 2].max(), 30)
        untouched = screen.copy()
        untouched[38:164, 510:810] = MAGENTA
        self.assertTrue((untouched == MAGENTA).all())

    def test_a_screen_of_another_shape_is_refused(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "screen.png"
            Image.new("RGB", (1080, 1920)).save(path)
            with self.assertRaisesRegex(SystemExit, "1080 x 1920"):
                compose.load_screen(path)
            Image.new("RGB", (440, 956)).save(path)
            self.assertEqual(compose.load_screen(path).size, compose.SCREEN)


class Commands(unittest.TestCase):
    """What SKILL.md tells people to run."""

    def run_app(self, folder, finish):
        paths = []
        for name, colour in (("front", "red"), ("left", "lime"), ("right", "blue")):
            paths.append(str(folder / f"{name}.png"))
            Image.new("RGB", compose.SCREEN, colour).save(paths[-1])
        with mock.patch.object(sys, "argv", ["compose.py", "app", "tides", *paths, "--finish", finish, "--out", str(folder / "out")]):
            compose.main()

    def test_app_puts_each_screen_in_its_place(self):
        with tempfile.TemporaryDirectory() as name:
            self.run_app(Path(name), "silver")
            seen = {}
            for part in ("front", "left", "right", "turned"):
                picture = Image.open(Path(name) / "out" / f"tides-{part}.webp").convert("RGBA")
                seen[part] = (np.argmax(picture.getpixel((picture.width // 2, picture.height // 2))[:3]), np.asarray(picture)[..., 3])
            self.assertEqual({part: channel for part, (channel, _) in seen.items()}, {"front": 0, "left": 1, "right": 2, "turned": 0})
            self.assertLess(np.abs(seen["turned"][1].astype(int) - seen["right"][1]).max(), 8)
            self.assertGreater(np.abs(seen["turned"][1].astype(int) - seen["left"][1]).max(), 200)

    def test_app_refuses_an_unknown_finish(self):
        with tempfile.TemporaryDirectory() as name, self.assertRaisesRegex(SystemExit, "gold"):
            self.run_app(Path(name), "gold")

    def test_mac_opens_the_window_and_keeps_the_camera(self):
        box = lambda x0, y0, x1, y1: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]
        with tempfile.TemporaryDirectory() as name:
            folder = Path(name)
            outline = {"display": box(20, 10, 180, 110), "corners": box(20, 10, 180, 110), "island": box(90, 10, 110, 16), "distance_over_width": 4}
            (folder / "mac.json").write_text(json.dumps(outline))
            Image.new("RGBA", (200, 120), "grey").save(folder / "mac-silver-lid.png")
            Image.new("RGBA", (200, 120), "grey").save(folder / "mac-silver-base.png")
            compose.cut_mac(argparse.Namespace(renders=folder, out=folder, finish="silver"))
            lid = Image.open(folder / "mac-silver-lid.webp").convert("RGBA")
            self.assertEqual([lid.getpixel(point)[3] for point in ((100, 60), (100, 13), (5, 60))], [0, 255, 255])


if __name__ == "__main__":
    unittest.main()
