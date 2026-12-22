package http

import (
	"math"
	"strconv"

	"racion/internal/i18n"
	"racion/internal/planner"
)

type shoppingText struct {
	Title, Prompt, Note, Left, Reset, Ready, SeeAlso string
}

var shoppingLabels = map[i18n.Lang]shoppingText{
	"ja": {
		"買い物の合計金額の目安", "家にある食材にチェックを入れてください",
		"元のレシピの分量で計算しています。量り売りの食材は必要な分だけ、その他はパック単位で計算します。価格や内容量はお店によって異なります。",
		"残り", "チェックを外す", "すべて家にあります", "残りの食材で作れる料理",
	},
	i18n.RU: {
		"Сумма в магазине", "Отметьте, что уже есть дома",
		"Считаем по исходному рецепту. Продукты на вес берём по граммам, остальные — целыми упаковками. Цены и фасовка могут отличаться.",
		"Останется", "Снять отметки", "Всё есть дома", "Куда использовать остаток",
	},
	"tr": {
		"Tahmini alışveriş tutarı", "Evde olan malzemeleri işaretleyin",
		"Hesaplama orijinal tarife göre yapılır. Paketli ürünlerde tam paket, açık ürünlerde gereken miktar esas alınır. Fiyatlar ve paket boyutları mağazaya göre değişebilir.",
		"Artan miktar", "İşaretleri kaldır", "Hepsi evde var", "Kalan malzemeyle ne yapılır?",
	},
}

type shoppingItem struct {
	Name, Unit, Purchase, Remainder string
	Amount, Pack, PackPrice, Cost   float64
	Loose                           bool
	Next                            *recipeCard
	NextAmount                      float64
	ShowNext                        bool
}

type shoppingEstimate struct {
	Text  shoppingText
	Items []shoppingItem
	Total float64
}

// Фасованные продукты считаем упаковками, весовые — по массе,
// поштучные округляем вверх до целых штук.
func shoppingLine(l i18n.Lang, line ingredientLine, ing planner.Ingredient) shoppingItem {
	amount, pack := line.Amount, ing.Pack
	price := line.Cost * pack / amount
	item := shoppingItem{Name: line.Name, Unit: line.Unit, Amount: amount, Pack: pack, PackPrice: price, Loose: ing.Loose}
	bought := amount
	if ing.Loose {
		if line.Unit == "pcs" {
			bought = math.Ceil(amount)
		}
		item.Purchase = formatQty(l, bought, line.Unit)
	} else {
		count := math.Ceil(amount/pack - 1e-9)
		bought = count * pack
		item.Purchase = strconv.Itoa(int(count)) + " × " + formatQty(l, pack, line.Unit)
	}
	item.Cost = bought / pack * price
	if bought-amount > 1e-6 {
		item.Remainder = formatQty(l, bought-amount, line.Unit)
	}
	return item
}

func shoppingFor(cat *planner.Catalog, lines []ingredientLine, related []recipeCard, pl pageLocale) *shoppingEstimate {
	labels, ok := shoppingLabels[pl.L]
	if !ok {
		return nil
	}
	basket := &shoppingEstimate{Text: labels}
	used := map[string]bool{}
	for _, line := range lines {
		if line.Pantry {
			continue
		}
		ing, ok := cat.Ingredients[line.ID]
		if !ok || ing.Pack <= 0 || line.Amount <= 0 || line.Cost <= 0 || math.IsInf(line.Cost, 0) || math.IsNaN(line.Cost) {
			return nil
		}
		item := shoppingLine(pl.L, line, ing)
		if pl.Country.Code == "JP" {
			item.Cost = pl.Country.RoundMoney(item.Cost)
		}
		if !item.Loose {
			remainder := math.Ceil(item.Amount/item.Pack-1e-9)*item.Pack - item.Amount
			for i := range related {
				candidate := &related[i]
				if used[candidate.ID] {
					continue
				}
				for _, other := range cat.RecipeByID[candidate.ID].Ingredients {
					if other.IngredientID != line.ID || other.Amount <= 0 || other.Amount >= ing.Pack {
						continue
					}
					if item.Next == nil || (other.Amount <= remainder && !item.ShowNext) {
						item.Next = candidate
						item.NextAmount = other.Amount
						item.ShowNext = remainder >= other.Amount
					}
				}
				if item.ShowNext {
					break
				}
			}
			if item.Next != nil {
				used[item.Next.ID] = true
			}
		}
		basket.Items = append(basket.Items, item)
		basket.Total += item.Cost
	}
	if len(basket.Items) == 0 {
		return nil
	}
	return basket
}

// Учитываем фасовку и состав. При очередном обновлении цен
// повторно отправлять весь каталог в IndexNow не нужно.
func shoppingVersion(cat *planner.Catalog, rc planner.Recipe, l i18n.Lang) any {
	type product struct {
		ID           string
		Amount, Pack float64
		Unit         string
		Loose        bool
	}
	var items []product
	allHome := pantryOnly(cat, rc)
	for _, ri := range rc.Ingredients {
		ing := cat.Ingredients[ri.IngredientID]
		if ing.Pantry && !planner.JarBulk(rc, ri) && (!allHome || ri.Amount < 1) {
			continue
		}
		if ing.Pack <= 0 || ri.Amount <= 0 {
			return nil
		}
		items = append(items, product{ri.IngredientID, ri.Amount, ing.Pack, ing.Unit, ing.Loose})
	}
	if len(items) == 0 {
		return nil
	}
	return struct {
		Labels shoppingText
		Items  []product
		Hint   *cookingHint
	}{shoppingLabels[l], items, recipeHint(rc, l)}
}

// В рецептах из одних домашних запасов (например, тесто для пиццы)
// показываем стоимость указанных количеств, иначе цена блюда была бы нулевой.
func pantryOnly(cat *planner.Catalog, rc planner.Recipe) bool {
	if rc.IsJar() || len(rc.Ingredients) == 0 {
		return false
	}
	for _, ri := range rc.Ingredients {
		if !cat.Ingredients[ri.IngredientID].Pantry {
			return false
		}
	}
	return true
}

func recipePrice(cat *planner.Catalog, rc planner.Recipe, country string) (float64, bool) {
	cost, priced := cat.PortionCost(rc, country)
	if !priced || cost > 0 || !pantryOnly(cat, rc) {
		return cost, priced && cost > 0
	}
	var full float64
	for _, ri := range rc.Ingredients {
		ing := cat.Ingredients[ri.IngredientID]
		if ri.Amount < 1 || ing.Pack <= 0 {
			continue
		}
		price, _ := cat.IngredientPrice(ing, country)
		full += ri.Amount * price / ing.Pack
	}
	return full, full > 0
}
