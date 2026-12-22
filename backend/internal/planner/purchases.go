package planner

import (
	"math"

	"racion/internal/foodsize"
)

// Сначала считаем потребность для всех блюд и вычитаем запас. Только
// оставшееся количество переводим в товарные единицы. Внутри подбора
// используем фиксированный массив, чтобы не выделять память на каждое блюдо.
type purchase struct {
	buy, pack, pieceWeight float64
	packs, pieces          int
	loose, byWeight        bool
	parts                  [3]ShopPack
}

func slicedCheese(id string) bool {
	switch id {
	case "cheese_hard", "cheese_gouda", "cheese_russian", "cheese_cheddar":
		return true
	}
	return false
}

func canWeigh(id string) bool {
	switch id {
	case "pasta", "rice", "buckwheat", "oats", "bulgur", "millet", "peas_dry", "lentils":
		return true
	}
	return slicedCheese(id)
}

func (pr pricer) purchaseFor(ing Ingredient, need float64) purchase {
	q := purchase{pack: ing.Pack, loose: ing.Loose}
	if need <= 1e-9 || ing.Pack <= 0 {
		return q
	}
	ru := pr.country.Code == "RU" || pr.country.Code == ""
	grams := ing.Unit == "g"
	sku, known := pr.storeItem(ing)
	if known {
		// Конкретная фасовка и шаг заказа сети важнее наших ориентиров.
		q.loose = sku.Weighed()
		if !q.loose {
			q.pack = sku.Pack
		}
	} else if ru && grams {
		q.byWeight = canWeigh(ing.ID)
		switch {
		case slicedCheese(ing.ID):
			q.loose = true
		case ing.ID == "tomato_paste" && ing.Pack == 140:
			return pastePacks(need)
		}
	}
	if !q.loose {
		q.packs = max(1, int(math.Ceil(need/q.pack-1e-9)))
		q.buy = float64(q.packs) * q.pack
		return q
	}
	if grams {
		q.pieceWeight = foodsize.ProduceGrams(ing.ID)
	}
	switch {
	case q.pieceWeight > 0:
		q.buy = max(q.pieceWeight, roundUp(need, 10))
		q.pieces = max(1, int(math.Round(q.buy/q.pieceWeight)))
	case known:
		q.buy = roundUp(need, 10)
	case q.byWeight:
		q.buy = roundUp(need, 1)
	default:
		q.buy = roundUp(need, looseStep(ing))
	}
	return q
}

// Для томатной пасты без привязки к конкретному товару выбираем
// минимальный остаток, затем наименьшее число упаковок. Семь по 50 г
// можно заменить двумя по 140 и одной по 70, поэтому хватает семи вариантов.
func pastePacks(need float64) purchase {
	best := purchase{buy: math.Inf(1)}
	for small := 0; small <= 6; small++ {
		n := max(0, int(math.Ceil((need-float64(small*50))/70-1e-9)))
		weight := float64(small*50 + n*70)
		count := small + n/2 + n%2
		if weight > best.buy || (weight == best.buy && count >= best.packs) {
			continue
		}
		best = purchase{buy: weight, packs: count, pack: 140}
		j := 0
		for _, part := range [3]ShopPack{{140, n / 2}, {70, n % 2}, {50, small}} {
			if part.Count == 0 {
				continue
			}
			best.parts[j] = part
			j++
		}
		if j == 1 {
			best.pack = best.parts[0].Size
			best.parts[0] = ShopPack{}
		}
	}
	return best
}

func (q purchase) apply(it *ShopItem) {
	it.Buy, it.Packs, it.Pack, it.Loose = q.buy, q.packs, q.pack, q.loose
	it.ByWeight, it.Pieces, it.PieceWeight = q.byWeight, q.pieces, q.pieceWeight
	for _, p := range q.parts {
		if p.Count > 0 {
			it.Parts = append(it.Parts, p)
		}
	}
}

func (pr pricer) purchaseCost(ing Ingredient, buy, packPrice float64) float64 {
	if ing.Pack <= 0 || buy <= 0 {
		return 0
	}
	// packPrice — цена базовой фасовки каталога, не выбранной пачки.
	return pr.round(buy / ing.Pack * packPrice)
}

// Открытие старой недели не должно менять её чек. Локализация заново
// собирает названия и разбивку по блюдам, поэтому сверяем весь список
// по продуктам, а не по порядку строк в русском или переведённом меню.
func restorePurchases(plan *Plan, saved Plan) {
	rows := make(map[string]ShopItem)
	costs := make(map[string]float64)
	for _, g := range saved.Shopping {
		costs[g.Category] = g.Cost
		for _, it := range g.Items {
			if _, dup := rows[it.IngredientID]; dup {
				return
			}
			rows[it.IngredientID] = it
		}
	}
	count := 0
	for _, g := range plan.Shopping {
		for _, it := range g.Items {
			old, ok := rows[it.IngredientID]
			if !ok || old.Unit != it.Unit || old.Category != it.Category || old.Needed != it.Needed || old.Home != it.Home || old.Pantry != it.Pantry {
				return
			}
			count++
		}
	}
	if count != len(rows) {
		return
	}
	for i, g := range plan.Shopping {
		plan.Shopping[i].Cost = costs[g.Category]
		for j, it := range g.Items {
			old := rows[it.IngredientID]
			old.Name, old.Image, old.Uses, old.UsedIn = it.Name, it.Image, it.Uses, it.UsedIn
			if !old.AtHome {
				old.ByWeight = it.ByWeight
				if old.Loose {
					old.PieceWeight, old.Pieces = it.PieceWeight, it.Pieces
				}
				if it.IngredientID == "tomato_paste" && !it.Store && !old.Store && it.Buy < old.Buy {
					old.SuggestedPacks = it.Parts
					if len(it.Parts) == 0 {
						old.SuggestedPacks = []ShopPack{{it.Pack, it.Packs}}
					}
				}
			}
			g.Items[j] = old
		}
	}
	plan.ShoppingVersion = saved.ShoppingVersion
	plan.Totals.Cost, plan.Totals.HomeSaved = saved.Totals.Cost, saved.Totals.HomeSaved
	plan.Totals.PantryCost, plan.Totals.BabyCost = saved.Totals.PantryCost, saved.Totals.BabyCost
	plan.Totals.UsedCost, plan.Totals.KidsMenuCost = saved.Totals.UsedCost, saved.Totals.KidsMenuCost
	source := saved.PriceSource
	source.Name = plan.PriceSource.Name
	plan.PriceSource = source
}
