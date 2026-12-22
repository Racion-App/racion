package planner

import (
	"math"
	"math/rand/v2"
	"slices"

	"racion/internal/i18n"
)

const (
	tastePageSize = 60
	MaxTasteCards = 4 * tastePageSize
)

// TasteCard — только публичная часть рецепта. Участники могут открыть подборку на разных языках.
type TasteCard struct {
	ID          string   `json:"id"`
	Title       string   `json:"title"`
	Image       string   `json:"image"`
	Slot        string   `json:"slot"`
	TimeMin     int      `json:"timeMin"`
	Kcal        int      `json:"kcal"`
	Ingredients []string `json:"ingredients"`
}

// CanPlanFromRecipe проверяет, можно ли передать блюдо как пожелание к новой неделе.
// Ограничения конкретной семьи проверяются при сборке меню.
func CanPlanFromRecipe(r Recipe) bool {
	return !r.Hidden && !r.Own && !r.IsJar() && !specialDish(r) &&
		!isKidRecipe(r) && !IsSide(r) && r.Image != "" && slices.Contains(SlotOrder, r.Slot) &&
		!slices.Contains(r.Tags, "bar") && !slices.Contains(r.Tags, "alcohol")
}

func (c *Catalog) TasteCards(ids []string, l i18n.Lang) []TasteCard {
	cards := make([]TasteCard, 0, len(ids))
	for _, id := range ids {
		r, ok := c.RecipeByID[id]
		if !ok || !CanPlanFromRecipe(r) {
			continue
		}
		k, _, _, _ := c.Nutrition(r)
		a := TasteCard{ID: id, Title: r.LocalTitle(l), Image: r.Image, Slot: r.Slot, TimeMin: r.TimeMin, Kcal: int(math.Round(k))}
		for _, ri := range r.Ingredients {
			a.Ingredients = append(a.Ingredients, c.Ingredients[ri.IngredientID].LocalName(l))
		}
		cards = append(cards, a)
	}
	return cards
}

// В начале подборки — домашние блюда из каталога. Остальные места оставляем для
// новых рецептов. Идентификаторы общие для всех языков, фильтры анкеты важнее.
var tasteHome = map[string]bool{
	"syrniki": true, "bliny_classic": true, "omelette_cheese": true, "pancakes_kefir": true,
	"cottage_casserole": true, "scrambled_tomato": true, "rice_porridge": true, "khachapuri_lazy": true,
	"egg_sandwich": true, "kefir_pancakes_apple": true, "buckwheat_milk": true, "cheese_toast_tomato_basil": true,
	"borscht": true, "chicken_noodle_soup": true, "macaroni_navy": true, "plov": true,
	"buckwheat_chicken": true, "beef_goulash": true, "pea_soup": true, "mushroom_soup": true,
	"dumplings_lunch": true, "pasta_bolognese": true, "pizza_home": true, "stew_potato_pork": true,
	"chicken_cutlets_mash": true, "baked_chicken_potato": true, "cabbage_rolls_classic": true,
	"beef_stroganoff": true, "cod_baked_potato": true, "caesar_chicken": true, "hake_fried_mash": true,
	"turkey_meatballs": true, "lasagna_home": true, "zucchini_fritters": true, "burger_home": true,
	"fish_batter": true, "chicken_lavash_wraps": true, "chicken_legs_bbq_oven": true,
}

func tasteRank(r Recipe, p Params) int {
	if slices.Contains(p.Meh, r.ID) {
		return 0
	}
	if slices.Contains(p.Favorites, r.ID) || slices.Contains(p.Liked, r.ID) {
		return 5
	}
	if tasteHome[r.ID] {
		return 4
	}
	if slices.Contains(r.Tags, "offal") || slices.Contains(r.Tags, "premium") || slices.Contains(r.Tags, "raw") || r.TimeMin > 60 {
		return 1
	}
	if r.TimeMin <= 35 && len(r.Ingredients) <= 9 {
		return 3
	}
	return 2
}

// За один запрос отдаём до 60 фото-карточек. Лимит в семь приёмов одного типа
// относится к готовой неделе, а не к выбору. Увиденные блюда не повторяем.
func (c *Catalog) TasteDeck(p Params, previous []string) []TasteCard {
	p = c.Normalize(p)
	e := c.effective(p)
	portions := slotPortions(p)
	pools := map[string][]Recipe{}
	seen := map[string]bool{}
	for _, id := range previous {
		seen[id] = true
	}
	ranks := map[string]int{}
	for _, r := range c.Recipes {
		if seen[r.ID] || portions[r.Slot] <= 0 || !slices.Contains(p.Slots, r.Slot) || !CanPlanFromRecipe(r) || !c.allowed(r, e) {
			continue
		}
		ranks[r.ID] = tasteRank(r, p)
		pools[r.Slot] = append(pools[r.Slot], r)
	}
	for _, pool := range pools {
		rand.Shuffle(len(pool), func(i, j int) { pool[i], pool[j] = pool[j], pool[i] })
		slices.SortStableFunc(pool, func(a, b Recipe) int { return ranks[b.ID] - ranks[a.ID] })
	}
	// Чередуем приёмы пищи и основные продукты. Если маленькая группа
	// закончилась, продолжаем показывать доступные блюда из остальных.
	limit := min(tastePageSize, MaxTasteCards-len(previous))
	var ids []string
	var recent []string
	for len(ids) < limit {
		before := len(ids)
		for _, slot := range p.Slots {
			pool := pools[slot]
			if len(pool) == 0 || len(ids) >= limit {
				continue
			}
			best := 0
			for i, r := range pool {
				if ranks[r.ID] < ranks[pool[0].ID] {
					break
				}
				if !slices.Contains(recent, mainIngredient(r)) {
					best = i
					break
				}
			}
			ids = append(ids, pool[best].ID)
			recent = append(recent, mainIngredient(pool[best]))
			if len(recent) > 5 {
				recent = recent[1:]
			}
			pools[slot] = slices.Delete(pool, best, best+1)
		}
		if before == len(ids) {
			break
		}
	}
	return c.TasteCards(ids, i18n.Lang(p.Lang))
}

// BuildFromShared учитывает только общедоступные блюда. Все ограничения,
// порции, вкусы и бюджет берём из анкеты получателя. Пропавшие блюда пропускаем.
func (c *Catalog) BuildFromShared(p Params, ids []string) Plan {
	if len(ids) == 0 {
		return c.Build(p)
	}
	p.shared = make(map[string]bool, len(ids))
	for _, id := range ids {
		if r, ok := c.RecipeByID[id]; ok && CanPlanFromRecipe(r) && !slices.Contains(p.Meh, id) {
			p.shared[id] = true
		}
	}
	plan := c.Build(p)
	plan.Params.shared = nil
	return plan
}

// BuildTaste не меняет предпочтения в аккаунте. Выбор действует при сборке этой недели.
func (c *Catalog) BuildTaste(p Params, likes, passes []string) (Plan, bool) {
	p = c.Normalize(p)
	picks := map[string]bool{}
	for _, id := range likes {
		picks[id] = true
	}
	for _, id := range passes {
		picks[id] = false
	}
	plan := c.build(p, Seed(p), 0, picks)
	for _, day := range plan.Days {
		for _, d := range day.Dishes {
			if d.Picked {
				return plan, true
			}
		}
	}
	return Plan{}, false
}

// Предпочтение действует внутри уже отфильтрованного набора. Один лайк даёт одно место в неделе.
func preferredPool(pool []Recipe, picks map[string]bool, used map[string]int) []Recipe {
	if len(picks) == 0 {
		return pool
	}
	var preferred []Recipe
	for _, r := range pool {
		if picks[r.ID] && used[r.ID] == 0 {
			preferred = append(preferred, r)
		}
	}
	if len(preferred) > 0 {
		return preferred
	}
	return pool
}
