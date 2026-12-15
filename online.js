window.cloudMode = true;
const ratings = node($("hub"), "section", "ratings");
ratings.id = "ratings";
$("tiles").before(ratings);
let faceitState,
  ratingsRequest = false,
  checkedAt = 0,
  ratingsVersion = 0;
async function refreshRatings() {
  if (
    !window.signedIn ||
    currentPage !== "home" ||
    ratings.hidden ||
    document.hidden ||
    ratingsRequest ||
    Date.now() - checkedAt < 60000
  )
    return;
  ratingsRequest = true;
  const version = ratingsVersion;
  try {
    const result = await api("faceit");
    if (version === ratingsVersion) faceitState = result;
  } catch {
    if (version === ratingsVersion)
      faceitState = { ...faceitState, status: "offline" };
  } finally {
    checkedAt = Date.now();
    ratingsRequest = false;
  }
  drawRatings();
}
document.addEventListener("visibilitychange", refreshRatings);
setInterval(refreshRatings, 60000);
function eloTime(at) {
  return new Date(at).toLocaleString("ru-RU", {
    timeZone: "Europe/Zurich",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}
function eloLink(box, text, href) {
  const a = append(box, "a", text);
  a.href = href;
  a.target = "_blank";
  a.rel = "noopener noreferrer";
}
function eloDelta(row, history, i) {
  if (i < 1) return;
  const delta = history[i].elo - history[i - 1].elo;
  node(
    row,
    "span",
    delta > 0 ? "eloUp" : "eloDown",
    delta > 0 ? "+" + delta : "−" + Math.abs(delta),
  );
}
function eloSheet(player) {
  const { nickname, history = [], peak, since, updated, stale } = player;
  show(nickname, "Динамика Elo · CS2");
  const box = $("content");
  if (history.length) {
    const line = node(box, "div", "eloLine");
    append(line, "strong", player.elo + " Elo");
    eloDelta(line, history, history.length - 1);
    append(
      box,
      "p",
      "Рекорд с " +
        new Date(since).toLocaleDateString("ru-RU", {
          timeZone: "Europe/Zurich",
        }) +
        " · " +
        peak +
        " Elo",
    );
    if (history.length > 1) {
      const values = history.map((h) => h.elo);
      const min = Math.min(...values),
        max = Math.max(...values);
      const chart = document.createElementNS(
        "http://www.w3.org/2000/svg",
        "svg",
      );
      chart.setAttribute("viewBox", "0 0 320 82");
      chart.setAttribute("aria-hidden", "true");
      chart.setAttribute("class", "eloChart");
      const path = document.createElementNS(chart.namespaceURI, "polyline");
      path.setAttribute(
        "points",
        values
          .map(
            (v, i) =>
              5 +
              (310 * i) / (values.length - 1) +
              "," +
              (76 - (70 * (v - min)) / (max - min)),
          )
          .join(" "),
      );
      chart.append(path);
      box.append(chart);
    }
    hint(
      box,
      history.length === 1
        ? "Первый замер. Когда Elo изменится, здесь появится график."
        : "Разница между замерами. За это время могло пройти несколько матчей.",
    );
    if (stale)
      hint(box, "Нет новых данных. Последняя проверка · " + eloTime(updated));
    const log = node(box, "div", "eloLog");
    for (let i = history.length - 1; i >= 0; i--) {
      const row = node(log, "div", "eloLine");
      append(row, "small", eloTime(history[i].at));
      append(row, "b", history[i].elo);
      eloDelta(row, history, i);
    }
  } else hint(box, "Пока нет данных о рейтинге.");
  eloLink(
    append(box, "p"),
    "Открыть профиль FACEIT ↗",
    "https://www.faceit.com/ru/players/" + encodeURIComponent(nickname),
  );
  if (faceitState.source === "elotrack")
    eloLink(
      append(box, "p"),
      "Источник · elotrack ↗",
      "https://elotrack.eu/obs-widget",
    );
}
function drawRatings() {
  ratings.replaceChildren();
  const { players, status, updated } = faceitState || {};
  if (status === "disabled" || !players) return;
  const top = node(ratings, "div", "top");
  append(top, "h2", "FACEIT · CS2");
  const clock = updated
    ? new Date(updated).toLocaleTimeString("ru-RU", {
        hour: "2-digit",
        minute: "2-digit",
      })
    : "";
  btn(
    top,
    status === "ok" ? "Обновлено в " + clock : "Подробнее",
    faceitSettings,
    "ratingSetup",
    "next",
  );
  const grid = node(ratings, "div", "ratingPair");
  for (const [idx, player] of players.entries()) {
    const link = btn(grid, "", () => eloSheet(player), "rating");
    link.setAttribute("aria-haspopup", "dialog");
    append(link, "strong", player.nickname);
    append(link, "small", names[idx]);
    const score = node(link, "div", "score");
    const lvl = player.level;
    const level = append(score, "b", lvl || "–");
    level.setAttribute(
      "aria-label",
      lvl ? "Уровень " + lvl : "Уровень неизвестен",
    );
    const caption = player.elo
      ? player.elo + " Elo"
      : player.status === "missing"
        ? "Нет профиля"
        : player.status === "unrated"
          ? "Нет рейтинга"
          : "Нет данных";
    append(score, "span", caption);
    if (lvl) {
      const limits = [
        0, 100, 501, 751, 901, 1051, 1201, 1351, 1531, 1751, 2001,
      ];
      const next = limits[lvl + 1];
      const bar = append(link, "progress");
      bar.max = next ? next - limits[lvl] : 1;
      bar.value = next ? Math.max(0, player.elo - limits[lvl]) : 1;
      bar.setAttribute("aria-label", "Прогресс уровня " + lvl);
      append(
        link,
        "small",
        next
          ? "До уровня " +
              (lvl + 1) +
              " · " +
              Math.max(0, next - player.elo) +
              " Elo"
          : "Максимальный уровень",
      );
      const line = node(
        link,
        "small",
        "eloLine",
        player.history?.length > 1 ? "Рекорд " + player.peak : "Первый замер",
      );
      if (player.history?.length > 1)
        eloDelta(line, player.history, player.history.length - 1);
      if (player.stale)
        append(
          link,
          "small",
          player.updated ? "За " + eloTime(player.updated) : "Нет обновления",
        );
    }
  }
  if (status !== "ok")
    hint(
      ratings,
      status === "invalid"
        ? "Проверь ключ FACEIT в настройках."
        : "Часть данных недоступна. Повторим запрос автоматически.",
    );
}
function faceitSettings() {
  const connected = faceitState?.source === "faceit";
  show(
    "FACEIT · CS2",
    "На открытой главной проверяем Elo примерно раз в пять минут. Нажми на игрока, чтобы увидеть последние 40 замеров с изменениями и рекорд с начала наблюдений.",
  );
  const box = $("content");
  if (connected) hint(box, "Источник данных · FACEIT Data API");
  else {
    eloLink(
      append(box, "p"),
      "Источник · elotrack ↗",
      "https://elotrack.eu/obs-widget",
    );
    hint(
      box,
      "Для проверки нужны только публичные ники. Вход в FACEIT не требуется. Данные могут обновляться с задержкой.",
    );
  }
  if (me() !== 0) return;
  const options = node(box, "details", "eloOptions");
  append(
    options,
    "summary",
    connected ? "Управление ключом FACEIT" : "Свой ключ FACEIT · необязательно",
  );
  eloLink(
    append(options, "p"),
    "Открыть FACEIT Developers ↗",
    "https://developers.faceit.com/",
  );
  hint(
    options,
    "В App Studio создай приложение. Открой API Keys и создай ключ Server side для Data API. Ключ сохранится в зашифрованном виде на сервере.",
  );
  const form = node(options, "form", "editor");
  const input = field(
    form,
    "apiKey",
    connected ? "Новый ключ" : "Серверный ключ",
    { type: "password", required: true, max: 256 },
  );
  input.autocomplete = "off";
  input.spellcheck = false;
  modal.addEventListener(
    "close",
    () => {
      input.value = "";
    },
    { once: true },
  );
  const save = node(
    form,
    "button",
    "primary",
    connected ? "Заменить ключ" : "Подключить Elo",
  );
  async function changeKey(payload) {
    save.disabled = true;
    try {
      const result = await api("faceit", "POST", payload);
      if (!["ok", "removed"].includes(result.status)) {
        toast(
          {
            invalid: "Проверь серверный ключ FACEIT",
            missing: "Оба профиля не найдены",
            retry: "Повтори через несколько секунд",
          }[result.status] || "FACEIT сейчас недоступен",
          true,
        );
        return;
      }
      input.value = "";
      ratingsVersion++;
      faceitState = payload.remove
        ? { ...faceitState, source: "elotrack" }
        : result;
      checkedAt = payload.remove ? 0 : Date.now();
      drawRatings();
      if (payload.remove) refreshRatings();
      if (form.isConnected) modal.close();
      toast(payload.remove ? "Ключ удалён" : "FACEIT подключён");
    } catch {
      toast("Нет связи. Повтори позже.", true);
    } finally {
      save.disabled = false;
    }
  }
  form.onsubmit = (e) => {
    e.preventDefault();
    changeKey({ key: input.value.trim() });
  };
  if (connected)
    btn(
      options,
      "Вернуться к elotrack",
      () => {
        if (
          confirm(
            "Удалить ключ и получать Elo через elotrack? История сохранится.",
          )
        )
          changeKey({ remove: true });
      },
      "danger",
    );
}
const invite = location.hash.slice(1) || localStorage.keyToken;
history.replaceState(null, "", location.pathname + location.search);
key = null;
const loginPane = node(document.body, "section", "loginPane");
document.body.classList.add("locked");
let installEvent;
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  installEvent = e;
});
function install(parent) {
  if (matchMedia("(display-mode: standalone)").matches || navigator.standalone)
    return;
  const b = btn(
    parent,
    "На главный экран",
    async () => {
      if (installEvent) {
        const prompt = installEvent;
        installEvent = null;
        await prompt.prompt();
        return;
      }
      const help =
        parent.querySelector(".installHelp") ||
        node(parent, "p", "installHelp");
      help.textContent =
        "iPhone: откройте в Safari → Поделиться → На экран «Домой» → Открывать как веб-приложение. Android: откройте в Chrome → ⋮ → Добавить на главный экран → Установить.";
    },
    "flat",
    "download",
  );
  window.addEventListener("appinstalled", () => (b.hidden = true), {
    once: true,
  });
}
async function auth(action, data = {}) {
  const response = await fetch("/auth", {
    method: "POST",
    headers: { "X-Flat": "1", "Content-Type": "application/json" },
    body: JSON.stringify({ action, ...data }),
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok)
    throw Error(
      response.status === 429
        ? "Слишком много попыток. Подождите минимум 15 минут."
        : response.status === 409
          ? "Сначала откройте личный QR-код и задайте PIN."
          : response.status === 403
            ? "Проверьте выбранное имя и PIN."
            : "Не удалось войти. Попробуйте ещё раз.",
    );
  return response.json();
}
function pinForm(parent, action, id) {
  const form = node(parent, "form", "pinForm");
  const changing = action === "change",
    login = action === "login";
  function input(label, fresh) {
    const box = append(form, "label", label);
    const el = append(box, "input");
    Object.assign(el, {
      type: "password",
      inputMode: "numeric",
      pattern: "[0-9]{6}",
      maxLength: 6,
      required: true,
      autocomplete: fresh ? "new-password" : "current-password",
      placeholder: "••••••",
    });
    el.oninput = () => {
      el.value = el.value.replace(/[^0-9]/g, "");
      error.textContent = "";
    };
    return el;
  }
  const old = changing && input("Текущий PIN", false);
  const pin = input(login ? "PIN-код" : "Новый PIN из 6 цифр", !login);
  const confirm = !login && input("Повторите PIN", true);
  const error = node(form, "div", "pinError");
  error.setAttribute("role", "alert");
  const submit = node(
    form,
    "button",
    "primary",
    login ? "Войти" : changing ? "Сохранить PIN" : "Создать PIN и войти",
  );
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (confirm && pin.value !== confirm.value) {
      error.textContent = "Коды не совпадают";
      return;
    }
    submit.disabled = true;
    try {
      const account = login
        ? Number(parent.querySelector(".active").dataset.id)
        : id;
      await auth(action, {
        account,
        pin: pin.value,
        old: old?.value,
        invite: action === "setup" ? invite : undefined,
      });
      localStorage.removeItem("keyToken");
      localStorage.sessionChange = Date.now();
      location.replace("/");
    } catch (err) {
      error.textContent =
        err.name === "Error"
          ? err.message
          : "Проверьте интернет и повторите вход.";
      submit.disabled = false;
    }
  };
}
function locked(status) {
  loginPane.replaceChildren();
  loginPane.append(document.querySelector(".brand").cloneNode(true));
  const setup = status.setup !== undefined;
  node(
    loginPane,
    "h1",
    "",
    setup ? names[status.setup] + ", задайте PIN" : "Кто входит?",
  );
  if (setup)
    hint(
      loginPane,
      "Код понадобится только при входе на новом устройстве или после выхода.",
    );
  else {
    const people = node(loginPane, "div", "choice");
    const choose = (id) =>
      Array.from(people.children).forEach((b, n) => {
        b.classList.toggle("active", n === id);
        b.setAttribute("aria-pressed", n === id);
      });
    names.forEach((name, n) => {
      const b = btn(people, name, () => {
        choose(n);
        loginPane.querySelector("input").value = "";
      });
      b.dataset.id = n;
      const img = append(b, "img");
      img.src = n ? "/s.svg" : "/v.svg";
      img.alt = "";
      b.prepend(img);
    });
    choose(status.suggested >= 0 ? status.suggested : me());
  }
  pinForm(loginPane, setup ? "setup" : "login", status.setup);
  if (!setup)
    hint(
      loginPane,
      "Впервые здесь? Для создания PIN откройте свою личную ссылку или отсканируйте QR-код.",
    );
  install(loginPane);
}
window.addEventListener("storage", (e) => {
  if (e.key === "sessionChange") location.reload();
});
window.addEventListener("pageshow", (e) => {
  if (e.persisted) location.reload();
});
async function online() {
  const status = await auth("status", { invite });
  if (status.account === undefined) return locked(status);
  const { account } = status;
  localStorage.removeItem("keyToken");
  localStorage.resident = account;
  document.body.classList.remove("locked");
  loginPane.remove();
  $("connect").hidden = true;
  window.signedIn = true;
  profile();
  $("profile").onclick = () => {
    show(names[account], "Вход сохраняется на этом устройстве.");
    btn($("content"), "Настроить главную", homeSettings, "flat", "filter");
    btn($("content"), "Напоминания", notifications, "", "clock");
    btn($("content"), "FACEIT · CS2", faceitSettings);
    install($("content"));
    btn($("content"), "Изменить PIN", () => {
      show(
        "Изменить PIN",
        "После смены кода остальные устройства выйдут из этого профиля.",
      );
      pinForm($("content"), "change", account);
    });
    btn(
      $("content"),
      "Выйти",
      async () => {
        try {
          await auth("logout");
          localStorage.sessionChange = Date.now();
          location.replace("/");
        } catch {
          toast("Нет связи. Повторите выход.", true);
        }
      },
      "danger",
    );
  };
  route(requestedPage(), false);
  await init();
}
online().catch(() => {
  hint(loginPane, "Не удалось подключиться. Проверьте интернет.");
  btn(loginPane, "Повторить", () => location.reload());
});
