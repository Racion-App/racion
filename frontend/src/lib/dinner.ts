import type { Child, DinnerPref, Member, Params } from "./types";

export const dinnerStyles = ["home", "europe", "asia", "georgia", "fast_food"] as const;
export const dinnerFrequencies = ["once", "twice", "often", "only"] as const;

type Guest = { id: string; kind: "adult" | "child"; index: number; name?: string };

// Индексы в запросе относятся к полной семье, до отбора ужинающих.
export function dinnerGuests(p: Params): Guest[] {
  const guests: Guest[] = [];
  if (!p.slots.includes("dinner")) return guests;
  p.members.forEach((m, index) => {
    if (!m.slots?.length || m.slots.includes("dinner")) {
      guests.push({ id: `adult:${index}`, kind: "adult", index, name: m.name });
    }
  });
  p.kids.forEach((k, index) => {
    if (k.ageMonths < 6) return;
    const shared = k.feeding === "shared" || (k.feeding === "mix" && k.meals?.dinner === "shared")
      || (!k.feeding && (k.sharesMeals || k.ageMonths >= 12));
    if (shared) guests.push({ id: `child:${index}`, kind: "child", index, name: k.name });
  });
  return guests;
}

// Чистим при изменении анкеты, а не только перед отправкой. После выключения
// ужинов или перехода на отдельное детское меню старый выбор не должен оживать.
export function cleanDinnerPrefs(p: Params): Params {
  if (p.dinnerPrefs === undefined) return p;
  const allowed = new Set(dinnerGuests(p).map((g) => g.id));
  const selected = new Map<string, DinnerPref>();
  for (const d of Array.isArray(p.dinnerPrefs) ? p.dinnerPrefs : []) {
    if (!d || !allowed.has(d.for) || !dinnerStyles.includes(d.style) || !dinnerFrequencies.includes(d.frequency)) continue;
    const old = selected.get(d.for);
    if (!old || (d.frequency === "only" && old.frequency !== "only")) selected.set(d.for, d);
  }
  const prefs = [...selected.values()].sort((a, b) => a.for.localeCompare(b.for));
  return { ...p, dinnerPrefs: prefs.length ? prefs : undefined };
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

export function dinnerConflict(prefs: DinnerPref[] = []) {
  // Фастфуд — формат. Он может совпасть с выбранной кухней.
  return new Set(prefs.filter((d) => d.frequency === "only" && d.style !== "fast_food").map((d) => d.style)).size > 1;
}
