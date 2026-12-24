import bridge, { type Insets, type ParentConfigData } from "@vkontakte/vk-bridge";
import { readJSON, setGuestSpace, writeJSON } from "../lib/storage";

// Only the server can validate the signed launch. The browser scopes local preferences.
const embedded = bridge.isEmbedded();
// Keep the storage namespace across a WebView reload after clearing the launch URL.
// The numeric suffix separates local checklists, it never authenticates an API request.
const app = "racion.vk.54990418";
const launch = new URLSearchParams(location.search);
// Keep the raw encoding for the VK signature. Never persist the launch or put it in a request URL.
const signedLaunch = location.search.slice(1).split("&").filter(field => /^(vk_[^=]+|sign)=/.test(field)).join("&");
export const canSignIn = embedded && launch.get("vk_app_id") === "54990418" && !!launch.get("sign") && !!launch.get("vk_ts") && /^[1-9]\d*$/.test(launch.get("vk_user_id") ?? "");
export function vkAuthorization() {
  if (!canSignIn) throw new Error("Снова откройте «Рацион» через VK.");
  return "VKMini " + signedLaunch;
}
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

export function selectStorage(signedIn: boolean) {
  setGuestSpace(app + "." + scope + "." + (signedIn ? "profile." : ""));
}
export function startVK() {
  selectStorage(false);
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
