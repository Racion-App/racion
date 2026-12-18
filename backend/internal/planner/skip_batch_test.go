package planner

import (
	"encoding/json"
	"reflect"
	"slices"
	"testing"

	"racion/internal/i18n"
)

func TestSkipEitherBatchDay(t *testing.T) {
	c, original := swapWeekFixture(t)
	for _, skipped := range []int{2, 3} {
		p, err := c.SetSkip(original, skipped, true)
		if err != nil {
			t.Fatal(err)
		}
		active := 5 - skipped
		check := func(p Plan) {
			t.Helper()
			checkShopAmounts(t, p)
			for id, grams := range map[string]float64{"chicken_breast": 360, "rice": 140} {
				x := shopItemByID(t, p, id)
				if x.Needed != grams || len(x.Uses) != 1 || x.Uses[0].Batch || x.Uses[0].Portions != 2 ||
					*x.Uses[0].Day != active || x.Uses[0].Side != (id == "rice") {
					t.Fatalf("skipped %d: unexpected shopping %+v", skipped, x)
				}
			}
			day := p.Days[active]
			a := day.Dishes[0]
			if a.Batch || a.Leftover || a.WhyCode.Batch || a.WhyCode.Leftover || day.CookMin <= 0 ||
				p.Totals.CookMin != day.CookMin || p.Days[skipped].Cost != 0 || p.Days[skipped].Kcal != 0 {
				t.Fatalf("skipped %d: active dish %+v", skipped, a)
			}
			n := 0
			for _, prep := range p.PrepDays {
				for _, item := range prep.Items {
					n++
					if !slices.Equal(item.ForDays, []int{active}) || item.Portions != 2 || a.Prep == nil || a.Prep.Session != prep.Index {
						t.Fatalf("skipped %d: unexpected prep %+v", skipped, item)
					}
				}
			}
			if n != 1 {
				t.Fatalf("expected one prep item, got %d", n)
			}
		}
		check(p)
		// В старом сохранённом плане у пропущенной пары остались оба флага.
		legacy := cloneDays(original)
		legacy.Days[skipped].Skipped = true
		check(c.Localize(legacy, i18n.EN))
		raw, err := json.Marshal(p)
		if err != nil {
			t.Fatal(err)
		}
		var saved Plan
		if err := json.Unmarshal(raw, &saved); err != nil {
			t.Fatal(err)
		}
		check(c.Localize(saved, i18n.EN))
		restored, err := c.SetSkip(saved, skipped, false)
		if err != nil {
			t.Fatal(err)
		}
		assertSwapPair(t, restored, "original", "rice_side")
		if restored.Totals != original.Totals || !reflect.DeepEqual(swapWeekNeeds(restored), swapWeekNeeds(original)) ||
			shopItemByID(t, original, "rice").Needed != 280 {
			t.Fatal("restoring the day must restore purchases and preserve the original plan")
		}
		empty, err := c.SetSkip(saved, active, true)
		if err != nil {
			t.Fatal(err)
		}
		empty = c.Localize(empty, i18n.EN)
		if empty.Shopping == nil || len(empty.Shopping) > 0 || empty.Totals.Items != 0 {
			t.Fatal("empty shopping must be an empty array")
		}
		repeated, err := c.Repeat(empty, "2026-09-28")
		if err != nil {
			t.Fatal(err)
		}
		assertSwapPair(t, repeated, "original", "rice_side")
	}
}

func TestSkipBatchReplaceSide(t *testing.T) {
	c, original := swapWeekFixture(t)
	swapWeekAdd(c, Recipe{ID: "buckwheat_side", Title: "Гречка", Slot: "dinner", TimeMin: 25,
		Tags: []string{"side"}, Ingredients: []RecipeIngredient{{"buckwheat", 80}}})
	for _, skipped := range []int{2, 3} {
		p, err := c.SetSkip(original, skipped, true)
		if err != nil {
			t.Fatal(err)
		}
		p, err = c.SwapSide(p, 5-skipped, "lunch")
		if err != nil {
			t.Fatal(err)
		}
		p, err = c.SetSkip(p, skipped, false)
		if err != nil {
			t.Fatal(err)
		}
		needs := swapWeekNeeds(p)
		if needs["rice"] != 140 || needs["buckwheat"] != 160 || needs["chicken_breast"] != 720 {
			t.Fatalf("changed side lost: %v", needs)
		}
		for _, d := range []int{2, 3} {
			if a := p.Days[d].Dishes[0]; a.BatchPaused || a.Batch || a.Leftover {
				t.Fatalf("rejoined independently edited meals: %+v", a)
			}
		}
	}
}

func TestSkipDoesNotRemoveSeparateChildMeals(t *testing.T) {
	c := testCatalog(t)
	params := baseParams()
	params.Kids = []Child{{AgeMonths: 75, Feeding: FeedSeparate}, {AgeMonths: 4, Feeding: FeedMilk, Formula: true}}
	p := c.Build(params)
	q, err := c.SetSkip(p, 2, true)
	if err != nil {
		t.Fatal(err)
	}
	checkShopAmounts(t, q)
	childItems := func(plan Plan) map[string]float64 {
		m := map[string]float64{}
		for _, g := range plan.Shopping {
			for _, x := range g.Items {
				for _, use := range x.Uses {
					if use.Day != nil && *use.Day == 2 {
						if use.Kid {
							m[x.IngredientID] += use.Amount
						} else if plan.Days[2].Skipped {
							t.Fatalf("shared meal still in purchases: %+v", use)
						}
					}
				}
			}
		}
		return m
	}
	if original := childItems(p); len(original) == 0 || !reflect.DeepEqual(original, childItems(q)) ||
		p.Totals.KidsMenuCost != q.Totals.KidsMenuCost || p.Totals.BabyCost != q.Totals.BabyCost {
		t.Fatal("separate child meals or formula were removed")
	}
}
