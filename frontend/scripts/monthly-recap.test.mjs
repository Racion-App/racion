// Из frontend: node --test scripts/monthly-recap.test.mjs (Node 24).
import assert from "node:assert/strict";
import test from "node:test";
import { monthlyRecaps, purchaseHistory, weeklyBudgets } from "../src/lib/monthlyRecap.ts";
import { recapText } from "../src/i18n/monthlyRecap.ts";

const now = new Date(2027, 0, 9, 12);
const plan = { id: "p", startDate: "2026-12-28", country: { currency: "RUB" }, checked: 5, cost: 9000 };
const bought = {
  id: 1, planId: plan.id, itemId: "rice", cost: 100,
  boughtAt: new Date(2027, 0, 1, 0, 1).toISOString(),
};

test("Без отметок нет итогов даже у заполненного плана", () => {
  for (const marks of [[], null, {}, "text", [false, "", "2027-01-02///"]]) {
    assert.deepEqual(monthlyRecaps([plan], [], () => marks, now), []);
  }
});

test("Считаем приготовленное по датам меню, один раз независимо от копий и гарнира", () => {
  const marks = [
    "2026-12-31/dinner/fish/rice", "2026-12-31/dinner/fish/pasta", "2026-12-31/dinner/fish/rice",
    "2027-01-01/dinner/fish/", "2027-01-02/dinner/fish/", "2027-01-02/lunch/fish/",
    "2027-01-04/dinner/outside-week/", "2026-12-27/dinner/outside-week/",
  ];
  const plans = [plan, { ...plan, id: "copy" }, { ...plan, id: "this-week", startDate: "2027-01-08" }];
  const result = monthlyRecaps(plans, [], id => id === "this-week" ? ["2027-01-10/dinner/future/"] : marks, now);
  assert.deepEqual(result.map(m => [m.month, m.cooked]), [["2027-01", 3], ["2026-12", 1]]);
});

test("Чужие планы пропускаем. У праздничного стола нет отметок готовки недели", () => {
  const plans = [{ ...plan, shared: true }, { ...plan, id: "party", occasion: {} }];
  assert.deepEqual(monthlyRecaps(plans, [bought], () => assert.fail("Не читаем эти отметки"), now), []);
});

test("В одном списке засчитываем последнюю отметку товара по местному времени", () => {
  const december = new Date(2026, 11, 31, 23, 55).toISOString();
  const result = monthlyRecaps([plan], [
    { ...bought, id: 5, cost: 80 }, bought, { ...bought, boughtAt: december },
    { ...bought, itemId: "sugar", cost: 50, boughtAt: december },
    { ...bought, itemId: "invalid", boughtAt: "?" },
    { ...bought, itemId: "future", boughtAt: new Date(2027, 0, 9, 13).toISOString() },
    { ...bought, itemId: "old", boughtAt: new Date(2026, 10, 30, 12).toISOString() },
  ], () => [], now);
  assert.deepEqual(result.map(m => [m.month, m.purchases, m.estimates[0].amount]),
    [["2027-01", 1, 80], ["2026-12", 1, 50]]);
});

test("Разные планы объединяем только в пределах одной валюты, пропуски не заменяем рублями", () => {
  const plans = ["EUR", "EUR", "NOK", "SEK", "", "?", "USD"].map((currency, id) =>
    ({ ...plan, id: String(id), country: currency ? { currency } : undefined }));
  const items = plans.map(p => ({ ...bought, planId: p.id, cost: p.id === "6" ? NaN : 75 }));
  items.push({ ...bought, planId: null }, { ...bought, planId: "deleted" });
  const [recap] = monthlyRecaps(plans, items, () => [], now);
  assert.equal(recap.missingPrices, true);
  assert.equal(recap.purchases, 7);
  assert.deepEqual(recap.estimates.map(t => [t.country.currency, t.amount]), [["EUR", 150], ["NOK", 75], ["SEK", 75]]);
});

test("У позиций без цены остаётся только счётчик. Ограничения истории видны при достижении лимита", () => {
  const items = [{ ...bought, cost: 0 }];
  for (const [planCount, itemCount, limited] of [[1, 1, false], [50, 1, true], [1, 1000, true]]) {
    const [recap] = monthlyRecaps(Array(planCount).fill(plan), Array(itemCount).fill(items[0]), () => [], now);
    assert.deepEqual(recap.estimates, []);
    assert.equal(recap.purchases, 1);
    assert.equal(recap.missingPrices, true);
    assert.equal(recap.limited, limited);
  }
});

test("Для каждого языка есть заголовок и пояснения к данным", () => {
  const languages = "ru en uk de fr es it pl nl pt cs tr kk zh ja".split(" ");
  const labels = languages.map(recapText);
  assert.equal(new Set(labels).size, languages.length);
  for (const row of labels) assert.ok(Object.values(row).every(text => text.trim().length));
});

test("История оставляет строки других и удалённых списков, а суммы совпадают с профилем", () => {
  const plans = [plan, { ...plan, id: "other", shared: true }, { ...plan, id: "fr", country: { currency: "EUR" } }];
  const purchases = [
    bought, { ...bought, id: 2, cost: 90 },
    { ...bought, id: 3, planId: "other" },
    { ...bought, id: 4, planId: null }, { ...bought, id: 5, planId: null },
    { ...bought, id: 6, planId: "deleted" }, { ...bought, id: 7, planId: "fr", cost: 12.5 },
  ];
  const [recap] = monthlyRecaps(plans, purchases, () => [], now);
  const history = purchaseHistory(plans, purchases, now);
  const [month] = history.months;
  assert.deepEqual(month.estimates, recap.estimates);
  assert.deepEqual(month.days[0].estimates, recap.estimates);
  assert.equal(month.days[0].items.length, 6);
  assert.equal(month.days[0].items.filter(i => i.shared).length, 1);
  assert.equal(month.missingPrices, true);
  const { starts, charts } = weeklyBudgets(plans, history, now);
  const i = starts.indexOf("2026-12-28");
  assert.equal(i, 6);
  assert.deepEqual(charts.map(c => [c.country.currency, c.planned[i], c.bought[i]]), [
    ["EUR", 9000, 12.5], ["RUB", 9000, 90],
  ]);
  assert.ok(charts.every(c => c.delta === null));
});

test("График использует местные недели и сравнивает средние только в одной валюте", () => {
  const purchases = [
    { ...bought, id: 1, cost: 310, boughtAt: new Date(2026, 11, 1).toISOString() },
    { ...bought, id: 2, itemId: "milk", cost: 45, boughtAt: new Date(2027, 0, 4, 0, 1).toISOString() },
    { ...bought, id: 3, itemId: "oil", cost: 135, boughtAt: new Date(2027, 0, 3, 23, 59).toISOString() },
  ];
  const history = purchaseHistory([plan], purchases, now);
  const [chart] = weeklyBudgets([plan], history, now).charts;
  assert.equal(chart.bought.at(-1), 45);
  assert.equal(chart.bought.at(-2), 135);
  assert.equal(chart.delta, 1);
  assert.equal(weeklyBudgets([plan], { ...history, limited: true }, now).charts[0].delta, null);
});
