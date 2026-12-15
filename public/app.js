const $ = (id) => document.getElementById(id);
const icons = {
  plus: "M12 4v16M4 12h16",
  home: "M3 10 12 3 21 10V21H15V14H9V21H3Z",
  wallet:
    "M20 8H5a2 2 0 0 1 0-4H18V8M3 6V18Q3 21 6 21H21V8M21 12H16a2 2 0 0 0 0 4h5",
  cart: "M2 3h3l3 13h11l3-9H6m5 13a1 1 0 1 1-2 0 1 1 0 1 1 2 0m9 0a1 1 0 1 1-2 0 1 1 0 1 1 2 0",
  tasks:
    "M8 5H5Q3 5 3 7V19Q3 21 5 21H19Q21 21 21 19V7Q21 5 19 5H16M8 3H16V7H8ZM8 14l3 3 5-6",
  calendar:
    "M4 5H20Q21 5 21 6V20Q21 21 20 21H4Q3 21 3 20V6Q3 5 4 5M3 10h18M8 3v4M16 3v4M8 14h1m4 0h1m-6 3h1",
  arrow: "M5 19 19 5M5 5h14v14",
  prev: "M15 6l-6 6 6 6",
  next: "M9 6l6 6-6 6",
  download: "M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4",
  pin: "M8 3H16L15 10L19 14H5L9 10ZM12 14v7",
  dice: "M4 3H20L21 4V20L20 21H4L3 20V4ZM8 8h.1M16 16h.1M12 12h.1M16 8h.1M8 16h.1",
  clock: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l3 2",

  qr: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3h4v4m-7-1v1m7-7v.2",
  bag: "M5 7h14l2 14H3zM9 9V6a3 3 0 0 1 6 0v3",
  transfer: "M3 8h17l-4-4M21 16H4l4 4",
  filter: "M3 7h4m4 0h10M3 17h10m4 0h4M7 5h4v4H7zm6 10h4v4h-4z",
  down: "M6 9l6 6 6-6",
  check: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M8 12l3 3 5-6",
};
for (const el of document.querySelectorAll("i")) {
  const icon = el.dataset.icon,
    size = icon === "qr" ? 22 : 18;
  el.innerHTML =
    '<svg width="' +
    size +
    '" height="' +
    size +
    '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="' +
    icons[icon] +
    '"/></svg>';
}
const names = ["Виталик", "Саня"],
  to = ["Виталику", "Сане"];
const format = (n) => (n / 100).toFixed(2);
const money = (n) => format(n) + " CHF";
const parse = (v) =>
  /^\d{1,6}([.,]\d{0,2})?$/.test(v.trim())
    ? Math.round(Number(v.replace(",", ".")) * 100)
    : NaN;
const today = () => Flat.local();
let payment = false,
  payer = 0,
  editing,
  rows = [],
  filter = 0,
  key = location.hash.slice(1) || localStorage.keyToken,
  revision = 0;
const modal = $("modal");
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
for (const cat of categories) $("category").add(new Option(cat, cat));
let items = [],
  news = [],
  links = [],
  busy = false,
  lastDay = "",
  editRev;
function ref({ id, rev }) {
  return { id, rev };
}
const impact = (e) => (e.payer === 0 ? 1 : -1) * e.share;
const netBalance = () => rows.reduce((sum, e) => sum + impact(e), 0);
const balanceText = (net) =>
  !net
    ? "Вы в расчёте"
    : net > 0
      ? "Саня должен Виталику"
      : "Виталик должен Сане";
const balanceLine = (net) =>
  balanceText(net) + (net ? " " + money(Math.abs(net)) : "");

function explainBalance() {
  const net = netBalance();
  show("Расчёт баланса", balanceLine(net));
  const area = $("content");
  if (!rows.length) {
    hint(
      area,
      "Операций пока нет. Если Виталик оплатит 10 CHF за двоих, Саня будет должен ему 5 CHF.",
    );
    btn(
      area,
      "Добавить расход",
      () => {
        modal.close();
        openExpense();
      },
      "primary",
      "plus",
    );
    return;
  }
  hint(
    area,
    "За всё время учитываем долю соседа в покупках и возвраты денег. Расходы на гостей считаются отдельно.",
  );
  const totals = node(area, "div", "balanceTotals");
  for (const kind of ["expense", "payment"]) {
    for (const n of [0, 1]) {
      const total = rows.reduce(
        (sum, e) => sum + (e.kind === kind && e.payer === n ? e.share : 0),
        0,
      );
      if (!total) continue;
      const r = node(totals, "div", "top");
      append(
        r,
        "span",
        names[n] +
          (kind === "expense"
            ? " оплатил за " + (n ? "Виталика" : "Саню")
            : " вернул " + to[1 - n]),
      );
      append(r, "strong", money(total));
    }
  }
  if (!totals.childElementCount)
    hint(area, "Во всех покупках доля соседа равна нулю.");
  const recent = rows
    .filter((e) => e.share > 0)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 4);
  if (recent.length) append(area, "h3", "Последние операции");
  for (const e of recent) {
    const b = btn(area, "", () => details(e), "balanceEntry");
    const text = append(b, "span");
    append(text, "strong", e.title);
    append(
      text,
      "small",
      when(e.date) +
        " · " +
        names[e.payer] +
        (e.kind === "payment" ? " вернул" : " оплатил за соседа"),
    );
    append(b, "b", money(e.share));
    icon(b, "next", 16);
  }
  btn(
    area,
    "Вся история",
    () => {
      modal.close();
      resetHistory();
      route("money");
      $("finance").scrollIntoView({ block: "start" });
    },
    "flat",
    "wallet",
  );
}
$("explain").onclick = explainBalance;
function resetHistory() {
  filter = 0;
  $("query").value = $("period").value = "";
  $("filter").querySelector("span").textContent =
    $("menu").firstElementChild.textContent;
  renderHistory();
}

function show(title, description) {
  $("modalTitle").textContent = title;
  $("content").replaceChildren();
  if (description) append($("content"), "p", description);
  modal.showModal();
  modal.scrollTop = 0;
}
function append(parent, tag, value) {
  const el = document.createElement(tag);
  if (value !== undefined) el.textContent = value;
  parent.append(el);
  return el;
}
$("close").onclick = () => modal.close();
function warn(message = "") {
  $("warning").hidden = !message;
  $("warning").textContent = message;
}
async function api(path, method = "GET", body) {
  const response = await fetch("/" + path, {
    method,
    headers: window.cloudMode
      ? { "X-Flat": "1" }
      : { Authorization: "Bearer " + key, "X-Resident": String(me()) },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(6000),
  });
  if (response.status === 403 && window.cloudMode) {
    location.reload();
    throw Error("Войдите заново");
  }
  if (!response.ok)
    throw Error(
      response.status === 409
        ? "Запись уже изменилась на другом устройстве. Откройте её заново."
        : response.status === 413
          ? "Слишком большой список. Разделите его на части."
          : response.status === 403
            ? "Для доступа откройте ссылку из QR-кода на компьютере."
            : "Не удалось обработать запись. Проверьте данные и обновите страницу.",
    );
  return response.json();
}
async function refresh(command) {
  if (busy) {
    if (command) toast("Дождитесь сохранения и повторите действие", true);
    return false;
  }
  if (command) busy = true;
  const current = ++revision;
  try {
    const updated = await api("state", command ? "POST" : "GET", command);
    if (current !== revision) return false;
    warn();
    if (
      command ||
      lastDay !== today() ||
      JSON.stringify({ entries: rows, items, flat, news }) !==
        JSON.stringify(updated)
    ) {
      rows = updated.entries;
      items = updated.items;
      flat = updated.flat;
      news = updated.news || [];
      lastDay = today();
      render();
    }
    return true;
  } catch (error) {
    if (current === revision) {
      const msg =
        error instanceof TypeError || error.name === "TimeoutError"
          ? (window.cloudMode
              ? "Нет связи. Проверьте интернет."
              : "Нет связи с компьютером. Проверьте Wi-Fi.") +
            (command
              ? " Перед повтором проверьте, сохранилась ли запись."
              : " Обновим данные автоматически.")
          : error.message;
      warn(msg);
      if (command) {
        toast(msg, true);
        setTimeout(() => refresh(), 500);
      }
    }
    return false;
  } finally {
    if (command) busy = false;
  }
}
const motion = matchMedia("(prefers-reduced-motion: no-preference)");
const hero = document.querySelector(".hero");
const pupils = hero.querySelector(".pupils");
hero.onpointermove = (event) => {
  if (!motion.matches || event.pointerType !== "mouse") return;
  const rect = pupils.getBoundingClientRect();
  const dx = event.clientX - rect.left - rect.width / 2;
  const dy = event.clientY - rect.top - rect.height / 2;
  const distance = Math.max(70, Math.hypot(dx, dy));
  pupils.setAttribute(
    "transform",
    "translate(" + (dx * 7) / distance + " " + (dy * 8) / distance + ")",
  );
};
hero.onpointerleave = () => pupils.removeAttribute("transform");
hero.querySelector(".duo").addEventListener("click", celebrate);
function celebrate() {
  if (!motion.matches || hero.querySelector(".confetti")) return;
  for (const [index, buddy] of hero.querySelectorAll(".buddy").entries()) {
    buddy.animate(
      [
        { transform: "translateY(7px) scale(1.08,.93)" },
        {
          transform:
            "translateY(-18px) rotate(" +
            (index ? -12 : 12) +
            "deg) scale(.97,1.05)",
          offset: 0.42,
        },
        { transform: "translateY(3px) scale(1.04,.96)", offset: 0.78 },
        { transform: "none" },
      ],
      { duration: 600, delay: index * 80, easing: "ease-in-out" },
    );
  }
  for (let i = 0; i < 18; i++) {
    const piece = document.createElement("span");
    piece.className = "confetti";
    hero.append(piece);
    const a = (i * Math.PI) / 9;
    const r = 65 + Math.random() * 130;
    const end =
      "translate(" + Math.cos(a) * r + "px," + Math.sin(a) * r + "px)";
    const effect = piece.animate(
      [
        { transform: "scale(0)" },
        { transform: end + " rotate(220deg)", offset: 0.65 },
        { transform: end + " translateY(55px) rotate(340deg)", opacity: 0 },
      ],
      { duration: 850, easing: "ease-out" },
    );
    effect.onfinish = () => piece.remove();
  }
}
function render() {
  const net = netBalance();
  const value = format(Math.abs(net));
  if ($("balance").textContent !== value) {
    $("balance").textContent = value;
    $("balance").style.setProperty("--digits", value.length);
    if (motion.matches)
      $("balance").animate(
        [
          { transform: "translateY(12px) scale(.92)", opacity: 0.3 },
          { transform: "none", opacity: 1 },
        ],
        { duration: 420, easing: "cubic-bezier(.16,1,.3,1)" },
      );
  }
  $("state").textContent = balanceText(net);
  $("state").parentElement.classList.toggle("debt", !!net);
  $("settle").lastChild.textContent = net ? "Погасить" : "Возврат";
  renderHome();
  renderHistory();
  if ($("expense").open) update();
}
function selectedRows() {
  const search = $("query").value.toLowerCase().trim();
  return rows
    .filter(
      (e) =>
        (!filter || e.kind === ["", "expense", "payment"][filter]) &&
        e.date.startsWith($("period").value) &&
        [
          e.title,
          e.category,
          names[e.payer],
          ...(e.contents || []),
          ...(e.lines || []).map((l) => l.title),
        ]
          .join(" ")
          .toLowerCase()
          .includes(search),
    )
    .sort((a, b) => b.date.localeCompare(a.date));
}
function renderHistory() {
  const month = $("period").value;
  $("period").length = 1;
  for (const m of [...new Set(rows.map((e) => e.date.slice(0, 7)))]
    .sort()
    .reverse())
    $("period").add(new Option(monthName(m), m));
  $("period").value = month;
  if ($("period").selectedIndex < 0) $("period").value = "";
  const list = $("list");
  list.replaceChildren();
  const selected = selectedRows();
  $("csv").disabled = !selected.length;
  if (!selected.length) {
    list.innerHTML =
      '<div class="empty"><img src="/receipt.svg" alt=""><h3>Здесь пока пусто</h3><p></p></div>';
    list.querySelector("p").textContent = rows.length
      ? "Попробуйте другой запрос или фильтр."
      : "Добавьте первую операцию, и она появится здесь.";
    if (rows.length)
      btn(list.firstChild, "Сбросить фильтры", resetHistory, "flat");
  }
  for (const e of selected) {
    const row = append(list, "button");
    row.className = "row";
    append(row, "img").src = e.payer ? "/s.svg" : "/v.svg";
    const title = append(row, "span", e.title);
    append(
      title,
      "small",
      e.date.split("-").reverse().join(".") +
        " · " +
        names[e.payer] +
        (e.kind === "payment" ? " вернул" : " оплатил"),
    );
    const price = append(row, "b", money(e.amount));
    append(
      price,
      "small",
      e.kind === "payment"
        ? "Возврат"
        : e.category ||
            (e.split === "half"
              ? "Поровну"
              : e.split === "other"
                ? "За другого"
                : "Свои доли"),
    );
    row.onclick = () => details(e);
  }
}
function details(e) {
  show(
    e.title,
    names[e.payer] +
      (e.kind === "payment" ? " вернул " + to[1 - e.payer] : " оплатил") +
      " " +
      money(e.amount),
  );
  if (e.kind === "expense")
    append(
      $("content"),
      "p",
      names[e.payer] +
        " — " +
        money(e.amount - e.share) +
        ", " +
        names[1 - e.payer] +
        " — " +
        money(e.share),
    );
  if (e.kind === "expense") append($("content"), "p", e.category || "Другое");
  if (e.contents?.length) append($("content"), "p", e.contents.join(", "));
  if (e.lines) {
    for (const line of e.lines)
      append(
        $("content"),
        "p",
        line.title + " · " + resident(line.owner) + " · " + money(line.amount),
      );
    const remaining = e.amount - e.lines.reduce((s, l) => s + l.amount, 0);
    if (remaining)
      append($("content"), "p", "Остаток поровну · " + money(remaining));
  }
  const edit = append($("content"), "button", "Изменить");
  edit.className = "primary";
  edit.onclick = () => {
    modal.close();
    openExpense(e);
  };
  append($("content"), "button", "Повторить сегодня").onclick = () => {
    modal.close();
    openExpense({ ...e, id: null, date: today() });
  };
  append($("content"), "button", "Удалить").onclick = () => {
    show(
      "Удалить операцию?",
      e.title +
        " · " +
        money(e.amount) +
        (e.contents?.length ? ". Покупки и счета останутся в архиве." : ""),
    );
    append($("content"), "button", "Да, удалить").onclick = async () => {
      modal.close();
      if (await refresh({ action: "deleteEntry", data: ref(e) }))
        toast("Операция удалена");
    };
  };
}
$("filter").onclick = () => {
  $("menu").hidden = !$("menu").hidden;
};
document.addEventListener("click", (e) => {
  if (!$("filter").contains(e.target)) $("menu").hidden = true;
});
Array.from($("menu").children).forEach(
  (b, i) =>
    (b.onclick = () => {
      filter = i;
      $("filter").querySelector("span").textContent = b.textContent;
      renderHistory();
    }),
);
function addLine(line = {}) {
  const row = node($("lines"), "div", "line");
  const product = append(row, "input");
  product.placeholder = "Что купили";
  product.setAttribute("aria-label", "Позиция");
  product.value = line.title || "";
  product.maxLength = 100;
  const amount = append(row, "input");
  amount.placeholder = "CHF";
  amount.inputMode = "decimal";
  amount.setAttribute("aria-label", "Цена позиции");
  amount.value = line.amount ? format(line.amount) : "";
  const owner = append(row, "select");
  owner.setAttribute("aria-label", "Чья покупка?");
  for (const n of [2, 0, 1])
    owner.add(new Option(n === 2 ? "Обоим" : names[n], n));
  owner.value = line.owner ?? 2;
  const remove = btn(row, "×", () => {
    row.remove();
    update();
  });
  remove.setAttribute("aria-label", "Удалить позицию");
  return product;
}
$("addLine").onclick = () => {
  addLine().focus();
  update();
};
function readLines() {
  const lines = [];
  for (const row of $("lines").children) {
    const [product, cost, owner] = row.children;
    cost.setCustomValidity("");
    product.setCustomValidity("");
    if (!cost.value.trim()) continue;
    if (!product.value.trim()) product.setCustomValidity("Введите название");
    if (!parse(cost.value)) cost.setCustomValidity("Укажите цену в CHF");
    lines.push({
      title: product.value.trim(),
      amount: parse(cost.value),
      owner: Number(owner.value),
    });
  }
  return lines;
}
function values() {
  const amount = parse($("amount").value),
    split = $("split").value;
  if (!payment && split === "receipt") {
    const lines = readLines();
    const share = receiptShare(amount, payer, lines);
    const rest = amount - lines.reduce((s, l) => s + l.amount, 0);
    const message = !lines.length
      ? "Укажите цену хотя бы одной позиции"
      : lines.length > 300
        ? "Максимум 300 позиций"
        : rest < 0
          ? "Сумма позиций больше суммы чека"
          : "";
    $("remainder").textContent =
      message ||
      (!Number.isFinite(rest)
        ? "Проверьте сумму и цены"
        : rest
          ? "Остаток поровну · " + money(rest)
          : "Все позиции учтены");
    $("remainder").classList.toggle("late", !!message);
    if (message) $("lines").querySelector("input").setCustomValidity(message);
    return { amount, share, split, lines };
  }
  const share =
    payment || split === "other"
      ? amount
      : split === "half"
        ? Math.floor(amount / 2)
        : parse($("share").value);
  return { amount, share, split };
}
// A number in a product name can also be a size or quantity. Ask before using it.
function priceHint() {
  if (payment || $("amount").value.trim() || links.length || editing)
    return null;
  const match = $("title")
    .value.trim()
    .match(/^(.+?)\s+(\d{1,6}(?:[.,]\d{1,2})?)\s*(?:CHF|Fr\.?)?$/i);
  return match && parse(match[2]) > 0
    ? { title: match[1], amount: parse(match[2]) }
    : null;
}
$("takePrice").onclick = () => {
  const suggestion = priceHint();
  if (!suggestion) return;
  $("title").value = suggestion.title;
  $("amount").value = format(suggestion.amount);
  update();
  $("save").focus({ preventScroll: true });
  $("save").scrollIntoView({ block: "nearest" });
};
$("title").onkeydown = (e) => {
  if (e.key !== "Enter" || e.isComposing) return;
  e.preventDefault();
  if (priceHint()) $("takePrice").focus();
  else $("amount").focus();
};
function update() {
  const suggestion = priceHint();
  $("takePrice").hidden = !suggestion;
  if (suggestion)
    $("takePrice").textContent =
      "Использовать " + money(suggestion.amount) + " как сумму";
  for (const [id, index] of [
    ["kinds", Number(payment)],
    ["payers", payer],
  ]) {
    Array.from($(id).children).forEach((b, i) => {
      b.classList.toggle("active", index === i);
      b.setAttribute("aria-pressed", index === i);
    });
  }
  $("categoryLabel").hidden = $("what").hidden = $("how").hidden = payment;
  $("title").required = !payment;
  $("who").textContent = payment ? "Кто вернул деньги?" : "Кто оплатил?";
  $("split").options[1].textContent = "Всё за " + (payer ? "Виталика" : "Саню");
  $("extra").hidden = payment || $("split").value !== "custom";
  $("receipt").hidden = $("receipt").disabled =
    payment || $("split").value !== "receipt";
  if (!$("receipt").hidden && !$("lines").children.length) addLine();
  $("extra").firstElementChild.textContent =
    "Доля " + (payer ? "Виталика" : "Сани") + " в CHF";
  $("save").textContent = editing
    ? "Сохранить изменения"
    : payment
      ? "Записать возврат"
      : "Добавить расход";
  for (const id of ["amount", "share", "title"]) $(id).setCustomValidity("");
  const { amount, share } = values();
  const valid = amount > 0 && share >= 0 && share <= amount;
  $("preview").hidden = $("projected").hidden = !valid;
  const original = editing && rows.find((e) => e.id === editing);
  const after =
    netBalance() - (original ? impact(original) : 0) + impact({ payer, share });
  $("projected").textContent = valid ? "Итог · " + balanceLine(after) : "";
  $("preview").textContent = payment
    ? names[payer] + " → " + to[1 - payer] + " · " + money(amount)
    : names[payer] +
      " — " +
      money(amount - share) +
      " · " +
      names[1 - payer] +
      " — " +
      money(share);
}
function openExpense(e, sources = []) {
  links = sources;
  editRev = e?.rev;
  $("kinds").hidden = !!links.length || !!e?.contents?.length;
  $("source").hidden = !links.length;
  $("source").textContent = links.map((i) => i.title).join(", ");
  reset(e);
  $("expense").showModal();
  $("expense").scrollTop = 0;
}
function reset(e) {
  editing = e?.id;
  $("entry").reset();
  $("lines").replaceChildren();
  if (e?.lines) e.lines.forEach(addLine);
  else if (links[0]?.type === "buy")
    links.forEach((i) => addLine({ title: i.title }));
  $("heading").textContent = editing ? "Изменить операцию" : "Новая операция";
  $("category").value = e?.category || (e?.id ? "Другое" : "Для дома");
  payment = e?.kind === "payment";
  payer = e?.payer ?? me();
  $("date").value = e?.date || today();
  $("split").value = e?.split || "half";
  if (e) {
    if (e.amount) $("amount").value = format(e.amount);
    if (!payment) $("title").value = e.title || "";
    if (e.split === "custom") $("share").value = format(e.share);
  }
  update();
}
$("cancel").onclick = () => $("expense").close();
$("newEntry").onclick = () => openExpense();
$("settle").onclick = () => {
  const n = netBalance();
  openExpense({
    kind: "payment",
    payer: n > 0 ? 1 : n < 0 ? 0 : me(),
    amount: Math.min(Math.abs(n), 99999999),
  });
};
$("query").oninput = $("period").onchange = renderHistory;
Array.from($("kinds").children).forEach(
  (b, i) =>
    (b.onclick = () => {
      payment = !!i;
      update();
    }),
);
Array.from($("payers").children).forEach(
  (b, i) =>
    (b.onclick = () => {
      payer = i;
      update();
    }),
);
$("entry").oninput = update;
$("entry").onsubmit = async (event) => {
  event.preventDefault();
  const { amount, share, split, lines } = values();
  const title = payment ? "Возврат долга" : $("title").value.trim();
  if (!title) $("title").setCustomValidity("Укажите покупку");
  if (!amount)
    $("amount").setCustomValidity("Введите сумму от 0.01 до 999999.99");
  if (
    split === "custom" &&
    !payment &&
    amount &&
    !(share >= 0 && share <= amount)
  )
    $("share").setCustomValidity("Введите долю от 0 до " + format(amount));
  if (!$("entry").reportValidity()) return;
  $("save").disabled = true;
  if (
    await refresh({
      action: "entry",
      links: links.map(ref),
      data: {
        rev: editRev,
        category: payment ? "Другое" : $("category").value,
        id: editing,
        lines,
        title,
        amount,
        share,
        payer,
        split: payment ? "other" : split,
        date: $("date").value,
        kind: payment ? "payment" : "expense",
      },
    })
  ) {
    $("expense").close();
    toast(
      editing
        ? "Изменения сохранены"
        : payment
          ? "Возврат записан"
          : "Расход добавлен",
    );
    if (currentPage === "money") {
      resetHistory();
    }
    if (!hero.closest("[hidden]"))
      window.scrollTo({
        top: 0,
        behavior: motion.matches ? "smooth" : "instant",
      });
    if (!hero.closest("[hidden]"))
      setTimeout(celebrate, window.scrollY > 100 ? 320 : 0);
  }
  $("save").disabled = false;
};
$("connect").onclick = async () => {
  try {
    const links = await api("share");
    show(
      "Подключить телефон",
      links.length
        ? "Подключитесь к тому же Wi-Fi и отсканируйте код. Ссылка даёт полный доступ к журналу."
        : "Подключите компьютер к домашней сети.",
    );
    for (const link of links) {
      append($("content"), "img").src = link.image;
      append(
        $("content"),
        "button",
        "Скопировать ссылку · " + new URL(link.url).hostname,
      ).onclick = async (e) => {
        try {
          await navigator.clipboard.writeText(link.url);
          e.target.textContent = "Скопировано";
        } catch {
          prompt("Ссылка", link.url);
        }
      };
    }
  } catch (e) {
    warn("Не удалось загрузить QR-код. Проверьте подключение.");
  }
};
async function init() {
  const onboarding = location.hash && !localStorage.resident;
  $("balance").textContent = "—";
  $("state").textContent = "Подключаемся…";
  $("overview").inert = true;
  if (!window.cloudMode && location.hostname === "127.0.0.1")
    key = await (await fetch("/key", { headers: { "x-local": "1" } })).json();
  if (key) localStorage.keyToken = key;
  if (location.hash) history.replaceState(null, "", "/");
  if ((await refresh()) && onboarding) $("profile").click();
  setInterval(
    () => {
      if (!document.hidden && !$("save").disabled) refresh();
    },
    location.protocol === "https:" ? 15000 : 3500,
  );
}
