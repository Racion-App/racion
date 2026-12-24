import type { Dish, Plan, PlanSummary, ShopItem } from "../lib/types";
import type { api } from "../lib/api";
import { amount, MissingPlan, needed, shoppingKey } from "./data";
import { readLocal, vkAuthorization } from "./platform";

export type Profile = { name: string; weeks: PlanSummary[] };

export async function accountEnabled(): Promise<boolean> {
  const res = await fetch("/api/vk/status", { credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store" });
  if (!res.ok) throw new Error("Не удалось проверить доступность входа.");
  return (await res.json()).enabled === true;
}

async function request<T>(path: string, method = "GET", data?: unknown, signal?: AbortSignal): Promise<T> {
  const res = await fetch("/api/vk/" + path + "?lang=ru", {
    method, signal, cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer", redirect: "error",
    headers: { "Content-Type": "application/json", Authorization: vkAuthorization() },
    body: data === undefined ? undefined : JSON.stringify(data),
  });
  if (res.status === 401) throw new Error("Снова откройте «Рацион» через VK и войдите в кабинет.");
  if (res.status === 404) throw new MissingPlan("Неделя недоступна.");
  if (!res.ok) {
    const info = await res.json().catch(() => null);
    throw new Error(info?.error || "Не удалось сохранить изменения. Попробуйте ещё раз.");
  }
  return res.status === 204 ? undefined as T : res.json();
}

export function failure(e: unknown) {
  return e instanceof Error && !(e instanceof TypeError) ? e.message : "Проверьте подключение и попробуйте ещё раз.";
}
export const onlyWeeks = (rows?: PlanSummary[] | null) => (rows ?? []).filter(row => !row.occasion);
export async function signIn(): Promise<Profile> {
  // Both entry points resolve the existing VK ID before creating a missing profile.
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6500);
  try {
    const user = await request<Profile>("account", "POST", { create: true }, controller.signal);
    return { name: user.name, weeks: onlyWeeks(user.weeks) };
  } catch (e) {
    if (controller.signal.aborted) throw new Error("Не удалось войти. Проверьте соединение и попробуйте ещё раз.");
    throw e;
  } finally { clearTimeout(timeout); }
}
export const historyList = async () => onlyWeeks(await request<PlanSummary[]>("weeks"));
const path = (id: string) => "plans/" + encodeURIComponent(id);
export const createPrivate: typeof api.createPlan = (params, sharedDishes, tasteMemory) =>
  request<Plan>("plans", "POST", { ...params, sharedDishes, tasteMemory });
export const openPrivate = (id: string) => request<Plan>(path(id));
export const swapPrivate = (plan: Plan, day: number, dish: Dish) =>
  request<Plan>(path(plan.id) + "/swap", "POST", {
    day, slot: dish.slot, current: dish.recipeId, swaps: plan.swaps, scheduleEdits: plan.scheduleEdits ?? 0,
  });
export const loadChecks = (id: string) => request<string[]>(path(id) + "/checks");
export const updateCheck = (id: string, item: ShopItem, checked: boolean) =>
  request<void>(path(id) + "/checks", "PUT", {
    checked, itemId: item.ingredientId, name: item.name, qty: amount(item.buy, item.unit), cost: item.cost,
  });

// Claim only on request. Transfer existing checkmarks without clearing newer ones on the server.
export async function importGuest(plan: Plan, keys: string[]) {
  await request<void>(path(plan.id) + "/save", "POST", {});
  const checks = new Set(await loadChecks(plan.id));
  for (const item of plan.shopping.flatMap(g => g.items)) {
    if (needed(item) && keys.includes(shoppingKey(item)) && !checks.has(item.ingredientId)) {
      await updateCheck(plan.id, item, true);
      checks.add(item.ingredientId);
    }
  }
}

export function guestWeekID() {
  const recent = readLocal<{ id: string }[]>("racion.weeks", []);
  return readLocal<string>("week", recent?.[0]?.id ?? "");
}
