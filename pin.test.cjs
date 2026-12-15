const { chromium } = require("playwright-core");
const assert = require("node:assert/strict");
(async () => {
  const b = await chromium.launch({ channel: "chrome" });
  try {
    const base = "http://127.0.0.1:8782/";
    for (const [i, letter] of ["a", "b"].entries()) {
      const p = await b.newPage({ viewport: { width: 375, height: 800 } });
      p.setDefaultTimeout(4500);
      p.on("pageerror", (e) => console.error(e.message));
      p.on("response", (r) => {
        if (r.status() >= 400)
          console.log(new URL(r.url()).pathname, r.status());
      });
      const pin = String(730482 + i);
      await p.goto(base + "#" + letter.repeat(64));
      async function enter(...codes) {
        for (const [idx, code] of codes.entries())
          await p.locator(".pinForm input").nth(idx).fill(code);
        await p.click(".pinForm button");
      }
      await p.waitForSelector(".pinForm");
      if ((await p.locator(".pinForm input").count()) === 2)
        await enter(pin, pin);
      else await enter(pin);
      await p.waitForSelector("#profile");
      await p.reload();
      await p.waitForSelector("#profile");
      assert.equal(await p.textContent("#profile b"), ["Виталик", "Саня"][i]);
      await p.click("#profile");
      await p.click("text=Выйти");
      await p.waitForSelector(".pinForm");
      await p.goto(base + "#" + letter.repeat(64));
      await p.waitForSelector(".pinForm");
      assert.equal(await p.locator(".pinForm input").count(), 1);
      await enter("000001");
      await p.waitForSelector(".pinError:not(:empty)");
      await enter(pin);
      await p.waitForSelector("#profile");
      await p.click("#profile");
      await p.click("text=Изменить PIN");
      await enter(pin, "391847", "391847");
      await p.waitForSelector(".pinForm", { state: "detached" });
      assert.equal((await p.request.get(base + "state")).status(), 200);
      console.log(i, "OK");
    }
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
