(() => {
  "use strict";
  const catalog = document.querySelector("[data-sr-catalog]");
  if (!catalog) return;
  const labels = catalog.dataset;
  const main = catalog.querySelector(".catmain");
  const side = catalog.querySelector(".catside");
  const heart = catalog.querySelector("#sr-heart").content.firstElementChild;
  const saved = new Set(), pending = new Set();
  let ready = false, opener;

  function paint(button) {
    const id = button.dataset.srSave;
    const on = saved.has(id);
    button.disabled = pending.has(id);
    button.setAttribute("aria-pressed", String(on));
    button.setAttribute("aria-label", on ? labels.favOn : labels.favOff);
    button.title = button.getAttribute("aria-label");
  }
  function refreshHearts() {
    main.querySelectorAll("[data-sr-save]").forEach(paint);
  }
  function enhance() {
    const carousel = main.querySelector(".sr-controls");
    if (carousel) carousel.hidden = false;
    const tab = main.querySelector(".cattabs__tab[aria-current]");
    if (tab && tab.parentNode.scrollWidth > tab.parentNode.clientWidth) {
      tab.parentNode.scrollLeft = tab.offsetLeft - tab.parentNode.offsetLeft - 8;
    }
    for (const item of main.querySelectorAll(".sr-mini, .rcard-wrap:not([data-guide])")) {
      const url = item.querySelector("a[href]")?.pathname;
      if (!url || item.querySelector("[data-sr-save]")) continue;
      const button = heart.cloneNode(true);
      button.dataset.srSave = url.split("/").pop();
      paint(button);
      item.append(button);
    }
    syncFilters();
  }
  function syncFilters() {
    const open = side.classList.contains("is-open");
    main.inert = open;
    main.querySelectorAll("[data-filters-open]").forEach(el => el.setAttribute("aria-expanded", String(open)));
    if (!open && opener) {
      const target = opener.isConnected ? opener : main.querySelector(".sr-filters");
      target?.focus({preventScroll: true});
      opener = null;
    }
  }
  // Use ssr.js's close action so its state survives the next AJAX update.
  document.addEventListener("click", event => {
    if (!side.classList.contains("is-open") || side.contains(event.target) ||
        event.target.closest("[data-filters-open], .pages__country")) return;
    event.preventDefault();
    event.stopPropagation();
    side.querySelector(".catside__close")?.click();
  }, true);
  side.addEventListener("keydown", event => {
    if (event.key !== "Tab") return;
    const first = side.querySelector(".filters__reset, .catside__close");
    const last = side.querySelector(".catside__done");
    if (event.shiftKey && event.target === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && event.target === last) {
      event.preventDefault();
      first.focus();
    }
  });
  function showError(text) {
    const note = document.createElement("div");
    note.className = "toast";
    note.setAttribute("role", "alert");
    note.textContent = text;
    document.body.append(note);
    setTimeout(() => note.remove(), 3500);
  }
  function login() {
    location.assign((window.racionVK?.url(labels.login) || labels.login) + "?next=" + encodeURIComponent(location.pathname + location.search));
  }
  async function loadFavorites() {
    if (labels.auth !== "1") return;
    const response = await fetch("/api/me/favorites", {cache: "no-store"});
    if (response.status === 401) { labels.auth = ""; return; }
    if (!response.ok) return;
    const items = await response.json();
    saved.clear();
    items.forEach(item => saved.add(item.id));
    ready = true;
    refreshHearts();
  }
  let loading = loadFavorites().catch(() => {});
  window.addEventListener("pageshow", event => {
    if (event.persisted) loading = loadFavorites().catch(() => {});
  });
  async function favorite(id) {
    if (labels.auth !== "1") return login();
    if (pending.has(id)) return;
    pending.add(id);
    refreshHearts();
    try {
      await loading;
      if (labels.auth !== "1") return login();
      if (!ready) {
        loading = loadFavorites();
        await loading;
        if (labels.auth !== "1") return login();
        if (!ready) throw new Error();
      }
      const result = await fetch("/api/recipes/" + encodeURIComponent(id) + "/favorite", {
        method: saved.has(id) ? "DELETE" : "PUT",
        headers: {"Content-Type":"application/json"}
      });
      if (result.status === 401) return login();
      const state = await result.json();
      if (!result.ok) return showError(state.error || labels.failure);
      if (state.favorite) saved.add(id);
      else saved.delete(id);
    } catch {
      showError(labels.failure);
    } finally {
      pending.delete(id);
      refreshHearts();
    }
  }
  catalog.addEventListener("click", event => {
    const control = event.target.closest("[data-map-step]");
    const button = event.target.closest("[data-sr-save]");
    const trigger = event.target.closest("[data-filters-open], .pages__country");
    if (button) favorite(button.dataset.srSave);
    if (control) {
      const slides = Array.from(main.querySelectorAll(".sr-slide"));
      const n = (slides.findIndex(s => !s.hidden) + Number(control.dataset.mapStep) + slides.length) % slides.length;
      slides.forEach((s, i) => { s.hidden = i !== n; });
      main.querySelectorAll(".sr-controls i").forEach((el, i) => el.classList.toggle("is-current", i === n));
    }
    if (trigger) {
      opener = trigger;
      const anchor = trigger.hash;
      if (anchor) event.preventDefault();
      requestAnimationFrame(() => {
        if (!side.classList.contains("is-open")) return;
        const el = trigger.hasAttribute("data-sr-have") ? side.querySelector(".havein input[role=combobox]") :
          anchor === "#country" ? side.querySelector("#country summary") :
          anchor ? document.getElementById(anchor.slice(1)) : side.querySelector(".catside__close");
        el?.focus({preventScroll:true});
        if (el) side.scrollTop = Math.max(0, el.getBoundingClientRect().top - side.getBoundingClientRect().top + side.scrollTop - 84);
      });
    }
  });
  // ssr.js replaces just the contents of .catmain for search, filters and history.
  new MutationObserver(enhance).observe(main, {childList:true});
  new MutationObserver(syncFilters).observe(side, {attributes:true, attributeFilter:["class"]});
  enhance();
})();
