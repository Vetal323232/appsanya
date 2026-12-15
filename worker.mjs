import { authenticate, setup } from "./auth.mjs";
import { DurableObject } from "cloudflare:workers";
import model from "./household.js";
import valid from "./valid.js";
import { push } from "./push.mjs";
import { faceit } from "./faceit.mjs";

function sqlite(storage) {
  const exec = (query, ...args) => storage.sql.exec(query, ...args);
  return {
    exec,
    transactionSync: (fn) => storage.transactionSync(fn),
    prepare(query) {
      return {
        all: (...args) => exec(query, ...args).toArray(),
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
    this.push = push(this.db, this.home);
    this.ratings = faceit(ctx.storage, env);
  }
  async notify(time) {
    await this.push.notify(new Date(time));
  }
  async fetch(request) {
    try {
      const auth = await authenticate(request, this.env, this.db);
      if (auth instanceof Response) return auth;
      if (new URL(request.url).pathname === "/faceit")
        return reply(await this.ratings(request, auth.owner));
      if (new URL(request.url).pathname === "/push")
        return await this.push.handle(request, auth);
      if (request.method === "POST") {
        const body = await request.text();
        if (body.length > 65536) return reply(null, 413);
        const data = JSON.parse(body);
        this.home.commit({ ...data, actor: auth.owner });
      } else if (request.method !== "GET") return reply(null, 405);
      return reply(this.home.state(auth.owner));
    } catch (err) {
      return reply(null, err.status || 400);
    }
  }
}
export default {
  async scheduled(event, env) {
    const now = new Date(event.scheduledTime);
    const hour = now.toLocaleTimeString("en-GB", {
      timeZone: "Europe/Zurich",
      hour: "2-digit",
    });
    if (hour === "09" || hour === "19")
      await env.HOUSE.get(env.HOUSE.idFromName("flat")).notify(
        event.scheduledTime,
      );
  },
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    if (!["/state", "/auth", "/push", "/faceit"].includes(path))
      return reply(null, 404);
    const obj = env.HOUSE.get(env.HOUSE.idFromName("flat"));
    return obj.fetch(request);
  },
};
