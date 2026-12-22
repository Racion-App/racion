package service

import (
	"math"
	"testing"

	"racion/internal/i18n"
	"racion/internal/planner"
)

func TestJapanMetaAndSample(t *testing.T) {
	cat := sampleCatalog()
	st := planner.Store{Code: "jp_average", Country: "JP", Kind: "supermarket", PriceIndex: 1}
	cat.Stores[st.Code] = st
	cat.StoreList = append(cat.StoreList, st)
	c := &Catalog{catalog: planner.NewCatalogRef(cat)}
	country := planner.CountryOf("JP")
	ja := c.Meta("ja", country, "JP")
	var found bool
	for _, market := range ja.Countries {
		if market["code"] == "JP" {
			found = true
			if market["currency"] != "JPY" || market["decimals"] != 0 || market["label"] != i18n.T("ja", "country.JP") || market["default"] != country.Default {
				t.Fatalf("unexpected market metadata: %+v", market)
			}
		}
	}
	if !found || ja.Sample == nil || ja.Sample.Country != "JP" || ja.Sample.Dishes != 21 || ja.Sample.Cost <= 0 || ja.Sample.Cost != math.Round(ja.Sample.Cost) {
		t.Fatal("no Japanese market or sample")
	}
	for _, lang := range i18n.Langs {
		meta := c.Meta(lang, country, "JP")
		want := i18n.T(lang, "store.jp_average")
		store := meta.Stores[len(meta.Stores)-1]
		if want == "store.jp_average" || store.Name != want || store.Note != i18n.T(lang, "price.estimate") || meta.Sample.Store != want || meta.Sample.Cost != ja.Sample.Cost {
			t.Errorf("%s: sample cost ¥%v or shop mismatch: %+v", lang, meta.Sample.Cost, store)
		}
	}
	if ja.Sample.Store != i18n.T("ja", "store.jp_average") || cat.Stores[st.Code].Name != "" {
		t.Fatal("translation mutated another locale or the catalog")
	}
}
