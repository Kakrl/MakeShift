/* Selenium UI navigation and layout checks (3.1.1, 3.1.2, 3.3.2, 6.1.1,
 * 6.1.2, 6.2.1, TOUR-03). Run against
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
const TABS = ["Tutorial", "About"];
// Pages that render the shared side nav; /tutorial opens over Home.
const NAV_PAGES = ["/", "/?dev=1", "/about"];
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
// centre is the control itself.
async function visibility(driver, element) {
  return driver.executeScript(
    (el) => {
      const r = el.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      const hitOk = !!hit && el.contains(hit);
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
  );
}

async function assertVisible(driver, element, name) {
  const v = await visibility(driver, element);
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
    await assertVisible(
      driver,
      await driver.findElement(By.css('button[aria-label="Start recording"]')),
      "Record control",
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

// Calibration moved onto Home (#312).
async function checkCalibrationNav(viewport) {
  const driver = await newDriver(viewport);
  try {
    await open(driver, "/");
    await driver.executeScript(() => localStorage.setItem("hasVisited", "true"));
    await driver.get(base + "/calibration");
    await waitForPath(driver, "/", "/calibration");
    await driver.wait(until.elementLocated(By.css('nav[aria-label="Main"]')), TIMEOUT);
    for (const path of ["/", "/about"]) {
      if (path !== "/") await open(driver, path);
      const stale = await driver.findElements(
        By.xpath('//nav[@aria-label="Main"]/*[normalize-space(.)="Calibration"]'),
      );
      assert.equal(stale.length, 0, `${path} still shows a Calibration tab`);
    }

    await open(driver, "/");
    const scan = await driver.wait(
      until.elementLocated(By.xpath('//*[@data-tour="scan"]//button[normalize-space(.)="Scan keyboard"]')),
      TIMEOUT,
    );
    // The camera status overlay covers the stage until the camera is ready.
    await driver.wait(until.elementLocated(By.css('[data-vision-state="ready"]')), TIMEOUT);
    await assertVisible(driver, scan, "Scan keyboard");

    const trigger = await driver.findElement(By.css('button[aria-label^="Keyboard: "]'));
    await assertVisible(driver, trigger, "Keyboard popover trigger");
    await trigger.click();
    await driver.wait(async () => (await trigger.getAttribute("aria-expanded")) === "true", TIMEOUT,
      "Keyboard popover did not open");
    const panel = await driver.findElement(By.css('[role="group"][aria-label="Keyboard"]'));
    // The popover fades in from opacity 0, which Selenium reports as hidden.
    for (const id of ["keyboard-profile", "octave-count", "paper-octaves"]) {
      const field = await panel.findElement(By.id(id));
      await driver.wait(() => field.isDisplayed(), 5_000, `#${id} hidden in the Keyboard popover`);
    }
  } finally {
    await driver.quit();
  }
}

const TOUR_DIALOG = '[role="dialog"][aria-label="Tutorial"]';
const TOUR = [
  ["setup", ["print", "camera", "scan", "sound"]],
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
        until.elementLocated(By.css(TOUR_DIALOG)),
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
    // A first visit skips the menu and starts Set up.
    await openTour("/tutorial");
    await press("Next");
    await press("Next");
    await cardStill();
    assert.equal(await tour.findElement(By.css("h2")).getText(), "Scan the keyboard");
    const next = tour.findElement(By.xpath('.//button[normalize-space(.)="Next"]'));
    assert.equal(await next.isEnabled(), false, "Next must wait for the keyboard scan");

    // Dev mode skips the scan and sound waits, so every step is reachable.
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
    for (const path of ["/", "/about"]) {
      await open(driver, path);
      await navTab(driver, "Tutorial").click();
      await driver.wait(until.elementLocated(By.css(TOUR_DIALOG)), TIMEOUT,
        `Tutorial tab on ${path} did not open the tutorial`);
      await waitForPath(driver, "/", path);
    }
  } finally {
    await driver.quit();
  }
}

// Starter-template copy means content was never written.
const UNFINISHED_TEXT = ["To get started, edit the page.tsx file", "Deploy Now"];

// The card re-places and glides (320 ms) on layout changes; clicks mid-glide miss.
async function settleTour(driver) {
  await driver.wait(() => driver.executeAsyncScript((done) => {
    const card = document.querySelector(".ms-tour-card");
    const moving = () => document.getAnimations().some((a) =>
      a.playState === "running" && a.effect?.getTiming().iterations !== Infinity);
    document.fonts.ready.then(() => {
      const before = card?.getBoundingClientRect();
      setTimeout(() => {
        const after = card?.getBoundingClientRect();
        done(!moving() && before?.x === after?.x && before?.y === after?.y
          && before?.height === after?.height);
      }, 400);
    });
  }), TIMEOUT, "tutorial card did not settle");
}

async function checkDocumentationContent(viewport) {
  const driver = await newDriver(viewport);
  try {
    await open(driver, "/");
    await driver.executeScript(() => localStorage.setItem("hasVisited", "true"));
    // Old /documentation bookmarks land on the Tutorial.
    await driver.get(base + "/documentation");
    let tour = await driver.wait(until.elementLocated(By.css(TOUR_DIALOG)), TIMEOUT);
    await waitForPath(driver, "/", "/documentation");
    await settleTour(driver);
    const flowCount = (await tour.findElements(By.css("[data-flow]"))).length;
    const steps = [];
    for (let i = 0; i < flowCount; i++) {
      await (await tour.findElements(By.css("[data-flow]")))[i].click();
      await driver.wait(async () => (await tour.findElements(By.css(".ms-tour-dot"))).length > 0, TIMEOUT)
        .catch(() => {});
      steps.push((await tour.findElements(By.css(".ms-tour-dot"))).length);
      await settleTour(driver);
      // Left on a first step returns to the menu.
      await driver.actions().sendKeys(Key.ARROW_LEFT).perform();
      await driver.wait(async () => (await tour.findElements(By.css("[data-flow]"))).length > 0, TIMEOUT);
      await settleTour(driver);
    }
    await tour.findElements(By.css("[data-flow]")).then((all) => all[0].click());
    await driver.wait(until.elementLocated(By.css(".ms-tour-image")), TIMEOUT);
    const page = await driver.executeAsyncScript((unfinished, done) => {
      const dialog = document.querySelector('[role="dialog"][aria-label="Tutorial"]');
      const text = dialog.innerText;
      const images = [...dialog.querySelectorAll("img")];
      Promise.all(images.map((img) => img.decode().catch(() => null))).then(() =>
        done({
          unfinished: unfinished.filter((t) => text.toLowerCase().includes(t.toLowerCase())),
          images: images.length,
          brokenImages: images.filter((img) => !img.complete || img.naturalWidth === 0).map((img) => img.src),
          scrollWidth: document.documentElement.scrollWidth,
          viewport: document.documentElement.clientWidth,
        }),
      );
    }, UNFINISHED_TEXT);
    page.flows = flowCount;
    page.steps = steps.reduce((a, b) => a + b, 0);
    assert.equal(page.flows, 3, "tutorial menu must offer three flows");
    assert(steps.every((n) => n > 0), `a flow has no steps: ${steps}`);
    assert.deepEqual(page.unfinished, [], "unfinished content");
    assert(page.images > 0, "the print step shows no sheet picture");
    assert.deepEqual(page.brokenImages, [], "broken images");
    assert(page.scrollWidth <= page.viewport + 1, `scrolls sideways: ${page.scrollWidth} > ${page.viewport}`);
    // Pedal help in the Pedal keys dialog opens the pedal flow.
    await open(driver, "/?dev=1");
    await driver.findElement(By.css('[role="group"][aria-label="Piano pedals"] button[aria-label="Pedal keys"]')).click();
    const pedalKeys = await driver.wait(
      until.elementLocated(By.css('[role="dialog"][aria-labelledby="pedal-settings-title"]')),
      TIMEOUT,
    );
    await pedalKeys.findElement(By.xpath('.//button[normalize-space(.)="Pedal help"]')).click();
    tour = await driver.wait(until.elementLocated(By.css(TOUR_DIALOG)), TIMEOUT);
    await driver.wait(async () => (await tour.findElement(By.css("h2")).getText()) === "Use the pedals", TIMEOUT,
      "Pedal help did not open the pedal flow");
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
    "Tutorial, About and Record visible without scrolling");
  await record("3.1.2", name, () => checkStableTabs(viewport), (tabs) =>
    `tabs fixed across ${NAV_PAGES.join(", ")}: ` +
    TABS.map((label) => `${label} ${tabs[label].join(",")}`).join("; "));
}
for (const viewport of [[320, 700], ...VIEWPORTS]) {
  await record("TOUR-03", viewportName(viewport), () => checkTutorial(viewport), () =>
    "all three flows highlight their controls with the card on screen");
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
  "Tutorial tab on Home and About opens the tutorial over Home");
await record("6.1.2", viewportName(VIEWPORTS[1]), () => checkDocumentationContent(VIEWPORTS[1]), (page) =>
  `${page.flows} flows, ${page.steps} steps, sheet picture loads, /documentation opens the tutorial, Pedal help opens the pedal flow, no starter content, no sideways scroll`);
await record("6.2.1", viewportName(VIEWPORTS[1]), () => checkCalibrationNav(VIEWPORTS[1]), () =>
  "/calibration redirects to /, no Calibration tab, Scan keyboard and the Keyboard popover are reachable on Home");

console.log(JSON.stringify(results, null, 2));
if (failed) process.exit(1);
