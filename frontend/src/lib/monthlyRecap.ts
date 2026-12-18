import type { Country, PlanSummary, Purchase } from "./types";

export type Estimate = { country: Country; amount: number };
type PurchaseSummary = {
  month: string;
  purchases: number;
  estimates: Estimate[];
  missingPrices: boolean;
};
type Recap = PurchaseSummary & { cooked: number; limited: boolean };
type Line = { item: Purchase; price?: Estimate; shared: boolean };
type Day = { date: string; items: Line[]; estimates: Estimate[] };
type PurchaseMonth = PurchaseSummary & { days: Day[] };
export type History = { months: PurchaseMonth[]; limited: boolean };

function monthOf(date: Date) {
  return date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0");
}

function dateOf(date: Date) {
  return monthOf(date) + "-" + String(date.getDate()).padStart(2, "0");
}

function addPrice(totals: Estimate[], price: Estimate) {
  const total = totals.find(t => t.country.currency === price.country.currency);
  if (total) total.amount += price.amount;
  else totals.push({ ...price });
}

// Одна история для профиля, дневных списков и графика. Время отметки — местное.
export function purchaseHistory(plans: PlanSummary[], purchases: Purchase[], now: Date): History {
  const byId = new Map(plans.map(p => [p.id, p]));
  // Повторный PUT может создать ещё одну строку истории. Сохраняем последнюю
  // отметку товара в одном списке, даже если предыдущая была в другом месяце.
  const latest = new Map<string, { item: Purchase; time: number }>();
  for (const item of purchases) {
    const time = Date.parse(item.boughtAt);
    if (!Number.isFinite(time) || time > now.getTime()) continue;
    const key = item.planId && item.itemId ? item.planId + "/" + item.itemId : "#" + item.id;
    const old = latest.get(key);
    if (!old || time > old.time || (time === old.time && item.id > old.item.id)) {
      latest.set(key, { item, time });
    }
  }
  const months: PurchaseMonth[] = [];
  for (const { item, time } of [...latest.values()].sort((a, b) => b.time - a.time || b.item.id - a.item.id)) {
    const date = dateOf(new Date(time));
    const month = date.slice(0, 7);
    if (months.at(-1)?.month !== month) {
      months.push({ month, days: [], purchases: 0, estimates: [], missingPrices: false });
    }
    const summary = months.at(-1)!;
    if (summary.days.at(-1)?.date !== date) summary.days.push({ date, items: [], estimates: [] });
    const day = summary.days.at(-1)!;
    const plan = item.planId ? byId.get(item.planId) : undefined;
    const country = plan?.country;
    const price = country && /^[A-Z]{3}$/.test(country.currency) && Number.isFinite(item.cost) && item.cost > 0
      ? { amount: item.cost, country } : undefined;
    // В истории видны также строки из общих и удалённых списков. Суммы в
    // профиле и истории считаем только для своих товаров с известной ценой.
    day.items.push({ item, price, shared: !!plan?.shared });
    if (plan?.shared) continue;
    if (plan) summary.purchases++;
    if (!price) {
      summary.missingPrices = true;
      continue;
    }
    addPrice(day.estimates, price);
    addPrice(summary.estimates, price);
  }
  // Верхние границы выборок ByUser и Recent.
  return { months, limited: plans.length >= 50 || purchases.length >= 1000 };
}

// Диаграмма за восемь недель. Сначала берём календарную дату на устройстве,
// потом отсчитываем понедельники в UTC, чтобы переход на летнее время не сдвигал дни.
export function weeklyBudgets(plans: PlanSummary[], history: History, now: Date) {
  const weekMs = 7 * 86400000;
  const first = Date.parse(dateOf(now)) - ((now.getDay() + 6) % 7) * 86400000 - 7 * weekMs;
  const starts = Array.from({ length: 8 }, (_, i) => new Date(first + i * weekMs).toISOString().slice(0, 10));
  const charts = new Map<string, { country: Country; planned: number[]; bought: number[] }>();
  const add = (date: string, field: "planned" | "bought", { country, amount }: Estimate) => {
    const index = Math.floor((Date.parse(date) - first) / weekMs);
    if (!starts[index]) return;
    let chart = charts.get(country.currency);
    if (!chart) {
      chart = { country, planned: starts.map(() => 0), bought: starts.map(() => 0) };
      charts.set(country.currency, chart);
    }
    chart[field][index] += amount;
  };
  for (const month of history.months) {
    for (const day of month.days) {
      for (const price of day.estimates) add(day.date, "bought", price);
    }
  }
  for (const plan of new Map(plans.map(p => [p.id, p])).values()) {
    const { country, cost } = plan;
    if (!plan.shared && country && /^[A-Z]{3}$/.test(country.currency) && Number.isFinite(cost) && cost > 0) {
      add(plan.startDate, "planned", { amount: cost, country });
    }
  }
  const current = history.months.find(m => m.month === monthOf(now));
  const previous = history.months.find(m => m.month === monthOf(new Date(now.getFullYear(), now.getMonth() - 1, 1)));
  const daysLastMonth = new Date(now.getFullYear(), now.getMonth(), 0).getDate();
  const dailyChange = (currency: string) => {
    if (history.limited || !current || !previous || current.missingPrices || previous.missingPrices) return null;
    const thisMonth = current.estimates.find(e => e.country.currency === currency);
    const lastMonth = previous.estimates.find(e => e.country.currency === currency);
    if (!thisMonth || !lastMonth) return null;
    return (thisMonth.amount / now.getDate()) / (lastMonth.amount / daysLastMonth) - 1;
  };
  return { starts, charts: [...charts.values()].map(chart => ({ ...chart, delta: dailyChange(chart.country.currency) })) };
}

// Сводка кабинета опирается на те же списки, что «Мои недели» и «Покупки».
// Время отметки покупки есть на сервере. У приготовления известна лишь дата блюда.
export function monthlyRecaps(
  plans: PlanSummary[], purchases: Purchase[], readCooked: (planId: string) => unknown, now: Date,
): Recap[] {
  const current = monthOf(now);
  const today = dateOf(now);
  const previous = monthOf(new Date(now.getFullYear(), now.getMonth() - 1, 1));
  const history = purchaseHistory(plans, purchases, now);
  const months = new Map<string, Recap>();
  for (const month of [current, previous]) {
    const summary = history.months.find(m => m.month === month);
    months.set(month, {
      month, cooked: 0, purchases: summary?.purchases ?? 0, estimates: summary?.estimates ?? [],
      missingPrices: !!summary?.missingPrices, limited: history.limited,
    });
  }
  const byId = new Map(plans.map(p => [p.id, p]));
  const meals = new Set<string>();
  for (const plan of byId.values()) {
    if (!plan.id || plan.shared || plan.occasion || plan.startDate > today) continue;
    const start = Date.parse(plan.startDate + "T00:00:00Z");
    if (!Number.isFinite(start)) continue;
    const marks = readCooked(plan.id);
    if (!Array.isArray(marks)) continue;
    // WeekWorkspace хранит дату, приём пищи, рецепт и гарнир в одной отметке.
    // Повтор недели и замена гарнира не создают ещё одно приготовление.
    for (const mark of marks) {
      if (typeof mark !== "string") continue;
      const parts = mark.split("/");
      const [date, slot, recipe] = parts;
      if (parts.length !== 4 || !slot || !recipe || date > today) continue;
      const recap = months.get(date.slice(0, 7));
      if (!recap) continue;
      const day = Date.parse(date + "T00:00:00Z");
      if (!(day >= start && day < start + 7 * 86400000) || new Date(day).toISOString().slice(0, 10) !== date) continue;
      const key = [date, slot, recipe].join("/");
      if (meals.has(key)) continue;
      meals.add(key);
      recap.cooked++;
    }
  }

  return [...months.values()].filter(m => m.cooked || m.purchases);
}
