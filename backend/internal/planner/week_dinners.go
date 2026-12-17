package planner

import "slices"

// Подбор и экономия на упаковках должны видеть одни и те же ужины.
// Строим расписание один раз по уже проверенным рецептам этой семьи.
type dinnerPools struct {
	active bool
	meals  [7][]Recipe
	styles [7][]string
}

func weeklyDinners(p Params, pool []Recipe) dinnerPools {
	var out dinnerPools
	if len(p.DinnerPrefs) == 0 || len(pool) == 0 {
		return out
	}
	s := makeDinnerSchedule(p, pool)
	out.active = true
	// Дни с одинаковыми пожеланиями могут читать один и тот же срез.
	// prepPool и preferredPool исходную последовательность не меняют.
	byChoice := make(map[dinnerNight][]Recipe)
	for day := range out.meals {
		options, found := byChoice[s[day]]
		if !found {
			for i := range pool {
				if s.allows(day, pool[i]) {
					options = append(options, pool[i])
				}
			}
			byChoice[s[day]] = options
		}
		if len(options) > 0 {
			out.meals[day] = options
			out.styles[day] = s.styles(day)
		} else if !s.strict(day) {
			// Нет совпадения с пожеланием. Ограничения семьи остаются.
			out.meals[day] = pool
		}
	}
	return out
}

func (d *dinnerPools) candidates(pool []Recipe, day int, slot string) []Recipe {
	if slot == "dinner" && d.active {
		return d.meals[day]
	}
	return pool
}

func (d *dinnerPools) mark(dish *Dish, day int) {
	if dish.Slot == "dinner" {
		dish.DinnerStyles = slices.Clone(d.styles[day])
	}
}

// При перестановке, повторе и замене сохраняем выбор самого ужина.
// Повторный запуск расписания здесь мог бы поменять очередь всей семьи.
func matchesSwapDinner(p Params, current Dish, r Recipe) bool {
	if current.Slot != "dinner" {
		return true
	}
	// У копии по общей ссылке пожелания отдельных людей удалены.
	// Указанные на самом блюде метки всё равно должны быть правдивыми.
	tags := dinnerTags(r)
	for _, style := range current.DinnerStyles {
		if tags&dinnerBit(style) == 0 {
			return false
		}
	}
	for _, pref := range p.DinnerPrefs {
		matches := tags&dinnerBit(pref.Style) != 0
		if pref.Frequency == "only" && !matches {
			return false
		}
		if matches && (pref.Frequency == "once" || pref.Frequency == "twice") &&
			!slices.Contains(current.DinnerStyles, pref.Style) {
			return false
		}
	}
	return true
}

// Не сохраняем неполную неделю при конфликте обязательных кухонь,
// ограничений по составу или доступной техники.
func (p Plan) MissingRequiredDinner() bool {
	for _, pref := range p.Params.DinnerPrefs {
		if pref.Frequency != "only" {
			continue
		}
		for i, day := range p.Days {
			if day.Skipped || dayPortions(p.Params, p.SlotPortions, i, "dinner") <= 0 {
				continue
			}
			n := dishIndex(day, "dinner")
			if n < 0 || !slices.Contains(day.Dishes[n].DinnerStyles, pref.Style) {
				return true
			}
		}
	}
	return false
}
