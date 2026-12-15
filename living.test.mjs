import assert from "node:assert/strict";
import F from "./public/flat.js";
import { change } from "./living.js";
import { notification } from "./push.mjs";
const f = F.seed(),
  id = F.start;
const changeAs = (actor, op, data = { id }) =>
  change(f, { op, data, rev: f.rev }, actor);
assert.equal(F.week(f, id).lead, 0);
assert.equal(F.week(f, id).bath, 0);
assert.equal(F.week(f, "2026-12-21").lead, 1);
assert.equal(F.week(f, "2026-12-21").bath, null);
assert.equal(F.week(f, "2026-12-28").bath, 1);
changeAs(0, "swap");
assert.throws(() => changeAs(0, "reply", { id, accept: true }));
changeAs(1, "reply", { id, accept: true });
assert.equal(F.week(f, id).lead, 1);
assert.equal(F.week(f, id).bath, 0);
changeAs(1, "away");
assert(F.week(f, id).entries.every((t) => t.owner === 0));
changeAs(1, "away");
changeAs(1, "day", { id, day: 4 });
assert(
  F.week(f, id)
    .entries.filter((i) => i.owner === 1)
    .every((t) => t.date === "2026-12-18"),
);
assert.throws(() => changeAs(1, "tick", { id, i: 3 }));
changeAs(0, "tick", { id, i: 3 });
changeAs(0, "vote", { index: 0, vote: 1 });
assert.deepEqual(f.rules[0].votes, [1, 0]);
changeAs(1, "vote", { index: 0, vote: 1 });
assert.deepEqual(f.rules[0].votes, [1, 1]);
const trash = F.schedule;
assert(
  !trash.some((t) =>
    ["2026-12-25", "2027-01-01", "2027-03-26"].includes(t.date),
  ),
);
assert.equal(
  trash.filter((t) => t.k === 1 && t.date.startsWith("2027")).length,
  26,
);
assert.equal(
  trash.filter((t) => t.k === 0 && t.date.startsWith("2027")).length,
  103,
);
assert.equal(
  trash.filter((t) => t.k === 5 && t.date.startsWith("2027")).length,
  50,
);
assert.equal(trash.filter((t) => t.k === 1).at(-1).date, "2027-12-29");
const state = { flat: f, items: [] };
assert.match(notification(state, 0, new Date("2026-12-22T18:05Z")), /картон/);
assert.equal(notification(state, 0, new Date("2026-12-24T18:05Z")), "");
assert.match(notification(state, 0, new Date("2027-06-01T17:05Z")), /картон/);
assert.match(notification(state, 1, new Date("2026-12-18T08:00Z")), /кухню/);
console.log("Schedule, votes, shifts, winter and summer reminders OK");
