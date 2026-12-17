package planner

import (
	"math"
	"testing"

	"racion/internal/i18n"
)

func TestMemberCalorieTargets(t *testing.T) {
	tests := []struct {
		name        string
		members     []Member
		custom      float64
		mealTarget  float64
		personGoals []float64
	}{
		{"mixed", []Member{{Goal: "lose"}, {Goal: "none"}}, 0, 1800, []float64{1500, 0}},
		{"mixed appetites", []Member{{Goal: "none", Appetite: "big"}, {Goal: "healthy", Appetite: "small"}}, 0, 2068, []float64{0, 1615}},
		{"all none", []Member{{Goal: "none", Appetite: "small"}, {Goal: "none", Appetite: "big"}}, 0, 0, []float64{0, 0}},
		{"custom overrides default", []Member{{Goal: "gain", Appetite: "big"}}, 2350, 2350, []float64{2350}},
		{"explicit API target", []Member{{Goal: "none"}}, 2100, 2100, []float64{2100}},
		{"no adults", nil, 0, 0, nil},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			p := normalizeMembers(Params{Members: tt.members, KcalTarget: tt.custom})
			g := goalOf(p)
			if g.KcalTarget != tt.mealTarget {
				t.Fatalf("menu target %v, want %v", g.KcalTarget, tt.mealTarget)
			}
			views := memberViews(p, i18n.RU)
			if len(views) != len(tt.personGoals) {
				t.Fatalf("got %d members, want %d", len(views), len(tt.personGoals))
			}
			for i, m := range views {
				if m.Kcal != tt.personGoals[i] {
					t.Errorf("member %d target %v, want %v", i, m.Kcal, tt.personGoals[i])
				}
				// Коэффициенты порций округляются до сотых, средняя цель — до целого.
				if m.Kcal > 0 && math.Abs(g.KcalTarget*m.Factor-m.Kcal) > g.KcalTarget*0.005+1 {
					t.Errorf("member %d gets %v instead of %v", i, g.KcalTarget*m.Factor, m.Kcal)
				}
			}
		})
	}
}

// Семья: разные цели дают разные порции, «не ест обед дома» уменьшает закупку обедов,
// «хочется на неделе» приводит продукт в меню.
func TestMembersAndWants(t *testing.T) {
	c := testCatalog(t)
	p := baseParams()
	p.Kids = nil
	p.Members = []Member{
		{Name: "Вадим", Goal: "gain", Appetite: "big"},
		{Name: "Аня", Goal: "lose", Appetite: "normal", Slots: []string{"breakfast", "dinner"}},
	}
	p.Wants = []string{"salmon_fillet", "nope"}
	plan := c.Build(p)

	if len(plan.Members) != 2 || plan.Members[0].Factor <= 1 || plan.Members[1].Factor >= 1 {
		t.Fatalf("factors must reflect goals: %+v", plan.Members)
	}
	if plan.Params.Goal != "healthy" || plan.Params.Adults != 2 {
		t.Fatalf("family goal mixes to healthy, adults = members: %s %d", plan.Params.Goal, plan.Params.Adults)
	}
	if plan.SlotPortions["lunch"] >= plan.SlotPortions["dinner"] {
		t.Fatalf("lunch is eaten by one member only: %+v", plan.SlotPortions)
	}
	if len(plan.Params.Wants) != 1 {
		t.Fatalf("unknown wants must be dropped: %v", plan.Params.Wants)
	}
	found := false
	for _, d := range plan.Days {
		if len(d.PerMember) != 2 || d.PerMember[0] <= d.PerMember[1] {
			t.Fatalf("per-member kcal must follow factors and slots: %+v", d.PerMember)
		}
		for i, member := range plan.Members {
			var expected float64
			for _, dish := range d.Dishes {
				if i == 1 && dish.Slot != "breakfast" && dish.Slot != "dinner" {
					continue
				}
				expected += math.Round(dish.Kcal * member.Factor)
			}
			if d.PerMember[i] != expected {
				t.Errorf("day %d, member %d: got %v kcal, want %v", d.Index, i, d.PerMember[i], expected)
			}
		}
		for _, dish := range d.Dishes {
			if dish.WhyCode.Wanted == "salmon_fillet" {
				found = true
			}
		}
	}
	if !found {
		t.Fatalf("wanted product must appear in the week with a why note")
	}
	// замена сохраняет порции по приёмам
	sw, err := c.Swap(plan, 1, "dinner")
	if err != nil || sw.SlotPortions["lunch"] != plan.SlotPortions["lunch"] {
		t.Fatalf("swap must keep slot portions: %v %+v", err, sw.SlotPortions)
	}
	// старый формат без семьи работает как раньше
	old := baseParams()
	if pl := c.Build(old); len(pl.Members) != old.Adults || pl.Members[0].Factor != 1 {
		t.Fatalf("legacy adults become equal members: %+v", pl.Members)
	}
}
