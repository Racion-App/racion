// Автоматический запуск в регионе и явное согласие посетителя хранятся отдельно.
(function () {
  if (document.querySelector('meta[name="private-table"]')) return;
  var T = {
    ru: {
      title: "Аналитика", ok: "Хорошо", settings: "Настройки", save: "Сохранить", disable: "Отключить всё", close: "Закрыть",
      site: "Статистика сайта", info: "Рацион считает просмотры и шаги анкеты.", metrika: "Рацион и Яндекс Метрика используют cookie для статистики посещений.",
      extra: "Расширенная аналитика", details: "Яндекс Метрика, Вебвизор в каталоге и Google Analytics.", more: "Подробнее",
      ask: "Нажимая «Хорошо», вы соглашаетесь на Яндекс Метрику с Вебвизором и Google Analytics.",
      active: "Включены Яндекс Метрика, Google Analytics и Вебвизор в каталоге. «Хорошо» означает согласие."
    },
    en: {
      title: "Analytics", ok: "OK", settings: "Settings", save: "Save", disable: "Disable all", close: "Close",
      site: "Site analytics", info: "Racion counts page views and steps in the planner.", metrika: "Racion and Yandex Metrica use cookies to measure site traffic.",
      extra: "Additional analytics", details: "Yandex Metrica, Webvisor session recordings in the catalog and Google Analytics.", more: "Learn more",
      ask: "Choose OK to agree to Yandex Metrica with Webvisor and Google Analytics.",
      active: "Yandex Metrica with Webvisor and Google Analytics are on. OK confirms your consent."
    },
    de: {
      title: "Analyse", ok: "OK", settings: "Einstellungen", save: "Speichern", disable: "Alles abschalten", close: "Schließen",
      site: "Website-Statistik", info: "Racion zählt Aufrufe und Schritte im Menüplaner.", metrika: "Racion und Yandex Metrica nutzen Cookies für die Besuchsstatistik.",
      extra: "Erweiterte Analyse", details: "Yandex Metrica, Webvisor-Aufzeichnungen im Katalog und Google Analytics.", more: "Mehr erfahren",
      ask: "Mit OK stimmst du Yandex Metrica mit Webvisor und Google Analytics zu.",
      active: "Yandex Metrica mit Webvisor und Google Analytics sind aktiv. OK bestätigt deine Zustimmung."
    },
    fr: {
      title: "Statistiques", ok: "D’accord", settings: "Paramètres", save: "Enregistrer", disable: "Tout désactiver", close: "Fermer",
      site: "Statistiques du site", info: "Racion compte les vues et les étapes du questionnaire.", metrika: "Racion et Yandex Metrica utilisent des cookies pour mesurer les visites.",
      extra: "Analyse avancée", details: "Yandex Metrica, enregistrements Webvisor dans le catalogue et Google Analytics.", more: "En savoir plus",
      ask: "En choisissant « D’accord », vous acceptez Yandex Metrica avec Webvisor et Google Analytics.",
      active: "Yandex Metrica avec Webvisor et Google Analytics sont actifs. « D’accord » confirme votre consentement."
    },
    es: {
      title: "Estadísticas", ok: "Vale", settings: "Ajustes", save: "Guardar", disable: "Desactivar todo", close: "Cerrar",
      site: "Estadísticas del sitio", info: "Racion cuenta las vistas y los pasos del cuestionario.", metrika: "Racion y Yandex Metrica usan cookies para medir las visitas.",
      extra: "Análisis avanzado", details: "Yandex Metrica, grabaciones de Webvisor en el catálogo y Google Analytics.", more: "Más información",
      ask: "Al pulsar «Vale», aceptas Yandex Metrica con Webvisor y Google Analytics.",
      active: "Yandex Metrica con Webvisor y Google Analytics están activos. «Vale» confirma tu consentimiento."
    },
    it: {
      title: "Statistiche", ok: "OK", settings: "Impostazioni", save: "Salva", disable: "Disattiva tutto", close: "Chiudi",
      site: "Statistiche del sito", info: "Racion conta le visualizzazioni e i passaggi del questionario.", metrika: "Racion e Yandex Metrica usano i cookie per misurare le visite.",
      extra: "Analisi avanzata", details: "Yandex Metrica, registrazioni di Webvisor nel catalogo e Google Analytics.", more: "Altre informazioni",
      ask: "Con OK accetti Yandex Metrica con Webvisor e Google Analytics.",
      active: "Yandex Metrica con Webvisor e Google Analytics sono attivi. OK conferma il tuo consenso."
    },
    pl: {
      title: "Analityka", ok: "OK", settings: "Ustawienia", save: "Zapisz", disable: "Wyłącz wszystko", close: "Zamknij",
      site: "Statystyki strony", info: "Racion liczy odsłony i kroki w ankiecie.", metrika: "Racion i Yandex Metrica używają plików cookie do pomiaru ruchu.",
      extra: "Rozszerzona analityka", details: "Yandex Metrica, nagrania Webvisora w katalogu i Google Analytics.", more: "Więcej informacji",
      ask: "Klikając OK, zgadzasz się na Yandex Metrica z Webvisorem i Google Analytics.",
      active: "Yandex Metrica z Webvisorem i Google Analytics są włączone. OK oznacza zgodę."
    },
    nl: {
      title: "Statistieken", ok: "Oké", settings: "Instellingen", save: "Opslaan", disable: "Alles uitzetten", close: "Sluiten",
      site: "Sitestatistieken", info: "Racion telt paginaweergaven en stappen in de vragenlijst.", metrika: "Racion en Yandex Metrica gebruiken cookies om bezoeken te meten.",
      extra: "Uitgebreide analyse", details: "Yandex Metrica, Webvisor-opnames in de catalogus en Google Analytics.", more: "Meer informatie",
      ask: "Met Oké ga je akkoord met Yandex Metrica met Webvisor en Google Analytics.",
      active: "Yandex Metrica met Webvisor en Google Analytics staan aan. Met Oké geef je toestemming."
    },
    cs: {
      title: "Analytika", ok: "OK", settings: "Nastavení", save: "Uložit", disable: "Vypnout vše", close: "Zavřít",
      site: "Statistiky webu", info: "Racion počítá zobrazení a kroky v dotazníku.", metrika: "Racion a Yandex Metrica používají cookies k měření návštěvnosti.",
      extra: "Rozšířená analytika", details: "Yandex Metrica, záznamy Webvisoru v katalogu a Google Analytics.", more: "Více informací",
      ask: "Kliknutím na OK souhlasíte s Yandex Metrica s Webvisorem a Google Analytics.",
      active: "Yandex Metrica s Webvisorem a Google Analytics jsou aktivní. OK potvrzuje váš souhlas."
    },
    pt: {
      title: "Estatísticas", ok: "OK", settings: "Definições", save: "Guardar", disable: "Desativar tudo", close: "Fechar",
      site: "Estatísticas do site", info: "O Racion conta visualizações e passos do questionário.", metrika: "O Racion e o Yandex Metrica usam cookies para medir as visitas.",
      extra: "Análise avançada", details: "Yandex Metrica, gravações do Webvisor no catálogo e Google Analytics.", more: "Saiba mais",
      ask: "Ao escolher OK, aceita o Yandex Metrica com Webvisor e o Google Analytics.",
      active: "O Yandex Metrica com Webvisor e o Google Analytics estão ativos. OK confirma o seu consentimento."
    },
    uk: {
      title: "Аналітика", ok: "Добре", settings: "Налаштування", save: "Зберегти", disable: "Вимкнути все", close: "Закрити",
      site: "Статистика сайту", info: "Раціон рахує перегляди й кроки анкети.", metrika: "Раціон і Яндекс Метрика використовують cookie для статистики відвідувань.",
      extra: "Розширена аналітика", details: "Яндекс Метрика, Вебвізор у каталозі та Google Analytics.", more: "Докладніше",
      ask: "Натискаючи «Добре», ви погоджуєтеся на Яндекс Метрику з Вебвізором і Google Analytics.",
      active: "Яндекс Метрика з Вебвізором і Google Analytics увімкнені. «Добре» означає згоду."
    },
    tr: {
      title: "Analiz", ok: "Tamam", settings: "Ayarlar", save: "Kaydet", disable: "Tümünü kapat", close: "Kapat",
      site: "Site istatistikleri", info: "Racion sayfa görüntülemelerini ve anket adımlarını sayar.", metrika: "Racion ve Yandex Metrica ziyaretleri ölçmek için çerez kullanır.",
      extra: "Gelişmiş analiz", details: "Yandex Metrica, katalogda Webvisor kayıtları ve Google Analytics.", more: "Ayrıntılar",
      ask: "Tamam’a dokunarak Webvisor içeren Yandex Metrica ve Google Analytics’i kabul edersiniz.",
      active: "Yandex Metrica, Webvisor ve Google Analytics açık. Tamam’a dokunarak onay verirsiniz."
    },
    kk: {
      title: "Аналитика", ok: "Жақсы", settings: "Баптаулар", save: "Сақтау", disable: "Бәрін өшіру", close: "Жабу",
      site: "Сайт статистикасы", info: "Рацион қаралымдар мен сауалнама қадамдарын санайды.", metrika: "Рацион мен Яндекс Метрика кіру статистикасы үшін cookie файлдарын қолданады.",
      extra: "Кеңейтілген аналитика", details: "Яндекс Метрика, каталогтағы Вебвизор жазбалары және Google Analytics.", more: "Толығырақ",
      ask: "«Жақсы» түймесін бассаңыз, Яндекс Метрика, Вебвизор және Google Analytics қызметтеріне келісесіз.",
      active: "Яндекс Метрика, Вебвизор және Google Analytics қосулы. «Жақсы» түймесі келісімді растайды."
    },
    zh: {
      title: "统计分析", ok: "好的", settings: "设置", save: "保存", disable: "全部关闭", close: "关闭",
      site: "网站统计", info: "Racion 统计浏览量和问卷步骤。", metrika: "Racion 和 Yandex Metrica 使用 Cookie 统计访问量。",
      extra: "高级分析", details: "Yandex Metrica、食谱目录中的 Webvisor 访问录像和 Google Analytics。", more: "了解更多",
      ask: "点击“好的”表示同意使用 Yandex Metrica、Webvisor 和 Google Analytics。",
      active: "Yandex Metrica、Webvisor 和 Google Analytics 已开启。点击“好的”表示同意。"
    },
    ja: {
      title: "アクセス解析", ok: "OK", settings: "設定", save: "保存", disable: "すべて無効にする", close: "閉じる",
      site: "サイトの統計", info: "Racion は閲覧数とアンケートの進捗を集計します。", metrika: "Racion と Yandex Metrica は Cookie を使って訪問数を集計します。",
      extra: "詳細な分析", details: "Yandex Metrica、カタログ内の Webvisor 操作記録、Google Analytics を使用します。", more: "詳細",
      ask: "「OK」を押すと、Yandex Metrica、Webvisor、Google Analytics の利用に同意します。",
      active: "Yandex Metrica、Webvisor、Google Analytics は有効です。「OK」で同意を確認します。"
    }
  };
  function labels() {
    var code = lang();
    var url = (code === "ru" ? "" : "/" + code) + "/privacy";
    return { ...T[code], url };
  }
  // язык: префикс адреса → выбранный в приложении → язык браузера → атрибут html (в index.html он всегда ru,
  // поэтому последним). Префикс первый: на /en/plan/… отдаётся русская оболочка приложения, и без него
  // англоязычный посетитель видел уведомление по-русски.
  function lang() {
    var p = (location.pathname.split("/")[1] || "").toLowerCase();
    if (/^[a-z]{2}$/.test(p) && T[p]) return p;
    var s = "";
    try { s = (localStorage.getItem("racion.lang") || "").replace(/"/g, ""); } catch (e) { /* приватный режим */ }
    if (T[s]) return s;
    var m = document.documentElement.lang || "";
    if (T[m] && m !== "ru") return m;
    var b = ((navigator.language || "").split("-")[0] || "").toLowerCase();
    if (T[b]) return b;
    return T[m] ? m : "en";
  }
  var deniedHere = false, siteOnlyHere = false;
  function decision() {
    var cookies;
    try { cookies = document.cookie.split(";").map(function (pair) { return pair.trim(); }); }
    catch (e) { return "denied"; }
    if (deniedHere || cookies.includes("racion_analytics=0") || cookies.includes("racion_analytics_choice=0")) return "denied";
    try {
      if (Number(localStorage.getItem("racion.analytics.deniedUntil")) > Date.now()) return "denied";
      if (Number(localStorage.getItem("racion.analytics.siteOnlyUntil")) > Date.now()) return "basic";
    } catch (e) { /* запись cookie всё ещё может быть доступна */ }
    if (siteOnlyHere || cookies.includes("racion_analytics_choice=basic")) return "basic";
    if (cookies.includes("racion_analytics=1") && cookies.includes("racion_analytics_choice=1")) return "granted";
    return "pending";
  }
  window.racionAnalyticsChoice = decision;
  // Отсутствие ответа сервера никогда не включает внешние счётчики.
  var policy, mode = "off";
  window.racionAnalyticsPolicy = function () {
    if (!policy) {
      policy = fetch("/api/analytics-policy", {cache: "no-store", referrerPolicy: "no-referrer"})
        .then(function (res) { return res.ok ? res.json() : null; })
        .then(function (data) {
          if (decision() !== "pending") return "off";
          mode = data?.fullAnalytics === true ? "full" : data?.basicMetrika === true ? "metrika" : "off";
          var el = document.querySelector("[data-analytics-info]");
          if (el) el.textContent = notice(labels());
          // Там, где ждём выбора, отказ доступен на первом экране.
          if (mode === "full") document.querySelector(".consent [data-decline]")?.remove();
          return mode;
        })
        .catch(function () { return "off"; });
    }
    return policy;
  };
  function notice(t) {
    if (mode === "full") return t.active;
    if (mode === "metrika") return t.metrika + " " + t.ask;
    return t.ask;
  }
  var panel;
  function closePanel() {
    if (!panel) return;
    panel.close();
    panel.remove();
    panel = null;
  }
  var sizeObserver;
  function dismiss() {
    if (sizeObserver) sizeObserver.disconnect();
    document.querySelector(".consent")?.remove();
    document.documentElement.style.removeProperty("--consent-height");
  }
  function sync(close) {
    var value = decision();
    if (value === "denied") {
      try { localStorage.removeItem("racion.sid"); } catch (e) { /* хранилище закрыто */ }
    }
    if (value !== "pending" && close === true) { closePanel(); dismiss(); }
    window.dispatchEvent(new Event("racion:analytics-choice"));
  }
  function set(v) {
    deniedHere = v === "0";
    siteOnlyHere = v === "basic";
    var attrs = "; path=/; max-age=31536000; SameSite=Lax" + (location.protocol === "https:" ? "; Secure" : "");
    try {
      document.cookie = "racion_analytics=" + v + attrs;
      document.cookie = "racion_analytics_choice=" + v + attrs;
    } catch (e) { /* остаётся выбор в этой вкладке */ }
    try {
      // Если браузер не сохранил отказ в cookie, используем резервную запись.
      if (deniedHere && !/(?:^|;\s*)racion_analytics=0(?:;|$)/.test(document.cookie)) {
        localStorage.setItem("racion.analytics.deniedUntil", String(Date.now() + 31536000000));
      } else {
        localStorage.removeItem("racion.analytics.deniedUntil");
      }
      if (siteOnlyHere && !document.cookie.split(";").some(function (pair) { return pair.trim() === "racion_analytics_choice=basic"; })) {
        localStorage.setItem("racion.analytics.siteOnlyUntil", String(Date.now() + 31536000000));
      } else {
        localStorage.removeItem("racion.analytics.siteOnlyUntil");
      }
    } catch (e) { /* приватный режим */ }
    sync();
    try { localStorage.setItem("racion.analytics.changed", v + ":" + String(Date.now())); } catch (e) { /* приватный режим */ }
  }
  function apply(v) {
    closePanel();
    dismiss();
    set(v);
  }
  function settings() {
    if (panel) return;
    var t = labels(), choice = decision();
    var site = choice !== "denied", extra = choice === "granted" || (choice === "pending" && mode === "full");
    var touched = false;
    function toggle(key, name, desc) {
      return '<button class="switch" type="button" role="switch" data-switch="' + key + '" aria-label="' + name + '" aria-describedby="analytics-' + key + '">' +
        '<span class="switch__text">' + name + '<span class="switch__sub" id="analytics-' + key + '">' + desc + '</span></span>' +
        '<span class="switch__track" aria-hidden="true"><span class="switch__knob"></span></span></button>';
    }
    panel = document.createElement("dialog");
    panel.className = "analytics-settings";
    panel.setAttribute("aria-labelledby", "analytics-heading");
    panel.innerHTML = '<div class="analytics-settings__head"><strong id="analytics-heading">' + t.title + '</strong>' +
      '<button class="analytics-settings__close" type="button" data-c="close" aria-label="' + t.close + '">×</button></div>' +
      toggle("site", t.site, t.info) + toggle("extra", t.extra, t.details) +
      '<a href="' + t.url + '#analytics">' + t.more + '</a>' +
      '<div class="consent__btns"><button type="button" class="btn btn-soft" data-c="0">' + t.disable + '</button>' +
      '<button type="button" class="btn btn-primary" data-c="save">' + t.save + '</button></div>';
    var first = panel.querySelector('[data-switch="site"]'), second = panel.querySelector('[data-switch="extra"]');
    function update() {
      first.setAttribute("aria-checked", String(site));
      second.setAttribute("aria-checked", String(extra));
      second.disabled = !site;
    }
    first.onclick = function () {
      touched = true;
      site = !site;
      if (!site) extra = false;
      update();
    };
    second.onclick = function () { touched = true; extra = !extra; update(); };
    panel.querySelector('[data-c="close"]').onclick = closePanel;
    panel.querySelector('[data-c="0"]').onclick = function () { apply("0"); };
    panel.querySelector('[data-c="save"]').onclick = function () { apply(!site ? "0" : extra ? "1" : "basic"); };
    panel.querySelector("a").onclick = closePanel;
    panel.oncancel = function (e) { e.preventDefault(); closePanel(); };
    update();
    document.body.appendChild(panel);
    panel.showModal();
    if (choice === "pending") {
      window.racionAnalyticsPolicy().then(function (value) {
        if (value !== "full" || touched || !first.isConnected || decision() !== "pending") return;
        extra = true;
        update();
      });
    }
  }
  function show() {
    if (document.querySelector(".consent")) return;
    var t = labels(), d = document.createElement("div");
    d.className = "consent"; d.setAttribute("role", "region"); d.setAttribute("aria-label", t.title);
    d.innerHTML = '<div class="consent__text"><span data-analytics-info aria-live="polite">' + notice(t) + '</span> <a href="' + t.url + '#analytics">' + t.more + '</a></div>' +
      '<div class="consent__btns"><button type="button" class="btn btn-soft btn-sm" aria-haspopup="dialog" data-c="settings">' + t.settings + '</button>' +
      '<button type="button" class="btn btn-soft btn-sm" data-decline>' + t.disable + '</button>' +
      '<button type="button" class="btn btn-primary btn-sm" data-c="ok">' + t.ok + '</button></div>';
    d.querySelector('[data-c="settings"]').onclick = settings;
    d.querySelector("[data-decline]").onclick = function () { apply("0"); };
    d.querySelector('[data-c="ok"]').onclick = function () {
      if (decision() === "pending") apply("1");
      else dismiss();
    };
    document.body.appendChild(d);
    function measure() {
      if (d.isConnected) document.documentElement.style.setProperty("--consent-height", d.offsetHeight + "px");
    }
    measure();
    if (window.ResizeObserver) {
      sizeObserver = new ResizeObserver(measure);
      sizeObserver.observe(d);
    }
  }
  var change = document.querySelector("[data-change-analytics]");
  if (change) change.addEventListener("click", settings);
  window.addEventListener("storage", function(e) {
    if (e.key !== "racion.analytics.changed") return;
    deniedHere = !!e.newValue && e.newValue.startsWith("0:");
    siteOnlyHere = !!e.newValue && e.newValue.startsWith("basic:");
    sync(true);
  });
  window.addEventListener("pageshow", sync);
  document.addEventListener("visibilitychange", function() { if (!document.hidden) sync(); });
  if (decision() === "pending") show();
  sync();
})();
