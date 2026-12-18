import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";

const vite = await createServer({
  configFile: false, server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
});
const [{ guestPresets, potluckSettings, potluckSource, validGuests }, { potluckText }] =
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

test("Все языки содержат подписи для списка встреч и настройки гостей", () => {
  const languages = "ru en de uk es fr it pt cs pl nl tr kk zh ja".split(" ");
  const labels = languages.map(potluckText);
  assert.equal(new Set(labels).size, languages.length);
  for (const text of labels) {
    for (const key of Object.keys(labels[0])) assert.ok(text[key]?.trim(), key);
  }
});
