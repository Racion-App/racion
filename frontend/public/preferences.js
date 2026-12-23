// Одна панель для серверных страниц и приложения. Меняем настройки только по «Сохранить».
(() => {
  const prefix = window.racionVK?.storagePrefix || "";
  const draftKey = prefix + "racion.quiz.v4";
  function draft() {
    try { return JSON.parse(localStorage.getItem(draftKey)) || {}; } catch { return {}; }
  }
  function remember(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* приватный режим */ }
  }
  function cookie(key, value) {
    document.cookie = key + "=" + value + ";path=/;max-age=31536000;" + (window.racionVK?.preferenceCookie || "samesite=lax");
  }
  function persist(settings, meta) {
    const {country, region, lang} = settings;
    const prev = draft();
    const next = {...prev, country, region};
    if (prev.country && country !== prev.country) {
      next.budgetValue = 0;
      next.store = "";
    } else if (next.store) {
      const shop = meta.stores.find(s => s.code === next.store && s.country === country);
      if (!shop || (shop.regions?.length && !shop.regions.includes(region))) next.store = "";
    }
    remember(draftKey, next);
    remember(prefix + "racion.country.chosen", 1);
    remember(prefix + "racion.region.chosen", 1);
    remember("racion.lang", lang);
    cookie("racion_lang", lang);
    cookie("racion_country", country);
    cookie("racion_country_chosen", "1");
  }
  function commit(cfg, settings, meta, languages, serverPage) {
    persist(settings, meta);
    if (!serverPage) {
      window.dispatchEvent(new CustomEvent("racion:preferences", {detail: settings}));
      return;
    }
    const {country, lang} = settings;
    const url = new URL(location.href);
    if (lang !== cfg.lang) {
      const alt = languages.find(l => l.code === lang);
      // В каталоге фильтры меняют адрес без перезагрузки. Берём актуальную строку запроса.
      url.pathname = new URL(alt.href, location.href).pathname;
      if (!cfg.languages?.length) { url.search = ""; url.hash = ""; }
      url.searchParams.delete("lang");
    }
    if (country !== cfg.country) {
      for (const key of ["p", "price", "pmin"]) url.searchParams.delete(key);
    }
    url.searchParams.delete("country");
    if (country !== cfg.country || lang !== cfg.lang || url.href !== location.href) {
      if (!document.cookie.includes("racion_country=" + country)) url.searchParams.set("country", country);
      if (url.href === location.href) location.reload();
      else location.assign(window.racionVK?.url(url.href) || url.href);
    }
  }

  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text) node.textContent = text;
    return node;
  }
  function button(cls, label, action) {
    const b = el("button", cls);
    b.type = "button";
    if (label) b.setAttribute("aria-label", label);
    b.addEventListener("click", action);
    return b;
  }
  const icons = {
    back: "M15 5l-7 7 7 7", close: "M6 6l12 12M6 18L18 6", next: "M9 5l7 7-7 7",
    tick: "M5 12l5 5L20 6", search: "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6",
    region: "M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
    language: "M3 5h11M8 3v2M5 9c1 3 4 6 7 7M12 5C11 10 8 15 3 17M13 21l4-11 4 11M15 17h4"
  };
  function icon(name) {
    const node = el("span","pref-icon");
    node.setAttribute("aria-hidden", "true");
    node.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="' + icons[name] + '"/></svg>';
    return node;
  }
  function flag(code) {
    const span = el("span", "fi fi-" + code.toLowerCase());
    span.setAttribute("aria-hidden", "true");
    return span;
  }
  function fold(s) {
    return s.toLowerCase().replace(/ё/g,"е").trim();
  }
  async function get(url, signal) {
    const res = await fetch(url, {signal});
    if (!res.ok) throw new Error("metadata");
    return res.json();
  }
  // После «Назад» браузер может восстановить HTML с ценами прежнего рынка.
  window.addEventListener("pageshow", e => {
    const data = document.getElementById("pref-data");
    if (!data || !e.persisted || new URL(location.href).searchParams.has("country")) return;
    const active = document.cookie.match(/(?:^|;\s*)racion_country=([A-Z]{2})(?:;|$)/)?.[1];
    if (active && active !== JSON.parse(data.textContent).country) location.reload();
  });
  function open(trigger) {
    if (document.querySelector("dialog.pref")) return;
    const server = document.getElementById("pref-data");
    const config = server?.textContent || document.querySelector("[data-pref-config]")?.dataset.prefConfig;
    if (!config) return;
    const cfg = JSON.parse(config);
    const prev = draft();
    const settings = {lang: cfg.lang, country: cfg.country || prev.country || "RU",
      region: (prev.country === cfg.country && prev.region !== "643" && prev.region) || ""};
    const dlg = el("dialog", "pref");
    dlg.setAttribute("aria-labelledby","pref-title");
    const head = el("div", "pref-head");
    const close = button("pref-circle", cfg.close, () => dlg.close());
    close.append(icon("close"));
    const title = el("h2", "", cfg.title);
    title.id = "pref-title";
    const back = button("pref-circle", cfg.back, () => summary(view));
    back.append(icon("back"));
    back.hidden = true;
    head.append(back,title,close);
    const body = el("div", "pref-body");
    const foot = el("div", "pref-foot");
    const save = button("pref-save", "", () => {
      if (!market().hasRegions) settings.region = "";
      dlg.close();
      commit(cfg, settings, meta, languages, !!server);
    });
    save.textContent = cfg.save;
    foot.append(save);
    foot.hidden = true;
    dlg.append(head,body,foot);
    (trigger.closest(".showcase") || document.body).append(dlg);
    const controller = new AbortController();
    dlg.addEventListener("close", () => { controller.abort(); dlg.remove(); });
    dlg.addEventListener("click", e => {
      if (e.target !== dlg) return;
      const r = dlg.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dlg.close();
    });
    dlg.addEventListener("cancel", e => {
      if (view) { e.preventDefault(); summary(view); }
    });
    let meta, countries, regions, languages, view;
    function market() { return countries.find(c => c.code === settings.country); }
    function summary(focus) {
      view = "";
      title.textContent = cfg.title;
      back.hidden = true;
      foot.hidden = false;
      const rows = el("div","pref-rows");
      const row = (key, label, value, options, marker) => {
        const b = button("pref-row","",() => choices(key,label,options));
        b.dataset.field = key;
        b.disabled = options.length <= 1;
        const text = el("span", "pref-value");
        text.append(el("small","",label),el("strong","",value));
        const badge = el("span","pref-badge");
        badge.append(marker);
        b.append(badge,text);
        if (!b.disabled) b.append(icon("next"));
        rows.append(b);
      };
      row("lang",cfg.language,languages.find(l => l.code === settings.lang)?.label || cfg.name,languages,icon("language"));
      const country = market();
      row("country",cfg.prices,country.label + " · " + country.note,countries,flag(country.code));
      if (country.hasRegions) {
        row("region",cfg.region,regions.find(r => r.code === settings.region)?.label || cfg.all,regions,icon("region"));
      }
      body.replaceChildren(rows, el("p","pref-hint", country.code === "JP" && cfg.hintJP ? cfg.hintJP : cfg.hint));
      if (server && !cfg.languages?.length) {
        const note = el("p","pref-hint",cfg.catalogHint);
        body.prepend(note);
        save.textContent = settings.lang === cfg.lang ? cfg.save : cfg.catalog;
      }
      rows.querySelector('[data-field="' + (focus || "lang") + '"]:enabled')?.focus({preventScroll:true});
    }
    function choices(key, label, options) {
      view = key;
      title.textContent = label;
      back.hidden = false;
      foot.hidden = true;
      const search = el("label","pref-search");
      const input = el("input");
      input.type = "search";
      input.placeholder = cfg.search;
      input.setAttribute("aria-label",label);
      search.append(icon("search"),input);
      const list = el("div","pref-options");
      function filter() {
        const q = fold(input.value);
        const fragment = document.createDocumentFragment();
        // Сначала сам город, затем совпадения по области или коду валюты.
        const rank = o => {
          const label = fold(o.label);
          if (label === q || fold(o.code) === q) return 0;
          if (label.startsWith(q)) return 1;
          if (label.includes(q)) return 2;
          return fold([o.note,o.code].join(" ")).includes(q) ? 3 : 4;
        };
        const items = q ? options.filter(o => rank(o) < 4).sort((a,b) => rank(a) - rank(b)) : options;
        for (const o of items) {
          const active = settings[key] === o.code;
          const b = button("pref-option","",() => {
            settings[key] = o.code;
            summary(key);
          });
          b.setAttribute("aria-pressed", String(active));
          if (o.flag) b.append(flag(o.flag));
          const text = el("span","pref-value",o.label);
          if (o.note && o.note !== o.label) text.append(el("small","",o.note));
          b.append(text);
          if (active) b.append(icon("tick"));
          fragment.append(b);
        }
        if (!fragment.childNodes.length) fragment.append(el("p","pref-hint",cfg.empty));
        list.replaceChildren(fragment);
        list.scrollTop = 0;
      }
      input.addEventListener("input",filter);
      body.replaceChildren(search,list);
      filter();
      const selected = list.querySelector('[aria-pressed="true"]');
      if (selected) list.scrollTop = Math.max(0,selected.offsetTop - list.clientHeight / 3);
      if (matchMedia("(pointer:fine)").matches) input.focus({preventScroll:true});
      else back.focus({preventScroll:true});
    }
    async function init() {
      const spin = el("div","pref-spin");
      spin.setAttribute("role","status");
      body.replaceChildren(spin);
      try {
        // Один запрос даёт страны, валюты, все регионы РФ и доступность магазинов.
        meta = await get("/api/meta?country=RU&lang=" + encodeURIComponent(cfg.lang),controller.signal);
        if (!dlg.open) return;
        countries = meta.countries.map(c => ({...c,flag:c.code,note:c.currency + " " + c.symbol}));
        if (!market()) settings.country = "RU";
        const names = new Map((meta.regions || []).map(r => [r.code,r.name]));
        regions = (meta.regions || []).filter(r => r.kind !== "rf")
          .map(r => ({code:r.code,label:r.name,note:r.kind === "city" ? names.get(r.parent) : ""}))
          .sort((a,b) => a.label.localeCompare(b.label,"ru"));
        regions.unshift({code:"",label:cfg.all});
        languages = server ? (cfg.languages || []).map(l => ({code:l.Lang,label:l.Name,flag:l.Flag,note:l.English,href:l.Href})) : cfg.languages;
        if (server && !languages.length) {
          const list = await get("/api/locales",controller.signal);
          if (!dlg.open) return;
          languages = list.map(l => ({code:l.code,label:l.name,flag:l.flag,note:l.english,
            href:(l.code === "ru" ? "" : "/" + l.code) + "/recipes"}));
        }
        summary();
        if (trigger.dataset.preferences === "country") choices("country",cfg.prices,countries);
        if (trigger.dataset.preferences === "region" && market().hasRegions) choices("region",cfg.region,regions);
      } catch {
        if (!dlg.open) return;
        const retry = button("pref-save","",init);
        retry.textContent = cfg.retry;
        body.replaceChildren(el("p","pref-hint",cfg.error),retry);
      }
    }
    dlg.showModal();
    init();
  }
  document.addEventListener("click", e => {
    const trigger = e.target.closest("[data-preferences]");
    if (trigger) open(trigger);
  });
})();
