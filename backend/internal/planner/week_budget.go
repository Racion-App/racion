package planner

import (
	"math"
	"math/rand"
	"slices"
)

// Проверяем цену и калорийность замены до применения обычного рейтинга.
type savingLimit struct {
	repeat    bool    // при тесном бюджете можно приготовить блюдо ещё один раз
	removable float64 // насколько уменьшится чек, если убрать текущее блюдо
	ideal     float64 // недостающие калории этого дня без блюда
	tolerance float64
}

// После подбора всей недели уже видно, какие упаковки понадобились лишь
// однажды. За один проход ищем более дешёвые замены, начиная с самых
// дорогих. Не разбиваем обед на два дня и не меняем выбор пользователя.
func (c *Catalog) saveOnPacks(plan *Plan, pools map[string][]Recipe, dinners dinnerPools, need map[string]float64, used map[string]int, ct *cart, pr pricer, daily, shareSum float64, repeat bool, rng *rand.Rand) {
	p, b := plan.Params, plan.Budget
	type cell struct {
		day, index int
		saving     float64
	}
	var options []cell
	// Удаляем или возвращаем блюдо целиком, включая гарнир. Если количество
	// не пересекает границу упаковки, экономия на продукте нулевая.
	change := func(d Dish, sign float64) float64 {
		price := 0.0
		update := func(r Recipe) {
			for _, ri := range r.Ingredients {
				id := ri.IngredientID
				amount := ri.Amount * plan.portionsForDish(d)
				old := need[id]
				need[id] += sign * amount
				price += addedCost(pr, c.Ingredients[id], min(old, need[id]), amount, p.Have)
			}
		}
		update(c.RecipeByID[d.RecipeID])
		if d.Side != nil {
			update(c.RecipeByID[d.Side.RecipeID])
		}
		return pr.round(price)
	}
	for d, day := range plan.Days {
		for i, dish := range day.Dishes {
			if dish.Batch || dish.Leftover || dish.Own || dish.Picked || dish.WhyCode.Wanted != "" || dish.WhyCode.Favorite ||
				slices.Contains(p.CollectionIDs, dish.RecipeID) || slices.Contains(p.Liked, dish.RecipeID) {
				continue
			}
			saving := change(dish, -1)
			change(dish, 1)
			if saving > 0 {
				options = append(options, cell{d, i, saving})
			}
		}
	}
	slices.SortStableFunc(options, func(a, b cell) int {
		if a.saving > b.saving {
			return -1
		}
		if a.saving < b.saving {
			return 1
		}
		return 0
	})
	ct.need = need
	for _, opt := range options {
		if plan.Totals.Cost <= b.TargetWeek {
			break
		}
		d := opt.day
		day := &plan.Days[d]
		cur := day.Dishes[opt.index]
		slot := cur.Slot
		limit := savingLimit{repeat: repeat, removable: change(cur, -1)}
		if limit.removable <= 0 {
			change(cur, 1)
			continue
		}
		slots := swapSlots(p, plan.SlotPortions, d)
		// При неполном дне защищаем калорийность выбранных приёмов.
		var target float64
		for _, s := range slots {
			target += energyTarget(Day{}, s, slots, daily)
		}
		limit.ideal = target - day.Kcal + cur.Kcal
		limit.tolerance = max(.045*target, math.Abs(target-day.Kcal))
		mains := map[int][]string{}
		for j, dd := range plan.Days {
			for k, x := range dd.Dishes {
				if j != d || k != opt.index {
					noteMeal(mains, j, c.RecipeByID[x.RecipeID], x.Leftover)
				}
			}
		}
		tg := targets{repair: &limit, goal: plan.Goal.Level, cost: b.PerDay * slotShare[slot] / shareSum, kcal: energyTarget(*day, slot, slots, daily),
			have: p.Have, wants: p.Wants, liked: p.Liked, meh: p.Meh, coll: p.CollectionIDs, favs: p.Favorites, compact: p.Compact, packWeight: 1.75, portionLimit: weeklyPortionLimit(p)}
		tg.economy, tg.premium = budgetMode(b.PerDay, pr.country)
		if tg.portionLimit > normalPortionLimit {
			tg.packWeight = 4
			if repeat {
				tg.packWeight = 10
			}
		}
		portions := dayPortions(p, plan.SlotPortions, d, slot)
		tg.variety = p.variety
		tg.cuisines = mealCuisines(p, d, slot)
		tg.taste = p.mealTaste(d, slot)
		pool := dinners.candidates(pools[slot], d, slot)
		s, ok := c.pick(prepPool(p.Prep, pool, d), d, slot, portions, pr, tg, used, mains, ct, rng)
		if !ok {
			change(cur, 1)
			continue
		}
		next := c.weeklyDish(s, slot, portions, pr)
		dinners.mark(&next, d, s.r)
		if next.Portions == 0 && portions != plan.SlotPortions[slot] {
			next.Portions = portions
		}
		if pi, ok := prepAllowed(p.Prep, s.r, d); ok && p.Prep != PrepNone {
			next.Prep = &pi
		}
		// Повторная проверка суммы с учётом всех строк одного продукта.
		if change(next, 1) >= limit.removable {
			change(next, -1)
			change(cur, 1)
			continue
		}
		used[cur.RecipeID]--
		used[s.r.ID]++
		s.r.Batch = false
		next.Why, next.WhyCode = c.why(s, tg, pr.lang)
		if s.wanted != "" {
			ct.wanted[s.wanted]++
		}
		day.Dishes[opt.index] = next
		c.finish(plan)
	}
}
