import type { Dish, Plan } from "./types";

// В сохранённых неделях адреса фотографий лежат в привязках покупок к блюдам.
export function weekPhotos(shopping: Plan["shopping"]) {
  const photos = new Map<string, string>();
  for (const group of shopping ?? []) for (const item of group.items) {
    for (const use of item.uses ?? []) {
      if (use.recipeId && use.image && /^\/(?:images\/recipes|media\/recipe(?:\/\d{4}\/\d{2})?)\/[\w-]+\.(?:webp|jpe?g|png)$/i.test(use.image)) {
        photos.set(use.recipeId, use.image);
      }
    }
  }
  return photos;
}

export function weekPhoto(dish: Dish, photos: Map<string, string>) {
  if (!dish.recipeId) return undefined;
  return photos.get(dish.recipeId) ?? (!dish.own && !dish.recipeId.startsWith("u_") && /^[\w-]+$/.test(dish.recipeId)
    ? `/images/recipes/${dish.recipeId}.webp` : undefined);
}

export function weekCover(plan: Plan) {
  const photos = weekPhotos(plan.shopping);
  const cover = new Set<string>();
  for (const day of plan.days) {
    if (day.skipped) continue;
    for (const dish of day.dishes) {
      if (!dish.recipeId || dish.own || dish.recipeId.startsWith("u_")) continue;
      const src = weekPhoto(dish, photos);
      if (src) cover.add(src);
      if (cover.size === 3) return [...cover];
    }
  }
  return [...cover];
}
