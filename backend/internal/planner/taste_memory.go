package planner

import "slices"

// MaxTasteSignals ограничивает работу с присланной историей. Новые записи идут первыми.
const MaxTasteSignals = 240

// TasteSignal описывает одно блюдо. Нумерация совпадает с dinnerSeat:
// 0 — семья, 1..8 — взрослые, 9..16 — дети в порядке анкеты.
type TasteSignal struct {
	RecipeID string `json:"recipeId"`
	Member   int    `json:"member"`
	Cooked   int    `json:"cooked"`
	Replaced int    `json:"replaced"`
	Favorite bool   `json:"favorite"`
}

type tasteProfile [dinnerSeats]map[string]tasteVote

type tasteVote struct {
	points   int
	favorite bool
	cuisines []string
}

// Эквивалент избранного в pick — 9 десятых балла. Единичная замена
// ничего не говорит о вкусе. Положительные и отрицательные сигналы
// быстро насыщаются, чтобы у недельного меню сохранялось разнообразие.
func (s TasteSignal) points() int {
	positive := [...]int{0, 3, 5, 6, 7}[min(s.Cooked, 4)]
	penalty := [...]int{0, 0, 5, 8, 11}[min(s.Replaced, 4)]
	if s.Favorite {
		return min(12, 9+positive) - penalty/2
	}
	return positive - penalty
}

func (c *Catalog) compileTaste(signals []TasteSignal, favorites []string) *tasteProfile {
	var out tasteProfile
	// В кабинете избранное уже даёт прямой бонус. Здесь оно нужно
	// для вывода кухонь, в том числе на устройстве без своей истории.
	if len(favorites) > 0 {
		out[0] = make(map[string]tasteVote)
		for _, id := range favorites[:min(len(favorites), MaxTasteSignals)] {
			if r, ok := c.RecipeByID[id]; ok && !r.Hidden {
				out[0][id] = tasteVote{points: 9, favorite: true, cuisines: RecipeCuisines(r)}
			}
		}
	}
	for _, s := range signals[:min(len(signals), MaxTasteSignals)] {
		if s.Member < 0 || s.Member >= dinnerSeats || s.Cooked < 0 || s.Replaced < 0 || len(s.RecipeID) == 0 || len(s.RecipeID) > 128 {
			continue
		}
		r, ok := c.RecipeByID[s.RecipeID]
		if !ok || r.Hidden {
			continue
		}
		// Одна запись на человека и блюдо. Дубли не добавляют голосов.
		if _, seen := out[s.Member][r.ID]; seen {
			continue
		}
		if out[s.Member] == nil {
			out[s.Member] = make(map[string]tasteVote)
		}
		out[s.Member][r.ID] = tasteVote{points: s.points(), favorite: s.Favorite, cuisines: RecipeCuisines(r)}
	}
	return &out
}

type mealRating struct {
	points, votes, best int
	favorite            bool
}

type mealTaste struct {
	recipes  map[string]mealRating
	cuisines []string
}

// TopTasteCuisines возвращает до трёх кухонь по любимым и приготовленным
// блюдам. Для 0 считаем всю семью и избранное аккаунта, для остальных
// только личные отметки.
func (c *Catalog) TopTasteCuisines(signals []TasteSignal, member int, favorites ...string) []string {
	t := c.compileTaste(signals, favorites).combine(func(i int) bool { return member == 0 || member == i })
	if t.cuisines == nil {
		return []string{}
	}
	return t.cuisines
}

func (p Params) mealTaste(day int, slot string) mealTaste {
	if p.taste == nil {
		return mealTaste{}
	}
	return p.taste.combine(func(i int) bool { return sharedMeal(p, i, slot, day) })
}

func (profile *tasteProfile) combine(present func(int) bool) mealTaste {
	var meal mealTaste
	weights := make(map[string]int)
	for i, votes := range profile {
		if len(votes) == 0 || !present(i) {
			continue
		}
		for id, v := range votes {
			if v.points == 0 {
				continue
			}
			if meal.recipes == nil {
				meal.recipes = make(map[string]mealRating)
			}
			a := meal.recipes[id]
			a.points += v.points
			a.votes++
			a.favorite = a.favorite || v.favorite
			// Для кухонь считаем каждый рецепт один раз, даже если его
			// отметили и в аккаунте, и в личной истории. Замены не штрафуют кухню.
			add := v.points - a.best
			a.best = max(a.best, v.points)
			meal.recipes[id] = a
			if add <= 0 {
				continue
			}
			for _, style := range v.cuisines {
				// «Японская» и «азиатская» у одного рецепта не должны занять два места.
				if len(v.cuisines) > 1 && (style == "asia" || style == "europe") {
					continue
				}
				weights[style] += add
			}
		}
	}
	for _, id := range CuisineIDs() {
		if weights[id] > 0 {
			meal.cuisines = append(meal.cuisines, id)
		}
	}
	slices.SortStableFunc(meal.cuisines, func(a, b string) int { return weights[b] - weights[a] })
	meal.cuisines = meal.cuisines[:min(3, len(meal.cuisines))]
	return meal
}

func (m mealTaste) favorite(id string) bool { return m.recipes[id].favorite }

func (m mealTaste) bonus(r Recipe) float64 {
	// Средняя оценка тех, кто высказался. Размер семьи не меняет силу бонуса.
	if a, ok := m.recipes[r.ID]; ok {
		return float64(a.points) / float64(10*a.votes)
	}
	// Знакомая кухня даёт небольшой шанс новому рецепту. Метки не суммируем.
	if len(m.cuisines) == 0 {
		return 0
	}
	styles := RecipeCuisines(r)
	for i, style := range m.cuisines {
		if slices.Contains(styles, style) {
			return 0.08 * float64(3-i)
		}
	}
	return 0
}
