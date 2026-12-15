package planner

import (
	"math"
	"math/rand/v2"
	"slices"

	"racion/internal/i18n"
)

const MaxTasteCards = 16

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

func tasteRecipe(r Recipe) bool {
	return !r.Hidden && !r.Own && !r.IsJar() && !specialDish(r) &&
		!isKidRecipe(r) && !IsSide(r) && r.Image != "" && slices.Contains(SlotOrder, r.Slot) &&
		!slices.Contains(r.Tags, "bar") && !slices.Contains(r.Tags, "alcohol")
}

func (c *Catalog) TasteCards(ids []string, l i18n.Lang) []TasteCard {
	cards := make([]TasteCard, 0, len(ids))
	for _, id := range ids {
		r, ok := c.RecipeByID[id]
		if !ok || !tasteRecipe(r) {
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

// TasteDeck чередует завтраки, обеды и ужины. В каждом приёме помещается не больше семи блюд.
func (c *Catalog) TasteDeck(p Params, previous []string) []TasteCard {
	p = c.Normalize(p)
	e := c.effective(p)
	portions := slotPortions(p)
	pools := map[string][]string{}
	seen := map[string][]string{}
	for _, r := range c.Recipes {
		if !tasteRecipe(r) || !slices.Contains(p.Slots, r.Slot) || portions[r.Slot] <= 0 || !c.allowed(r, e) {
			continue
		}
		if slices.Contains(previous, r.ID) {
			seen[r.Slot] = append(seen[r.Slot], r.ID)
		} else {
			pools[r.Slot] = append(pools[r.Slot], r.ID)
		}
	}
	for _, slot := range p.Slots {
		ids := pools[slot]
		rand.Shuffle(len(ids), func(i, j int) { ids[i], ids[j] = ids[j], ids[i] })
		// При повторном запросе показываем уже виденные карточки только если выбор совсем мал.
		pools[slot] = append(ids, seen[slot]...)
	}
	var ids []string
	for i := 0; i < min(7, MaxTasteCards/len(p.Slots)); i++ {
		for _, s := range p.Slots {
			if i < len(pools[s]) {
				ids = append(ids, pools[s][i])
			}
		}
	}
	return c.TasteCards(ids, i18n.Lang(p.Lang))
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
