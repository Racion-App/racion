// Автоматический запуск в регионе и явное согласие посетителя хранятся отдельно.
(function () {
  if (document.querySelector('meta[name="private-table"]')) return;
  var T = {
    ru: {
      renew: "Мы сбросили настройки аналитики. Кнопка «Хорошо» включит статистику Рациона, Яндекс Метрику с Вебвизором и Google Analytics.",
      title: "Аналитика", ok: "Хорошо", settings: "Настройки", save: "Сохранить", disable: "Отключить всё", close: "Закрыть",
      site: "Статистика сайта", info: "Рацион считает просмотры и шаги анкеты.", metrika: "Рацион и Яндекс Метрика используют cookie для статистики посещений.",
      extra: "Расширенная аналитика", details: "Яндекс Метрика, Вебвизор в каталоге и Google Analytics.", more: "Подробнее",
      ask: "Нажимая «Хорошо», вы соглашаетесь на Яндекс Метрику с Вебвизором и Google Analytics.",
      active: "Включены Яндекс Метрика, Google Analytics и Вебвизор в каталоге. «Хорошо» означает согласие."
    },
    en: {
      renew: "Please choose again. Analytics is off. Select “OK” to enable Racion analytics, Yandex Metrica with Webvisor and Google Analytics.",
      title: "Analytics", ok: "OK", settings: "Settings", save: "Save", disable: "Disable all", close: "Close",
      site: "Site analytics", info: "Racion counts page views and steps in the planner.", metrika: "Racion and Yandex Metrica use cookies to measure site traffic.",
      extra: "Additional analytics", details: "Yandex Metrica, Webvisor session recordings in the catalog and Google Analytics.", more: "Learn more",
      ask: "Choose OK to agree to Yandex Metrica with Webvisor and Google Analytics.",
      active: "Yandex Metrica with Webvisor and Google Analytics are on. OK confirms your consent."
    },
    de: {
      renew: "Bitte wählen Sie erneut. Die Analyse ist ausgeschaltet. Mit „OK“ aktivieren Sie die Statistik von Racion, Yandex Metrica mit Webvisor und Google Analytics.",
      title: "Analyse", ok: "OK", settings: "Einstellungen", save: "Speichern", disable: "Alles abschalten", close: "Schließen",
      site: "Website-Statistik", info: "Racion zählt Aufrufe und Schritte im Menüplaner.", metrika: "Racion und Yandex Metrica nutzen Cookies für die Besuchsstatistik.",
      extra: "Erweiterte Analyse", details: "Yandex Metrica, Webvisor-Aufzeichnungen im Katalog und Google Analytics.", more: "Mehr erfahren",
      ask: "Mit OK stimmst du Yandex Metrica mit Webvisor und Google Analytics zu.",
      active: "Yandex Metrica mit Webvisor und Google Analytics sind aktiv. OK bestätigt deine Zustimmung."
    },
    fr: {
      renew: "Choisissez à nouveau. Les statistiques sont désactivées. « D’accord » active les statistiques de Racion, Yandex Metrica avec Webvisor et Google Analytics.",
      title: "Statistiques", ok: "D’accord", settings: "Paramètres", save: "Enregistrer", disable: "Tout désactiver", close: "Fermer",
      site: "Statistiques du site", info: "Racion compte les vues et les étapes du questionnaire.", metrika: "Racion et Yandex Metrica utilisent des cookies pour mesurer les visites.",
      extra: "Analyse avancée", details: "Yandex Metrica, enregistrements Webvisor dans le catalogue et Google Analytics.", more: "En savoir plus",
      ask: "En choisissant « D’accord », vous acceptez Yandex Metrica avec Webvisor et Google Analytics.",
      active: "Yandex Metrica avec Webvisor et Google Analytics sont actifs. « D’accord » confirme votre consentement."
    },
    es: {
      renew: "Vuelve a elegir. Las estadísticas están desactivadas. Pulsa «Vale» para activar las estadísticas de Racion, Yandex Metrica con Webvisor y Google Analytics.",
      title: "Estadísticas", ok: "Vale", settings: "Ajustes", save: "Guardar", disable: "Desactivar todo", close: "Cerrar",
      site: "Estadísticas del sitio", info: "Racion cuenta las vistas y los pasos del cuestionario.", metrika: "Racion y Yandex Metrica usan cookies para medir las visitas.",
      extra: "Análisis avanzado", details: "Yandex Metrica, grabaciones de Webvisor en el catálogo y Google Analytics.", more: "Más información",
      ask: "Al pulsar «Vale», aceptas Yandex Metrica con Webvisor y Google Analytics.",
      active: "Yandex Metrica con Webvisor y Google Analytics están activos. «Vale» confirma tu consentimiento."
    },
    it: {
      renew: "Scegli di nuovo. Le statistiche sono disattivate. Premi «OK» per attivare le statistiche di Racion, Yandex Metrica con Webvisor e Google Analytics.",
      title: "Statistiche", ok: "OK", settings: "Impostazioni", save: "Salva", disable: "Disattiva tutto", close: "Chiudi",
      site: "Statistiche del sito", info: "Racion conta le visualizzazioni e i passaggi del questionario.", metrika: "Racion e Yandex Metrica usano i cookie per misurare le visite.",
      extra: "Analisi avanzata", details: "Yandex Metrica, registrazioni di Webvisor nel catalogo e Google Analytics.", more: "Altre informazioni",
      ask: "Con OK accetti Yandex Metrica con Webvisor e Google Analytics.",
      active: "Yandex Metrica con Webvisor e Google Analytics sono attivi. OK conferma il tuo consenso."
    },
    pl: {
      renew: "Wybierz ponownie. Statystyki są wyłączone. Wybierz „OK”, aby włączyć statystyki Racion, Yandex Metrica z Webvisorem i Google Analytics.",
      title: "Analityka", ok: "OK", settings: "Ustawienia", save: "Zapisz", disable: "Wyłącz wszystko", close: "Zamknij",
      site: "Statystyki strony", info: "Racion liczy odsłony i kroki w ankiecie.", metrika: "Racion i Yandex Metrica używają plików cookie do pomiaru ruchu.",
      extra: "Rozszerzona analityka", details: "Yandex Metrica, nagrania Webvisora w katalogu i Google Analytics.", more: "Więcej informacji",
      ask: "Klikając OK, zgadzasz się na Yandex Metrica z Webvisorem i Google Analytics.",
      active: "Yandex Metrica z Webvisorem i Google Analytics są włączone. OK oznacza zgodę."
    },
    nl: {
      renew: "Kies opnieuw. Statistieken staan uit. Kies ‘Oké’ om de statistieken van Racion, Yandex Metrica met Webvisor en Google Analytics in te schakelen.",
      title: "Statistieken", ok: "Oké", settings: "Instellingen", save: "Opslaan", disable: "Alles uitzetten", close: "Sluiten",
      site: "Sitestatistieken", info: "Racion telt paginaweergaven en stappen in de vragenlijst.", metrika: "Racion en Yandex Metrica gebruiken cookies om bezoeken te meten.",
      extra: "Uitgebreide analyse", details: "Yandex Metrica, Webvisor-opnames in de catalogus en Google Analytics.", more: "Meer informatie",
      ask: "Met Oké ga je akkoord met Yandex Metrica met Webvisor en Google Analytics.",
      active: "Yandex Metrica met Webvisor en Google Analytics staan aan. Met Oké geef je toestemming."
    },
    cs: {
      renew: "Vyberte znovu. Statistiky jsou vypnuté. Tlačítkem „OK“ zapnete statistiky Racion, Yandex Metrica s Webvisorem a Google Analytics.",
      title: "Analytika", ok: "OK", settings: "Nastavení", save: "Uložit", disable: "Vypnout vše", close: "Zavřít",
      site: "Statistiky webu", info: "Racion počítá zobrazení a kroky v dotazníku.", metrika: "Racion a Yandex Metrica používají cookies k měření návštěvnosti.",
      extra: "Rozšířená analytika", details: "Yandex Metrica, záznamy Webvisoru v katalogu a Google Analytics.", more: "Více informací",
      ask: "Kliknutím na OK souhlasíte s Yandex Metrica s Webvisorem a Google Analytics.",
      active: "Yandex Metrica s Webvisorem a Google Analytics jsou aktivní. OK potvrzuje váš souhlas."
    },
    pt: {
      renew: "Escolha de novo. As estatísticas estão desativadas. Selecione «OK» para ativar as estatísticas do Racion, o Yandex Metrica com Webvisor e o Google Analytics.",
      title: "Estatísticas", ok: "OK", settings: "Definições", save: "Guardar", disable: "Desativar tudo", close: "Fechar",
      site: "Estatísticas do site", info: "O Racion conta visualizações e passos do questionário.", metrika: "O Racion e o Yandex Metrica usam cookies para medir as visitas.",
      extra: "Análise avançada", details: "Yandex Metrica, gravações do Webvisor no catálogo e Google Analytics.", more: "Saiba mais",
      ask: "Ao escolher OK, aceita o Yandex Metrica com Webvisor e o Google Analytics.",
      active: "O Yandex Metrica com Webvisor e o Google Analytics estão ativos. OK confirma o seu consentimento."
    },
    uk: {
      renew: "Виберіть ще раз. Статистику вимкнено. Натисніть «Добре», щоб увімкнути статистику Раціону, Яндекс Метрику з Вебвізором і Google Analytics.",
      title: "Аналітика", ok: "Добре", settings: "Налаштування", save: "Зберегти", disable: "Вимкнути все", close: "Закрити",
      site: "Статистика сайту", info: "Раціон рахує перегляди й кроки анкети.", metrika: "Раціон і Яндекс Метрика використовують cookie для статистики відвідувань.",
      extra: "Розширена аналітика", details: "Яндекс Метрика, Вебвізор у каталозі та Google Analytics.", more: "Докладніше",
      ask: "Натискаючи «Добре», ви погоджуєтеся на Яндекс Метрику з Вебвізором і Google Analytics.",
      active: "Яндекс Метрика з Вебвізором і Google Analytics увімкнені. «Добре» означає згоду."
    },
    tr: {
      renew: "Lütfen tekrar seçin. İstatistikler kapalı. Racion istatistiklerini, Webvisor ile Yandex Metrica’yı ve Google Analytics’i açmak için “Tamam”a dokunun.",
      title: "Analiz", ok: "Tamam", settings: "Ayarlar", save: "Kaydet", disable: "Tümünü kapat", close: "Kapat",
      site: "Site istatistikleri", info: "Racion sayfa görüntülemelerini ve anket adımlarını sayar.", metrika: "Racion ve Yandex Metrica ziyaretleri ölçmek için çerez kullanır.",
      extra: "Gelişmiş analiz", details: "Yandex Metrica, katalogda Webvisor kayıtları ve Google Analytics.", more: "Ayrıntılar",
      ask: "Tamam’a dokunarak Webvisor içeren Yandex Metrica ve Google Analytics’i kabul edersiniz.",
      active: "Yandex Metrica, Webvisor ve Google Analytics açık. Tamam’a dokunarak onay verirsiniz."
    },
    kk: {
      renew: "Қайта таңдаңыз. Статистика өшірулі. Рацион статистикасын, Вебвизоры бар Яндекс Метриканы және Google Analytics құралын қосу үшін «Жақсы» түймесін басыңыз.",
      title: "Аналитика", ok: "Жақсы", settings: "Баптаулар", save: "Сақтау", disable: "Бәрін өшіру", close: "Жабу",
      site: "Сайт статистикасы", info: "Рацион қаралымдар мен сауалнама қадамдарын санайды.", metrika: "Рацион мен Яндекс Метрика кіру статистикасы үшін cookie файлдарын қолданады.",
      extra: "Кеңейтілген аналитика", details: "Яндекс Метрика, каталогтағы Вебвизор жазбалары және Google Analytics.", more: "Толығырақ",
      ask: "«Жақсы» түймесін бассаңыз, Яндекс Метрика, Вебвизор және Google Analytics қызметтеріне келісесіз.",
      active: "Яндекс Метрика, Вебвизор және Google Analytics қосулы. «Жақсы» түймесі келісімді растайды."
    },
    zh: {
      renew: "请重新选择。统计功能已关闭。选择“好的”即可启用 Racion 统计、带有 Webvisor 的 Yandex Metrica 和 Google Analytics。",
      title: "统计分析", ok: "好的", settings: "设置", save: "保存", disable: "全部关闭", close: "关闭",
      site: "网站统计", info: "Racion 统计浏览量和问卷步骤。", metrika: "Racion 和 Yandex Metrica 使用 Cookie 统计访问量。",
      extra: "高级分析", details: "Yandex Metrica、食谱目录中的 Webvisor 访问录像和 Google Analytics。", more: "了解更多",
      ask: "点击“好的”表示同意使用 Yandex Metrica、Webvisor 和 Google Analytics。",
      active: "Yandex Metrica、Webvisor 和 Google Analytics 已开启。点击“好的”表示同意。"
    },
    ja: {
      renew: "もう一度お選びください。現在、アクセス解析はオフです。「OK」を押すと、Racion の統計、Webvisor を含む Yandex Metrica、Google Analytics が有効になります。",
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
  // Только новый, полностью записанный выбор действует после сброса.
  // Две прежние cookie дублируем для совместимости со старыми вкладками.
  var choiceKeys = ["racion_analytics", "racion_analytics_choice", "racion_analytics_v2"];
  var cookieAttrs = "; path=/; max-age=31536000; SameSite=Lax" + (location.protocol === "https:" ? "; Secure" : "");
  var restrictedHere;
  function savedChoice() {
    var values = new Map(), reviewed = false;
    try {
      for (var pair of document.cookie.split(";")) {
        var item = pair.trim(), index = item.indexOf("=");
        if (index < 0) continue;
        var key = item.slice(0, index), value = item.slice(index + 1);
        if (key === "racion_analytics_review") reviewed = true;
        if (!choiceKeys.includes(key)) continue;
        if (values.has(key)) return "renew";
        values.set(key, value);
      }
    } catch (e) { return "denied"; }
    try {
      if (Number(localStorage.getItem("racion.analytics.deniedUntil")) > Date.now() ||
          Number(localStorage.getItem("racion.analytics.siteOnlyUntil")) > Date.now()) return "renew";
      reviewed = reviewed || !!localStorage.getItem("racion.analytics.review");
      var fallback = JSON.parse(localStorage.getItem("racion.analytics.v2"));
      if (fallback && fallback.until > Date.now()) {
        if (fallback.value === "0") return "denied";
        if (fallback.value === "basic" && !values.size) return "basic";
        return "renew";
      }
    } catch (e) { /* запись cookie всё ещё может быть доступна */ }
    if (!values.size && !reviewed) return "pending";
    var v = values.get("racion_analytics_v2");
    if (values.size !== choiceKeys.length || !choiceKeys.every(function (k) { return values.get(k) === v; })) return "renew";
    return v === "1" ? "granted" : v === "basic" ? "basic" : v === "0" ? "denied" : "renew";
  }
  function retireOldGrant() {
    // Открытая вкладка прошлой версии тоже должна остановить счётчики.
    // Без подтверждения v2 эта пара означает, что мы ещё ждём ответа.
    try {
      var cookies = document.cookie;
      if (/(?:^|;\s*)racion_analytics_v2=/.test(cookies) ||
          !/(?:^|;\s*)racion_analytics(?:_choice)?=(?:1|basic)(?:;|$)/.test(cookies)) return;
      document.cookie = "racion_analytics=0" + cookieAttrs;
      document.cookie = "racion_analytics_choice=renew" + cookieAttrs;
      localStorage.setItem("racion.analytics.changed", "0:reset");
    } catch (e) { /* прежнее согласие недействительно и без записи */ }
  }
  // Для счётчиков повторный запрос равносилен отказу, включая регионы с автозапуском.
  function decision() {
    var value = restrictedHere || savedChoice();
    return value === "renew" ? "denied" : value;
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
    if (close === true && value !== "pending" && savedChoice() !== "renew") { closePanel(); dismiss(); }
    window.dispatchEvent(new Event("racion:analytics-choice"));
  }
  function set(v) {
    restrictedHere = v === "0" ? "denied" : v === "basic" ? "basic" : null;
    var stored = false;
    try {
      for (var key of choiceKeys) document.cookie = key + "=" + v + cookieAttrs;
      document.cookie = "racion_analytics_review=; path=/; max-age=0; SameSite=Lax";
      var pairs = document.cookie.split(";").map(function (p) { return p.trim(); });
      stored = choiceKeys.every(function (k) { return pairs.includes(k + "=" + v); });
    } catch (e) { /* остаётся выбор в этой вкладке */ }
    try {
      // При заблокированных cookie сохраняем только ограничения.
      if (!stored && restrictedHere) {
        localStorage.setItem("racion.analytics.v2", JSON.stringify({value: v, until: Date.now() + 31536000000}));
      } else {
        localStorage.removeItem("racion.analytics.v2");
      }
      if (stored || restrictedHere) {
        localStorage.removeItem("racion.analytics.review");
        localStorage.removeItem("racion.analytics.deniedUntil");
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
  function show(choice) {
    if (document.querySelector(".consent")) return;
    var t = labels(), d = document.createElement("div");
    d.className = "consent"; d.setAttribute("role", "region"); d.setAttribute("aria-label", t.title);
    var message = choice === "renew" ? t.renew : notice(t);
    if (choice === "renew") d.dataset.renew = "";
    d.innerHTML = '<div class="consent__text"><span data-analytics-info aria-live="polite">' + message + '</span> <a href="' + t.url + '#analytics">' + t.more + '</a></div>' +
      '<div class="consent__btns"><button type="button" class="btn btn-soft btn-sm" aria-haspopup="dialog" data-c="settings">' + t.settings + '</button>' +
      '<button type="button" class="btn btn-soft btn-sm" data-decline>' + t.disable + '</button>' +
      '<button type="button" class="btn btn-primary btn-sm" data-c="ok">' + t.ok + '</button></div>';
    d.querySelector('[data-c="settings"]').onclick = settings;
    d.querySelector("[data-decline]").onclick = function () { apply("0"); };
    d.querySelector('[data-c="ok"]').onclick = function () {
      if (savedChoice() === choice) apply("1");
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
    restrictedHere = e.newValue?.startsWith("0:") ? "denied" : e.newValue?.startsWith("basic:") ? "basic" : null;
    sync(true);
  });
  function resume() {
    sync(!!document.querySelector(".consent"));
  }
  window.addEventListener("pageshow", resume);
  document.addEventListener("visibilitychange", function() { if (!document.hidden) resume(); });
  var initial = savedChoice();
  if (initial === "renew") retireOldGrant();
  if (initial === "pending" || initial === "renew") show(initial);
  sync();
})();
