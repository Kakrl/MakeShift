/* Selenium keyboard and screen reader structure checks (3.4.2). Run against
 * `npm run build && npm start` or a Vercel URL:
 *   MAKE_SHIFT_URL=https://make-shift-chi.vercel.app node ../tests/frontend/keyboardA11y.selenium.mjs
 * MAKE_SHIFT_URL defaults to http://127.0.0.1:3000. Uses headless Chrome with
 * fake media devices; Selenium Manager finds or downloads Chrome and
 * chromedriver.
 *
 * Every page runs axe-core's WCAG 2.0/2.1/2.2 A and AA rules except
 * `color-contrast` (3.4.1 owns it) at mobile and desktop widths. At desktop
 * width, Tab walks the page from the top until focus cycles and checks that
 * every visible enabled control is reached, each stop is visible, shows a
 * focus indicator and has an accessible name, and no positive tabindex
 * reorders focus. Open modal dialogs must trap Tab and Shift+Tab and close on
 * Escape. Home must expose status or alert live regions. A manual screen
 * reader pass is still required for spoken output and announcement timing.
 */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
const requireFromFrontend = createRequire(
  new URL("../../frontend/package.json", import.meta.url),
);
const { Builder, By, Key, until } = requireFromFrontend("selenium-webdriver");
const chrome = requireFromFrontend("selenium-webdriver/chrome");
const axeSource = await readFile(requireFromFrontend.resolve("axe-core/axe.min.js"), "utf8");

const base = (process.env.MAKE_SHIFT_URL || "http://127.0.0.1:3000").replace(
  /\/+$/,
  "",
);
const VIEWPORTS = [
  { name: "mobile 375x812", width: 375, height: 812, scale: 2, mobile: true, walk: false },
  { name: "desktop 1440x900", width: 1440, height: 900, scale: 1, mobile: false, walk: true },
];
const PAGES = [
  { path: "/", ready: 'nav[aria-label="Main"]', liveRegions: true },
  {
    path: "/",
    ready: '[role="dialog"][aria-labelledby="welcome-title"]',
    dialog: '[role="dialog"][aria-labelledby="welcome-title"]',
    firstVisit: true,
  },
  {
    path: "/",
    ready: 'nav[aria-label="Main"]',
    popover: 'button[aria-label^="Keyboard: "]',
  },
  { path: "/about", ready: 'nav[aria-label="Main"]' },
  {
    path: "/tutorial",
    ready: '[role="dialog"][aria-label="Tutorial"]',
    dialog: '[role="dialog"][aria-label="Tutorial"]',
  },
  { path: "/audio", ready: "main, h1" },
];
const AXE_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const MAX_TABS = 120;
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
  await driver.executeScript(axeSource);
}

async function axeViolations(driver) {
  const result = await driver.executeAsyncScript((tags, done) => {
    window.axe
      .run(document, {
        runOnly: { type: "tag", values: tags },
        rules: { "color-contrast": { enabled: false } },
      })
      .then((r) =>
        done({
          violations: r.violations.flatMap((v) =>
            v.nodes.map((n) => `${v.id} (${v.impact}) ${n.target.join(" ")}`),
          ),
          incomplete: r.incomplete.reduce((sum, v) => sum + v.nodes.length, 0),
        }),
      )
      .catch((error) => done({ error: String(error) }));
  }, AXE_TAGS);
  if (result.error) throw new Error(`axe-core failed: ${result.error}`);
  return result;
}

// Installs page helpers; transitions off so focus styles settle at once.
async function installHelpers(driver) {
  await driver.executeScript(() => {
    const style = document.createElement("style");
    style.textContent = "*,*::before,*::after{transition:none!important;animation:none!important}";
    document.head.append(style);
    window.__ka = { stops: [] };
    window.__ka.describe = (el) => {
      if (!el || el === document.body) return "body";
      const name = (window.__ka.name(el) || "").replace(/\s+/g, " ").slice(0, 40);
      const id = el.id ? `#${el.id}` : "";
      return `${el.tagName.toLowerCase()}${id}${name ? ` "${name}"` : ""}`;
    };
    window.__ka.name = (el) => {
      try {
        window.axe.setup(document);
        return window.axe.commons.text.accessibleText(el).trim();
      } finally {
        window.axe.teardown();
      }
    };
    window.__ka.ring = (el) => {
      const read = (node) => {
        if (!node) return null;
        const cs = getComputedStyle(node);
        return {
          outline: cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) > 0,
          shadow: cs.boxShadow,
        };
      };
      return [el, el.parentElement, ...el.children].map(read);
    };
    window.__ka.expected = (scope) =>
      [...scope.querySelectorAll(
        'a[href], area[href], button, input, select, textarea, summary, [contenteditable="true"], [tabindex]',
      )].filter((el) => {
        if (el.tabIndex < 0 || el.matches(":disabled") || el.closest("[inert]")) return false;
        if (el.type === "hidden") return false;
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) return false;
        return el.checkVisibility({ checkVisibilityCSS: true });
      });
  });
}

async function activeStop(driver, dialogSelector) {
  return driver.executeScript((dialogSelector) => {
    const el = document.activeElement;
    const dialog = dialogSelector ? document.querySelector(dialogSelector) : null;
    if (!el || el === document.body || el === document.documentElement) {
      return { body: true, inDialog: false };
    }
    let index = window.__ka.stops.indexOf(el);
    if (index < 0) index = window.__ka.stops.push(el) - 1;
    const r = el.getBoundingClientRect();
    const visible =
      r.width > 0 && r.height > 0 && el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true });
    return {
      body: false,
      index,
      label: window.__ka.describe(el),
      name: window.__ka.name(el),
      visible,
      size: `${Math.round(r.width)}x${Math.round(r.height)}`,
      ring: window.__ka.ring(el),
      isDialog: el === dialog,
      inDialog: dialog ? dialog.contains(el) : true,
    };
  }, dialogSelector ?? null);
}

async function tabWalk(driver, page) {
  await installHelpers(driver);
  if (!page.dialog) {
    await driver.executeScript(() => {
      document.activeElement?.blur();
      window.scrollTo(0, 0);
    });
  }
  const steps = [];
  let cycled = false;
  for (let i = 0; i < MAX_TABS; i += 1) {
    await driver.actions().sendKeys(Key.TAB).perform();
    const stop = await activeStop(driver, page.dialog);
    if (!stop.body && steps.some((s) => s.index === stop.index)) {
      cycled = true;
      break;
    }
    steps.push(stop);
  }
  const unfocused = await driver.executeScript(() => {
    document.activeElement?.blur();
    return window.__ka.stops.map((el) => window.__ka.ring(el));
  });
  const audit = await driver.executeScript((dialogSelector) => {
    const scope = (dialogSelector && document.querySelector(dialogSelector)) || document;
    const reached = new Set(window.__ka.stops);
    const radioGroups = new Set(
      window.__ka.stops.filter((el) => el.type === "radio").map((el) => `${el.form?.id}|${el.name}`),
    );
    const missed = window.__ka.expected(scope).filter((el) => {
      if (reached.has(el)) return false;
      if (el.type === "radio" && radioGroups.has(`${el.form?.id}|${el.name}`)) return false;
      return true;
    });
    const positive = [...document.querySelectorAll("[tabindex]")].filter((el) => el.tabIndex > 0);
    return {
      missed: missed.map(window.__ka.describe),
      positive: positive.map(window.__ka.describe),
    };
  }, page.dialog ?? null);

  const errors = [];
  const focusStops = steps.filter((s) => !s.body);
  if (!cycled) errors.push(`focus did not cycle within ${MAX_TABS} Tab presses`);
  if (audit.missed.length) errors.push(`not reachable by Tab: ${audit.missed.join(", ")}`);
  if (audit.positive.length) errors.push(`positive tabindex: ${audit.positive.join(", ")}`);
  const hidden = focusStops.filter((s) => !s.visible);
  if (hidden.length) {
    errors.push(`focus on hidden element: ${hidden.map((s) => `${s.label} ${s.size}`).join(", ")}`);
  }
  const unnamed = focusStops.filter((s) => !s.isDialog && !s.name);
  if (unnamed.length) errors.push(`no accessible name: ${unnamed.map((s) => s.label).join(", ")}`);
  const noRing = focusStops.filter((s) => {
    if (s.isDialog) return false;
    const before = unfocused[s.index];
    return !s.ring.some((now, i) => now && (now.outline || now.shadow !== before[i]?.shadow));
  });
  if (noRing.length) errors.push(`no focus indicator: ${noRing.map((s) => s.label).join(", ")}`);
  if (page.dialog) {
    const escaped = steps.filter((s) => !s.inDialog);
    if (escaped.length) {
      errors.push(`focus left the dialog: ${escaped.map((s) => s.label ?? "body").join(", ")}`);
    }
  }
  return { errors, stops: focusStops.length };
}

async function dialogKeys(driver, page) {
  const errors = [];
  const first = await driver.executeScript((sel) => {
    const dialog = document.querySelector(sel);
    const items = window.__ka.expected(dialog);
    items[0]?.focus();
    return { first: window.__ka.describe(items[0]), last: window.__ka.describe(items.at(-1)) };
  }, page.dialog);
  await driver.actions().keyDown(Key.SHIFT).sendKeys(Key.TAB).keyUp(Key.SHIFT).perform();
  const back = await driver.executeScript(() => window.__ka.describe(document.activeElement));
  if (back !== first.last) {
    errors.push(`Shift+Tab from ${first.first} went to ${back}, not ${first.last}`);
  }
  const closeAction = await driver.executeScript((sel) => {
    const dialog = document.querySelector(sel);
    return window.__ka
      .expected(dialog)
      .some((el) => /close|skip|cancel|done|back/i.test(window.__ka.name(el)));
  }, page.dialog);
  if (closeAction) {
    await driver.actions().sendKeys(Key.ESCAPE).perform();
    try {
      await driver.wait(async () => (await driver.findElements(By.css(page.dialog))).length === 0, 5_000);
    } catch {
      errors.push("Escape did not close the dialog");
    }
  }
  return errors;
}

async function liveRegions(driver) {
  return driver.executeScript(() =>
    [...document.querySelectorAll('[role="status"], [role="alert"], [aria-live]')].map((el) => {
      const kind = el.getAttribute("role") ?? `aria-live=${el.getAttribute("aria-live")}`;
      const id = el.id ? `#${el.id}` : `${el.tagName.toLowerCase()}.${String(el.className).split(" ")[0] || "(no class)"}`;
      return `${kind} ${id}`;
    }),
  );
}

const results = { "3.4.2": {} };
let failed = false;

// A fresh browser per page keeps CI Chrome from crashing the tab.
for (const viewport of VIEWPORTS) {
  for (const page of PAGES) {
    const driver = await newDriver();
    try {
      await setViewport(driver, viewport);
      const key = `${viewport.name} ${page.path}${page.firstVisit ? " (welcome)" : ""}` +
        `${page.popover ? " (Keyboard popover)" : ""}`;
      const notes = [];
      const errors = [];
      try {
        await open(driver, page);
        const axe = await axeViolations(driver);
        if (axe.violations.length) errors.push(`axe: ${axe.violations.slice(0, 8).join("; ")}`);
        notes.push(`0 axe violations (${axe.incomplete} needs-review)`);
        if (page.liveRegions) {
          const regions = await liveRegions(driver);
          if (regions.length === 0) errors.push("no status, alert or aria-live region");
          notes.push(`live regions: ${regions.join(", ")}`);
        }
        if (viewport.walk) {
          const walk = await tabWalk(driver, page);
          errors.push(...walk.errors);
          notes.push(`${walk.stops} Tab stops cycled, all named with visible focus`);
          if (page.dialog) {
            errors.push(...(await dialogKeys(driver, page)));
            notes.push("dialog traps Tab/Shift+Tab, Escape closes");
          }
        }
        assert.deepEqual(errors, [], errors.join(" | "));
        results["3.4.2"][key] = `PASS: ${notes.join("; ")}`;
      } catch (error) {
        failed = true;
        results["3.4.2"][key] = `FAIL: ${error.message.split("\n")[0]}`;
      }
    } finally {
      await driver.quit();
    }
  }
}

console.log(JSON.stringify(results, null, 2));
if (failed) process.exit(1);
