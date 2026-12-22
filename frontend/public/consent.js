// Старое значение 1 могло означать нажатие «Понятно». Сохраняем отказ,
// а для запуска обоих счётчиков ждём явного выбора.
(function () {
  if (document.querySelector('meta[name="private-table"]')) return;
  var T = {
    ru: ["Аналитика", "Яндекс Метрика и Google Analytics помогают понять, какие функции полезны. Сайт работает и без этих счётчиков.", "Разрешить", "Только необходимое", "/privacy", "Политика"],
    en: ["Cookies", "This site uses cookies for sign-in and settings, plus Yandex Metrica and Google Analytics to see what works.", "Allow", "Only necessary", "/privacy", "Privacy"],
    de: ["Analyse", "Wir nutzen Yandex Metrica und Google Analytics, um zu sehen, was funktioniert. Du kannst ablehnen — der Dienst funktioniert genauso.", "Erlauben", "Nur notwendige", "/de/privacy", "Datenschutz"],
    fr: ["Statistiques", "Nous utilisons Yandex Metrica et Google Analytics pour voir ce qui fonctionne. Vous pouvez refuser — le service fonctionne pareil.", "Autoriser", "Nécessaires seulement", "/fr/privacy", "Confidentialité"],
    es: ["Analítica", "Usamos Yandex Metrica y Google Analytics para ver qué funciona. Puedes rechazar — el servicio funciona igual.", "Permitir", "Solo necesarias", "/es/privacy", "Privacidad"],
    it: ["Statistiche", "Usiamo Yandex Metrica e Google Analytics per capire cosa funziona. Puoi rifiutare — il servizio funziona lo stesso.", "Consenti", "Solo necessari", "/it/privacy", "Privacy"],
    pl: ["Analityka", "Używamy Yandex Metrica i Google Analytics, by widzieć, co działa. Możesz odmówić — serwis działa tak samo.", "Zezwól", "Tylko niezbędne", "/pl/privacy", "Prywatność"],
    nl: ["Analyse", "We gebruiken Yandex Metrica en Google Analytics om te zien wat werkt. Je kunt weigeren — de dienst werkt hetzelfde.", "Toestaan", "Alleen noodzakelijk", "/nl/privacy", "Privacy"],
    cs: ["Analytika", "Používáme Yandex Metrica a Google Analytics, abychom viděli, co funguje. Můžete odmítnout — služba funguje stejně.", "Povolit", "Jen nezbytné", "/cs/privacy", "Soukromí"],
    pt: ["Análise", "Usamos Yandex Metrica e Google Analytics para ver o que funciona. Pode recusar — o serviço funciona igual.", "Permitir", "Só necessários", "/pt/privacy", "Privacidade"],
    uk: ["Аналітика", "Ми використовуємо Yandex Metrica і Google Analytics, щоб бачити, що працює. Можна відмовитися — сервіс працює так само.", "Дозволити", "Лише необхідні", "/uk/privacy", "Політика"],
    tr: ["Analitik", "Neyin işe yaradığını görmek için Yandex Metrica ve Google Analytics kullanıyoruz. Reddedebilirsiniz, hizmet aynı şekilde çalışır.", "İzin ver", "Yalnızca gerekli", "/tr/privacy", "Gizlilik"],
    kk: ["Аналитика", "Не жұмыс істейтінін көру үшін Yandex Metrica мен Google Analytics қолданамыз. Бас тартуға болады, қызмет солай жұмыс істейді.", "Рұқсат ету", "Тек қажеттісі", "/kk/privacy", "Құпиялылық"],
    zh: ["分析", "我们使用 Yandex Metrica 和 Google Analytics 了解哪些功能有用。你可以拒绝，服务照常使用。", "允许", "仅必要项", "/zh/privacy", "隐私政策"],
    ja: ["アクセス解析", "何が使われているかを見るために Yandex Metrica と Google Analytics を使っています。断っても機能は変わりません。", "許可する", "必要なものだけ", "/ja/privacy", "プライバシー"]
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
  function sync(close) {
    var decided = has("racion_analytics", "0") || (has("racion_analytics", "1") && has("racion_analytics_choice", "1"));
    if (decided && close === true) document.querySelector(".consent")?.remove();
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
    var btns = '<button type="button" class="btn btn-soft btn-sm" data-c="0">' + t[3] + '</button><button type="button" class="btn btn-primary btn-sm" data-c="1">' + t[2] + "</button>";
    d.innerHTML = '<div class="consent__text"><b>' + t[0] + "</b> " + t[1] + ' <a href="' + t[4] + '">' + t[5] + "</a></div>" + '<div class="consent__btns">' + btns + "</div>";
    d.addEventListener("click", function (e) {
      var b = e.target.closest("[data-c]"); if (!b) return;
      set(b.getAttribute("data-c")); d.remove();
    });
    document.body.appendChild(d);
  }
  var change = document.querySelector("[data-change-analytics]");
  if (change) change.addEventListener("click", show);
  window.addEventListener("storage", function(e) { if (e.key === "racion.analytics.changed") sync(true); });
  window.addEventListener("pageshow", sync);
  document.addEventListener("visibilitychange", function() { if (!document.hidden) sync(); });
  if (!has("racion_analytics", "0") && !(has("racion_analytics", "1") && has("racion_analytics_choice", "1"))) show();
})();
