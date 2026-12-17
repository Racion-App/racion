import type { Plan } from "./types";

// Сравниваем только полноценные дни взрослого. Дни вне дома не входят
// ни в сумму, ни в знаменатель. Неполную неделю из старого плана не достраиваем.
export function planEnergy(plan: Plan, individual: boolean) {
  const { params, members = [] } = plan;
  const days = plan.days.filter(day => !day.skipped);
  if (plan.basket || plan.occasion || !(params.adults > 0) || !days.length ||
    members.length !== params.adults || !params.slots?.length) return [];
  const result: { index: number; name: string; average: number; target: number; delta: number; far: boolean }[] = [];
  for (const [index, m] of members.entries()) {
    const slots = m.slots?.length ? m.slots : params.slots;
    if (!["breakfast", "lunch", "dinner"].every(slot => slots.includes(slot)) ||
      !slots.every(slot => params.slots.includes(slot) && days.every(day => day.dishes.some(d => d.slot === slot)))) continue;
    const target = params.adults === 1 && params.kcalTarget > 0 ? params.kcalTarget : m.kcal;
    if (!(target > 0) || !Number.isFinite(target)) continue;
    const values = days.map(day => day.perMember?.length === members.length ? day.perMember[index] : NaN);
    if (!values.every(n => Number.isFinite(n) && n > 0)) continue;
    const average = Math.round(values.reduce((sum, n) => sum + n, 0) / days.length);
    const delta = average - target;
    result.push({ index, name: m.name, average, target, delta, far: Math.abs(delta) * 20 > target });
  }
  // Одно число на семью допустимо только при совпадении всех значений.
  if (!individual && (result.length !== members.length ||
    !result.every(x => x.target === result[0].target && x.average === result[0].average))) return [];
  return individual ? result : result.slice(0, 1);
}
