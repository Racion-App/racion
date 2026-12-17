package http

import (
	"strings"
	"testing"

	"racion/internal/i18n"
	"racion/internal/planner"
)

func TestProductCalculations(t *testing.T) {
	for _, row := range []struct {
		unit, label string
		base        float64
	}{{"pcs", "1 шт.", 1}, {"ml", "100 мл", 100}, {"g", "100 г", 100}} {
		i := planner.Ingredient{ID: "test", Name: "Тест", Unit: row.unit, Pack: 400, Kcal: 25.5}
		tile := tileFor(i)
		if tile.Basis != row.label || foodBasis(i) != row.base || tile.Kcal != "25,5" {
			t.Errorf("%s: %+v", row.unit, tile)
		}
	}
}

func TestProductIndex(t *testing.T) {
	if len(productNotes) < 60 {
		t.Fatal("missing guides")
	}
	cat := planner.NewCatalog()
	paths := map[string]bool{}
	for id, n := range productNotes {
		url := productPath(id)
		if paths[url] || strings.Contains(url, "_") || len([]rune(n.Pick+n.Use+n.Keep+n.Swap)) < 260 {
			t.Fatal(id)
		}
		paths[url] = true
		cat.Ingredients[id] = planner.Ingredient{ID: id, Name: id, Category: "grains", Unit: "g", Pack: 100, Price: 100}
	}
	for _, id := range []string{"bar_test", "short"} {
		cat.Ingredients[id] = planner.Ingredient{ID: id, Name: id, Category: "grains", Unit: "g", Pack: 100}
	}
	if got := len(productDirectory(cat)); got != len(paths)+1 {
		t.Errorf("got %d products", got)
	}
	count := 0
	productSync(cat, nil, func(path string, lang i18n.Lang, data any) {
		if lang != i18n.RU || (path != "/products" && !paths[path]) {
			t.Fatal("unexpected page " + path)
		}
		count++
	})
	if count != len(paths)+1 {
		t.Fatal(count)
	}
	links := productLinks(cat, "short", "bar_test", "cottage_cheese")
	if len(links) != 1 || links[0].Href != "/products/cottage-cheese" {
		t.Fatalf("links %+v", links)
	}
}

func TestProductDetail(t *testing.T) {
	c := planner.NewCatalog()
	for _, id := range []string{"sour_cream", "yogurt_plain", "chicken_breast"} {
		c.Ingredients[id] = planner.Ingredient{ID: id, Name: id, Unit: "g", Pack: 300}
	}
	for _, id := range []string{"hidden", "private", "cocktail", "wean_example", "pancakes"} {
		r := planner.Recipe{ID: id, Title: id, Image: "x.webp", Hidden: id == "hidden", Own: id == "private", Ingredients: []planner.RecipeIngredient{{IngredientID: "sour_cream", Amount: 10}}}
		if id == "cocktail" {
			r.Slot = "cocktail"
		}
		c.Recipes = append(c.Recipes, r)
		c.RecipeByID[id] = r
	}
	p := productDetail(c, c.Ingredients["sour_cream"])
	if len(p.Swaps) != 1 || p.Swaps[0].Amount != "100 г" || p.Swaps[0].Href != "/products/yogurt-plain" {
		t.Fatalf("swaps %+v", p.Swaps)
	}
	if len(p.Examples.Examples) != 1 || p.Examples.Examples[0].ID != "pancakes" {
		t.Fatalf("unsafe links: %+v", p.Examples)
	}
}
