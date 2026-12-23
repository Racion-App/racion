import type { Dish, Plan, Recipe, ShopItem } from "../lib/types";

export type Guide = { slug: string; ingredients: string[]; steps: string[]; source: string };
export type Card = { guide?: Guide; SelectionLabel: string; Href: string; ID: string; Title: string; Image: string; TimeLabel: string; KcalLabel: string; Slot_: string; Money: string };
export type Filters = Record<string, string[]>;
export type Group = { param: string; label: string; multiple: boolean; options: { id: string; label: string }[] };
type Results = { items: Card[] | null; total: number; filters?: Group[] };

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

export const loadWeek = (id: string) => api<Plan>("plans/" + encodeURIComponent(id));
export const replaceDish = (plan: Plan, day: number, dish: Dish) =>
  api<Plan>("plans/" + encodeURIComponent(plan.id) + "/swap", {
    day, slot: dish.slot, current: dish.recipeId, swaps: plan.swaps, scheduleEdits: plan.scheduleEdits ?? 0,
  });
export const recipe = (id: string, country: string, signal: AbortSignal) =>
  api<Recipe>("recipes/" + encodeURIComponent(id) + "?country=" + encodeURIComponent(country), undefined, signal);

export function search(q: string, filters: Filters, country: string, offset: number, signal: AbortSignal) {
  const args = new URLSearchParams({ view: "mini", guides: "1", q, country, limit: "18", offset: String(offset) });
  for (const [param, values] of Object.entries(filters)) for (const value of values) args.append(param, value);
  return api<Results>("recipes?" + args, undefined, signal);
}

export const meals: Record<string, string> = { breakfast: "Завтрак", lunch: "Обед", dinner: "Ужин", snack: "Перекус" };
export const toggle = (ids: string[], id: string) => ids.includes(id) ? ids.filter(x => x !== id) : [...ids, id];
export const num = (n: number) => n.toLocaleString("ru-RU", { maximumFractionDigits: 1 });
export function amount(n: number, unit: string) {
  const suffix: Record<string, string> = { g: "г", ml: "мл", pcs: "шт.", kg: "кг", l: "л" };
  return (n > 0 && n < 0.05 ? "<0,1" : num(n)) + " " + (suffix[unit] ?? unit);
}
export const shoppingKey = (item: ShopItem) => [item.ingredientId, item.unit, item.buy, item.needed].join(":");
// The planner clears pantry for basics the user explicitly chose to buy.
export const needed = (item: ShopItem) => !item.atHome && item.buy > 0 && !item.pantry;

// Only carry a checkmark across a swap when the shopping quantity still matches.
export function checkedItems(plan: Plan, keys: string[], recent?: Record<string, boolean> | null) {
  const saved = new Set(keys);
  return plan.shopping.flatMap(group => group.items).filter(needed)
    .filter(item => recent ? recent[item.ingredientId] === true : saved.has(shoppingKey(item)))
    .map(shoppingKey);
}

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
