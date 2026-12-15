let flat = Flat.seed(),
  focusWeek = Flat.monday(Flat.local()),
  wasteFilter = "all",
  wasteMonth = Flat.local().slice(0, 7);
const nowWeek = () => Flat.monday(today());
function sendFlat(op, data, message, again) {
  const rev = flat.rev;
  return commit({ action: "flat", actor: me(), op, data, rev }, message).then(
    (ok) => {
      if (ok && again) again();
      return ok;
    },
  );
}
function goWeek(id = nowWeek()) {
  modal.close();
  focusWeek = id;
  route("chore");
  $("flatWork").scrollIntoView({ block: "start" });
}
function flatEvents(m) {
  const result = Flat.schedule
    .filter((i) => i.date.startsWith(m))
    .map((i) => ({ ...i, open: () => wasteSheet(i.date, i.k) }));
  for (let d = Flat.monday(m + "-01"); d <= m + "-31"; d = Flat.add(d, 7)) {
    if (d < Flat.start) continue;
    const w = Flat.week(flat, d);
    for (const person of [0, 1]) {
      const tasks = w.entries.filter((x) => x.owner === person && !x.done);
      if (tasks.length)
        result.push({
          date: tasks[0].date,
          title: names[person] + " · " + tasks.length + " дел по уборке",
          open: () => goWeek(d),
        });
    }
  }
  for (const g of flat.guests.filter((g) => !g.archived))
    result.push({ date: g.date, title: g.title, open: () => guestSheet(g.id) });
  return result;
}
function renderFlat() {
  const root = clear("flatHome");
  const cutoff =
    Number(
      new Date().toLocaleTimeString("en-GB", {
        timeZone: "Europe/Zurich",
        hour: "2-digit",
      }),
    ) >= 7
      ? Flat.add(today(), 1)
      : today();
  const w = Flat.week(flat, today()),
    next = Flat.schedule.find((i) => i.date >= cutoff && i.k <= 1);
  const ledger = Flat.duties(flat);
  const bar = node(root, "div", "quickFlat");
  function quick(label, value, iconName, click) {
    const b = btn(bar, "", click, "", iconName);
    const t = append(b, "span");
    append(t, "small", label);
    append(t, "b", value);
  }
  quick(
    w.repayment ? "В счёт долга" : "Дежурный недели",
    w.lead == null ? "Отпуск" : names[w.lead],
    "tasks",
    () => goWeek(),
  );
  quick(
    next ? "Вывоз · " + when(next.date).toLowerCase() : "Вывоз · Базель",
    next ? (next.k ? "Бумага и картон" : "Мусор") : "Обновить даты",
    "calendar",
    () => wasteSheet(next?.date, "all"),
  );
  const votes = flat.rules.filter((r) => !r.votes[me()]).length;
  quick(
    "Правила хаты",
    votes ? "На голосовании · " + votes : "Все правила",
    "check",
    rulesSheet,
  );
  const visit = flat.guests
    .filter((g) => !g.archived && g.date >= today())
    .sort(sortDue)[0];
  quick(
    visit ? "Гости · " + when(visit.date).toLowerCase() : "Гости",
    visit?.title || "Запланировать",
    "plus",
    guests,
  );
  const duo = node(root, "div", "flatGrid");
  apartment(node(duo, "section", "apartment"), w);
  const side = node(duo, "section", "panel flatSide");
  btn(head(side, "Моя уборка"), "Изменить", editSchedule, "smallButton");
  if (ledger.net)
    btn(side, dutyText(ledger.net), dutySheet, "dutyLink", "transfer");
  const mine = w.entries.filter((i) => i.owner === me());
  if (mine.length)
    meter(
      side,
      names[me()] + " · до " + niceDate(mine[0]?.date || Flat.add(w.id, 6)),
      mine.filter((t) => t.done).length,
      mine.length,
      0,
      false,
      true,
    );
  const pending = Object.keys(flat.weeks)
    .sort()
    .find((id) => id >= nowWeek() && flat.weeks[id].pending != null);
  if (pending)
    btn(
      side,
      (flat.weeks[pending].pending === me()
        ? "Ждём ответа"
        : "Запрос на замену") +
        " · " +
        niceDate(pending),
      () => goWeek(pending),
      "flat",
      "transfer",
    );
  if (!mine.length) hint(side, "На этой неделе вы отдыхаете.");
  for (const t of mine) taskLine(side, t);
  const row = node(side, "div", "chips");
  btn(row, "График", () => goWeek(), "", "calendar");
  btn(row, "Награды", awards, "", "check");
  btn(row, "Напоминания", notifications, "", "clock");
}
function taskLine(area, t) {
  const mine = t.owner === me();
  const b = btn(
    area,
    t.title,
    async () => {
      const before = Flat.duties(flat).net;
      const ok = await sendFlat(
        "tick",
        { id: t.id, i: t.i },
        t.done ? "Снова в списке" : "Готово · +10 очков",
      );
      if (ok && before !== Flat.duties(flat).net)
        toast(dutyText(Flat.duties(flat).net));
      else if (ok && !t.done) {
        if (currentPage === "home") celebrate();
        const total = points(flat).length;
        const finished = Flat.week(flat, t.id).entries.every((e) => e.done);
        if (total % 10 === 0 || finished || total === 1)
          toast(
            total % 10 === 0
              ? "Новый уровень · " + (1 + total / 10)
              : finished
                ? "Неделя закрыта · все дела выполнены!"
                : "Награда · Чистый старт",
          );
        if (modal.open === false && area === $("content")) playerCard(t.owner);
      }
    },
    "taskLine" + (t.done ? " complete" : ""),
    "check",
  );
  b.setAttribute("aria-pressed", t.done);
  if (t.role === "lead" && area.closest("#flatWork")) {
    append(b.querySelector("span"), "small", "Дежурство");
  }
  b.disabled = !mine || t.id > nowWeek();
}
function dutyText(net) {
  if (!net) return "Долгов по дежурствам нет";
  const owed = net > 0 ? 0 : 1;
  return (
    names[1 - owed] +
    " должен " +
    to[owed] +
    " " +
    tally(Math.abs(net), "смену", "смены", "смен")
  );
}
function dutySheet() {
  const { history, counts, net, planned } = Flat.duties(flat);
  show("Дежурства", dutyText(net));
  const area = $("content");
  for (const n of [0, 1]) {
    const line = node(area, "div", "top dutyStat");
    append(line, "strong", names[n]);
    append(line, "b", tally(counts[n], "смена", "смены", "смен"));
  }
  hint(
    area,
    "Смена засчитана, когда отмечены все дела «Дежурство». Личные дела и ванная идут отдельно. Отпуск не создаёт долг.",
  );
  if (planned.size) {
    append(area, "h3", "В счёт долга");
    for (const id of planned)
      btn(
        area,
        niceDate(id) +
          " — " +
          niceDate(Flat.add(id, 6)) +
          " · " +
          names[net > 0 ? 1 : 0],
        () => goWeek(id),
        "flat",
        "calendar",
      );
    hint(
      area,
      "Долг уменьшится только после уборки. Если пропустить неделю, он перейдёт на следующую подходящую.",
    );
  }
  if (history.length) append(area, "h3", "Выполненные смены");
  for (const shift of history.reverse()) {
    btn(
      area,
      niceDate(shift.id) +
        " · " +
        names[shift.by] +
        " · " +
        (shift.repayment
          ? "возврат"
          : shift.delta
            ? "замена"
            : "обычная смена"),
      () => goWeek(shift.id),
      "",
      "next",
    );
  }
}
function shiftControls(root, w) {
  const ledger = Flat.duties(flat);
  const shared = w.entries.filter((t) => t.role === "lead");
  const started = shared.some((t) => t.done),
    finished = ledger.history.find((t) => t.id === w.id);
  const panel = node(root, "section", "shiftSummary");
  const stats = btn(panel, "", dutySheet, "shiftStats");
  const text = append(stats, "span");
  append(text, "strong", dutyText(ledger.net));
  append(
    text,
    "small",
    "Дежурства за всё время · Виталик " +
      ledger.counts[0] +
      " · Саня " +
      ledger.counts[1],
  );
  icon(stats, "next");
  if (!shared.length) return;
  const target = w.pendingLead ?? 1 - w.lead;
  const effect =
    target === w.scheduled
      ? "Вернём обычную очередь. Текущий долг сохранится."
      : "После уборки — " +
        dutyText(ledger.net + (target === 0 ? 1 : -1)) +
        ".";
  const act = (op, data, msg) => sendFlat(op, { id: w.id, ...data }, msg);
  if (w.pending != null && w.id >= nowWeek()) {
    hint(
      panel,
      names[w.pending] +
        " предлагает замену. Дежурить будет " +
        names[target] +
        ". " +
        effect,
    );
    const buttons = node(panel, "div", "chips");
    if (w.pending !== me())
      btn(
        buttons,
        "Принять замену",
        () => act("reply", { accept: true }, "Замена принята"),
        "flat",
        "check",
      );
    btn(buttons, w.pending === me() ? "Отозвать запрос" : "Отклонить", () =>
      act("reply", { accept: false }, "Запрос закрыт"),
    );
  } else if (finished) {
    hint(
      panel,
      "Смена засчитана · " +
        names[finished.by] +
        (finished.repayment
          ? " · в счёт долга"
          : finished.delta
            ? " · замена"
            : ""),
    );
  } else if (!w.away.some(Boolean) && w.id >= nowWeek()) {
    if (w.repayment)
      hint(
        panel,
        names[w.lead] + " дежурит в счёт долга. Списание после уборки.",
      );
    else if (w.swapped)
      hint(panel, "Замена принята. Долг появится после уборки.");
    if (started)
      hint(
        panel,
        "Уборка начата. Перед заменой дежурный должен снять отметки с общих дел.",
      );
    else
      btn(
        panel,
        w.lead === me() ? "Передать дежурство" : "Взять дежурство",
        () => {
          show(
            "Замена · " + niceDate(w.id) + " — " + niceDate(Flat.add(w.id, 6)),
            names[target] + " возьмёт дежурство. " + effect,
          );
          hint(
            $("content"),
            "Нужно согласие соседа. Смена в счёт долга назначается автоматически. Ванная и личные дела не меняются.",
          );
          for (const task of shared) append($("content"), "p", task.title);
          btn(
            $("content"),
            "Предложить замену",
            () => act("swap", { lead: w.lead }, "Запрос отправлен"),
            "primary",
          );
        },
        "flat",
        "transfer",
      );
  }
}
function renderWork(type) {
  const root = clear("flatWork");
  if (type === "buy") {
    root.hidden = true;
    return;
  }
  const toolbar = node(root, "div", "chips");
  if (type === "event") {
    btn(toolbar, "Гости", guests, "", "plus");
    btn(toolbar, "Вывоз отходов", () => wasteSheet(), "", "calendar");
    btn(toolbar, "Напоминания", notifications, "", "clock");
    const dates = [
      ...Flat.schedule.filter((i) => i.date >= today() && i.k < 2).slice(0, 2),
      ...flat.guests.filter((g) => !g.archived),
    ].sort(sortDue);
    for (const i of dates)
      btn(
        root,
        when(i.date) + " · " + i.title,
        () => (i.k != null ? wasteSheet(i.date, i.k) : guestSheet(i.id)),
        "dateRow",
        "next",
      );
    return;
  }
  btn(toolbar, "Изменить список", editSchedule, "flat", "tasks");
  btn(toolbar, "Правила хаты", rulesSheet, "", "pin");
  btn(toolbar, "Вывоз отходов", () => wasteSheet(), "", "calendar");
  btn(toolbar, "Награды", awards, "", "check");
  btn(toolbar, "Напоминания", notifications, "", "clock");
  const w = Flat.week(flat, focusWeek);
  const weekNav = node(root, "div", "monthNav");
  tool(weekNav, "Прошлая неделя", "prev", () => {
    focusWeek = Flat.add(w.id, -7);
    renderWork(type);
  }).disabled = w.id <= Flat.start;
  btn(
    weekNav,
    niceDate(w.id) + " — " + niceDate(Flat.add(w.id, 6)),
    () => {
      focusWeek = nowWeek();
      renderWork(type);
    },
    "monthTitle",
  );
  tool(weekNav, "Следующая неделя", "next", () => {
    focusWeek = Flat.add(w.id, 7);
    renderWork(type);
  });
  shiftControls(root, w);
  const grid = node(root, "div", "flatGrid");
  for (const owner of [me(), 1 - me()]) {
    const side = node(grid, "section", "panel");
    head(
      side,
      names[owner] +
        (w.away[owner] ? " · отпуск" : owner === w.lead ? " · дежурный" : ""),
    );
    const list = w.entries.filter((i) => i.owner === owner);
    if (list.length)
      meter(
        side,
        when(list[0].date),
        list.filter((t) => t.done).length,
        list.length,
        owner,
        false,
        true,
      );
    else hint(side, "На этой неделе дел нет.");
    for (const t of list) taskLine(side, t);
    if (owner === me() && w.id >= nowWeek()) {
      const actions = node(side, "div", "chips");
      const act = (op, d = {}, msg = "График обновлён") =>
        sendFlat(op, { id: w.id, ...d }, msg);
      if (!w.away[owner])
        btn(
          actions,
          "Сменить день",
          () => {
            show("Ваш день уборки", "Срок для ваших дел на выбранной неделе.");
            for (let i = 0; i < 7; i++)
              btn(
                $("content"),
                niceDate(Flat.add(w.id, i), {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                }),
                () => act("day", { day: i }),
                i === (w.days[owner] ?? 6) ? "primary" : "",
              );
          },
          "",
          "calendar",
        );
      const duty = w.entries.filter((t) => t.role === "lead");
      if (
        w.lead !== owner ||
        !duty.some((t) => t.done) ||
        duty.every((t) => t.done)
      )
        btn(actions, w.away[owner] ? "Вернуться" : "Отпуск", () => {
          show(
            "Отпуск на неделю",
            w.away[owner]
              ? "Восстановить обычный график?"
              : "Общие задачи перейдут соседу без нового долга. Для замены в долг воспользуйся передачей дежурства.",
          );
          btn($("content"), "Подтвердить", () => act("away"), "primary");
        });
    }
  }
  hint(
    root,
    "При замене передаются только дела с пометкой «Дежурство». Ванная чередуется отдельно раз в две недели. Каждый отмечает свои дела.",
  );
}
function awards() {
  show(
    "Уровень квартиры",
    "За каждую отметку в недельном графике — 10 очков. Снятие отметки отменяет очки.",
  );
  const area = $("content"),
    weeks = Object.keys(flat.weeks).map((id) => Flat.week(flat, id)),
    done = weeks.flatMap((w) => w.entries.filter((t) => t.done));
  meter(
    area,
    "Уровень " +
      (1 + Math.floor(done.length / 10)) +
      " · " +
      done.length * 10 +
      " очков",
    (done.length % 10) * 10,
    100,
    0,
  );
  area.querySelector(".meter strong").textContent =
    (done.length % 10) * 10 + " / 100";
  let streak = 0;
  for (let id = nowWeek(); id >= Flat.start; id = Flat.add(id, -7)) {
    const tasks = Flat.week(flat, id).entries;
    if (tasks.length && tasks.every((t) => t.done)) streak++;
    else if (id !== nowWeek()) break;
  }
  hint(area, "Недель подряд без пропусков · " + streak);
  for (const n of [0, 1])
    meter(
      area,
      names[n] + " · очки",
      10 * done.filter((i) => i.owner === n).length,
      10 * done.length,
      n,
    );
  for (const [label, count, goal, description] of [
    ["Чистый старт", done.length, 1, "Выполнить первое дело"],
    ["Мистер Пропер", done.length, 10, "Выполнить 10 дел"],
    [
      "До блеска · ванная",
      done.filter((i) => i.i === 5).length,
      3,
      "Трижды вымыть ванную",
    ],
    [
      "Командная работа",
      weeks.filter((w) =>
        [0, 1].every((n) => w.entries.some((t) => t.done && t.owner === n)),
      ).length,
      3,
      "Три недели, когда оба отметили хотя бы одно дело",
    ],
    [
      "Гостеприимство",
      flat.guests.filter(
        (g) => g.archived && g.done.filter((n) => n != null).length === 5,
      ).length,
      1,
      "Закрыть встречу со всеми пятью отметками",
    ],
    ["Идеальные соседи", streak, 4, "Четыре недели подряд без пропусков"],
  ]) {
    const line = node(
      area,
      "div",
      "medal" + (count >= goal ? " unlocked" : ""),
    );
    icon(line, count >= goal ? "check" : "clock", 27);
    const info = append(line, "div");
    append(info, "strong", label);
    append(info, "small", description);
    append(info, "small", count >= goal ? "Получено" : count + " из " + goal);
    const bar = append(info, "progress");
    bar.max = goal;
    bar.value = count;
    bar.setAttribute("aria-label", label);
  }
}
function rulesSheet() {
  show(
    "Правила хаты",
    "Правило действует, когда вы оба проголосовали за. Нажмите повторно, чтобы отозвать голос.",
  );
  const box = $("content");
  const form = node(box, "form", "suggestRule");
  const input = append(form, "input");
  input.placeholder = "Предложить правило";
  input.maxLength = 150;
  input.required = true;
  node(form, "button", "primary", "Предложить");
  form.onsubmit = (e) => {
    e.preventDefault();
    if (input.value.trim())
      sendFlat(
        "rule",
        { title: input.value },
        "Предложение добавлено",
        rulesSheet,
      );
  };
  flat.rules.forEach((r, index) => {
    const card = node(box, "div", "rule");
    append(card, "strong", r.title);
    append(
      card,
      "small",
      r.votes.every((v) => v === 1)
        ? "Принято обоими"
        : names
            .map(
              (n, i) =>
                n + " " + ["против", "не голосовал", "за"][r.votes[i] + 1],
            )
            .join(" · "),
    );
    const line = node(card, "div", "chips");
    for (const v of [1, -1])
      btn(
        line,
        v === 1 ? "За" : "Против",
        () => {
          const pos = modal.scrollTop;
          sendFlat(
            "vote",
            { index, vote: r.votes[me()] === v ? 0 : v },
            "Голос сохранён",
            () => {
              rulesSheet();
              modal.scrollTop = pos;
            },
          );
        },
        r.votes[me()] === v ? "primary" : "",
      );
  });
}
function wasteSheet(date, kind) {
  if (date) wasteMonth = date.slice(0, 7);
  if (kind != null) wasteFilter = String(kind);
  show(
    "Вывоз · зона H",
    "Базель. Выставляйте после 19:00 накануне и до 07:00 в день вывоза. При жаре от 32 °C сбор начинается в 06:00.",
  );
  const box = $("content");
  const opts = { all: "Все виды", ...Flat.waste };
  const sel = field(box, "filter", "Что вывозят", {
    options: opts,
    value: wasteFilter,
  });
  sel.onchange = () => {
    wasteFilter = sel.value;
    wasteSheet();
  };
  months(box, wasteMonth, (m) => {
    wasteMonth = m;
    wasteSheet();
  });
  const filtered = Flat.schedule.filter(
    (i) => wasteFilter === "all" || i.k === Number(wasteFilter),
  );
  const rows = filtered.filter((i) => i.date.startsWith(wasteMonth));
  if (wasteMonth < "2026-12" || wasteMonth > "2027-12")
    hint(
      box,
      "Даты опубликованы в приложении с 14 декабря 2026 до конца 2027 года.",
    );
  else if (!rows.length)
    hint(box, "В этом месяце вывоза по выбранной категории нет.");
  if (wasteFilter !== "all") hint(box, Flat.info[Number(wasteFilter)]);
  if (
    ["2026-12", "2027-01", "2027-03"].includes(wasteMonth) &&
    ["all", "0"].includes(wasteFilter)
  )
    hint(
      box,
      { "2026-12": "25 декабря", "2027-01": "1 января", "2027-03": "26 марта" }[
        wasteMonth
      ] + " бытовой мусор не вывозят.",
    );
  for (const i of rows) {
    const d = node(box, "details", i.date < today() ? "pastPick" : "");
    append(
      d,
      "summary",
      niceDate(i.date, { weekday: "short", day: "numeric", month: "short" }) +
        " · " +
        i.title,
    );
    hint(
      d,
      i.detail +
        " Выставить " +
        niceDate(Flat.add(i.date, -1)) +
        " после 19:00.",
    );
    if (i.date === date) d.open = true;
  }
  const links = node(box, "div", "chips");
  for (const [n, url] of Flat.source.entries()) {
    const a = append(links, "a", "Basel-Stadt " + (2026 + n));
    a.href = url;
    a.target = "_blank";
    a.rel = "noreferrer";
  }
  const upcoming = filtered.filter((i) => i.date > today());
  if (upcoming.length)
    btn(
      box,
      "Скачать напоминания · " + upcoming.length,
      () =>
        exportDates(
          upcoming.flatMap((i) => {
            const out = [
              {
                ...i,
                date: Flat.add(i.date, -1),
                time: "19:05",
                alarm: true,
                title: "Завтра вывоз · " + i.title,
              },
            ];
            if ([3, 4, 6].includes(i.k))
              out.push({
                ...i,
                id: i.id + "-book",
                date: Flat.add(i.date, -1),
                time: "09:00",
                alarm: true,
                title: "Подать заявку до 12:00 · " + i.title,
              });
            return out;
          }),
        ),
      "",
      "download",
    );
  const official = append(box, "a", "Служба вывоза Basel-Stadt");
  official.href =
    "https://www.bs.ch/themen/umwelt-und-bauen/abfall-und-sauberkeit/abfallabfuhr";
  official.target = "_blank";
  official.rel = "noreferrer";
  hint(
    box,
    "В календарь попадут будущие даты выбранного вида до конца 2027 года. Стекло, банки и батарейки сдавайте в пункты сбора.",
  );
}

function guests() {
  show(
    "Приезжают гости",
    "План встречи, подготовка квартиры и расходы на компанию.",
  );
  const area = $("content");
  for (const g of flat.guests.slice().reverse())
    btn(
      area,
      g.title + " · " + when(g.date) + (g.archived ? " · архив" : ""),
      () => guestSheet(g.id),
      "",
      "calendar",
    );
  const f = node(area, "form", "editor");
  const name = field(f, "title", "Новая встреча", {
    hint: "Например, друзья из Цюриха",
    required: true,
  });
  const date = field(f, "date", "Дата приезда", {
    type: "date",
    value: today(),
    required: true,
  });
  const count = field(f, "count", "Гостей, кроме вас двоих", {
    value: "2",
    type: "number",
    required: true,
  });
  count.min = 1;
  count.max = 99;
  node(f, "button", "primary", "Создать встречу");
  f.onsubmit = (e) => {
    e.preventDefault();
    const id = flat.rev;
    sendFlat(
      "guest",
      { title: name.value, date: date.value, count: Number(count.value) },
      "Встреча создана",
      () => guestSheet(id),
    );
  };
}
function guestSheet(id) {
  const g = flat.guests.find((i) => i.id === id),
    n = g.count + 2;
  show(
    g.title,
    when(g.date) +
      " · " +
      tally(g.count, "гость", "гостя", "гостей") +
      " и вы вдвоём",
  );
  const box = $("content");
  const act = (op, d = {}, msg = "Сохранено") =>
    sendFlat(op, { id, ...d }, msg, () => guestSheet(id));
  const people = participantNames(g);
  if (!g.archived)
    btn(box, "Участники и дата", () => editGuest(g), "flat", "calendar");
  const tasks = [
    "Пропылесосить и вымыть полы",
    "Убрать ванную и кухню",
    "Подготовить спальные места",
    "Положить чистые полотенца",
    "Купить всё ко встрече",
  ];
  meter(
    box,
    "Готовность к встрече",
    g.done.filter((v) => v != null).length,
    tasks.length,
    0,
  );
  if (!g.archived)
    tasks.forEach((t, i) => {
      const done = g.done[i] != null;
      btn(
        box,
        t + (done ? " · " + names[g.done[i]] : ""),
        () => act("guestTick", { i }),
        "taskLine" + (done ? " complete" : ""),
        "check",
      );
    });
  const sum = g.expenses.reduce((s, e) => s + e.amount, 0),
    part = Math.floor(sum / n),
    extra = sum % n;
  node(box, "h3", "", money(sum) + " · на " + n);
  hint(
    box,
    "По " +
      money(part) +
      " с человека." +
      (extra ? " Ещё по 0.01 CHF с первых " + extra + " участников." : "") +
      " Порядок — Виталик, Саня, гости. В общий баланс не включается.",
  );
  resultSheet(g, box);
  for (const [i, e] of g.expenses.entries()) {
    const r = node(box, "div", "top");
    append(r, "b", e.title + " · " + people[e.by] + " · " + money(e.amount));
    if (me() === (e.author ?? e.by) && !g.archived)
      btn(r, "Убрать", () => act("guestRemoveCost", { i }), "danger");
  }
  if (!g.archived) {
    const form = node(box, "form", "editor");
    const title = field(form, "title", "Что оплатили?", { required: true });
    const cost = field(form, "cost", "Сумма в CHF", {
      money: true,
      required: true,
    });
    const who = field(form, "by", "Кто оплатил?", {
      options: people,
      value: me(),
    });
    node(form, "button", "primary", "Добавить расход");
    form.onsubmit = (e) => {
      e.preventDefault();
      if (!parse(cost.value)) {
        cost.setCustomValidity("Введите сумму в CHF");
        cost.reportValidity();
        return;
      }
      act("guestCost", {
        title: title.value,
        amount: parse(cost.value),
        by: Number(who.value),
      });
    };
    cost.oninput = () => cost.setCustomValidity("");
  }
  btn(box, g.archived ? "Восстановить встречу" : "Завершить встречу", () =>
    sendFlat("guestArchive", { id }, "Сохранено"),
  );
}
function apartment(parent, w) {
  const hour = Number(
    new Date().toLocaleTimeString("en-GB", {
      hour: "2-digit",
      timeZone: "Europe/Zurich",
    }),
  );
  parent.classList.toggle("night", hour >= 19 || hour < 7);
  const ready = w.entries.every((t) => t.done);
  parent.classList.toggle("clean", ready);
  btn(
    head(parent, "Наша хата"),
    "Ур. " + (1 + Math.floor(points(flat).length / 10)),
    awards,
    "levelButton",
    "check",
  );
  const plan = node(parent, "div", "roomPlan");
  const art = append(plan, "img");
  art.src = "/flat.svg";
  art.alt = "План квартиры";
  for (const [label, cls, click] of [
    ["Покупки", "kitchen", () => route("buy")],
    ["Уборка", "bath", () => goWeek()],
    ["Гости", "lounge", guests],
    ["Счета", "study", () => route("money")],
    ["Правила", "rules", rulesSheet],
  ]) {
    const b = btn(plan, label, click, "spot " + cls);
    const count = {
      kitchen: active("buy").length,
      bath: w.entries.filter((i) => !i.done).length,
      lounge: flat.guests.filter((g) => !g.archived).length,
      study: active("bill").length,
      rules: flat.rules.filter((r) => !r.votes[me()]).length,
    }[cls];
    if (count) node(b, "b", "spotCount", count);
  }
  for (const n of [0, 1]) {
    const person = btn(plan, "", () => playerCard(n), "tenant t" + n);
    person.setAttribute("aria-label", "Дела · " + names[n]);
    const avatar = append(person, "img");
    avatar.src = n ? "/s.svg" : "/v.svg";
    avatar.alt = names[n];
  }
  if (!ready)
    for (const t of w.entries.filter((i) => !i.done))
      node(plan, "span", "dust dust" + (t.i % 6));
  append(
    parent,
    "small",
    ready
      ? "Всё блестит!"
      : "Уборка · " +
          w.entries.filter((t) => t.done).length +
          " из " +
          w.entries.length,
  );
}
async function notifications() {
  show(
    "Напоминания",
    "По времени Базеля. Утром в 09:00 — ваши дела, встречи и счета. В 19:05 — завтрашний вывоз мусора, бумаги и картона.",
  );
  const area = $("content");
  btn(area, "Все виды отходов и календарь", () => wasteSheet(), "", "calendar");
  if (
    !window.cloudMode ||
    !("PushManager" in window) ||
    !("serviceWorker" in navigator) ||
    !("Notification" in window)
  ) {
    hint(
      area,
      "На iPhone установите онлайн-версию на экран «Домой» и откройте её через иконку. Можно также скачать календарь вывоза.",
    );
    return;
  }
  const note = hint(area, "Проверяем подключение…");
  try {
    await navigator.serviceWorker.register("/sw.js");
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    const prefs = await api("push");
    const enabled = prefs.active.includes(sub?.endpoint);
    note.textContent = enabled
      ? "Уведомления включены на этом устройстве."
      : "Разрешение запрашивается только для этого устройства.";
    const b = btn(
      area,
      enabled ? "Выключить" : "Включить уведомления",
      async () => {
        b.disabled = true;
        try {
          if (enabled) {
            await api("push", "POST", { endpoint: sub.endpoint, remove: true });
            await sub.unsubscribe();
          } else {
            if ((await Notification.requestPermission()) !== "granted")
              throw Error();
            const subscription =
              sub ||
              (await reg.pushManager.subscribe({
                userVisibleOnly: true,
                applicationServerKey: prefs.key,
              }));
            await api("push", "POST", { endpoint: subscription.endpoint });
          }
          modal.close();
          toast(enabled ? "Уведомления отключены" : "Напоминания включены");
        } catch {
          note.textContent =
            "Не получилось. Проверьте разрешение на уведомления и подключение к интернету.";
          b.disabled = false;
        }
      },
      "primary",
    );
    if (enabled)
      btn(area, "Проверить доставку", async () => {
        try {
          await api("push", "POST", { endpoint: sub.endpoint, test: true });
          toast("Тест отправлен");
        } catch {
          toast("Не удалось отправить уведомление", true);
        }
      });
  } catch {
    note.textContent = "Push недоступны. Скачайте календарь с напоминаниями.";
  }
}
function editSchedule() {
  const id = nowWeek(),
    rev = flat.rev;
  show(
    "Список уборки",
    "Изменения для обоих с текущей недели. Выполненные дела и очки сохранятся. Если смена закрыта, новые дела дежурного появятся на следующей неделе.",
  );
  const form = node($("content"), "form", "scheduleEdit");
  const rows = append(form, "div");
  function addTask(t = {}) {
    const line = node(rows, "div", "editTask");
    const title = append(line, "textarea");
    title.rows = 2;
    title.placeholder = "Название дела";
    title.required = true;
    title.maxLength = 120;
    title.value = t.title || "";
    title.setAttribute("aria-label", "Название дела");
    if (t.i != null) line.dataset.index = t.i;
    const role = append(line, "select");
    role.setAttribute("aria-label", "Кто выполняет");
    for (const [key, text] of [
      ["lead", "Дежурный · каждую неделю"],
      ["0", "Виталик · каждую неделю"],
      ["1", "Саня · каждую неделю"],
      ["bath", "По очереди · раз в 2 недели"],
    ])
      role.add(new Option(text, key));
    role.value = t.role || "lead";
    const del = btn(line, "×", () => line.remove(), "danger");
    del.setAttribute("aria-label", "Убрать дело");
    return title;
  }
  Flat.template(flat, id).forEach(addTask);
  btn(
    form,
    "Добавить дело",
    () => {
      if (rows.childElementCount < 32) addTask().focus();
      else toast("Максимум 32 дела", true);
    },
    "flat",
    "plus",
  );
  const save = node(form, "button", "primary", "Сохранить список");
  form.onsubmit = async (e) => {
    e.preventDefault();
    const tasks = Array.from(rows.children, (line) => ({
      title: line.querySelector("textarea").value.trim(),
      role: line.querySelector("select").value,
      i: line.dataset.index ? Number(line.dataset.index) : null,
    }));
    if (tasks.some((t) => !t.title))
      return toast("Укажите название каждого дела", true);
    save.disabled = true;
    await commit(
      { action: "flat", op: "template", data: { tasks, id }, rev, actor: me() },
      "График обновлён",
    );
    save.disabled = false;
  };
}
function participantNames(g) {
  return [
    ...names,
    ...(g.people ||
      Array.from({ length: g.count }, (_, i) => "Гость " + (i + 1))),
  ];
}
function editGuest(g) {
  const rev = flat.rev;
  show(
    "Участники и дата",
    "Виталик и Саня участвуют всегда. Расходы гостя сохраняются при переименовании.",
  );
  const f = node($("content"), "form", "editor");
  const title = field(f, "title", "Встреча", {
    value: g.title,
    required: true,
  });
  const date = field(f, "date", "Дата", {
    value: g.date,
    type: "date",
    required: true,
  });
  const rows = node(f, "div", "guestNames");
  function addGuest(name = "", index = null) {
    const line = node(rows, "div", "editTask");
    const input = append(line, "input");
    input.name = "people";
    input.value = name;
    input.required = true;
    input.maxLength = 40;
    input.placeholder = "Имя гостя";
    input.setAttribute("aria-label", "Имя гостя");
    if (index != null) line.dataset.index = index;
    const remove = btn(
      line,
      "×",
      () => {
        if (g.expenses.some((e) => e.by === index))
          return toast("Сначала уберите расходы этого гостя", true);
        line.remove();
      },
      "danger",
    );
    remove.setAttribute("aria-label", "Убрать гостя");
    return input;
  }
  participantNames(g)
    .slice(2)
    .forEach((name, i) => addGuest(name, i + 2));
  btn(
    f,
    "Добавить гостя",
    () => {
      if (rows.childElementCount < 99) addGuest().focus();
      else toast("Максимум 99 гостей", true);
    },
    "flat",
    "plus",
  );
  node(f, "button", "primary", "Обновить встречу");
  f.onsubmit = async (e) => {
    e.preventDefault();
    const list = Array.from(rows.children, (line) => ({
      name: line.querySelector("input").value.trim(),
      index: line.dataset.index ? Number(line.dataset.index) : null,
    }));
    if (!list.length || list.some((p) => !p.name))
      return toast("Укажите имя каждого гостя", true);
    if (
      new Set(
        [...names, ...list.map((p) => p.name)].map((n) => n.toLowerCase()),
      ).size !==
      list.length + 2
    )
      return toast("Укажите разные имена участников", true);
    const data = {
      id: g.id,
      title: title.value.trim(),
      date: date.value,
      people: list,
    };
    if (
      await commit(
        { action: "flat", actor: me(), rev, op: "guestEdit", data },
        "Встреча обновлена",
      )
    )
      guestSheet(g.id);
  };
}
function resultSheet(g, area) {
  const people = participantNames(g);
  const transfers = Flat.settle(g).map(
    (p) => people[p.from] + " → " + people[p.to] + " · " + money(p.amount),
  );
  if (!transfers.length) {
    if (g.expenses.length) hint(area, "Все в расчёте");
    return;
  }
  const split = node(area, "div", "settlements");
  append(split, "strong", "Кто кому переводит");
  for (const line of transfers) append(split, "p", line);
  btn(
    split,
    "Скопировать расчёт",
    async () => {
      const text = [g.title, when(g.date), ...transfers].join("\n");
      try {
        await navigator.clipboard.writeText(text);
        toast("Расчёт скопирован");
      } catch {
        prompt("Скопируйте расчёт", text);
      }
    },
    "flat",
  );
}
function points(f) {
  return Object.keys(f.weeks).flatMap((id) =>
    Flat.week(f, id).entries.filter((t) => t.done),
  );
}
function playerCard(n) {
  const tasks = Flat.week(flat, today()).entries.filter((i) => i.owner === n);
  const count = points(flat).filter((i) => i.owner === n).length;
  show(
    names[n],
    "Всего " +
      count * 10 +
      " очков · на неделе " +
      tasks.filter((i) => i.done).length +
      " из " +
      tasks.length,
  );
  const box = $("content");
  for (const t of tasks) taskLine(box, t);
  btn(box, "Уровень квартиры", awards, "flat", "check");
  btn(box, "Открыть график", () => goWeek(), "", "calendar");
}
