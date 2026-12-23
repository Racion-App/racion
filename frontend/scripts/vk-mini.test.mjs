import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";

const vite = await createServer({
  configFile: false, server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
});
const { localKey } = await vite.ssrLoadModule("/src/lib/storage.ts");
const { cleanLaunch, sitePath, vkDestination } = await vite.ssrLoadModule("/src/vk/routes.ts").finally(() => vite.close());

test("Guest data remains separate from the website and the old VK week can still be imported", () => {
  const key = "racion.check.menu";
  assert.equal(localKey(key), key);
  const prefix = "racion.vk.54990418.7.";
  try {
    globalThis.window = { racionVK: { storagePrefix: prefix } };
    assert.equal(localKey(key), prefix + key);
    assert.equal(localKey(prefix + ".week"), prefix + ".week");
    assert.equal(localKey(localKey(key)), prefix + key);
    globalThis.window.racionVK.storagePrefix = "racion.vk.54990418.8.";
    assert.notEqual(localKey(key), prefix + key);
  } finally {
    delete globalThis.window;
  }
});
const base = "https://racion.app/vk/recipes";

test("VK launch parameters never follow the user into the quiz or links", () => {
  const page = new URL(base + "?vk_app_id=54990418&vk_platform=mobile_web&vk_user_id=7&sign=test&s=2&vk_user_id=8#food");
  assert.equal(cleanLaunch(page), "/vk/recipes?s=2#food");
  assert.equal(cleanLaunch(new URL(base + "?country=JP&lang=ja")), "/vk/recipes?country=JP&lang=ja");
});

test("React, server-rendered pages, locales, filters and deep links keep exactly one VK prefix", () => {
  for (const route of ["/", "/?s=4", "/de", "/ja/recipes?q=rice&page=2", "/recipe/syrniki#steps",
    "/table", "/plan/ABC-123", "/potluck/new", "/login?next=%2Fme", "/assistant", "/fitness", "/collections"]) {
    assert.equal(vkDestination(route, base), "/vk" + route);
    assert.equal(vkDestination("https://racion.app" + route, base), "/vk" + route);
    assert.equal(vkDestination("/vk" + route, base), "/vk" + route);
  }
  assert.equal(sitePath("/vk"), "/");
  assert.equal(sitePath("/vk/en/recipe/syrniki"), "/en/recipe/syrniki");
  assert.equal(sitePath("/vkontakte"), "/vkontakte");
});

test("Downloads, fragments, external sites, API endpoints and private areas are never routed into VK", () => {
  for (const raw of ["#steps", "?page=2", "mailto:info@racion.app", "//vk.ru/racionapp", "https://example.net/recipe/12",
    "/api/me", "/media/file.webp", "/assets/app.js", "/admin", "/ru/admin", "/recipes-extra", "/unknown", "/robots.txt"]) {
    assert.equal(vkDestination(raw, base), raw);
  }
});
