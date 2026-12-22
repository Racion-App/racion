// Из frontend: node --test scripts/japan-market.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { createServer } from "vite";

const vite = await createServer({
  configFile: false, server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  optimizeDeps: { noDiscovery: true },
});
const [prefs, { money, priceSourceLabel }, { cartTargets }] = await Promise.all([
  vite.ssrLoadModule("/src/lib/preferences.ts"),
  vite.ssrLoadModule("/src/lib/format.ts"),
  vite.ssrLoadModule("/src/lib/cart.ts"),
]).finally(() => vite.close());

test("Выбор через ?country=, настройки или старую анкету сохраняется отдельно от автоопределения", () => {
  const prev = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const data = new Map(), cookies = new Map();
  try {
    globalThis.document = {
      get cookie() { return [...cookies].map(([key, value]) => key + "=" + value).join("; "); },
      set cookie(value) {
        const [key, val] = value.split(";")[0].split("=");
        if (value.includes("max-age=0")) cookies.delete(key);
        else cookies.set(key, val);
      },
    };
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true, value: {
        getItem: key => data.get(key), setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key),
      },
    });
    assert.equal(prefs.priceCountry("ja"), "JP");
    prefs.syncPriceCountry("JP", false);
    assert.equal(prefs.hasChosenCountry(), false);
    cookies.clear();
    data.set("racion.quiz.v4", JSON.stringify({ country: "DE" }));
    data.set("racion.country.chosen", "1");
    assert.equal(prefs.priceCountry("ja"), "DE");
    assert.equal(prefs.hasChosenCountry(), true);
    prefs.syncPriceCountry("JP", true);
    data.clear();
    assert.equal(prefs.hasChosenCountry(), true);
    assert.equal(prefs.priceCountry("de"), "JP");
    document.cookie = "racion_country=XX";
    assert.equal(prefs.hasChosenCountry(), false);
    prefs.syncPriceCountry("JP", false);
    assert.equal(cookies.has("racion_country_chosen"), false);
    Object.defineProperty(globalThis, "localStorage", { configurable: true, get() { throw Error("blocked"); } });
    document.cookie = "racion_country=IT";
    document.cookie = "racion_country_chosen=1";
    assert.equal(prefs.priceCountry("ja"), "IT");
    assert.equal(prefs.hasChosenCountry(), true);
    prefs.syncPriceCountry("IT", true);
  } finally {
    delete globalThis.document;
    if (prev) Object.defineProperty(globalThis, "localStorage", prev);
    else delete globalThis.localStorage;
  }
});

test("В Японии показываем целые иены без ссылок на доставку", () => {
  const country = { code: "JP", currency: "JPY", decimals: 0, symbol: "¥", locale: "ja-JP" };
  assert.equal(prefs.currencySymbol(country.code), country.symbol);
  assert.match(money(1234.49, country, "ja"), /^[¥￥]1,234$/);
  assert.equal(priceSourceLabel({ name: "概算" }), "概算");
  assert.equal(priceSourceLabel({ name: "概算", period: "2026年11月" }), "概算 · 2026年11月");
  assert.deepEqual(cartTargets("jp_average", "日本のスーパー", country.code), []);
});

test("В каждом языке есть подписи для Японии, магазина и источника цен", () => {
  const dir = new URL("../../backend/locales/", import.meta.url);
  for (const file of readdirSync(dir).filter(name => name.endsWith(".json"))) {
    const dict = JSON.parse(readFileSync(new URL(file, dir), "utf8"));
    for (const key of ["country.JP", "store.jp_average", "price.jp", prefs.priceHintKey("JP"), "quiz.stores.all", "quiz.stores.fewer"]) {
      assert.ok(dict[key]?.trim(), file + " " + key);
    }
    if (file === "ja.json") assert.doesNotMatch(dict["quiz.stores.all"], /Show all stores/i);
  }
});
