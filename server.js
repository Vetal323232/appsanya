const http = require("node:http");
const { networkInterfaces } = require("node:os");
const { randomBytes } = require("node:crypto");
const fs = require("node:fs");
const { DatabaseSync } = require("node:sqlite");
const qr = require("qrcode");
const receiptShare = require("./public/split");
process.chdir(__dirname);
const db = new DatabaseSync(process.env.LEDGER_DB || "ledger.sqlite");
db.exec(
  "CREATE TABLE IF NOT EXISTS entries(id INTEGER PRIMARY KEY AUTOINCREMENT, value TEXT); CREATE TABLE IF NOT EXISTS config(key TEXT PRIMARY KEY)",
);
db.prepare(
  "INSERT INTO config SELECT ? WHERE NOT EXISTS(SELECT 1 FROM config)",
).run(randomBytes(24).toString("hex"));
const key = db.prepare("SELECT key FROM config").get().key;
const port = Number(process.env.PORT || 3210);
const assets = {
  "/": "index.html",
  "/app.js": "app.js",
  "/split.js": "split.js",
  "/home.js": "home.js",
  "/home.css": "home.css",
  "/buy.svg": "buy.svg",
  "/chore.svg": "chore.svg",
  "/bill.svg": "bill.svg",
  "/event.svg": "event.svg",
  "/style.css": "style.css",
  "/display.woff2":
    "../node_modules/@fontsource-variable/unbounded/files/unbounded-latin-wght-normal.woff2",
  "/display-ru.woff2":
    "../node_modules/@fontsource-variable/unbounded/files/unbounded-cyrillic-wght-normal.woff2",
  "/receipt.svg": "receipt.svg",
  "/v.svg": "v.svg",
  "/s.svg": "s.svg",
};
for (const lang of ["latin", "cyrillic"])
  assets["/" + lang + ".woff2"] =
    "../node_modules/@fontsource-variable/manrope/files/manrope-" +
    lang +
    "-wght-normal.woff2";
const types = {
  html: "text/html; charset=utf-8",
  css: "text/css",
  js: "text/javascript",
  svg: "image/svg+xml",
  woff2: "font/woff2",
};
function valid(e) {
  return (
    ["expense", "payment"].includes(e.kind) &&
    [0, 1].includes(e.payer) &&
    typeof e.title === "string" &&
    e.title.trim() &&
    e.title.length <= 100 &&
    Number.isInteger(e.amount) &&
    e.amount > 0 &&
    e.amount <= 99999999 &&
    ["half", "other", "custom", "receipt"].includes(e.split) &&
    (e.split !== "receipt" ||
      (e.kind === "expense" &&
        receiptShare(e.amount, e.payer, e.lines) === e.share)) &&
    Number.isInteger(e.share) &&
    e.share >= 0 &&
    e.share <= e.amount &&
    (e.kind === "payment" || e.split === "other"
      ? e.share === e.amount
      : e.split === "half"
        ? e.share === Math.floor(e.amount / 2)
        : true) &&
    /^\d{4}-\d\d-\d\d$/.test(e.date) &&
    Number.isFinite(Date.parse(e.date))
  );
}
const home = require("./household.js").household(db, valid);
const local = "127.0.0.1:" + port;
http
  .createServer(async (req, res) => {
    const path = req.url.split("?")[0];
    const json = (data, status = 200) => {
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(data));
    };
    res.setHeader("Cache-Control", "no-store");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; img-src 'self' data:; frame-ancestors 'none'",
    );
    try {
      if (Object.hasOwn(assets, path)) {
        const file = assets[path];
        res.setHeader("Content-Type", types[file.split(".").pop()]);
        return res.end(fs.readFileSync("public/" + file));
      }
      if (
        path === "/key" &&
        req.socket.remoteAddress === "127.0.0.1" &&
        req.headers.host === local &&
        req.headers["x-local"] === "1"
      )
        return json(key);
      if (req.headers.authorization !== "Bearer " + key) return json(null, 403);
      if (path === "/share") {
        const addresses = Object.values(networkInterfaces())
          .flat()
          .filter(
            (i) =>
              !i.internal &&
              /^((192\.168|172\.(1[6-9]|2\d|3[01]))\.|10\.)/.test(i.address),
          );
        return json(
          await Promise.all(
            addresses.map(async (i) => {
              const url = "http://" + i.address + ":" + port + "/#" + key;
              return { url, image: await qr.toDataURL(url, { width: 260 }) };
            }),
          ),
        );
      }
      if (path === "/entries" && req.method === "GET")
        return json(home.state().entries);
      if (path !== "/state") return json(null, 404);
      if (req.method === "POST") {
        let body = "";
        req.setEncoding("utf8");
        for await (const chunk of req) {
          body += chunk;
          if (body.length > 65536) return json(null, 413);
        }
        home.commit(JSON.parse(body));
      } else if (req.method !== "GET") return json(null, 405);
      json(home.state());
    } catch (error) {
      if (error.status) return json(null, error.status);
      if (error instanceof SyntaxError || error instanceof TypeError)
        return json(null, 400);
      console.error(error.message);
      json(null, 500);
    }
  })
  .listen(port, "0.0.0.0", () => console.log("http://" + local));
