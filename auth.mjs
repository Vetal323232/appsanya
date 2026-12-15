const duration = 365 * 86400;
const encode = (s) => new TextEncoder().encode(s);
const hex = (buf) =>
  Array.from(new Uint8Array(buf), (n) => n.toString(16).padStart(2, "0")).join(
    "",
  );
const random = () => hex(crypto.getRandomValues(new Uint8Array(32)));
const hash = async (s) => hex(await crypto.subtle.digest("SHA-256", encode(s)));
async function proof(secret, id, pin) {
  const key = await crypto.subtle.importKey(
    "raw",
    encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return hex(
    await crypto.subtle.sign("HMAC", key, encode("pin-v1-" + id + "-" + pin)),
  );
}
export function setup(db) {
  db.exec(
    "CREATE TABLE IF NOT EXISTS residents(id INTEGER PRIMARY KEY,proof TEXT NOT NULL,failures INTEGER DEFAULT 0,until INTEGER DEFAULT 0)",
  );
  db.exec(
    "CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,owner INTEGER,expires INTEGER)",
  );
}
const cookie = (value, age) =>
  "__Host-flat=" +
  value +
  "; Secure; HttpOnly; SameSite=Lax; Path=/; Max-Age=" +
  age;
export async function authenticate(req, env, db) {
  const { pathname, origin } = new URL(req.url);
  const answer = (data, status = 200, setCookie) =>
    Response.json(data, {
      status,
      headers: {
        "Cache-Control": "no-store",
        ...(setCookie ? { "Set-Cookie": setCookie } : {}),
      },
    });
  const deny = (status = 403) => answer({}, status);
  if (
    req.method !== "GET" &&
    (req.method !== "POST" ||
      req.headers.get("Origin") !== origin ||
      req.headers.get("X-Flat") !== "1")
  )
    return deny();
  const token = req.headers
    .get("Cookie")
    ?.match(/(?:^|;\s*)__Host-flat=([a-f0-9]{64})(?:;|$)/)?.[1];
  const digest = token ? await hash(token) : "";
  const lookup = () =>
    db
      .exec(
        "SELECT owner FROM sessions WHERE token=? AND expires>?",
        digest,
        Date.now(),
      )
      .toArray()[0];
  if (["/state", "/push", "/faceit"].includes(pathname))
    return lookup() ? { owner: lookup().owner, digest } : deny();
  if (
    pathname !== "/auth" ||
    req.method !== "POST" ||
    Number(req.headers.get("content-length")) > 1024
  )
    return deny();
  const { action, invite, account, pin, old } = await req.json();
  const invitation =
    typeof invite === "string" && /^[0-9a-f]{64}$/.test(invite)
      ? [env.V_HASH, env.S_HASH].indexOf(await hash(invite))
      : -1;
  const resident = (id) =>
    db.exec("SELECT * FROM residents WHERE id=?", id).toArray()[0];
  const now = Date.now(),
    expires = now + duration * 1000;
  const session = lookup();
  if (action === "logout") {
    db.exec("DELETE FROM sessions WHERE token=?", digest);
    return answer({}, 200, cookie("", 0));
  }
  if (action === "status") {
    if (invitation >= 0 && !resident(invitation))
      return answer({ setup: invitation });
    if (session && (invitation < 0 || session.owner === invitation)) {
      db.exec("UPDATE sessions SET expires=? WHERE token=?", expires, digest);
      return answer({ account: session.owner }, 200, cookie(token, duration));
    }
    return answer({ suggested: invitation });
  }
  if (
    ![0, 1].includes(account) ||
    typeof pin !== "string" ||
    !/^\d{6}$/.test(pin) ||
    !env.PIN_SECRET
  )
    return deny();
  const candidate = await proof(env.PIN_SECRET, account, pin);
  const previous =
    action === "change" ? await proof(env.PIN_SECRET, account, old) : candidate;
  const fresh = random(),
    stored = await hash(fresh);
  return db.transactionSync(() => {
    const person = resident(account);
    if (action === "setup") {
      if (invitation !== account || person) return deny();
      db.exec(
        "INSERT INTO residents(id,proof) VALUES(?,?)",
        account,
        candidate,
      );
    } else {
      if (!person) return deny(409);
      if (
        action !== "login" &&
        !(action === "change" && lookup()?.owner === account)
      )
        return deny();
      if (person.until > Date.now()) return deny(429);
      if (
        !crypto.subtle.timingSafeEqual(encode(previous), encode(person.proof))
      ) {
        const failures = person.failures + 1;
        const lock = failures % 5 === 0;
        db.exec(
          "UPDATE residents SET failures=?,until=? WHERE id=?",
          failures,
          lock
            ? Date.now() + Math.min(86400000, 900000 * 2 ** (failures / 5 - 1))
            : 0,
          account,
        );
        return deny(lock ? 429 : 403);
      }
      db.exec(
        "UPDATE residents SET failures=0,until=0,proof=? WHERE id=?",
        candidate,
        account,
      );
      if (action === "change")
        db.exec("DELETE FROM sessions WHERE owner=?", account);
    }
    db.exec("DELETE FROM sessions WHERE expires<=? OR token=?", now, digest);
    db.exec("INSERT INTO sessions VALUES(?,?,?)", stored, account, expires);
    return answer({ account }, 200, cookie(fresh, duration));
  });
}
