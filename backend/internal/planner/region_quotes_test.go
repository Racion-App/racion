package planner

import (
	"encoding/json"
	"reflect"
	"strings"
	"testing"
	"time"

	"racion/internal/i18n"
)

func TestRegionQuotesSameBasket(t *testing.T) {
	c := NewCatalog()
	c.Ingredients["a"] = Ingredient{ID: "a", Unit: "g", Pack: 500, Price: 66, RosstatItem: 1, RosstatFactor: 1.5}
	c.Ingredients["b"] = Ingredient{ID: "b", Unit: "pcs", Pack: 10, Price: 120, RosstatItem: 2}
	c.Ingredients["c"] = Ingredient{ID: "c", Unit: "ml", Pack: 1000, Price: 110, RosstatItem: 3, Loose: true}
	c.Ingredients["d"] = Ingredient{ID: "d", Unit: "g", Pack: 250, Price: 40}
	c.Stores["shop"] = Store{Code: "shop", PriceIndex: 2.5}
	regions := []Region{
		{Code: "643", Kind: "rf", Name: "Россия"},
		{Code: "district", Kind: "district"},
		{Code: "r", Kind: "region", Name: "Область"},
		{Code: "city", Kind: "city", Name: "Город", Parent: "r"},
		{Code: "no", Kind: "city", Parent: "r"},
	}
	book := &PriceBook{
		PeriodTime: time.Date(2026, 8, 1, 0, 0, 0, 0, time.UTC),
		WeeklyDate: time.Date(2026, 9, 5, 0, 0, 0, 0, time.UTC),
		Regions:    regions, RegionBy: map[string]Region{}, ratio: map[int]float64{1: 1.1},
		monthly: map[string]map[int]float64{
			"643": {1: 100, 2: 90, 3: 200}, "r": {1: 120, 2: 95, 3: 220},
			"city": {2: 100, 3: 0}, "district": {1: 100}, "no": {20: 10},
		},
	}
	for _, r := range regions {
		book.RegionBy[r.Code] = r
	}
	c.SetPriceBook(book)
	plan := Plan{Country: CountryOf("RU"), Store: c.Stores["shop"], Params: Params{Store: "shop", Region: "city"},
		Shopping: []ShopGroup{{Items: []ShopItem{
			{IngredientID: "a", Unit: "g", Buy: 1000, Pack: 500, Packs: 2, Needed: 1270, Home: 500, Store: true, Cost: 999},
			{IngredientID: "b", Unit: "pcs", Buy: 20, Packs: 2, Cost: 960},
			{IngredientID: "c", Unit: "ml", Buy: 250, Loose: true},
			{IngredientID: "d", Unit: "g", Buy: 500, Packs: 2},
			{IngredientID: "baby_1", Unit: "g", Buy: 100, Cost: 115, Name: "Private Name", UsedIn: []string{"Secret"}},
			{IngredientID: "a", Unit: "g", Buy: 400, Pantry: true},
			{IngredientID: "b", Unit: "pcs", Buy: 20, AtHome: true},
			{IngredientID: "a", Unit: "g", Buy: 0},
		}}}}
	before, _ := json.Marshal(plan)
	out := c.RegionQuotes(plan, i18n.RU)
	after, _ := json.Marshal(plan)
	if string(before) != string(after) {
		t.Fatal("comparison changed the original plan")
	}
	if out.Period == "" || out.WeeklyDate == "" || len(out.Places) != 3 {
		t.Fatalf("unavailable territories or time labels: %+v", out)
	}
	wantItems := []QuoteItem{{"a", 1000, 165}, {"b", 20, 180}, {"c", 250, 50}, {"d", 500, 80}, {"baby_1", 100, 115}}
	if !reflect.DeepEqual(out.Items, wantItems) {
		t.Fatalf("items: %+v", out.Items)
	}
	want := map[string][]int{"643": {165, 180, 50, -1, -1}, "r": {198, 190, 55, -1, -1}, "city": {-1, 200, -1, -1, -1}}
	for _, quote := range out.Places {
		if !reflect.DeepEqual(quote.Amounts, want[quote.Code]) {
			t.Fatalf("prices for %s: %v", quote.Code, quote.Amounts)
		}
	}
	body, _ := json.Marshal(out)
	if strings.Contains(string(body), "Private Name") || strings.Contains(string(body), "Secret") {
		t.Fatal("unexpected shopping details")
	}
}

func TestRegionQuotesNoData(t *testing.T) {
	c := NewCatalog()
	p := Plan{Country: CountryOf("RU"), Shopping: []ShopGroup{{Items: []ShopItem{{Buy: 200, IngredientID: "a"}}}}}
	if got := c.RegionQuotes(p, i18n.RU); len(got.Items) > 0 || got.Places == nil || got.Items == nil {
		t.Fatalf("no price book: %+v", got)
	}
	c.SetPriceBook(&PriceBook{PeriodTime: time.Now(), Regions: []Region{{Code: "643", Kind: "rf"}}})
	p.Country = CountryOf("KZ")
	if got := c.RegionQuotes(p, i18n.RU); len(got.Items) > 0 || len(got.Places) > 0 {
		t.Fatal("not a Russian plan")
	}
	p.Country = CountryOf("RU")
	p.Shopping = nil
	if got := c.RegionQuotes(p, i18n.RU); len(got.Items) > 0 || len(got.Places) > 0 {
		t.Fatal("empty list")
	}
}
