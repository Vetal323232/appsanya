const { chromium } = require("playwright-core");
const assert = require("node:assert/strict");
(async () => {
  const b = await chromium.launch({ channel: "chrome" });
  try {
    const p = await b.newPage({ viewport: { width: 375, height: 812 } });
    p.setDefaultTimeout(4800);
    const errors = [];
    p.on("response", (r) => {
      if (r.status() >= 400) console.log(r.status());
    });
    p.on("pageerror", (e) => {
      console.log(e.message);
      errors.push(e);
    });
    await p.goto("http://127.0.0.1:8782");
    await p.fill(".pinForm input", "391847");
    await p.click(".pinForm button");
    await p.waitForSelector(".flatSide .taskLine");
    const snap = async (name) => {
      await p.waitForTimeout(450);
      await p.screenshot({ path: name + ".png" });
    };
    await p.click(".flatSide .smallButton");
    await snap("editor");
    assert(
      !(await p
        .locator(".editTask textarea")
        .evaluateAll((inputs) =>
          inputs.some((i) => i.value.includes("кухонные поверхности")),
        )),
    );
    while (
      await p
        .locator(".editTask textarea")
        .evaluateAll((inputs) => inputs.some((i) => i.value === "Полить цветы"))
    ) {
      const index = await p
        .locator(".editTask textarea")
        .evaluateAll((inputs) =>
          inputs.findIndex((i) => i.value === "Полить цветы"),
        );
      await p.locator(".editTask button").nth(index).click();
    }
    await p.click(".scheduleEdit button.flat");
    await p.fill(".editTask:last-child textarea", "Полить цветы");
    await p.selectOption(".editTask:last-child select", "0");
    await p.click(".scheduleEdit .primary");
    await p.waitForSelector(".scheduleEdit", { state: "hidden" });
    await p.waitForSelector(".taskLine:has-text('Полить цветы')");
    await p.click(".tenant.t0");
    await p.click("#content button:has-text('Уровень квартиры')");
    await p.waitForSelector(".medal");
    await snap("rewards");
    await p.click("#close");
    await p.click(".spot.lounge");
    await p.fill("#content input[name=title]", "Ужин");
    await p.click("#content form button");
    await p.click("#content button:has-text('Участники и дата')");
    await p.click(".guestNames .editTask:first-child button");
    await p.fill("input[name=people]", "Игорь");
    await p.click("#content form button.primary");
    await p.waitForSelector("#content select[name=by]");
    await p.fill("#content input[name=title]", "Пицца");
    await p.fill("#content input[name=cost]", "10.01");
    await p.selectOption("#content select[name=by]", "2");
    await p.click("#content form button");
    await p.waitForSelector(".settlements");
    assert.match(await p.textContent(".settlements"), /Игорь · 3.34 CHF/);
    await p.locator(".settlements").scrollIntoViewIfNeeded();
    await snap("guest");
    await p.click("#close");
    await p.locator(".apartment").scrollIntoViewIfNeeded();
    await snap("apartment");
    assert.deepEqual(errors, []);
    console.log("OK");
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
