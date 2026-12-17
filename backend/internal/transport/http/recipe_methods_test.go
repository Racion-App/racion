package http

import (
	"fmt"
	"net/url"
	"slices"
	"strings"
	"testing"

	"racion/internal/i18n"
	"racion/internal/planner"
)

func TestMethodMembership(t *testing.T) {
	shelves := map[string]recipeShelf{}
	equipment := map[string]bool{}
	for _, g := range recipeShelves {
		if g.Section == "method" {
			shelves[g.Slug] = g
			equipment[g.Equipment] = true
		}
	}
	for _, eq := range planner.EquipmentOrder {
		if !equipment[eq] {
			t.Errorf("no category for %s", eq)
		}
	}
	cat := planner.NewCatalog()
	af := shelves["airfryer"]
	cat.Recipes = []planner.Recipe{
		{ID: "mix", Equipment: []string{"oven", "airfryer"}},
		{ID: "oven", Equipment: []string{"oven"}},
		{ID: "new", Equipment: []string{"airfryer"}},
		{ID: "pan", Equipment: []string{"stove"}, Steps: []string{"Разогрейте сковороду."}},
		{ID: "soup", Equipment: []string{"stove"}, Steps: []string{"Вскипятите воду в кастрюле."}},
		{ID: "salad"},
		{ID: "draft", Hidden: true},
		{ID: "private", Own: true},
		{ID: "drink", Slot: "cocktail"},
		{ID: "pickles", Jar: 1},
	}
	for slug, want := range map[string][]string{
		"airfryer": {"new", "mix"}, "oven": {"oven", "mix"}, "stove": {"pan", "soup"}, "pan": {"pan"}, "nocook": {"salad"},
	} {
		g := shelves[slug]
		if got := g.members(cat); !slices.Equal(got, want) || !g.available(cat) {
			t.Errorf("%s members %v, want %v", slug, got, want)
		}
	}
	cat.Recipes = append(cat.Recipes, planner.Recipe{ID: af.CoverID, Equipment: []string{"airfryer"}})
	if got := af.members(cat); !slices.Equal(got, []string{af.CoverID, "new", "mix"}) {
		t.Errorf("cover order %v", got)
	}
}

func TestMethodResults(t *testing.T) {
	cat := planner.NewCatalog()
	cat.Ingredients["food"] = planner.Ingredient{ID: "food", Unit: "g", Kcal: 100, Pack: 100}
	for i := 51; i > 0; i-- {
		r := planner.Recipe{ID: fmt.Sprint(i), Title: "Блюдо", TimeMin: i, Equipment: []string{"oven"}, Slot: "dinner",
			Ingredients: []planner.RecipeIngredient{{IngredientID: "food", Amount: 100}}}
		if i%2 == 0 {
			r.Slot = "lunch"
		}
		cat.Recipes = append(cat.Recipes, r)
		cat.RecipeByID[r.ID] = r
	}
	s := &Server{catalog: cat}
	g := recipeShelf{Section: "method", Slug: "oven", Equipment: "oven"}
	ids := g.members(cat)
	pl := pageLocale{L: i18n.RU, Country: planner.CountryOf("RU")}
	get := func(query string) (*shelfResult, bool) {
		q, err := url.ParseQuery(query)
		if err != nil {
			t.Fatal(err)
		}
		return s.shelfResults(g, ids, pl, q)
	}
	m, ok := get("page=2&order=time")
	if !ok || m.Total != 51 || m.Found != 51 || m.Pages != 3 || m.Start != 25 || m.End != 48 || len(m.Cards) != 24 || m.Cards[0].TimeMin != 25 {
		t.Fatal("expected global time sort before pagination")
	}
	for _, link := range append(m.Meals, m.Sorts...) {
		if strings.Contains(link.Href, "page=") {
			t.Error("filter retained page", link.Href)
		}
	}
	m, ok = get("page=2&order=time&slot=lunch")
	if !ok || m.Total != 51 || m.Found != 25 || len(m.Cards) != 1 || m.Cards[0].TimeMin != 50 {
		t.Fatal("expected the last of 25 lunch recipes")
	}
	if !slices.ContainsFunc(m.Meals, func(link shelfFilter) bool {
		return link.Active && link.Label == "Обед" && link.Count == 25
	}) {
		t.Errorf("meal totals must be calculated before paging: %+v", m.Meals)
	}
	for _, query := range []string{"page=0", "page=4", "page=3&slot=lunch", "order=other", "slot=other"} {
		if _, ok := get(query); ok {
			t.Errorf("accepted %s", query)
		}
	}
}

func TestFullShelfResults(t *testing.T) {
	cat := planner.NewCatalog()
	cat.SetPriceBook(&planner.PriceBook{})
	cat.Ingredients["food"] = planner.Ingredient{ID: "food", Kcal: 100, Unit: "g", Pack: 100, Price: 100, Protein: 20}
	for i := 60; i > 0; i-- {
		r := planner.Recipe{ID: fmt.Sprint(i), Slot: "dinner", TimeMin: i, Ingredients: []planner.RecipeIngredient{{IngredientID: "food", Amount: float64(250 + i)}}}
		cat.Recipes = append(cat.Recipes, r)
		cat.RecipeByID[r.ID] = r
	}
	s := &Server{catalog: cat}
	pl := pageLocale{L: i18n.RU, Country: planner.CountryOf("RU")}
	get := func(g recipeShelf, q string) *shelfResult {
		v, _ := url.ParseQuery(q)
		m, ok := s.shelfResults(g, g.members(cat), pl, v)
		if !ok {
			t.Fatalf("invalid result %s", q)
		}
		return m
	}
	m := get(budgetShelf, "limit=550&servings=2&order=cost&slot=dinner&page=2")
	if m.Total != 60 || m.Found != 25 || len(m.Cards) != 1 || m.Cards[0].ID != "25" || m.Cards[0].Money != formatMoney(pl.Country, 550) {
		t.Fatalf("wrong page %+v", m)
	}
	if m.Options.href("/recipes/budget") != "/recipes/budget?limit=550&order=cost&page=2&servings=2&slot=dinner" {
		t.Error("pager lost filters")
	}
	empty := get(budgetShelf, "limit=1&servings=2")
	if empty.Found != 0 || empty.Minimum != formatMoney(pl.Country, 502) {
		t.Error("wrong budget minimum", empty.Minimum)
	}
	g := recipeShelf{Section: "calories", Slug: "dinner-300", Target: 300}
	m = get(g, "order=protein&page=2")
	if m.Found != 60 || len(m.Cards) != 24 || m.MinKcal != 251 || m.MaxKcal != 310 || m.Cards[0].ProteinGrams != 57 {
		t.Errorf("wrong protein order %+v", m.Cards[0])
	}
	for _, q := range []string{"servings=13", "servings=0", "limit=NaN", "limit=-10", "limit=10.305", "order=protein"} {
		v, _ := url.ParseQuery(q)
		if _, ok := parseShelfOptions(budgetShelf, v); ok {
			t.Errorf("accepted %s", q)
		}
	}
	cat.SetPriceBook(nil)
	if unpriced := get(budgetShelf, "limit=2000"); unpriced.Found != 0 || unpriced.Priced {
		t.Error("unknown prices matched limit")
	}
	if get(budgetShelf, "").Found != 60 {
		t.Error("unpriced recipes missing without limit")
	}
}
