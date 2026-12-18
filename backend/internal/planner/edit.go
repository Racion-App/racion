package planner

import (
	"fmt"
	"slices"
	"time"

	"racion/internal/i18n"
)

// Правки готовой недели без пересборки: день «не дома», перестановка блюд между днями, повтор недели.
// Подбор не трогаем — меняем ячейки и пересчитываем список покупок и итоги (finish).

// cloneDays — копия дней, чтобы не трогать план, пришедший по значению со общими слайсами.
func cloneDays(plan Plan) Plan {
	days := make([]Day, len(plan.Days))
	for i, d := range plan.Days {
		d.Dishes = slices.Clone(d.Dishes)
		days[i] = d
	}
	plan.Days = days
	return plan
}

// SetSkip помечает день общего стола как «не дома». Расписание отдельного
// питания детей, включая прикорм и ланчбоксы, остаётся в меню и в покупках.
func (c *Catalog) SetSkip(plan Plan, day int, skip bool) (Plan, error) {
	if day < 0 || day >= len(plan.Days) {
		return plan, fmt.Errorf("day out of range")
	}
	plan = cloneForSwap(plan)
	if plan.Days[day].Skipped != skip {
		plan.ScheduleEdits++
	}
	plan.Days[day].Skipped = skip
	c.finish(&plan)
	return plan, nil
}

// Если пропущена часть пары, оставшийся обед готовим один раз, в его день.
// Обновляем и само меню: рецепт, заготовки и покупки используют одни флаги.
// В сохранённых неделях пропуск мог появиться до введения BatchPaused.
func (c *Catalog) syncSkippedBatches(plan *Plan, lang i18n.Lang) {
	for d := 0; d+1 < len(plan.Days); d++ {
		first, next := &plan.Days[d], &plan.Days[d+1]
		skip := first.Skipped || next.Skipped
		for i := range first.Dishes {
			a := &first.Dishes[i]
			if !a.BatchPaused && !(a.Batch && skip) {
				continue
			}
			j := dishIndex(*next, a.Slot)
			if j < 0 {
				a.BatchPaused = false
				continue
			}
			b := &next.Dishes[j]
			if a.BatchPaused {
				// Пока день пропущен, человек мог заменить блюдо или гарнир.
				if a.RecipeID != b.RecipeID || b.Batch || b.BatchPaused || b.Leftover ||
					(a.Side == nil) != (b.Side == nil) || a.Side != nil && a.Side.RecipeID != b.Side.RecipeID ||
					plan.portionsForDish(*a) != plan.portionsForDish(*b) {
					a.BatchPaused = false
					continue
				}
				if !skip {
					a.BatchPaused, a.Batch, a.WhyCode.Batch = false, true, true
					a.Why = c.renderWhy(a.WhyCode, lang)
					*b = asLeftover(*b, lang)
				}
				continue
			}
			if !b.Leftover || a.RecipeID != b.RecipeID {
				continue
			}
			a.BatchPaused, a.Batch, a.WhyCode.Batch = true, false, false
			a.Why = c.renderWhy(a.WhyCode, lang)
			b.Leftover, b.WhyCode, b.Why = false, a.WhyCode, a.Why
			if pi, ok := prepAllowed(plan.Params.Prep, c.RecipeByID[b.RecipeID], d+1); ok && plan.Params.Prep != PrepNone {
				b.Prep = &pi
			}
		}
	}
}

// Move меняет местами блюда одного приёма в двух днях. Суп на два дня (батч и его остаток) не двигаем:
// пара должна остаться соседями — такое проще заменить.
func (c *Catalog) Move(plan Plan, from, to int, slot string) (Plan, error) {
	if from < 0 || from >= len(plan.Days) || to < 0 || to >= len(plan.Days) || from == to {
		return plan, fmt.Errorf("plan.move.days")
	}
	fi, ti := dishIndex(plan.Days[from], slot), dishIndex(plan.Days[to], slot)
	if fi < 0 || ti < 0 {
		return plan, fmt.Errorf("no dish in that cell")
	}
	a, b := plan.Days[from].Dishes[fi], plan.Days[to].Dishes[ti]
	if a.Batch || a.Leftover || b.Batch || b.Leftover {
		return plan, fmt.Errorf("plan.move.batch")
	}
	plan = cloneForSwap(plan)
	a.BatchPaused, b.BatchPaused = false, false
	// Если переносим завтрак между буднями и выходными, ребёнок может
	// есть в школе в один из дней. Размер готовки относится к новому дню.
	if len(plan.Params.Kids) > 0 && plan.SlotPortions[slot] > 0 {
		a.Portions = dayPortions(plan.Params, plan.SlotPortions, to, slot)
		b.Portions = dayPortions(plan.Params, plan.SlotPortions, from, slot)
	}
	plan.Days[from].Dishes[fi], plan.Days[to].Dishes[ti] = b, a
	plan.ScheduleEdits++
	c.finish(&plan)
	return plan, nil
}

// Repeat — та же неделя с новыми датами: любимую неделю можно «заморозить» и повторять.
// Отклонённые замены и пропуски дней сбрасываются; покупки у новой недели свои.
func (c *Catalog) Repeat(plan Plan, start string) (Plan, error) {
	t, err := time.Parse("2006-01-02", start)
	if err != nil || t.Weekday() != time.Monday {
		return plan, fmt.Errorf("plan.repeat.monday")
	}
	plan = cloneForSwap(plan)
	plan.ID = ""
	if plan.Occasion == nil {
		c.updateRepeatedEnergy(&plan, t)
	}
	plan.Params.StartDate = start
	plan.Rejected = map[string][]string{}
	plan.Swaps = 0
	plan.ScheduleEdits = 0
	plan.Family = nil
	for d := range plan.Days {
		plan.Days[d].Date = t.AddDate(0, 0, d).Format("2006-01-02")
		plan.Days[d].Skipped = false
	}
	plan.GeneratedAt = time.Now().UTC().Format(time.RFC3339)
	c.finish(&plan)
	return plan, nil
}

// При повторе оставляем выбранные блюда и расписание, но не переносим
// расчёт EER в другую возрастную группу. Меняются только общие порции.
func (c *Catalog) updateRepeatedEnergy(plan *Plan, start time.Time) {
	p := &plan.Params
	expired := false
	for i := range p.Kids {
		k := &p.Kids[i]
		if k.EER == 0 {
			continue
		}
		if k.AgeAt == "" && len(p.StartDate) >= 7 {
			k.AgeAt = p.StartDate[:7]
		}
		applied := p.eerFactor(*k) > 0
		k.grow(start)
		if applied && k.EER == 0 {
			expired = true
		}
	}
	if !expired {
		return
	}
	plan.Portions, plan.SlotPortions = Portions(*p), slotPortions(*p)
	plan.Budget = c.budget(*p, plan.Portions)
	for d, day := range plan.Days {
		for i := range day.Dishes {
			dish := &day.Dishes[i]
			if dish.Portions > 0 {
				dish.Portions = dayPortions(*p, plan.SlotPortions, d, dish.Slot)
			}
		}
	}
}
