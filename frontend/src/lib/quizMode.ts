import { localKey } from "./storage";
import type { Child, Meta, Params, Store } from "./types";
import { mealSlots } from "./kids";
import { adultMean, editAdult } from "./familyEnergy";
import labels from "../i18n/quiz-modes.json";

export const quizModeKey = "racion.quiz.mode";
// planner.Normalize сбрасывает суммы выше этого значения в бюджет по умолчанию.
export const budgetLimit = 1_000_000;
export const quizText = (lang: string) => labels[lang as keyof typeof labels] ?? labels.en;

export function startInPro(query: URLSearchParams) {
  const mode = query.get("mode");
  if (mode === "pro" || mode === "steps") return mode === "pro";
  try { return localStorage.getItem(localKey(quizModeKey)) === "pro"; } catch { return false; }
}

// Кнопка в «Про» обязана проверить и те разделы, которые пользователь не открывал.
export function firstIncomplete(p: Params, stores: Store[], meta: Meta | null, missingMeal: boolean): number {
  return [1, 2, 3, 6, 7].find(n => !stepReady(n, p, stores, meta, missingMeal)) ?? 0;
}

// Идём по кругу, пропуская тех, у кого уже выбрана цель.
export function nextGoalIndex(p: Params, meta: Meta | null | undefined, current: number) {
  for (let offset = 1; offset < p.members.length; offset++) {
    const n = (current + offset) % p.members.length;
    if (!meta?.goals.some(g => g.id === p.members[n].goal)) return n;
  }
  return current;
}

export function sharedGoal(p: Params, goal: string) {
  return p.members.map(member => editAdult(member, { goal }));
}

export function stepReady(n: number, p: Params, stores: Store[], meta: Meta | null, missingMeal: boolean) {
  switch (n) {
    case 1: return !!meta && stores.some(s => s.code === p.store);
    case 2: return p.members.length + p.kids.length > 0;
    case 3: return !p.members.length || (p.members.every(m => !!m.goal && meta?.goals.some(g => g.id === m.goal)) &&
      (!p.kcalTarget || (p.kcalTarget >= 1000 && p.kcalTarget <= 6000 && Number.isInteger(p.kcalTarget))));
    case 6: return p.equipment.length > 0 && (!p.members.length || (p.slots.length > 0 && !missingMeal));
    case 7: return !p.members.length || (Number.isFinite(p.budgetValue) && p.budgetValue > 0 && p.budgetValue <= budgetLimit);
    default: return true;
  }
}

// Совпадает с planner.Child.PortionFactor. В сумму за общий стол включается
// только доля тех приёмов ребёнка, которые он ест вместе со взрослыми.
function sharedShare(k: Child, mean: number, planned: string[]) {
  const a = k.ageMonths;
  if (a < 6 || (k.feeding !== "shared" && k.feeding !== "mix")) return 0;
  const sharedSlot = k.feeding === "shared" || planned.some(s => k.meals?.[s] === "shared");
  const share = mean && sharedSlot && k.eer && k.eer >= 500 && k.eer <= 6000 && a >= 36 && a < 216
    ? Math.max(.25, Math.min(2, Math.round(100 * k.eer / mean) / 100))
    : a < 12 ? .15 : a < 36 ? .45 : a < 84 ? .65 : a < 132 ? .85 :
    a < 180 ? (k.sex === "f" ? .95 : 1) : k.sex === "m" ? 1.2 : k.sex === "f" ? 1 : 1.1;
  if (k.feeding === "shared") return share;
  const slots = mealSlots(a);
  const shared = slots.filter(x => k.meals?.[x] === "shared").length;
  return Math.round(share * shared / slots.length * 100) / 100;
}

export function budgetMultiplier(p: Params) {
  const mean = adultMean(p.members, p.kcalTarget);
  return Math.max(1, Math.round((p.members.length + p.kids.reduce((n, k) => n + sharedShare(k, mean, p.slots), 0)) * 100) / 100) * 7;
}
