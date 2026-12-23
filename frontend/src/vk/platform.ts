import bridge, { type Insets, type ParentConfigData } from "@vkontakte/vk-bridge";
import { readJSON, writeJSON, removeKey } from "../lib/storage";
import { rememberWeek } from "../lib/weeks";
import type { Plan } from "../lib/types";
import { cleanLaunch, sitePath, vkDestination } from "./routes";

const embedded = bridge.isEmbedded();
const launch = new URL(location.href);
// Launch parameters do not identify a signed-in Racion account.
// Keep guest data separate from the website and other VK profiles across
// full-page navigations. The numeric prefix is never sent as authentication.
const guestKey = "racion.vk.54990418";
function guestScope() {
  if (!embedded) return "preview";
  const id = launch.searchParams.get("vk_user_id") ?? history.state?.vkScope;
  const fresh = launch.searchParams.has("vk_app_id");
  let scope = /^\d+$/.test(id) ? String(id) : "";
  try {
    if (!scope && !fresh) scope = sessionStorage.getItem(guestKey) ?? "";
    if (scope) sessionStorage.setItem(guestKey, scope);
    else sessionStorage.removeItem(guestKey);
  } catch { /* browser storage disabled */ }
  return /^\d+$/.test(scope) ? scope : "guest";
}
const scope = guestScope();
const clean = cleanLaunch(launch);
if (clean !== location.pathname + location.search + location.hash)
  history.replaceState(history.state, "", clean);

const root = document.documentElement;
root.classList.add("in-vk");

function safeArea(insets?: Insets) {
  if (!insets) return;
  for (const edge of ["top", "bottom", "left", "right"] as const) {
    const size = insets[edge];
    if (Number.isFinite(size) && size >= 0 && size <= 180)
      root.style.setProperty("--vk-" + edge, size + "px");
  }
}

function configure(config: ParentConfigData) {
  if (config?.appearance === "dark" || config?.appearance === "light") {
    let manual = false;
    try { manual = !!localStorage.getItem("racion.theme"); } catch { /* storage disabled */ }
    if (!manual) root.dataset.theme = config.appearance;
  }
  if (config && "insets" in config) safeArea(config.insets);
}

const url = (raw: string) => vkDestination(raw, location.href);
function back(first: boolean) {
  if (bridge.isWebView()) void bridge.send("VKWebAppSetSwipeSettings", { history: first }).catch(() => {});
}
function haptic() {
  if (bridge.isWebView()) void bridge.send("VKWebAppTapticSelectionChanged").catch(() => {});
}

window.racionVK = {
  url, back, haptic,
  storagePrefix: guestKey + "." + scope + ".",
  preferenceCookie: window.parent !== window && location.protocol === "https:"
    ? "SameSite=None; Secure; Partitioned" : "SameSite=Lax",
  share: embedded ? async link => { await bridge.send("VKWebAppShare", { link }); } : undefined,
};

if (embedded) {
  bridge.subscribe(({ detail }) => {
    if (detail.type === "VKWebAppUpdateConfig") configure(detail.data);
    if (detail.type === "VKWebAppUpdateInsets") safeArea(detail.data.insets);
  });
  void bridge.send("VKWebAppInit").then(() => {
    back(sitePath(location.pathname) === "/");
    return bridge.send("VKWebAppGetConfig");
  }).then(configure).catch(() => {});
}

// Native links may be generated after the initial render by filters or a sheet.
// Let the site's own handlers handle modified clicks, hash links and downloads.
window.addEventListener("click", event => {
  const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
  if (!(link instanceof HTMLAnchorElement) || link.hasAttribute("download") ||
      link.target && link.target !== "_self" || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  if (link.origin !== location.origin) {
    if (/^https?:$/.test(link.protocol)) {
      link.target = "_blank";
      link.rel = "noopener noreferrer";
    }
    return;
  }
  const next = url(link.href);
  if (next !== link.href) link.href = next;
}, true);

window.addEventListener("submit", event => {
  const form = event.target;
  if (!(form instanceof HTMLFormElement) || !form.hasAttribute("action")) return;
  const next = url(form.action);
  if (next !== form.action) form.action = next;
}, true);

// Import a week from the first guest version once. Keep its original data if
// the request fails. An earlier check only applies to the exact same quantity.
async function importGuestWeek() {
  if (sitePath(location.pathname) !== "/" || scope === "guest") return;
  const key = guestKey + "." + scope;
  const id = readJSON(key + ".week", "");
  if (!id || !/^[\w-]+$/.test(id)) return;
  const response = await fetch("/api/plans/" + encodeURIComponent(id) + "?lang=ru", { credentials: "omit" });
  if (!response.ok) return;
  const plan: Plan = await response.json();
  if (plan.id !== id || !plan.days?.length) return;
  const old = new Set(readJSON<string[]>(key + ".checks." + id, []));
  const checked = readJSON<Record<string, boolean>>("racion.check." + id, {});
  for (const group of plan.shopping) for (const item of group.items) {
    const k = [item.ingredientId, item.unit, item.buy, item.needed].join(":");
    if (old.has(k)) checked[item.ingredientId] ??= true;
  }
  writeJSON("racion.check." + id, checked);
  rememberWeek(plan);
  if (!readJSON<{id:string}[]>("racion.weeks", []).some(w => w.id === id)) return;
  removeKey(key + ".week");
  window.dispatchEvent(new Event("racion:week-imported"));
}

void importGuestWeek().catch(() => {});
