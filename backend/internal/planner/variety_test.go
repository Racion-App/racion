package planner

import (
	"math/rand"
	"testing"
)

func TestSpaceRepeatedMealsWithoutChangingPurchases(t *testing.T) {
	c := testCatalog(t)
	p := baseParams()
	p.Adults, p.Kids = 1, nil
	p.Slots = []string{"breakfast"}
	plan := c.Build(p)
	a, b := plan.Days[0].Dishes[0], plan.Days[1].Dishes[0]
	if a.RecipeID == b.RecipeID {
		t.Fatal("expected different breakfasts")
	}
	if a.TimeMin < b.TimeMin {
		a, b = b, a
	}
	for i := range plan.Days {
		plan.Days[i].Dishes[0] = a
		if i >= 4 {
			plan.Days[i].Dishes[0] = b
		}
	}
	c.finish(&plan)
	before := plan.Totals
	plan.Days[0].Dishes[0].Picked = true
	c.spaceRepeats(&plan)
	if plan.Days[1].Dishes[0].RecipeID != a.RecipeID {
		t.Fatal("a week with user picks was reordered")
	}
	plan.Days[0].Dishes[0].Picked = false
	c.spaceRepeats(&plan)
	for i, day := range plan.Days {
		if day.Index != i || i > 0 && day.Dishes[0].RecipeID == plan.Days[i-1].Dishes[0].RecipeID {
			t.Fatalf("day %d: unexpected dates or adjacent repeats", i)
		}
	}
	if plan.Totals.Cost != before.Cost || plan.Totals.KcalPerDay != before.KcalPerDay {
		t.Fatal("changing the order changed the grocery bill or energy")
	}
}

func TestVarietyRoles(t *testing.T) {
	ratatouille := Recipe{ID: "vegetables", Title: "Рататуй по-домашнему", Slot: "dinner", Ingredients: []RecipeIngredient{
		{"eggplant", 150}, {"zucchini", 150}, {"tomato", 150}, {"bell_pepper", 80}, {"onion", 40},
		{"garlic", 5}, {"olive_oil", 15}, {"salt", 2}, {"black_pepper", 1}, {"basil", 5},
	}}
	triangles := Recipe{ID: "treugolniki_so_shprotami", Title: "Треугольники со шпротами", Slot: "lunch",
		Tags: []string{"fish", "hearty", "protein"}, Ingredients: []RecipeIngredient{
			{"cheese_processed", 60}, {"eggs", 1}, {"cheese_hard", 12}, {"cream_cheese", 20}, {"sprats_can", 60},
		}}
	for _, r := range []Recipe{
		ratatouille, triangles,
		{Title: "Овощная нарезка с сыром", Slot: "dinner"},
		{Title: "Куриные ломтики с сыром и зеленью", Slot: "lunch", Description: "Закуска из куриного фарша с сыром и зеленью."},
		{Title: "Рулет из лаваша", Slot: "dinner", Description: "Холодная закуска-рулет из лаваша."},
	} {
		if weeklyCandidate(r, Params{}, nil) || !weeklyCandidate(r, Params{}, map[string]bool{r.ID: true}) {
			t.Errorf("%s должно оставаться только по явному выбору", r.Title)
		}
	}
	ratatouille.Ingredients = append(ratatouille.Ingredients, RecipeIngredient{"rice", 60})
	triangles.Ingredients = append(triangles.Ingredients, RecipeIngredient{"lavash", 70})
	for _, r := range []Recipe{
		ratatouille, triangles,
		{Title: "Шампиньоны с сулугуни в духовке", Slot: "dinner", Description: "Получается горячая сырная закуска или лёгкий ужин."},
		{Title: "Томатный суп с базиликом", Slot: "lunch", Tags: []string{"soup"}, Ingredients: []RecipeIngredient{{"tomato", 200}, {"basil", 5}}},
	} {
		if !weeklyCandidate(r, Params{}, nil) {
			t.Errorf("%s можно подать самостоятельно", r.Title)
		}
	}
	if weeklySide(Recipe{Title: "Пикантная закуска из тыквы к мясу", Tags: []string{"side"}}) {
		t.Fatal("закуска не заменяет гарнир")
	}
}

func TestVarietyFamilies(t *testing.T) {
	mains := map[int][]string{}
	r := Recipe{Title: "Оладьи с яблоками"}
	noteMeal(mains, 0, r)
	noteMeal(mains, 1, r, true)
	for _, title := range []string{"Блины со сметаной", "Пышки", "Блинный пирог с вишней", "Панкейки"} {
		if got := varietyPenalty(Recipe{Title: title}, 2, mains); got != 1.15 {
			t.Errorf("%s, штраф за одну готовку = %v", title, got)
		}
	}
	if varietyPenalty(Recipe{Title: "Хачапури"}, 2, mains) != 0 {
		t.Error("штраф попал на другое семейство")
	}
}

func TestVarietySide(t *testing.T) {
	c := testCatalog(t)
	main := Recipe{Tags: []string{"needs_side", "poultry"}, Ingredients: []RecipeIngredient{{"chicken", 120}, {"cabbage", 150}, {"carrot", 20}}}
	cabbage := Recipe{ID: "a", Title: "Тушёная капуста", Tags: []string{"side"}, Ingredients: []RecipeIngredient{{"cabbage", 200}}}
	carrot := Recipe{ID: "b", Title: "Морковное пюре", Tags: []string{"side"}, Ingredients: []RecipeIngredient{{"carrot", 200}}}
	if !sameSideBase(main, cabbage) || sameSideBase(main, carrot) {
		t.Fatal("основа гарнира и небольшая добавка не различаются")
	}
	c.Recipes = []Recipe{cabbage, carrot}
	p := c.Normalize(Params{Adults: 1})
	p.variety = true
	pick := func(reject ...string) Recipe {
		s, ok := c.pickSide(main, c.effective(p), 80, nil, reject, c.pricerFor(p), rand.New(rand.NewSource(42)))
		if !ok {
			t.Fatal("потерян доступный гарнир")
		}
		return s
	}
	if pick().ID != carrot.ID || pick(carrot.ID).ID != cabbage.ID {
		t.Fatal("при наличии выбора к капусте лучше морковь, при запрете допустима и капуста")
	}
	main.ID = "main"
	c.RecipeByID[main.ID], c.RecipeByID[cabbage.ID], c.RecipeByID[carrot.ID] = main, cabbage, carrot
	meal := Dish{RecipeID: main.ID, Side: &Side{RecipeID: cabbage.ID}, Batch: true}
	plan := Plan{Days: []Day{
		{Dishes: []Dish{meal}},
		{Dishes: []Dish{asLeftover(meal, "ru")}},
		{Dishes: []Dish{meal}},
	}}
	if counts := c.varietyCounts(plan); counts.sameBase != 2 || counts.sideRepeats != 1 || counts.repeats != 1 {
		t.Errorf("разогрев должен учитываться вместе с гарниром в день готовки, получено %+v", counts)
	}
}

func TestVarietyGuard(t *testing.T) {
	c := testCatalog(t)
	for id, title := range map[string]string{"a": "Хачапури с сыром", "b": "Хачапури с зеленью", "c": "Курица с рисом"} {
		c.RecipeByID[id] = Recipe{ID: id, Title: title, Slot: "dinner", Ingredients: []RecipeIngredient{{"rice", 70}}}
	}
	p := c.Normalize(Params{Adults: 1, KcalTarget: 2000, Slots: []string{"dinner"}})
	before := Plan{Params: p, Portions: 1, SlotPortions: slotPortions(p), Goal: Goal{KcalTarget: 2000},
		Members: []MemberView{{Kcal: 2000, Slots: p.Slots}}, Totals: Totals{Cost: 100, CookMin: 100}}
	for _, id := range []string{"a", "b"} {
		before.Days = append(before.Days, Day{Kcal: 600, PerMember: []float64{600}, Dishes: []Dish{{RecipeID: id, Slot: "dinner", Kcal: 600}}})
	}
	after := cloneDays(before)
	after.Days[1].Dishes[0].RecipeID = "c"
	if !c.needsVariety(before) || c.needsVariety(after) || !c.preferVariety(before, after) {
		t.Fatal("при прочих равных два разных ужина предпочтительнее")
	}
	for name, change := range map[string]func(*Plan, *Plan){
		"cost":          func(a, b *Plan) { b.Totals.Cost++ },
		"cook time":     func(a, b *Plan) { b.Totals.CookMin = 111 },
		"slot":          func(a, b *Plan) { b.Days[1].Dishes = nil },
		"portion":       func(a, b *Plan) { b.Days[1].Dishes[0].Portions = .5 },
		"energy":        func(a, b *Plan) { b.Days[1].Kcal -= 5 },
		"personal goal": func(a, b *Plan) { b.Days[1].PerMember = []float64{550} },
		"wanted":        func(a, b *Plan) { a.Days[1].Dishes[0].WhyCode.Wanted = "rice" },
		"picked":        func(a, b *Plan) { a.Days[1].Dishes[0].Picked = true },
		"style":         func(a, b *Plan) { a.Days[1].Dishes[0].DinnerStyles = []string{"georgian"} },
		"exclude":       func(a, b *Plan) { a.Params.ExcludeRecipes = []string{"c"} },
		"side":          func(a, b *Plan) { b.Days[1].Dishes[0].Side = &Side{RecipeID: "a"} },
		"exact repeat": func(a, b *Plan) {
			a.Days = append(a.Days, b.Days[1])
			b.Days = append(b.Days, b.Days[1])
		},
	} {
		a, b := cloneDays(before), cloneDays(after)
		change(&a, &b)
		if c.preferVariety(a, b) {
			t.Errorf("принята неделя с ухудшением %q", name)
		}
	}
	before.Budget = Budget{Value: 90, TargetWeek: 90}
	if c.needsVariety(before) {
		t.Fatal("при превышении бюджета нужен только проход по цене")
	}
	before.Budget = Budget{}
	before.Days[1].Dishes[0].Leftover = true
	before.Days = append(before.Days, Day{Skipped: true, Dishes: before.Days[0].Dishes})
	if c.needsVariety(before) {
		t.Fatal("разогрев и дни вне дома не должны считаться повторами")
	}
}

// Обе сборки используют те же цены, дату, предпочтения и seed.
func TestVarietyBuild(t *testing.T) {
	c := testCatalog(t)
	p := baseParams()
	p.Kids, p.BudgetValue, p.KcalTarget = nil, 0, 2000
	p = c.Normalize(p)
	var checked, selected int
	for seed := int64(1); seed <= 36; seed++ {
		p.BuyPantry = seed%2 == 0
		before := c.buildWeek(p, seed, 0, nil, 0)
		if !c.needsVariety(before) {
			continue
		}
		checked++
		after := c.build(p, seed, 0, nil)
		if after.Params.variety || after.Totals.Cost > before.Totals.Cost || !varietyEnergyOK(before, after) {
			t.Fatalf("seed %d, остался внутренний флаг или ухудшились чек и калории", seed)
		}
		if c.varietyCounts(before) != c.varietyCounts(after) {
			selected++
			if !c.preferVariety(before, after) {
				t.Fatalf("seed %d, второй вариант не прошёл проверку", seed)
			}
		}
	}
	t.Logf("сравнений %d, одобренных замен %d", checked, selected)
}
