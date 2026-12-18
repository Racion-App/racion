import type { Plan, Region, ShopItem } from "./types";

export type QuoteItem = { id: string; buy: number; common: number };
export type PlaceQuote = Region & { amounts: number[] };
export type RegionQuotes = { period: string; weeklyDate: string; items: QuoteItem[]; places: PlaceQuote[] };

export function basketRows(plan: Pick<Plan, "shopping">): ShopItem[] {
  return (plan.shopping ?? []).flatMap(group => group.items ?? [])
    .filter(item => item.buy > 0 && !item.atHome && !item.pantry);
}

// Семья может изменить неделю, пока страница открыта. Суммы от новой
// корзины нельзя подписывать названиями из прежнего списка.
export function sameBasket(rows: ShopItem[], data: RegionQuotes): boolean {
  if (!data.items.length && !data.places.length) return true;
  const quantities = new Map(rows.map(row => [row.ingredientId, row.buy]));
  return quantities.size === data.items.length
    && data.items.every(({ id, buy }) => quantities.get(id) === buy)
    && data.places.every(place => place.amounts.length === data.items.length);
}

// Город без прямых наблюдений не заменяем его областью. Если в плане
// была выбрана такая территория, оставляем первый выбор пустым.
export function initialPlaces(places: PlaceQuote[], preferred: string): [string, string] {
  const country = places.find(place => place.kind === "rf");
  const a = preferred ? places.find(place => place.code === preferred) : country ?? places[0];
  const b = country && country !== a ? country : places.find(place => place !== a
    && place.amounts.some((amount, i) => amount >= 0 && (!a || a.amounts[i] >= 0)));
  return [a?.code ?? "", b?.code ?? ""];
}

export function compareRegions(data: RegionQuotes, first: string, second: string) {
  const a = data.places.find(place => place.code === first);
  const b = data.places.find(place => place.code === second);
  if (!a || !b || a === b) return null;
  let left = 0, right = 0, paired = 0;
  const differences: { id: string; left: number; right: number; delta: number }[] = [];
  data.items.forEach(({ id, common }, i) => {
    const x = a.amounts[i], y = b.amounts[i];
    // Если пропуск есть хотя бы в одном месте, в обе суммы входит
    // одно и то же значение. Такой товар не создаёт мнимую разницу.
    if (!(x >= 0 && y >= 0)) {
      left += common;
      right += common;
      return;
    }
    left += x;
    right += y;
    paired++;
    if (x !== y) differences.push({ id, left: x, right: y, delta: y - x });
  });
  if (!paired) return null;
  differences.sort((x, y) => Math.abs(y.delta) - Math.abs(x.delta));
  return { left, right, delta: right - left, paired, differences };
}
