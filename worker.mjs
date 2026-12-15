import { authenticate, setup } from "./auth.mjs";
import { DurableObject } from "cloudflare:workers";
import model from "./household.js";
import valid from "./valid.js";

function sqlite(storage) {
  const exec = (query, ...args) => storage.sql.exec(query, ...args);
  return {
    exec,
    transactionSync: (fn) => storage.transactionSync(fn),
    prepare(query) {
      return {
        all: () => exec(query).toArray(),
        get: (id) => exec(query, id).toArray()[0],
        run(...args) {
          if (query.startsWith("INSERT"))
            return {
              lastInsertRowid: exec(query + " RETURNING id", ...args).one().id,
            };
          exec(query, ...args);
        },
      };
    },
  };
}
const reply = (body, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
export class House extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.db = sqlite(ctx.storage);
    this.db.exec(
      "CREATE TABLE IF NOT EXISTS entries(id INTEGER PRIMARY KEY AUTOINCREMENT,value TEXT NOT NULL)",
    );
    this.db.exec(
      "CREATE TABLE IF NOT EXISTS initialized(flag INTEGER PRIMARY KEY)",
    );
    setup(this.db);
    this.home = model.household(this.db, valid);
  }
  async fetch(request) {
    try {
      const auth = await authenticate(request, this.env, this.db);
      if (auth) return auth;
      if (request.method === "POST") {
        const body = await request.text();
        if (body.length > 65536) return reply(null, 413);
        const data = JSON.parse(body);
        this.home.commit(data);
      } else if (request.method !== "GET") return reply(null, 405);
      return reply(this.home.state());
    } catch (err) {
      return reply(null, err.status || 400);
    }
  }
}
export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    if (!["/state", "/auth"].includes(path)) return reply(null, 404);
    const obj = env.HOUSE.get(env.HOUSE.idFromName("flat"));
    return obj.fetch(request);
  },
};
