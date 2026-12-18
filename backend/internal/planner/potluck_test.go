package planner

import (
	"math"
	"reflect"
	"testing"

	"racion/internal/i18n"
)

func potluckTestRecipes() *Catalog {
	c := NewCatalog()
	c.Ingredients["egg"] = Ingredient{ID: "egg", Name: "Яйца", Unit: "pcs", Pack: 10, Names: map[string]string{"en": "Eggs"}}
	c.Ingredients["carrot"] = Ingredient{ID: "carrot", Name: "Морковь", Unit: "g", Loose: true, Pack: 1000, Names: map[string]string{"en": "Carrots"}}
	c.Ingredients["salt"] = Ingredient{ID: "salt", Name: "Соль", Unit: "g", Pantry: true, Pack: 500}
	c.RecipeByID["salad"] = Recipe{
		ID: "salad", Title: "Салат", Image: "/salad.webp", I18n: map[string]RecipeText{"en": {Title: "Salad"}},
		Ingredients: []RecipeIngredient{{"egg", 1}, {"carrot", 125}, {"salt", .5}},
	}
	c.RecipeByID["omelet"] = Recipe{
		ID: "omelet", Title: "Омлет", Batch: true, I18n: map[string]RecipeText{"en": {Title: "Omelet"}},
		Ingredients: []RecipeIngredient{{"egg", 2}},
	}
	return c
}

func TestPotluckAddRecipes(t *testing.T) {
	c := potluckTestRecipes()
	p := Plan{Occasion: &OccasionInfo{Guests: 8}, Days: []Day{{Dishes: []Dish{{RecipeID: "omelet", Title: "Omelet", Servings: 3}}}}}
	menu, ok := c.PotluckMenu(p, i18n.EN)
	if !ok || menu.Lang != i18n.EN {
		t.Fatal("original language missing")
	}
	before := menu
	if !c.AddPotluckRecipes(&menu, []PotluckRecipe{{"salad", 3}}, i18n.RU) {
		t.Fatal("public recipe rejected")
	}
	if len(menu.Dishes) != 2 || !reflect.DeepEqual(menu.Dishes[0], before.Dishes[0]) || menu.Guests != 8 {
		t.Fatal("changed the original menu")
	}
	if len(before.Ingredients) != 1 || c.RecipeByID["salad"].Ingredients[1].Amount != 125 {
		t.Fatal("addition changed another menu or the catalog")
	}
	d := menu.Dishes[1]
	if d.RecipeID != "salad" || d.Title != "Salad" || d.Servings != 3 || d.Image != "/salad.webp" || d.Custom {
		t.Fatal(d)
	}
	if !reflect.DeepEqual(d.Parts, []RecipeIngredient{{"egg", 3}, {"carrot", 375}, {"salt", 1.5}}) {
		t.Fatal(d.Parts)
	}
	want := []PotluckPurchase{
		{ID: "carrot", Name: "Carrots", Unit: "g", Amount: 400},
		{ID: "egg", Name: "Eggs", Unit: "pcs", Amount: 10},
		{ID: "salt", Name: "Соль", Unit: "g", Amount: 1.5, Pantry: true},
	}
	if got := menu.Shopping([]int{0, 1}); !reflect.DeepEqual(got, want) {
		t.Fatal(got)
	}
}

func TestPotluckAddRecipesLimitsAndLegacyMenu(t *testing.T) {
	c := potluckTestRecipes()
	menu := PotluckMenu{Guests: 12, Dishes: make([]PotluckDish, 58)}
	add := []PotluckRecipe{{"salad", 1}, {"omelet", 40}}
	over := PotluckMenu{Dishes: make([]PotluckDish, 59)}
	if c.AddPotluckRecipes(&over, add, i18n.RU) || len(over.Dishes) != 59 {
		t.Fatal("more than 60 dishes")
	}
	if !c.AddPotluckRecipes(&menu, add, i18n.RU) || menu.Lang != i18n.RU || len(menu.Dishes) != 60 {
		t.Fatal("expected 60 dishes on the legacy menu")
	}
	if menu.Dishes[58].Title != "Салат" || menu.Dishes[59].Parts[0].Amount != 80 || menu.Ingredients["egg"].Name != "Яйца" {
		t.Fatal("bad language or servings", menu.Dishes[58:])
	}
	menu.Dishes = menu.Dishes[:59]
	if !c.AddPotluckRecipes(&menu, []PotluckRecipe{{"omelet", 1}}, i18n.EN) || menu.Dishes[59].Title != "Омлет" {
		t.Fatal("different language after opening the same menu")
	}
}

func TestPotluckAddRecipesAtomicFailure(t *testing.T) {
	c := potluckTestRecipes()
	for _, id := range []string{"hidden", "own", "u_old", "empty", "unknownPart", "zero", "nan"} {
		r := c.RecipeByID["salad"]
		r.ID = id
		switch id {
		case "hidden":
			r.Hidden = true
		case "own":
			r.Own, r.Public = true, true
		case "empty":
			r.Ingredients = nil
		case "unknownPart":
			r.Ingredients = []RecipeIngredient{{"carrot", 20}, {"unknown", 1}}
		case "zero":
			r.Ingredients = []RecipeIngredient{{"egg", 0}}
		case "nan":
			r.Ingredients = []RecipeIngredient{{"egg", math.NaN()}}
		}
		c.RecipeByID[id] = r
	}
	original := []PotluckDish{{RecipeID: "omelet"}, {Title: "unchanged"}}
	ingredients := map[string]PotluckIngredient{"egg": {Name: "Яйца", Unit: "pcs", Step: 10}}
	menu := PotluckMenu{Guests: 8, Dishes: original[:1], Ingredients: ingredients}
	if c.AddPotluckRecipes(&menu, nil, i18n.RU) || c.AddPotluckRecipes(nil, []PotluckRecipe{{"salad", 1}}, i18n.RU) {
		t.Fatal("accepted empty selection or missing menu")
	}
	for _, bad := range []PotluckRecipe{
		{"", 1}, {"missing", 1}, {"hidden", 1}, {"own", 1}, {"u_old", 1}, {"empty", 1},
		{"unknownPart", 1}, {"zero", 1}, {"nan", 1}, {"omelet", 1}, {"salad", 1},
	} {
		if c.AddPotluckRecipes(&menu, []PotluckRecipe{{"salad", 4}, bad}, i18n.EN) {
			t.Fatal("accepted", bad)
		}
		if menu.Lang != "" || len(menu.Ingredients) != 1 || len(ingredients) != 1 || len(menu.Dishes) != 1 || original[1].Title != "unchanged" {
			t.Fatal("partially added dishes or mutated a shared map or slice", bad)
		}
	}
	for _, servings := range []int{-1, 0, 41} {
		if c.AddPotluckRecipes(&menu, []PotluckRecipe{{"salad", servings}}, i18n.RU) {
			t.Fatal("accepted servings", servings)
		}
	}
}

func TestPotluckShoppingAggregatesBeforeRounding(t *testing.T) {
	menu := PotluckMenu{
		Ingredients: map[string]PotluckIngredient{
			"egg":    {Name: "Яйца", Step: 10, Unit: "pcs"},
			"potato": {Name: "Картофель", Step: 100, Unit: "g"},
			"salt":   {Name: "Соль", Step: 1000, Unit: "g", Pantry: true},
		},
		Dishes: []PotluckDish{
			{Parts: []RecipeIngredient{{"egg", 3}, {"potato", 125}, {"salt", 0.5}}},
			{Parts: []RecipeIngredient{{"egg", 4}, {"potato", 110}}},
			{Title: "Лёд", Custom: true},
		},
	}
	if len(menu.Shopping(nil)) != 0 {
		t.Fatal("unassigned participant received groceries")
	}
	items := menu.Shopping([]int{0, 1, 2})
	if len(items) != 4 || !items[3].Pantry || items[3].Amount != 0.5 {
		t.Fatal(items)
	}
	want := map[string]float64{"egg": 10, "potato": 300, "salt": 0.5, "custom:Лёд": 0}
	for _, item := range items {
		v, ok := want[item.ID]
		if !ok || item.Amount != v {
			t.Fatal(item)
		}
		delete(want, item.ID)
	}
}

func TestPotluckOnlyPartyDay(t *testing.T) {
	c := testCatalog(t)
	course := []OccasionCourse{{Key: "salads", Base: 2, Pool: []string{"olivier", "crab_salad"}}}
	p := Params{Lang: "ru", Country: "RU", Equipment: []string{"stove"}, NewYear: &NewYearOptions{January: [3]int{4}, TableWine: true}}
	plan, err := c.BuildOccasionWithSeed(Occasion{ID: "newyear", Courses: course, January: [][]OccasionCourse{course}}, p, 8, 8)
	if err != nil {
		t.Fatal(err)
	}
	menu, ok := c.PotluckMenu(plan, "ru")
	if !ok || len(plan.Days) < 2 || len(menu.Dishes) != len(plan.Days[0].Dishes)+3 {
		t.Fatalf("expected the first day and three extras, got %d dishes", len(menu.Dishes))
	}
	for i, d := range plan.Days[0].Dishes {
		if menu.Dishes[i].Servings != d.Servings || menu.Dishes[i].RecipeID != d.RecipeID {
			t.Fatal(d)
		}
	}
	fruit := menu.Shopping([]int{len(plan.Days[0].Dishes)})
	if len(fruit) != 1 || fruit[0].ID != "mandarin" || fruit[0].Amount != 1600 {
		t.Fatal(fruit)
	}
	plan.Occasion = nil
	if _, ok = c.PotluckMenu(plan, "ru"); ok {
		t.Fatal("weekly plan exposed")
	}
}
