const { DatabaseSync } = require("node:sqlite");
const assert = require("node:assert/strict");
const { nextDate, household } = require("./household");
const db = new DatabaseSync(":memory:");
db.exec(
  "CREATE TABLE entries(id INTEGER PRIMARY KEY AUTOINCREMENT, value TEXT)",
);
const { commit, state } = household(db, () => true);
const jan = { date: "2028-01-31", anchor: 31, type: "bill", repeat: "month" };
const feb = nextDate(jan, "2028-01-31");
assert.equal(feb, "2028-02-29");
assert.equal(nextDate({ ...jan, date: feb }, "2028-02-28"), "2028-03-31");
assert.equal(
  nextDate({ ...jan, type: "chore", repeat: "week" }, "2028-02-08"),
  "2028-02-14",
);
assert.equal(nextDate({ ...jan, repeat: "week" }, "2028-02-08"), "2028-02-07");
const buy = { type: "buy", title: "Кофе", owner: 2, checked: true };
commit({ action: "item", data: buy });
const {
  items: [coffee],
} = state();
const checkout = {
  action: "entry",
  data: {
    kind: "expense",
    date: "2028-02-01",
    title: "Кофе",
    payer: 0,
    category: "Продукты",
  },
  links: [coffee],
};
commit(checkout);
assert.throws(() => commit(checkout), { status: 409 });
assert.equal(state().entries.length, 1);
assert.equal(state().items[0].entryId, state().entries[0].id);
assert.throws(
  () =>
    commit({
      action: "batch",
      data: [
        { action: "item", data: buy },
        { action: "item", data: coffee },
      ],
    }),
  { status: 409 },
);
assert.equal(state().items.length, 1);
assert.throws(
  () =>
    commit({
      action: "item",
      data: { type: "stock", title: "Тест", date: "2026-02-31", owner: 0 },
    }),
  { status: 400 },
);
commit({ action: "item", data: buy, actor: 0 });
assert.equal(state(0).news.length, 0);
const [first] = state(1).news;
assert.equal(first.change.title, "Кофе");
commit({ action: "deleteItem", data: state().items[0], actor: 0 });
assert.throws(() => commit({ ...checkout, actor: 0 }), { status: 409 });
assert.equal(state(1).news.length, 2);
commit({ action: "readUpdates", through: first.id, actor: 1 });
assert.equal(state(1).news.length, 1);
assert.equal(state(1).news[0].change.label, "Удалено");
commit({
  action: "flat",
  op: "guest",
  data: { title: "Встреча", count: 3, date: "2028-01-31" },
  rev: state().flat.rev,
  actor: 1,
});
assert.equal(state(0).news[0].change.title, "Встреча");
assert.equal(state(1).news.length, 1);
for (let i = 0; i < 62; i++) commit({ action: "item", data: buy, actor: 0 });
assert.equal(state(1).news.length, 60);
db.close();
console.log("Dates, stale edits, rollback OK");
