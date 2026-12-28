/*
 * Films a page while it scrolls, frame by frame, so the video never stutters.
 *
 *   node film.mjs <url or file> <out.mp4> [--size 1920x1080] [--zoom 1.25]
 *
 * On a showcase the camera rests on the shelf and on each field. Any other page
 * scrolls from top to bottom at one speed, which makes a "before" to compare with.
 *
 * --zoom 1.25      makes the page larger in the picture: 1920 px show 1536 px of page
 * --seconds 14     length for a page that is not a showcase
 * --fps 30         --locale pt-BR
 *
 * A vertical film of the phone layout: --size 1080x1920 --zoom 2.75
 * Needs ffmpeg.
 */
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import { parseArgs } from "node:util";

import { address, drawn, fail, launch, visit, walk } from "./browser.mjs";

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    size: { type: "string", default: "1920x1080" },
    zoom: { type: "string", default: "1" },
    seconds: { type: "string", default: "14" },
    fps: { type: "string", default: "30" },
    locale: { type: "string", default: "en-US" },
  },
});
const [url, file] = positionals;
const [width, height] = values.size.split("x").map(Number);
const [zoom, seconds, fps] = [values.zoom, values.seconds, values.fps].map(Number);
if (!url || !file || !width || !height || !zoom || !seconds || !fps) {
  fail("Usage: node film.mjs <url or file> <out.mp4> [--size 1920x1080] [--zoom 1.25] [--seconds 14] [--fps 30] [--locale pt-BR]");
}

/** Pages that draw at the same time. Each frame depends only on its number. */
const CAMERAS = 4;

/** Seconds the camera takes from one field to the next, and stays on each kind. */
const TRAVEL = 1.5;
const REST = { top: 3.4, phones: 1.6, mac: 3, end: 0.8 };

/** Where the camera is at which second: [time, scroll position] pairs. */
async function route(page) {
  const { fields, bottom } = await page.evaluate(() => ({
    bottom: document.documentElement.scrollHeight - innerHeight,
    fields: [...document.querySelectorAll(".ds-field")].map((field, index, all) => {
      const panel = field.querySelector(".ds-panel");
      const sticky = getComputedStyle(panel).position === "sticky";
      const from = field.getBoundingClientRect().top + scrollY - (parseFloat(getComputedStyle(field).scrollMarginBlockStart) || 0);
      const covered = index < all.length - 1 && field.nextElementSibling ? panel.offsetHeight : 0;
      return { kind: field.dataset.kind, from, to: from + (sticky ? field.offsetHeight - panel.offsetHeight - covered : 0) };
    }),
  }));
  const limit = (y) => Math.min(y, bottom);
  if (!fields.length) return [[0, 0], [0.8, 0], [seconds - 0.8, bottom], [seconds, bottom]];
  const points = [[0, 0], [REST.top, 0]];
  let time = REST.top;
  for (const { kind, from, to } of fields) {
    points.push([(time += TRAVEL), limit(from)], [(time += REST[kind] ?? REST.phones), limit(to)]);
  }
  return [...points, [time + REST.end, points.at(-1)[1]]];
}

/** A curve through all the points that never overshoots, so the camera never goes back. */
function camera(points) {
  const slopes = points.slice(1).map(([t, y], index) => (y - points[index][1]) / (t - points[index][0]));
  const tangents = points.map((_, index) => {
    const [before, after] = [slopes[index - 1], slopes[index]];
    return before > 0 && after > 0 ? (2 * before * after) / (before + after) : 0;
  });
  return (time) => {
    const index = Math.max(points.findLastIndex(([t]) => t <= time), 0);
    if (index >= points.length - 1) return points.at(-1)[1];
    const [[t0, y0], [t1, y1]] = [points[index], points[index + 1]];
    const span = t1 - t0;
    const s = (time - t0) / span;
    return (
      (1 + 2 * s) * (1 - s) ** 2 * y0 +
      s * (1 - s) ** 2 * span * tangents[index] +
      s ** 2 * (3 - 2 * s) * y1 +
      s ** 2 * (s - 1) * span * tangents[index + 1]
    );
  };
}

await mkdir(dirname(file), { recursive: true });
const browser = await launch();
const pages = await Promise.all(
  Array.from({ length: CAMERAS }, async () => {
    const viewport = { width: Math.round(width / zoom), height: Math.round(height / zoom) };
    const page = await browser.newPage({ viewport, deviceScaleFactor: zoom, locale: values.locale });
    await visit(page, address(url));
    await walk(page);
    return page;
  }),
);
const points = await route(pages[0]);
const at = camera(points);
const frames = Math.round(points.at(-1)[0] * fps);

const encoder = spawn("ffmpeg", [
  "-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", String(fps), "-c:v", "mjpeg", "-i", "-",
  "-vf", `scale=${width}:${height}:in_range=full:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p`,
  "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
  "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-movflags", "+faststart", file,
], { stdio: ["pipe", "inherit", "inherit"] });
encoder.on("error", () => fail("ffmpeg was not found. Install it and run this again."));
const ended = once(encoder, "close");
// If ffmpeg gives up, its exit code tells the story. The broken pipe is only the echo.
encoder.stdin.on("error", () => {});

async function shoot(page, frame) {
  const time = frame / fps;
  await page.evaluate((y) => scrollTo({ top: y, behavior: "instant" }), at(time));
  await drawn(page);
  // What runs on the clock stands at the second of this frame. What follows the scroll is already there.
  await page.evaluate((now) => {
    for (const animation of document.getAnimations()) {
      if (animation.timeline !== document.timeline) continue;
      if (animation.effect.getComputedTiming().iterations === Infinity) {
        animation.pause();
        animation.currentTime = now;
      } else {
        animation.finish();
      }
    }
  }, time * 1000);
  return page.screenshot({ type: "jpeg", quality: 95 });
}

for (let first = 0; first < frames && encoder.exitCode === null && encoder.signalCode === null; first += CAMERAS) {
  const batch = pages.slice(0, frames - first).map((page, index) => shoot(page, first + index));
  for (const picture of await Promise.all(batch)) {
    if (encoder.stdin.destroyed) break;
    if (!encoder.stdin.write(picture)) {
      await new Promise((resolve) => {
        function resume() {
          encoder.stdin.off("drain", resume);
          encoder.stdin.off("close", resume);
          resolve();
        }
        encoder.stdin.once("drain", resume);
        encoder.stdin.once("close", resume);
      });
    }
  }
}
encoder.stdin.end();
const [code, signal] = await ended;
await browser.close();
if (code !== 0) fail(`ffmpeg ended with ${signal ?? code}.`);
console.log(`${file}  ${width} x ${height}, ${(frames / fps).toFixed(1)} s at ${fps} fps`);
