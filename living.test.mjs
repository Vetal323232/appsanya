import assert from "node:assert/strict";
import F from "./public/flat.js";
import { change } from "./living.js";
import { notification } from "./push.mjs";
const f = F.seed(),
  id = F.start;
const changeAs = (actor, op, data = { id }) =>
  change(f, { op, data, rev: f.rev }, actor, id);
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
const current = F.monday(F.local());
const example = F.seed();
const basic = F.template(example, current);
assert(!basic.some((t) => t.i === 2));
example.weeks[current] = {
  done: { 2: 0, 3: 0 },
  days: {},
  away: [false, false],
};
change(
  example,
  {
    op: "template",
    rev: 0,
    data: {
      id: current,
      tasks: [
        { title: "Полить цветы", role: "lead" },
        { title: "Моя комната", role: "0", i: 3 },
      ],
    },
  },
  0,
);
assert.equal(F.week(example, current).entries.filter((t) => t.done).length, 2);
assert.equal(F.week(example, F.add(current, 7)).entries.length, 2);
assert(
  F.week(example, F.add(current, 7)).entries.some(
    (t) => t.title === "Моя комната",
  ),
);
assert.deepEqual(F.settle({ count: 1, expenses: [{ by: 2, amount: 1001 }] }), [
  { from: 0, to: 2, amount: 334 },
  { from: 1, to: 2, amount: 334 },
]);
const meeting = f.rev;
changeAs(0, "guest", { title: "Ужин", date: current, count: 2 });
changeAs(1, "guestCost", { id: meeting, title: "Еда", amount: 1001, by: 3 });
const editPeople = (people) =>
  changeAs(0, "guestEdit", {
    id: meeting,
    title: "Ужин",
    date: current,
    people,
  });
assert.throws(() => editPeople([{ index: 2, name: "Петя" }]));
editPeople([{ index: 3, name: "Игорь" }]);
assert.equal(f.guests[0].expenses[0].by, 2);
assert.throws(() => changeAs(0, "guestRemoveCost", { id: meeting, i: 0 }));
changeAs(1, "guestRemoveCost", { id: meeting, i: 0 });
assert.equal(f.guests[0].expenses.length, 0);
assert.throws(() =>
  changeAs(0, "guestCost", { id: meeting, title: "Еда", amount: 1001, by: 3 }),
);
assert.deepEqual(
  F.settle({
    count: 2,
    expenses: [
      { by: 0, amount: 900 },
      { by: 3, amount: 700 },
    ],
  }),
  [
    { from: 1, to: 0, amount: 400 },
    { from: 2, to: 0, amount: 100 },
    { from: 2, to: 3, amount: 300 },
  ],
);
console.log("Schedule versions and guest payments OK");
const shifts = F.seed();
const second = F.add(id, 7),
  third = F.add(id, 14),
  fourth = F.add(id, 21);
const shift = (date, actor, op, extra = {}) =>
  change(
    shifts,
    { op, data: { id: date, ...extra }, rev: shifts.rev },
    actor,
    date,
  );
shift(id, 1, "swap");
assert.equal(F.duties(shifts, id).net, 0);
assert.throws(() => shift(id, 1, "reply", { accept: true }));
shift(id, 0, "reply", { accept: true });
shift(id, 1, "tick", { i: 0 });
assert.throws(() => shift(id, 0, "swap"));
assert.equal(F.duties(shifts, id).net, 0);
shift(id, 1, "tick", { i: 1 });
assert.deepEqual(F.duties(shifts, id).counts, [0, 1]);
assert.equal(F.duties(shifts, id).net, -1);
assert.equal(F.week(shifts, second, id).lead, 0);
assert.equal(F.week(shifts, third, id).lead, 0);
assert.equal(F.week(shifts, fourth, id).lead, 1);
assert.equal(F.week(shifts, fourth, third).lead, 0);
shift(id, 1, "tick", { i: 1 });
assert.equal(F.duties(shifts, id).net, 0);
shift(id, 1, "tick", { i: 1 });
shift(second, 0, "away");
assert.equal(F.week(shifts, fourth, second).lead, 0);
shift(second, 0, "away");
shift(second, 0, "tick", { i: 3 });
assert.equal(F.duties(shifts, second).net, -1);
shift(second, 0, "tick", { i: 0 });
shift(second, 0, "tick", { i: 1 });
assert.equal(F.duties(shifts, second).net, 0);
assert.deepEqual(F.duties(shifts, second).counts, [1, 1]);
shift(second, 0, "tick", { i: 0 });
assert.equal(F.duties(shifts, second).net, -1);
shift(second, 0, "tick", { i: 0 });
shift(third, 0, "away");
shift(third, 1, "tick", { i: 0 });
shift(third, 1, "tick", { i: 1 });
assert.equal(F.duties(shifts, third).net, 0);
console.log("Duty transfers, undo, leave and automatic repayment OK");
const two = F.seed();
for (const date of [id, third]) {
  for (const [actor, op, data] of [
    [0, "swap", {}],
    [1, "reply", { accept: true }],
    [1, "tick", { i: 0 }],
    [1, "tick", { i: 1 }],
  ]) {
    change(two, { rev: two.rev, op, data: { id: date, ...data } }, actor, date);
  }
}
assert.equal(F.duties(two, third).net, -2);
assert.deepEqual(
  [...F.duties(two, third).planned],
  [fourth, F.add(fourth, 14)],
);
change(two, { rev: two.rev, op: "swap", data: { id: fourth } }, 0, third);
change(
  two,
  { rev: two.rev, op: "reply", data: { id: fourth, accept: true } },
  1,
  third,
);
assert.equal(F.week(two, fourth, third).lead, 1);
assert.equal(F.duties(two, third).net, -2);
assert.deepEqual(
  [...F.duties(two, third).planned],
  [F.add(fourth, 14), F.add(fourth, 28)],
);
console.log("Multiple debts and deferred repayment OK");
