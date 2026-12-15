const categories = [
  "Продукты",
  "Для дома",
  "Жильё",
  "Коммунальные",
  "Кафе",
  "Досуг",
  "Транспорт",
  "Другое",
];
const types = [
  "buy",
  "chore",
  "bill",
  "event",
  "meal",
  "note",
  "budget",
  "stock",
];
const repeats = ["none", "day", "week", "fortnight", "month"];
const dateOK = (v) =>
  typeof v === "string" &&
  /^\d{4}-\d\d-\d\d$/.test(v) &&
  Number.isFinite(Date.parse(v)) &&
  new Date(v).toISOString().slice(0, 10) === v;
const textOK = (value, max = 100) =>
  typeof value === "string" && value.trim() && value.length <= max;
const amountOK = (value) =>
  Number.isInteger(value) && value > 0 && value <= 99999999;

function check(ok, status = 400) {
  if (!ok)
    throw Object.assign(new Error("Invalid household change"), { status });
}

function cleanItem(item, old) {
  const {
    type,
    title,
    owner,
    date,
    repeat,
    rotate,
    amount,
    detail,
    time,
    pinned,
    quantity,
    category,
  } = item;
  check(types.includes(type) && textOK(title) && (!old || old.type === type));
  const out = { type, title: title.trim(), owner, detail: detail || "" };
  check(
    [0, 1, 2].includes(owner) &&
      (out.detail === "" || textOK(out.detail, 1500)),
  );
  if (["bill", "chore", "meal", "event", "stock", "budget"].includes(type)) {
    check(dateOK(date));
    out.date = date;
  }
  if (["chore", "bill"].includes(type)) {
    check(repeats.includes(repeat));
    out.repeat = repeat;
    out.anchor = old?.date === date ? old.anchor : Number(date.slice(-2));
    out.rotate =
      type === "chore" && !!rotate && owner !== 2 && repeat !== "none";
  }
  if (type === "budget" || type === "bill") {
    check(amountOK(amount));
    out.amount = amount;
  }
  if (type === "bill") {
    check(categories.includes(category));
    out.category = category;
  }
  if (type === "note") out.pinned = !!pinned;
  if (type === "event" || type === "meal") {
    check(!time || /^([01]\d|2[0-3]):[0-5]\d$/.test(time));
    out.time = time || "";
  }
  if (type === "buy" || type === "stock") {
    check(!quantity || textOK(quantity, 40));
    out.quantity = quantity || "";
    if (type === "buy") out.checked = !!item.checked;
  }
  return out;
}

function nextDate(item, done) {
  const next = new Date(item.date);
  if (item.repeat === "month") {
    if (item.type === "chore" && item.date < done.slice(0, 7) + "-01") {
      // Jump to the month before completion, even for very old chores.
      next.setTime(Date.parse(done.slice(0, 7) + "-01"));
      next.setUTCMonth(next.getUTCMonth() - 1);
    }
    next.setUTCDate(1);
    next.setUTCMonth(next.getUTCMonth() + 1);
    const last = new Date(next);
    last.setUTCMonth(last.getUTCMonth() + 1, 0);
    next.setUTCDate(Math.min(item.anchor, last.getUTCDate()));
  } else {
    const interval = { day: 1, week: 7, fortnight: 14 }[item.repeat];
    // Skip missed chores, but keep unpaid billing periods.
    const days =
      item.type === "chore"
        ? (Date.parse(done) - next.getTime()) / 86400000
        : 0;
    next.setUTCDate(
      next.getUTCDate() +
        interval * Math.max(1, Math.floor(days / interval) + 1),
    );
  }
  const date = next.toISOString().slice(0, 10);
  check(dateOK(date));
  if (item.type === "chore" && date <= done)
    return nextDate({ ...item, date }, done);
  return date;
}

function household(db, validEntry) {
  const feed = require("./activity").activity(db);
  const flat = require("./living").living(db);
  db.exec(
    "CREATE TABLE IF NOT EXISTS items(id INTEGER PRIMARY KEY AUTOINCREMENT,value TEXT NOT NULL)",
  );
  function unpack(row) {
    return { rev: 1, ...JSON.parse(row.value), id: row.id };
  }
  const all = (table) =>
    db
      .prepare("SELECT * FROM " + table + " ORDER BY id DESC")
      .all()
      .map(unpack);
  const state = (owner) => ({
    entries: all("entries"),
    items: all("items"),
    flat: flat.read(),
    ...([0, 1].includes(owner) ? { news: feed.list(owner) } : {}),
  });
  function find(table, ref) {
    check(Number.isSafeInteger(ref.id));
    const row = db
      .prepare("SELECT * FROM " + table + " WHERE id=?")
      .get(ref.id);
    const obj = row && unpack(row);
    check(obj && obj.rev === ref.rev, 409);
    return obj;
  }
  function store(table, value, old) {
    const data = JSON.stringify({ ...value, rev: (old?.rev || 0) + 1 });
    if (old) {
      db.prepare("UPDATE " + table + " SET value=? WHERE id=?").run(
        data,
        old.id,
      );
      return old.id;
    }
    return db.prepare("INSERT INTO " + table + "(value) VALUES(?)").run(data)
      .lastInsertRowid;
  }
  function finish(item, by, done, entryId) {
    check(!item.done && [0, 1].includes(by) && dateOK(done));
    if (item.repeat && item.repeat !== "none") {
      const { id, rev, ...copy } = item;
      copy.date = nextDate(item, done);
      if (copy.rotate) copy.owner = 1 - by;
      store("items", copy);
    }
    const { id, rev, ...record } = item;
    store("items", { ...record, done, by, entryId }, item);
  }
  function change({ action, data, links = [], by, done }) {
    check(data && typeof data === "object");
    const isEntry = action === "entry" || action === "deleteEntry";
    const table = isEntry ? "entries" : "items";
    const old = data.id == null ? null : find(table, data);
    if (action === "deleteEntry" || action === "deleteItem") {
      check(old);
      db.prepare("DELETE FROM " + table + " WHERE id=?").run(old.id);
      return { item: old, old };
    }
    if (action === "item") {
      check(!old?.done);
      const item = cleanItem(data, old);
      if (item.type === "budget") {
        check(
          !all("items").some(
            (i) =>
              i.type === "budget" && i.date === item.date && i.id !== old?.id,
          ),
          409,
        );
      }
      const id = store("items", item, old);
      return { item: { ...item, id }, old };
    }
    if (action === "finish") {
      check(
        old && ["buy", "meal", "event", "stock", "chore"].includes(old.type),
      );
      finish(old, by, done);
      return { item: old, old };
    }
    if (action === "entry") {
      check(
        validEntry(data) &&
          dateOK(data.date) &&
          categories.includes(data.category),
      );
      check(Array.isArray(links) && links.length <= 300);
      const { kind, title, amount, payer, share, split, date, category } = data;
      const sources = links.map((link) => find("items", link));
      if (sources.length) {
        check(!old && kind === "expense");
        check(new Set(sources.map((i) => i.id)).size === sources.length);
        check(
          sources.every(
            (i) =>
              !i.done &&
              ((i.type === "buy" && i.checked) ||
                (i.type === "bill" && sources.length === 1)),
          ),
          409,
        );
      }
      const contents =
        old?.contents ||
        sources.map((i) => [i.title, i.quantity].filter(Boolean).join(" · "));
      const lines =
        split === "receipt"
          ? data.lines.map(({ title, owner, amount }) => ({
              title,
              owner,
              amount,
            }))
          : undefined;
      const entryId = store(
        "entries",
        {
          kind,
          title,
          amount,
          payer,
          share,
          split,
          date,
          category,
          contents,
          lines,
        },
        old,
      );
      for (const item of sources) finish(item, payer, date, entryId);
      return { item: { id: entryId, kind, title, amount, date }, old };
    }
    check(false);
  }
  function apply(command) {
    if (command.action === "flat") {
      const before = command.op === "tick" ? flat.read() : null;
      flat.save(command);
      return { before, flat: flat.read() };
    }
    if (command.action === "batch") {
      check(
        Array.isArray(command.data) &&
          command.data.length > 0 &&
          command.data.length <= 300,
      );
      const titles = [];
      for (const item of command.data) {
        check(["item", "finish"].includes(item.action));
        titles.push(change(item).item.title);
      }
      return { titles };
    } else return change(command);
  }
  function commit(command) {
    const write = () => {
      const actor = command.actor;
      if (command.action === "readUpdates") {
        check(
          [0, 1].includes(actor) &&
            Number.isSafeInteger(command.through) &&
            command.through > 0,
        );
        return feed.read(actor, command.through);
      }
      const result = apply(command);
      if ([0, 1].includes(actor)) feed.add(command, result);
    };
    if (db.transactionSync) return db.transactionSync(write);
    db.exec("BEGIN IMMEDIATE");
    try {
      write();
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }
  return { state, commit };
}
module.exports = { household, nextDate };
