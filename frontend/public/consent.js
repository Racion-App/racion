// Старое значение 1 могло означать нажатие «Понятно». Сохраняем отказ,
// а для запуска обоих счётчиков ждём явного выбора.
(function () {
  if (document.querySelector('meta[name="private-table"]')) return;
  var T = {
    ru: ["Аналитика", "Яндекс Метрика и Google Analytics помогают улучшать сайт.", "Разрешить", "Не разрешать", "/privacy", "Политика"],
    en: ["Analytics", "Yandex Metrica and Google Analytics help us improve the site.", "Allow", "Decline", "/privacy", "Privacy"],
    de: ["Analyse", "Yandex Metrica und Google Analytics helfen uns, die Website zu verbessern.", "Erlauben", "Ablehnen", "/de/privacy", "Datenschutz"],
    fr: ["Statistiques", "Yandex Metrica et Google Analytics nous aident à améliorer le site.", "Autoriser", "Refuser", "/fr/privacy", "Confidentialité"],
    es: ["Analítica", "Yandex Metrica y Google Analytics nos ayudan a mejorar la web.", "Permitir", "Rechazar", "/es/privacy", "Privacidad"],
    it: ["Statistiche", "Yandex Metrica e Google Analytics ci aiutano a migliorare il sito.", "Consenti", "Rifiuta", "/it/privacy", "Privacy"],
    pl: ["Analityka", "Yandex Metrica i Google Analytics pomagają nam ulepszać stronę.", "Zezwól", "Odrzuć", "/pl/privacy", "Prywatność"],
    nl: ["Analyse", "Yandex Metrica en Google Analytics helpen ons de site te verbeteren.", "Toestaan", "Weigeren", "/nl/privacy", "Privacy"],
    cs: ["Analytika", "Yandex Metrica a Google Analytics nám pomáhají vylepšovat web.", "Povolit", "Odmítnout", "/cs/privacy", "Soukromí"],
    pt: ["Análise", "Yandex Metrica e Google Analytics ajudam a melhorar o site.", "Permitir", "Recusar", "/pt/privacy", "Privacidade"],
    uk: ["Аналітика", "Яндекс Метрика й Google Analytics допомагають покращувати сайт.", "Дозволити", "Відхилити", "/uk/privacy", "Політика"],
    tr: ["Analitik", "Yandex Metrica ve Google Analytics siteyi geliştirmemize yardımcı olur.", "İzin ver", "Reddet", "/tr/privacy", "Gizlilik"],
    kk: ["Аналитика", "Яндекс Метрика мен Google Analytics сайтты жақсартуға көмектеседі.", "Рұқсат ету", "Бас тарту", "/kk/privacy", "Құпиялылық"],
    zh: ["分析", "Yandex Metrica 和 Google Analytics 帮助我们改进网站。", "允许", "拒绝", "/zh/privacy", "隐私政策"],
    ja: ["アクセス解析", "サイト改善のために Yandex Metrica と Google Analytics を使用します。", "許可する", "許可しない", "/ja/privacy", "プライバシー"]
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
  function has(name, value) {
    return document.cookie.split(";").some(function (pair) { return pair.trim() === name + "=" + value; });
  }
  var sizeObserver;
  function dismiss() {
    if (sizeObserver) sizeObserver.disconnect();
    document.querySelector(".consent")?.remove();
    document.documentElement.style.removeProperty("--consent-height");
  }
  function sync(close) {
    var decided = has("racion_analytics", "0") || (has("racion_analytics", "1") && has("racion_analytics_choice", "1"));
    if (decided && close === true) dismiss();
    window.dispatchEvent(new Event("racion:analytics-choice"));
  }
  function set(v) {
    var attrs = "; path=/; max-age=31536000; SameSite=Lax" + (location.protocol === "https:" ? "; Secure" : "");
    document.cookie = "racion_analytics=" + v + attrs;
    document.cookie = "racion_analytics_choice=" + v + attrs;
    sync();
    try { localStorage.setItem("racion.analytics.changed", String(Date.now())); } catch (e) { /* приватный режим */ }
  }
  function show() {
    if (document.querySelector(".consent")) return;
    var t = T[lang()], d = document.createElement("div");
    d.className = "consent"; d.setAttribute("role", "dialog"); d.setAttribute("aria-label", t[0]);
    var btns = '<button type="button" class="btn btn-soft btn-sm" data-c="0">' + t[3] + '</button><button type="button" class="btn btn-soft btn-sm" data-c="1">' + t[2] + "</button>";
    d.innerHTML = '<div class="consent__text">' + t[1] + ' <a href="' + t[4] + '">' + t[5] + "</a></div>" + '<div class="consent__btns">' + btns + "</div>";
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
  window.addEventListener("storage", function(e) { if (e.key === "racion.analytics.changed") sync(true); });
  window.addEventListener("pageshow", sync);
  document.addEventListener("visibilitychange", function() { if (!document.hidden) sync(); });
  if (!has("racion_analytics", "0") && !(has("racion_analytics", "1") && has("racion_analytics_choice", "1"))) show();
})();
