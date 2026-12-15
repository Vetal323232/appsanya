const http = require("node:http");
const { networkInterfaces } = require("node:os");
const { randomBytes } = require("node:crypto");
const fs = require("node:fs");
const { DatabaseSync } = require("node:sqlite");
const qr = require("qrcode");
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
    ["half", "other", "custom"].includes(e.split) &&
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
const local = "127.0.0.1:" + port;
http
  .createServer(async (req, res) => {
    const path = req.url;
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
      if (path !== "/entries") return json(null, 404);
      if (req.method !== "GET") {
        let body = "";
        req.setEncoding("utf8");
        for await (const chunk of req) {
          body += chunk;
          if (body.length > 4096) return json(null, 413);
        }
        const e = JSON.parse(body);
        if (req.method === "DELETE")
          db.prepare("DELETE FROM entries WHERE id=?").run(e.id);
        else if (req.method === "POST" && valid(e)) {
          const { id, ...entry } = e;
          if (id) {
            if (
              !db
                .prepare("UPDATE entries SET value=? WHERE id=?")
                .run(JSON.stringify(entry), id).changes
            )
              return json(null, 409);
          } else
            db.prepare("INSERT INTO entries(value) VALUES(?)").run(
              JSON.stringify(entry),
            );
        } else return json(null, 400);
      }
      json(
        db
          .prepare("SELECT * FROM entries ORDER BY id DESC")
          .all()
          .map((row) => ({ ...JSON.parse(row.value), id: row.id })),
      );
    } catch (error) {
      console.error(error.message);
      json(null, 500);
    }
  })
  .listen(port, "0.0.0.0", () => console.log("http://" + local));
