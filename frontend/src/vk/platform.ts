import bridge, { type Insets, type ParentConfigData } from "@vkontakte/vk-bridge";
import { readJSON, setGuestSpace, writeJSON } from "../lib/storage";

// Launch data is not an identity assertion. The mini app only calls guest APIs.
const embedded = bridge.isEmbedded();
// Keep the storage namespace across a WebView reload after clearing the launch URL.
// The numeric suffix separates local checklists, it never authenticates an API request.
const app = "racion.vk.54990418";
const launch = new URLSearchParams(location.search);
let vkUser = launch.get("vk_user_id") ?? history.state?.vkScope ?? "";
if (embedded && !vkUser && !launch.has("vk_app_id")) {
  try { vkUser = sessionStorage.getItem(app) ?? ""; } catch { /* storage disabled */ }
}
const scope = embedded ? (/^\d+$/.test(vkUser) ? vkUser : "guest") : "preview";
export const readLocal = <T>(name: string, fallback: T) => readJSON(name, fallback);
export const saveLocal = (name: string, value: unknown) => writeJSON(name, value);

function safeArea(insets?: Insets) {
  if (!insets) return;
  for (const edge of ["top", "bottom", "left", "right"] as const) {
    const size = insets[edge];
    if (Number.isFinite(size) && size >= 0 && size <= 180)
      document.documentElement.style.setProperty("--vk-" + edge, size + "px");
  }
}

function configure(config: ParentConfigData) {
  if (config.appearance === "dark" || config.appearance === "light")
    document.documentElement.dataset.theme = config.appearance;
  if ("insets" in config) safeArea(config.insets);
}

export function startVK() {
  setGuestSpace(app + "." + scope + ".");
  if (embedded) {
    bridge.subscribe(({ detail }) => {
      if (detail.type === "VKWebAppUpdateConfig") configure(detail.data);
      if (detail.type === "VKWebAppUpdateInsets") safeArea(detail.data.insets);
    });
    void bridge.send("VKWebAppInit").then(() => bridge.send("VKWebAppGetConfig")).then(configure).catch(() => {});
  }
  // The host may include launch parameters even when opening a separate webview.
  if (location.search) history.replaceState({ vkScope: scope }, "", location.pathname);
}

export function setRootPanel(root: boolean) {
  if (bridge.isWebView()) void bridge.send("VKWebAppSetSwipeSettings", { history: root }).catch(() => {});
}

export function haptic() {
  if (bridge.isWebView()) void bridge.send("VKWebAppTapticSelectionChanged").catch(() => {});
}

export async function shareRecipe(id: string, guideSlug?: string) {
  const link = guideSlug
    ? "https://racion.app/recipes/chef/shef-marat/" + encodeURIComponent(guideSlug)
    : "https://racion.app/recipe/" + encodeURIComponent(id);
  if (embedded) {
    await bridge.send("VKWebAppShare", { link });
  } else if (navigator.share) {
    await navigator.share({ url: link });
  } else {
    await navigator.clipboard.writeText(link);
    return "Ссылка скопирована";
  }
  return "";
}
