// Из frontend: node --test scripts/region-quotes.test.mjs (Node 24).
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync, readdirSync } from "node:fs";
import { basketRows, initialPlaces, compareRegions, sameBasket } from "../src/lib/regionQuotes.ts";
import { regionCopy } from "../src/i18n/regions.ts";

const place = (code, kind, amounts, parent = "") => ({ code, name: code, kind, amounts, parent });
const quotes = {
  period: "тест", weeklyDate: "",
  items: [
    { id: "milk", common: 100, buy: 1000 },
    { id: "bread", common: 55, buy: 400 },
    { id: "eggs", common: 180, buy: 20 },
    { id: "salt", common: 16, buy: 500 },
  ],
  places: [
    place("643", "rf", [100, 55, 180, -1]),
    place("region", "region", [80, 65, 200, -1]),
    place("city", "city", [90, -1, 150, -1], "region"),
    place("other", "city", [-1, 85, -1, -1]),
  ],
};

test("одна и та же сумма с обеих сторон даже при пропуске в одном городе", () => {
  const snapshot = structuredClone(quotes);
  const a = compareRegions(quotes, "region", "city");
  assert.deepEqual(a, {
    left: 80 + 55 + 200 + 16, right: 90 + 55 + 150 + 16, delta: -40, paired: 2,
    differences: [
      { id: "eggs", left: 200, right: 150, delta: -50 },
      { id: "milk", left: 80, right: 90, delta: 10 },
    ],
  });
  const b = compareRegions(quotes, "city", "region");
  assert.equal(a.right, b.left);
  assert.equal(a.left, b.right);
  assert.equal(a.delta, -b.delta);
  assert.equal(b.differences.reduce((sum, d) => sum + d.delta, 0), b.delta);
  assert.deepEqual(quotes, snapshot);
});

test("нет сравнения без общих наблюдений, одинаковой пары и выдуманной цены города", () => {
  assert.equal(compareRegions(quotes, "city", "other"), null);
  assert.equal(compareRegions(quotes, "643", "643"), null);
  assert.equal(compareRegions(quotes, "missing", "region"), null);
  assert.deepEqual(initialPlaces(quotes.places, "city"), ["city", "643"]);
  assert.deepEqual(initialPlaces(quotes.places, "missing"), ["", "643"]);
  assert.deepEqual(initialPlaces(quotes.places, ""), ["643", "region"]);
  assert.deepEqual(initialPlaces([], "643"), ["", ""]);
});

test("одинаковые цены и округлённый ноль остаются наблюдениями", () => {
  const same = compareRegions({ ...quotes, places: [
    place("a", "region", [100, 0, -1, -1]), place("b", "region", [100, 0, -1, -1]),
  ] }, "a", "b");
  assert.deepEqual(same, { left: 296, right: 296, paired: 2, delta: 0, differences: [] });
});

test("чистая корзина, уже вычтенные запасы и проверка версии по количествам", () => {
  const items = quotes.items.map(i => ({ ingredientId: i.id, buy: i.buy }));
  const rows = basketRows({ shopping: [{ items: [
    ...items, { ingredientId: "a", buy: 15, atHome: true }, { ingredientId: "b", buy: 50, pantry: true },
    { ingredientId: "c", buy: 0 },
  ] }] });
  assert.deepEqual(rows, items);
  assert.equal(sameBasket([...rows].reverse(), quotes), true);
  assert.equal(sameBasket(rows.slice(1), quotes), false);
  assert.equal(sameBasket(rows.map(row => ({ ...row, buy: row.buy + 1 })), quotes), false);
  assert.equal(sameBasket(rows, { ...quotes, places: [place("c", "city", [10])] }), false);
  assert.deepEqual(basketRows({ shopping: null }), []);
});

test("все языки сайта содержат подписи и оба счётчика", () => {
  const locales = new URL("../../backend/locales/", import.meta.url);
  const files = readdirSync(locales).filter(file => file.endsWith(".json"));
  assert.equal(files.length, 15);
  for (const file of files) {
    const lang = file.replace(".json", "");
    const dict = JSON.parse(readFileSync(new URL(file, locales), "utf8"));
    for (const key of ["quiz.region", "quiz.region.all", "offline.retry", "api.server", "price.rosstat", "plan.src.trend"]) {
      assert.ok(dict[key]?.trim(), lang + " " + key);
    }
    const labels = regionCopy(lang);
    if (lang !== "en") assert.notEqual(labels.title, regionCopy("en").title, lang);
    assert.ok(Object.values(labels).every(label => label?.trim()), lang);
    assert.deepEqual(labels.coverage.match(/\{\w+\}/g).sort(), ["{n}", "{total}"], lang);
  }
  assert.deepEqual(regionCopy("unknown"), regionCopy("en"));
});
