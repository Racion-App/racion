// dist/<lang>/index.html — та же оболочка приложения, но с head своего языка: title, description,
// canonical, hreflang и текст для роботов без JS. Без этого /en и /de индексируются как копии русской главной.
// Тексты: home-seo.json (генерируется scripts/seo/gen_home_seo.py из локалей и подборок).
//
// Главные (/, /en, /de…) ещё и показывают первый шаг квиза прямо в HTML, а не крутилку: на телефоне
// приложение запускается за две-три секунды, и всё это время человек видел пустой экран. Тексты шага —
// из словарей бэкенда (home-shell.json; в докере бэкенда рядом нет, поэтому файл в репозитории и
// обновляется при каждой локальной сборке). React потом рисует тот же шаг поверх.
// dist/index.html остаётся без первого шага: это оболочка и для недели, и для кабинета.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const dist = path.resolve("dist");
const seo = JSON.parse(fs.readFileSync(path.resolve("home-seo.json"), "utf8"));
const quizModes = JSON.parse(fs.readFileSync(path.resolve("src/i18n/quiz-modes.json"), "utf8"));
const services = JSON.parse(fs.readFileSync(path.resolve("src/components/home-services.json"), "utf8"));
const holidayLinks = JSON.parse(fs.readFileSync(path.resolve("src/components/holiday-links.json"), "utf8"));
const src = fs.readFileSync(path.join(dist, "index.html"), "utf8");
const base = "https://racion.app";
const langs = Object.keys(seo);
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// ── Тексты первого шага ────────────────────────────────────────────────────

const FEATURES = Array.from({ length: 13 }, (_, i) => i + 1); // строки страницы /features (features.N.t)
const HOME_FEATURES = [2, 3, 4, 5, 7, 11]; // те же, что в HomeFeatures.tsx
// Список открытых адресов соответствует publicTools в backend/internal/transport/http/features.go.
// У страниц по приглашению и личной статистики нет публичной версии.
const trainingRoutes = {
  fitness: "/fitness", workouts: "/fitness?workout=1", courses: "/fitness?workout=courses",
  moves: "/fitness?workout=moves", game: "/fitness?game=1",
};
const toolRoutes = { taste: "/taste", potluck: "/potluck/new", ...trainingRoutes };
const trainingLangs = ["ru", "en"];
const toolsFor = (lang) => Object.keys(toolRoutes).filter(id => !(id in trainingRoutes) || trainingLangs.includes(lang));
const toolKeys = lang => trainingLangs.includes(lang)
  ? toolsFor(lang).flatMap(id => ["seo." + id + ".title", "seo." + id + ".description"])
  : ["taste.lead", "potluck.title", "potluck.intro", "potluck.invite"];
function toolInfo(lang, id) {
  const t = texts[lang];
  const href = (lang === "ru" ? "" : "/" + lang) + toolRoutes[id];
  const title = t["seo." + id + ".title"] ?? t[id + ".title"];
  const description = t["seo." + id + ".description"] ?? (id === "taste"
    ? t["taste.hook"] + " " + t["taste.lead"]
    : t["potluck.intro"] + " " + t["potluck.invite"]);
  return { href, title, description };
}

const SHELL_KEYS = ["brand", "brand.home", "nav.recipes", "nav.services", "quiz.promise", "quiz.sample", "dishes.one", "dishes.many", "items.many", "quiz.trust", "taste.title", "taste.hook", "fit.name", "fit.hook", "quiz.q1", "quiz.q1.hint", "quiz.q1.hint.RU", "quiz.country",
  "features.title", "features.home", "features.all", ...FEATURES.map((n) => `features.${n}.t`)];
const shellFile = path.resolve("home-shell.json");
const localesDir = path.resolve("../backend/locales");

function shellTexts() {
  if (!fs.existsSync(localesDir)) {
    const saved = JSON.parse(fs.readFileSync(shellFile, "utf8"));
    for (const lang of langs) {
      const miss = [...SHELL_KEYS, ...toolKeys(lang)].filter((k) => typeof saved[lang]?.[k] !== "string");
      if (miss.length) throw new Error(`home-shell.json устарел (${lang}: ${miss.join(", ")}) — соберите фронт локально рядом с backend/locales`);
    }
    return saved;
  }
  const read = (l) => JSON.parse(fs.readFileSync(path.join(localesDir, `${l}.json`), "utf8"));
  const ru = read("ru");
  const en = read("en");
  const out = {};
  for (const lang of langs) {
    const d = read(lang);
    const t = {};
    for (const k of [...SHELL_KEYS, ...toolKeys(lang)]) {
      const v = d[k] ?? en[k] ?? ru[k]; // как в приложении: язык → английский → русский
      if (typeof v !== "string" || (v.includes("{") && k !== "quiz.sample")) throw new Error(`home-shell: ${lang} ${k}`);
      t[k] = v;
    }
    t.country = d._meta?.country ?? "US"; // страна по умолчанию для языка — с ней приложение просит справочник
    t.plural = d._meta?.plural ?? "one-other";
    out[lang] = t;
  }
  fs.writeFileSync(shellFile, JSON.stringify(out, null, 1) + "\n");
  return out;
}

const texts = shellTexts();

const CHEVRON = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"></path></svg>';
// валюта страны языка по умолчанию: «0 ₽», «0,00 €» — как money() в приложении
const CURRENCY = { RU: ["RUB", 0], KZ: ["KZT", 0], JP: ["JPY", 0], UA: ["UAH", 2], BY: ["BYN", 2], PL: ["PLN", 2], CZ: ["CZK", 2], TR: ["TRY", 2], CN: ["CNY", 2], US: ["USD", 2], GB: ["GBP", 2] };
function zero(lang, country) {
  const [cur, dec] = CURRENCY[country] ?? ["EUR", 2];
  try {
    return new Intl.NumberFormat(lang, { style: "currency", currency: cur, currencyDisplay: "narrowSymbol", minimumFractionDigits: dec, maximumFractionDigits: dec }).format(0);
  } catch {
    return "0";
  }
}

// «Что умеет Рацион» под первым шагом: тот же короткий чек, что рисует HomeFeatures.tsx
function features(lang) {
  const t = texts[lang];
  const p = lang === "ru" ? "" : `/${lang}`;
  const z = esc(zero(lang, t.country));
  const rows = HOME_FEATURES.map((n) => `<li class="feat__row"><div class="feat__item"><h3>${esc(t[`features.${n}.t`])}</h3></div><span class="feat__price num">${z}</span></li>`).join("");
  const holidays = lang === "ru" ? `<nav class="jarnav" aria-label="К праздничному столу">${holidayLinks.map(({ href, label }) => `<a class="chip" href="${esc(href)}">${esc(label)}</a>`).join("")}</nav>` : "";
  return `${holidays}<section class="feat feat--home" aria-labelledby="feat-home"><h2 class="feat__rtitle" id="feat-home">${esc(t["features.title"])}</h2><p class="feat__sub">${esc(t["features.home"])}</p><ol class="feat__rows">${rows}</ol><a class="feat__more" href="${p}/features">${esc(t["features.all"])} ${CHEVRON}</a></section>`;
}

const RECEIPT = '<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-receipt-text" aria-hidden="true"><path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"></path><path d="M14 8H8"></path><path d="M16 12H8"></path><path d="M13 16H8"></path></svg>';

// первый шаг квиза теми же классами, что рисует Quiz.tsx; там, где нужен справочник, — те же заглушки
function shell(lang) {
  const t = texts[lang];
  const p = lang === "ru" ? "" : `/${lang}`;
  const paths = {
    taste: "M12 21 3 12a6 6 0 0 1 9-8 6 6 0 0 1 9 8Z",
    fitness: "m6 4 14 14m-18-9 7-7m6 20 7-7M4 13l9-9m-2 16 9-9",
    assistant: "M11 3 8 10 2 13l6 2 3 7 3-7 6-2-6-3zM19 2v6m-3-3h6",
    kitchen: "M12 7Q8 4 2 5v14q6-1 10 2 4-3 10-2V5q-6-1-10 2v14",
    "recipes/cuisine": "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M16 12a4 10 0 1 1-8 0 4 10 0 1 1 8 0M2 12h20",
  };
  const navTitle = lang === "ru" ? "Сервисы Рациона" : t["nav.services"];
  const links = services.filter(s => s.title || lang === "ru").map(({ route, title, ruTitle, hint, ruHint }) =>
    `<a href="${p}/${route}" data-service="${route}"><span class="service-icon"><svg width="23" height="23" viewBox="0 0 24 24" fill="${route === "taste" ? "currentColor" : "none"}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[route]}"/></svg></span><b>${esc(title ? t[title] : ruTitle)}</b><small>${esc(lang === "ru" ? ruHint : t[hint])}</small><span class="service-arrow">${CHEVRON}</span></a>`).join("");
  const menu = `<a href="#services" class="service-button"><svg width="17" height="17" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>${esc(t["nav.services"])}</a>`;
  const hint = t.country === "RU" ? t["quiz.q1.hint.RU"] : t["quiz.q1.hint"];
  const progress = Array.from({ length: 7 }, (_, i) => (i === 0 ? '<span class="is-current"></span>' : "<span></span>")).join("");
  const tiles = Array.from({ length: 9 }, () => '<div class="skeleton" style="min-height:88px"></div>').join("");
  // строка с примером недели приходит со справочником; до него — невидимая заготовка той же длины, как в Quiz.tsx
  const dishes = t.plural === "east-slavic" ? t["dishes.one"] : t["dishes.many"]; // 21 по pluralKey: «21 блюдо», «21 dishes»
  const sample = `<p class="quiz__sample" aria-hidden="true" style="visibility:hidden"><span class="quiz__example">${esc(t["quiz.sample"].replace("{store}", "Пятёрочка"))}</span> <span class="quiz__fact"><span class="num">21</span> ${esc(dishes)}</span> · <span class="quiz__fact num">≈ 6 888 ₽</span> · <span class="quiz__fact"><span class="num">65</span> ${esc(t["items.many"])}</span></p>`;
  return `<div class="shell quiz-shell" id="homeshell">
        <header class="topbar topbar--services"><a href="${p || "/"}" class="topbar__brand" aria-label="${esc(t["brand.home"])}">${RECEIPT}${esc(t.brand)}</a><div class="topbar__right pages-nav">${menu}<a href="${p}/recipes" class="pages-nav__link">${esc(t["nav.recipes"])}</a><span class="theme-btn"></span><span class="theme-btn"></span><span class="theme-btn"></span></div></header>
        <main class="quiz"><div class="quiz-mode" aria-hidden="true"><button type="button" aria-pressed="true" disabled>${esc(quizModes[lang].steps)}</button><button type="button" disabled>${esc(quizModes[lang].pro)}</button></div><div class="quiz__progress">${progress}</div><section class="quiz__step"><div class="quiz__promise">
          <div class="quiz__headline"><h1 class="quiz__lead" elementtiming="homeshell">${esc(t["quiz.promise"])}</h1><span class="quiz__help" aria-hidden="true"><svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4m0-4h.01"/></svg></span></div>
          <p class="quiz__trust">${esc(t["quiz.trust"])}</p>${sample}</div>
          <h2 class="quiz__title">${esc(t["quiz.q1"])}</h2><div class="quiz__group quiz__group--tight"><span class="quiz__label">${esc(t["quiz.country"])}</span><div class="skeleton" style="min-height:48px"></div></div><div class="tiles">${tiles}</div><p class="quiz__hint">${esc(hint)}</p></section></main>
        <div class="actionbar actionbar--flow"><div class="skeleton" style="min-height:48px"></div></div>
        <nav id="services" class="quiz-discover" aria-label="${esc(navTitle)}"><h2>${esc(navTitle)}</h2><div class="quiz-discover__links">${links}</div></nav>
        ${features(lang)}
      </div>
      <script>${GUARD}</script>`;
}

// Страж: первый шаг остаётся, только если React нарисует то же самое. Иначе его место займёт крутилка:
// другой язык (выбран раньше или у телефона), анкета не с первого шага, событие или подборка в адресе,
// не главная (service worker отдаёт эту же страницу и для недели, когда нет сети).
// Скрипт один на все языки — его хеш стоит в CSP (frontend/nginx.conf), сборка это проверяет.
const GUARD = '(function(){try{var d=document,s=d.getElementById("homeshell");if(!s)return;var L="ru en de es fr it pt pl uk tr kk nl cs zh ja".split(" "),q=new URLSearchParams(location.search),g=location.pathname.split("/"),pre=L.indexOf(g[1])>=0,home=location.pathname==="/"||(pre&&g.length<=3&&!g[2]),l=pre?g[1]:(q.get("lang")||(localStorage.getItem("racion.lang")||"").replace(/"/g,"")||(d.cookie.match(/(?:^|; )racion_lang=(\\w+)/)||[])[1]);if(!l){var n=navigator.languages||[navigator.language];for(var i=0;i<n.length&&!l;i++){var c=(n[i]||"").slice(0,2).toLowerCase();if(L.indexOf(c)>=0)l=c}}if(!home||q.get("mode")==="pro"||(!q.has("mode")&&localStorage.getItem("racion.quiz.mode")==="pro")||(l&&l!==d.documentElement.lang)||Number(q.get("s"))>1||q.has("event")||q.has("collection"))s.remove()}catch(e){}})()';

const guardHash = "sha256-" + crypto.createHash("sha256").update(GUARD, "utf8").digest("base64");
if (!fs.readFileSync(path.resolve("nginx.conf"), "utf8").includes(`'${guardHash}'`)) {
  throw new Error(`home-pages: хеша стража нет в CSP nginx.conf, добавьте '${guardHash}' в script-src`);
}

// ── Страницы ───────────────────────────────────────────────────────────────

const alternates = (pathFor) =>
  langs.map((l) => `<link rel="alternate" hreflang="${l}" href="${base}${pathFor(l)}" />`).join("\n    ") +
  `\n    <link rel="alternate" hreflang="x-default" href="${base}/" />`;

function render(lang, withShell) {
  const { title, description, links } = seo[lang];
  const self = lang === "ru" ? "/" : `/${lang}`;
  let html = src;
  html = html.replace(/<html lang="[^"]*"/, `<html lang="${lang}"`);
  html = html.replace(/<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`);
  html = html.replace(/(<meta name="description" content=")[^"]*(")/, `$1${esc(description)}$2`);
  html = html.replace(/(<meta property="og:title" content=")[^"]*(")/, `$1${esc(title)}$2`);
  html = html.replace(/(<meta property="og:description" content=")[^"]*(")/, `$1${esc(description)}$2`);
  html = html.replace(/(<meta property="og:locale" content=")[^"]*(")/, `$1${lang}$2`);
  html = html.replace(/(<meta property="og:image" content="\/og\/)[a-z]{2}(\.png")/, `$1${lang}$2`);
  html = html.replace(/"inLanguage":"[a-z]{2}"/, `"inLanguage":"${lang}"`);
  html = html.replace(/<link rel="canonical"[^>]*>/, `<link rel="canonical" href="${base}${self}" />\n    ${alternates((l) => (l === "ru" ? "/" : `/${l}`))}`);
  // предзагрузка того, что приложение попросит первым: словарь и справочник этого языка, а не русские
  html = html.replace(/<link rel="preload" href="\/api\/meta"[^>]*>/, `<link rel="preload" href="/api/meta?country=${texts[lang].country}&amp;lang=${lang}" as="fetch" crossorigin />`);
  html = html.replace(/<link rel="preload" href="\/api\/locales\/[a-z]{2}\?v="/, `<link rel="preload" href="/api/locales/${lang}?v="`);
  // текст для роботов без JS: заголовок, лид и ссылки на серверные страницы того же языка
  const list = links.map((l) => `          <li><a href="${l.href}">${esc(l.text)}</a></li>`).join("\n");
  const t = texts[lang];
  const p = lang === "ru" ? "" : `/${lang}`;
  const tools = toolsFor(lang).map(id => toolInfo(lang, id));
  const names = FEATURES.map(n => t[`features.${n}.t`]);
  const feats = [
    ...tools.map(({ href, title }) => `          <li><a href="${href}">${esc(title)}</a></li>`),
    ...names.map(name => `          <li>${esc(name)}</li>`),
  ].join("\n");
  html = html.replace(/<main class="prerender">[\s\S]*?<\/main>/,
    `<main class="prerender">\n        <h1>${esc(t["quiz.promise"])}</h1>\n        <p>${esc(description)}</p>\n        <ul>\n${list}\n        </ul>\n        <h2>${esc(t["features.title"])}</h2>\n        <ul>\n${feats}\n        </ul>\n        <p><a href="${p}/features">${esc(t["features.all"])}</a></p>\n      </main>`);
  // возможности в разметке приложения — на языке страницы: по ним поисковые ответы описывают сервис
  const n0 = html.length;
  html = html.replace('"featureList":[]', `"featureList":${JSON.stringify([...tools.map(tool => tool.title), ...names])}`);
  if (html.length === n0) throw new Error("home-pages: в index.html нет featureList");
  if (withShell) {
    const n = html.length;
    html = html.replace(/(<div id="root">\s*)/, `$1${shell(lang)}\n      `);
    if (html.length === n) throw new Error("home-pages: нет #root");
  }
  return html;
}

// В приглашении есть адрес стола и имена гостей. Для него собираем отдельную
// оболочку без сторонних счётчиков, включая пиксели для браузеров без JS.
function sharedTable(html) {
  return withoutCounters(html)
    .replace('content="same-origin"', 'content="no-referrer"')
    .replace("<head>", '<head>\n    <meta name="robots" content="noindex,nofollow" />');
}

// Публичный фитнес тоже исключаем из вебвизора, независимо от настроек индексации.
function withoutCounters(html) {
  const page = html
    .replace("<head>", '<head>\n    <meta name="referrer" content="same-origin" />\n    <meta name="private-table" content="1" />')
    .replace(/<!-- Google Tag Manager[^>]*-->[\s\S]*?<!-- End Google Tag Manager[^>]*-->/g, "")
    .replace(/<!-- Yandex\.Metrika counter -->[\s\S]*?<!-- \/Yandex\.Metrika counter -->/, "")
    .replace(/<noscript><div><img src="https:\/\/mc\.yandex\.ru\/watch\/[^"]+"[^>]*><\/div><\/noscript>/, "");
  if (!page.includes('name="private-table"') || /googletagmanager\.com|mc\.yandex\.ru/.test(page)) {
    throw new Error("home-pages: проверьте счётчики на странице приглашения");
  }
  return page;
}

function toolPage(app, lang, id) {
  const { href, title, description } = toolInfo(lang, id);
  const pageTitle = esc(title + " · " + texts[lang].brand);
  const url = base + href;
  const training = id in trainingRoutes;
  const versions = training ? trainingLangs : langs;
  const links = [...versions, "x-default"].map(l => {
    const path = toolInfo(l === "x-default" ? "ru" : l, id).href;
    return `<link rel="alternate" hreflang="${l}" href="${base}${path}" />`;
  });
  const ld = { "@context": "https://schema.org", "@type": "WebPage", name: title, description, url, inLanguage: lang,
    isPartOf: { "@id": base + "/#site" }, mainEntity: { "@id": base + "/#app" } };
  const nav = toolsFor(lang).filter(other => other !== id).map(other => {
    const link = toolInfo(lang, other);
    return `<li><a href="${link.href}">${esc(link.title)}</a></li>`;
  }).join("");
  const html = (training ? withoutCounters(app) : app)
    .replace(/<title>.*?<\/title>/, `<title>${pageTitle}</title>`)
    .replace(/<meta property="og:title"[^>]*>/, `<meta property="og:title" content="${pageTitle}" />\n    <meta property="og:url" content="${url}" />`)
    .replace(/(<meta (?:name="description"|property="og:description") content=")[^"]*/g, (_, tag) => tag + esc(description))
    .replace(/<link rel="alternate" hreflang=[^>]+>\s*/g, "")
    .replace(/<link rel="canonical"[^>]*>/, `<link rel="canonical" href="${url}" />\n    ${links.join("\n    ")}`)
    .replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/, () => `<script type="application/ld+json">${JSON.stringify(ld).replaceAll("<", "\\u003c")}</script>`)
    .replace(/<main class="prerender">[\s\S]*?<\/main>/, `<main class="prerender"><h1>${esc(title)}</h1><p>${esc(description)}</p><ul>${nav}</ul></main>`);
  if (html.includes("noindex") || !html.includes(`rel="canonical" href="${url}"`) || !html.includes(`<h1>${esc(title)}</h1>`)) {
    throw new Error("home-pages: проверьте разметку " + href);
  }
  return html;
}

for (const lang of langs) {
  const dir = lang === "ru" ? dist : path.join(dist, lang);
  fs.mkdirSync(path.join(dir, "potluck"), { recursive: true });
  const app = render(lang, false);
  if (lang === "ru") {
    fs.writeFileSync(path.join(dist, "index.html"), app);
    fs.writeFileSync(path.join(dist, "shared-table.html"), sharedTable(app));
    fs.writeFileSync(path.join(dist, "home.html"), render(lang, true));
  } else {
    fs.writeFileSync(path.join(dir, "index.html"), render(lang, true));
  }
  for (const id of toolsFor(lang)) {
    const file = id === "potluck" ? "potluck/new.html" : id + ".html";
    fs.writeFileSync(path.join(dir, file), toolPage(app, lang, id));
  }
  if (trainingLangs.includes(lang)) fs.writeFileSync(path.join(dir, "progress.html"), sharedTable(app));
}
console.log("home pages:", langs.join(" "), "| страж", guardHash);
