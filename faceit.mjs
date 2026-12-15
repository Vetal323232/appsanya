const encoder = new TextEncoder();
const interval = 5 * 60_000;
// Public !elo endpoint published at https://elotrack.eu/obs-widget.
// Only the two server-configured nicknames are ever sent to this service.
export function parseElo(nickname, text) {
  const result = text
    .trim()
    .match(/^([\w-]+):\s*([\d,]+)\s+ELO\s*\(lvl\s+(\d+)\)/i);
  if (
    !result ||
    result[1].toLowerCase() !== nickname.toLowerCase() ||
    !/^\d{1,5}$|^\d{1,2},\d{3}$/.test(result[2])
  )
    throw Error("offline");
  const elo = Number(result[2].replace(",", "")),
    level = Number(result[3]);
  if (!elo || level < 1 || level > 10) throw Error("offline");
  return { nickname, elo, level };
}
async function publicRating(nickname, request) {
  const res = await request(
    new URL(
      "https://elotrack.eu/chat/" + encodeURIComponent(nickname) + "?lang=en",
    ),
    { redirect: "manual", signal: AbortSignal.timeout(4500) },
  );
  if (!res.ok) throw Error("offline");
  return parseElo(nickname, await res.text());
}
export function trackRating(player, previous, at) {
  const last = previous?.nickname === player.nickname ? previous : null;
  if (!player.elo)
    return last?.elo ? { ...last, status: player.status, stale: true } : player;
  const history = last?.history?.slice() || [];
  if (last?.elo && last.updated && !history.length)
    history.push({ elo: last.elo, at: last.updated });
  if (history.at(-1)?.elo !== player.elo) history.push({ elo: player.elo, at });
  return {
    ...player,
    updated: at,
    history: history.slice(-40),
    peak: Math.max(last?.peak || last?.elo || 0, player.elo),
    since: last?.since || history[0].at,
  };
}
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
    redirect: "manual",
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
  let pending,
    revision = 0,
    lastTry = 0;
  const load = (token) =>
    Promise.all(names.map((name) => getRating(name, token, request)));
  return async (req, owner) => {
    if (!secret || names.length !== 2) return { status: "disabled" };
    const stored = await storage.get("faceitKey");
    const existing = await storage.get("faceitCache");
    const cached = existing?.players?.every((p, i) => p.nickname === names[i])
      ? existing
      : null;
    const previous = (i) => cached?.players?.[i];
    const success = (players, source) => {
      const updated = Date.now();
      return {
        status: "ok",
        source,
        updated,
        players: players.map((p, i) => trackRating(p, previous(i), updated)),
      };
    };
    if (req.method === "POST") {
      if (owner !== 0 || Number(req.headers.get("content-length")) > 1024)
        throw Object.assign(Error(), { status: 400 });
      const data = await req.json();
      const current = ++revision;
      pending = null;
      if (data.remove === true) {
        await storage.delete(["faceitKey"]);
        return { status: "removed" };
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
        const result = success(players, "faceit");
        await storage.put({ faceitKey: key, faceitCache: result });
        return result;
      } catch (e) {
        return { status: e.message === "invalid" ? "invalid" : "offline" };
      }
    }
    const source = stored ? "faceit" : "elotrack";
    if (
      cached &&
      cached.source === source &&
      Date.now() - (cached.retryAt ?? cached.updated) <
        (cached.retryAt ? 120_000 : interval)
    )
      return cached;
    if (!pending) {
      const current = revision;
      pending = (async () => {
        let data;
        try {
          if (stored) {
            const players = await load(await unseal(secret, stored));
            data = success(players, source);
          } else {
            const results = await Promise.allSettled(
              names.map((n) => publicRating(n, request)),
            );
            const at = Date.now();
            const failed = results.filter(
              (r) => r.status === "rejected",
            ).length;
            data = {
              source,
              status: failed ? "offline" : "ok",
              updated: failed ? cached?.updated : at,
              ...(failed ? { retryAt: at } : {}),
              players: results.map((r, i) =>
                r.status === "fulfilled"
                  ? trackRating(r.value, previous(i), at)
                  : { ...(previous(i) || { nickname: names[i] }), stale: true },
              ),
            };
          }
        } catch (e) {
          data = {
            source,
            players: names.map((nickname, i) => ({
              ...previous(i),
              nickname,
              stale: true,
            })),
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
