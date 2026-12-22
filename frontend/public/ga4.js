// Одна и та же установка для HTML рецептов и приложения. В GA4 отключена
// улучшенная статистика, поэтому просмотры и события отправляем явно.
(function () {
  "use strict";
  if (location.hostname !== "racion.app" || document.querySelector('meta[name="private-table"]')) return;
  const id = "G-ZEB40NL4XZ";
  const prefix = /^\/(cs|de|en|es|fr|it|ja|kk|nl|pl|pt|tr|uk|zh)(?=\/|$)/;
  let started = false, previous = "", lastStep = "";

  function allowed() {
    const has = (name, value) => document.cookie.split(";").some(pair => pair.trim() === name + "=" + value);
    return has("racion_analytics", "1") && has("racion_analytics_choice", "1") && !has("racion_analytics", "0");
  }

  // Не копируем произвольный URL, заголовок документа, строку поиска или
  // фрагмент. Адреса личных недель, входа, профиля и приглашений не нужны.
  function page() {
    const match = location.pathname.match(prefix);
    const base = match ? match[0] : "";
    const path = location.pathname.slice(base.length).replace(/\/$/, "") || "/";
    const lang = match ? match[1] : "ru";
    if (path === "/") {
      return {page_location: location.origin + (base || "/"), page_title: "Racion · Menu", site_language: lang};
    }
    if (!/^\/(recipes|recipe|collection|collections|menu|kitchen|products|features|weaning|preserves|quick-pickles)(\/[a-z0-9_-]+)*$/.test(path)) return;
    if (path.includes("/u_") || document.querySelector('meta[name="robots"][content*="noindex" i]')) return;
    const url = location.origin + base + path;
    if (document.querySelector('link[rel="canonical"]')?.href !== url) return;
    return {page_location: url, page_title: "Racion · " + path.split("/")[1], site_language: lang};
  }

  function referrer() {
    try { return new URL(document.referrer).origin + "/"; } catch { return ""; }
  }

  // Оба счётчика получают один и тот же очищенный URL. Метрика запускает
  // Вебвизор только в публичных справочниках, вне приложения с анкетой.
  const ymId = 112818312;
  function startMetrika(publicArticle) {
    const ym = window.ym = function () { (ym.a = ym.a || []).push(arguments); };
    ym.l = Date.now();
    const script = document.createElement("script");
    script.async = true;
    script.referrerPolicy = "no-referrer";
    script.src = "https://mc.yandex.ru/metrika/tag.js?id=" + ymId;
    document.head.appendChild(script);
    ym(ymId, "init", {defer: true, webvisor: publicArticle, clickmap: publicArticle, accurateTrackBounce: publicArticle, trackLinks: false});
  }

  window.racionYmGoal = function (name) {
    if (!allowed() || !page() || !window.ym || !/^[a-z0-9_]+$/.test(name)) return;
    window.ym(ymId, "reachGoal", name);
  };

  function gtag() { window.dataLayer.push(arguments); }
  function view() {
    const p = page();
    if (!allowed()) {
      previous = lastStep = "";
      if (started) {
        window["ga-disable-" + id] = true;
        // Выгружаем уже запущенные библиотеки и их обработчики.
        location.reload();
      }
      return;
    }
    // Не выключаем очередь gtag на переходе к результату. В ней ещё
    // может ждать plan_created, если библиотека грузится медленно.
    if (!p) {
      previous = lastStep = "";
      return;
    }
    if (p.page_location === previous) return;
    window["ga-disable-" + id] = false;
    if (!started) {
      started = true;
      startMetrika(p.page_title !== "Racion · Menu" && !location.search && !location.hash);
      window.dataLayer = window.dataLayer || [];
      gtag("consent", "default", {analytics_storage: "granted", ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied"});
      // Задаём значения до gtag.js. При медленной загрузке тега браузер
      // к моменту инициализации может уже показывать личную неделю.
      gtag("set", {...p, send_page_view: false, page_referrer: referrer()});
      gtag("js", new Date());
      gtag("config", id, {
        ...p, page_referrer: referrer(), send_page_view: false,
        allow_google_signals: false, allow_ad_personalization_signals: false,
      });
      const script = document.createElement("script");
      script.async = true;
      script.referrerPolicy = "no-referrer";
      script.src = "https://www.googletagmanager.com/gtag/js?id=" + id;
      document.head.appendChild(script);
    }
    window.ym(ymId, "hit", p.page_location, {title: p.page_title, referer: previous || referrer()});
    gtag("event", "page_view", {...p, send_to: id, page_referrer: previous || referrer()});
    previous = p.page_location;
    lastStep = "";
  }

  // Только согласованный набор событий. Передача props целиком раскрыла бы
  // сведения об участниках, целях питания и идентификатор созданной недели.
  window.addEventListener("racion:table-start", () => {
    const p = page();
    if (!p || p.page_title !== "Racion · recipe" || !allowed()) return;
    view();
    gtag("event", "table_click", {...p, send_to: id, entry_point: "recipe"});
    window.racionYmGoal("table_click");
  });
  document.addEventListener("click", event => {
    const link = event.target.closest("a[data-plan-entry]");
    if (!link || event.defaultPrevented || !allowed() || link.origin !== location.origin) return;
    const p = page();
    const entry = link.dataset.planEntry;
    if (!p || (entry !== "recipe" && entry !== "collection") || p.page_title !== "Racion · " + entry) return;
    view();
    gtag("event", "planner_click", {...p, send_to: id, entry_point: entry});
    window.racionYmGoal("planner_click");
  });
  window.racionGaEvent = function (name, props = {}) {
    if (!["quiz_step", "plan_submit", "plan_created"].includes(name) || !allowed()) return;
    const p = page();
    if (!p || p.page_title !== "Racion · Menu") return;
    view();
    const fields = {...p, send_to: id, entry_point: ["recipe", "collection"].includes(props.source) ? props.source : "planner"};
    if (name === "quiz_step") {
      if (!Number.isInteger(props.step) || props.step < 1 || props.step > 7 || props.step === lastStep) return;
      fields.step_number = lastStep = props.step;
    }
    if (name === "plan_created" && typeof props.recipePreferred === "boolean") {
      fields.recipe_priority = props.recipePreferred ? 1 : 0;
      fields.recipe_included = props.recipeIncluded === true ? 1 : 0;
    }
    gtag("event", name, fields);
  };
  window.addEventListener("racion:route-ready", view);
  window.addEventListener("racion:analytics-choice", view);
  window.addEventListener("pageshow", view);
  view();
})();
