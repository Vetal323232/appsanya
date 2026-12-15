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
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on("pageerror", (e) => {
      console.log("Page error", e);
      errors.push(e.message);
    });
    const waitUI = async (p) => {
      await p.evaluate(() => document.fonts.ready);
      await p.waitForTimeout(800);
    };
    const url = "http://127.0.0.1:43219/";
    const open = async (p) => {
      await Promise.all([
        p.waitForResponse((r) => r.url() === url + "state"),
        p.goto(url),
      ]);
    };
    await open(page);
    await waitUI(page);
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
    await waitUI(mobile);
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
    await page.click('#pages button[data-page="money"]');
    await page.click("#newEntry");
    await page.fill("#title", "Пакеты 10,01 CHF");
    await page.click("#takePrice");
    assert.equal(await page.inputValue("#title"), "Пакеты");
    assert.equal(await page.inputValue("#amount"), "10.01");
    assert.match(
      await page.textContent("#projected"),
      /Саня должен Виталику 5\.00 CHF/,
    );
    await page.click("#save");
    await balance(page, "5.00");
    await balance(mobile, "5.00");
    await mobile.click("#newEntry");
    await mobile.fill("#title", "Бумага 12 шт.");
    assert(await mobile.isHidden("#takePrice"));
    await mobile.fill("#amount", "24,90");
    await mobile.fill("#title", "Бумага 12");
    assert(await mobile.isHidden("#takePrice"));
    await waitUI(mobile);
    await mobile.screenshot({ path: "expense-small.png" });
    await mobile.click("#cancel");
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
    await page.click("#newEntry");
    await page.click("#payers button:last-child");
    await page.selectOption("#split", "other");
    await add("Книга", "12");
    await balance(page, "7.00");
    assert.equal(await page.textContent("#state"), "Виталик должен Сане");
    await page.click("#explain");
    assert.match(await page.textContent(".balanceTotals"), /5\.00 CHF/);
    assert.match(await page.textContent(".balanceTotals"), /12\.00 CHF/);
    await page.click("#close");
    await page.click("#settle");
    await page.click("#payers button:first-child");
    assert.match(await page.textContent("#projected"), /Вы в расчёте/);
    await add(null, "7");
    await balance(page, "0.00");
    await page.click("#newEntry");
    await page.selectOption("#split", "custom");
    await page.fill("#share", "4.50");
    await add("Пицца", "15");
    await balance(page, "4.50");
    await page.click(".row");
    await page.click("#content button:has-text('Изменить')");
    await page.fill("#share", "3");
    assert.match(
      await page.textContent("#projected"),
      /Саня должен Виталику 3\.00 CHF/,
    );
    await page.click("#save");
    await balance(page, "3.00");
    await page.click(".row");
    await page.click("text=Удалить");
    await page.click("text=Да, удалить");
    await balance(page, "0.00");
    assert.equal((await page.request.get(url + "entries")).status(), 403);
    const go = (pageName) =>
      page.click('#pages [data-page="' + pageName + '"]');
    const submit = async (fields = {}) => {
      for (const [key, value] of Object.entries(fields)) {
        const loc = page.locator('#content [name="' + key + '"]');
        if (typeof value === "boolean") await loc.setChecked(value);
        else if ((await loc.evaluate((el) => el.tagName)) === "SELECT")
          await loc.selectOption(value);
        else await loc.fill(value);
      }
      await page.click("#content .primary");
      await page.waitForSelector("#modal", { state: "hidden" });
    };
    const wait = (selector) => page.waitForSelector(selector);
    const snap = async (name) => {
      await waitUI(page);
      await page.screenshot({ path: name + ".png", fullPage: true });
    };
    await go("home");
    await page.click("#profile");
    await page.click("#content button:has-text('Саня')");
    await page.click("#board .tool");
    await submit({
      title: "Гости в субботу",
      detail: "Придут к 19:00",
      pinned: true,
    });
    await wait("#board .note");
    await page.click(".tile.buy .addTile");
    await submit({ title: "Молоко", quantity: "1 л" });
    await page.click(".tile.buy .tileLink");
    await wait("#workList .item");
    await page.reload();
    await wait("#workList .item");
    await page.click("#workList .tick");
    await wait(".basket");
    await page.click("#workList .basket .primary");
    await page.fill("#amount", "12.40");
    await page.click("#save");
    await wait("#past .item");
    await go("money");
    await balance(page, "6.20");
    assert.equal(await page.textContent("#state"), "Виталик должен Сане");
    await page.click("#budget .flat");
    await submit({ amount: "1200" });
    await wait("#budget progress");
    await page.click("#bills .tool");
    await submit({
      title: "Интернет",
      amount: "48",
      category: "Коммунальные",
      owner: "0",
    });
    await page.click("#bills .pay");
    await page.click("#save");
    await balance(page, "17.80");
    await wait("#bills summary");
    assert.equal(await page.locator("#bills>.item").count(), 1);
    await snap("money");
    await page.fill("#query", "Интернет");
    assert.equal(await page.locator("#list .row").count(), 1);
    const [csv] = await Promise.all([
      page.waitForEvent("download"),
      page.click("#csv"),
    ]);
    assert.match(csv.suggestedFilename(), /csv$/);
    await go("chore");
    await page.click("#mast button");
    await submit({
      title: "Вынести мусор",
      repeat: "week",
      rotate: true,
      owner: "1",
    });
    await page.click("#workList .tick");
    await page.click("#content button:has-text('Саня')");
    await wait("#workList .item:has-text('Виталик')");
    await wait("#past .item:has-text('Саня')");
    await snap("chores");
    await go("event");
    await wait("#tools .calendar");
    await page.click("#mast button");
    await submit({ title: "Кино", time: "19:00" });
    await page.click("#extraTools .tool");
    await submit({ title: "Сырники", detail: "Творог\nСахар\nСахар\nЯйца" });
    const [ics] = await Promise.all([
      page.waitForEvent("download"),
      page.click("#workList .top .tool"),
    ]);
    assert.match(ics.suggestedFilename(), /ics$/);
    await snap("plans");
    await page.click("#extraTools button:has-text('Сырники')");
    await page.click("#content button:has-text('Ингредиенты')");
    await submit();
    await go("buy");
    assert.equal(await page.locator("#workList .item").count(), 3);
    await page.click("#tools .tool");
    await submit({ title: "Кефир", quantity: "2 шт." });
    await snap("shopping");
    await go("home");
    await wait(".nowList .item");
    await page.click(".homeSetup");
    await page.click(".homeSettings button:has-text('Только главное')");
    await page.click(".homeSettings .primary");
    await page.reload();
    await wait(".nowList .item");
    assert(await page.isHidden(".apartment"));
    assert(await page.isVisible(".flatSide"));
    assert(await page.isHidden("#board"));
    await page.click("#profile");
    await page.click("#content button:has-text('Виталик')");
    assert(await page.isVisible(".apartment"));
    await page.click("#profile");
    await page.click("#content button:has-text('Саня')");
    assert(await page.isHidden(".apartment"));
    await page.click(".homeSetup");
    await page.click(".homeSettings button:has-text('Показать всё')");
    await page.click(".homeSettings .primary");
    await wait("#board .note");
    await snap("active");
    await page.setViewportSize({ width: 360, height: 750 });
    await page.click("#explain");
    await waitUI(page);
    await page.screenshot({ path: "explain-small.png" });
    await page.click("#content button:has-text('Вся история')");
    await page.fill("#query", "нет такой операции");
    await page.click(".empty button");
    assert.equal(await page.inputValue("#query"), "");
    await wait("#list .row");
    for (const tab of ["home", "event", "chore", "buy", "money"]) {
      await go(tab);
      assert(
        await page.evaluate(() => document.body.scrollWidth <= innerWidth),
        tab + " overflow",
      );
      await snap("phone-" + tab);
    }
    await page.click("#newEntry");
    await page.fill("#title", "Смешанный чек");
    await page.fill("#amount", "30.01");
    await page.selectOption("#split", "receipt");
    await page.fill(".line input:first-child", "Мыло");
    await page.fill(".line input:nth-child(2)", "31");
    await page.selectOption(".line select", "0");
    await page.click("#save");
    assert(await page.isVisible("#expense"));
    await page.fill(".line input:nth-child(2)", "6");
    await page.click("#addLine");
    await page.fill(".line:last-child input:first-child", "Чай");
    await page.fill(".line:last-child input:nth-child(2)", "2");
    await page.selectOption(".line:last-child select", "1");
    assert.match(
      await page.textContent("#preview"),
      /Саня — 13.01 CHF · Виталик — 17.00 CHF/,
    );
    await snap("check");
    await page.click("#save");
    await balance(page, "0.80");
    await page.click("#list .row:has-text('Смешанный')");
    await page.click("#content button:has-text('Изменить')");
    assert.equal(await page.locator(".line").count(), 2);
    await page.click("#cancel");
    assert.deepEqual(errors, []);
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
