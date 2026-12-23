import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";

const vite = await createServer({
  configFile: false, server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
});
const data = await vite.ssrLoadModule("/src/vk/data.ts").finally(() => vite.close());

test("Базовые продукты вне чека не попадают в покупки, после пересчёта количество проверяется заново", () => {
  const cheese = { ingredientId: "cheese", unit: "g", needed: 203, buy: 200, cost: 170 };
  assert.equal(data.needed(cheese), true);
  assert.equal(data.needed({ ...cheese, pantry: true }), false);
  assert.equal(data.needed({ ...cheese, atHome: true }), false);
  assert.notEqual(data.shoppingKey(cheese), data.shoppingKey({ ...cheese, buy: 400 }));
  assert.notEqual(data.shoppingKey(cheese), data.shoppingKey({ ...cheese, needed: 190 }));
  assert.equal(data.shoppingKey(cheese), data.shoppingKey({ ...cheese, cost: 190 }));
});

test("Порции для двух дней удваиваются только в день приготовления", () => {
  const plan = { portions: 3, slotPortions: { lunch: 2 } };
  const dish = { slot: "lunch", batch: true };
  assert.equal(data.portions(plan, dish), 4);
  assert.equal(data.portions(plan, { ...dish, portions: 2.5 }), 5);
  assert.equal(data.portions(plan, { ...dish, leftover: true }), 2);
});

test("Мини-приложение обращается к гостевому API без параметров запуска и с проверкой версии недели", async t => {
  globalThis.location = new URL("https://racion.app/vk?vk_platform=mobile_web");
  t.after(() => { delete globalThis.location; });
  const calls = t.mock.method(globalThis, "fetch", async () => Response.json({}));
  await data.loadWeek("week");
  await data.replaceDish({ id: "week", swaps: 2 }, 3, { recipeId: "borsch", slot: "lunch" });
  await data.search("яблоко", {slot:["breakfast"], eq:["airfryer"], tag:["pp", "sweet"]}, "KZ", 18, new AbortController().signal);
  for (const { arguments: [url, init] } of calls.mock.calls) {
    assert.equal(url.origin, location.origin);
    assert.equal(url.searchParams.has("vk_platform"), false);
    assert.equal(url.searchParams.get("lang"), "ru");
    assert.equal(init.credentials, "omit");
    assert.equal(init.referrerPolicy, "no-referrer");
  }
  assert.deepEqual(JSON.parse(calls.mock.calls[1].arguments[1].body),
    { day: 3, slot: "lunch", current: "borsch", swaps: 2, scheduleEdits: 0 });
  const params = calls.mock.calls[2].arguments[0].searchParams;
  assert.equal(params.get("guides"), "1");
  assert.equal(params.get("offset"), "18");
  assert.equal(params.get("eq"), "airfryer");
  assert.equal(params.get("country"), "KZ");
  assert.deepEqual(params.getAll("tag"), ["pp", "sweet"]);
});

test("Покупки из обеих версий VK сохраняются с учётом пересчёта и снятых отметок", () => {
  const item = { ingredientId: "rice", unit: "g", needed: 250, buy: 400 };
  const plan = { shopping: [{ items: [item] }] };
  const keys = [data.shoppingKey(item)];
  assert.deepEqual(data.checkedItems(plan, keys), keys);
  assert.deepEqual(data.checkedItems(plan, [], { rice: true }), keys);
  assert.deepEqual(data.checkedItems(plan, keys, { rice: false }), []);
  item.needed++;
  assert.deepEqual(data.checkedItems(plan, keys), []);
});
