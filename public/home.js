// Shared navigation and calendar. Dates are local calendar days, money is in rappen.
const pages = {
  home: ["Дом", "home"],
  money: ["Деньги", "wallet"],
  buy: ["Покупки", "cart"],
  chore: ["Дела", "tasks"],
  event: ["Планы", "calendar"],
};
const meta = {
  buy: ["Покупки", "Добавить товар", "Товар", "Например, средство для посуды"],
  stock: ["Запасы", "В запасы", "Продукт", "Например, йогурт"],
  chore: ["Домашние дела", "Добавить дело", "Что сделать?", "Пропылесосить"],
  bill: ["Счета", "Добавить счёт", "За что платим?", "Аренда квартиры"],
  note: [
    "Доска",
    "Написать записку",
    "Заголовок",
    "Сантехник придёт в пятницу",
  ],
  event: [
    "Календарь",
    "Добавить событие",
    "Что планируем?",
    "Вечер с друзьями",
  ],
  meal: ["Меню", "Добавить блюдо", "Что готовим?", "Паста с грибами"],
  budget: ["Бюджет", "Задать бюджет"],
};
const repeatLabels = {
  none: "Один раз",
  day: "Каждый день",
  week: "Каждую неделю",
  fortnight: "Раз в две недели",
  month: "Каждый месяц",
};
const me = () => (Number(localStorage.resident) == 1 ? 1 : 0);
const active = (...types) =>
  items.filter((i) => !i.done && types.includes(i.type));
const archive = (...types) =>
  items
    .filter((i) => i.done && types.includes(i.type))
    .sort((a, b) => b.done.localeCompare(a.done));
const dayAfter = (date, days) => {
  const d = new Date(date);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
const moveMonth = (m, delta) =>
  dayAfter(m + "-01", delta > 0 ? 32 : -1).slice(0, 7);
const niceDate = (date, opts = { day: "numeric", month: "short" }) =>
  new Date(date).toLocaleDateString("ru-RU", { ...opts, timeZone: "UTC" });
const monthName = (m) => {
  const d = niceDate(m + "-01", { month: "long", year: "numeric" }).replace(
    / г\.$/,
    "",
  );
  return d[0].toUpperCase() + d.slice(1);
};
const when = (date) =>
  date === today()
    ? "Сегодня"
    : date === dayAfter(today(), 1)
      ? "Завтра"
      : niceDate(date, {
          day: "numeric",
          month: "short",
          year:
            date.slice(0, 4) !== today().slice(0, 4) ? "numeric" : undefined,
        });
const sortDue = (a, b) =>
  (a.date + (a.time || "")).localeCompare(b.date + (b.time || ""));
const due = () =>
  active("chore", "event", "meal", "bill", "stock").sort(sortDue);
const resident = (i) => names[i] || "Вместе";
const tally = (n, ...forms) =>
  n +
  " " +
  forms[{ one: 0, few: 1, many: 2 }[new Intl.PluralRules("ru").select(n)]];
let currentPage = "home",
  calMonth = today().slice(0, 7),
  reportMonth = calMonth,
  onlyMine = false,
  toastTimer;
function node(parent, tag, cls, text) {
  const el = append(parent, tag, text);
  if (cls) el.className = cls;
  return el;
}
function icon(parent, name, size = 19) {
  const i = append(parent, "i");
  i.setAttribute("aria-hidden", "true");
  i.innerHTML =
    '<svg width="' +
    size +
    '" height="' +
    size +
    '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="' +
    icons[name] +
    '"/></svg>';
  return i;
}
function btn(parent, label, action, cls = "", symbol) {
  const b = node(parent, "button", cls);
  b.type = "button";
  b.onclick = action;
  if (symbol) icon(b, symbol);
  if (label) append(b, "span", label);
  return b;
}
function tool(parent, label, symbol, action) {
  const b = btn(parent, "", action, "tool", symbol);
  b.title = label;
  b.setAttribute("aria-label", label);
  return b;
}
function head(parent, label, action, buttonTitle) {
  const row = node(parent, "div", "top");
  append(row, "h2", label);
  if (action) tool(row, buttonTitle || "Добавить", "plus", action);
  return row;
}
function hint(parent, text) {
  return node(parent, "p", "hint", text);
}
function clear(id) {
  const area = $(id);
  area.replaceChildren();
  area.hidden = false;
  return area;
}
function toast(message, error = false) {
  clearTimeout(toastTimer);
  const el = $("toast");
  const host = document.querySelector("dialog[open]") || document.body;
  if (host !== el.parentNode) host.append(el);
  el.textContent = message;
  el.hidden = false;
  el.classList.toggle("error", error);
  toastTimer = setTimeout(() => (el.hidden = true), error ? 6000 : 2600);
}
async function commit(command, message = "Сохранено") {
  if (busy) return;
  if (await refresh(command)) {
    if (modal.open) modal.close();
    toast(message);
    return true;
  }
}
function route(page, record = true) {
  if (!Object.hasOwn(pages, page)) page = "home";
  currentPage = page;
  if (record) $("toast").hidden = true;
  if (record)
    history.pushState({ page }, "", page === "home" ? "/" : "/?page=" + page);
  document.body.dataset.page = page;
  for (const b of $("pages").children) {
    if (b.dataset.page === page) b.setAttribute("aria-current", "page");
    else b.removeAttribute("aria-current");
  }
  $("overview").hidden = !["home", "money"].includes(page);
  $("month").hidden = page !== "home";
  $("budget").hidden = page !== "money";
  $("finance").hidden = page !== "money";
  $("hub").hidden = page !== "home";
  $("workspace").hidden = ["home", "money"].includes(page);
  renderHome();
  window.scrollTo(0, 0);
  if (motion.matches && record) {
    const sticker = $("workspace").hidden
      ? hero.querySelector(".duo")
      : $("mast").querySelector("img");
    sticker.animate(
      [
        { opacity: 0.25, translate: "0 8px" },
        { opacity: 1, translate: "0 0" },
      ],
      { duration: 280, easing: "ease-out" },
    );
  }
}
const requestedPage = () =>
  new URLSearchParams(location.search).get("page") || "home";
window.onpopstate = () => {
  document.querySelector("dialog[open]")?.close();
  route(requestedPage(), false);
};
for (const [page, [label, symbol]] of Object.entries(pages))
  btn($("pages"), label, () => route(page), "", symbol).dataset.page = page;
function profile() {
  const p = clear("profile");
  const img = append(p, "img");
  img.src = me() ? "/s.svg" : "/v.svg";
  img.alt = "";
  append(p, "b", names[me()]);
  icon(p, "down", 16);
}
$("profile").onclick = () => {
  show(
    "Кто вы?",
    "Выбор сохранится на этом устройстве. Будем подставлять ваше имя в покупки и дела.",
  );
  names.forEach((name, n) =>
    btn(
      $("content"),
      name,
      () => {
        localStorage.resident = n;
        news = [];
        profile();
        modal.close();
        renderHome();
        refresh();
        toast("Профиль · " + name);
      },
      n === me() ? "primary" : "",
      n === me() ? "check" : null,
    ),
  );
  btn($("content"), "Настроить главную", homeSettings, "flat", "filter");
};
function months(parent, m, onChange) {
  const row = node(parent, "div", "monthNav");
  tool(row, "Предыдущий месяц", "prev", () => onChange(moveMonth(m, -1)));
  btn(
    row,
    monthName(m),
    () => onChange(today().slice(0, 7)),
    "monthTitle",
  ).title = "Текущий месяц";
  tool(row, "Следующий месяц", "next", () => onChange(moveMonth(m, 1)));
}
function calendar(parent) {
  months(parent, calMonth, (m) => {
    calMonth = m;
    renderHome();
  });
  const grid = node(parent, "div", "calendar");
  for (const d of ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"])
    append(grid, "small", d);
  const start = calMonth + "-01";
  const offset = (new Date(start).getUTCDay() + 6) % 7;
  const dated = [...due(), ...flatEvents(calMonth)];
  for (let i = 0; i < offset; i++) append(grid, "span");
  for (let day = 0; day < 31; day++) {
    const date = dayAfter(start, day);
    if (!date.startsWith(calMonth)) break;
    const events = dated.filter((e) => e.date === date);
    const cell = btn(
      grid,
      String(day + 1),
      () => daySheet(date),
      date === today() ? "today" : "",
    );
    cell.setAttribute(
      "aria-label",
      niceDate(date, { weekday: "long", day: "numeric", month: "long" }) +
        " · " +
        events.length,
    );
    if (events.length) {
      cell.classList.add("marked");
      cell.title = events.map((e) => e.title).join(", ");
    }
  }
}
function daySheet(date) {
  show(niceDate(date, { weekday: "long", month: "long", day: "numeric" }));
  const area = $("content");
  for (const e of flatEvents(date.slice(0, 7)).filter((i) => i.date === date))
    btn(area, e.title, e.open, "flat", "next");
  for (const i of due().filter((d) => d.date === date)) itemRow(area, i);
  for (const type of ["event", "chore", "meal", "bill"])
    btn(area, meta[type][1], () => editor(type, { date }), "", "plus");
}
const homeSections = [
  ["news", "#updates", "С прошлого визита"],
  ["now", ".nowList", "Сегодня и просроченные дела"],
  ["quick", ".quickFlat", "Дежурство, вывоз, правила и гости"],
  ["tasks", ".flatSide", "Моя уборка"],
  ["map", ".apartment", "Интерактивная квартира"],
  ...(window.cloudMode || document.querySelector('script[src="/online.js"]')
    ? [["ratings", "#ratings", "FACEIT · CS2"]]
    : []),
  ["actions", "#tiles", "Покупки, дела и счета"],
  ["later", "#agenda", "На очереди"],
  ["notes", "#board", "Доска записок"],
];
const homeKey = () => "homeHidden." + me();
function hiddenSections() {
  return new Set((localStorage.getItem(homeKey()) || "").split(","));
}
function homeSettings() {
  show(
    "Моя главная",
    "Выбери, что показывать на этом устройстве. Баланс останется наверху. Скрытые записи сохранятся.",
  );
  const form = node($("content"), "form", "editor homeSettings");
  const hidden = hiddenSections();
  const checks = homeSections.map(([name, , label]) =>
    field(form, name, label, { check: true, value: !hidden.has(name) }),
  );
  const options = node(form, "div", "chips");
  btn(options, "Только главное", () => {
    for (const input of checks)
      input.checked = ["news", "now", "quick", "tasks"].includes(input.name);
  });
  btn(options, "Показать всё", () =>
    checks.forEach((input) => (input.checked = true)),
  );
  node(form, "button", "primary", "Сохранить");
  form.onsubmit = (e) => {
    e.preventDefault();
    try {
      localStorage.setItem(
        homeKey(),
        checks
          .filter((input) => !input.checked)
          .map((input) => input.name)
          .join(","),
      );
    } catch {
      return toast(
        "Браузер не разрешил сохранить настройки на устройстве",
        true,
      );
    }
    modal.close();
    renderHome();
    if (currentPage === "home") window.scrollTo(0, 0);
    toast("Настройки сохранены");
  };
}
function applyHomeSettings() {
  const hidden = hiddenSections();
  for (const [name, selector] of homeSections) {
    const area = $("hub").querySelector(selector);
    if (area) area.hidden = hidden.has(name);
  }
  for (const container of $("hub").querySelectorAll(".flatGrid,.columns")) {
    const count = container.querySelectorAll(":scope > :not([hidden])").length;
    container.hidden = !count;
    container.classList.toggle("single", count === 1);
  }
  if (window.cloudMode) refreshRatings();
}
btn($("hub"), "Настроить главную", homeSettings, "homeSetup", "filter");
const updates = node($("hub"), "section", "updates");
updates.id = "updates";
$("hub").prepend(updates);
const changeSections = {
  entry: "Деньги",
  budget: "Бюджет",
  bill: "Счета",
  chore: "Дела",
  week: "Уборка",
  buy: "Покупки",
  note: "Доска",
  guest: "Гости",
  rules: "Правила",
  event: "Планы",
  meal: "Меню",
  stock: "Запасы",
};
function openChange(change) {
  const { section, id } = change;
  if (section === "week") return goWeek(id);
  if (section === "guest") return guestSheet(id);
  if (section === "rules") return rulesSheet();
  const entry = section === "entry";
  const item = (entry ? rows : items).find((i) => i.id === id);
  if (item)
    return entry
      ? details(item)
      : item.done
        ? archiveSheet(item)
        : editor(item.type, item);
  if (id != null) return toast("Эта запись уже удалена", true);
  modal.close();
  route("buy");
}
function newsSheet() {
  if (!news.length) return;
  const through = news[0].id;
  show(
    "С прошлого визита",
    "Изменения от " +
      (me() ? "Виталика" : "Сани") +
      ". Нажми на запись, чтобы открыть её.",
  );
  const area = $("content");
  btn(
    area,
    "Отметить прочитанным",
    () => commit({ action: "readUpdates", through }, "Сводка прочитана"),
    "flat",
    "check",
  );
  for (const { change: c, at } of news) {
    const row = btn(area, "", () => openChange(c), "updateRow");
    const text = append(row, "span");
    const time = new Date(at).toLocaleTimeString("ru-RU", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Europe/Zurich",
    });
    append(
      text,
      "small",
      changeSections[c.section] +
        " · " +
        when(Flat.local(new Date(at))) +
        ", " +
        time,
    );
    append(text, "strong", [c.label, c.title].filter(Boolean).join(" · "));
    const info = [];
    if (c.amount != null)
      info.push(
        (c.oldAmount != null ? money(c.oldAmount) + " → " : "") +
          money(c.amount),
      );
    if (c.date && (!c.amount || c.oldDate))
      info.push((c.oldDate ? when(c.oldDate) + " → " : "") + when(c.date));
    if (info.length) append(text, "small", info.join(" · "));
    icon(row, "next");
  }
}
function renderNews() {
  updates.replaceChildren();
  if (!news.length) return;
  const b = btn(updates, "", newsSheet, "newsOpen");
  const img = append(b, "img");
  img.src = me() ? "/v.svg" : "/s.svg";
  img.alt = names[1 - me()];
  const span = append(b, "span");
  append(span, "strong", "С прошлого визита · " + news.length);
  const latest = news[0].change;
  append(
    span,
    "small",
    [latest.label, latest.title, latest.amount ? money(latest.amount) : ""]
      .filter(Boolean)
      .join(" · "),
  );
  icon(b, "next");
}
function renderHome() {
  $("overview").inert = !lastDay;
  if (currentPage === "home") {
    renderNews();
    calendar(clear("month"));
    renderFlat();
    const tiles = clear("tiles");
    for (const type of ["buy", "chore", "bill"]) {
      const open = active(type);
      if (type === "chore")
        open.push(...Flat.week(flat, today()).entries.filter((i) => !i.done));
      const card = node(tiles, "article", "tile " + type);
      const go = btn(
        card,
        meta[type][0],
        () => {
          route(type === "bill" ? "money" : type);
          if (type === "bill") $("bills").scrollIntoView({ block: "center" });
        },
        "tileLink",
      );
      if (type === "chore") {
        go.firstChild.className = "wideTitle";
        node(go, "span", "shortTitle", "Дела");
      }
      icon(go, "arrow", 20);
      let summary =
        type === "buy"
          ? "Список пуст"
          : type === "chore"
            ? "Все дела сделаны"
            : "Нет счетов к оплате";
      if (open.length) {
        if (type === "buy")
          summary = tally(open.length, "товар", "товара", "товаров");
        else if (type === "chore")
          summary =
            tally(open.length, "дело", "дела", "дел") +
            " · мои " +
            open.filter((i) => i.owner === me()).length;
        else summary = money(open.reduce((s, i) => s + i.amount, 0));
      }
      append(card, "p", summary);
      const pic = append(card, "img");
      pic.src = "/" + type + ".svg";
      pic.alt = "";
      btn(
        card,
        meta[type][1],
        () => editor(type),
        "addTile",
        "plus",
      ).setAttribute("aria-label", meta[type][1]);
    }
    const list = due();
    const urgent = hiddenSections().has("now")
      ? []
      : list.filter(
          (i) =>
            i.date &&
            i.date <= today() &&
            (i.type !== "chore" || i.owner === me() || i.owner === 2),
        );
    if (urgent.length) {
      const now = node($("flatHome"), "section", "panel nowList");
      $("flatHome").prepend(now);
      const top = head(
        now,
        urgent.some((i) => i.date < today()) ? "Пора сделать" : "Сегодня",
      );
      btn(
        top,
        niceDate(today()),
        () => daySheet(today()),
        "smallButton",
        "calendar",
      );
      for (const i of urgent.slice(0, 3)) itemRow(now, i);
      if (urgent.length > 3)
        btn(
          now,
          "Ещё " + (urgent.length - 3),
          () => {
            show("Сегодня и раньше");
            for (const i of urgent) itemRow($("content"), i);
          },
          "flat",
          "next",
        );
    }
    const agenda = clear("agenda");
    const rest = list.filter((i) => !urgent.includes(i));
    const top = head(
      agenda,
      "На очереди",
      () => editor("event"),
      "Добавить событие",
    );
    icon(top, "clock", 23);
    top.prepend(top.lastChild);
    if (!rest.length) {
      hint(agenda, "Ближайших планов нет. Добавьте дело или встречу.");
      suggestions(agenda, [
        ["Стирка", "chore"],
        ["Помыть окна", "chore"],
      ]);
    } else {
      for (const i of rest.slice(0, 5)) itemRow(agenda, i);
      if (rest.length > 5)
        btn(
          agenda,
          "Все планы",
          () => {
            show("Все планы");
            for (const i of rest) itemRow($("content"), i);
          },
          "flat",
          "next",
        );
    }
    const board = clear("board");
    const heading = head(
      board,
      "Доска",
      () => editor("note"),
      "Написать записку",
    );
    icon(heading, "pin", 22);
    heading.prepend(heading.lastChild);
    const notes = active("note").sort(
      (a, b) => Number(b.pinned) - Number(a.pinned),
    );
    if (!notes.length) {
      hint(
        board,
        "Оставьте записку соседу или закрепите важные договорённости.",
      );
      btn(board, "Написать записку", () => editor("note"), "flat", "plus");
    }
    for (const i of notes) {
      const note = btn(board, "", () => editor("note", i), "note");
      if (i.pinned) icon(note, "pin", 16);
      append(note, "strong", i.title);
      if (i.detail) append(note, "p", i.detail);
      append(note, "small", resident(i.owner));
    }
    applyHomeSettings();
  } else if (currentPage === "money") finance();
  else workspace();
}
function suggestions(panel, list) {
  const line = node(panel, "div", "chips");
  for (const [title, type, extra] of list)
    btn(line, title, () => editor(type, { title, ...extra }), "", "plus");
}

function field(form, key, label, opts = {}) {
  const holder = node(form, "label", opts.check ? "checkField" : "", label);
  const input = append(
    holder,
    opts.options ? "select" : opts.area ? "textarea" : "input",
  );
  if (opts.options) {
    for (const [key, name] of Object.entries(opts.options))
      input.add(new Option(name, key));
  } else if (opts.check) {
    input.type = "checkbox";
    input.checked = !!opts.value;
    holder.prepend(input);
  } else {
    if (!opts.area) input.type = opts.type || "text";
    input.maxLength = opts.max || 100;
    input.placeholder = opts.hint || "";
    if (opts.money) input.inputMode = "decimal";
    input.required = !!opts.required;
  }
  if (!opts.check) input.value = opts.value ?? "";
  input.name = key;
  return input;
}
const namesWithBoth = [...names, "Вместе"];
function editor(type, src = {}) {
  const editing = !!src.id;
  const isBudget = type === "budget";
  const isBill = type === "bill";
  const isChore = type === "chore";
  const named = ["chore", "buy", "bill", "meal", "event"].includes(type);
  show(
    editing ? "Изменить · " + meta[type][0] : meta[type][1],
    isBudget ? monthName(src.date.slice(0, 7)) + " · на двоих в CHF" : null,
  );
  const form = node($("content"), "form", "editor");
  const date = src.date || today();
  const title =
    !isBudget &&
    field(form, "title", meta[type][2], {
      required: true,
      value: src.title,
      hint: meta[type][3],
    });
  const qty =
    ["buy", "stock"].includes(type) &&
    field(form, "quantity", "Количество", {
      max: 40,
      hint: "2 шт., 500 г или 1 л",
      value: src.quantity,
    });
  const amount =
    (isBill || isBudget) &&
    field(form, "amount", "Сумма в CHF", {
      required: true,
      money: true,
      hint: "0.00",
      value: src.amount ? format(src.amount) : "",
    });
  const cat =
    isBill &&
    field(form, "category", "Категория", {
      options: Object.fromEntries(categories.map((c) => [c, c])),
      value: src.category || "Жильё",
    });
  const day =
    ["bill", "event", "meal", "chore", "stock"].includes(type) &&
    field(
      form,
      "date",
      isBill ? "Оплатить до" : type === "stock" ? "Использовать до" : "Дата",
      { type: "date", required: true, value: date },
    );
  const time =
    ["event", "meal"].includes(type) &&
    field(form, "time", "Время (необязательно)", {
      type: "time",
      value: src.time,
    });
  const owner =
    named &&
    field(
      form,
      "owner",
      isBill
        ? "Кто оплачивает?"
        : isChore
          ? "Чья очередь?"
          : type === "buy"
            ? "Кто купит?"
            : type === "meal"
              ? "Кто готовит?"
              : "Для кого?",
      {
        options: isChore || isBill ? names : namesWithBoth,
        value: src.owner ?? (isChore || isBill ? me() : 2),
      },
    );
  const repeat =
    (isChore || isBill) &&
    field(form, "repeat", "Повторять", {
      options: repeatLabels,
      value: src.repeat || (isBill ? "month" : "none"),
    });
  const rotate =
    isChore &&
    field(form, "rotate", "Делать по очереди", {
      check: true,
      value: src.rotate ?? true,
    });
  if (isChore) {
    const line = node(form, "div", "chips");
    btn(
      line,
      "Выбрать случайно",
      () => draw(Number(owner.value), (n) => (owner.value = n), line),
      "",
      "dice",
    );
    repeat.onchange = () =>
      (rotate.parentElement.hidden = repeat.value === "none");
    repeat.onchange();
  }
  if (isBill)
    hint(
      form,
      "В баланс попадёт только подтверждённый расход. Новый срок появится после оплаты.",
    );
  const detail =
    !isBudget &&
    field(
      form,
      "detail",
      type === "note"
        ? "Текст"
        : type === "meal"
          ? "Ингредиенты, по одному в строке"
          : "Заметка",
      { area: true, max: 1500, value: src.detail },
    );
  const pinned =
    type === "note" &&
    field(form, "pinned", "Закрепить наверху", {
      check: true,
      value: src.pinned,
    });
  const save = node(
    form,
    "button",
    "primary",
    editing ? "Сохранить" : meta[type][1],
  );
  save.type = "submit";
  if (editing) {
    if (type === "meal" && src.detail)
      btn(
        form,
        "Ингредиенты в покупки",
        () => batchBuy(src.detail),
        "",
        "cart",
      );
    if (type === "stock")
      btn(
        form,
        "Купить снова",
        () => editor("buy", { title: src.title, quantity: src.quantity }),
        "",
        "cart",
      );
    if (day)
      btn(
        form,
        "Скачать для календаря",
        () => exportDates([src]),
        "",
        "download",
      );
    btn(form, "Удалить", () => removeItem(src), "danger");
  }
  form.oninput = (e) => e.target.setCustomValidity("");
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (title && !title.value.trim())
      title.setCustomValidity("Введите название");
    if (amount && !parse(amount.value))
      amount.setCustomValidity("Укажите сумму от 0.01 до 999999.99");
    if (!form.reportValidity()) return;
    const data = {
      ...ref(src),
      type,
      title: isBudget ? "Бюджет" : title.value.trim(),
      owner: owner ? Number(owner.value) : (src.owner ?? me()),
      date: day ? day.value : date,
      time: time ? time.value : "",
      detail: detail ? detail.value.trim() : "",
      quantity: qty ? qty.value.trim() : "",
      amount: amount ? parse(amount.value) : 0,
      category: cat ? cat.value : "",
      repeat: repeat ? repeat.value : "none",
      rotate: rotate?.checked,
      checked: src.checked,
      pinned: pinned?.checked,
    };
    save.disabled = true;
    await commit(
      { action: "item", data },
      editing ? "Изменения сохранены" : "Добавлено · " + data.title,
    );
    save.disabled = false;
  };
  if (title) title.focus();
  else amount.focus();
}
function removeItem(i) {
  show(
    "Удалить запись?",
    i.title +
      (i.repeat && i.repeat !== "none" && !i.done
        ? " · повторение прекратится"
        : ""),
  );
  btn(
    $("content"),
    "Да, удалить",
    () => commit({ action: "deleteItem", data: ref(i) }, "Запись удалена"),
    "danger",
  );
}
function finish(i) {
  return { action: "finish", data: ref(i), by: me(), done: today() };
}
function complete(i) {
  if (i.type === "buy")
    return commit(
      { action: "item", data: { ...i, checked: !i.checked } },
      i.checked ? "Вернули в список" : "В корзине · " + i.title,
    );
  if (i.type === "bill") {
    modal.close();
    return openExpense(
      { ...i, id: undefined, payer: i.owner, date: today(), kind: "expense" },
      [i],
    );
  }
  if (i.type === "chore") {
    show(
      i.title,
      "Кто выполнил дело?" +
        (i.rotate ? " В следующий раз очередь перейдёт другому." : ""),
    );
    for (const n of [me(), 1 - me()])
      btn(
        $("content"),
        names[n],
        () => commit({ ...finish(i), by: n }, "Готово · " + i.title),
        n === me() ? "primary" : "",
        "check",
      );
  } else commit(finish(i), "Готово · " + i.title);
}
function itemRow(parent, i) {
  const archived = !!i.done;
  const r = node(
    parent,
    "div",
    "item" + (i.checked && !archived ? " checked" : ""),
  );
  if (!archived && i.type !== "bill") {
    const b = tool(
      r,
      (i.checked ? "Вернуть в список" : "Отметить") + " · " + i.title,
      "check",
      () => complete(i),
    );
    b.classList.add("tick");
    b.setAttribute("aria-pressed", !!i.checked);
  }
  const title = btn(
    r,
    "",
    () => (archived ? archiveSheet(i) : editor(i.type, i)),
    "itemTitle",
  );
  append(title, "strong", i.title);
  const info = [];
  if (i.quantity) info.push(i.quantity);
  if (archived) {
    info.push(when(i.done), resident(i.by));
  } else {
    if (i.date)
      info.push(
        i.type === "stock"
          ? "Срок годности · " + when(i.date).toLowerCase()
          : when(i.date),
      );
    if (i.time) info.push(i.time);
    if (i.owner !== 2 && i.type !== "stock") info.push(resident(i.owner));
    if (i.repeat && i.repeat !== "none")
      info.push(repeatLabels[i.repeat] + (i.rotate ? " по очереди" : ""));
    if (i.type === "meal") info.push("Меню");
  }
  if (info.length) {
    const sub = append(title, "small", info.join(" · "));
    if (!archived && i.date < today()) sub.className = "late";
  }
  if (i.type === "bill") {
    const moneyLabel = money(i.amount);
    if (!archived) btn(r, moneyLabel + " · Оплатить", () => complete(i), "pay");
    else append(r, "small", moneyLabel);
  } else if (!archived && i.type === "chore") {
    const b = tool(r, "Передать дело", "transfer", () =>
      commit(
        { action: "item", data: { ...i, owner: 1 - i.owner } },
        "Теперь очередь · " + resident(1 - i.owner),
      ),
    );
    b.classList.add("swap");
  } else if (archived) {
    tool(r, "Повторить · " + i.title, "plus", () =>
      editor(i.type, {
        ...i,
        id: undefined,
        checked: false,
        date: today(),
        owner: i.type === "chore" ? me() : i.owner,
      }),
    );
  } else tool(r, "Изменить · " + i.title, "next", () => editor(i.type, i));
}
function archiveSheet(i) {
  show(i.title, when(i.done) + " · " + resident(i.by));
  if (i.detail) append($("content"), "p", i.detail);
  const entry = rows.find((e) => e.id === i.entryId);
  if (entry)
    btn(
      $("content"),
      "Посмотреть расход · " + money(entry.amount),
      () => details(entry),
      "",
      "wallet",
    );
  if (i.type === "buy")
    btn(
      $("content"),
      "В запасы",
      () => editor("stock", { title: i.title, quantity: i.quantity }),
      "",
      "plus",
    );
  btn($("content"), "Удалить из архива", () => removeItem(i), "danger");
}
function batchBuy(value = "") {
  show(
    "Список покупок",
    "Каждая строка станет отдельным товаром. Уже добавленные названия пропустим.",
  );
  const f = node($("content"), "form", "editor");
  const lines = field(f, "lines", "Товары", {
    area: true,
    max: 3000,
    required: true,
    value,
    hint: "Губки\nМыло\nБумажные полотенца",
  });
  lines.rows = 7;
  node(f, "button", "primary", "Добавить список");
  f.oninput = () => lines.setCustomValidity("");
  f.onsubmit = (e) => {
    e.preventDefault();
    const known = new Set(active("buy").map((i) => i.title.toLowerCase()));
    const data = [];
    for (const line of lines.value.split("\n")) {
      const title = line.trim();
      if (!title || known.has(title.toLowerCase())) continue;
      known.add(title.toLowerCase());
      data.push({ action: "item", data: { type: "buy", owner: 2, title } });
    }
    if (
      !data.length ||
      data.some((i) => i.data.title.length > 100) ||
      data.length > 150
    ) {
      lines.setCustomValidity(
        "Нужно от 1 до 150 новых товаров, до 100 символов в строке.",
      );
      lines.reportValidity();
      return;
    }
    commit({ action: "batch", data }, "Добавлено в покупки · " + data.length);
  };
}
function draw(prev, callback, container) {
  const n = crypto.getRandomValues(new Uint8Array(1))[0] % 2;
  const button = container.querySelector("button");
  const result =
    container.querySelector("output") || append(container, "output");
  button.disabled = true;
  let ticks = motion.matches ? 10 : 0;
  function spin() {
    result.textContent = names[ticks ? (prev + ticks) % 2 : n];
    if (ticks-- > 0) {
      setTimeout(spin, 70 + (9 - ticks) * 15);
      return;
    }
    button.disabled = false;
    callback(n);
    if (motion.matches)
      result.animate(
        [
          { transform: "scale(.86)" },
          { transform: "scale(1.12)" },
          { transform: "none" },
        ],
        { duration: 300 },
      );
  }
  spin();
}

function workspace() {
  const type = currentPage;
  renderWork(type);
  const mast = clear("mast"),
    list = clear("workList"),
    past = clear("past"),
    tools = clear("tools"),
    extra = clear("extraTools");
  mast.className = "mast " + type;
  const intro = append(mast, "div");
  append(intro, "h1", type === "event" ? "Общие планы" : meta[type][0]);
  btn(intro, meta[type][1], () => editor(type), "", "plus");
  const pic = append(mast, "img");
  pic.src = "/" + type + ".svg";
  pic.alt = "";
  let history = [type];
  if (type === "buy") {
    const buys = active("buy"),
      basket = buys.filter((i) => i.checked),
      todo = buys.filter((i) => !i.checked);
    head(
      list,
      "Нужно купить · " + todo.length,
      () => editor("buy"),
      "Добавить товар",
    );
    if (!buys.length)
      hint(
        list,
        "Составьте список и отмечайте товары в магазине. В конце внесите сумму чека одним расходом.",
      );
    for (const i of todo) itemRow(list, i);
    if (basket.length) {
      const section = node(list, "div", "basket");
      head(section, "В корзине · " + basket.length);
      for (const i of basket) itemRow(section, i);
      btn(
        section,
        "Внести чек",
        () =>
          openExpense(
            {
              title: basket
                .map((i) => i.title)
                .join(", ")
                .slice(0, 100),
              category: "Для дома",
            },
            basket,
          ),
        "primary",
        "wallet",
      );
      btn(
        section,
        "Завершить без расхода",
        () =>
          commit(
            { action: "batch", data: basket.map(finish) },
            "Покупки в архиве",
          ),
        "flat",
      );
    }
    btn(list, "Добавить списком", () => batchBuy(), "flat", "plus");
    head(tools, "Запасы", () => editor("stock"), "Добавить в запасы");
    const stock = active("stock").sort(sortDue);
    if (!stock.length)
      hint(
        tools,
        "Укажите срок годности. Покажем в календаре, что пора съесть.",
      );
    for (const i of stock) itemRow(tools, i);
    head(extra, "Быстро добавить");
    const counts = new Map();
    for (const i of archive("buy"))
      counts.set(i.title, (counts.get(i.title) || 0) + 1);
    const titles = [
      ...new Set(
        [...counts.keys()]
          .sort((a, b) => counts.get(b) - counts.get(a))
          .concat([
            "Мусорные пакеты",
            "Бумажные полотенца",
            "Мыло",
            "Губки",
            "Средство для пола",
          ]),
      ),
    ]
      .filter((t) => !buys.some((i) => i.title === t))
      .slice(0, 8);
    const picks = node(extra, "div", "chips");
    for (const title of titles)
      btn(
        picks,
        title,
        () =>
          commit(
            { action: "item", data: { type: "buy", owner: 2, title } },
            "Добавлено · " + title,
          ),
        "",
        "plus",
      );
    history = ["buy", "stock"];
  }
  if (type === "chore") {
    const chores = active(type)
      .filter((i) => !onlyMine || i.owner === me())
      .sort(sortDue);
    const top = head(list, "Другие дела · " + chores.length);
    btn(
      top,
      onlyMine ? "Показать все" : "Только мои",
      () => {
        onlyMine = !onlyMine;
        workspace();
      },
      "smallButton",
    );
    if (!chores.length)
      hint(
        list,
        onlyMine
          ? "Ваших дел пока нет."
          : "Добавьте дело, выберите частоту и первого дежурного. Для смены очереди нажмите на стрелки.",
      );
    for (const i of chores) itemRow(list, i);
    const week = { repeat: "week", rotate: true };
    suggestions(list, [
      ["Помыть окна", type],
      ["Убрать балкон", type],
      ["Стирка", type, week],
    ]);
    head(tools, "Кто сколько сделал");
    hint(tools, "Выполнено · " + monthName(today().slice(0, 7)));
    const done = archive("chore").filter((i) =>
      i.done.startsWith(today().slice(0, 7)),
    );
    names.forEach((name, n) =>
      meter(tools, name, done.filter((i) => i.by === n).length, done.length, n),
    );
    head(extra, "Чья очередь?");
    hint(extra, "Случайно выберите, кто возьмёт дополнительное дело.");
    const picker = node(extra, "div", "chips");
    btn(
      picker,
      "Бросить жребий",
      () =>
        draw(
          me(),
          (n) => {
            const assign =
              extra.querySelector(".flat") ||
              btn(extra, "Назначить дело", () => {}, "flat", "plus");
            assign.onclick = () => editor("chore", { owner: n });
          },
          picker,
        ),
      "",
      "dice",
    );
  }
  if (type === "event") {
    const events = due();
    const top = head(list, "Расписание");
    if (events.length)
      tool(top, "Скачать календарь .ics", "download", () =>
        exportDates(events),
      );
    if (!events.length)
      hint(list, "Выберите дату в календаре или добавьте свой первый план.");
    for (const i of events) itemRow(list, i);
    suggestions(list, [
      ["Встреча", "event"],

      ["Стирка", "chore"],
    ]);
    calendar(tools);
    head(extra, "Меню на неделю", () => editor("meal"), "Добавить блюдо");
    for (let j = 0; j < 7; j++) {
      const d = dayAfter(today(), j);
      const meals = active("meal").filter((i) => i.date === d);
      const line = node(extra, "div", "menuDay");
      btn(
        line,
        niceDate(d, { weekday: "short", day: "numeric", month: "short" }),
        () => editor("meal", { date: d }),
        "",
        "plus",
      );
      const col = append(line, "div");
      for (const i of meals) btn(col, i.title, () => editor("meal", i));
    }
    hint(extra, "Откройте блюдо, чтобы перенести ингредиенты в покупки.");
    history = ["event", "meal"];
  }
  renderArchive(past, history);
}
function renderArchive(container, types) {
  const done = archive(...types);
  if (!done.length) {
    container.hidden = true;
    return;
  }
  head(container, "Архив · " + done.length);
  let count = 0;
  function more() {
    container.querySelector(".more")?.remove();
    for (const i of done.slice(count, count + 10)) itemRow(container, i);
    count += 10;
    if (count < done.length) btn(container, "Показать ещё", more, "flat more");
  }
  more();
}
function meter(
  parent,
  label,
  value,
  total,
  index,
  isMoney = false,
  showTotal = false,
) {
  const group = node(parent, "div", "meter");
  const top = node(group, "div", "top");
  append(top, "span", label);
  append(
    top,
    "strong",
    isMoney ? money(value) : showTotal ? value + " из " + total : value,
  );
  const bar = append(group, "progress");
  bar.max = Math.max(1, total);
  bar.value = value;
  bar.setAttribute("aria-label", label);
  bar.className = "shade" + (index % 4);
}
function finance() {
  const summary = clear("budget");
  const spend = rows.filter(
    (e) => e.kind === "expense" && e.date.startsWith(reportMonth),
  );
  const sum = spend.reduce((s, e) => s + e.amount, 0);
  const date = reportMonth + "-01";
  const budget = active("budget").find((i) => i.date === date);
  months(summary, reportMonth, (m) => {
    reportMonth = m;
    finance();
  });
  append(summary, "small", "Общие расходы за месяц");
  node(summary, "strong", "spent", money(sum));
  if (budget) {
    const diff = budget.amount - sum;
    meter(
      summary,
      diff < 0 ? "Перерасход" : "Осталось",
      Math.abs(diff),
      budget.amount,
      0,
      true,
    );
    const bar = summary.querySelector("progress");
    bar.value = sum;
    bar.setAttribute("aria-label", "Потрачено");
    if (diff < 0) bar.className = "shade2";
  }
  btn(
    summary,
    budget ? "Бюджет · " + money(budget.amount) : "Задать бюджет",
    () => editor("budget", budget || { date }),
    "flat",
    budget ? "wallet" : "plus",
  );
  const stats = clear("stats");
  head(stats, "Расходы по категориям");
  hint(stats, monthName(reportMonth) + " · без возвратов");
  const totals = categories
    .map((label) => [
      label,
      spend
        .filter((e) => (e.category || "Другое") === label)
        .reduce((s, e) => s + e.amount, 0),
    ])
    .filter((pair) => pair[1])
    .sort((a, b) => b[1] - a[1]);
  if (!totals.length) hint(stats, "Пока нет расходов за этот месяц.");
  else {
    totals.forEach(([label, n], idx) => meter(stats, label, n, sum, idx, true));
    for (const [index, name] of names.entries()) {
      const row = node(stats, "div", "top paid");
      const paid = spend
        .filter((e) => e.payer === index)
        .reduce((s, e) => s + e.amount, 0);
      const share = spend.reduce(
        (s, e) => s + (e.payer === index ? e.amount - e.share : e.share),
        0,
      );
      append(row, "b", name);
      append(row, "span", "Оплатил " + money(paid) + " · доля " + money(share));
    }
  }
  const bills = clear("bills");
  head(bills, "Счета", () => editor("bill"), "Добавить счёт");
  const upcoming = active("bill").sort(sortDue);
  if (!upcoming.length) {
    hint(
      bills,
      "Сроки и суммы регулярных платежей. Подтверждайте оплату, чтобы учитывался только фактический расход.",
    );
    suggestions(bills, [
      ["Аренда", "bill"],
      ["Интернет", "bill", { category: "Коммунальные" }],
      ["Электричество", "bill", { category: "Коммунальные" }],
    ]);
  }
  for (const i of upcoming) itemRow(bills, i);
  const paid = archive("bill");
  if (paid.length) {
    const group = append(bills, "details");
    append(group, "summary", "Оплачено · " + paid.length);
    for (const i of paid) itemRow(group, i);
  }
}
function download(name, type, data) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
$("csv").onclick = () => {
  const fields = [
    [
      "Дата",
      "Операция",
      "Категория",
      "Кто оплатил",
      "Сумма CHF",
      "Доля Виталика CHF",
      "Доля Сани CHF",
      "Возврат CHF",
    ],
  ];
  for (const e of selectedRows()) {
    const expense = e.kind === "expense";
    fields.push([
      e.date,
      e.title,
      expense ? e.category || "Другое" : "Возврат",
      names[e.payer],
      format(e.amount),
      ...[0, 1].map((n) =>
        expense ? format(n === e.payer ? e.amount - e.share : e.share) : "",
      ),
      expense ? "" : format(e.amount),
    ]);
  }
  const quote = (value) =>
    '"' +
    String(value)
      .replace(/^[\s]*[=+@-]/, "'$&")
      .replaceAll('"', '""') +
    '"';
  download(
    "na-dvoih-" + today() + ".csv",
    "text/csv;charset=utf-8",
    "\uFEFF" + fields.map((r) => r.map(quote).join(";")).join("\r\n"),
  );
};
function exportDates(events) {
  const escapeText = (t) =>
    t
      .replaceAll("\\", "\\\\")
      .replaceAll(",", "\\,")
      .replaceAll(";", "\\;")
      .replace(/\r?\n/g, "\\n");
  const val = (d) => d.replaceAll("-", "");
  const stamp =
    new Date().toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Na dvoih//RU"];
  for (const i of events) {
    lines.push(
      "BEGIN:VEVENT",
      "UID:" + i.id + "@na-dvoih.local",
      "DTSTAMP:" + stamp,
    );
    if (i.time)
      lines.push(
        "DTSTART:" + val(i.date) + "T" + i.time.replace(":", "") + "00",
      );
    else
      lines.push(
        "DTSTART;VALUE=DATE:" + val(i.date),
        "DTEND;VALUE=DATE:" + val(dayAfter(i.date, 1)),
      );
    lines.push(
      "SUMMARY:" + escapeText(i.title),
      "DESCRIPTION:" + escapeText(i.detail || ""),
      ...(i.alarm
        ? [
            "BEGIN:VALARM",
            "TRIGGER:PT0M",
            "ACTION:DISPLAY",
            "DESCRIPTION:" + escapeText(i.title),
            "END:VALARM",
          ]
        : []),
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR", "");
  const encoder = new TextEncoder();
  const fold = (line) => {
    let out = "",
      bytes = 0;
    for (const char of line) {
      const size = encoder.encode(char).length;
      if (bytes + size > 74) {
        out += "\r\n ";
        bytes = 1;
      }
      out += char;
      bytes += size;
    }
    return out;
  };
  download(
    "na-dvoih.ics",
    "text/calendar;charset=utf-8",
    lines.map(fold).join("\r\n"),
  );
}
if (!document.querySelector('script[src="/online.js"]')) {
  profile();
  route(requestedPage(), false);
  init();
}
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && (!window.cloudMode || window.signedIn)) refresh();
});
