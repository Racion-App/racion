package seed

import (
	"encoding/json"
	"maps"
	"testing"

	"racion/internal/i18n"
	"racion/internal/planner"
)

func TestEmbeddedIngredientNames(t *testing.T) {
	translations, err := loadMap[ingredientI18n]("ingredients_i18n.json")
	if err != nil {
		t.Fatal(err)
	}
	for id, tr := range translations {
		if _, _, err := tr.namesAndPrices(); err != nil {
			t.Fatalf("%s: %v", id, err)
		}
	}
	names, _, err := translations["grape_juice"].namesAndPrices()
	if err != nil {
		t.Fatal(err)
	}
	ing := planner.Ingredient{Name: "Виноградный сок", Names: names}
	for lang, want := range map[i18n.Lang]string{
		"ru": "Виноградный сок", "en": "Grape juice", "de": "Traubensaft",
		"it": "Succo d’uva", "ja": "グレープジュース", "kk": "Жүзім шырыны",
	} {
		if got := ing.LocalName(lang); got != want {
			t.Errorf("grape_juice %s: got %q, want %q", lang, got, want)
		}
	}
}

func TestIngredientNamesAndPrices(t *testing.T) {
	var tr ingredientI18n
	if err := json.Unmarshal([]byte(`{
		"ru":"Другое название", "en":" Apple ", "de":"Apfel", "it":"Mela", "ja":"りんご",
		"es":"", "fr":"  ", "kk":null, "unknown":"ignored", "metadata":{"source":"test"},
		"prices":{"DE":1.25, "KZ":750, "US":2}
	}`), &tr); err != nil {
		t.Fatal(err)
	}
	names, prices, err := tr.namesAndPrices()
	if err != nil {
		t.Fatal(err)
	}
	if !maps.Equal(names, map[string]string{"en": "Apple", "de": "Apfel", "it": "Mela", "ja": "りんご"}) {
		t.Errorf("unexpected names: %v", names)
	}
	if !maps.Equal(prices, map[string]float64{"DE": 1.25, "KZ": 750, "US": 2}) {
		t.Errorf("unexpected prices: %v", prices)
	}
}

func TestIngredientMissingTranslations(t *testing.T) {
	for _, tr := range []ingredientI18n{nil, {}, {"prices": json.RawMessage("null")}} {
		names, prices, err := tr.namesAndPrices()
		if err != nil || names == nil || prices == nil || len(names) != 0 || len(prices) != 0 {
			t.Errorf("expected empty JSON objects for %v, got %v, %v, %v", tr, names, prices, err)
		}
	}
}

func TestIngredientInvalidTranslationFields(t *testing.T) {
	for _, tr := range []ingredientI18n{
		{"it": json.RawMessage("42")},
		{"prices": json.RawMessage(`{"DE":"invalid"}`)},
	} {
		if _, _, err := tr.namesAndPrices(); err == nil {
			t.Errorf("expected error for %s", tr)
		}
	}
}
