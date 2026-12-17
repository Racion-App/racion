package planner

import (
	"slices"
	"strconv"
	"testing"
)

func TestDinnerManyChoicesNormalize(t *testing.T) {
	p := testDiningTable(
		DinnerPref{"family", "italy", "twice"},
		DinnerPref{"family", "europe", "twice"},
		DinnerPref{"family", "italy", "twice"},
		DinnerPref{"family", "incorrect", "only"},
		DinnerPref{"family", "germany", "once"},
		DinnerPref{"adult:2", "greece", "only"},
		DinnerPref{"adult:2", "usa", "only"},
		DinnerPref{"adult:2", "india", "often"},
		DinnerPref{"child:1", "georgia", "only"},
	)
	want := []DinnerPref{{"family", "europe", "twice"}, {"family", "italy", "twice"}, {"adult:2", "greece", "only"}, {"adult:2", "usa", "only"}}
	for i := 0; i < 2; i++ {
		if got := normalizeDinnerPrefs(p); !slices.Equal(got, want) {
			t.Fatalf("got %v, want %v", got, want)
		}
		slices.Reverse(p.DinnerPrefs)
	}
	p.Members = nil
	p.Adults = 0
	p.Kids = []Child{{Feeding: FeedSeparate}}
	if prefs := normalizeDinnerPrefs(p); len(prefs) != 0 {
		t.Fatal("no shared table", prefs)
	}
	p.Kids[0].Feeding = FeedShared
	if prefs := normalizeDinnerPrefs(p); !slices.Equal(prefs, want[:2]) {
		t.Fatal("family table without adults", prefs)
	}
}

func dinnerStylesPool(styles ...string) []Recipe {
	pool := sampleDinners("ordinary")
	for _, id := range styles {
		for i := 0; i < 7; i++ {
			pool = append(pool, Recipe{ID: "test_" + id + "_" + strconv.Itoa(i), Slot: "dinner", Tags: []string{"cuisine:" + id}})
		}
	}
	return pool
}

func TestDinnerFamilyFrequencyIsForTheSet(t *testing.T) {
	pool := dinnerStylesPool("italy", "japan", "india")
	for _, tc := range []struct {
		freq string
		n    int
	}{{"once", 1}, {"twice", 2}, {"often", 7}, {"only", 7}} {
		p := testDiningTable(DinnerPref{"family", "japan", tc.freq}, DinnerPref{"family", "italy", tc.freq})
		s := makeDinnerSchedule(p, pool)
		n := 0
		last := ""
		for day := range s {
			styles := s.styles(day)
			if s.strict(day) != (tc.freq == "only") {
				t.Fatal(tc.freq, "strict flag", day)
			}
			if len(styles) == 0 {
				if !s.allows(day, pool[0]) || s.allows(day, pool[1]) || s.allows(day, pool[8]) {
					t.Fatal(tc.freq, "free dinner", day)
				}
				continue
			}
			n++
			if len(styles) != 1 || styles[0] == last || (styles[0] != "japan" && styles[0] != "italy") {
				t.Fatal(tc.freq, day, styles, last)
			}
			last = styles[0]
			for _, r := range pool {
				if s.allows(day, r) != dinnerMatches(r, last) {
					t.Fatal(tc.freq, day, r.ID)
				}
			}
		}
		if n != tc.n {
			t.Fatalf("%s gave %d dinners, want %d", tc.freq, n, tc.n)
		}
	}
}

func TestDinnerFairBetweenPeopleWithDifferentSetSizes(t *testing.T) {
	pool := dinnerStylesPool("japan", "italy", "usa", "france", "greece")
	p := testDiningTable(DinnerPref{"adult:0", "italy", "often"}, DinnerPref{"adult:0", "japan", "often"}, DinnerPref{"adult:0", "greece", "often"}, DinnerPref{"adult:1", "usa", "often"}, DinnerPref{"adult:2", "france", "often"})
	s := makeDinnerSchedule(p, pool)
	a, b, c := 0, 0, 0
	voted := map[string]bool{}
	for d := range s {
		styles := s.styles(d)
		if len(styles) != 1 {
			t.Fatal(d, styles)
		}
		switch styles[0] {
		case "usa":
			b++
		case "france":
			c++
		default:
			a++
			voted[styles[0]] = true
		}
	}
	if min(a, b, c) != 2 || max(a, b, c) != 3 || len(voted) != a {
		t.Fatal(a, b, c, voted)
	}
	slices.Reverse(pool)
	slices.Reverse(p.DinnerPrefs)
	if s != makeDinnerSchedule(p, pool) {
		t.Fatal("order affected schedule")
	}
}

func TestDinnerOnceAlternatesAcrossWeeks(t *testing.T) {
	p := testDiningTable(DinnerPref{"family", "italy", "once"}, DinnerPref{"family", "japan", "once"})
	// Семь итальянских рецептов, один японский и обычные ужины.
	pool := dinnerStylesPool("italy", "japan")[:9]
	var selected []string
	for _, date := range []string{"2026-12-28", "2027-01-04"} {
		p.StartDate = date
		s := makeDinnerSchedule(p, pool)
		for d := range s {
			selected = append(selected, s.styles(d)...)
		}
	}
	if len(selected) != 2 || selected[0] == selected[1] {
		t.Fatal("larger cuisine took both weeks", selected)
	}
}

func TestDinnerExactRegionsAndStrictIntersection(t *testing.T) {
	p := testDiningTable(DinnerPref{"adult:0", "europe", "only"}, DinnerPref{"adult:0", "usa", "only"}, DinnerPref{"adult:1", "italy", "only"}, DinnerPref{"adult:1", "japan", "only"})
	pool := dinnerStylesPool("japan", "usa", "france", "italy")
	d := weeklyDinners(p, pool)
	for day, options := range d.meals {
		if len(options) != 7 {
			t.Fatal(day, len(options))
		}
		for _, r := range options {
			dish := Dish{Slot: "dinner", RecipeID: r.ID}
			d.mark(&dish, day, r)
			if !dinnerMatches(r, "italy") || !slices.Equal(dish.DinnerStyles, []string{"europe", "italy"}) {
				t.Fatal(day, r.ID, dish.DinnerStyles)
			}
		}
	}
	p.DinnerPrefs[2].Style = "korea"
	for day, options := range weeklyDinners(p, pool).meals {
		if len(options) != 0 {
			t.Fatal("incompatible strict groups", day)
		}
	}
}

func TestDinnerMultiSwapAndRepeat(t *testing.T) {
	c := dinnerTestCatalog()
	p := baseParams()
	p.Slots = []string{"dinner"}
	p.DinnerPrefs = []DinnerPref{{"family", "italy", "only"}, {"family", "asia", "only"}, {"family", "europe", "only"}}
	p.BudgetMode, p.BudgetValue = "week", 100
	q := c.Build(p)
	check := func(plan Plan) {
		t.Helper()
		if plan.MissingRequiredDinner() || len(plan.Days) != 7 {
			t.Fatal("missed dinner")
		}
		for i, day := range plan.Days {
			dish := day.Dishes[0]
			want := []string{"asia"}
			if dish.RecipeID == "lasagna_home" {
				want = []string{"europe", "italy"}
			} else if dish.RecipeID != "tofu_stirfry" {
				t.Fatal("wrong recipe", dish.RecipeID)
			}
			if !slices.Equal(dish.DinnerStyles, want) {
				t.Fatal(i, dish.RecipeID, dish.DinnerStyles)
			}
		}
	}
	check(q)
	swapped, err := c.Swap(q, 0, "dinner")
	if err != nil || swapped.Days[0].Dishes[0].RecipeID == q.Days[0].Dishes[0].RecipeID {
		t.Fatal("swap", err)
	}
	check(swapped)
	rep, err := c.Repeat(swapped, "2027-01-18")
	if err != nil {
		t.Fatal(err)
	}
	check(rep)
	rep.Anonymize()
	for _, day := range rep.Days {
		dish := day.Dishes[0]
		for _, r := range c.Recipes {
			if matchesSwapDinner(rep.Params, dish, r) != (dish.RecipeID == r.ID) {
				t.Fatal("copied labels not preserved", dish.RecipeID, r.ID)
			}
		}
	}
	p.ExcludeRecipes = []string{"lasagna_home", "tofu_stirfry"}
	if !c.Build(p).MissingRequiredDinner() {
		t.Fatal("empty strict union did not conflict")
	}
}

func TestDinnerNoVoteFromLunchOnlyMembers(t *testing.T) {
	p := baseParams()
	p.Slots = []string{"lunch", "dinner"}
	p.Members = []Member{{Slots: []string{"lunch"}}, {}}
	p.DinnerPrefs = []DinnerPref{{"adult:0", "japan", "only"}, {"adult:1", "georgia", "only"}}
	q := dinnerTestCatalog().Build(p)
	if len(q.Params.DinnerPrefs) != 2 || q.MissingRequiredDinner() {
		t.Fatal("lunch-only voter caused conflict", q.Params.DinnerPrefs)
	}
	for i, day := range q.Days {
		n := dishIndex(day, "dinner")
		if n < 0 || !slices.Equal(day.Dishes[n].DinnerStyles, []string{"georgia"}) {
			t.Fatal(i, n)
		}
	}
}
