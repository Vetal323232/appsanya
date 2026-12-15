const $ = (id) => document.getElementById(id);
const icons = {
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
const today = () => {
  const d = new Date();
  return new Date(+d - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
};
let payment = false,
  payer = 0,
  editing,
  rows = [],
  filter = 0,
  key = location.hash.slice(1) || localStorage.keyToken,
  revision = 0;
const modal = document.querySelector("dialog");
function show(title, description) {
  $("modalTitle").textContent = title;
  $("content").replaceChildren();
  append($("content"), "p", description);
  modal.showModal();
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
    headers: { Authorization: "Bearer " + key },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(6000),
  });
  if (!response.ok)
    throw Error(
      response.status === 403
        ? "Для доступа откройте ссылку из QR-кода на компьютере."
        : "Не удалось обработать запись. Проверьте данные и обновите страницу.",
    );
  return response.json();
}
async function refresh(method, entry) {
  const current = ++revision;
  try {
    const updated = await api("entries", method, entry);
    if (current === revision) {
      warn();
      if (method || JSON.stringify(rows) !== JSON.stringify(updated)) {
        rows = updated;
        render();
      }
    }
    return true;
  } catch (error) {
    warn(
      error instanceof TypeError || error.name === "TimeoutError"
        ? "Нет связи с компьютером. Проверьте Wi-Fi и запущено ли приложение."
        : error.message,
    );
    if (method)
      show(
        "Изменения не подтверждены",
        "Проверьте историю после восстановления связи.",
      );
    return false;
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
  const net = rows.reduce(
    (sum, e) => sum + (e.payer === 0 ? 1 : -1) * e.share,
    0,
  );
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
  $("state").textContent =
    net === 0
      ? "Вы в расчёте"
      : net > 0
        ? "Саня должен Виталику"
        : "Виталик должен Сане";
  $("state").parentElement.classList.toggle("debt", !!net);
  const list = $("list");
  list.replaceChildren();
  const selected = rows
    .filter((e) => !filter || e.kind === ["", "expense", "payment"][filter])
    .sort((a, b) => b.date.localeCompare(a.date));
  if (!selected.length) {
    list.innerHTML =
      '<div class="empty"><img src="/receipt.svg" alt=""><h3>Здесь пока пусто</h3><p></p></div>';
    list.querySelector("p").textContent = filter
      ? "В этой категории ещё нет операций."
      : "Добавьте первую операцию, и она появится здесь.";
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
        : e.split === "half"
          ? "Поровну"
          : e.split === "other"
            ? "За другого"
            : "Свои доли",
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
  const edit = append($("content"), "button", "Изменить");
  edit.className = "primary";
  edit.onclick = () => {
    modal.close();
    reset(e);
    $("heading").scrollIntoView({ block: "start" });
  };
  append($("content"), "button", "Удалить").onclick = () => {
    show("Удалить операцию?", e.title + " · " + money(e.amount));
    append($("content"), "button", "Да, удалить").onclick = async () => {
      modal.close();
      if ((await refresh("DELETE", { id: e.id })) && editing === e.id) reset();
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
      render();
    }),
);
function values() {
  const amount = parse($("amount").value),
    split = $("split").value;
  const share =
    payment || split === "other"
      ? amount
      : split === "half"
        ? Math.floor(amount / 2)
        : parse($("share").value);
  return { amount, share, split };
}
function update() {
  for (const [id, index] of [
    ["kinds", Number(payment)],
    ["payers", payer],
  ]) {
    Array.from($(id).children).forEach((b, i) => {
      b.classList.toggle("active", index === i);
      b.setAttribute("aria-pressed", index === i);
    });
  }
  $("what").hidden = $("how").hidden = payment;
  $("title").required = !payment;
  $("who").textContent = payment ? "Кто вернул деньги?" : "Кто оплатил?";
  $("split").options[1].textContent = "Всё за " + (payer ? "Виталика" : "Саню");
  $("extra").hidden = payment || $("split").value !== "custom";
  $("extra").firstElementChild.textContent =
    "Доля " + (payer ? "Виталика" : "Сани") + " в CHF";
  $("save").textContent = editing
    ? "Сохранить изменения"
    : payment
      ? "＋ Добавить возврат"
      : "＋ Добавить расход";
  for (const id of ["amount", "share", "title"]) $(id).setCustomValidity("");
  const { amount, share } = values();
  $("preview").hidden = !(amount > 0 && share >= 0 && share <= amount);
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
function reset(e) {
  editing = e?.id;
  $("entry").reset();
  $("heading").textContent = editing ? "Изменить операцию" : "Новая операция";
  $("cancel").hidden = !editing;
  payment = e?.kind === "payment";
  payer = e?.payer ?? Number(localStorage.payer || 0);
  $("date").value = e?.date || today();
  $("split").value = e?.split || "half";
  if (e) {
    $("amount").value = format(e.amount);
    if (!payment) $("title").value = e.title;
    if (e.split === "custom") $("share").value = format(e.share);
  }
  update();
}
$("cancel").onclick = () => reset();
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
  const { amount, share, split } = values();
  const title = payment ? "Возврат долга" : $("title").value.trim();
  if (!title) $("title").setCustomValidity("Укажите покупку");
  if (!amount)
    $("amount").setCustomValidity("Введите сумму от 0.01 до 999999.99");
  if (amount && !(share >= 0 && share <= amount))
    $("share").setCustomValidity("Введите долю от 0 до " + format(amount));
  if (!$("entry").reportValidity()) return;
  $("save").disabled = true;
  if (
    await refresh("POST", {
      id: editing,
      title,
      amount,
      share,
      payer,
      split: payment ? "other" : split,
      date: $("date").value,
      kind: payment ? "payment" : "expense",
    })
  ) {
    if (!editing) localStorage.payer = payer;
    filter = 0;
    $("filter").querySelector("span").textContent = "Все";
    reset();
    render();
    $("list").scrollTop = 0;
    window.scrollTo({
      top: 0,
      behavior: motion.matches ? "smooth" : "instant",
    });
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
  reset();
  render();
  if (location.hostname === "127.0.0.1")
    key = await (await fetch("/key", { headers: { "x-local": "1" } })).json();
  if (key) localStorage.keyToken = key;
  if (location.hash) history.replaceState(null, "", "/");
  await refresh();
  setInterval(() => {
    if (!document.hidden && !$("save").disabled) refresh();
  }, 3500);
}
init();
