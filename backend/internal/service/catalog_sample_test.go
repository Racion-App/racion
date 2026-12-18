package service

import (
	"encoding/json"
	"strings"
	"testing"

	"racion/internal/i18n"
	"racion/internal/planner"
)

func sampleCatalog() *planner.Catalog {
	cat := testCatalog()
	cat.StoreList = []planner.Store{
		{Country: "RU", Code: "regional", Name: "Региональная сеть", PriceIndex: 1, Regions: []string{"77"}},
		{Country: "RU", Code: "national", Name: "Сетевая", PriceIndex: 1},
		{Country: "US", Code: "us", Name: "Market", PriceIndex: 1},
	}
	for _, store := range cat.StoreList {
		cat.Stores[store.Code] = store
	}
	for _, r := range []planner.Recipe{
		{ID: "omelet", Slot: "breakfast", Title: "Омлет", I18n: map[string]planner.RecipeText{"en": {Title: "Omelet"}}},
		{ID: "soup", Slot: "lunch", Title: "Суп", I18n: map[string]planner.RecipeText{"en": {Title: "Soup"}}},
		{ID: "chicken", Slot: "dinner", Title: "Курица", I18n: map[string]planner.RecipeText{"en": {Title: "Chicken"}}, Tags: []string{"needs_side"}},
		{ID: "potatoes", Slot: "dinner", Title: "Картофель", I18n: map[string]planner.RecipeText{"en": {Title: "Potatoes"}}, Tags: []string{"side"}},
	} {
		r.Image = "/images/recipes/" + r.ID + ".webp"
		r.TimeMin = 15
		r.Ingredients = []planner.RecipeIngredient{{IngredientID: "chicken_breast", Amount: 300}}
		if planner.IsSide(r) {
			r.TimeMin = 20
			r.Ingredients = []planner.RecipeIngredient{{IngredientID: "potato", Amount: 250}}
		}
		cat.RecipeByID[r.ID] = r
		cat.Recipes = append(cat.Recipes, r)
	}
	return cat
}

func TestCatalogSampleWeek(t *testing.T) {
	cat := sampleCatalog()
	c := &Catalog{catalog: planner.NewCatalogRef(cat)}
	country := planner.CountryOf("RU")
	ru := c.Sample(country, i18n.RU)
	if ru == nil || ru.Country != "RU" || ru.Store != "Сетевая" || ru.Items != 2 || ru.Cost <= 0 || ru.Dishes != 21 || len(ru.Days) != 7 {
		t.Fatalf("unexpected sample: %+v", ru)
	}

	// После первой сборки других рецептов для повторного планирования нет.
	// Переводы читаются из RecipeByID для уже выбранных блюд.
	cat.Recipes = nil
	en := c.Sample(country, i18n.EN)
	if en == nil || len(en.Days) != 7 || en.Dishes != ru.Dishes || en.Cost != ru.Cost || en.Items != ru.Items {
		t.Fatalf("sample changed on locale switch: %+v", en)
	}
	if c.Sample(country, i18n.RU) != ru || c.Sample(country, i18n.EN) != en || c.Sample(country, "../") != ru {
		t.Fatal("locale cache miss or invalid locale fallback")
	}
	for i, day := range ru.Days {
		translated := en.Days[i]
		if day.Label != planner.DayLabel(i18n.RU, i) || translated.Label != planner.DayLabel(i18n.EN, i) || len(day.Dishes) != 3 || len(translated.Dishes) != 3 {
			t.Fatalf("day %d: %+v / %+v", i, day, translated)
		}
		for j, slot := range []string{"breakfast", "lunch", "dinner"} {
			a, b := day.Dishes[j], translated.Dishes[j]
			if a.ID == "" || a.ID != b.ID || a.Slot != slot || b.Slot != slot || a.Minutes != b.Minutes || a.Kcal <= 0 || a.Kcal != b.Kcal {
				t.Fatalf("different dish: %+v / %+v", a, b)
			}
			if a.Image != "/images/recipes/"+a.ID+".webp" || b.Image != a.Image || a.Href != "/recipe/"+a.ID || b.Href != "/en"+a.Href {
				t.Fatalf("dish URLs: %+v / %+v", a, b)
			}
			if slot == "dinner" && (a.ID != "chicken" || a.Title != "Курица + Картофель" || b.Title != "Chicken + Potatoes" || a.Minutes != 25) {
				t.Fatalf("dish with side: %+v / %+v", a, b)
			}
		}
	}
}

func TestCatalogSampleCountriesAndRefresh(t *testing.T) {
	c := &Catalog{catalog: planner.NewCatalogRef(sampleCatalog())}
	ru, us := planner.CountryOf("RU"), planner.CountryOf("US")
	before := c.Sample(ru, i18n.EN)
	other := c.Sample(us, i18n.EN)
	if before == nil || other == nil || other.Country != "US" || other.Store != "Market" || c.Sample(ru, i18n.EN) != before {
		t.Fatal("samples should be cached independently per country")
	}
	if c.Sample(planner.CountryOf("DE"), i18n.DE) != nil {
		t.Fatal("country without a store should have no sample")
	}
	c.catalog.Store(testCatalog())
	if c.Sample(ru, i18n.EN) != nil {
		t.Fatal("obsolete sample returned after stores disappeared")
	}
	next := sampleCatalog()
	next.StoreList[1].Name = "Другой магазин"
	c.catalog.Store(next)
	if after := c.Sample(ru, i18n.EN); after == nil || after.Store != "Другой магазин" || before.Store != "Сетевая" {
		t.Fatal("catalog refresh did not replace the sample")
	}
}

func TestCatalogSampleParallelLocales(t *testing.T) {
	c := &Catalog{catalog: planner.NewCatalogRef(sampleCatalog())}
	country := planner.CountryOf("RU")
	for _, lang := range i18n.Langs {
		t.Run(string(lang), func(t *testing.T) {
			t.Parallel()
			s := c.Sample(country, lang)
			if s == nil || len(s.Days) != 7 || s.Days[0].Label != planner.DayLabel(lang, 0) || len(s.Days[0].Dishes) != 3 {
				t.Fatal("incomplete or incorrectly localized sample")
			}
			path := "/recipe/omelet"
			if lang != i18n.RU {
				path = "/" + string(lang) + path
			}
			if s.Days[0].Dishes[0].Href != path || c.Sample(country, lang) != s {
				t.Fatal("wrong recipe link or uncached locale")
			}
		})
	}
}

func TestCatalogSampleDish(t *testing.T) {
	cat := sampleCatalog()
	d := planner.Dish{RecipeID: "chicken", Slot: "dinner", TimeMin: 25, Kcal: 532, Side: &planner.Side{RecipeID: "potatoes", TimeMin: 20, Kcal: 193}}
	got := sampleDish(cat, i18n.DE, d)
	if got.Title != "Chicken + Potatoes" || got.Minutes != 25 || got.Kcal != 532 || got.Href != "/de/recipe/chicken" {
		t.Fatalf("translation fallback or totals including side: %+v", got)
	}
	r := cat.RecipeByID[d.RecipeID]
	r.Image = "/media/recipe/old.webp"
	cat.RecipeByID[r.ID] = r
	if sampleDish(cat, i18n.RU, d).Image != r.Image {
		t.Fatal("local uploaded photo missing")
	}
	for _, src := range []string{"", "https://example.com/image.jpg", "//example.com/image.jpg", "/images/../bad.webp", "/media/recipe/%2e%2e/bad.webp"} {
		r.Image = src
		cat.RecipeByID[r.ID] = r
		if sampleDish(cat, i18n.RU, d).Image != "" {
			t.Fatalf("unexpected image: %q", src)
		}
	}
	delete(cat.RecipeByID, r.ID)
	d.Title = "Курица"
	data, err := json.Marshal(sampleDish(cat, i18n.RU, d))
	if err != nil || strings.Contains(string(data), "href") || strings.Contains(string(data), "image") || !strings.Contains(string(data), "Курица + Картофель") {
		t.Fatalf("missing recipe fallback: %s (%v)", data, err)
	}
}
