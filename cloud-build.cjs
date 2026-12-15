const fs = require("node:fs");
const crypto = require("node:crypto");
const dir = ".cloud-local";
fs.mkdirSync(dir, { recursive: true });
const file = dir + "/keys.json";
if (!fs.existsSync(file))
  fs.writeFileSync(
    file,
    JSON.stringify(
      Array.from({ length: 3 }, () => crypto.randomBytes(32).toString("hex")),
    ),
    { mode: 0o600 },
  );
const hashes = require("./" + file).map((k) =>
  crypto.createHash("sha256").update(k).digest("hex"),
);
const secret = crypto
  .createHmac("sha256", require("./" + file)[2])
  .update("flat-pin-v1")
  .digest("hex");
const faceitFile = dir + "/faceit.json";
const faceit = fs.existsSync(faceitFile)
  ? {
      FACEIT_PROFILES: JSON.parse(fs.readFileSync(faceitFile, "utf8")).join(
        ",",
      ),
      FACEIT_STORAGE_KEY: crypto
        .createHmac("sha256", require("./" + file)[2])
        .update("faceit-storage-v1")
        .digest("hex"),
    }
  : {};
fs.writeFileSync(
  dir + "/hashes.json",
  JSON.stringify({
    V_HASH: hashes[0],
    S_HASH: hashes[1],
    PIN_SECRET: secret,
    ...faceit,
  }),
);
const target = "cloud-assets/";
fs.mkdirSync(target, { recursive: true });
for (const file of fs.readdirSync("public"))
  if (/\.(js|css|html|svg)$/.test(file))
    fs.copyFileSync("public/" + file, target + file);
for (const family of ["manrope", "unbounded"])
  for (const lang of ["latin", "cyrillic"]) {
    fs.copyFileSync(
      "node_modules/@fontsource-variable/" +
        family +
        "/files/" +
        family +
        "-" +
        lang +
        "-wght-normal.woff2",
      target +
        (family === "manrope"
          ? lang
          : lang === "latin"
            ? "display"
            : "display-ru") +
        ".woff2",
    );
  }
fs.writeFileSync(
  target + "_headers",
  "/*\n  Content-Security-Policy: default-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'\n  Referrer-Policy: no-referrer\n  X-Content-Type-Options: nosniff\n  Cache-Control: no-cache\n",
);
fs.writeFileSync(
  target + "manifest.webmanifest",
  JSON.stringify({
    name: "На двоих",
    short_name: "На двоих",
    start_url: "/",
    display: "standalone",
    background_color: "#101011",
    theme_color: "#101011",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  }),
);
fs.writeFileSync(
  target + "icon.svg",
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="20" fill="#101011"/><circle cx="50" cy="50" r="40" fill="#c2ff45"/><path d="M50 10a40 40 0 0 1 0 80Z" fill="#b69aff"/><path d="M33 37v7m34-7v7M31 58q19 24 38 0" fill="none" stroke="#101011" stroke-width="7" stroke-linecap="round"/></svg>',
);
fs.writeFileSync(
  target + "index.html",
  fs
    .readFileSync("public/index.html", "utf8")
    .replace(
      "</head>",
      '<meta name="theme-color" content="#101011"><meta name="apple-mobile-web-app-capable" content="yes"><link rel="apple-touch-icon" href="/icon180.png"><link rel="manifest" href="/manifest.webmanifest"><link rel="stylesheet" href="/online.css"><script defer src="/online.js"></script></head>',
    ),
);
fs.copyFileSync("online.css", target + "online.css");
require("./icons.cjs");
fs.copyFileSync("online.js", target + "online.js");
