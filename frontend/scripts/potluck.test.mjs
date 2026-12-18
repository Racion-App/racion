import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";

const vite = await createServer({
  configFile: false, server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
});
const [{ extraDishes, guestPresets, potluckSettings, potluckSource, recipePayload, validGuests }, { potluckText }] =
  await Promise.all(["/src/lib/potluck.ts", "/src/i18n/potluck.ts"].map(path => vite.ssrLoadModule(path)))
    .finally(() => vite.close());

function source(query) {
  const { style, guests, country, plan } = potluckSettings(new URLSearchParams(query));
  return potluckSource(style, guests, country, plan);
}

test("Старые приглашения сохраняют меню и страну, метки и название в запрос не попадают", () => {
  assert.equal(source("variant=8&country=RU&utm_source=vk&title=abc"), "variant=8&country=RU&guests=8");
  assert.equal(source("variant=4"), "variant=4&country=&guests=4");
  assert.equal(source("variant=lavish"), "variant=lavish&country=&guests=8");
  assert.equal(source(""), "variant=6&country=&guests=6");
});

test("Число гостей можно поменять для каждого меню, в том числе на 24", () => {
  assert.ok(guestPresets.includes(24));
  assert.equal(source("guests=24"), "variant=6&country=&guests=24");
  assert.equal(source("variant=24"), source("guests=24"));
  for (const style of ["buffet", "cheap", "lavish"]) {
    for (let n = 1; n <= 40; n++) {
      assert.equal(source(`variant=${style}&guests=${n}`), `variant=${style}&country=&guests=${n}`);
    }
  }
});

test("Нельзя отправить пустое или недопустимое число гостей", () => {
  for (const count of ["", "0", "41", "-5", "1.2", "100", "а"]) {
    assert.equal(validGuests(count), false);
    assert.equal(source("guests=" + count), "");
  }
});

test("Готовый план сохраняет свой состав и порции", () => {
  assert.equal(source("plan=abc&guests=24&variant=cheap"), "plan=abc");
});

test("При смене числа гостей пересчитываются только порции без ручной настройки", () => {
  const picks = [{ recipeId: "soup", title: "Борщ" }, { recipeId: "pie", servings: 3, image: "pie.webp" }];
  for (const n of [24, 12, 1]) {
    const preview = extraDishes(picks, [], n);
    assert.deepEqual(recipePayload(preview, n), [{ recipeId: "soup", servings: n }, { recipeId: "pie", servings: 3 }]);
    assert.deepEqual(recipePayload(picks, n), recipePayload(preview, n));
  }
});

test("При смене шаблона один рецепт не появляется дважды, исходный выбор остаётся", () => {
  const picks = [{ recipeId: "pie" }, { recipeId: "salad" }, { recipeId: "pie" }];
  const base = [{ recipeId: "salad" }, { title: "Лёд" }];
  assert.deepEqual(extraDishes(picks, base, 5), [{ recipeId: "pie", servings: 5 }]);
  assert.equal(extraDishes(picks, [], 5).length, 2);
  assert.equal(picks.length, 3);
});

test("Все языки содержат подписи для списка встреч и настройки гостей", () => {
  const languages = "ru en de uk es fr it pt cs pl nl tr kk zh ja".split(" ");
  const labels = languages.map(potluckText);
  assert.equal(new Set(labels).size, languages.length);
  for (const text of labels) {
    for (const key of Object.keys(labels[0])) assert.ok(text[key]?.trim(), key);
  }
});
