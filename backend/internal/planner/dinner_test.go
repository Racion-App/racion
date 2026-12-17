package planner

import (
	"slices"
	"strconv"
	"testing"
)

func sampleDinners(ids ...string) []Recipe {
	var out []Recipe
	for _, id := range ids {
		out = append(out, Recipe{ID: id, Slot: "dinner"})
	}
	return out
}

func testDiningTable(prefs ...DinnerPref) Params {
	return Params{
		StartDate: "2026-12-21", Slots: []string{"dinner"},
		Members: make([]Member, 3), DinnerPrefs: prefs,
	}
}

func TestDinnerNormalizeAtTable(t *testing.T) {
	p := testDiningTable(
		DinnerPref{"child:1", "fast_food", "once"},
		DinnerPref{"adult:0", "asia", "twice"},
		DinnerPref{"adult:0", "asia", "twice"},
		DinnerPref{"adult:0", "europe", "only"},
		DinnerPref{"adult:0", "home", "often"},
		DinnerPref{"adult:1", "home", "often"},
		DinnerPref{"adult:2", "none", "once"},
		DinnerPref{"adult:2", "home", "never"},
		DinnerPref{"adult:3", "asia", "only"},
		DinnerPref{"adult:01", "asia", "only"},
		DinnerPref{"child:-1", "asia", "only"},
		DinnerPref{"child:", "asia", "only"},
		DinnerPref{"child:0", "georgia", "only"},
		DinnerPref{"child:2", "home", "twice"},
		DinnerPref{"child:3", "asia", "only"},
		DinnerPref{"child:4", "europe", "only"},
		DinnerPref{"guest:0", "europe", "only"},
	)
	p.Members[1].Slots = []string{"lunch"}
	p.Kids = []Child{
		{Feeding: FeedSeparate},
		{Feeding: FeedShared, Away: AwaySchool},
		{Feeding: FeedMix, Meals: map[string]string{"dinner": MealShared}, Away: AwayKindergarten},
		{Feeding: FeedMix, Meals: map[string]string{"dinner": MealHome, "lunch": MealShared}},
	}
	before := slices.Clone(p.DinnerPrefs)
	want := []DinnerPref{{"adult:0", "europe", "only"}, {"child:1", "fast_food", "once"}, {"child:2", "home", "twice"}}
	if got := normalizeDinnerPrefs(p); !slices.Equal(got, want) || !slices.Equal(before, p.DinnerPrefs) {
		t.Fatalf("voters = %v, request mutated = %v", got, !slices.Equal(before, p.DinnerPrefs))
	}
	p.Slots = []string{"lunch"}
	want = []DinnerPref{{"adult:0", "europe", "only"}, {"adult:1", "home", "often"}, {"child:1", "fast_food", "once"}, {"child:3", "asia", "only"}}
	if got := normalizeDinnerPrefs(p); !slices.Equal(got, want) {
		t.Fatal(got)
	}
	if makeDinnerSchedule(p, sampleDinners("plain")) != (dinnerSchedule{}) {
		t.Fatal("lunch-only voters changed dinner")
	}
}

func TestDinnerLabels(t *testing.T) {
	for _, tc := range []struct {
		id   string
		want dinnerMask
	}{
		{"beef_stroganoff", dinnerHome | dinnerBit("russia")},
		{"tofu_stirfry", dinnerAsia}, // адаптация
		{"ge_tabaka", dinnerGeorgia},
		{"lasagna_home", dinnerEurope | dinnerBit("italy")},
		{"sc_hotdog_ny", dinnerFastFood | dinnerBit("usa")},
		{"pz_margherita_pan", dinnerEurope | dinnerFastFood | dinnerBit("italy")},
		{"q_tofu_soy_veg", dinnerAsia},
		{"new_recipe", 0},
	} {
		r := Recipe{ID: tc.id, Slot: "dinner"}
		if got := dinnerTags(r); got != tc.want {
			t.Errorf("%s labels %b, want %b", tc.id, got, tc.want)
		}
		for i, style := range CuisineIDs() {
			if dinnerMatches(r, style) != (tc.want&(1<<i) != 0) {
				t.Errorf("%s %s", tc.id, style)
			}
		}
	}
}

func TestDinnerStrictIntersection(t *testing.T) {
	p := testDiningTable(DinnerPref{"adult:0", "europe", "only"}, DinnerPref{"child:0", "fast_food", "only"})
	p.Kids = []Child{{Feeding: FeedShared, AgeMonths: 120, Away: AwaySchool}}
	pool := sampleDinners("lasagna_home", "sc_hotdog_ny", "pz_margherita_pan", "pz_diavola_spicy")
	pool[3].Tags = []string{"needs_side"}
	s := makeDinnerSchedule(p, pool)
	for d := range s {
		if !s.strict(d) || !slices.Equal(s.styles(d), []string{"europe", "fast_food"}) {
			t.Fatal(d, s.styles(d))
		}
		for i, r := range pool {
			if s.allows(d, r) != (i == 2) || s.allowsRequired(d, r) != (i == 2) {
				t.Fatalf("day %d: allowed %s", d, r.ID)
			}
		}
	}
	// Два отдельных ужина не заменяют один, который устраивает обоих.
	empty := makeDinnerSchedule(p, pool[:2])
	for d := range empty {
		if !empty.strict(d) || empty.allows(d, pool[2]) || empty.allowsRequired(d, pool[2]) {
			t.Fatal("empty intersection silently relaxed", d)
		}
	}
	p.DinnerPrefs[0].Style = "georgia"
	disjoint := makeDinnerSchedule(p, pool)
	for d := range s {
		for _, r := range pool {
			if disjoint.allows(d, r) {
				t.Fatal("disjoint requirements", d, r.ID)
			}
		}
	}
}

func TestDinnerFrequencyAndFallback(t *testing.T) {
	pool := sampleDinners("tofu_stirfry", "as_beef_broccoli_stirfry", "as_fried_rice_shrimp", "plain")
	pool[2].Tags = []string{"needs_side"}
	for _, tc := range []struct {
		frequency string
		n         int
	}{{"once", 1}, {"twice", 2}, {"often", 2}, {"only", 7}} {
		p := testDiningTable(DinnerPref{"adult:0", "asia", tc.frequency})
		s := makeDinnerSchedule(p, pool)
		n := 0
		for d := range s {
			theme := slices.Contains(s.styles(d), "asia")
			if theme {
				n++
			}
			if s.allows(d, pool[0]) != theme || s.allows(d, pool[1]) != theme || s.allows(d, pool[2]) == theme || s.allows(d, pool[3]) == theme {
				t.Fatalf("%s day %d mask %+v", tc.frequency, d, s[d])
			}
		}
		if n != tc.n {
			t.Fatalf("%s: %d dinners, want %d", tc.frequency, n, tc.n)
		}
	}
	p := testDiningTable(DinnerPref{"adult:0", "asia", "twice"})
	s := makeDinnerSchedule(p, pool[2:])
	for d := range s {
		if s.strict(d) || len(s.styles(d)) != 0 || !s.allows(d, pool[2]) || !s.allows(d, pool[3]) {
			t.Fatal("unavailable soft preference", d)
		}
	}
	s = makeDinnerSchedule(p, []Recipe{pool[0], pool[0]})
	for d := range s {
		if !s.allows(d, pool[0]) {
			t.Fatal("only available dinner blocked", d)
		}
	}
}

func TestDinnerOnlyAndSoftOverlap(t *testing.T) {
	p := testDiningTable(DinnerPref{"adult:0", "europe", "only"}, DinnerPref{"adult:1", "fast_food", "often"})
	pool := sampleDinners("lasagna_home", "sc_hotdog_ny", "pz_margherita_pan", "burger_home")
	s := makeDinnerSchedule(p, pool)
	count := 0
	for d := range s {
		if !s.strict(d) || s.allows(d, pool[1]) || !s.allowsRequired(d, pool[0]) {
			t.Fatal("strict preference lost", d)
		}
		if slices.Contains(s.styles(d), "fast_food") {
			count++
			if !s.allows(d, pool[2]) || s.allows(d, pool[0]) {
				t.Fatal("intersection not enforced", d)
			}
		} else if !s.allows(d, pool[0]) || s.allows(d, pool[2]) {
			t.Fatal("unique match forced again", d)
		}
	}
	if count != 1 {
		t.Fatalf("wanted one distinct intersection, got %d", count)
	}
}

func TestDinnerOnePizzaForTwoWishes(t *testing.T) {
	p := testDiningTable(DinnerPref{"adult:0", "europe", "once"}, DinnerPref{"adult:1", "fast_food", "once"})
	for _, pool := range [][]Recipe{
		sampleDinners("plain", "pz_margherita_pan"),
		sampleDinners("plain", "pz_margherita_pan", "sc_hotdog_ny"),
		sampleDinners("plain", "pz_margherita_pan", "lasagna_home"),
	} {
		s := makeDinnerSchedule(p, pool)
		n := 0
		for d := range s {
			if len(s.styles(d)) == 0 {
				if !s.allows(d, pool[0]) || s.allows(d, pool[1]) {
					t.Fatal("duplicate pizza outside common dinner", d)
				}
				continue
			}
			n++
			if !slices.Equal(s.styles(d), []string{"europe", "fast_food"}) || !s.allows(d, pool[1]) {
				t.Fatal("shared pizza should meet both requests", d, s.styles(d))
			}
		}
		if n != 1 {
			t.Fatalf("got %d pizza nights, want 1", n)
		}
	}
}

func TestDinnerFairWeeklyRotation(t *testing.T) {
	p := testDiningTable(DinnerPref{"adult:0", "georgia", "often"}, DinnerPref{"adult:1", "asia", "often"}, DinnerPref{"adult:2", "europe", "often"})
	pool := sampleDinners("ge_tabaka", "ge_elarji", "ge_kababi", "tofu_stirfry", "as_beef_broccoli_stirfry", "as_fried_rice_shrimp", "lasagna_home", "greek_salad", "q_pasta_aglio_olio")
	turns := map[string]int{}
	for _, date := range []string{"2026-12-21", "2026-12-28", "2027-01-04"} {
		p.StartDate = date
		s := makeDinnerSchedule(p, pool)
		slices.Reverse(p.DinnerPrefs)
		if s != makeDinnerSchedule(p, pool) {
			t.Fatal("depends on input order")
		}
		count := map[string]int{}
		prev := ""
		for d := range s {
			styles := s.styles(d)
			if len(styles) != 1 || styles[0] == prev {
				t.Fatal(d, styles)
			}
			prev = styles[0]
			count[prev]++
		}
		for _, v := range p.DinnerPrefs {
			n := count[v.Style]
			if n < 2 || n > 3 {
				t.Fatal(date, count)
			}
			if n == 3 {
				turns[v.Style]++
			}
		}
	}
	if len(turns) != 3 {
		t.Fatalf("the extra night did not rotate: %v", turns)
	}
}

func TestDinnerSharedWishAndNoPreferences(t *testing.T) {
	p := testDiningTable(DinnerPref{"adult:0", "asia", "once"}, DinnerPref{"adult:1", "asia", "twice"})
	pool := sampleDinners("tofu_stirfry", "as_beef_broccoli_stirfry", "as_fried_rice_shrimp", "other")
	s := makeDinnerSchedule(p, pool)
	n := 0
	for d := range s {
		if s.allows(d, pool[0]) {
			n++
		}
	}
	if n != 2 {
		t.Fatalf("one dinner should satisfy both diners, got %d", n)
	}
	p.DinnerPrefs = nil
	if makeDinnerSchedule(p, pool) != (dinnerSchedule{}) {
		t.Fatal("no preferences should preserve the usual pool")
	}
}

func BenchmarkDinnerSchedule(b *testing.B) {
	p := testDiningTable(DinnerPref{"adult:0", "georgia", "often"}, DinnerPref{"adult:1", "asia", "often"}, DinnerPref{"adult:2", "europe", "often"})
	pool := sampleDinners("ge_tabaka", "ge_elarji", "ge_kababi", "tofu_stirfry", "as_beef_broccoli_stirfry", "as_fried_rice_shrimp", "lasagna_home", "greek_salad", "q_pasta_aglio_olio")
	for len(pool) < 568 {
		pool = append(pool, Recipe{ID: "untagged_" + strconv.Itoa(len(pool)), Slot: "dinner"})
	}
	// Как при загрузке реального каталога, классификация выполняется
	// один раз до генерации недели, в том числе для блюд без меток.
	for i := range pool {
		pool[i].cuisines = append([]string{}, RecipeCuisines(pool[i])...)
	}
	b.ReportAllocs()
	for b.Loop() {
		d := weeklyDinners(p, pool)
		allowed := 0
		for _, options := range d.meals {
			allowed += len(options)
		}
		if allowed == 0 {
			b.Fatal("no dinner candidates")
		}
	}
}
