import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";

const vite = await createServer({
  configFile: false, server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
});
const { memoryFor, rememberDish, tasteBook, saveTasteBook, seats } = await vite.ssrLoadModule("/src/lib/tasteMemory.ts");
const { rememberNames, withNames } = await vite.ssrLoadModule("/src/lib/names.ts");
await vite.close();
const db = new Map();
Object.defineProperty(globalThis, "localStorage", {
  configurable: true, value: { getItem: k => db.get(k), setItem: (k, v) => db.set(k, v) },
});
const params = { adults: 2, members: [{ name: "Катя" }, { name: "Саша" }],
  kids: [{ name: "Иван", feeding: "separate" }, { name: "Аня", feeding: "shared" }] };
const plan = { id: "p", days: [{ date: "2026-12-21" }, { date: "2026-12-22" }], shopping: [], params, members: params.members };
const meal = { recipeId: "rice", title: "Рис", slot: "dinner" };

test("Имена остаются в браузере, порядок людей можно менять", () => {
  db.clear();
  const people = seats(params);
  assert.deepEqual(people.map(s => s.member), [0, 1, 2, 10]);
  rememberDish(plan, meal, 0, undefined, "favorite", true, people[1].key);
  rememberDish(plan, meal, 0, undefined, "favorite", true, people[3].key);
  const out = memoryFor({ ...params, members: params.members.toReversed() });
  assert.deepEqual(out.map(s => s.member), [10, 2]);
  assert.equal(JSON.stringify(out).includes("Катя"), false);
  assert.equal(memoryFor({ ...params, members: [{ name: "Коля" }], kids: [] }).length, 0);
  rememberNames(plan);
  const restored = withNames({ ...plan, params: { ...params, kids: [{}, { feeding: "shared" }] }, members: [{}, {}] });
  assert.equal(restored.params.kids[1].name, "Аня");
  assert.equal(restored.members[0].name, "Катя");
});

test("Повторные клики и возврат отметки не увеличивают число готовок", () => {
  db.clear();
  for (const day of [0, 0, 1]) {
    rememberDish(plan, meal, day, "a", "cooked", true);
    rememberDish(plan, meal, day, "a", "replaced", true);
  }
  assert.equal(memoryFor(params, "a")[0].cooked, 2);
  assert.equal(memoryFor(params, "a")[0].replaced, 2);
  rememberDish(plan, meal, 0, "a", "cooked", false);
  assert.equal(memoryFor(params, "a")[0].cooked, 1);
  assert.equal(memoryFor(params, "b"), undefined);
  assert.equal(memoryFor(params), undefined);
});

test("На паузе не запоминаем новые отметки и не передаём историю, можно всё удалить", () => {
  db.clear();
  rememberDish(plan, meal, 0, undefined, "favorite", true);
  saveTasteBook({ ...tasteBook(), paused: true });
  rememberDish(plan, meal, 1, undefined, "replaced", true);
  assert.equal(memoryFor(params), undefined);
  saveTasteBook({ ...tasteBook(), paused: false });
  assert.equal(memoryFor(params)[0].replaced, 0);
  assert.equal(memoryFor(params)[0].favorite, true);
  saveTasteBook({ paused: false, rows: [] });
  assert.equal(memoryFor(params), undefined);
});
