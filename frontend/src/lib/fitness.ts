import type { Recipe } from "./types";
import { readJSON } from "./storage";
import { validResult, validRoutine, type Result, type Routine } from "./workouts";

export type Nutrition = Pick<Recipe, "kcal" | "protein" | "fat" | "carb">;
export type Food = Nutrition & { title: string; recipeId?: string; portions: number };
export type Entry = { id: string } & ({ type: "food"; food: Food } | { type: "sport"; activity: string; minutes: number; result?: Result });
export type Day = { entries: Entry[]; menu: string[]; plan?: Routine };
export const activities = ["walk", "gym", "run", "bike", "swim", "yoga", "dance", "other"] as const;
export const fields = ["kcal", "protein", "fat", "carb"] as const;

const options = [
  ["omelette_cheese", "syrniki", "oatmeal_banana", "cottage_bowl", "lavash_roll_breakfast", "oatmeal_berries", "toast_egg_avocado_free"],
  ["buckwheat_chicken", "plov", "lentil_soup", "pasta_bolognese", "borscht", "chicken_noodle_soup", "pea_soup"],
  ["salmon_rice", "shrimp_pasta", "chicken_salad_warm", "turkey_meatballs", "vegetable_ragout", "tuna_pasta_salad", "stir_fry_chicken"],
  ["snack_cottage_honey", "snack_apple_nuts", "snack_egg_cucumber", "snack_yogurt_berries", "snack_cheese_toast", "snack_banana_pb", "snack_ryazhenka"],
];
export const rounds = [
  ["omelette_cheese", "syrniki"], ["plov", "buckwheat_chicken"], ["salmon_rice", "shrimp_pasta"],
  ["snack_egg_cucumber", "snack_cottage_honey"], ["chicken_noodle_soup", "lentil_soup"],
  ["oatmeal_banana", "cottage_bowl"], ["turkey_meatballs", "chicken_salad_warm"],
];

export function dayKey(date: Date) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
}

export function shiftDay(date: Date, delta: number) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + delta, 12);
}

export function weekOf(date: Date) {
  const offset = (date.getDay() + 6) % 7;
  return Array.from({ length: 7 }, (_, i) => shiftDay(date, i - offset));
}

export function nextDish(slot: number, current: string) {
  const row = options[slot];
  return row[(row.indexOf(current) + 1) % row.length];
}

function validEntry(entry: Entry) {
  if (!entry || typeof entry.id !== "string") return false;
  if (entry.type === "sport") return typeof entry.activity === "string" && Number.isFinite(entry.minutes) && entry.minutes > 0 && entry.minutes <= 1440;
  const f = entry.type === "food" && entry.food;
  return !!f && typeof f.title === "string" && Number.isFinite(f.portions) && f.portions > 0 && f.portions <= 50 &&
    fields.every(k => Number.isFinite(f[k]) && f[k] >= 0 && f[k] <= 99999);
}

export function loadDay(key: string, date: Date): Day {
  const data = readJSON<Partial<Day> | null>(key, null);
  const index = (date.getDay() + 6) % 7;
  return {
    plan: validRoutine(data?.plan) ? data.plan : undefined,
    entries: Array.isArray(data?.entries) ? data.entries.filter(validEntry).map(entry => {
      if (entry.type === "sport" && entry.result && !validResult(entry.result)) return { ...entry, result: undefined };
      return entry;
    }) : [],
    menu: options.map((row, i) => {
      const id = data?.menu?.[i];
      return id && row.includes(id) ? id : row[index];
    }),
  };
}

export function totals(entries: Entry[]) {
  const sum = { kcal: 0, protein: 0, fat: 0, carb: 0, minutes: 0 };
  for (const e of entries) {
    if (e.type === "sport") sum.minutes += e.minutes;
    else for (const key of fields) sum[key] += e.food[key] * e.food.portions;
  }
  return sum;
}

export function foodFrom(recipe: Recipe): Food {
  const { id, title, kcal, protein, fat, carb } = recipe;
  return { title, recipeId: id, kcal, protein, fat, carb, portions: 1 };
}
