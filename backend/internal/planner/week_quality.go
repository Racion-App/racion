package planner

import (
	"math"
	"racion/internal/i18n"
	"slices"
	"strings"
)

// Отбор по составу и назначению блюда идёт после проверки ограничений
// семьи. Пожелание продукта не означает выбор конкретного блюда.
func weeklyCandidate(r Recipe, p Params, picks map[string]bool) bool {
	if r.IsJar() || IsSide(r) || isKidRecipe(r) {
		return false
	}
	if yes, seen := picks[r.ID]; seen {
		return yes
	}
	return r.Own || slices.Contains(p.CollectionIDs, r.ID) || slices.Contains(p.Favorites, r.ID) ||
		slices.Contains(p.Liked, r.ID) || everydayPenalty(r) < everydayUnsuitable
}

// Когда цели нет, используем те же размеры порций и аппетит, что в
// memberFactors. Этот ориентир не показывается как личная норма.
func weeklyEnergy(p Params, goal Goal) float64 {
	if goal.KcalTarget > 0 || len(p.Members) == 0 {
		return goal.KcalTarget
	}
	mean, _ := adultEnergy(p)
	return mean
}

// Бюджет можно целиком потратить на ужины. Переносить на них все калории
// дня нельзя. Только при трёх основных приёмах распределяем весь ориентир.
func energyTarget(d Day, slot string, slots []string, daily float64) float64 {
	var total, remaining, done float64
	for _, s := range slots {
		total += slotShare[s]
		if i := dishIndex(d, s); i >= 0 && s != slot {
			done += d.Dishes[i].Kcal
		} else {
			remaining += slotShare[s]
		}
	}
	if remaining <= 0 || daily <= 0 {
		return 0
	}
	if slices.Contains(slots, "breakfast") && slices.Contains(slots, "lunch") && slices.Contains(slots, "dinner") {
		daily /= total
	}
	// После лёгкого обеда добираем за ужином, но не превращаем последний
	// перекус в замену пропущенному обеду.
	corrected := (daily*total - done) / remaining
	return slotShare[slot] * max(.75*daily, min(1.35*daily, corrected))
}

func asLeftover(dish Dish, lang i18n.Lang) Dish {
	dish.Batch = false
	dish.Leftover = true
	dish.Prep = nil
	dish.WhyCode = WhyCode{Leftover: true}
	dish.Why = i18n.T(lang, "why.leftover")
	return dish
}

// Сколько добавит к чеку именно это блюдо. Как в finish, сначала
// списываем домашний запас, затем округляем развес или целые упаковки.
func addedCost(pr pricer, ing Ingredient, before, add float64, have []string) float64 {
	if pr.atHome(ing) || ing.Pack <= 0 || add <= 0 {
		return 0
	}
	if slices.Contains(have, ing.ID) {
		before -= ing.Pack
	}
	pack, _ := pr.packPrice(ing)
	cost := func(n float64) float64 {
		if n <= 1e-9 {
			return 0
		}
		if ing.Loose {
			return pr.round(roundUp(n, looseStep(ing)) * pack / ing.Pack)
		}
		return pr.round(max(1, math.Ceil(n/ing.Pack-1e-9)) * pack)
	}
	return cost(before+add) - cost(before)
}

const normalPortionLimit = 1.35

// Только явная цель выше старшего пресета расширяет диапазон порций.
// Доли детей заданы отдельно и не должны расти вместе с целью взрослого.
func weeklyPortionLimit(p Params) float64 {
	if len(p.Kids) > 0 {
		return 1
	}
	target := p.KcalTarget
	if slices.ContainsFunc(p.Members, func(m Member) bool { return m.KcalTarget > 0 }) {
		_, target = adultEnergy(p)
	}
	extra := max(0, target-GoalKcal["gain"])
	return min(3.5, normalPortionLimit+math.Ceil(extra/50)/20)
}

func (c *Catalog) portionScale(r Recipe, kcal, want, limit, portions float64) float64 {
	large := limit > normalPortionLimit
	if kcal <= 0 || want < kcal*1.08 || (r.Slot == "snack" && !large) || NeedsSide(r) || r.Own {
		return 1
	}
	var pieces []float64
	var weight float64
	for _, ri := range r.Ingredients {
		if c.Ingredients[ri.IngredientID].Unit == "pcs" {
			if !large {
				return 1
			}
			// Не превращаем омлет из двух яиц в омлет из семи на одного.
			if ri.IngredientID == "eggs" && ri.Amount > 0 {
				limit = min(limit, 4/ri.Amount)
			}
			pieces = append(pieces, ri.Amount*portions)
		} else {
			weight += ri.Amount
		}
	}
	// Для больших целей предпочитаем более плотные блюда. Не раздуваем
	// суп до нескольких литров. Объём считаем до готовки, г и мл вместе.
	if large && weight > 0 {
		limit = min(limit, math.Floor(900/weight*20)/20)
	}
	ratio := want / kcal
	if len(pieces) == 0 {
		return max(1, min(limit, math.Round(ratio*20)/20))
	}
	// Увеличиваем рецепт с яйцами только до целого числа штук на всех.
	best := 1.0
	for step := 21; float64(step)/20 <= limit; step++ {
		scale := float64(step) / 20
		if math.Abs(scale-ratio) < math.Abs(best-ratio) && !slices.ContainsFunc(pieces, func(n float64) bool {
			return math.Abs(n*scale-math.Round(n*scale)) > 1e-8
		}) {
			best = scale
		}
	}
	return best
}

func (c *Catalog) weeklyDish(s scored, slot string, portions float64, pr pricer) Dish {
	d := c.dish(s.r, slot, pr)
	if s.scale > 1 {
		k, p, f, b := c.Nutrition(s.r)
		d.PortionScale = s.scale
		d.Portions = portions * s.scale
		d.Kcal, d.Protein, d.Fat, d.Carb = math.Round(k*s.scale), math.Round(p*s.scale), math.Round(f*s.scale), math.Round(b*s.scale)
		d.Cost = pr.round(c.costPerPortion(s.r, pr) * s.scale)
	}
	return d
}

// В каталоге есть разные рецепты одного блюда. Первым ингредиентом
// блинов бывает и молоко, и мука, поэтому одного mainIngredient мало.
func mealFamily(r Recipe) string {
	return recipeFamily(r.Title, false)
}

func recipeFamily(title string, extended bool) string {
	title = strings.ToLower(title)
	if extended {
		switch {
		case strings.Contains(title, "хот-дог"), strings.Contains(title, "хот дог"):
			return "хот-дог"
		case strings.Contains(title, "рулет") && strings.Contains(title, "из лаваша"):
			return "рулет из лаваша"
		case strings.Contains(title, "блинный пирог"), strings.Contains(title, "блинная запеканка"):
			return "блины"
		case strings.Contains(title, "салат") && strings.Contains(title, "крабов"):
			return "крабовый салат"
		case strings.Contains(title, "тофу") && strings.Contains(title, "рисовой лапшой"):
			return "тофу с рисовой лапшой"
		}
	}
	for word := range strings.FieldsFuncSeq(title, func(ch rune) bool {
		return ch == ' ' || ch == '-' || ch == ',' || (extended && (ch == '«' || ch == '»' || ch == '"' || ch == ':'))
	}) {
		if extended {
			switch word {
			case "пышки", "блин", "овсяноблин", "овсяноблины":
				return "блины"
			case "бургеры":
				return "бургер"
			case "мимоза", "хачапури", "хинкали", "лобио", "карри", "ризотто", "лазанья", "бургер", "паста",
				"окрошка", "солянка", "рассольник", "винегрет", "чебуреки", "кесадилья", "наггетсы", "оливье", "круассан", "сэндвич", "шницель":
				return word
			}
		}
		switch word {
		case "блины", "блинчики", "панкейки", "оладьи", "оладушки":
			return "блины"
		case "яичница", "омлет", "скрэмбл":
			return "омлет"
		case "плов", "котлеты", "голубцы", "тефтели", "сырники", "рамен", "борщ", "шарлотка", "гренки", "смузи", "шашлык", "каша", "овсянка", "вареники", "пельмени", "зразы", "лагман", "печенье", "шакшука", "шаурма", "чизкейк", "запеканка", "пицца", "драники":
			return word
		}
	}
	return ""
}

func noteMeal(mains map[int][]string, day int, r Recipe, leftover ...bool) {
	mains[day] = append(mains[day], mainIngredient(r))
	if family := mealFamily(r); family != "" {
		mains[day] = append(mains[day], family)
	}
	// Доедание влияет на соседство продуктов, но второй готовкой не считается.
	if len(leftover) == 0 || !leftover[0] {
		if family := recipeFamily(r.Title, true); family != "" {
			mains[day] = append(mains[day], "cook:"+family)
		}
	}
}

func repeatPenalty(r Recipe, day int, mains map[int][]string) float64 {
	family := mealFamily(r)
	if family == "" {
		return 0
	}
	var penalty float64
	for i := 0; i < 7; i++ {
		if !slices.Contains(mains[i], family) {
			continue
		}
		switch {
		case day == i:
			penalty += 6
		case day == i+1 || day+1 == i:
			penalty += 2
		default:
			penalty += .65
		}
	}
	return penalty
}

// Тег side встречается и у основ для выпечки, подлив и заправок.
func weeklySide(r Recipe) bool {
	if !IsSide(r) || r.IsJar() || slices.Contains(r.Tags, "sauce") || slices.Contains(r.Tags, "filling") || slices.Contains(r.Tags, "festive") {
		return false
	}
	title := strings.ToLower(r.Title)
	for _, term := range []string{"тесто", "для пиццы", "подлива", "чили-масло", "паштет", "для блинов", "соус для", "к любому блюду", "под начинку", "релиш", "закуска", "нарезка"} {
		if strings.Contains(title, term) {
			return false
		}
	}
	return true
}

// Второй проход не может улучшить цену за счёт пропуска еды,
// потери запрошенных продуктов или большого отклонения от цели.
func preferCheaperWeek(first, next Plan) bool {
	if next.Totals.Cost >= first.Totals.Cost || len(first.Days) != len(next.Days) {
		return false
	}
	target := weeklyEnergy(first.Params, first.Goal)
	wants := map[string]bool{}
	for i, day := range next.Days {
		prev := first.Days[i]
		if len(day.Dishes) != len(prev.Dishes) {
			return false
		}
		slots := swapSlots(first.Params, first.SlotPortions, i)
		var goal float64
		for _, slot := range slots {
			goal += energyTarget(Day{}, slot, slots, target)
		}
		if goal > 0 && math.Abs(day.Kcal-goal) > max(.10*goal, math.Abs(prev.Kcal-goal)) {
			return false
		}
		for _, dish := range day.Dishes {
			wants[dish.WhyCode.Wanted] = true
		}
	}
	for _, day := range first.Days {
		for _, dish := range day.Dishes {
			if id := dish.WhyCode.Wanted; id != "" && !wants[id] {
				return false
			}
		}
	}
	return true
}
