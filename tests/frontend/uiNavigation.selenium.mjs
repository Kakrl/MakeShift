/* Selenium UI navigation checks (3.1.1, 3.1.2, 6.2.1, TOUR-03). Run against
 * `npm run build && npm start` or a Vercel URL:
 *   MAKE_SHIFT_URL=https://make-shift-chi.vercel.app npm run test:ui-selenium
 * MAKE_SHIFT_URL defaults to http://127.0.0.1:3000. Uses headless Chrome with
 * fake media devices; Selenium Manager finds or downloads Chrome and
 * chromedriver. Desktop viewports only: below lg the tabs move under the
 * camera.
 */
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const requireFromFrontend = createRequire(
  new URL("../../frontend/package.json", import.meta.url),
);
const { Builder, By, until } = requireFromFrontend("selenium-webdriver");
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
// Pages that render the shared side nav; /tutorial opens over Home.
const NAV_PAGES = ["/", "/?dev=1", "/calibration", "/about"];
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
    await driver.findElement(By.xpath('//button[normalize-space(.)="Skip"]')).click();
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

const TOUR = [
  ["setup", ["print", "camera", "calibration", "sound"]],
  ["record", ["record", "stop", "recordings"]],
  ["pedals", ["pedals", "pedal-keys", "camera"]],
];

async function checkTutorial(viewport) {
  const driver = await newDriver(viewport);
  try {
    let tour;
    const openTour = async (path) => {
      await driver.get(base + path);
      tour = await driver.wait(
        until.elementLocated(By.css('[role="dialog"][aria-label="Tutorial"]')),
        TIMEOUT,
      );
    };
    const press = async (label) => {
      await cardStill();
      await tour.findElement(By.xpath(`.//button[normalize-space(.)="${label}"]`)).click();
    };
    // The card glides between steps; click only once it stops.
    const cardStill = async () => {
      let cardAt;
      await driver.wait(async () => {
        const previous = cardAt;
        cardAt = JSON.stringify(await tour.findElement(By.css(".ms-tour-card")).getRect());
        await driver.sleep(50);
        return cardAt === previous;
      }, TIMEOUT);
    };
    await openTour("/tutorial");
    await cardStill();
    await tour.findElement(By.css('[data-flow="setup"]')).click();
    await press("Next");
    await press("Next");
    await cardStill();
    const next = tour.findElement(By.xpath('.//button[normalize-space(.)="Next"]'));
    assert.equal(await next.isEnabled(), false, "Next must wait for calibration");

    // Dev mode counts as calibrated, so every step is reachable.
    await openTour("/?dev=1&tutorial=1");
    for (const [flow, targets] of TOUR) {
      await cardStill();
      await tour.findElement(By.css(`[data-flow="${flow}"]`)).click();
      for (const [i, target] of targets.entries()) {
        const layout = () =>
          driver.executeScript((name) => {
            const box = (selector) => {
              const r = document.querySelector(selector).getBoundingClientRect();
              return { l: r.left, t: r.top, r: r.right, b: r.bottom };
            };
            return {
              target: box(`[data-tour="${name}"]`),
              spot: box(".ms-tour-spot"),
              card: box(".ms-tour-card"),
              width: document.documentElement.clientWidth,
              height: window.innerHeight,
            };
          }, target);
        // The highlight glides for 320 ms, so wait for it to settle.
        const matches = ({ target: a, spot: s }) =>
          [a.l - s.l, a.t - s.t, s.r - a.r, s.b - a.b].every((gap) => Math.abs(gap - 6) <= TOLERANCE_PX);
        let seen;
        const settled = async () => {
          const next = await layout();
          const still = JSON.stringify(next) === JSON.stringify(seen);
          seen = next;
          return still && matches(next);
        };
        await driver.wait(settled, TIMEOUT).catch(() => {
          throw new Error(`${flow}/${target} highlight misses its control: ${JSON.stringify(seen)}`);
        });
        const { target: a, card: c, width, height } = seen;
        const detail = `${flow}/${target}: ${JSON.stringify(seen)}`;
        assert(c.l >= 0 && c.t >= 0 && c.r <= width && c.b <= height, `card off screen, ${detail}`);
        if (target !== "camera") {
          assert(a.l >= 0 && a.t >= 0 && a.r <= width && a.b <= height, `control off screen, ${detail}`);
          assert(c.r <= a.l || c.l >= a.r || c.b <= a.t || c.t >= a.b, `card covers control, ${detail}`);
        }
        if (i < targets.length - 1) await press("Next");
      }
      if (flow !== TOUR.at(-1)[0]) for (let i = 0; i < targets.length; i++) await press("Back");
    }
    await press("Done");
    await driver.wait(until.stalenessOf(tour), TIMEOUT);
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
for (const viewport of [[320, 700], ...VIEWPORTS]) {
  await record("TOUR-03", viewportName(viewport), () => checkTutorial(viewport), () =>
    "all three flows highlight their controls with the card on screen");
}
await record("6.2.1", viewportName(VIEWPORTS[1]), () => checkCalibrationNav(VIEWPORTS[1]), () =>
  "home tab → intro → Begin calibration and About tab both reach /calibration");

console.log(JSON.stringify(results, null, 2));
if (failed) process.exit(1);
