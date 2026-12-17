package planner

import (
	"math"
	"slices"
)

// В дешёвом варианте можно повторить рецепт. Разносим такие повторы по
// неделе целыми днями, сохраняя калорийность каждого дня и состав чека.
// Не трогаем заданный порядок ужинов, заготовки и блюда на два дня.
func (c *Catalog) spaceRepeats(plan *Plan) {
	p := plan.Params
	if len(p.Kids) > 0 || p.Prep != PrepNone || len(p.DinnerPrefs) > 0 {
		return
	}
	days := plan.Days
	type meal struct{ id, base, family string }
	var order []int
	var meals [][]meal
	for i, day := range days {
		if day.Skipped || len(day.Dishes) != len(p.Slots) {
			return
		}
		var row []meal
		for _, d := range day.Dishes {
			if d.Leftover || d.Batch || d.Picked {
				return
			}
			r := c.RecipeByID[d.RecipeID]
			row = append(row, meal{d.RecipeID, mainIngredient(r), recipeFamily(r.Title, true)})
		}
		order = append(order, i)
		meals = append(meals, row)
	}
	// Всего семь дней. Считаем каждую пару один раз и отсекаем
	// перестановки, в которых повторов уже не меньше, чем в лучшей.
	var penalty [7][7]int
	if len(days) != len(penalty) {
		return
	}
	best := 0
	for i, row := range meals {
		for j := 0; j < i; j++ {
			for k, a := range row {
				b := meals[j][k]
				switch {
				case a.id == b.id:
					penalty[i][j] += 4
				case a.family != "" && a.family == b.family:
					penalty[i][j] += 2
				case a.base != "" && a.base == b.base:
					penalty[i][j]++
				}
			}
			penalty[j][i] = penalty[i][j]
		}
		if i > 0 {
			best += penalty[i-1][i]
		}
	}
	var result []int
	var search func(int, int)
	search = func(pos, cost int) {
		if cost >= best {
			return
		}
		if pos == len(order) {
			best, result = cost, slices.Clone(order)
			return
		}
		for j := pos; j < len(order); j++ {
			idx := order[j]
			if pos < 5 && idx >= 5 && days[idx].CookMin > days[pos].CookMin {
				continue
			}
			next := cost
			if pos > 0 {
				next += penalty[order[pos-1]][idx]
			}
			order[pos], order[j] = order[j], order[pos]
			search(pos+1, next)
			order[pos], order[j] = order[j], order[pos]
		}
	}
	search(0, 0)
	if result == nil {
		return
	}
	original := slices.Clone(days)
	for i, j := range result {
		days[i].Dishes = original[j].Dishes
	}
	c.finish(plan)
}

// Дополнительный штраф действует только во втором варианте. Семейство
// не запрещается даже в узкой подборке. Доедания не получают метку cook.
func varietyPenalty(r Recipe, _ int, mains map[int][]string) float64 {
	if len(mains) == 0 {
		return 0
	}
	family := recipeFamily(r.Title, true)
	if family == "" {
		return 0
	}
	key := "cook:" + family
	n := 0
	for _, entries := range mains {
		for _, entry := range entries {
			if entry == key {
				n++
			}
		}
	}
	return 1.15 * float64(min(n, 3))
}

// Сопоставляем только продукты, измеряемые в граммах. Порог на порцию
// отличает основу от небольшой добавки. Порядок в списке не важен.
func sideBase(ri RecipeIngredient) string {
	id := ri.IngredientID
	switch id {
	case "rice_round", "rice_basmati", "arborio":
		id = "rice"
	case "potato_baby":
		id = "potato"
	case "cabbage_red":
		id = "cabbage"
	case "beet_boiled":
		id = "beet"
	}
	switch id {
	case "rice", "buckwheat", "bulgur", "pasta", "quinoa", "couscous", "pearl_barley", "millet", "lentils":
		if ri.Amount >= 30 {
			return id
		}
	case "potato", "carrot", "cabbage", "beet", "pumpkin", "zucchini", "cauliflower", "broccoli",
		"eggplant", "green_beans", "sweet_potato", "mushrooms", "peas_frozen":
		if ri.Amount >= 60 {
			return id
		}
	}
	return ""
}

func sameSideBase(main, side Recipe) bool {
	for _, a := range side.Ingredients {
		if id := sideBase(a); id != "" {
			for _, b := range main.Ingredients {
				if sideBase(b) == id {
					return true
				}
			}
		}
	}
	return false
}

// Каждое число — отдельное ограничение. Редкие названия не компенсируют
// повтор одного ID, а пропуск дня и разогрев вчерашнего не считаются готовкой.
type varietyCounts struct {
	repeats, families, adjacent, triples int
	sameBase, sideRepeats, missingSide   int
}

func (c *Catalog) varietyCounts(plan Plan) varietyCounts {
	var out varietyCounts
	seen := map[string]bool{}
	sides := map[string]bool{}
	type familyCount struct{ last, n int }
	families := map[string]familyCount{}
	for i, day := range plan.Days {
		if day.Skipped {
			continue
		}
		for _, dish := range day.Dishes {
			if dish.Leftover {
				continue
			}
			if seen[dish.RecipeID] {
				out.repeats++
			}
			seen[dish.RecipeID] = true
			r := c.RecipeByID[dish.RecipeID]
			if dish.Side != nil {
				if sides[dish.Side.RecipeID] {
					out.sideRepeats++
				}
				sides[dish.Side.RecipeID] = true
				if sameSideBase(r, c.RecipeByID[dish.Side.RecipeID]) {
					out.sameBase++
				}
			} else if NeedsSide(r) {
				out.missingSide++
			}
			if key := recipeFamily(r.Title, true); key != "" {
				f := families[key]
				if f.n > 0 {
					out.families++
					if i-f.last <= 1 {
						out.adjacent++
					}
				}
				if f.n >= 2 {
					out.triples++
				}
				families[key] = familyCount{i, f.n + 1}
			}
		}
	}
	return out
}

// Подбор ограничен одним дополнительным вариантом. На неделе без
// повторений или при нехватке бюджета этот проход не нужен.
func (c *Catalog) needsVariety(plan Plan) bool {
	if plan.Params.variety || plan.Occasion != nil || plan.Basket != nil || plan.Portions <= 0 ||
		(plan.Budget.Value > 0 && plan.Totals.Cost > plan.Budget.TargetWeek) {
		return false
	}
	v := c.varietyCounts(plan)
	return v.families > 0 || v.sameBase > 0
}

// Держим каждый день в том же коридоре, что и при оптимизации цены.
// Для каждого взрослого сравниваем только его приёмы пищи дома.
func varietyEnergyOK(before, after Plan) bool {
	daily := weeklyEnergy(before.Params, before.Goal)
	delta := make([]float64, len(before.Members)+1)
	check := func(index int, goal, a, b float64) bool {
		if goal <= 0 {
			return true
		}
		oldErr, newErr := math.Abs(a-goal), math.Abs(b-goal)
		delta[index] += newErr - oldErr
		return newErr <= max(.10*goal, oldErr)
	}
	for i, a := range before.Days {
		if a.Skipped {
			continue
		}
		b := after.Days[i]
		slots := swapSlots(before.Params, before.SlotPortions, i)
		target := func(kcal float64, eats []string) float64 {
			sum := 0.0
			for _, s := range slots {
				if len(eats) == 0 || slices.Contains(eats, s) {
					sum += energyTarget(Day{}, s, slots, kcal)
				}
			}
			return sum
		}
		if !check(0, target(daily, nil), a.Kcal, b.Kcal) {
			return false
		}
		for j, m := range before.Members {
			if m.Kcal > 0 && (j >= len(a.PerMember) || j >= len(b.PerMember) ||
				!check(j+1, target(m.Kcal, m.Slots), a.PerMember[j], b.PerMember[j])) {
				return false
			}
		}
	}
	// Маленькие отклонения внутри коридора тоже не должны накопиться за неделю.
	return !slices.ContainsFunc(delta, func(v float64) bool { return v > 1e-6 })
}

func (c *Catalog) preferVariety(before, after Plan) bool {
	if len(before.Days) != len(after.Days) || after.Totals.Cost > before.Totals.Cost ||
		after.Totals.CookMin*10 > before.Totals.CookMin*11 {
		return false
	}
	a, b := c.varietyCounts(before), c.varietyCounts(after)
	if a == b || b.repeats > a.repeats || b.families > a.families || b.adjacent > a.adjacent ||
		b.triples > a.triples || b.sameBase > a.sameBase || b.sideRepeats > a.sideRepeats || b.missingSide > a.missingSide {
		return false
	}
	e := c.effective(before.Params)
	wants := map[string]int{}
	for i, prev := range before.Days {
		next := after.Days[i]
		if prev.Skipped != next.Skipped {
			return false
		}
		if prev.Skipped {
			continue
		}
		if len(prev.Dishes) != len(next.Dishes) {
			return false
		}
		for _, old := range prev.Dishes {
			j := dishIndex(next, old.Slot)
			if j < 0 {
				return false
			}
			d := next.Dishes[j]
			if old.Picked != d.Picked || old.Picked && old.RecipeID != d.RecipeID {
				return false
			}
			r, ok := c.RecipeByID[d.RecipeID]
			if !ok || r.Slot != old.Slot || !c.allowed(r, e) || (!d.Picked && !weeklyCandidate(r, before.Params, nil)) {
				return false
			}
			if !slices.Equal(old.DinnerStyles, d.DinnerStyles) || !matchesSwapDinner(before.Params, old, r) {
				return false
			}
			base := dayPortions(before.Params, before.SlotPortions, i, d.Slot)
			if base <= 0 || math.Abs(after.portionsForDish(d)-base*max(1, d.PortionScale)) > .001 {
				return false
			}
			if d.Side != nil {
				s, ok := c.RecipeByID[d.Side.RecipeID]
				if !ok || !NeedsSide(r) || !weeklySide(s) || !SidePairs(s, r) || !c.allowed(s, e) {
					return false
				}
			}
			wants[old.WhyCode.Wanted]++
			wants[d.WhyCode.Wanted]--
		}
	}
	for id, lost := range wants {
		if id != "" && lost > 0 {
			return false
		}
	}
	return varietyEnergyOK(before, after)
}
