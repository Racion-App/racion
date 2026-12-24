// Из frontend: node --test scripts/quiz-modes.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";

const vite = await createServer({
  configFile: false, server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
});
const [quiz, { sharedDishIds, sharedRecipeIds }, { readDraft }] = await Promise.all([
  vite.ssrLoadModule("/src/lib/quizMode.ts"),
  vite.ssrLoadModule("/src/lib/sharedWeek.ts"),
  vite.ssrLoadModule("/src/lib/draft.ts"),
]).finally(() => vite.close());
const { startInPro, firstIncomplete, budgetMultiplier } = quiz;

test("Из присланной недели передаются только идентификаторы общих блюд без повторов", () => {
  const dish = (recipeId, extra) => ({ recipeId, slot: "lunch", ...extra });
  const plan = { params: { budgetValue: 9100 }, days: [
    { skipped: true, dishes: [dish("skipped")] },
    { dishes: [dish("soup"), dish("soup"), dish("u_old"), dish("private", { own: true }),
      dish("milk", { drinkMl: 100 }), dish("kid", { slot: "kid" }), dish("salad", { slot: "snack" })] },
  ] };
  assert.deepEqual(sharedDishIds(plan), ["soup", "salad"]);
  assert.deepEqual(sharedDishIds({ ...plan, occasion: {} }), []);
  assert.deepEqual(sharedDishIds({ ...plan, basket: true }), []);
  assert.deepEqual(sharedRecipeIds([null, {}, "u_test", "test/a", "", "a".repeat(161), "ok-22", "ok-22"]), ["ok-22"]);
  assert.equal(sharedRecipeIds(Array.from({ length: 60 }, (_, i) => "test" + i)).length, 28);
});

test("Если сохранённая неделя пропустила пустой список приёмов, анкета его восстанавливает", () => {
  const prev = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const data = { members: [{ goal: "healthy" }, { slots: ["dinner"] }], allergens: ["dairy"] };
  try {
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true, value: { getItem: () => JSON.stringify(data) },
    });
    const restored = readDraft();
    assert.deepEqual(restored.members.map(m => m.slots), [[], ["dinner"]]);
    assert.deepEqual(restored.allergens, ["dairy"]);
  } finally {
    if (prev) Object.defineProperty(globalThis, "localStorage", prev);
    else delete globalThis.localStorage;
  }
});

const meta = { goals: [{ id: "healthy" }, { id: "none" }] };
const stores = [{ code: "local" }];
const base = {
  store: "local", members: [{ goal: "healthy" }], kids: [], budgetValue: 500,
  equipment: ["stove"], slots: ["dinner"],
};
const missing = (values, conflict = false) => firstIncomplete({ ...base, ...values }, stores, meta, conflict);

test("Ссылка открывает нужный режим даже без доступа к хранилищу", () => {
  assert.equal(startInPro(new URLSearchParams("mode=pro")), true);
  assert.equal(startInPro(new URLSearchParams("mode=steps")), false);
  assert.equal(startInPro(new URLSearchParams()), false);
});

test("Про открывает первый незаполненный раздел и проверяет каждого взрослого", () => {
  assert.equal(missing({ store: "", budgetValue: 0 }), 1);
  assert.equal(missing({ members: [] }), 2);
  assert.equal(missing({ members: [...base.members, { goal: "" }] }), 3);
  assert.equal(missing({ kcalTarget: 999 }), 3);
  assert.equal(missing({ equipment: [] }), 6);
  assert.equal(missing({ slots: [] }), 6);
  assert.equal(missing({}, true), 6);
  assert.equal(missing({ budgetValue: 0 }), 7);
  assert.equal(missing({ budgetValue: 1_000_001 }), 7);
  assert.equal(missing({ members: [...base.members, { goal: "none" }] }), 0);
});

test("Только дети могут пройти анкету без скрытых полей взрослых", () => {
  assert.equal(missing({ members: [], kids: [{ ageMonths: 60, feeding: "separate" }], slots: [], budgetValue: 0 }), 0);
});

test("Доля ребёнка в бюджете совпадает с planner.Child.PortionFactor", () => {
  const week = child => Math.round(base.budgetValue * budgetMultiplier({ ...base, kids: [child] }));
  assert.equal(week({ ageMonths: 60, feeding: "separate" }), 3500);
  assert.equal(week({ ageMonths: 60, feeding: "shared" }), 5775);
  assert.equal(week({ ageMonths: 60, feeding: "mix", meals: { dinner: "shared" } }), 4060);
  assert.equal(week({ ageMonths: 10, feeding: "mix", meals: { breakfast: "shared" } }), 3675);
  assert.equal(week({ ageMonths: 192, sex: "m", feeding: "shared" }), 7700);
});

test("goals advance to the next empty profile, wrap once and stay on the last choice", () => {
  const meta = { goals: [{ id: "healthy" }, { id: "none" }] };
  const p = { members: [{ goal: "" }, { goal: "none" }, { goal: "" }] };
  assert.equal(quiz.nextGoalIndex(p, meta, 0), 2);
  assert.equal(quiz.nextGoalIndex(p, meta, 2), 0);
  assert.equal(quiz.nextGoalIndex({ members: [{ goal: "" }] }, meta, 0), 0);
  assert.equal(quiz.stepReady(3, p, [], meta, false), false);
  p.members = quiz.sharedGoal(p, "healthy");
  assert.equal(quiz.nextGoalIndex(p, meta, 2), 2);
  assert.equal(quiz.stepReady(3, p, [], meta, false), true);
});

test("sharing a goal does not copy an adult's individual settings", () => {
  const first = { name: "А", appetite: "big", goal: "gain", kcalTarget: 2700 };
  const other = { appetite: "small", mom: "nursing", goal: "healthy", kcalTarget: 1900, slots: ["dinner"] };
  const members = quiz.sharedGoal({ members: [first, other] }, "gain");
  assert.deepEqual(members, [first, { ...other, goal: "gain", kcalTarget: undefined }]);
  assert.equal(other.kcalTarget, 1900);
});
