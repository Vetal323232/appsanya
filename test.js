const { chromium } = require("playwright-core");
const { spawn } = require("node:child_process");
const assert = require("node:assert/strict");
const server = spawn(process.execPath, ["server.js"], {
  env: { ...process.env, LEDGER_DB: ":memory:", PORT: "43219" },
});
async function run() {
  await require("node:events").once(server.stdout, "data");
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const page = await browser.newPage({
      viewport: { width: 1340, height: 1020 },
    });
    page.setDefaultTimeout(4000);
    const url = "http://127.0.0.1:43219/";
    const open = async (p) => {
      await Promise.all([
        p.waitForResponse((r) => r.url() === url + "entries"),
        p.goto(url),
      ]);
    };
    await open(page);
    await page.screenshot({ path: "desktop.png", fullPage: true });
    await page.click("#connect");
    await page.waitForSelector("dialog[open]");
    const code = page.locator("#content img").first();
    if (await code.count()) {
      await code.evaluate((img) => img.decode());
      console.log("QR OK");
    }
    await page.click("#close");
    const mobile = await browser.newPage({
      viewport: { width: 375, height: 800 },
      isMobile: true,
    });
    await open(mobile);
    await mobile.screenshot({ path: "mobile.png", fullPage: true });
    assert(
      await mobile.evaluate(() => document.body.scrollWidth <= innerWidth),
    );
    const balance = async (p, v) =>
      p.locator("#balance").getByText(v, { exact: true }).waitFor();
    async function add(title, amount) {
      if (title) await page.fill("#title", title);
      await page.fill("#amount", amount);
      await page.click("#save");
    }
    await add("Пакеты", "10,01");
    await balance(page, "5.00");
    await balance(mobile, "5.00");
    await mobile.locator(".duo").click({ force: true });
    assert((await mobile.locator(".confetti").count()) > 0);
    await mobile.emulateMedia({ reducedMotion: "reduce" });
    await mobile.waitForSelector(".confetti", { state: "detached" });
    assert.equal(
      await mobile
        .locator(".buddy")
        .first()
        .evaluate((el) => getComputedStyle(el).animationName),
      "none",
    );
    await page.click("#payers button:last-child");
    await page.selectOption("#split", "other");
    await add("Книга", "12");
    await balance(page, "7.00");
    assert.equal(await page.textContent("#state"), "Виталик должен Сане");
    await page.click("#kinds button:last-child");
    await page.click("#payers button:first-child");
    await add(null, "7");
    await balance(page, "0.00");
    await page.selectOption("#split", "custom");
    await page.fill("#share", "4.50");
    await add("Пицца", "15");
    await balance(page, "4.50");
    await page.click(".row");
    await page.click("text=Изменить");
    await page.fill("#share", "3");
    await page.click("#save");
    await balance(page, "3.00");
    await page.click(".row");
    await page.click("text=Удалить");
    await page.click("text=Да, удалить");
    await balance(page, "0.00");
    assert.equal((await page.request.get(url + "entries")).status(), 403);
    console.log("OK");
  } finally {
    await browser.close();
  }
}
run()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => server.kill());
