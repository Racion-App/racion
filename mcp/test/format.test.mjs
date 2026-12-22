import assert from "node:assert/strict";
import test from "node:test";
import { planText } from "../dist/format.js";

test("the shopping list distinguishes purchases, recipe amounts and supplies", () => {
  const text = planText({
    id: "sample",
    country: { code: "RU", currency: "RUB", decimals: 0, symbol: "₽" },
    days: [],
    totals: { cost: 435, items: 7, kcalPerDay: 0 },
    shopping: [{
      category: "food",
      cost: 435,
      items: [
        { name: "Cheese", unit: "g", needed: 203, buy: 203, cost: 225 },
        { name: "Eggplant", unit: "g", needed: 100, buy: 100, pieces: 1, pieceWeight: 250, cost: 25 },
        { name: "Potatoes", unit: "g", needed: 1220, home: 1000, buy: 300, pieces: 2, cost: 15 },
        { name: "Tomato paste", unit: "g", needed: 110.5, buy: 120, parts: [{ count: 1, size: 50 }, { count: 1, size: 70 }], cost: 50 },
        { name: "Milk", unit: "ml", needed: 1500, buy: 1860, packs: 2, pack: 930, cost: 120 },
        { name: "Carrots", unit: "g", needed: 75, home: 75, buy: 0, atHome: true, cost: 0 },
        { name: "Salt", unit: "g", needed: 1, buy: 100, pantry: true, cost: 20 },
      ],
    }],
  }, "Menu");
  assert.ok(text.includes("Cheese: 203 g —"));
  assert.ok(text.includes("Eggplant: 100 g (one whole piece ≈ 250 g)"));
  assert.ok(text.includes("Potatoes: 300 g (≈ 2 pieces, recipes need 1220 g, 1000 g at home)"));
  assert.ok(text.includes("Tomato paste: 120 g (50 g + 70 g, recipes need 110.5 g)"));
  assert.ok(text.includes("Milk: 1860 ml (2 × 930 ml, recipes need 1500 ml)"));
  assert.ok(text.includes("Carrots: 75 g already at home"));
  assert.ok(text.includes("Salt: 100 g (recipes need 1 g) — usually at home"));
});
