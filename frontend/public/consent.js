// Старое «Понятно» не даёт разрешения. Отказ действует для всех вкладок.
(function () {
  if (document.querySelector('meta[name="private-table"]')) return;
  var T = {
    ru: ["Аналитика", "Рацион считает просмотры до отказа. Разрешить Яндекс Метрику и Google Analytics?", "Разрешить всё", "Отключить всё", "/privacy", "Политика", "Яндекс Метрика считает просмотры. Разрешить Вебвизор и Google Analytics?"],
    en: ["Analytics", "Racion counts page views until you opt out. Allow Yandex Metrica and Google Analytics?", "Allow all", "Disable all", "/privacy", "Privacy", "Yandex Metrica is counting views. Also allow Webvisor and Google Analytics?"],
    de: ["Analyse", "Racion zählt Aufrufe bis zur Ablehnung. Yandex Metrica und Google Analytics zulassen?", "Alle zulassen", "Alle ablehnen", "/de/privacy", "Datenschutz", "Yandex Metrica zählt Aufrufe. Auch Webvisor und Google Analytics zulassen?"],
    fr: ["Statistiques", "Racion compte les vues sauf refus. Autoriser Yandex Metrica et Google Analytics ?", "Tout autoriser", "Tout refuser", "/fr/privacy", "Confidentialité", "Yandex Metrica compte les vues. Autoriser aussi Webvisor et Google Analytics ?"],
    es: ["Analítica", "Racion cuenta las vistas hasta que lo desactives. ¿Permitir Yandex Metrica y Google Analytics?", "Permitir todo", "Desactivar todo", "/es/privacy", "Privacidad", "Yandex Metrica cuenta las vistas. ¿Permitir también Webvisor y Google Analytics?"],
    it: ["Statistiche", "Racion conta le visualizzazioni finché non disattivi le statistiche. Consenti Yandex Metrica e Google Analytics?", "Consenti tutto", "Disattiva tutto", "/it/privacy", "Privacy", "Yandex Metrica conta le visualizzazioni. Consenti anche Webvisor e Google Analytics?"],
    pl: ["Analityka", "Racion liczy odsłony do chwili odmowy. Zezwolić na Yandex Metrica i Google Analytics?", "Zezwól na wszystko", "Wyłącz wszystko", "/pl/privacy", "Prywatność", "Yandex Metrica liczy odsłony. Zezwolić też na Webvisor i Google Analytics?"],
    nl: ["Analyse", "Racion telt weergaven tot je dit uitzet. Yandex Metrica en Google Analytics toestaan?", "Alles toestaan", "Alles weigeren", "/nl/privacy", "Privacy", "Yandex Metrica telt weergaven. Ook Webvisor en Google Analytics toestaan?"],
    cs: ["Analytika", "Racion počítá zobrazení do odmítnutí. Povolit Yandex Metrica a Google Analytics?", "Vše povolit", "Vše vypnout", "/cs/privacy", "Soukromí", "Yandex Metrica počítá zobrazení. Povolit i Webvisor a Google Analytics?"],
    pt: ["Análise", "O Racion conta visualizações até você desativar. Permitir Yandex Metrica e Google Analytics?", "Permitir tudo", "Desativar tudo", "/pt/privacy", "Privacidade", "O Yandex Metrica conta visualizações. Permitir também Webvisor e Google Analytics?"],
    uk: ["Аналітика", "Раціон рахує перегляди до відмови. Дозволити Яндекс Метрику й Google Analytics?", "Дозволити все", "Вимкнути все", "/uk/privacy", "Політика", "Яндекс Метрика вже рахує перегляди. Дозволити також Вебвізор і Google Analytics?"],
    tr: ["Analitik", "Racion siz kapatana kadar görüntülemeleri sayar. Yandex Metrica ve Google Analytics açılsın mı?", "Tümüne izin ver", "Tümünü kapat", "/tr/privacy", "Gizlilik", "Yandex Metrica görüntülemeleri sayıyor. Webvisor ve Google Analytics de açılsın mı?"],
    kk: ["Аналитика", "Өшіргенше Рацион қаралымдарды санайды. Яндекс Метрика мен Google Analytics қызметтеріне рұқсат бересіз бе?", "Бәріне рұқсат", "Бәрін өшіру", "/kk/privacy", "Құпиялылық", "Яндекс Метрика қаралымдарды санап жатыр. Вебвизор мен Google Analytics қызметтеріне де рұқсат бересіз бе?"],
    zh: ["分析", "在您关闭统计前，Racion 会统计浏览量。是否允许使用 Yandex Metrica 和 Google Analytics？", "全部允许", "全部关闭", "/zh/privacy", "隐私政策", "Yandex Metrica 正在统计浏览量。是否同时允许使用 Webvisor 和 Google Analytics？"],
    ja: ["アクセス解析", "無効にするまで閲覧数を集計します。Yandex Metrica と Google Analytics を許可しますか？", "すべて許可", "すべて無効", "/ja/privacy", "プライバシー", "Yandex Metrica で閲覧数を集計中です。Webvisor と Google Analytics も許可しますか？"]
  };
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
  var deniedHere = false;
  function decision() {
    var cookies;
    try { cookies = document.cookie.split(";").map(function (pair) { return pair.trim(); }); }
    catch (e) { return "denied"; }
    if (deniedHere || cookies.includes("racion_analytics=0") || cookies.includes("racion_analytics_choice=0")) return "denied";
    try {
      if (Number(localStorage.getItem("racion.analytics.deniedUntil")) > Date.now()) return "denied";
    } catch (e) { /* запись cookie всё ещё может быть доступна */ }
    if (cookies.includes("racion_analytics=1") && cookies.includes("racion_analytics_choice=1")) return "granted";
    return "pending";
  }
  window.racionAnalyticsChoice = decision;
  var basicMetrika = false;
  window.addEventListener("racion:basic-metrika", function () {
    basicMetrika = true;
    var notice = document.querySelector(".consent__text span");
    if (notice) notice.textContent = T[lang()][6];
  });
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
    if (value !== "pending" && close === true) dismiss();
    window.dispatchEvent(new Event("racion:analytics-choice"));
  }
  function set(v) {
    deniedHere = v === "0";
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
    } catch (e) { /* приватный режим */ }
    sync();
    try { localStorage.setItem("racion.analytics.changed", v + ":" + String(Date.now())); } catch (e) { /* приватный режим */ }
  }
  function show() {
    if (document.querySelector(".consent")) return;
    var t = T[lang()], d = document.createElement("div");
    d.className = "consent"; d.setAttribute("role", "dialog"); d.setAttribute("aria-label", t[0]);
    var btns = '<button type="button" class="btn btn-soft btn-sm" data-c="0">' + t[3] + '</button><button type="button" class="btn btn-soft btn-sm" data-c="1">' + t[2] + "</button>";
    d.innerHTML = '<div class="consent__text"><span aria-live="polite">' + t[basicMetrika ? 6 : 1] + '</span> <a href="' + t[4] + '">' + t[5] + "</a></div>" + '<div class="consent__btns">' + btns + "</div>";
    d.addEventListener("click", function (e) {
      var b = e.target.closest("[data-c]"); if (!b) return;
      set(b.getAttribute("data-c")); dismiss();
    });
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
  if (change) change.addEventListener("click", show);
  window.addEventListener("storage", function(e) {
    if (e.key !== "racion.analytics.changed") return;
    deniedHere = !!e.newValue && e.newValue.startsWith("0:");
    sync(true);
  });
  window.addEventListener("pageshow", sync);
  document.addEventListener("visibilitychange", function() { if (!document.hidden) sync(); });
  if (decision() === "pending") show();
  sync();
})();
