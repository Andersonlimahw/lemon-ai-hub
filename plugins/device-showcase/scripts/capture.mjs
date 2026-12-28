/*
 * Takes the picture of a page for a device.
 *
 *   node capture.mjs <url> <file.png>            the tall page that scrolls inside the MacBook
 *   node capture.mjs <url> <file.png> --phone    one screen for the iPhone, 1320 x 2868 px
 *
 * --locale pt-BR   language the page is asked in
 * --theme dark     colour scheme the page is asked in, light if absent
 * --keep 0,2,4     sections that stay, counted from 0: leave out what nobody has checked
 * --wait 2000      milliseconds more before the picture, for a screen that is still loading
 * --height 3300    the most the tall picture may measure, in CSS pixels
 */
import { parseArgs } from "node:util";

import { address, fail, launch, quiet, visit, walk } from "./browser.mjs";

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    phone: { type: "boolean", default: false },
    locale: { type: "string", default: "en-US" },
    theme: { type: "string", default: "light" },
    keep: { type: "string" },
    wait: { type: "string", default: "0" },
    height: { type: "string", default: "3300" },
  },
});
const [url, file] = positionals;
if (!url || !file) fail("Usage: node capture.mjs <url> <file.png> [--phone] [--locale pt-BR] [--theme dark] [--keep 0,2,4] [--wait 2000] [--height 3300]");

const browser = await launch();
const page = await browser.newPage({
  // The MacBook shows 3472 x 2266 px: the same shape, at a width where text stays legible.
  viewport: values.phone ? { width: 440, height: 956 } : { width: 1280, height: 835 },
  deviceScaleFactor: values.phone ? 3 : 2,
  isMobile: values.phone,
  hasTouch: values.phone,
  colorScheme: values.theme,
  reducedMotion: "reduce",
  locale: values.locale,
});
await visit(page, address(url));
await quiet(page);
await page.waitForTimeout(Number(values.wait));

if (values.phone) {
  await page.screenshot({ path: file });
} else {
  await walk(page, 6000);
  // A texture fixed to the window would end halfway down a tall picture.
  await page.addStyleTag({ content: "html::before, html::after, body::before, body::after { display: none !important }" });
  const bottom = await page.evaluate((keep) => {
    for (const element of document.querySelectorAll("body *")) {
      if (getComputedStyle(element).position !== "fixed") continue;
      const box = element.getBoundingClientRect();
      const isHeader = box.top < 60 && box.height < 200 && box.width > 600;
      if (isHeader) element.style.setProperty("position", "absolute", "important");
      else element.style.setProperty("display", "none", "important");
    }
    if (!keep) return document.documentElement.scrollHeight;
    const sections = [...document.querySelectorAll("section")].filter((section) => !section.parentElement.closest("section"));
    sections.forEach((section, index) => {
      if (!keep.includes(index)) section.style.setProperty("display", "none", "important");
    });
    const last = sections[Math.max(...keep)];
    return last ? Math.round(last.getBoundingClientRect().bottom + scrollY) : 0;
  }, values.keep?.split(",").map(Number));
  if (!bottom) fail(`--keep ${values.keep} names a section this page does not have.`);
  if (bottom < 800) fail(`The page is ${bottom} px tall and the display of the MacBook shows 800. Keep more sections.`);
  await page.screenshot({ path: file, fullPage: true, clip: { x: 0, y: 0, width: 1280, height: Math.min(bottom, Number(values.height)) } });
}
await browser.close();
console.log(file);
