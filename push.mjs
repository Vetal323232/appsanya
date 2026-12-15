import Flat from "./public/flat.js";
const encode = (t) => new TextEncoder().encode(t);
const b64 = (data) =>
  btoa(String.fromCharCode(...new Uint8Array(data)))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
const jwtPart = (json) => b64(encode(JSON.stringify(json)));
export function notification(state, owner, now) {
  const date = Flat.local(now);
  const hour = Number(
    now.toLocaleTimeString("en-GB", {
      timeZone: "Europe/Zurich",
      hour: "2-digit",
    }),
  );
  if (hour === 19) {
    const trash = Flat.schedule.filter(
      (i) => i.k <= 1 && i.date === Flat.add(date, 1),
    );
    return trash.length
      ? "Завтра вывоз · " +
          trash.map((i) => i.title).join(", ") +
          ". Уже можно выставить."
      : "";
  }
  if (hour !== 9) return "";
  const planned = state.items.filter(
    (i) =>
      !i.done &&
      (i.owner === owner || i.owner === 2) &&
      ["chore", "event", "bill"].includes(i.type) &&
      (i.date === date || (i.type === "bill" && i.date === Flat.add(date, 1))),
  );
  const jobs = Flat.week(state.flat, date).entries.filter(
    (t) => !t.done && t.owner === owner && t.date === date,
  );
  const guests = state.flat.guests.filter(
    (g) => !g.archived && g.date === date,
  );
  const list = [
    ...jobs.map((t) => t.title),
    ...planned.map((i) => (i.date === date ? i.title : "Завтра · " + i.title)),
    ...guests.map((g) => "Гости · " + g.title),
  ];
  return (
    list.slice(0, 3).join(" · ") +
    (list.length > 3 ? " и ещё " + (list.length - 3) : "")
  );
}
function allowed(endpoint) {
  const u = new URL(endpoint);
  return (
    u.protocol === "https:" &&
    !u.port &&
    !u.username &&
    !u.password &&
    ([
      "fcm.googleapis.com",
      "updates.push.services.mozilla.com",
      "web.push.apple.com",
    ].includes(u.hostname) ||
      u.hostname.endsWith(".push.apple.com") ||
      u.hostname.endsWith(".notify.windows.com"))
  );
}
export function push(db, home) {
  const sql = db.exec;
  sql(
    "CREATE TABLE IF NOT EXISTS subscriptions(endpoint TEXT PRIMARY KEY,token TEXT,message TEXT,last TEXT)",
  );
  sql(
    "CREATE TABLE IF NOT EXISTS vapid(id INTEGER PRIMARY KEY,private TEXT,public TEXT)",
  );
  async function keys() {
    const get = () => sql("SELECT * FROM vapid WHERE id=1").toArray()[0];
    if (get()) return get();
    const pair = await crypto.subtle.generateKey(
      { name: "ECDSA", namedCurve: "P-256" },
      true,
      ["sign", "verify"],
    );
    sql(
      "INSERT OR IGNORE INTO vapid VALUES(1,?,?)",
      JSON.stringify(await crypto.subtle.exportKey("jwk", pair.privateKey)),
      b64(await crypto.subtle.exportKey("raw", pair.publicKey)),
    );
    return get();
  }
  async function deliver(endpoint, message, stamp) {
    if (!allowed(endpoint)) return false;
    const key = await keys();
    const signer = await crypto.subtle.importKey(
      "jwk",
      JSON.parse(key.private),
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["sign"],
    );
    const data =
      jwtPart({ typ: "JWT", alg: "ES256" }) +
      "." +
      jwtPart({
        aud: new URL(endpoint).origin,
        exp: Math.floor(Date.now() / 1000) + 3600,
        sub: "https://na-dvoih-appsanya.appsanya.workers.dev/",
      });
    const sig = b64(
      await crypto.subtle.sign(
        { name: "ECDSA", hash: "SHA-256" },
        signer,
        encode(data),
      ),
    );
    sql(
      "UPDATE subscriptions SET message=? WHERE endpoint=?",
      message,
      endpoint,
    );
    const r = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: "vapid t=" + data + "." + sig + ", k=" + key.public,
        TTL: "3600",
      },
      redirect: "error",
      body: new Uint8Array(0),
    });
    if (r.status === 404 || r.status === 410)
      sql("DELETE FROM subscriptions WHERE endpoint=?", endpoint);
    if (r.ok && stamp)
      sql("UPDATE subscriptions SET last=? WHERE endpoint=?", stamp, endpoint);
    return r.ok;
  }
  async function notify(now) {
    sql(
      "DELETE FROM subscriptions WHERE token NOT IN (SELECT token FROM sessions WHERE expires>?)",
      Date.now(),
    );
    const rows = sql(
      "SELECT endpoint,owner,last FROM subscriptions JOIN sessions USING(token)",
    ).toArray();
    if (!rows.length) return;
    const stamp = now.toISOString().slice(0, 13);
    const state = home.state();
    for (const r of rows) {
      const msg = notification(state, r.owner, now);
      if (msg && stamp !== r.last) await deliver(r.endpoint, msg, stamp);
    }
  }
  async function handle(req, { digest }) {
    const current = () =>
      sql(
        "SELECT endpoint,message FROM subscriptions WHERE token=?",
        digest,
      ).toArray();
    if (req.method === "GET")
      return Response.json(
        {
          key: (await keys()).public,
          active: current().map((i) => i.endpoint),
          message: current()[0]?.message,
        },
        { headers: { "Cache-Control": "no-store" } },
      );
    const { endpoint, remove, test } = await req.json();
    if (
      typeof endpoint !== "string" ||
      endpoint.length > 2048 ||
      !allowed(endpoint)
    )
      return Response.json({}, { status: 400 });
    if (remove)
      sql(
        "DELETE FROM subscriptions WHERE endpoint=? AND token=?",
        endpoint,
        digest,
      );
    else if (test) {
      if (
        !current().some((i) => i.endpoint === endpoint) ||
        !(await deliver(endpoint, "Проверка прошла. Напоминания включены."))
      )
        return Response.json({}, { status: 400 });
    } else
      db.transactionSync(() => {
        sql("DELETE FROM subscriptions WHERE token=?", digest);
        sql(
          "INSERT OR REPLACE INTO subscriptions(endpoint,token) VALUES(?,?)",
          endpoint,
          digest,
        );
      });
    return Response.json({ ok: true });
  }
  return { handle, notify };
}
