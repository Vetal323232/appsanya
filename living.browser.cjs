const { chromium } = require("playwright-core");
const assert = require("node:assert/strict");
(async () => {
  const b = await chromium.launch({ channel: "chrome" });
  try {
    const p = await b.newPage({ viewport: { width: 375, height: 812 } });
    p.on("pageerror", (e) => console.log("Page error", e.message));
    p.on("response", (r) => {
      if (r.status() >= 400) console.log(r.url(), r.status());
    });
    p.setDefaultTimeout(5000);
    await p.goto("http://127.0.0.1:8782/");
    await p.fill(".pinForm input", "391847");
    await p.click(".pinForm button");
    await p.waitForSelector(".flatSide .taskLine");
    await p.click(".flatSide .taskLine");
    await p.waitForSelector(".flatSide .complete");
    await p.click(".quickFlat button:nth-child(2)");
    await p.selectOption("#content select", "1");
    await p.waitForSelector("details");
    await p.screenshot({ path: "dates.png" });
    await p.click("#close");
    await p.click(".quickFlat button:nth-child(3)");
    await p.click(".rule button");
    await p.waitForSelector(".rule .primary");
    await p.click("#close");
    await p.click(".quickFlat button:nth-child(4)");
    await p.fill("#content input[name=title]", "Друзья");
    await p.click("#content form button");
    await p.waitForSelector("#content .taskLine");
    await p.fill("#content input[name=title]", "Пицца");
    await p.fill("#content input[name=cost]", "50.20");
    await p.click("#content form button");
    await p.waitForSelector("#content h3:has-text('50.20')");
    await p.click("#close");
    await p.click(".flatSide button:has-text('Напоминания')");
    await p.waitForSelector("#content button:has-text('Включить уведомления')");
    await p.click("#close");
    await p.click(".flatSide button:has-text('График')");
    await p.waitForSelector("#flatWork .flatGrid");
    await p.screenshot({ path: "duty.png" });
    await p.click("#flatWork button[aria-label='Следующая неделя']");
    await p.click(".shiftSummary .flat");
    await p.click("#content button:has-text('Предложить замену')");
    await p.waitForSelector("#flatWork button:has-text('Отозвать запрос')");
    assert(await p.evaluate(() => document.body.scrollWidth <= innerWidth));
    console.log("Living flows OK");
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
