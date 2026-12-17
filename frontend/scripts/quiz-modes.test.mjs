// Из frontend: node --test scripts/quiz-modes.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";

const vite = await createServer({
  configFile: false, server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
});
const { startInPro, firstIncomplete, budgetMultiplier } = await vite.ssrLoadModule("/src/lib/quizMode.ts")
  .finally(() => vite.close());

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
