import { dinnerStyles, type Child, type DinnerPref, type Member, type Params, type Plan } from "./types";

export { dinnerStyles };
export const dinnerFrequencies = ["once", "twice", "often", "only"] as const;

type Guest = { id: string; kind: "adult" | "child"; index: number; name?: string; dinner: boolean };

export function cuisineEntry(sp: URLSearchParams): DinnerPref[] {
  const ids = new Set(sp.getAll("cuisine").flatMap(value => value.split(",")).map(s => s.trim().toLowerCase()));
  return dinnerStyles.filter(style => ids.has(style)).map(style => ({ for: "family", style, frequency: "often" }));
}

// Индексы в запросе относятся к полной семье, до отбора ужинающих.
export function dinnerGuests(p: Params): Guest[] {
  const guests: Guest[] = [];
  const dinner = p.slots?.includes("dinner") ?? false;
  p.members?.forEach((m, index) => {
    guests.push({ id: `adult:${index}`, kind: "adult", index, name: m.name,
      dinner: dinner && (!m.slots?.length || m.slots.includes("dinner")) });
  });
  p.kids?.forEach((k, index) => {
    if (k.ageMonths < 6) return;
    const shared = k.feeding === "shared" || (k.feeding === "mix" && Object.values(k.meals ?? {}).includes("shared"))
      || (!k.feeding && (k.sharesMeals || k.ageMonths >= 12));
    if (shared) guests.push({ id: `child:${index}`, kind: "child", index, name: k.name,
      dinner: dinner && (k.feeding !== "mix" || k.meals?.dinner === "shared") });
  });
  return guests;
}

// Одна частота на набор кухонь. Без ужина сохраняем их как мягкие пожелания.
export function cleanDinnerPrefs(p: Params): Params {
  if (p.dinnerPrefs === undefined) return p;
  const guests = dinnerGuests(p);
  const allowed = new Map(guests.map(g => [g.id, g.dinner]));
  if (guests.length) allowed.set("family", guests.some(g => g.dinner));
  const selected = new Map<string, Set<DinnerPref["style"]>>();
  const freq = new Map<string, DinnerPref["frequency"]>();
  for (const d of Array.isArray(p.dinnerPrefs) ? p.dinnerPrefs : []) {
    if (!d || !allowed.has(d.for) || !dinnerStyles.includes(d.style) || !dinnerFrequencies.includes(d.frequency)) continue;
    // Как в planner.dinnerGroups, при неоднозначной записи оставляем
    // только кухни из группы с самой строгой частотой.
    const old = freq.get(d.for);
    if (old && dinnerFrequencies.indexOf(d.frequency) < dinnerFrequencies.indexOf(old)) continue;
    if (old !== d.frequency) selected.set(d.for, new Set());
    selected.get(d.for)!.add(d.style);
    freq.set(d.for, d.frequency);
  }
  const prefs: DinnerPref[] = [];
  for (const [id, styles] of selected) {
    for (const style of dinnerStyles) {
      if (styles.has(style)) prefs.push({ for: id, style, frequency: allowed.get(id) ? freq.get(id)! : "often" });
    }
  }
  return { ...p, dinnerPrefs: prefs.length ? prefs : undefined };
}

// Один ужин может одновременно совпасть со страной и регионом.
// В пределах пожеланий одного человека считаем такой ужин один раз.
export function dinnerResults(plan: Plan) {
  const prefs = plan.params.dinnerPrefs;
  if (!prefs?.length || !plan.params.slots?.includes("dinner")) return [];
  const dinners = plan.days.flatMap(day => day.skipped ? [] : day.dishes.filter(dish => dish.slot === "dinner"));
  if (!dinners.length) return [];
  const guests = dinnerGuests(plan.params).filter(g => g.dinner);
  return [...new Set(prefs.map(p => p.for))].flatMap(id => {
    const guest = guests.find(g => g.id === id);
    if (!guest && (id !== "family" || !guests.length)) return [];
    const request = prefs.filter(p => p.for === id && dinnerStyles.includes(p.style));
    if (!request.length) return [];
    const styles = [...new Set(request.map(p => p.style))];
    const count = dinners.filter(d => d.dinnerStyles?.some(style => styles.some(s => s === style))).length;
    return [{ id, guest, styles, frequency: request[0].frequency, count, total: dinners.length }];
  });
}

export function removeDinnerGuest(p: Params, kind: Guest["kind"], removed: number) {
  return p.dinnerPrefs?.flatMap((d) => {
    const [group, index] = d.for.split(":");
    if (group !== kind || Number(index) < removed) return [d];
    if (Number(index) === removed) return [];
    return [{ ...d, for: `${kind}:${Number(index) - 1}` }];
  });
}

// Семья из аккаунта может прийти в другом порядке. У взрослых нет постоянного id.
// При неоднозначном совпадении безопаснее сбросить выбор, чем отдать его другому.
export function familyDinnerPrefs(p: Params, members: Member[], kids: Child[]) {
  const identity = (person: { id?: string; name?: string }) => person.id ? "id:" + person.id : person.name?.trim() || "";
  const old = { adult: p.members.map(identity), child: p.kids.map(identity) };
  const next = { adult: members.map(identity), child: kids.map(identity) };
  return p.dinnerPrefs?.flatMap((d) => {
    if (d.for === "family") return [d];
    const kind = d.for.startsWith("adult:") ? "adult" : "child";
    const index = Number(d.for.split(":")[1]);
    const before = old[kind], after = next[kind];
    if (before.length === after.length && before.every((id, i) => id === after[i])) return [d];
    const id = before[index];
    if (!id || before.indexOf(id) !== before.lastIndexOf(id)) return [];
    const pos = after.indexOf(id);
    if (pos < 0 || pos !== after.lastIndexOf(id)) return [];
    return [{ ...d, for: `${kind}:${pos}` }];
  });
}
