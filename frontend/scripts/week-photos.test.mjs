import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";

const vite = await createServer({
  configFile: false, server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
});
const { weekPhotos, weekCover, weekPhoto } = await vite.ssrLoadModule("/src/lib/weekPhotos.ts")
  .finally(() => vite.close());
const image = "/media/recipe/2026/10/2f113bb0d3a7e375c21729c4.webp";
const porridge = { recipeId: "ovsyanaya_kasha_rozovyy_mishka" };
const rice = { recipeId: "plov" };
const shopping = [{ items: [{ uses: [{ ...porridge, image }] }] }];

test("В меню и на обложке профиля показывается фотография из каталога с годом и месяцем", () => {
  const photos = weekPhotos(shopping);
  assert.equal(weekPhoto(porridge, photos), image);
  assert.equal(weekPhoto(rice, photos), "/images/recipes/plov.webp");
  assert.deepEqual(weekCover({ shopping, days: [
    { skipped: true, dishes: [{ recipeId: "skipped" }] },
    { dishes: [{ recipeId: "private", own: true }, { recipeId: "u_secret" }, porridge, rice, porridge] },
  ] }), [image, "/images/recipes/plov.webp"]);
});

test("Сторонние и некорректные адреса не попадают в карточки рецептов", () => {
  const invalid = ["//test.invalid/image.webp", "https://test.invalid/pic.png", "/media/recipe/../../pic.jpg", "/images/recipes/test.svg"];
  for (const bad of invalid) {
    assert.equal(weekPhotos([{ items: [{ uses: [{ ...porridge, image: bad }] }] }]).size, 0);
  }
  assert.equal(weekPhoto({ recipeId: "u_secret" }, new Map()), undefined);
  assert.equal(weekPhoto({}, new Map()), undefined);
});
