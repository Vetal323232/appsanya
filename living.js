const F = require("./public/flat");
function check(value, status = 400) {
  if (!value) throw Object.assign(Error("Invalid change"), { status });
}
function validDate(d) {
  return (
    /^20\d\d-\d\d-\d\d$/.test(d) && isFinite(Date.parse(d)) && F.add(d, 0) === d
  );
}
function change(f, { op, data: d, rev }, actor, today = F.local()) {
  check(rev === f.rev, 409);
  check([0, 1].includes(actor));
  const text = (s) => typeof s === "string" && s.trim() && s.length <= 150;
  if (op === "template") {
    const id = F.monday(today);
    check(d.id === id && Array.isArray(d.tasks) && d.tasks.length <= 32);
    const before = F.template(f, id),
      seen = new Set();
    const updated = d.tasks.map(({ i, title, role }) => {
      check(text(title) && ["lead", "bath", "0", "1"].includes(role));
      if (i == null) {
        i = f.nextTask ?? 6;
        f.nextTask = i + 1;
      } else check(before.some((t) => t.i === i));
      check(!seen.has(i));
      seen.add(i);
      return { i, title: title.trim(), role };
    });
    const w = f.weeks[id];
    if (w)
      for (const t of before)
        if (w.done[t.i] != null) {
          w.saved ??= {};
          w.saved[t.i] ??= t;
        }
    f.templates ??= {};
    f.templates[id] = updated;
  } else if (op === "rule") {
    check(text(d.title) && f.rules.length < 100);
    f.rules.push({ title: d.title.trim(), votes: actor ? [0, 1] : [1, 0] });
  } else if (op === "vote") {
    check(
      Number.isInteger(d.index) &&
        f.rules[d.index] &&
        [-1, 0, 1].includes(d.vote),
    );
    f.rules[d.index].votes[actor] = d.vote;
  } else if (op === "guest") {
    check(
      text(d.title) &&
        validDate(d.date) &&
        Number.isInteger(d.count) &&
        d.count >= 1 &&
        d.count <= 99,
    );
    f.guests.push({
      id: f.rev,
      title: d.title,
      date: d.date,
      count: d.count,
      done: [],
      expenses: [],
    });
  } else if (op.startsWith("guest")) {
    const g = f.guests.find((g) => g.id === d.id);
    check(g);
    check(!g.archived || op === "guestArchive");
    if (op === "guestEdit") {
      check(
        text(d.title) &&
          validDate(d.date) &&
          Array.isArray(d.people) &&
          d.people.length >= 1 &&
          d.people.length <= 99,
      );
      const labels = d.people.map((p) => {
        check(text(p?.name) && p.name.length <= 40);
        return p.name.trim();
      });
      check(
        new Set(["виталик", "саня", ...labels.map((p) => p.toLowerCase())])
          .size ===
          labels.length + 2,
      );
      const positions = new Map([
        [0, 0],
        [1, 1],
      ]);
      d.people.forEach(({ index }, i) => {
        if (index === null) return;
        check(
          Number.isInteger(index) &&
            index >= 2 &&
            index < g.count + 2 &&
            !positions.has(index),
        );
        positions.set(index, i + 2);
      });
      check(g.expenses.every((e) => positions.has(e.by)));
      for (const e of g.expenses) e.by = positions.get(e.by);
      g.people = labels;
      g.count = g.people.length;
      g.date = d.date;
      g.title = d.title.trim();
    } else if (op === "guestTick") {
      check(Number.isInteger(d.i) && d.i >= 0 && d.i < 5);
      g.done[d.i] = g.done[d.i] == null ? actor : null;
    } else if (op === "guestCost") {
      check(
        text(d.title) &&
          Number.isInteger(d.amount) &&
          d.amount > 0 &&
          d.amount <= 99999999 &&
          g.expenses.length < 100,
      );
      const by = d.by ?? actor;
      check(Number.isInteger(by) && by >= 0 && by < g.count + 2);
      g.expenses.push({ title: d.title, amount: d.amount, by, author: actor });
    } else if (op === "guestRemoveCost") {
      const e = g.expenses[d.i];
      check(Number.isInteger(d.i) && e && (e.author ?? e.by) === actor);
      g.expenses.splice(d.i, 1);
    } else if (op === "guestArchive") {
      g.archived = !g.archived;
    } else check(false);
  } else {
    check(validDate(d.id) && d.id === F.monday(d.id) && d.id >= F.start);
    const wk = F.week(f, d.id, today);
    const w = (f.weeks[d.id] ??= { done: {}, away: [false, false], days: {} });
    const shared = wk.entries.filter((t) => t.role === "lead");
    const started = shared.some((t) => t.done);
    const clearRequest = () => {
      delete w.pending;
      delete w.pendingLead;
    };
    if (op === "tick") {
      const task = wk.entries.find((t) => t.i === d.i);
      check(task && task.owner === actor && d.id <= today);
      if (task.role === "lead") {
        clearRequest();
        if (!task.done) {
          w.duty ??= {
            by: actor,
            credit: actor !== wk.scheduled && !w.away.some(Boolean),
          };
          w.duty.closed = shared.every((t) => t.done || t.i === d.i);
        } else if (!shared.some((t) => t.done && t.i !== d.i)) delete w.duty;
        else if (w.duty) w.duty.closed = false;
      }
      if (task.done) {
        delete w.done[d.i];
        if (w.saved) delete w.saved[d.i];
      } else {
        w.done[d.i] = actor;
        w.saved ??= {};
        w.saved[d.i] = { i: d.i, title: task.title, role: task.role };
      }
    } else if (op === "day") {
      check(Number.isInteger(d.day) && d.day >= 0 && d.day <= 6);
      w.days[actor] = d.day;
    } else if (op === "away") {
      check(
        d.id >= F.monday(today) &&
          (!started || w.duty?.closed || actor !== wk.lead),
      );
      w.away[actor] = !w.away[actor];
      clearRequest();
    } else if (op === "swap") {
      check(
        d.id >= F.monday(today) &&
          shared.length &&
          !started &&
          w.pending == null &&
          !w.away.some(Boolean),
      );
      check(d.lead == null || d.lead === wk.lead, 409);
      w.pending = actor;
      w.pendingLead = 1 - wk.lead;
    } else if (op === "reply") {
      check(w.pending != null);
      if (d.accept) {
        check(w.pending !== actor);
        check(
          !started &&
            shared.length &&
            !w.away.some(Boolean) &&
            d.id >= F.monday(today),
        );
        const target = w.pendingLead ?? 1 - wk.lead;
        w.swapped = target !== wk.scheduled;
        w.deferred = !w.swapped;
      }
      clearRequest();
    } else check(false);
  }
  f.rev++;
}
function living(db) {
  db.exec(
    "CREATE TABLE IF NOT EXISTS living(id INTEGER PRIMARY KEY,value TEXT NOT NULL)",
  );
  const read = () => {
    const row = db.prepare("SELECT value FROM living WHERE id=?").get(1);
    return row ? JSON.parse(row.value) : F.seed();
  };
  function save(cmd) {
    const state = read();
    change(state, cmd, cmd.actor);
    db.prepare("INSERT OR REPLACE INTO living(id,value) VALUES(?,?)").run(
      1,
      JSON.stringify(state),
    );
  }
  return { read, save };
}
module.exports = { living, change };
