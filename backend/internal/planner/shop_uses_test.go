package planner

import (
	"bytes"
	"encoding/json"
	"math"
	"slices"
	"testing"

	"racion/internal/i18n"
)

func shopItemByID(t *testing.T, p Plan, id string) ShopItem {
	t.Helper()
	for _, g := range p.Shopping {
		for _, x := range g.Items {
			if x.IngredientID == id {
				return x
			}
		}
	}
	t.Fatalf("missing product %q", id)
	return ShopItem{}
}

func checkShopAmounts(t *testing.T, p Plan) {
	t.Helper()
	for _, g := range p.Shopping {
		for _, x := range g.Items {
			sum := 0.0
			for _, use := range x.Uses {
				if use.Title == "" || use.Day != nil && (*use.Day < 0 || *use.Day >= len(p.Days)) {
					t.Fatalf("%s: invalid use %+v", x.IngredientID, use)
				}
				sum += use.Amount
			}
			// В списке Needed округляется до десятых уже после суммирования.
			if len(x.Uses) == 0 || math.Abs(sum-x.Needed) > 0.05000001 {
				t.Fatalf("%s: uses %g, needed %g", x.IngredientID, sum, x.Needed)
			}
		}
	}
}

func TestShopUsesCooking(t *testing.T) {
	c := testCatalog(t)
	c.RecipeByID["main"] = Recipe{ID: "main", Title: "Блины", Image: "/custom.webp", Own: true,
		I18n: map[string]RecipeText{"en": {Title: "Pancakes"}}, Ingredients: []RecipeIngredient{{"milk", 100}, {"milk", 20}}}
	c.RecipeByID["side"] = Recipe{ID: "side", Title: "Соус", Image: "/sauce.webp",
		I18n: map[string]RecipeText{"en": {Title: "Sauce"}}, Ingredients: []RecipeIngredient{{"milk", 20}}}
	p := Plan{Params: c.Normalize(Params{Adults: 2, Have: []string{"milk"}}), Portions: 2, Days: []Day{
		{Index: 0, Dishes: []Dish{{RecipeID: "main", Slot: "lunch", Portions: 2.25, Batch: true, Side: &Side{RecipeID: "side"}}}},
		{Index: 1, Dishes: []Dish{{RecipeID: "main", Slot: "lunch", Leftover: true, Side: &Side{RecipeID: "side"}}}},
		{Index: 2, Dishes: []Dish{{RecipeID: "main", Slot: "breakfast", Servings: 3}}},
		{Index: 3, Skipped: true, Dishes: []Dish{{RecipeID: "main", Slot: "breakfast"}}},
	}}
	c.finish(&p)
	item := shopItemByID(t, p, "milk")
	if item.Needed != 990 || item.Home == 0 || !slices.Equal(item.UsedIn, []string{"Блины", "Соус"}) || len(item.Uses) != 3 {
		t.Fatalf("unexpected shopping item %+v", item)
	}
	for i, want := range []struct {
		day              int
		id, slot, image  string
		amount, portions float64
	}{
		{0, "main", "lunch", "/custom.webp", 540, 4.5},
		{0, "side", "lunch", "/sauce.webp", 90, 4.5},
		{2, "main", "breakfast", "/custom.webp", 360, 3},
	} {
		u := item.Uses[i]
		if u.Day == nil || *u.Day != want.day || u.RecipeID != want.id || u.Slot != want.slot || u.Image != want.image ||
			u.Amount != want.amount || u.Portions != want.portions || u.Batch != (i < 2) || u.Side != (i == 1) || u.Kid {
			t.Fatalf("use %d: %+v", i, u)
		}
	}
	raw, err := json.Marshal(item.Uses[0])
	if err != nil || !bytes.Contains(raw, []byte(`"day":0`)) {
		t.Fatalf("first day lost in JSON: %s (%v)", raw, err)
	}
	// У сохранённого до обновления плана есть только старое поле usedIn.
	p.Shopping[0].Items[0].Uses = nil
	for _, lang := range []i18n.Lang{i18n.RU, i18n.EN} {
		local := c.Localize(p, lang)
		checkShopAmounts(t, local)
		milk := shopItemByID(t, local, "milk")
		if len(milk.Uses) != 3 || milk.Uses[0].Title != c.RecipeByID["main"].LocalTitle(lang) ||
			milk.Uses[1].Title != c.RecipeByID["side"].LocalTitle(lang) || local.Totals != p.Totals || p.Shopping[0].Items[0].Uses != nil {
			t.Fatalf("localization %s: %+v", lang, milk)
		}
	}
}

func TestShopUsesChildrenAndExtras(t *testing.T) {
	c := testCatalog(t)
	p := baseParams()
	baby := Child{AgeMonths: 4, Feeding: FeedMilk, Formula: true, FormulaBrand: "nan"}
	p.Kids = []Child{baby, baby,
		{AgeMonths: 7, Feeding: FeedWeaning, Introduced: []string{"zucchini", "broccoli", "buckwheat"}},
		{AgeMonths: 24, Feeding: FeedSeparate},
	}
	plan := c.Build(p)
	checkShopAmounts(t, plan)
	formula := shopItemByID(t, plan, "formula_0")
	if len(formula.Uses) != 2 || formula.Uses[0].Day != nil || !formula.Uses[0].Kid || formula.Unit != "g" {
		t.Fatalf("weekly amount %+v", formula)
	}
	if raw, err := json.Marshal(formula.Uses); err != nil || bytes.Contains(raw, []byte(`"day"`)) {
		t.Fatalf("unexpected day in JSON: %s (%v)", raw, err)
	}
	var bedtime, kid, weaning bool
	for _, g := range plan.Shopping {
		for _, x := range g.Items {
			for _, u := range x.Uses {
				if !u.Kid || u.Day == nil {
					continue
				}
				bedtime = bedtime || (x.IngredientID == "kefir" && u.Slot == KidBedtime && u.Amount == bedtimeKefirMl)
				kid = kid || (u.RecipeID != "" && u.Portions > 0 && u.Slot != "")
				weaning = weaning || u.Title == i18n.T(i18n.RU, "weaning.tag")
			}
		}
	}
	if !bedtime || !kid || !weaning {
		t.Fatalf("missing child usage: bedtime=%t dish=%t weaning=%t", bedtime, kid, weaning)
	}
	feast := Plan{Params: Params{Lang: "ru", Country: "RU", NewYear: &NewYearOptions{}},
		Occasion: &OccasionInfo{ID: "newyear", Guests: 5}, Days: []Day{{}}}
	c.finish(&feast)
	extras := shopItemByID(t, feast, "mandarin")
	if len(extras.Uses) != 1 || extras.Uses[0].Amount != 1000 || extras.Uses[0].Day == nil || *extras.Uses[0].Day != 0 {
		t.Fatalf("extras %+v", extras)
	}
}

func TestShopUsesAfterMove(t *testing.T) {
	c := testCatalog(t)
	p := Plan{Params: c.Normalize(Params{Adults: 2}), Portions: 2, Days: []Day{
		{Index: 0, Dishes: []Dish{{RecipeID: "syrniki", Slot: "breakfast"}}},
		{Index: 1, Dishes: []Dish{{RecipeID: "oatmeal_banana", Slot: "breakfast"}}},
	}}
	c.finish(&p)
	moved, err := c.Move(p, 0, 1, "breakfast")
	if err != nil {
		t.Fatal(err)
	}
	checkShopAmounts(t, moved)
	for id, day := range map[string]int{"syrniki": 1, "oatmeal_banana": 0} {
		if len(c.RecipeByID[id].Ingredients) == 0 {
			t.Fatal("missing test recipe", id)
		}
		for _, ri := range c.RecipeByID[id].Ingredients {
			item := shopItemByID(t, moved, ri.IngredientID)
			if !slices.ContainsFunc(item.Uses, func(u ShopUse) bool {
				return u.RecipeID == id && u.Day != nil && *u.Day == day && u.Amount == ri.Amount*2
			}) {
				t.Fatalf("%s, day %d: %+v", id, day, item.Uses)
			}
		}
	}
}

func BenchmarkFinishWeek(b *testing.B) {
	c := testCatalog(b)
	p := c.Build(baseParams())
	b.ReportAllocs()
	for b.Loop() {
		c.finish(&p)
	}
}
