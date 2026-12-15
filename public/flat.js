const Flat = (() => {
  const start = "2026-12-14";
  const add = (date, days) =>
    new Date(Date.parse(date) + 86400000 * days).toISOString().slice(0, 10);
  const monday = (date) => add(date, -((new Date(date).getUTCDay() + 6) % 7));
  const number = (date) =>
    Math.floor((Date.parse(date) - Date.parse(start)) / 604800000);
  const local = (d = new Date()) =>
    d.toLocaleDateString("sv-SE", { timeZone: "Europe/Zurich" });
  const tasks = [
    "Пропылесосить кухню и коридор",
    "Помыть полы на кухне и в коридоре",
    "Протереть кухонные поверхности",
    "Убрать комнату Виталика",
    "Убрать комнату Сани",
    "Вымыть ванную и туалет",
  ];
  const rules = [
    "Моем посуду за собой сразу после еды",
    "После готовки протираем плиту и стол",
    "Оставляем ванную чистой после себя",
    "Каждый убирает свою комнату сам",
    "Предупреждаем друг друга о гостях заранее",
    "Заканчиваем уборку до вечера воскресенья",
  ];
  const seed = () => ({
    rev: 0,
    weeks: {},
    rules: rules.map((title) => ({ title, votes: [0, 0] })),
    guests: [],
  });
  // Keep the original numeric keys for previously recorded completions.
  const roles = ["lead", "lead", "lead", "0", "1", "bath"];
  function template(f, id) {
    const key = Object.keys(f.templates || {})
      .filter((k) => k <= id)
      .sort()
      .pop();
    return key
      ? f.templates[key]
      : tasks.flatMap((title, i) =>
          i === 2 ? [] : [{ title, i, role: roles[i] }],
        );
  }
  const regular = (id) => Math.abs(number(id) % 2);
  function weekTasks(f, id) {
    const w = f.weeks[id] || {};
    const active = template(f, id).map((t) => w.saved?.[t.i] || t);
    for (const key of Object.keys(w.done || {})) {
      const i = Number(key);
      if (!active.some((t) => t.i === i))
        active.push(w.saved?.[i] || { i, title: tasks[i], role: roles[i] });
    }
    // Editing the template must not reopen an already completed shift.
    return active.filter(
      (t) => t.role !== "lead" || !w.duty?.closed || w.done[t.i] != null,
    );
  }
  function duties(f, asOf = local()) {
    const counts = [0, 0],
      history = [];
    let net = 0;
    const current = monday(asOf);
    for (const id of Object.keys(f.weeks).sort()) {
      const w = f.weeks[id];
      if (id > current || !Object.keys(w.done || {}).length) continue;
      const shared = weekTasks(f, id).filter((t) => t.role === "lead");
      if (!shared.length) continue;
      const by = w.done[shared[0].i];
      if (by == null || !shared.every((t) => w.done[t.i] === by)) continue;
      counts[by]++;
      const credit = by !== regular(id) && (w.duty?.credit ?? !!w.swapped);
      const delta = credit ? (by === 0 ? 1 : -1) : 0;
      history.push({ id, by, delta, repayment: delta * net < 0 });
      net += delta;
    }
    // Only reserve as many future shifts as are owed. Reservations never
    // reduce the actual debt. Missed weeks roll forward automatically.
    const planned = new Set();
    if (net) {
      const creditor = net > 0 ? 0 : 1;
      let left = Math.abs(net);
      const lastTemplate =
        Object.keys(f.templates || {})
          .sort()
          .pop() || current;
      for (let d = current; left; d = add(d, 7)) {
        if (d >= lastTemplate && !template(f, d).some((t) => t.role === "lead"))
          break;
        const w = f.weeks[d] || {};
        if (
          regular(d) !== creditor ||
          w.duty?.closed ||
          w.deferred ||
          (w.away?.some(Boolean) && !w.duty?.credit)
        )
          continue;
        if (w.duty && !w.duty.credit) continue;
        if (!weekTasks(f, d).some((t) => t.role === "lead")) continue;
        if (history.some((i) => i.id === d)) continue;
        planned.add(d);
        left--;
      }
    }
    return { counts, history, net, planned };
  }
  function week(f, date, asOf = local()) {
    const id = monday(date),
      n = number(id),
      w = f.weeks[id] || {},
      away = w.away || [false, false];
    const owner = (who) => (away[who] ? (away[1 - who] ? null : 1 - who) : who);
    const scheduled = regular(id);
    const repayment = id >= monday(asOf) && duties(f, asOf).planned.has(id);
    const lead =
      w.duty?.by ?? owner(scheduled ^ Number(!!w.swapped || repayment));
    const bath = n % 2 === 0 ? owner(Math.abs(n / 2) % 2) : null;
    const entries = weekTasks(f, id).flatMap((task) => {
      const { i } = task;
      const { title, role } = w.saved?.[i] || task;
      const assigned =
        role === "bath"
          ? bath
          : role === "lead"
            ? lead
            : away[role]
              ? null
              : Number(role);
      const by = w.done?.[i];
      if (assigned === null && by == null) return [];
      const person = by ?? assigned;
      return [
        {
          title,
          role,
          i,
          id,
          owner: person,
          done: by != null,
          date: add(id, w.days?.[person] ?? 6),
        },
      ];
    });
    return {
      id,
      away,
      lead,
      scheduled,
      repayment,
      pendingLead: w.pendingLead,
      bath,
      entries,
      pending: w.pending,
      swapped: w.swapped,
      days: w.days || {},
    };
  }
  function settle(g) {
    const sum = g.expenses.reduce((s, e) => s + e.amount, 0);
    const n = g.count + 2;
    const balances = Array.from(
      { length: n },
      (_, i) =>
        g.expenses.filter((e) => e.by === i).reduce((s, e) => s + e.amount, 0) -
        Math.floor(sum / n) -
        Number(i < sum % n),
    );
    const payments = [];
    for (let i = 0; i < n; i++) {
      while (balances[i] < 0) {
        const j = balances.findIndex((v) => v > 0);
        if (j < 0) throw Error("Invalid payer");
        const amount = Math.min(-balances[i], balances[j]);
        balances[i] += amount;
        balances[j] -= amount;
        payments.push({ from: i, to: j, amount });
      }
    }
    return payments;
  }
  // Basel-Stadt, Abfuhrplan H 2026/2027. Only published collection dates.
  const source = [
    "https://media.bs.ch/original_file/b400851303e4b92d6faf9f4efb1f6fe1c1ef9b2c/val-rz-2-tiefbauamt-bs-zonenabfuhrplan-zone-h-2026-low.pdf",
    "https://media.bs.ch/original_file/7e5f742523b9cca3af273e8cf02b9719473b4615/zone-h-0.pdf",
  ];
  const waste = [
    "Бытовой мусор и мелкий габарит",
    "Бумага и картон",
    "Металл",
    "Крупногабаритные отходы",
    "Негорючие отходы",
    "Садовые отходы",
    "Измельчение веток",
  ];
  const info = [
    "Bebbi-Sagg или чипованный контейнер. Для мелких габаритных вещей нужна марка.",
    "Бесплатно. Свяжите бумагу и картон в отдельные пачки.",
    "Для домохозяйств бесплатно. Если одна вещь тяжелее 40 кг, нужна заявка.",
    "Заявка до 12:00 накануне и марка Sperrgut.",
    "Заявка до 12:00 накануне и марка Sperrgut.",
    "Чипованный контейнер или ёмкость до 60 л с маркой Grüngut.",
    "Заявка до 12:00 предыдущего рабочего дня.",
  ];
  const schedule = [];
  function pickup(date, k) {
    schedule.push({
      date,
      k,
      title: waste[k],
      detail: info[k],
      id: "basel-H-" + date + "-" + k,
    });
  }
  for (let date = start; date < "2028-01-01"; date = add(date, 1)) {
    const dow = new Date(date).getUTCDay();
    if (
      [2, 5].includes(dow) &&
      !["2026-12-25", "2027-01-01", "2027-03-26"].includes(date)
    )
      pickup(date, 0);
    if (
      dow === 1 &&
      (date === "2026-12-21" ||
        (date >= "2027-01-01" && !["2027-03-29", "2027-05-17"].includes(date)))
    )
      pickup(date, 5);
  }
  for (let date = "2027-01-13"; date < "2028-01-01"; date = add(date, 14))
    pickup(date, 1);
  pickup("2026-12-23", 1);
  pickup("2026-12-17", 2);
  for (const d of [16, 30]) pickup("2026-12-" + d, 3);
  for (const [k, dates] of [
    [2, "04-14 08-04 11-24"],
    [
      3,
      "01-06 02-03 03-03 03-31 04-28 05-26 06-23 07-21 08-18 09-15 10-13 11-10 12-08",
    ],
    [6, "02-25 04-15 06-17 09-09 11-25"],
  ]) {
    for (const d of dates.split(" ")) {
      pickup("2027-" + d, k);
      if (k === 3) pickup("2027-" + d, 4);
    }
  }
  schedule.sort((a, b) => a.date.localeCompare(b.date));
  return {
    start,
    add,
    monday,
    number,
    local,
    tasks,
    template,
    duties,
    settle,
    seed,
    week,
    schedule,
    source,
    waste,
    info,
  };
})();
if (typeof module !== "undefined") module.exports = Flat;
