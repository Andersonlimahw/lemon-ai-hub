/* What capture.mjs, check.mjs and film.mjs share. */
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

/** Opens a browser with the Playwright of the project this runs from. The skill brings none. */
export async function launch(engine = "chromium") {
  const require = createRequire(join(process.cwd(), "package.json"));
  for (const name of ["playwright", "@playwright/test", "playwright-core"]) {
    let library;
    try {
      library = require(name);
    } catch (error) {
      if (error.code === "MODULE_NOT_FOUND") continue;
      throw error;
    }
    if (!library[engine]) fail(`No browser called ${engine}. Use chromium, webkit or firefox.`);
    return library[engine].launch();
  }
  return fail("Playwright was not found from this folder. In the project: npm i -D playwright && npx playwright install chromium. Then run this from there.");
}

/** Accepts an address or the path of a local page. */
export function address(target) {
  return /^(https?|file):/.test(target) ? target : pathToFileURL(resolve(target)).href;
}

export function fail(message) {
  console.error(message);
  process.exit(2);
}

/** Opens the page, or stops with the answer of the site. */
export async function visit(page, url) {
  const answer = await page.goto(url, { waitUntil: "load", timeout: 30_000 }).catch((error) =>
    fail(`${url} did not open: ${error.message.split("\n")[0]}\nAn address needs its http:// or https://. Anything else is read as a file.`),
  );
  if (answer && !answer.ok()) fail(`${url} answered ${answer.status()}.`);
  await page.evaluate(() => document.fonts.ready);
}

/** Waits until the page has stopped asking for data, or ten seconds. */
export async function quiet(page) {
  await page.waitForLoadState("networkidle", { timeout: 10_000 }).catch(() => {});
}

/** Walks the page once, so everything that waits for the scroll is there. */
export async function walk(page, limit = Infinity) {
  await page.evaluate(async (most) => {
    const bottom = Math.min(document.documentElement.scrollHeight, most);
    for (let y = 0; y < bottom; y += innerHeight / 2) {
      scrollTo({ top: y, behavior: "instant" });
      await new Promise((done) => setTimeout(done, 80));
    }
    scrollTo({ top: 0, behavior: "instant" });
  }, limit === Infinity ? Number.MAX_SAFE_INTEGER : limit);
  await quiet(page);
}

/** Lets the page draw what the last step changed. */
export function drawn(page) {
  return page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
}
