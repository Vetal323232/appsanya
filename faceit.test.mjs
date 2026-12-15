import { faceit } from "./faceit.mjs";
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
assert.equal((await get()).status, "setup");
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
assert.equal(store.size, 0);
console.log("FACEIT access, refresh, caching, error and disconnect OK");
