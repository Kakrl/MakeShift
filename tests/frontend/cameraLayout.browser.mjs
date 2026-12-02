/* Production layout regression for #156. Run after npm run build && npm start.
 * Measures the home camera feed with getBoundingClientRect at desktop and
 * mobile viewports, in the default state and with the audio error alert
 * shown. Record and Stop must sit below the feed and above the fold. On lg
 * the feed must match the calibration camera and about content boxes.
 * The error is seeded through Home's LiveSession; the lookup is guarded so a
 * session change fails this test explicitly.
 * Uses Playwright's bundled Chromium unless LAYOUT_BROWSER_CHANNEL is set.
 */
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(new URL("../../frontend/package.json", import.meta.url));
const { chromium } = require("playwright");

const VIEWPORTS = [
  { width: 1024, height: 768 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 },
  { width: 2560, height: 1080 },
  { width: 390, height: 844 },
];
const STATES = ["default", "audio-error"];
const LG = 1024; // Tailwind lg breakpoint
const TOLERANCE = 1; // px, for subpixel rounding

const browser = await chromium.launch({
  channel: process.env.LAYOUT_BROWSER_CHANNEL || undefined,
  headless: true,
  args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"],
});

async function seed(page, state) {
  if (state !== "audio-error") return;
  await page.evaluate(() => {
    const button = document.querySelector('button[aria-label="Start recording"]');
    const key = Object.keys(button).find((name) => name.startsWith("__reactFiber$"));
    for (let fiber = button[key]; fiber; fiber = fiber.return) {
      // Home's first hook holds its LiveSession.
      const session = fiber.memoizedState?.memoizedState;
      if (typeof session?.prepare === "function" &&
          typeof session?.emit === "function" && "audioIssue" in session) {
        // Same fields a failed LiveSession.prepare() sets.
        session.state = "error";
        session.audioIssue = "audio-error";
        session.emit();
        return;
      }
    }
    throw new Error("Audio-error fixture no longer matches Home's LiveSession");
  });
  // Uncalibrated copy outranks audio copy; the error state still raises the alert.
  await page.locator('p[role="alert"]').first().waitFor();
}

const within = (inner, outer) =>
  inner.left >= outer.left - TOLERANCE && inner.top >= outer.top - TOLERANCE &&
  inner.right <= outer.right + TOLERANCE && inner.bottom <= outer.bottom + TOLERANCE;

// Size of the 16:9 box on another page that shares Home's layout.
async function referenceBox(viewport, path, selector) {
  const page = await browser.newPage({ viewport });
  await page.goto(new URL(path, process.env.MAKE_SHIFT_URL || "http://127.0.0.1:3000").href);
  const box = await page.locator(selector).first().boundingBox();
  await page.close();
  assert(box, `${path}: reference box not found`);
  return box;
}

const sameSize = (a, b) =>
  Math.abs(a.width - b.width) <= TOLERANCE && Math.abs(a.height - b.height) <= TOLERANCE;

const results = [];
try {
  for (const viewport of VIEWPORTS) {
    const references = viewport.width >= LG ? {
      calibration: await referenceBox(viewport, "/calibration", "video >> xpath=.."),
      about: await referenceBox(viewport, "/about", "h1 >> xpath=../.."),
    } : {};
    for (const state of STATES) {
      const page = await browser.newPage({ viewport });
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.goto(process.env.MAKE_SHIFT_URL || "http://127.0.0.1:3000");
      await page.getByRole("button", { name: "Start recording", exact: true }).waitFor();
      await seed(page, state);
      const box = await page.evaluate(() => {
        const rect = (el) => {
          if (!el) return null;
          const { left, top, right, bottom, width, height } = el.getBoundingClientRect();
          return { left, top, right, bottom, width, height };
        };
        const feed = document.querySelector("video").parentElement;
        return {
          feed: rect(feed),
          wrapper: rect(feed.parentElement),
          status: rect(feed.querySelector('[role="status"]')),
          // Session status line above the feed (role="alert" on error).
          banner: rect([...document.querySelectorAll('p[role="status"], p[role="alert"]')]
            .find((el) => !feed.contains(el))),
          record: rect(document.querySelector('button[aria-label="Start recording"]')),
          stop: rect(document.querySelector('button[aria-label="Stop recording"]')),
        };
      });
      const label = `${viewport.width}x${viewport.height} ${state}`;
      const { feed, wrapper, status, banner, record, stop } = box;
      const ratio = feed.width / feed.height;
      assert(Math.abs(ratio - 16 / 9) < 0.01, `${label}: feed ratio ${ratio}`);
      assert(within(feed, wrapper), `${label}: feed overflows its wrapper`);
      assert(feed.right <= viewport.width + TOLERANCE, `${label}: feed wider than viewport`);
      for (const [name, reference] of Object.entries(references)) {
        assert(sameSize(feed, reference), `${label}: feed ${Math.round(feed.width)}x` +
          `${Math.round(feed.height)} differs from ${name} ${Math.round(reference.width)}x` +
          `${Math.round(reference.height)}`);
      }
      if (status) assert(within(status, feed), `${label}: status message clipped`);
      assert(banner, `${label}: session status line missing`);
      assert(banner.bottom <= feed.top + TOLERANCE, `${label}: status line overlaps feed`);
      assert(within(banner, { left: 0, top: 0, right: viewport.width, bottom: viewport.height }),
        `${label}: status line outside viewport`);
      for (const [name, control] of Object.entries({ record, stop })) {
        assert(control, `${label}: ${name} control missing`);
        assert(control.top >= feed.bottom - TOLERANCE, `${label}: ${name} control not below feed`);
        assert(control.bottom <= viewport.height + TOLERANCE, `${label}: ${name} control below the fold`);
      }
      assert.deepEqual(errors, [], `${label}: page errors`);
      results.push(`${label}: ${Math.round(feed.width)}x${Math.round(feed.height)}`);
      await page.close();
    }
  }
  console.log(results.join("\n"));
  console.log(`PASS: camera feed 16:9, contained and sized like calibration/about in ${results.length} layouts (${await browser.version()})`);
} finally {
  await browser.close();
}
