package planner

import (
	"bytes"
	"encoding/json"
	"math"
	"reflect"
	"slices"
	"testing"
)

func TestTasteMemoryFamilyMeals(t *testing.T) {
	c := dinnerTestCatalog()
	p := c.Normalize(Params{
		Members: []Member{{Slots: []string{"breakfast"}}, {Slots: []string{"lunch", "dinner"}}},
		Kids:    []Child{{AgeMonths: 108, Feeding: FeedShared, Away: AwaySchoolBoth}},
		TasteMemory: []TasteSignal{
			{RecipeID: "ordinary", Replaced: 2},
			{RecipeID: "ge_tabaka", Member: 1, Favorite: true},
			{RecipeID: "tofu_stirfry", Member: 2, Cooked: 2},
			{RecipeID: "tofu_stirfry", Member: 9, Replaced: 2},
			{RecipeID: "lasagna_home", Member: 9, Favorite: true},
		},
	})
	b := p.mealTaste(0, "breakfast")
	l := p.mealTaste(0, "lunch")
	w := p.mealTaste(5, "lunch")
	if !b.favorite("ge_tabaka") || l.favorite("ge_tabaka") || l.favorite("lasagna_home") || !w.favorite("lasagna_home") {
		t.Fatal("preferences from absent family members", b, l, w)
	}
	if b.bonus(c.RecipeByID["ge_chashushuli_pork"]) <= 0 || l.bonus(c.RecipeByID["ge_chashushuli_pork"]) != 0 {
		t.Fatal("learned cuisine did not follow breakfast attendance")
	}
	if l.bonus(c.RecipeByID["tofu_stirfry"]) <= 0 || w.bonus(c.RecipeByID["tofu_stirfry"]) != 0 {
		t.Fatal("opposite preferences should balance at weekend lunch")
	}
	for _, meal := range []mealTaste{b, l, w} {
		if meal.bonus(c.RecipeByID["ordinary"]) >= 0 {
			t.Fatal("missed family signal")
		}
	}
}

func TestTasteMemoryLimitsAndCuisineOrder(t *testing.T) {
	c := NewCatalog()
	for id, styles := range map[string][]string{
		"a": {"asia", "japan"}, "b": {"europe", "italy"}, "c": {"georgia"}, "d": {"home"},
		"x": {"china"}, "z": {"germany"}, "h": {"france"},
	} {
		c.RecipeByID[id] = Recipe{ID: id, cuisines: styles, Hidden: id == "h"}
	}
	history := []TasteSignal{
		{RecipeID: "a", Member: 8, Favorite: true}, {RecipeID: "b", Cooked: math.MaxInt},
		{RecipeID: "b", Cooked: math.MaxInt}, {RecipeID: "c", Member: 16, Cooked: 2},
		{RecipeID: "d", Cooked: 1}, {RecipeID: "x", Replaced: 1}, {RecipeID: "z", Replaced: math.MaxInt},
		{RecipeID: "x", Member: -1, Favorite: true}, {RecipeID: "x", Member: 17, Favorite: true},
		{RecipeID: "x", Member: 1, Cooked: -1, Favorite: true}, {RecipeID: "h", Favorite: true},
		{RecipeID: "missing", Favorite: true},
	}
	if got := c.TopTasteCuisines(history, 0); !slices.Equal(got, []string{"japan", "italy", "georgia"}) {
		t.Fatal("wrong top, duplicate region, or bad record", got)
	}
	if got := c.TopTasteCuisines(history, 16); !slices.Equal(got, []string{"georgia"}) {
		t.Fatal("missing individual cuisine", got)
	}
	if got := c.TopTasteCuisines(append(make([]TasteSignal, MaxTasteSignals), history...), 0); len(got) > 0 {
		t.Fatal("read beyond memory limit")
	}
	m := c.Normalize(Params{TasteMemory: history}).mealTaste(0, "dinner")
	if m.bonus(c.RecipeByID["x"]) != 0 || m.bonus(c.RecipeByID["z"]) != -1.1 || m.bonus(c.RecipeByID["b"]) != .7 {
		t.Fatal("single swap or excess counters affected scores", m)
	}
}

func TestTasteMemorySelectionAndPrivacy(t *testing.T) {
	c := dinnerTestCatalog()
	c.Recipes = c.Recipes[:2] // два равнозначных ужина
	p := baseParams()
	p.Slots, p.Kids, p.BudgetValue = []string{"dinner"}, nil, 0
	base := c.Build(p)
	first, other := base.Days[0].Dishes[0].RecipeID, c.Recipes[0].ID
	if other == first {
		other = c.Recipes[1].ID
	}
	p.TasteMemory = []TasteSignal{{RecipeID: first, Replaced: 1}}
	if !reflect.DeepEqual(c.Build(p).Days, base.Days) {
		t.Fatal("single replacement changed a week")
	}
	for _, s := range []TasteSignal{{RecipeID: other, Favorite: true}, {RecipeID: first, Replaced: 4}} {
		p.TasteMemory = []TasteSignal{s}
		week := c.Build(p)
		if week.Days[0].Dishes[0].RecipeID != other || !reflect.DeepEqual(week.Days, c.Build(p).Days) {
			t.Fatal("memory not applied or not deterministic", s)
		}
		raw, err := json.Marshal(week)
		if err != nil || bytes.Contains(raw, []byte("tasteMemory")) || week.Params.taste != nil || week.Days[0].Dishes[0].WhyCode.Favorite {
			t.Fatal("memory leaked to a shared plan", err)
		}
	}
}

func TestTasteMemoryRespectsRestrictions(t *testing.T) {
	c := dinnerTestCatalog()
	p := baseParams()
	p.Slots = []string{"dinner"}
	p.Kids = []Child{{AgeMonths: 108, Feeding: FeedShared, Allergens: []string{"nuts"}}}
	p.ExcludeRecipes = []string{"ge_tabaka"}
	p.DinnerPrefs = []DinnerPref{{"family", "georgia", "only"}}
	p.TasteMemory = []TasteSignal{
		{RecipeID: "ge_chicken_walnut_sauce_bazhe", Favorite: true},
		{RecipeID: "ge_tabaka", Favorite: true},
		{RecipeID: "tofu_stirfry", Member: 1, Favorite: true},
		{RecipeID: "ge_chashushuli_pork", Replaced: 4},
	}
	for _, d := range c.Build(p).Days {
		if len(d.Dishes) != 1 || d.Dishes[0].RecipeID != "ge_chashushuli_pork" {
			t.Fatal("only allowed dinner must remain available", d)
		}
	}
}

func TestTasteMemoryAccountFavorites(t *testing.T) {
	c := dinnerTestCatalog()
	p := baseParams()
	p.Favorites = []string{"ge_tabaka"}
	if got := c.TopTasteCuisines(nil, 0, p.Favorites...); !slices.Equal(got, []string{"georgia"}) {
		t.Fatal("account favorites missing in profile", got)
	}
	if got := c.TopTasteCuisines(nil, 1, p.Favorites...); len(got) > 0 {
		t.Fatal("family favorite attributed to one eater", got)
	}
	if c.Normalize(p).mealTaste(0, "dinner").bonus(c.RecipeByID["ge_chashushuli_pork"]) <= 0 {
		t.Fatal("account favorite did not influence related dishes")
	}
	before := c.Build(p)
	p.TasteMemory = []TasteSignal{{RecipeID: "ge_tabaka", Favorite: true}, {RecipeID: "ge_tabaka", Member: 2, Favorite: true}}
	if !reflect.DeepEqual(before.Days, c.Build(p).Days) {
		t.Fatal("duplicate account and device favorites changed the plan")
	}
	c.RecipeByID["fr"] = Recipe{ID: "fr", cuisines: []string{"france"}}
	p.TasteMemory = append(p.TasteMemory, TasteSignal{RecipeID: "fr", Favorite: true, Cooked: 2})
	if got := c.TopTasteCuisines(p.TasteMemory, 0, p.Favorites...); !slices.Equal(got, []string{"france", "georgia"}) {
		t.Fatal("repeated favorites must not inflate cuisine score", got)
	}
}

func TestTasteMemoryRepeatedSwap(t *testing.T) {
	c := dinnerTestCatalog()
	r := c.RecipeByID["ge_tabaka"]
	r.ID = "other"
	r.cuisines = []string{"georgia"}
	c.Recipes = append(c.Recipes, r)
	c.RecipeByID[r.ID] = r
	p := baseParams()
	p.Slots = []string{"dinner"}
	p.Kids = []Child{{AgeMonths: 108, Feeding: FeedShared, Allergens: []string{"nuts"}}}
	p.DinnerPrefs = []DinnerPref{{"family", "georgia", "only"}}
	p.Favorites = []string{"ge_chicken_walnut_sauce_bazhe"}
	week := c.Build(p)
	seen := map[string]bool{}
	for i := 0; i < 2; i++ {
		id := week.Days[0].Dishes[0].RecipeID
		seen[id] = true
		p.TasteMemory = append(p.TasteMemory, TasteSignal{RecipeID: id, Favorite: true})
		week.Params.TasteMemory = p.TasteMemory
		options, err := c.SwapOptions(week, 0, "dinner", "all", "", 0)
		if err != nil || len(options.Items) != 2-i {
			t.Fatalf("swap %d, choices: %v, %v", i, options, err)
		}
		for _, opt := range options.Items {
			if seen[opt.Dish.RecipeID] || opt.Dish.RecipeID == "ge_chicken_walnut_sauce_bazhe" || !slices.Contains(opt.Dish.DinnerStyles, "georgia") {
				t.Fatal("suggested rejected, unsafe or incompatible favorite", opt)
			}
		}
		if _, err := c.SwapTo(week, 0, "dinner", "ge_chicken_walnut_sauce_bazhe"); err == nil {
			t.Fatal("allowed incompatible favorite")
		}
		if i == 0 {
			week, err = c.SwapTo(week, 0, "dinner", options.Items[0].Dish.RecipeID)
		} else {
			week, err = c.Swap(week, 0, "dinner")
		}
		if err != nil || seen[week.Days[0].Dishes[0].RecipeID] || week.Params.taste != nil || week.Params.TasteMemory != nil {
			t.Fatal("unexpected swap or retained memory", i, err)
		}
	}
}
