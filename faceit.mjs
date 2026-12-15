const encoder = new TextEncoder();
const interval = 5 * 60_000;
async function storageKey(secret) {
  const raw = await crypto.subtle.digest("SHA-256", encoder.encode(secret));
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, [
    "encrypt",
    "decrypt",
  ]);
}
async function seal(secret, token) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const blob = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    await storageKey(secret),
    encoder.encode(token),
  );
  return { iv, blob };
}
async function unseal(secret, { iv, blob }) {
  return new TextDecoder().decode(
    await crypto.subtle.decrypt(
      { name: "AES-GCM", iv },
      await storageKey(secret),
      blob,
    ),
  );
}
async function getRating(nickname, token, request) {
  const url = new URL("https://open.faceit.com/data/v4/players");
  url.searchParams.set("nickname", nickname);
  const res = await request(url, {
    headers: { Authorization: "Bearer " + token },
    redirect: "error",
    signal: AbortSignal.timeout(4500),
  });
  if (res.status === 404) return { nickname, status: "missing" };
  if (!res.ok)
    throw Error([401, 403].includes(res.status) ? "invalid" : "offline");
  const body = await res.json();
  const game = body.games?.cs2;
  const elo = game?.faceit_elo,
    level = game?.skill_level;
  if (
    !Number.isInteger(elo) ||
    elo <= 0 ||
    !Number.isInteger(level) ||
    level < 1 ||
    level > 10
  )
    return { nickname, status: "unrated" };
  return { nickname, elo, level };
}
export function faceit(storage, env, request = fetch) {
  const secret = env.FACEIT_STORAGE_KEY;
  const names = String(env.FACEIT_PROFILES || "")
    .split(",")
    .filter((n) => /^[a-z0-9_-]{1,32}$/i.test(n));
  const empty = names.map((nickname) => ({ nickname }));
  let pending,
    revision = 0,
    lastTry = 0;
  const load = (token) =>
    Promise.all(names.map((name) => getRating(name, token, request)));
  return async (req, owner) => {
    if (!secret || names.length !== 2) return { status: "disabled" };
    const stored = await storage.get("faceitKey");
    const cached = await storage.get("faceitCache");
    if (req.method === "POST") {
      if (owner !== 0 || Number(req.headers.get("content-length")) > 1024)
        throw Object.assign(Error(), { status: 400 });
      const data = await req.json();
      const current = ++revision;
      pending = null;
      if (data.remove === true) {
        await storage.delete(["faceitKey", "faceitCache"]);
        return { status: "setup", players: empty };
      }
      if (typeof data.key !== "string" || !/^\S{12,256}$/.test(data.key))
        return { status: "invalid" };
      if (Date.now() - lastTry < 3000) return { status: "retry" };
      lastTry = Date.now();
      try {
        const players = await load(data.key);
        if (players.every((p) => p.status === "missing"))
          return { status: "missing" };
        const key = await seal(secret, data.key);
        if (current !== revision) return { status: "retry" };
        const result = { status: "ok", players, updated: Date.now() };
        await storage.put({ faceitKey: key, faceitCache: result });
        return result;
      } catch (e) {
        return { status: e.message === "invalid" ? "invalid" : "offline" };
      }
    }
    if (!stored) return { status: "setup", players: empty };
    if (
      cached &&
      Date.now() - (cached.retryAt ?? cached.updated) <
        (cached.retryAt ? 60_000 : interval)
    )
      return cached;
    if (!pending) {
      const current = revision;
      pending = (async () => {
        let data;
        try {
          const players = await load(await unseal(secret, stored));
          data = { status: "ok", players, updated: Date.now() };
        } catch (e) {
          data = {
            players: cached?.players || empty,
            updated: cached?.updated,
            retryAt: Date.now(),
            status: e.message === "invalid" ? "invalid" : "offline",
          };
        }
        if (current === revision) await storage.put("faceitCache", data);
        return data;
      })().finally(() => {
        if (revision === current) pending = null;
      });
    }
    return pending;
  };
}
