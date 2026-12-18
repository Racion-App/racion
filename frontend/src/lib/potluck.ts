export const guestPresets = [4, 6, 8, 12, 16, 24];
export const menuStyles = ["classic", "cheap", "lavish", "buffet"] as const;
export type MenuStyle = typeof menuStyles[number];
export const potluckLimit = 60;

// Пока организатор не менял порции вручную, готовим по одной на гостя.
export type DishPick = { recipeId: string; title: string; image: string; servings?: number };

export function extraDishes(picks: DishPick[], base: { recipeId?: string }[], guests: number) {
  const seen = new Set(base.map(dish => dish.recipeId));
  return picks.filter(pick => {
    if (seen.has(pick.recipeId)) return false;
    seen.add(pick.recipeId);
    return true;
  }).map(pick => ({ ...pick, servings: pick.servings ?? guests }));
}

export function recipePayload(picks: DishPick[], guests: number) {
  return picks.map(({ recipeId, servings }) => ({ recipeId, servings: servings ?? guests }));
}

export function validGuests(value: string) {
  return /^\d{1,2}$/.test(value) && Number(value) >= 1 && Number(value) <= 40;
}

export function potluckSettings(query: URLSearchParams) {
  const variant = query.get("variant") || "6";
  const style = menuStyles.find(key => key === variant) ?? "classic";
  const requested = query.get("guests") ?? (validGuests(variant) ? variant : style === "lavish" ? "8" : "6");
  const guests = /^\d{1,3}$/.test(requested) ? requested : "";
  return { style, guests, country: query.get("country") || "", plan: query.get("plan") };
}

export function potluckSource(style: MenuStyle, count: string, country: string, plan: string | null) {
  if (plan) return new URLSearchParams({ plan }).toString();
  if (!validGuests(count)) return "";
  const guests = String(Number(count));
  const variant = style === "classic" ? (["4", "8"].includes(guests) ? guests : "6") : style;
  return new URLSearchParams({ variant, country, guests }).toString();
}
