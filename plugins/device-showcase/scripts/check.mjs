/*
 * Checks a page built with showcase.css and showcase.js, and takes its stills.
 *
 *   node check.mjs <url or file> [--out DIR] [--browser webkit] [--locale pt-BR]
 *
 * Prints one line for each check, leaves desktop.png and phone.png in DIR and
 * ends with 1 if a check fails. The page is not done until somebody has looked at
 * both pictures: a check cannot tell whether a device has the right screen.
 */
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { parseArgs } from "node:util";

import { address, drawn, fail, launch, visit, walk } from "./browser.mjs";

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    out: { type: "string", default: "showcase-check" },
    browser: { type: "string", default: "chromium" },
    locale: { type: "string", default: "en-US" },
  },
});
if (!positionals[0]) fail("Usage: node check.mjs <url or file> [--out DIR] [--browser webkit] [--locale pt-BR]");
const url = address(positionals[0]);

const DESKTOP = [1440, 900];
const PHONE = [390, 844];

/* Each check answers with what is wrong. An empty list is a pass. */

async function loads(page, heard) {
  await walk(page);
  const missing = await page.evaluate(() => [...document.images].filter((image) => !image.naturalWidth).map((image) => `${image.src} has no picture`));
  return [...heard, ...missing];
}

const fits = (page) =>
  page.evaluate(() => {
    const wrong = [];
    const extra = document.documentElement.scrollWidth - document.documentElement.clientWidth;
    if (extra > 0) wrong.push(`the page scrolls ${extra} px sideways`);

    const measure = (element) => {
      const range = document.createRange();
      range.selectNodeContents(element);
      return { box: element.getBoundingClientRect(), right: range.getBoundingClientRect().right, lines: new Set([...range.getClientRects()].map((line) => Math.round(line.top))).size };
    };
    for (const field of document.querySelectorAll(".ds-field")) {
      const edge = field.querySelector(".ds-label-grid").getBoundingClientRect().right + 1;
      const name = measure(field.querySelector(".ds-name"));
      const text = field.querySelector(".ds-text")?.getBoundingClientRect();
      if (name.lines > 1 || name.right > edge) wrong.push(`the name of #${field.id} does not fit on one line`);
      if (text && text.top < name.box.bottom - 1 && name.right > text.left) wrong.push(`the name of #${field.id} runs into its text`);
      if (text && innerWidth >= 1024 && text.width < 200) wrong.push(`the text of #${field.id} has only ${Math.round(text.width)} px: shorten the name or the action`);
      for (const action of field.querySelectorAll(".ds-action")) {
        const { lines, box } = measure(action);
        if (lines > 1 || box.right > edge) wrong.push(`the action of #${field.id} does not fit on one line`);
      }
    }

    for (const device of document.querySelectorAll(".ds-phone, .ds-mac, .ds-object")) {
      const place = device.closest(".ds-field")?.id;
      if (device.offsetWidth < 60 || device.offsetHeight < 60) wrong.push(`a device ${place ? `of #${place}` : "on the shelf"} measures ${device.offsetWidth} x ${device.offsetHeight} px`);
    }

    const shelf = document.querySelector(".ds-shelf")?.getBoundingClientRect();
    const foot = document.querySelector(".ds-foot")?.getBoundingClientRect();
    if (shelf && shelf.top > innerHeight * 0.8) wrong.push("the shelf starts below the first window");
    if (foot && innerWidth >= 1024 && foot.bottom > innerHeight + 1) wrong.push(`the first window cuts ${Math.round(foot.bottom - innerHeight)} px off the index: set --ds-header to the height of everything above the showcase`);
    return [...new Set(wrong)];
  });

/** Left edge of each lane, once the last pause or play has taken effect. */
const lanes = (page) =>
  page.evaluate(async () => {
    const all = [...document.querySelectorAll(".ds-lane")];
    await Promise.all(all.flatMap((lane) => lane.getAnimations()).map((animation) => animation.ready));
    return all.map((lane) => lane.getBoundingClientRect().x);
  });

async function runs(page) {
  const wrong = [];
  const moved = async () => {
    const before = await lanes(page);
    await page.waitForTimeout(500);
    const after = await lanes(page);
    return before.map((x, index) => Math.abs(after[index] - x) > 1);
  };
  const toggle = page.locator(".ds-toggle");
  if (!(await moved()).every(Boolean)) wrong.push("a lane does not run");
  await toggle.click();
  if ((await moved()).some(Boolean)) wrong.push("the button does not pause the shelf");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await drawn(page);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await drawn(page);
  if ((await moved()).some(Boolean)) wrong.push("the shelf loses its pause when motion preferences change");
  await toggle.click();
  if (!(await moved()).every(Boolean)) wrong.push("the button does not start the shelf again");
  await page.evaluate(() => scrollTo({ top: innerHeight * 2, behavior: "instant" }));
  await page.waitForTimeout(200);
  const busy = await page.evaluate(() => [...document.querySelectorAll(".ds-lane")].flatMap((lane) => lane.getAnimations()).some((animation) => animation.playState === "running"));
  if (busy) wrong.push("the shelf keeps running off screen");
  return wrong;
}

/** Throws the shelf hard to the right at several moments of its lap, then lets go outside it. */
async function survives(page) {
  const wrong = new Set();
  const moves = async () => {
    const before = await lanes(page);
    await page.waitForTimeout(400);
    const after = await lanes(page);
    return before.every((x, index) => Math.abs(after[index] - x) > 1);
  };
  const box = await page.locator(".ds-shelf").boundingBox();
  const y = box.y + box.height / 2;
  for (let turn = 0; turn < 5; turn++) {
    await page.mouse.move(200, y);
    await page.mouse.down();
    await page.mouse.move(700, y, { steps: 4 });
    await page.mouse.up();
    await page.waitForTimeout(2300);
    if (!(await moves())) wrong.add("the shelf stands still after a throw to the right");
  }
  const edge = box.y + box.height - 2;
  await page.mouse.move(400, edge);
  await page.mouse.down();
  await page.mouse.move(400, edge + 5);
  await page.mouse.up();
  if (!(await moves())) wrong.add("the shelf stays in the hand after a release outside it");
  return [...wrong];
}

async function endless(page) {
  const wrong = new Set();
  await page.locator(".ds-toggle").click();
  const { width } = page.viewportSize();
  const box = await page.locator(".ds-shelf").boundingBox();
  const y = box.y + box.height / 2;
  const hash = () => page.evaluate(() => location.hash);
  const start = await hash();
  for (const direction of [1, -1]) {
    for (let pull = 0; pull < 5; pull++) {
      const from = direction === 1 ? 60 : width - 60;
      await page.mouse.move(from, y);
      await page.mouse.down();
      await page.mouse.move(from + direction * (width - 200), y, { steps: 6 });
      await page.mouse.up();
      const gap = await page.evaluate(() =>
        [...document.querySelectorAll(".ds-lane")].some((lane) => {
          const { left } = lane.firstElementChild.getBoundingClientRect();
          const { right } = lane.lastElementChild.getBoundingClientRect();
          return left > 0 || right < innerWidth;
        }),
      );
      if (gap) wrong.add(`the row ends when it is pulled to the ${direction === 1 ? "right" : "left"}`);
    }
  }
  if ((await hash()) !== start) wrong.add("a drag counts as a click");

  // A press that does not travel is still a click on the device under it.
  for (const depth of await page.locator(".ds-depth").evaluateAll((all) => all.map((lane) => lane.dataset.depth))) {
    await page.evaluate(() => {
      history.replaceState(null, "", location.pathname + location.search);
      scrollTo({ top: 0, behavior: "instant" });
    });
    // The parallax follows the scroll one frame later.
    await drawn(page);
    await drawn(page);
    const target = await page.evaluate((lane) => {
      const items = [...document.querySelectorAll(`.ds-depth[data-depth=${lane}] .ds-item`)];
      if (!items.some((item) => item.hash)) return "no links";
      for (const item of items) {
        const { left, width, top, height } = item.getBoundingClientRect();
        for (let share = 0.05; share < 1; share += 0.05) {
          const [x, y] = [left + width * share, top + height * 0.6];
          if (x > 0 && x < innerWidth && item.contains(document.elementFromPoint(x, y))) return { x, y, hash: item.hash };
        }
      }
      return null;
    }, depth);
    if (target === "no links") continue;
    if (target) await page.mouse.click(target.x, target.y);
    if (!target || (await hash()) !== target.hash) wrong.add(`a click on a device of the ${depth} lane does not lead to its field`);
  }
  return [...wrong];
}

/** Whether a part of the page is in the window, with nothing on top of its centre. */
const uncovered = (page, selector) =>
  page.locator(selector).first().evaluate((element) => {
    const box = element.getBoundingClientRect();
    const top = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    return Boolean(top && (element.contains(top) || top.contains(element)));
  });

async function leads(page) {
  const wrong = [];
  const hashes = await page.locator(".ds-index a").evaluateAll((links) => links.map((link) => link.hash));
  const wide = page.viewportSize().width >= 1024;
  for (const hash of hashes) {
    if (!(await page.locator(`.ds-field${hash}`).count())) {
      wrong.push(`the index points at ${hash}, which is not a field`);
      continue;
    }
    await page.locator(`.ds-index a[href$="${hash}"]`).evaluate((link) => link.click());
    await drawn(page);
    await drawn(page);
    if (!(await uncovered(page, `${hash} .ds-name`))) wrong.push(`${hash} opens with its name out of sight`);
    if (wide && !(await uncovered(page, `${hash} .ds-action`))) wrong.push(`${hash} opens with its action out of sight`);
  }
  const fields = await page.locator(".ds-field").evaluateAll((all) => all.map((field) => `#${field.id}`));
  return [...wrong, ...fields.filter((id) => !hashes.includes(id)).map((id) => `the index does not name ${id}`)];
}

async function reached(page) {
  const wrong = new Set();
  const controls = page.locator(".ds-field :is(a[href], button, input, select, textarea):visible");
  const count = await controls.count();
  // Safari goes through links only with Option held, unless its settings say otherwise.
  const tab = values.browser === "webkit" ? "Alt+Tab" : "Tab";
  for (const [key, first] of [[tab, 0], [`Shift+${tab}`, count - 1]]) {
    await controls.nth(first).focus();
    const seen = new Set([first]);
    // Links between the groups of fields are fine, so there is room for more steps.
    for (let step = 0; step < count + 20 && seen.size < count; step++) {
      await page.keyboard.press(key);
      await drawn(page);
      await drawn(page);
      const at = await controls.evaluateAll((all) => all.indexOf(document.activeElement));
      if (at < 0) continue;
      seen.add(at);
      const covered = await page.evaluate(() => {
        const element = document.activeElement;
        const field = element.closest(".ds-field");
        const box = element.getBoundingClientRect();
        const top = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
        return top && (element.contains(top) || top.contains(element)) ? null : `"${element.textContent.trim()}" in #${field.id} while it is covered`;
      });
      if (covered) wrong.add(`${key} lands on ${covered}`);
    }
    if (seen.size < count) wrong.add(`${key} reaches ${seen.size} of ${count} controls in the fields`);
  }
  return [...wrong];
}

const stays = (page) =>
  page.evaluate(async () => {
    if (!CSS.supports("animation-timeline: view()")) return [];
    const wrong = [];
    for (const field of document.querySelectorAll(".ds-field:not(:last-child)")) {
      const panel = field.querySelector(".ds-panel");
      const rest = parseFloat(getComputedStyle(panel).insetBlockStart) || 0;
      const top = field.getBoundingClientRect().top + scrollY - rest;
      scrollTo({ top: top + (field.offsetHeight - panel.offsetHeight) * 0.6, behavior: "instant" });
      await new Promise((done) => requestAnimationFrame(done));
      if (Math.abs(panel.getBoundingClientRect().top - rest) <= 2) continue;
      const guilty = [];
      for (let parent = field.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
        if (/auto|scroll|hidden/.test(getComputedStyle(parent).overflow)) guilty.push(`<${parent.localName} class="${parent.className}">`);
      }
      wrong.push(`#${field.id} does not stay in place${guilty.length ? `, because ${guilty.join(" and ")} has overflow: use overflow: clip` : ""}`);
    }
    return wrong;
  });

const calm = (page) =>
  page.evaluate(() => {
    const wrong = [];
    const moving = [...document.querySelectorAll(".ds")].flatMap((root) => root.getAnimations({ subtree: true }));
    if (moving.length) wrong.push(`${moving.length} animations are left`);
    for (const scene of document.querySelectorAll(".ds-scene")) {
      const { id } = scene.closest(".ds-field");
      const line = scene.getBoundingClientRect().bottom;
      const off = [...scene.querySelectorAll(".ds-phone, .ds-mac, .ds-object")].filter((device) => Math.abs(device.getBoundingClientRect().bottom - line) > 12);
      if (off.length) wrong.push(`${off.length} devices of #${id} are not on the line`);
      if (getComputedStyle(scene.parentElement).position === "sticky") wrong.push(`#${id} still covers the one before it`);
    }
    return wrong;
  });

const readable = (page) =>
  page.evaluate(() => {
    const context = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true });
    const paint = (colour, opacity = 1) => {
      context.globalAlpha = opacity;
      context.fillStyle = colour;
      context.fillRect(0, 0, 1, 1);
    };
    const luminance = () => {
      const [r, g, b] = [...context.getImageData(0, 0, 1, 1).data].map((value) => (value / 255 <= 0.04045 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    return [...document.querySelectorAll(".ds-intro :is(h1, p), .ds-heading, .ds-index :is(p, a), .ds-toggle, .ds-name, .ds-text, .ds-action")].flatMap((element) => {
      const nodes = [];
      for (let node = element; node; node = node.parentElement) nodes.unshift(getComputedStyle(node));
      const label = `"${element.textContent.trim().slice(0, 40)}"`;
      if (nodes.some((style) => style.backgroundImage !== "none")) return [`${label} stands on a picture or a gradient, where its contrast cannot be measured`];
      paint("white");
      for (const style of nodes) paint(style.backgroundColor);
      const ground = luminance();
      paint(getComputedStyle(element).color, nodes.reduce((total, style) => total * style.opacity, 1));
      const [dark, light] = [luminance(), ground].sort((a, b) => a - b);
      const ratio = (light + 0.05) / (dark + 0.05);
      return ratio >= 4.5 ? [] : [`${label} has a contrast of ${ratio.toFixed(2)}, and needs 4.5`];
    });
  });

const reads = (page) =>
  page.evaluate(() => {
    const wrong = [];
    const titles = document.querySelectorAll("h1").length;
    if (titles !== 1) wrong.push(`the page has ${titles} h1`);
    for (const field of document.querySelectorAll(".ds-field")) {
      const name = document.getElementById(field.getAttribute("aria-labelledby"));
      if (!name || !field.contains(name) || !/^H[2-6]$/.test(name.tagName)) wrong.push(`#${field.id} is not labelled by its own heading`);
    }
    const twice = [...document.querySelectorAll("[id]")].map(({ id }) => id).filter((id, index, all) => all.indexOf(id) !== index);
    if (twice.length) wrong.push(`ids used twice: ${[...new Set(twice)].join(", ")}`);
    for (const scene of document.querySelectorAll(".ds-shelf, .ds-scene")) {
      const place = scene.closest(".ds-field")?.id ?? "the shelf";
      if (scene.getAttribute("aria-hidden") !== "true") wrong.push(`the pictures of ${place} are not hidden from a screen reader`);
      if ([...scene.querySelectorAll("a[href], button")].some((control) => control.tabIndex >= 0)) wrong.push(`the keyboard stops inside the pictures of ${place}`);
      if ([...scene.querySelectorAll("img")].some((image) => image.getAttribute("alt") !== "")) wrong.push(`a picture of ${place} needs alt=""`);
    }
    return wrong;
  });

async function settles(page) {
  await walk(page);
  const shift = await page.evaluate(
    () =>
      new Promise((done) => {
        let total = 0;
        const observer = new PerformanceObserver((list) => list.getEntries().forEach((entry) => (total += entry.hadRecentInput ? 0 : entry.value)));
        observer.observe({ type: "layout-shift", buffered: true });
        setTimeout(() => done(total), 300);
      }),
  );
  return shift > 0.02 ? [`the layout shift is ${shift.toFixed(3)}: give every picture its width and height`] : [];
}

const checks = [
  { name: "every picture loads and the console is quiet", size: DESKTOP, run: loads },
  ...[320, 375, 768, 1024, 1440, 2560].map((width) => ({ name: `everything fits at ${width} px`, size: [width, 900], run: fits })),
  { name: "the shelf runs, pauses and rests off screen", size: DESKTOP, needs: ".ds-shelf", run: runs },
  { name: "the shelf runs on after a throw", size: DESKTOP, needs: ".ds-shelf", run: survives },
  ...[1440, 3440].map((width) => ({ name: `the shelf has no end at ${width} px`, size: [width, 900], needs: ".ds-shelf", run: endless })),
  { name: "the index leads to each field", size: DESKTOP, needs: ".ds-index", run: leads },
  { name: "the index leads to each field on a phone", size: PHONE, needs: ".ds-index", run: leads },
  { name: "the keyboard never lands on a covered control", size: DESKTOP, run: reached },
  { name: "each field stays while the next one covers it", size: DESKTOP, run: stays },
  { name: "reduced motion leaves everything still and in place", size: DESKTOP, still: true, run: calm },
  { name: "every text is readable on its colour", size: DESKTOP, still: true, run: readable },
  { name: "the page reads without its pictures", size: DESKTOP, still: true, run: reads },
  { name: "nothing jumps while the page loads", size: DESKTOP, only: "chromium", run: settles },
];

/** Puts stills side by side in one picture. */
async function sheet(browser, stills, columns, file) {
  const page = await browser.newPage({ viewport: { width: 1800, height: 100 } });
  const escapeText = (text) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  const cells = stills.map(({ label, data }) => `<figure><img src="data:image/jpeg;base64,${data.toString("base64")}"><figcaption>${escapeText(label)}</figcaption></figure>`);
  await page.setContent(`<style>body{margin:0;padding:12px;background:#777;display:grid;grid-template-columns:repeat(${columns},1fr);gap:12px;font:15px system-ui;color:#fff}figure{margin:0}img{display:block;width:100%}</style>${cells.join("")}`);
  await page.screenshot({ path: file, fullPage: true });
  await page.close();
}

async function stills(browser, wide) {
  const [width, height] = wide ? DESKTOP : PHONE;
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: wide ? 1 : 2, locale: values.locale });
  await visit(page, url);
  await walk(page);
  const plan = await page.evaluate((large) => {
    const stops = [{ label: "top", y: 0 }];
    for (const field of document.querySelectorAll(".ds-field")) {
      const top = field.getBoundingClientRect().top + scrollY;
      if (large) stops.push({ label: `#${field.id} comes in`, y: top - innerHeight * 0.45 });
      stops.push({ label: `#${field.id}`, y: top + (large ? Math.max(field.offsetHeight - 2 * innerHeight, 0) * 0.5 : 0) });
    }
    return stops;
  }, wide);
  const taken = [];
  for (const { label, y } of plan) {
    await page.evaluate((top) => scrollTo({ top, behavior: "instant" }), y);
    await drawn(page);
    await page.waitForTimeout(120);
    taken.push({ label, data: await page.screenshot({ type: "jpeg", quality: 88 }) });
  }
  await page.close();
  await sheet(browser, taken, wide ? 3 : 5, join(values.out, wide ? "desktop.png" : "phone.png"));
}

const browser = await launch(values.browser);

async function examine({ name, size: [width, height], still, needs, only, run }) {
  if (only && only !== values.browser) return { name, skipped: `only ${only} measures this` };
  const page = await browser.newPage({ viewport: { width, height }, reducedMotion: still ? "reduce" : "no-preference", locale: values.locale });
  const heard = [];
  page.on("console", (message) => message.type() === "error" && heard.push(`console: ${message.text()}`));
  page.on("pageerror", (error) => heard.push(`script: ${error.message}`));
  page.on("requestfailed", (request) => heard.push(`${request.url()} did not load`));
  try {
    await visit(page, url);
    if (!(await page.locator(".ds-field").count())) return { name, wrong: ["the page has no .ds-field"] };
    if (needs && !(await page.locator(needs).count())) return { name, skipped: `the page has no ${needs}` };
    return { name, wrong: await run(page, heard) };
  } catch (error) {
    return { name, wrong: [error.message.split("\n")[0]] };
  } finally {
    await page.close();
  }
}

await mkdir(values.out, { recursive: true });
const [results] = await Promise.all([Promise.all(checks.map(examine)), stills(browser, true), stills(browser, false)]);
await browser.close();

let failed = 0;
for (const { name, wrong, skipped } of results) {
  if (wrong?.length) failed++;
  console.log(`${skipped ? "skip" : wrong.length ? "FAIL" : "ok  "}  ${name}${skipped ? ` (${skipped})` : ""}`);
  for (const line of wrong ?? []) console.log(`        ${line}`);
}
console.log(`\n${failed ? `${failed} of ${results.length} checks failed.` : "Every check passed."} Now look at ${join(values.out, "desktop.png")} and ${join(values.out, "phone.png")}.`);
process.exit(failed ? 1 : 0);
