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
      const fixture = () =>
        p.route("**/faceit", (r) =>
          r.fulfill({
            json: {
              status: "ok",
              source: "elotrack",
              updated: Date.now(),
              players: [
                {
                  nickname: "demo_a",
                  elo: 1830,
                  level: 9,
                  peak: 1851,
                  since: Date.now() - 86400000,
                  history: [1851, 1810, 1830].map((elo, i) => ({
                    elo,
                    at: Date.now() - (2 - i) * 43200000,
                  })),
                },
                {
                  nickname: "demo_b",
                  elo: 2200,
                  level: 10,
                  peak: 2200,
                  since: Date.now(),
                  history: [{ elo: 2200, at: Date.now() }],
                },
              ],
            },
          }),
        );
      if (!process.env.CHECK_LIVE_ELO) await fixture();
      await p.click(".loginPane button[data-id='" + i + "']");
      await p.fill(".pinForm input", "391847");
      await p.click(".pinForm button");
      await p.waitForSelector(".rating");
      assert.equal(await p.locator(".rating").count(), 2);
      if (process.env.CHECK_LIVE_ELO) {
        console.log(await p.locator(".score").allTextContents());
        assert.equal(await p.locator(".rating progress").count(), 2);
        await fixture();
        await p.reload();
      }
      if (!i) {
        await p.click(".ratingSetup");
        await p.click(".eloOptions summary");
        await p.waitForSelector("#content input[type=password]");
        await p.click("#close");
        await p.waitForSelector(".rating progress");
        await p.locator("#ratings").scrollIntoViewIfNeeded();
        await p.waitForTimeout(400);
        await p.screenshot({ path: "faceit-test.png" });
        await p.locator(".rating").first().click();
        await p.waitForSelector(".eloChart");
        assert.match(await p.innerText("#content"), /1851 Elo/);
        assert.equal(await p.innerText(".eloLog .eloUp"), "+20");
        await p.waitForTimeout(700);
        await p.screenshot({ path: "elo-test.png" });
        await p.click("#close");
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
    await a.click("#close");
    await a.click("#pages button[data-page=home]");
    await a.click(".newsOpen");
    await a.waitForSelector(".updateRow:has-text('Дежурство завершено')");
    await a.click("#content .flat");
    await a.locator(".newsOpen").waitFor({ state: "detached" });
    await a.reload();
    await a.waitForSelector(".rating");
    assert.equal(await a.locator(".newsOpen").count(), 0);
    await b.click("#pages button[data-page=money]");
    await b.click("#newEntry");
    await b.fill("#title", "Салфетки");
    await b.fill("#amount", "9.80");
    await b.click("#save");
    await b.waitForSelector("#save", { state: "hidden" });
    await a.reload();
    await a.click(".newsOpen");
    await a.waitForSelector(".updateRow:has-text('Салфетки')");
    await a.waitForTimeout(400);
    await a.screenshot({ path: "news-test.png" });
    await a.click(".updateRow");
    await a.waitForSelector("dialog:has-text('Салфетки')");
    await b.click("#pages button[data-page=home]");
    await b.click(".newsOpen");
    assert.doesNotMatch(await b.innerText("#content"), /Салфетки/);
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
