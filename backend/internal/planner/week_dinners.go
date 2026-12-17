package planner

// Подбор и экономия на упаковках должны видеть одни и те же ужины.
// Строим расписание один раз по уже проверенным рецептам этой семьи.
type dinnerPools struct {
	active    bool
	meals     [7][]Recipe
	requested [7]dinnerMask
}

func weeklyDinners(p Params, pool []Recipe) dinnerPools {
	var out dinnerPools
	if len(p.DinnerPrefs) == 0 || len(pool) == 0 {
		return out
	}
	tags := dinnerPoolTags(pool)
	s := scheduleDinners(p, pool, tags)
	out.active = true
	// Дни с одинаковыми пожеланиями могут читать один и тот же срез.
	// prepPool и preferredPool исходную последовательность не меняют.
	byChoice := make(map[dinnerNight][]Recipe)
	for day, night := range s {
		out.requested[day] = night.requested
		if night.impossible {
			continue
		}
		if night.requested == 0 {
			out.meals[day] = pool
			continue
		}
		options, found := byChoice[night]
		if !found {
			for i, m := range tags {
				if m&night.requested == night.want {
					options = append(options, pool[i])
				}
			}
			byChoice[night] = options
		}
		if len(options) == 0 && !s.strict(day) {
			options = pool
		}
		out.meals[day] = options
	}
	return out
}

func (d *dinnerPools) candidates(pool []Recipe, day int, slot string) []Recipe {
	if slot == "dinner" && d.active {
		return d.meals[day]
	}
	return pool
}

func (d *dinnerPools) mark(dish *Dish, day int, r Recipe) {
	if dish.Slot == "dinner" && d.requested[day] != 0 {
		dish.DinnerStyles = (dinnerTags(r) & d.requested[day]).styles()
	}
}

type dinnerSwapFilter struct {
	table  dinnerNight
	copied dinnerMask
	avoid  dinnerMask
}

// Не пересобираем очередь недели из-за одной замены. В личном плане
// можно выбрать любую кухню из набора каждого, чья очередь была сегодня.
// У копии нет личных настроек, сохраняем все метки исходного блюда.
func dinnerSwapRule(p Params, current Dish, day int) (rule dinnerSwapFilter) {
	if current.Slot != "dinner" {
		return rule
	}
	marked := dinnerBits(current.DinnerStyles)
	n := 0
	for _, g := range dinnerGroups(p) {
		if day < 0 || day >= len(g.days) || !g.days[day] {
			continue
		}
		rule.table.requested |= g.mask
		if g.freq == "only" || marked&g.mask != 0 {
			rule.table.required[n] = g.mask
			n++
		} else if g.freq == "once" || g.freq == "twice" {
			rule.avoid |= g.mask
		}
	}
	rule.copied = marked &^ rule.table.requested
	return rule
}

func (r dinnerSwapFilter) allows(recipe Recipe) bool {
	if r.table.requested|r.copied == 0 {
		return true
	}
	tags := dinnerTags(recipe)
	return tags&r.copied == r.copied && tags&r.avoid == 0 && r.table.accepts(tags)
}

func (r dinnerSwapFilter) styles(recipe Recipe) []string {
	if r.table.requested|r.copied == 0 {
		return nil
	}
	return (dinnerTags(recipe) & (r.table.requested | r.copied)).styles()
}

func matchesSwapDinner(p Params, current Dish, r Recipe) bool {
	return dinnerSwapRule(p, current, 0).allows(r)
}

// Если наборы «только» не пересекаются после ограничений семьи,
// API не должен сохранять неполную или неверно подписанную неделю.
func (p Plan) MissingRequiredDinner() bool {
	groups := dinnerGroups(p.Params)
	if len(groups) == 0 {
		return false
	}
	for i, day := range p.Days {
		if day.Skipped || dayPortions(p.Params, p.SlotPortions, i, "dinner") <= 0 {
			continue
		}
		night := dinnerTable(groups, i)
		if night.required[0] == 0 {
			continue
		}
		n := dishIndex(day, "dinner")
		if n < 0 || !night.accepts(dinnerBits(day.Dishes[n].DinnerStyles)) {
			return true
		}
	}
	return false
}
