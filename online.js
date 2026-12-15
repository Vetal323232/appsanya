window.cloudMode = true;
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
