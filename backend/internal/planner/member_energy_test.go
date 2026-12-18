package planner

import (
	"encoding/json"
	"math"
	"reflect"
	"slices"
	"strings"
	"testing"

	"racion/internal/i18n"
)

func TestEnergySeedCompatibility(t *testing.T) {
	p := baseParams()
	p.Members = []Member{{Name: "A B", Goal: "healthy", Appetite: "small", Slots: []string{"breakfast", "dinner"}, Mom: "nursing"}, {Goal: "gain", Appetite: "big"}}
	p.Kids = append(p.Kids, Child{Name: "A", AgeMonths: 80, Feeding: FeedMix, Meals: map[string]string{"lunch": MealShared, "dinner": MealHome}, Sex: "f", Allergens: []string{"eggs"}, Away: AwaySchool})
	// Зафиксированы до добавления полей в Member и Child.
	if Seed(p) != 177644967133498146 || Seed(baseParams()) != 6981625980307592207 {
		t.Fatal("legacy profile changed its seed")
	}
	p = normalizeMembers(p)
	legacy := Seed(p)
	p.Members[0].KcalTarget = 2000
	personal := Seed(p)
	p.Kids[1].EER = 1700
	if personal == legacy || Seed(p) == personal || profileSeed(p, false) != legacy {
		t.Fatal("energy targets must change the shared seed only")
	}
	p.Kids[1].Feeding = FeedSeparate
	separate := Seed(p)
	p.Kids[1].EER = 0
	if Seed(p) != separate {
		t.Fatal("informational EER should not affect the menu")
	}
}

func TestPersonalEnergyTargets(t *testing.T) {
	c := NewCatalog()
	for _, invalid := range []float64{-1, 999.9, 6000.1, math.NaN(), math.Inf(1)} {
		p := c.Normalize(Params{KcalTarget: 2310, Members: []Member{{KcalTarget: invalid}}})
		if p.Members[0].KcalTarget != 0 || p.KcalTarget != 2310 {
			t.Fatalf("invalid personal target %v displaced legacy target", invalid)
		}
	}
	for _, valid := range []float64{1000, 1999.5, 4800, 6000} {
		p := NormalizeFamily(Params{Members: []Member{{Goal: "none", Appetite: "small", KcalTarget: valid}}})
		if p.Members[0].KcalTarget != valid || goalOf(p).KcalTarget != math.Round(valid) || memberViews(p, i18n.RU)[0].Kcal != math.Round(valid) {
			t.Fatalf("personal target %v lost", valid)
		}
		if valid == 4800 && weeklyPortionLimit(p) != weeklyPortionLimit(Params{KcalTarget: 4800}) {
			t.Fatal("high personal target must use the same portion limit as an explicit legacy target")
		}
	}
	p := c.Normalize(Params{KcalTarget: 4500, Members: []Member{
		{Goal: "lose", Appetite: "big", Mom: "pregnant3", KcalTarget: 2500},
		{Goal: "none", Appetite: "small", Mom: "nursing", KcalTarget: 2200},
		{Goal: "healthy", Appetite: "normal"},
	}})
	views := memberViews(p, i18n.RU)
	if p.KcalTarget != 0 || p.Goal != "healthy" || views[0].Goal != "healthy" || goalOf(p).KcalTarget != 2200 {
		t.Fatalf("wrong personal precedence or goal for pregnancy: %+v", views)
	}
	for i, want := range []float64{2500, 2200, 1900} {
		if views[i].Kcal != want || views[i].Factor != math.Round(want/2200*100)/100 {
			t.Fatalf("member %d: %+v", i, views[i])
		}
	}
	e := c.effective(p)
	if !e.momRaw || !slices.Contains(e.momExclude, "tuna_can") || !slices.Contains(e.momExclude, "red_wine") {
		t.Fatal("personal targets removed menu restrictions")
	}
	notes := strings.Join(momNotes(p, i18n.RU), " ")
	if strings.Contains(notes, "350") || strings.Contains(notes, "500") {
		t.Fatalf("notes claim a second adjustment: %s", notes)
	}
	p.Members = append([]Member{{Mom: "nursing"}, {Mom: "pregnant2"}}, p.Members...)
	notes = strings.Join(momNotes(p, i18n.RU), " ")
	if strings.Contains(notes, "250") || strings.Contains(notes, "500") {
		t.Fatalf("mixed family note attributed a fixed adjustment to everyone: %s", notes)
	}
}

func TestChildEnergyBoundaries(t *testing.T) {
	c := NewCatalog()
	for _, tt := range []struct{ age, eer, wantAge, wantEER int }{
		{-1, 1600, 0, 0}, {35, 1550, 35, 0}, {36, 500, 36, 500}, {65, 499, 65, 0}, {108, 6001, 108, 0}, {215, 6000, 215, 6000}, {216, 2300, 215, 0},
	} {
		k := Child{AgeMonths: tt.age, EER: tt.eer, Allergens: []string{"dairy"}, Avoid: []string{"rice"}}
		for _, p := range []Params{NormalizeFamily(Params{Kids: []Child{k}}), c.Normalize(Params{Kids: []Child{k}})} {
			got := p.Kids[0]
			if got.AgeMonths != tt.wantAge || got.EER != tt.wantEER || !slices.Equal(got.Allergens, k.Allergens) || !slices.Equal(got.Avoid, k.Avoid) {
				t.Fatalf("age and EER bounds %+v: %+v", tt, got)
			}
		}
	}
	for _, age := range []int{36, 46, 47, 48, 107, 108, 167, 168, 214, 215} {
		k := Child{AgeMonths: age, AgeAt: "2026-11", Feeding: FeedShared, EER: 1600}
		p := c.Normalize(Params{Adults: 1, Kids: []Child{k}, StartDate: "2026-12-07"})
		got := p.Kids[0]
		if got.AgeMonths != min(age+1, 215) || (got.EER == 0) != slices.Contains([]int{47, 107, 167, 215}, age) {
			t.Fatalf("unexpected group change from %d months: %+v", age, got)
		}
	}
	for _, k := range []Child{
		{AgeMonths: 2, Feeding: FeedMilk, Formula: true, FormulaMl: 730},
		{AgeMonths: 7, Feeding: FeedWeaning, Formula: true, FormulaBrand: "other", Breast: true},
		{AgeMonths: 35, Feeding: FeedMix, Meals: map[string]string{"lunch": MealShared, "dinner": MealJars}, Formula: true},
	} {
		before := k.normalized()
		k.EER = 1200
		if !reflect.DeepEqual(k.normalized(), before) {
			t.Fatalf("EER affected feeding before 36 months: %+v", k)
		}
	}
}

func TestChildEnergyPortions(t *testing.T) {
	c := NewCatalog()
	p := c.Normalize(Params{Members: []Member{{KcalTarget: 1800}, {KcalTarget: 2200, Slots: []string{"breakfast", "dinner"}}}, Kids: []Child{
		{AgeMonths: 96, EER: 1500, Feeding: FeedShared, Away: AwaySchool, Allergens: []string{"eggs"}, Avoid: []string{"rice"}},
		{AgeMonths: 100, EER: 1900, Feeding: FeedMix, Meals: map[string]string{"breakfast": MealShared, "dinner": MealShared}},
		{AgeMonths: 95, EER: 1700, Feeding: FeedSeparate},
	}})
	if !slices.Equal(p.kidFactors(), []float64{.75, .95, 0}) || Portions(p) != 3.23 || weeklyPortionLimit(p) != 1 {
		t.Fatalf("wrong shared factors: %v, %v", p.kidFactors(), Portions(p))
	}
	slots := slotPortions(p)
	if slots["breakfast"] != 3.7 || slots["dinner"] != 3.7 || slots["lunch"] != 1.65 || dayPortions(p, slots, 1, "lunch") != .9 || dayPortions(p, slots, 5, "lunch") != 1.65 {
		t.Fatalf("shared, home, and school meals differ: %+v", slots)
	}
	e := c.effective(p)
	if !slices.Contains(e.kidAllergens, "eggs") || !slices.Contains(e.kidExclude, "rice") {
		t.Fatal("child restrictions lost")
	}
	for _, tt := range []struct {
		adult  float64
		eer    int
		factor float64
	}{
		{2600, 1734, .67}, {1000, 6000, 2}, {6000, 500, .25},
	} {
		p := c.Normalize(Params{KcalTarget: tt.adult, Adults: 1, Kids: []Child{{AgeMonths: 100, EER: tt.eer, Feeding: FeedShared}}})
		if p.eerFactor(p.Kids[0]) != tt.factor {
			t.Fatalf("global target or factor bounds: %+v", tt)
		}
	}
	childOnly := c.Normalize(Params{Kids: []Child{{AgeMonths: 100, EER: 1200, Feeding: FeedShared}}})
	if childOnly.kidFactors() != nil || Portions(childOnly) != .85 {
		t.Fatal("child-only plan must use its usual portions")
	}
}

func TestFamilyEnergyWeek(t *testing.T) {
	c := testCatalog(t)
	makeParams := func(eer int) Params {
		p := baseParams()
		p.Members = []Member{{KcalTarget: 1800}, {KcalTarget: 2200}}
		p.Kids = []Child{
			{AgeMonths: 107, AgeAt: "2026-09", EER: eer, Feeding: FeedShared, Away: AwaySchool},
			{AgeMonths: 74, AgeAt: "2026-09", EER: 1700, Feeding: FeedSeparate},
		}
		return p
	}
	plan := c.Build(makeParams(1500))
	before := c.Build(makeParams(0))
	if len(before.KidsMenus) != len(plan.KidsMenus) || before.Seed == plan.Seed || !slices.Equal(plan.KidFactors, []float64{.75, 0}) {
		t.Fatal("child menus or seed affected incorrectly")
	}
	for i, menu := range plan.KidsMenus {
		if !reflect.DeepEqual(menu.Days, before.KidsMenus[i].Days) || menu.Factor != before.KidsMenus[i].Factor {
			t.Fatalf("changed separate meals or lunchbox for child %d", menu.Child)
		}
	}
	if plan.Portions != 2.75 || plan.SlotPortions["lunch"] != 2.75 || plan.Budget.TargetWeek != 7700 {
		t.Fatalf("shared portions or budget: %v %+v", plan.Portions, plan.Budget)
	}
	for d, day := range plan.Days {
		for _, dish := range day.Dishes {
			want := 2.75
			if d < 5 && dish.Slot == "lunch" {
				want = 2
			}
			if plan.portionsForDish(dish) != want || dish.KidPortion != "" {
				t.Fatalf("day %d, slot %s: got %v, want %v", d, dish.Slot, plan.portionsForDish(dish), want)
			}
		}
	}
	raw, err := json.Marshal(plan)
	if err != nil {
		t.Fatal(err)
	}
	var saved Plan
	if err := json.Unmarshal(raw, &saved); err != nil {
		t.Fatal(err)
	}
	saved.KidFactors = nil
	localized := c.Localize(saved, i18n.EN)
	if !slices.Equal(localized.KidFactors, plan.KidFactors) || localized.Totals.Cost != plan.Totals.Cost || localized.Members[1].Kcal != 2200 {
		t.Fatal("localized saved plan lost ratios, totals or member targets")
	}
	next, err := c.Repeat(plan, "2026-10-05")
	if err != nil || next.KidFactors != nil || next.Params.Kids[0].EER != 0 || next.Params.Kids[1].EER != 1700 || next.Portions != 2.85 || next.SlotPortions["lunch"] != 2.85 || plan.Params.Kids[0].EER != 1500 {
		t.Fatalf("new age group not applied to repeat: %v, %v, %+v", err, next.Portions, next.Params.Kids)
	}
}

func TestChildEnergyFallbackExclusions(t *testing.T) {
	c := NewCatalog()
	for _, id := range []string{"rice", "milk", "apple"} {
		ing := Ingredient{ID: id}
		if id == "milk" {
			ing.Allergens = []string{"dairy"}
		}
		c.Ingredients[id] = ing
		c.Recipes = append(c.Recipes, Recipe{ID: id, Slot: "breakfast", Ingredients: []RecipeIngredient{{IngredientID: id, Amount: 100}}})
	}
	k := Child{AgeMonths: 60, EER: 1400, Feeding: FeedSeparate, Avoid: []string{"rice"}, Allergens: []string{"dairy"}}
	p := c.Normalize(Params{Adults: 1, Kids: []Child{k}})
	got := c.kidFallback("breakfast", k, p, k.Allergens)
	if len(got) != 1 || got[0].ID != "apple" {
		t.Fatalf("fallback ignored an allergy or reaction: %+v", got)
	}
}
