import { tStatic as t, type Lang } from "../i18n";
import { recipeQty } from "./format";
import type { Plan, ShopItem, ShopPack } from "./types";

// Один и тот же расчёт для списка, режима магазина и текста в буфере обмена.
// Нужное количество уже суммировано по блюдам, из покупки уже вычтен запас.
export function shoppingAmounts(it: ShopItem, plan: Plan, lang: Lang) {
  const qty = (n: number, unit = it.unit) => recipeQty(n, unit, lang).replace(" ", "\u00a0");
  const pack = (size: number, count: number) => count > 1 ? `${count}\u00a0× ${qty(size)}` : qty(size);
  const mix = (parts: ShopPack[]) => parts.map(p => pack(p.size, p.count)).join(" + ");
  const needLabel = t(plan.basket || plan.occasion ? "item.dishNeed" : "item.weekNeed");
  const need = needLabel + " " + qty(it.needed);
  const home = it.home && !it.atHome ? t("item.home", { n: qty(it.home) }) : "";
  const pieces = it.pieces ? qty(it.pieces, "pcs") : "";
  const oldWeight = pieces && it.pieceWeight && it.buy < it.pieceWeight ? it.pieceWeight : 0;
  const total = qty(it.atHome ? it.home || it.needed : it.buy);
  let amount = total;
  if (it.parts?.length) amount = mix(it.parts);
  else if (pieces && !oldWeight) amount = pieces + " ≈ " + total;
  else if (!it.loose && it.packs > 1 && it.unit !== "pcs") amount = pack(it.pack, it.packs);
  const missing = Math.max(0, it.needed - (it.home || 0));
  let alternative = "", shortAlternative = "";
  if (!it.atHome) {
    if (it.suggestedPacks?.length) alternative = t("item.packAlternative") + " · " + mix(it.suggestedPacks);
    else if (oldWeight) alternative = pieces + " ≈ " + qty(oldWeight);
    else if (it.byWeight && !it.loose && Math.ceil(missing) < it.buy) {
      const loose = qty(Math.ceil(missing));
      alternative = t("item.ifLoose") + " · " + loose;
      shortAlternative = t("item.byWeight") + " " + loose;
    }
  }
  const weighed = it.byWeight && it.loose;
  const label = t(it.atHome ? "totals.home" : alternative && !plan.shoppingVersion ? "item.estimate" :
    weighed ? "item.byWeight" : "week.buy");
  const buy = label + " " + amount;
  const packed = it.byWeight && it.loose && it.pack > 0 && !it.atHome
    ? t("item.ifPacked") + " · " + pack(it.pack, Math.ceil(missing / it.pack)) : "";
  const usage = [need, home].filter(Boolean).join(" · ");
  return { needLabel, label, usage, amount, total, buy, home, alternative, packed,
    shortBuy: weighed && it.needed === it.buy && !it.home ? label : buy,
    shortAlternative: shortAlternative || alternative,
    text: [buy, usage, alternative].filter(Boolean).join(" · ") };
}
