import { faceit, parseElo, trackRating } from "./faceit.mjs";
import assert from "node:assert/strict";
const store = new Map();
const storage = {
  get: async (k) => store.get(k),
  put: async (k, v) =>
    typeof k === "string"
      ? store.set(k, v)
      : Object.entries(k).forEach(([n, x]) => store.set(n, x)),
  delete: async (keys) => keys.forEach((k) => store.delete(k)),
};
const token = "simulated-token-only";
let calls = 0,
  status = 200;
const api = faceit(
  storage,
  { FACEIT_STORAGE_KEY: "test", FACEIT_PROFILES: "aa,bb" },
  async (url, opts) => {
    calls++;
    assert.equal(url.origin, "https://open.faceit.com");
    assert.equal(opts.headers.Authorization, "Bearer " + token);
    return Response.json(
      {
        games: {
          cs2: {
            faceit_elo: url.searchParams.get("nickname") === "aa" ? 1532 : 1000,
            skill_level: 8,
          },
        },
      },
      { status },
    );
  },
);
const get = () => api(new Request("https://example.org/faceit"), 1);
const post = (body, actor = 0) =>
  api(
    new Request("https://example.org/faceit", {
      method: "POST",
      body: JSON.stringify(body),
    }),
    actor,
  );
await assert.rejects(post({ key: token }, 1));
assert.equal((await post({ key: token })).status, "ok");
assert.equal((await get()).players[0].elo, 1532);
assert.equal(calls, 2);
assert(!JSON.stringify(await get()).includes(token));
assert(store.get("faceitKey").blob instanceof ArrayBuffer);
store.get("faceitCache").updated = 0;
await Promise.all([get(), get()]);
assert.equal(calls, 4);
store.get("faceitCache").updated = 0;
status = 429;
assert.equal((await get()).status, "offline");
assert.equal((await get()).players[1].elo, 1000);
assert.equal(calls, 6);
await post({ remove: true });
assert(!store.has("faceitKey"));
assert.equal(parseElo("abc", "ABC: 1,648 ELO (lvl 8) · today 0W 0L").elo, 1648);
assert.throws(() => parseElo("abc", "def: 900 ELO (lvl 3)"));
assert.throws(() => parseElo("abc", "no data"));
let sample;
for (let i = 0; i < 60; i++)
  sample = trackRating({ nickname: "x", elo: 2000 - i }, sample, 1 + i);
assert.equal(sample.history.length, 40);
assert.equal(sample.peak, 2000);
assert.equal(sample.since, 1);
let elo = 1700;
let missed = false;
const publicApi = faceit(
  storage,
  { FACEIT_STORAGE_KEY: "test", FACEIT_PROFILES: "aa,bb" },
  async (url, opts) => {
    assert.equal(url.origin, "https://elotrack.eu");
    assert(!opts.headers);
    const player = url.pathname.split("/").pop();
    if (missed && player === "bb")
      return new Response("unavailable", { status: 503 });
    return new Response(player + ": " + elo + " ELO (lvl 8)");
  },
);
const pull = async () => {
  store.get("faceitCache").updated = 0;
  return publicApi(new Request("https://example.org/faceit"), 1);
};
assert.equal((await pull()).source, "elotrack");
assert.equal((await pull()).players[0].history.length, 2);
missed = true;
elo = 1660;
const partial = await pull();
assert.equal(partial.players[0].peak, 1700);
assert.equal(partial.players[0].history.at(-2).elo, 1700);
assert.equal(partial.players[1].elo, 1700);
assert(partial.players[1].stale);
console.log("FACEIT access, refresh, caching, error and disconnect OK");
