const F = require("./public/flat.js");
// Store a short description, never the command, note body or receipt.
function describe(
  { action, op, data: d, rev, actor },
  { before, flat: f, old, item, titles },
) {
  if (action === "batch") {
    return {
      section: "buy",
      label: "Изменения в списке · " + d.length,
      title: titles.slice(0, 3).join(", ").slice(0, 150),
    };
  }
  if (action === "flat") {
    if (op === "rule" || op === "vote")
      return {
        section: "rules",
        label: op === "vote" ? "Голос по правилу" : "Новое правило",
        title: op === "rule" ? d.title : f.rules[d.index].title,
      };
    if (op.startsWith("guest")) {
      const id = op === "guest" ? rev : d.id;
      const visit = f.guests.find((g) => g.id === id);
      return {
        section: "guest",
        id,
        title: visit.title,
        date: visit.date,
        label: {
          guest: "Новая встреча",
          guestEdit: "Изменения встречи",
          guestCost: "Расход на гостей",
          guestRemoveCost: "Расход удалён",
          guestTick: "Подготовка к встрече",
          guestArchive: visit.archived
            ? "Встреча завершена"
            : "Встреча восстановлена",
        }[op],
        amount: op === "guestCost" ? d.amount : undefined,
      };
    }
    const event = { section: "week", id: d.id, date: d.id };
    if (op === "tick") {
      const done = f.weeks[d.id].done[d.i] != null;
      const task = F.week(before, d.id).entries.find((t) => t.i === d.i);
      const closed =
        done && task?.role === "lead" && f.weeks[d.id].duty?.closed;
      return {
        ...event,
        label: closed
          ? "Дежурство завершено"
          : done
            ? "Уборка выполнена"
            : "Отметка снята",
        title: task?.title,
      };
    }
    return {
      ...event,
      label: {
        template: "Изменён список уборки",
        day: "Изменён день уборки",
        swap: "Запрос на замену",
        reply: d.accept ? "Замена принята" : "Запрос закрыт",
        away: f.weeks[d.id]?.away[actor] ? "Отпуск" : "Возвращение из отпуска",
      }[op],
      date: op === "day" ? F.add(d.id, d.day) : d.id,
    };
  }
  const entry = action === "entry" || action === "deleteEntry";
  const removed = action.startsWith("delete");
  let label = removed ? "Удалено" : old ? "Изменено" : "Добавлено";
  if (action === "finish") label = "Выполнено";
  if (entry && !old)
    label = item.kind === "payment" ? "Возврат" : "Новый расход";
  if (item.type === "buy" && old && !removed && old.checked !== item.checked)
    label = item.checked ? "В корзине" : "Снова в списке";
  return {
    section: entry ? "entry" : item.type,
    id: item.id,
    label,
    title: item.title,
    date: item.date,
    amount: item.amount,
    oldAmount: old?.amount !== item.amount ? old?.amount : undefined,
    oldDate: old?.date !== item.date ? old?.date : undefined,
  };
}

function activity(db) {
  db.exec(
    "CREATE TABLE IF NOT EXISTS activity(id INTEGER PRIMARY KEY AUTOINCREMENT,recipient INTEGER NOT NULL,at INTEGER NOT NULL,body TEXT NOT NULL)",
  );
  return {
    list(owner) {
      return db
        .prepare("SELECT * FROM activity WHERE recipient=? ORDER BY id DESC")
        .all(owner)
        .map((r) => ({ id: r.id, at: r.at, change: JSON.parse(r.body) }));
    },
    read(owner, id) {
      db.prepare("DELETE FROM activity WHERE recipient=? AND id<=?").run(
        owner,
        id,
      );
    },
    add(cmd, result) {
      const owner = 1 - cmd.actor;
      db.prepare("INSERT INTO activity(recipient,at,body) VALUES(?,?,?)").run(
        owner,
        Date.now(),
        JSON.stringify(describe(cmd, result)),
      );
      db.prepare(
        "DELETE FROM activity WHERE recipient=? AND id IN (SELECT id FROM activity WHERE recipient=? ORDER BY id DESC LIMIT -1 OFFSET 60)",
      ).run(owner, owner);
    },
  };
}
module.exports = { activity };
