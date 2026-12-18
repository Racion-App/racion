package planner

import (
	"math"

	"racion/internal/i18n"
)

// RegionQuotes содержит суммы строк по территориям за один период. Пара
// выбирается на клиенте, поэтому при смене города повторно читать план не надо.
type RegionQuotes struct {
	Period     string       `json:"period"`
	WeeklyDate string       `json:"weeklyDate"`
	Items      []QuoteItem  `json:"items"`
	Places     []PlaceQuote `json:"places"`
}

type QuoteItem struct {
	ID     string  `json:"id"`
	Buy    float64 `json:"buy"`
	Common int     `json:"common"` // одна и та же сумма для обеих сторон при пробеле в данных
}

type PlaceQuote struct {
	Region
	Amounts []int `json:"amounts"` // в рублях в порядке Items, -1 — у территории нет собственной цены
}

// RegionQuotes оценивает сохранённые количества к покупке, включая полные
// упаковки и вычет запасов. Сеть и её индекс не участвуют в сравнении.
func (c *Catalog) RegionQuotes(plan Plan, lang i18n.Lang) RegionQuotes {
	out := RegionQuotes{Items: []QuoteItem{}, Places: []PlaceQuote{}}
	if plan.Country.Code != "RU" {
		return out
	}
	pb := c.PriceBook()
	if pb == nil || pb.PeriodTime.IsZero() {
		return out
	}
	out.Period, out.WeeklyDate = pb.PeriodLabel(lang), pb.WeeklyLabel(lang)
	pr := pricer{pb: pb, country: CountryOf("RU"), idx: 1, region: "643"}
	var ingredients []Ingredient
	for _, group := range plan.Shopping {
		for _, it := range group.Items {
			if it.Pantry || it.AtHome || it.Buy <= 0 {
				continue
			}
			// Для спецпозиций (смесь, баночки) и товаров, пропавших из
			// каталога, оставляем исходную сумму строки на обеих сторонах.
			ing := c.Ingredients[it.IngredientID]
			common := it.Cost
			if ing.Pack > 0 && ing.Unit == it.Unit {
				if price := pr.unitPrice(ing); price > 0 {
					common = price * it.Buy
				}
			} else {
				ing = Ingredient{}
			}
			out.Items = append(out.Items, QuoteItem{ID: it.IngredientID, Buy: it.Buy, Common: int(math.Round(common))})
			ingredients = append(ingredients, ing)
		}
	}
	for _, place := range pb.Regions {
		if place.Kind != "rf" && place.Kind != "region" && place.Kind != "city" {
			continue
		}
		pr.region = place.Code
		local := pb.monthly[place.Code]
		var amounts []int
		for i, ing := range ingredients {
			// PriceBook.Price в обычном меню умеет брать цену родителя и РФ.
			// Для сравнения вызываем её только при наличии прямого наблюдения.
			if ing.RosstatItem <= 0 || !(local[ing.RosstatItem] > 0) {
				continue
			}
			if amounts == nil {
				amounts = make([]int, len(ingredients))
				for j := range amounts {
					amounts[j] = -1
				}
			}
			amounts[i] = int(math.Round(pr.unitPrice(ing) * out.Items[i].Buy))
		}
		if amounts != nil {
			out.Places = append(out.Places, PlaceQuote{Region: place, Amounts: amounts})
		}
	}
	return out
}
