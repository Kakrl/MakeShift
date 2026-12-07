/* Selenium UI navigation and layout checks (3.1.1, 3.1.2, 3.3.2, 6.1.1,
 * 6.1.2, 6.2.1). Run against
 * `npm run build && npm start` or a Vercel URL:
 *   MAKE_SHIFT_URL=https://make-shift-chi.vercel.app npm run test:ui-selenium
 * MAKE_SHIFT_URL defaults to http://127.0.0.1:3000. Uses headless Chrome with
 * fake media devices; Selenium Manager finds or downloads Chrome and
 * chromedriver. Navigation uses desktop viewports only: below lg the tabs
 * move under the camera.
 */
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const requireFromFrontend = createRequire(
  new URL("../../frontend/package.json", import.meta.url),
);
const { Builder, By, Key, until } = requireFromFrontend("selenium-webdriver");
const chrome = requireFromFrontend("selenium-webdriver/chrome");

const base = (process.env.MAKE_SHIFT_URL || "http://127.0.0.1:3000").replace(
  /\/+$/,
  "",
);
const VIEWPORTS = [
  [1024, 768],
  [1440, 900],
  [1920, 1080],
];
const TABS = ["Calibration", "Tutorial", "About"];
// Pages that render the shared side nav; /tutorial is a full-page dialog.
const NAV_PAGES = ["/", "/?dev=1", "/calibration", "/about"];
const LAYOUT_VIEWPORTS = [[375, 812], [768, 1024], ...VIEWPORTS];
const TIMEOUT = 30_000;
const TOLERANCE_PX = 1;

// Reported without failing the run until the linked defect is fixed.
class KnownDefect extends Error {
  constructor(id, issue, cause) {
    super(`${id} (${issue}): ${cause.message.split("\n")[0]}`);
  }
}

const results = {};

async function newDriver([width, height]) {
  const options = new chrome.Options().addArguments(
    "--headless=new",
    `--window-size=${width},${height}`,
    "--use-fake-ui-for-media-stream",
    "--use-fake-device-for-media-stream",
    "--autoplay-policy=no-user-gesture-required",
    "--no-sandbox",
  );
  const driver = await new Builder()
    .forBrowser("chrome")
    .setChromeOptions(options)
    .build();
  // --window-size sets the outer window; size the viewport exactly instead.
  await driver.sendDevToolsCommand("Emulation.setDeviceMetricsOverride", {
    width,
    height,
    deviceScaleFactor: 1,
    mobile: false,
  });
  return driver;
}

async function open(driver, path) {
  await driver.get(base + path);
  await driver.wait(until.elementLocated(By.css('nav[aria-label="Main"]')), TIMEOUT);
}

function navTab(driver, label) {
  return driver.findElement(
    By.xpath(`//nav[@aria-label="Main"]/*[normalize-space(.)="${label}"]`),
  );
}

// Fully inside the viewport, page not scrolled, and the top element at its
// centre is the control itself (or, when locked, its "Calibrate first" cover).
async function visibility(driver, element, coverLabel) {
  return driver.executeScript(
    (el, cover) => {
      const r = el.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      const hitOk =
        !!hit &&
        (el.contains(hit) ||
          (cover !== null && hit.closest(`[aria-label="${cover}"]`) !== null));
      return {
        rect: [r.left, r.top, r.width, r.height].map(Math.round),
        inViewport:
          r.width > 0 &&
          r.height > 0 &&
          r.left >= 0 &&
          r.top >= 0 &&
          r.right <= window.innerWidth &&
          r.bottom <= window.innerHeight,
        scrollY: window.scrollY,
        hitOk,
      };
    },
    element,
    coverLabel ?? null,
  );
}

async function assertVisible(driver, element, name, coverLabel) {
  const v = await visibility(driver, element, coverLabel);
  assert(v.inViewport, `${name} must be inside the viewport: ${JSON.stringify(v)}`);
  assert.equal(v.scrollY, 0, `${name}: page must not be scrolled`);
  assert(v.hitOk, `${name} must not be covered: ${JSON.stringify(v)}`);
  return v.rect;
}

async function checkFirstLoadControls(viewport) {
  const driver = await newDriver(viewport);
  try {
    await open(driver, "/");
    const welcome = await driver.wait(
      until.elementLocated(By.css('[role="dialog"][aria-labelledby="welcome-title"]')),
      TIMEOUT,
    );
    await driver.findElement(By.xpath('//button[normalize-space(.)="Skip for now"]')).click();
    await driver.wait(until.stalenessOf(welcome), TIMEOUT);

    for (const label of TABS) {
      await assertVisible(driver, await navTab(driver, label), `${label} tab`);
    }
    // Uncalibrated first visit: Record shows behind its "Calibrate first" cover.
    await assertVisible(
      driver,
      await driver.findElement(By.css('button[aria-label="Start recording"]')),
      "Record control",
      "Calibrate first to play",
    );

    // Dev mode counts as calibrated, so Record itself must be on top.
    await open(driver, "/?dev=1");
    await assertVisible(
      driver,
      await driver.wait(
        until.elementLocated(By.css('button[aria-label="Start recording"]')),
        TIMEOUT,
      ),
      "Record control (dev mode)",
    );
  } finally {
    await driver.quit();
  }
}

async function checkStableTabs(viewport) {
  const driver = await newDriver(viewport);
  try {
    await open(driver, "/");
    await driver.executeScript(() => localStorage.setItem("hasVisited", "true"));
    const positions = {};
    for (const path of NAV_PAGES) {
      await open(driver, path);
      positions[path] = {};
      for (const label of TABS) {
        // Active tabs are plain divs, so only check placement, not cover.
        const v = await visibility(driver, await navTab(driver, label));
        assert(v.inViewport, `${label} tab on ${path}: ${JSON.stringify(v)}`);
        positions[path][label] = v.rect;
      }
    }
    const reference = positions["/"];
    for (const path of NAV_PAGES.slice(1)) {
      for (const label of TABS) {
        const rect = positions[path][label];
        assert(
          rect.every((value, i) => Math.abs(value - reference[label][i]) <= TOLERANCE_PX),
          `${label} tab moved on ${path}: ${rect} vs / ${reference[label]}`,
        );
      }
    }
    return reference;
  } finally {
    await driver.quit();
  }
}

async function waitForPath(driver, path, from) {
  await driver.wait(
    async () => new URL(await driver.getCurrentUrl()).pathname === path,
    TIMEOUT,
    `expected to reach ${path} from ${from}`,
  );
}

async function checkCalibrationNav(viewport) {
  const driver = await newDriver(viewport);
  try {
    await open(driver, "/");
    await driver.executeScript(() => localStorage.setItem("hasVisited", "true"));
    await open(driver, "/");
    // A slow CPU stalled this navigation behind home CV work (#260).
    await driver.sendDevToolsCommand("Emulation.setCPUThrottlingRate", { rate: 6 });
    await navTab(driver, "Calibration").click();
    await driver.wait(
      until.elementLocated(By.css('[role="dialog"][aria-labelledby="calibration-intro-title"]')),
      TIMEOUT,
    );
    await driver.findElement(By.xpath('//button[normalize-space(.)="Begin calibration"]')).click();
    await waitForPath(driver, "/calibration", "Begin calibration");
    await driver.sendDevToolsCommand("Emulation.setCPUThrottlingRate", { rate: 1 });
    const active = await navTab(driver, "Calibration");
    assert.equal(await active.getAttribute("aria-current"), "page");

    await open(driver, "/about");
    await navTab(driver, "Calibration").click();
    await waitForPath(driver, "/calibration", "the About tab");
  } finally {
    await driver.quit();
  }
}

// The printed keyboard can sit anywhere in the camera frame, so the whole
// stage counts as keyboard area. Overlays inside it are only measured.
async function checkKeyboardClear(viewport) {
  const driver = await newDriver(viewport);
  try {
    await open(driver, "/");
    await driver.executeScript(() => localStorage.setItem("hasVisited", "true"));
    await open(driver, "/?dev=1");
    await driver.wait(until.elementLocated(By.css(".ms-stage")), TIMEOUT);
    await driver.wait(
      until.elementLocated(By.css('button[aria-label="Start recording"]')),
      TIMEOUT,
    );
    await driver.wait(
      () => driver.executeScript(() => !document.querySelector(".ms-stage").innerText.includes("Starting camera")),
      TIMEOUT,
      "fake camera did not start",
    );
    const states = {};
    for (const state of ["closed", "pedal keys open"]) {
      if (state === "pedal keys open") {
        await driver.findElement(By.css('[role="group"][aria-label="Piano pedals"] button[aria-label="Pedal keys"]')).click();
        await driver.wait(
          until.elementLocated(By.css('[role="dialog"][aria-labelledby="pedal-settings-title"]')),
          TIMEOUT,
        );
      }
      states[state] = await driver.executeScript(() => {
        const stage = document.querySelector(".ms-stage").getBoundingClientRect();
        const box = (el) => {
          const r = el.getBoundingClientRect();
          return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
        };
        const visible = (el) => {
          const r = el.getBoundingClientRect();
          const style = getComputedStyle(el);
          return r.width > 0 && r.height > 0 && style.visibility !== "hidden" && style.display !== "none";
        };
        const overlaps = (r) =>
          r.left < stage.right - 0.5 && r.right > stage.left + 0.5 &&
          r.top < stage.bottom - 0.5 && r.bottom > stage.top + 0.5;
        const name = (el) =>
          (el.getAttribute("aria-label") || el.textContent || el.tagName).trim().replace(/\s+/g, " ").slice(0, 40);
        const controls = [...document.querySelectorAll(
          'button, a, input, select, summary, [role="status"], [role="alert"], details',
        )].filter((el) => visible(el) && !el.closest(".ms-stage") && !el.closest('[role="dialog"]'));
        const intruders = controls
          .filter((el) => overlaps(box(el)))
          .map((el) => `${name(el)} ${JSON.stringify(box(el), (_, v) => typeof v === "number" ? Math.round(v) : v)}`);
        const stageArea = stage.width * stage.height;
        const overlays = [...document.querySelectorAll(".ms-stage > *")]
          .filter((el) => visible(el) && !["VIDEO", "svg", "CANVAS"].includes(el.tagName) && el.textContent.trim())
          .map((el) => {
            const r = el.getBoundingClientRect();
            return `${name(el)} ${Math.round((r.width * r.height * 100) / stageArea)}%`;
          });
        // The modal pedal dialog may cover the stage but must fit the viewport.
        const dialog = document.querySelector('[role="dialog"][aria-labelledby="pedal-settings-title"]');
        let modal = null;
        if (dialog) {
          const r = dialog.getBoundingClientRect();
          modal = {
            fits: r.left >= -0.5 && r.top >= -0.5 &&
              r.right <= document.documentElement.clientWidth + 0.5 && r.bottom <= window.innerHeight + 0.5,
            sideways: dialog.scrollWidth > dialog.clientWidth + 1,
            covers: `${Math.round((Math.max(0, Math.min(r.right, stage.right) - Math.max(r.left, stage.left)) *
              Math.max(0, Math.min(r.bottom, stage.bottom) - Math.max(r.top, stage.top)) * 100) / stageArea)}%`,
          };
        }
        return {
          stage: [stage.left, stage.top, stage.width, stage.height].map(Math.round),
          checked: controls.length,
          intruders,
          overlays,
          modal,
        };
      });
    }
    for (const [state, result] of Object.entries(states)) {
      assert(result.checked > 0, `${state}: no controls found`);
      assert.deepEqual(result.intruders, [], `${state}: controls over the keyboard area`);
    }
    const { modal } = states["pedal keys open"];
    assert(modal, "pedal keys dialog missing");
    assert(modal.fits, "pedal keys dialog extends past the viewport");
    assert(!modal.sideways, "pedal keys dialog scrolls sideways");
    await driver.actions().sendKeys(Key.ESCAPE).perform();
    await driver.wait(
      async () => (await driver.findElements(By.css('[role="dialog"][aria-labelledby="pedal-settings-title"]'))).length === 0,
      TIMEOUT,
      "Escape did not close pedal keys",
    );
    return states;
  } finally {
    await driver.quit();
  }
}

// The Tutorial is the in-app documentation (6.1).
async function checkDocumentationNav(viewport) {
  const driver = await newDriver(viewport);
  try {
    await open(driver, "/");
    await driver.executeScript(() => localStorage.setItem("hasVisited", "true"));
    await open(driver, "/");
    await navTab(driver, "Tutorial").click();
    await waitForPath(driver, "/tutorial", "the main navigation");
    await driver.wait(
      until.elementLocated(By.css('[role="dialog"][aria-labelledby="tutorial-title"]')),
      TIMEOUT,
    );
  } finally {
    await driver.quit();
  }
}

// Starter-template copy means content was never written.
const UNFINISHED_TEXT = ["To get started, edit the page.tsx file", "Deploy Now"];

async function checkDocumentationContent(viewport) {
  const driver = await newDriver(viewport);
  try {
    await driver.get(base + "/tutorial");
    await driver.wait(until.elementLocated(By.css("#tutorial-title")), TIMEOUT);
    const page = await driver.executeAsyncScript((unfinished, done) => {
      const text = document.body.innerText;
      const links = [...document.querySelectorAll("a[href]")].map((a) => a.href);
      const internal = links.filter((href) => new URL(href).origin === location.origin);
      const anchors = internal
        .map((href) => new URL(href))
        .filter((url) => url.pathname === location.pathname && url.hash)
        .filter((url) => !document.getElementById(decodeURIComponent(url.hash.slice(1))))
        .map((url) => url.hash);
      Promise.all(
        [...new Set(internal)].map((href) =>
          fetch(href).then((r) => (r.ok ? null : `${href} ${r.status}`)),
        ),
      ).then((statuses) =>
        done({
          unfinished: unfinished.filter((t) => text.toLowerCase().includes(t.toLowerCase())),
          brokenInternal: statuses.filter(Boolean),
          missingAnchors: anchors,
          links: internal.length,
          brokenImages: [...document.images]
            .filter((img) => !img.complete || img.naturalWidth === 0)
            .map((img) => img.src),
          scrollWidth: document.documentElement.scrollWidth,
          viewport: document.documentElement.clientWidth,
          steps: document.querySelectorAll('[role="dialog"] ol > li').length,
        }),
      );
    }, UNFINISHED_TEXT);
    assert.deepEqual(page.unfinished, [], "unfinished content");
    assert.deepEqual(page.brokenInternal, [], "broken internal links");
    assert.deepEqual(page.missingAnchors, [], "links to missing sections");
    assert.deepEqual(page.brokenImages, [], "broken images");
    assert(page.scrollWidth <= page.viewport + 1, `scrolls sideways: ${page.scrollWidth} > ${page.viewport}`);
    assert(page.steps > 0, "no tutorial steps");
    // Pedal help links target this section.
    assert(
      await driver.executeScript(() => !!document.getElementById("pedal-recording")),
      "#pedal-recording section missing",
    );
    // Old /documentation bookmarks land on the Tutorial.
    await driver.get(base + "/documentation#pedal-recording");
    await waitForPath(driver, "/tutorial", "/documentation");
    return page;
  } finally {
    await driver.quit();
  }
}

const viewportName = ([w, h]) => `${w}x${h}`;
let failed = false;

async function record(id, key, check, describe) {
  results[id] ??= {};
  try {
    results[id][key] = `PASS: ${describe(await check())}`;
  } catch (error) {
    if (error instanceof KnownDefect) {
      results[id][key] = `KNOWN FAIL: ${error.message}`;
      return;
    }
    failed = true;
    results[id][key] = `FAIL: ${error.message.split("\n")[0]}`;
  }
}

for (const viewport of VIEWPORTS) {
  const name = viewportName(viewport);
  await record("3.1.1", name, () => checkFirstLoadControls(viewport), () =>
    "Calibration, Tutorial, About and Record visible without scrolling");
  await record("3.1.2", name, () => checkStableTabs(viewport), (tabs) =>
    `tabs fixed across ${NAV_PAGES.join(", ")}: ` +
    TABS.map((label) => `${label} ${tabs[label].join(",")}`).join("; "));
}
for (const viewport of LAYOUT_VIEWPORTS) {
  await record("3.3.2", viewportName(viewport), () => checkKeyboardClear(viewport), (states) =>
    Object.entries(states)
      .map(([state, r]) => `${state}: ${r.checked} controls clear of stage ${r.stage.join(",")}; ` +
        `in-stage overlays ${r.overlays.join(", ") || "none"}` +
        (r.modal ? `; pedal keys dialog fits the viewport, covers ${r.modal.covers} of stage` : ""))
      .join(" | "));
}
await record("6.1.1", viewportName(VIEWPORTS[1]), () => checkDocumentationNav(VIEWPORTS[1]), () =>
  "main navigation Tutorial tab opens the /tutorial documentation dialog");
await record("6.1.2", viewportName(VIEWPORTS[1]), () => checkDocumentationContent(VIEWPORTS[1]), (page) =>
  `${page.steps} steps, ${page.links} internal links and images load, #pedal-recording present, /documentation redirects, no starter content, no sideways scroll`);
await record("6.2.1", viewportName(VIEWPORTS[1]), () => checkCalibrationNav(VIEWPORTS[1]), () =>
  "home tab → intro → Begin calibration and About tab both reach /calibration");

console.log(JSON.stringify(results, null, 2));
if (failed) process.exit(1);
