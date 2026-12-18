import type { Dish, Params, Plan, TasteSignal } from "./types";
import { readJSON, writeJSON } from "./storage";
import { weekPhoto, weekPhotos } from "./weekPhotos";

export type Seat = { key: string; member: number; name: string };
export type MemoryRow = {
  recipeId: string; title: string; image?: string; seat: string; favorite: boolean;
  cooked: string[]; replaced: string[];
};
export type TasteBook = { paused: boolean; rows: MemoryRow[] };
const key = (userId?: string) => "racion.taste.v1." + (userId || "guest");
const limit = 240;

export function tasteBook(userId?: string): TasteBook {
  const b = readJSON<Partial<TasteBook> | null>(key(userId), null);
  const rows = Array.isArray(b?.rows) ? b.rows.filter(r => r && typeof r.recipeId === "string" &&
    typeof r.title === "string" && typeof r.seat === "string" && typeof r.favorite === "boolean" &&
    Array.isArray(r.cooked) && Array.isArray(r.replaced)) : [];
  return { paused: b?.paused === true, rows: rows.slice(0, limit) };
}

export function saveTasteBook(book: TasteBook, userId?: string) {
  const rows = book.rows.filter(r => r.favorite || r.cooked.length || r.replaced.length);
  const next = { paused: book.paused, rows: rows.slice(0, limit) };
  writeJSON(key(userId), next);
  return next;
}

// Имена нужны для сопоставления при смене порядка в анкете. За пределы браузера
// вместе с отметкой уходит только номер места в текущем составе семьи.
export function seats(p: Partial<Params>, names?: Plan["members"]): Seat[] {
  const result: Seat[] = [{ key: "", member: 0, name: "" }];
  const add = (member: number, title?: string) => {
    const name = title?.trim() || "";
    const role = member > 8 ? "child" : "adult";
    const base = role + ":" + (name ? name.toLowerCase() : "#" + member);
    const key = result.some(r => r.key === base) ? base + "#" + member : base;
    result.push({ key, member, name });
  };
  for (let n = 0; n < Math.min(8, p.adults ?? p.members?.length ?? 0); n++) {
    add(n + 1, names?.[n]?.name || p.members?.[n]?.name);
  }
  p.kids?.slice(0, 8).forEach((kid, n) => {
    if (kid.feeding === "shared" || kid.sharesMeals || Object.values(kid.meals ?? {}).includes("shared")) add(9 + n, kid.name);
  });
  return result;
}

export function signals(rows: MemoryRow[], people: Seat[]): TasteSignal[] {
  const out: TasteSignal[] = [];
  for (const row of rows) {
    const seat = people.find(p => p.key === row.seat);
    if (!seat) continue;
    out.push({ recipeId: row.recipeId, member: seat.member, favorite: row.favorite,
      replaced: row.replaced.length, cooked: row.cooked.length });
  }
  return out.slice(0, limit);
}

export function memoryFor(p: Params, userId?: string, names?: Plan["members"]) {
  const book = tasteBook(userId);
  if (book.paused || !book.rows.length) return undefined;
  return signals(book.rows, seats(p, names));
}

// Не считаем одну и ту же отметку дважды. При отмене снимается только
// конкретная готовка. Простой просмотр предложений ничего не записывает.
export function rememberDish(plan: Plan, dish: Dish, day: number, userId: string | undefined,
  action: "favorite" | "cooked" | "replaced", on: boolean, seat = "") {
  const book = tasteBook(userId);
  if ((book.paused && on) || plan.basket || plan.occasion || !dish.recipeId || dish.leftover) return book;
  const previous = book.rows.find(r => r.recipeId === dish.recipeId && r.seat === seat);
  const row: MemoryRow = { favorite: false, cooked: [], replaced: [], ...previous,
    title: dish.title, recipeId: dish.recipeId, seat, image: weekPhoto(dish, weekPhotos(plan.shopping)) };
  if (action === "favorite") row.favorite = on;
  else {
    const mark = action === "cooked" ? [plan.days[day].date, dish.slot, dish.side?.recipeId].join("/") : plan.days[day].date;
    const other = row[action].filter(k => k !== mark);
    row[action] = on ? [mark, ...other].slice(0, 52) : other;
  }
  return saveTasteBook({ ...book, rows: [row, ...book.rows.filter(r => r !== previous)] }, userId);
}
