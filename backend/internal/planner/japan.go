package planner

import (
	"math"
	"slices"
	"time"
)

const japanAverageStore = "jp_average"

// japanQuote хранит стоимость в иенах за количество из исходной таблицы.
// Фасовка в «Рационе» может отличаться и меняется независимо от замера.
type japanQuote struct {
	id, unit string
	qty, yen float64
}

func medianRatio(values []float64) float64 {
	slices.Sort(values)
	n := len(values)
	return (values[(n-1)/2] + values[n/2]) / 2
}

func (c *Catalog) addJapanMarket() {
	// Условный супермаркет без собственной наценки и без привязки к сети.
	if _, ok := c.Stores[japanAverageStore]; !ok {
		store := Store{Code: japanAverageStore, Country: "JP", Kind: "supermarket", PriceIndex: 1, Sort: 1}.Localized("ja")
		c.Stores[store.Code] = store
		c.StoreList = append(c.StoreList, store)
	}
	c.setJapanPrices(japanQuotes, japanPeriod)
}

func (c *Catalog) setJapanPrices(quotes []japanQuote, period time.Time) {
	official := &LocalPrices{Country: "JP", Source: "price.jp", Period: period, Pack: map[string]float64{}}
	byCategory := map[string][]float64{}
	var all []float64
	for _, q := range quotes {
		ing, ok := c.Ingredients[q.id]
		if !ok || q.unit != ing.Unit || q.qty <= 0 || q.yen <= 0 || ing.Pack <= 0 {
			continue
		}
		price := q.yen * ing.Pack / q.qty
		official.Pack[q.id] = price
		if ing.Price > 0 {
			ratio := price / ing.Price
			byCategory[ing.Category] = append(byCategory[ing.Category], ratio)
			all = append(all, ratio)
		}
	}
	if len(official.Pack) == 0 {
		return
	}
	c.SetLocalPrices(official)
	if len(all) < 3 {
		return
	}
	// Отдельный коэффициент для группы берём при трёх сопоставлениях
	// и более. В остальных группах используем медиану всей выборки.
	common := medianRatio(all)
	ratios := map[string]float64{}
	for category, values := range byCategory {
		if len(values) >= 3 {
			ratios[category] = medianRatio(values)
		}
	}
	// Оценки храним отдельно от официальной выборки. Они не повышают
	// долю непосредственно сопоставленных товаров в стоимости недели.
	for id, ing := range c.Ingredients {
		if official.Pack[id] > 0 || ing.Prices["JP"] > 0 || ing.Price <= 0 {
			continue
		}
		scale := ratios[ing.Category]
		if scale == 0 {
			scale = common
		}
		if ing.Prices == nil {
			ing.Prices = map[string]float64{}
		}
		ing.Prices["JP"] = max(1, math.Round(scale*ing.Price))
		c.Ingredients[id] = ing
	}
}
