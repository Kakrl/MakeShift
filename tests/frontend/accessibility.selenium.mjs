/* Selenium contrast and scaling checks (3.4.1). Run against
 * `npm run build && npm start` or a Vercel URL:
 *   MAKE_SHIFT_URL=https://make-shift-chi.vercel.app npm run test:a11y-selenium
 * MAKE_SHIFT_URL defaults to http://127.0.0.1:3000. Uses headless Chrome with
 * fake media devices; Selenium Manager finds or downloads Chrome and
 * chromedriver.
 *
 * Every page runs axe-core's WCAG AA `color-contrast` rule at mobile, tablet
 * and desktop widths and at 200% zoom. Neither the page nor an audited
 * dialog's scroll containers may scroll sideways.
 * 200% zoom is emulated as half the CSS viewport at device scale factor 2.
 */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
const requireFromFrontend = createRequire(
  new URL("../../frontend/package.json", import.meta.url),
);
const { Builder, By, until } = requireFromFrontend("selenium-webdriver");
const chrome = requireFromFrontend("selenium-webdriver/chrome");
const axeSource = await readFile(requireFromFrontend.resolve("axe-core/axe.min.js"), "utf8");

const base = (process.env.MAKE_SHIFT_URL || "http://127.0.0.1:3000").replace(
  /\/+$/,
  "",
);
const VIEWPORTS = [
  { name: "mobile 375x812", width: 375, height: 812, scale: 2, mobile: true },
  { name: "tablet 768x1024", width: 768, height: 1024, scale: 2, mobile: true },
  { name: "desktop 1440x900", width: 1440, height: 900, scale: 1, mobile: false },
  { name: "200% zoom of 1280x800", width: 640, height: 400, scale: 2, mobile: false },
];
// Ready selectors avoid auditing a half-rendered page.
const PAGES = [
  { path: "/", ready: 'nav[aria-label="Main"]' },
  { path: "/", ready: '[role="dialog"][aria-labelledby="welcome-title"]', firstVisit: true },
  {
    path: "/",
    ready: 'nav[aria-label="Main"]',
    popover: 'button[aria-label^="Keyboard: "]',
  },
  { path: "/about", ready: 'nav[aria-label="Main"]' },
  { path: "/tutorial", ready: '[role="dialog"][aria-label="Tutorial"]' },
  { path: "/audio", ready: "main, h1" },
];
const TIMEOUT = 30_000;
const SETTLE_MS = 750;

async function newDriver() {
  const options = new chrome.Options().addArguments(
    "--headless=new",
    "--window-size=1440,1000",
    "--use-fake-ui-for-media-stream",
    "--use-fake-device-for-media-stream",
    "--autoplay-policy=no-user-gesture-required",
    "--no-sandbox",
    "--disable-dev-shm-usage",
  );
  return new Builder().forBrowser("chrome").setChromeOptions(options).build();
}

async function setViewport(driver, { width, height, scale, mobile }) {
  await driver.sendDevToolsCommand("Emulation.setDeviceMetricsOverride", {
    width,
    height,
    deviceScaleFactor: scale,
    mobile,
  });
}

async function open(driver, page) {
  // Home marks the visit itself, which would race the reset.
  await driver.get(base + "/about");
  await driver.executeScript((firstVisit) => {
    localStorage.clear();
    if (!firstVisit) localStorage.setItem("hasVisited", "true");
  }, page.firstVisit === true);
  await driver.get(base + page.path);
  await driver.wait(until.elementLocated(By.css(page.ready)), TIMEOUT);
  if (page.popover) {
    const trigger = await driver.findElement(By.css(page.popover));
    await trigger.click();
    await driver.wait(async () => (await trigger.getAttribute("aria-expanded")) === "true", TIMEOUT);
  }
  await driver.executeAsyncScript((settle, done) => {
    document.fonts.ready.then(() => setTimeout(done, settle));
  }, SETTLE_MS);
}

async function contrastViolations(driver) {
  await driver.executeScript(axeSource);
  const result = await driver.executeAsyncScript((done) => {
    window.axe
      .run(document, { runOnly: { type: "rule", values: ["color-contrast"] } })
      .then((r) =>
        done({
          violations: r.violations.flatMap((v) =>
            v.nodes.map((n) => `${n.target.join(" ")}: ${n.failureSummary.split("\n").pop().trim()}`),
          ),
          incomplete: r.incomplete.reduce((sum, v) => sum + v.nodes.length, 0),
        }),
      )
      .catch((error) => done({ error: String(error) }));
  });
  if (result.error) throw new Error(`axe-core failed: ${result.error}`);
  return result;
}

async function horizontalOverflow(driver, dialogSelector) {
  return driver.executeScript((dialogSelector) => {
    const viewport = document.documentElement.clientWidth;
    const offenders = [...document.body.querySelectorAll("*")]
      .filter((el) => {
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) return false;
        // Content clipped by a scrolling or hidden ancestor cannot widen the page.
        for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
          if (getComputedStyle(p).overflowX !== "visible") return false;
        }
        return r.right > viewport + 1 || r.left < -1;
      })
      .slice(0, 5)
      .map((el) => {
        const r = el.getBoundingClientRect();
        const name = el.id ? `#${el.id}` : el.getAttribute("aria-label") ?? el.className;
        return `${el.tagName.toLowerCase()} ${String(name).slice(0, 60)} [${Math.round(r.left)}..${Math.round(r.right)}]`;
      });
    // A dialog's own scroll containers can scroll sideways while the page cannot.
    const dialog = dialogSelector ? document.querySelector(dialogSelector) : null;
    const inner = dialog
      ? [dialog, ...dialog.querySelectorAll("*")]
        .filter((el) => ["auto", "scroll"].includes(getComputedStyle(el).overflowX) && el.scrollWidth > el.clientWidth + 1)
        .slice(0, 5)
        .map((el) => `${el.tagName.toLowerCase()}.${String(el.className).split(" ")[0]} ${el.scrollWidth}px > ${el.clientWidth}px`)
      : [];
    return { scrollWidth: document.documentElement.scrollWidth, viewport, offenders, inner };
  }, dialogSelector);
}

const results = { "3.4.1": {} };
let failed = false;

// A fresh browser per page keeps CI Chrome from crashing the tab.
for (const viewport of VIEWPORTS) {
  for (const page of PAGES) {
    const driver = await newDriver();
    try {
      await setViewport(driver, viewport);
      const key = `${viewport.name} ${page.path}${page.firstVisit ? " (welcome)" : ""}` +
        `${page.popover ? " (Keyboard popover)" : ""}`;
      try {
        await open(driver, page);
        const contrast = await contrastViolations(driver);
        const overflow = await horizontalOverflow(driver, page.ready.startsWith('[role="dialog"]') ? page.ready : null);
        assert.equal(
          contrast.violations.length,
          0,
          `contrast: ${contrast.violations.slice(0, 5).join("; ")}`,
        );
        assert(
          overflow.scrollWidth <= overflow.viewport + 1,
          `scrolls sideways: ${overflow.scrollWidth}px > ${overflow.viewport}px; ${overflow.offenders.join("; ")}`,
        );
        assert.deepEqual(overflow.inner, [], "dialog content scrolls sideways");
        results["3.4.1"][key] =
          `PASS: 0 contrast violations (${contrast.incomplete} needs-review), no sideways scroll`;
      } catch (error) {
        failed = true;
        results["3.4.1"][key] = `FAIL: ${error.message.split("\n")[0]}`;
      }
    } finally {
      await driver.quit();
    }
  }
}

console.log(JSON.stringify(results, null, 2));
if (failed) process.exit(1);
