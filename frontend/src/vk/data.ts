import type { Dish, Meta, Params, Plan, Recipe, ShopItem } from "../lib/types";

export type Card = { ID: string; Title: string; Image: string; TimeLabel: string; KcalLabel: string; Slot_: string };
type Results = { items: Card[] | null; total: number };

export class MissingPlan extends Error {}

async function api<T>(path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  const url = new URL("/api/" + path, location.origin);
  url.searchParams.set("lang", "ru");
  // Do not link a guest week to a browser session from the main site.
  const response = await fetch(url, {
    credentials: "omit", referrerPolicy: "no-referrer", signal,
    ...(body === undefined ? {} : {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    }),
  });
  if (response.status === 404 && path.startsWith("plans/") && !body) throw new MissingPlan();
  if (!response.ok) throw new Error(String(response.status));
  return response.json();
}

export const metadata = () => api<Meta>("meta?country=RU");
export const loadWeek = (id: string) => api<Plan>("plans/" + encodeURIComponent(id));
export const createWeek = (params: Params) => api<Plan>("plans", params);
export const replaceDish = (plan: Plan, day: number, dish: Dish) =>
  api<Plan>("plans/" + encodeURIComponent(plan.id) + "/swap", {
    day, slot: dish.slot, current: dish.recipeId, swaps: plan.swaps, scheduleEdits: plan.scheduleEdits ?? 0,
  });
export const recipe = (id: string, signal: AbortSignal) =>
  api<Recipe>("recipes/" + encodeURIComponent(id) + "?country=RU", undefined, signal);
export function search(q: string, slot: string, offset: number, signal: AbortSignal) {
  const args = new URLSearchParams({ q, country: "RU", limit: "18", offset: String(offset) });
  if (slot) args.set("slot", slot);
  return api<Results>("recipes?" + args, undefined, signal);
}

export const meals: Record<string, string> = { breakfast: "Завтрак", lunch: "Обед", dinner: "Ужин", snack: "Перекус" };
export function initialParams(): Params {
  return {
    lang: "ru", country: "RU", store: "pyaterochka", region: "643", adults: 2, kids: [], members: [],
    budgetMode: "week", budgetValue: 5600, goal: "none", kcalTarget: 0,
    slots: ["breakfast", "lunch", "dinner"], equipment: ["stove", "oven", "microwave"],
    allergens: [], exclude: [], excludeTags: [], wants: [], have: [],
  };
}

export const toggle = (ids: string[], id: string) => ids.includes(id) ? ids.filter(x => x !== id) : [...ids, id];
export const num = (n: number) => n.toLocaleString("ru-RU", { maximumFractionDigits: 1 });
export const rub = (n: number) => num(Math.round(n)) + " ₽";
export function amount(n: number, unit: string) {
  const suffix: Record<string, string> = { g: "г", ml: "мл", pcs: "шт.", kg: "кг", l: "л" };
  return (n > 0 && n < 0.05 ? "<0,1" : num(n)) + " " + (suffix[unit] ?? unit);
}
export const shoppingKey = (item: ShopItem) => [item.ingredientId, item.unit, item.buy, item.needed].join(":");
// The planner clears pantry for basics the user explicitly chose to buy.
export const needed = (item: ShopItem) => !item.atHome && item.buy > 0 && !item.pantry;

export function portions(plan: Plan, dish: Dish) {
  const n = [dish.servings, dish.portions, plan.slotPortions?.[dish.slot], plan.portions]
    .find(v => v !== undefined && v > 0) ?? 1;
  return dish.batch && !dish.leftover ? n * 2 : n;
}

export function dateLabel(iso: string) {
  return new Date(iso + "T12:00:00").toLocaleDateString("ru", { day: "numeric", month: "short" }).replace(".", "");
}
export function localDate(offset: number) {
  const day = new Date();
  day.setDate(day.getDate() + offset);
  return [day.getFullYear(), String(day.getMonth() + 1).padStart(2, "0"), String(day.getDate()).padStart(2, "0")].join("-");
}
