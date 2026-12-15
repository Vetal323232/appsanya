// Fresh local database provisioned by pin.test.cjs
const { chromium } = require("playwright-core");
const assert = require("node:assert/strict");
const F = require("./public/flat.js");
(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  const errors = [];
  try {
    const pages = [];
    for (const i of [0, 1]) {
      const p = await browser.newPage({
        viewport: { width: 375, height: 812 },
      });
      p.setDefaultTimeout(6500);
      p.on("pageerror", (e) => {
        errors.push(e.message);
        console.log(e.message);
      });
      await p.goto("http://127.0.0.1:8782/");
      assert.equal(
        (await p.request.get("http://127.0.0.1:8782/faceit")).status(),
        403,
      );
      await p.click(".loginPane button[data-id='" + i + "']");
      await p.fill(".pinForm input", "391847");
      await p.click(".pinForm button");
      await p.waitForSelector(".rating");
      assert.equal(await p.locator(".rating").count(), 2);
      if (!i) {
        await p.click(".ratingSetup");
        await p.waitForSelector("#content input[type=password]");
        await p.click("#close");
        await p.route("**/faceit", (r) =>
          r.fulfill({
            json: {
              status: "ok",
              updated: Date.now(),
              players: [
                { nickname: "demo_a", elo: 1830, level: 9 },
                { nickname: "demo_b", elo: 2200, level: 10 },
              ],
            },
          }),
        );
        await p.reload();
        await p.waitForSelector(".rating progress");
        await p.locator("#ratings").scrollIntoViewIfNeeded();
        await p.waitForTimeout(400);
        await p.screenshot({ path: "faceit-test.png" });
      }
      await p.click("#pages button[data-page=chore]");
      await p.waitForSelector(".shiftSummary .flat");
      pages.push(p);
    }
    const n = F.week(F.seed(), F.local()).lead;
    const a = pages[n],
      b = pages[1 - n];
    await b.click(".shiftSummary .flat");
    await b.click("#content .primary");
    await b.waitForSelector(".shiftSummary .chips");
    await a.reload();
    await a.click(".shiftSummary .chips .flat");
    await a.waitForSelector(".shiftSummary:has-text('Замена принята')");
    await b.reload();
    for (const done of [1, 2]) {
      await b
        .locator(
          "#flatWork .taskLine:enabled:not(.complete):has-text('Дежурство')",
        )
        .first()
        .click();
      await b.waitForFunction(
        (n) =>
          document.querySelectorAll("#flatWork .taskLine:enabled.complete")
            .length === n,
        done,
      );
    }
    await a.reload();
    await a.waitForSelector(".shiftStats:has-text('1 смену')");
    await a.click("#flatWork [aria-label='Следующая неделя']");
    await a.waitForSelector(".shiftSummary:has-text('дежурит в счёт долга')");
    await a.click(".shiftStats");
    await a.waitForSelector(".dutyStat");
    await a.waitForTimeout(500);
    await a.screenshot({ path: "shift-test.png" });
    assert.deepEqual(errors, []);
    console.log(
      "Two profiles, transfer, duty credit, future schedule and mock ratings OK",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
