// Один индикатор для серверных страниц и ленивых маршрутов приложения.
// Наблюдаем за навигацией, не перехватывая ссылки, историю и запросы.
(() => {
  const labels = {
    ru: "Загружаем…", en: "Loading…", de: "Lädt…", fr: "Chargement…", es: "Cargando…",
    it: "Caricamento…", pt: "Carregando…", pl: "Wczytywanie…", uk: "Завантаження…",
    tr: "Yükleniyor…", nl: "Laden…", cs: "Načítání…", kk: "Жүктелуде…", zh: "加载中…", ja: "読み込み中…",
  };
  let pending;
  function finish() {
    if (!pending) return;
    clearTimeout(pending.show);
    clearTimeout(pending.label);
    clearTimeout(pending.timeout);
    pending.signal?.removeEventListener("abort", finish);
    pending.bar?.remove();
    pending = null;
  }
  function begin(spa, signal) {
    finish();
    if (signal?.aborted) return;
    const current = pending = { spa, signal };
    signal?.addEventListener("abort", finish, { once: true });
    current.show = setTimeout(() => {
      const bar = current.bar = document.createElement("div");
      bar.className = "route-loader";
      bar.setAttribute("role", "status");
      document.body.append(bar);
      current.label = setTimeout(() => {
        const label = document.createElement("span");
        label.textContent = labels[document.documentElement.lang] || labels.en;
        bar.append(label);
      }, 800);
    }, 120);
    // В старых браузерах отмена перехода не всегда порождает событие.
    current.timeout = setTimeout(finish, 45000);
  }

  if (window.navigation) {
    window.navigation.addEventListener("navigate", (e) => {
      if (e.destination.sameDocument || e.hashChange || e.downloadRequest != null) return;
      if (new URL(e.destination.url).origin === location.origin) begin(false, e.signal);
    });
  } else {
    window.addEventListener("click", (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      const link = e.target.closest?.("a[href]");
      if (!link || link.hasAttribute("download") || (link.target && link.target !== "_self")) return;
      if (link.origin !== location.origin || (link.pathname === location.pathname && link.search === location.search)) return;
      begin(false);
    });
    window.addEventListener("submit", (e) => {
      const target = e.submitter?.formTarget || e.target.target;
      if (e.defaultPrevented || (target && target !== "_self") || e.target.method === "dialog") return;
      const action = e.submitter?.hasAttribute("formaction") ? e.submitter.formAction : e.target.action;
      if (new URL(action).origin === location.origin) begin(false);
    });
    window.addEventListener("keydown", (e) => { if (e.key === "Escape" && !pending?.spa) finish(); });
  }
  window.addEventListener("racion:route-pending", () => begin(true));
  function finishRoute() {
    if (pending?.spa) finish();
  }
  window.addEventListener("racion:route-ready", finishRoute);
  // «Назад» во время загрузки модуля может вернуть уже отрисованный экран.
  window.addEventListener("popstate", finishRoute);
  window.addEventListener("pageswap", finish);
  window.addEventListener("pagehide", finish);
  window.addEventListener("pageshow", (e) => { if (e.persisted) finish(); });
})();
