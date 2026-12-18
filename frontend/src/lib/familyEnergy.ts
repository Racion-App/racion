import type { Child, Member } from "./types";
import { mealSlots } from "./kids";

// Результат с явным подтверждением имеет приоритет над возрастной/типовой порцией.
// При редактировании исходного профиля не переносим старое число на новые условия.
export function editAdult(m: Member, patch: Partial<Member>): Member {
  const changed = (patch.mom !== undefined && patch.mom !== (m.mom || "")) ||
    (patch.goal !== undefined && patch.goal !== m.goal);
  return { ...m, ...(changed && { kcalTarget: undefined }), ...patch };
}

export function sharesTable(k: Child) {
  return k.feeding === "shared" ||
    (k.feeding === "mix" && mealSlots(k.ageMonths).some(slot => k.meals?.[slot] === "shared"));
}

export function editChild(k: Child, patch: Partial<Child>): Child {
  const changed = (patch.ageMonths !== undefined && patch.ageMonths !== k.ageMonths) ||
    (patch.sex !== undefined && patch.sex !== k.sex);
  const next = { ...k, ...(changed && { eer: undefined }), ...patch };
  if (!sharesTable(next) || next.ageMonths < 36 || next.ageMonths >= 216) delete next.eer;
  return next;
}

export function presetKcal(m: Member, base: number) {
  const extra: Record<string, number> = { pregnant2: 250, pregnant3: 350, nursing: 500 };
  return base * ({ small: 0.85, normal: 1, big: 1.2 }[m.appetite] ?? 1) + (extra[m.mom ?? ""] ?? 0);
}

export function adultMean(members: Member[], target: number) {
  if (!members.length) return 0;
  if (target > 0 && !members.some(m => m.kcalTarget)) return target;
  // Те же базовые ориентиры, что в planner.GoalKcal и Member.kcalOf.
  const base: Record<string, number> = { lose: 1500, healthy: 1900, gain: 2600 };
  const mean = members.reduce((sum, m) => sum + (m.kcalTarget || presetKcal(m, base[m.goal] || 2100)), 0) / members.length;
  return members.some(m => m.kcalTarget || base[m.goal]) ? Math.round(mean) : mean;
}
