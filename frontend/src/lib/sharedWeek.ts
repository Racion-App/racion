import type { Plan } from "./types";

// До четырёх основных приёмов в день. В старых неделях признак own
// может отсутствовать, но у личных рецептов остаётся префикс u_.
export function sharedRecipeIds(values: unknown): string[] {
  if (!Array.isArray(values)) return [];
  const ids = new Set<string>();
  for (const id of values) {
    if (typeof id !== "string" || !/^[\w-]{1,160}$/.test(id) || id.startsWith("u_")) continue;
    ids.add(id);
    if (ids.size === 28) break;
  }
  return [...ids];
}

// Актуальную публичность и применимость рецептов проверяет сервер.
export function sharedDishIds(plan: Plan) {
  if (plan.occasion || plan.basket) return [];
  return sharedRecipeIds(plan.days.flatMap(day => day.skipped ? [] : day.dishes
    .filter(dish => !dish.own && !dish.course && !dish.drinkMl && ["breakfast", "lunch", "dinner", "snack"].includes(dish.slot))
    .map(dish => dish.recipeId)));
}
