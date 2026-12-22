// Проверка собранного фронта за nginx: node scripts/check-routes.mjs http://127.0.0.1:8090
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const origin = process.argv[2] || "http://127.0.0.1:8090";
const locales = JSON.parse(readFileSync(new URL("../home-shell.json", import.meta.url), "utf8"));
const homeSeo = JSON.parse(readFileSync(new URL("../home-seo.json", import.meta.url), "utf8"));
let count = 0;
async function get(path, status) {
  const res = await fetch(new URL(path, origin), { redirect: "manual", signal: AbortSignal.timeout(8000) });
  assert.equal(res.status, status, path);
  count++;
  return { body: await res.text(), location: res.headers.get("location") };
}

for (const [path, target] of [
  ["/ru", "/"], ["/ru/?s=3&mode=pro", "/?s=3&mode=pro"], ["/ru/taste", "/taste"],
  ["/ru/plan/test?lang=ru", "/plan/test?lang=ru"], ["/index.html", "/"], ["/de/index.html", "/de"],
  ["/ru/admin/recipes/test", "/admin/recipes/test"], ["/ru/potluck/new?guests=24", "/potluck/new?guests=24"],
]) {
  assert.equal((await get(path, 301)).location, target, path);
}

for (const [lang, text] of Object.entries(locales)) {
  const prefix = lang === "ru" ? "" : "/" + lang;
  const { body } = await get(prefix + "/plan", 404);
  assert.ok(body.includes(`<html lang="${lang}">`) && body.includes(text["page.404.title"]), lang);
  assert.ok(body.includes(`href="${prefix}/recipes"`), lang);
  assert.match(body, /name="robots" content="noindex/, lang);
  assert.doesNotMatch(body, /canonical|hreflang|<script|homeshell/, lang);
  for (const suffix of ["", "/taste", "/potluck/new"]) {
    const path = prefix + suffix || "/";
    const page = await get(path, 200);
    assert.ok(page.body.includes(`rel="canonical" href="https://racion.app${path}"`), path);
    assert.doesNotMatch(page.body, /noindex/, path);
    if (!suffix) {
      assert.equal(page.body.match(/<h1(?:\s|>)/g)?.length, 1, path);
      const graph = JSON.parse(page.body.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
      assert.equal(graph["@graph"].find(node => node["@type"] === "WebApplication").description, homeSeo[lang].description, path);
      const menus = page.body.match(/<nav class="home-menus"[\s\S]*?<\/nav>/);
      assert.equal(!!menus, lang === "ru", path);
      if (menus) {
        for (const slug of ["budget", "family-4", "child-2"]) {
          assert.ok(menus[0].includes(`href="/menu/${slug}"`), slug);
        }
      }
    }
  }
}

for (const path of ["/plan/", "/unknown", "/plan/test/more", "/zz/login", "/zz/fitness", "/zz/plan/test", "/shared-table.html", "/404.html"]) {
  assert.match((await get(path, 404)).body, /<title>404/, path);
}
assert.doesNotMatch((await get("/assets/nonexistent.js", 404)).body, /<html/);
for (const path of ["/login", "/me/", "/admin/recipes/test", "/table", "/cook/test", "/en/event/test",
  "/plan/test", "/de/plan/test", "/taste/test", "/potluck/test", "/potluck/new?plan=test", "/fitness?workout=progress"]) {
  const { body } = await get(path, 200);
  assert.match(body, /name="robots" content="noindex/, path);
  assert.match(body, /src="\/assets\/app\.js"/, path);
  assert.doesNotMatch(body, /canonical|hreflang|application\/ld\+json|class="prerender"/, path);
  if (/taste|potluck|fitness/.test(path)) assert.doesNotMatch(body, /googletagmanager|mc\.yandex|\/(?:ga4|consent)\.js/, path);
}
for (const path of ["/fitness", "/fitness?workout=1", "/en/fitness?game=1"]) {
  assert.ok((await get(path, 200)).body.includes(`rel="canonical" href="https://racion.app${path}"`), path);
}
console.log(`Проверено маршрутов: ${count}`);
