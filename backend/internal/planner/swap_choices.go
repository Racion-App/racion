package planner

import (
	"cmp"
	"fmt"
	"slices"
	"strings"
	"unicode/utf8"
)

// Варианты относятся к одному состоянию недели. В цену входят упаковки,
// остатки, гарнир и, если обед на два дня, изменения обоих дней.
type SwapOptions struct {
	Items []SwapOption `json:"items"`
	Total int          `json:"total"`
}

type SwapOption struct {
	Dish        Dish      `json:"dish"`
	Image       string    `json:"image"`
	CostDelta   float64   `json:"costDelta"`
	KcalDelta   float64   `json:"kcalDelta"`
	DayKcal     float64   `json:"dayKcal"`
	PerMember   []float64 `json:"perMember,omitempty"`
	Favorite    bool      `json:"favorite"`
	NewProducts int       `json:"newProducts"`
	Paired      bool      `json:"paired"`
	SecondDish  *Dish     `json:"secondDish,omitempty"` // для распавшейся пары
}

const swapPageSize = 6

type swapRequest struct {
	recipeID string // пусто — просмотр, выбор не записываем
	filter   string
	terms    []string
	offset   int
	supplies []string
	options  SwapOptions
}

func (c *Catalog) SwapOptions(plan Plan, day int, slot, filter, query string, offset int, supplies ...string) (SwapOptions, error) {
	switch filter {
	case "", "all", "cheaper", "faster", "favorites", "same":
	default:
		return SwapOptions{}, fmt.Errorf("invalid filter")
	}
	if offset < 0 || utf8.RuneCountInString(query) > 80 {
		return SwapOptions{}, fmt.Errorf("invalid search")
	}
	req := swapRequest{
		filter: filter, terms: strings.Fields(swapSearchText(query)), offset: offset, supplies: supplies,
		options: SwapOptions{Items: []SwapOption{}},
	}
	_, err := c.swap(plan, day, slot, &req)
	return req.options, err
}

// SwapTo проверяет рецепт в том же пуле, в котором его можно было выбрать.
// Цены, порции, гарнир и блюдо второго дня клиент не задаёт.
func (c *Catalog) SwapTo(plan Plan, day int, slot, recipeID string) (Plan, error) {
	if recipeID == "" {
		return plan, fmt.Errorf("plan.noalt")
	}
	return c.swap(plan, day, slot, &swapRequest{recipeID: recipeID})
}

func avoidRecipe(pool []Recipe, id string) []Recipe {
	if len(pool) <= 1 {
		return pool
	}
	return slices.DeleteFunc(slices.Clone(pool), func(r Recipe) bool { return r.ID == id })
}

func swapSearchText(s string) string {
	return strings.ReplaceAll(strings.ToLower(s), "ё", "е")
}

func (c *Catalog) matchesSwap(d Dish, terms []string, pr pricer) bool {
	if len(terms) == 0 {
		return true
	}
	var text strings.Builder
	add := func(id, title string) {
		text.WriteString(title)
		for _, ri := range c.RecipeByID[id].Ingredients {
			text.WriteByte(' ')
			text.WriteString(c.Ingredients[ri.IngredientID].LocalName(pr.lang))
		}
	}
	add(d.RecipeID, d.Title)
	if d.Side != nil {
		text.WriteByte(' ')
		add(d.Side.RecipeID, d.Side.Title)
	}
	haystack := swapSearchText(text.String())
	for _, term := range terms {
		if !strings.Contains(haystack, term) {
			return false
		}
	}
	return true
}

type swapPicker func(day int, batch bool, choices []Recipe) (Dish, float64, bool)

func (c *Catalog) selectSwap(req *swapRequest, plan Plan, cell swapCell, batch bool, choices, secondChoices []Recipe, pr pricer, pick swapPicker) (Dish, *Dish, bool) {
	cur := plan.Days[cell.day].Dishes[cell.index]
	paired := cell.pair >= 0
	var next, alternate Dish
	if paired {
		// Если обед распадётся на два, для второго дня достаточно двух
		// кандидатов. Второй пригодится, когда первый совпал с выбором.
		var ok bool
		next, _, ok = pick(cell.pair, false, secondChoices)
		if !ok {
			return Dish{}, nil, false
		}
		alternate, _, _ = pick(cell.pair, false, avoidRecipe(secondChoices, next.RecipeID))
	}

	type ranked struct {
		option  SwapOption
		score   float64
		cookMin int
	}
	var results []ranked
	var price func(Dish, *Dish) (float64, int)
	if req.recipeID == "" {
		price = c.swapPrice(plan, cell, pr, req.supplies)
	}
	taste := plan.Params.mealTaste(cell.day, cur.Slot)
	for i := range choices {
		// Последовательность вызовов pick определяет и гарнир. Сохраняем
		// её для всех фильтров, страниц, поиска и применения выбранного id.
		dish, score, ok := pick(cell.day, batch, choices[i:i+1])
		if !ok {
			continue
		}
		var second *Dish
		if paired && !dish.Batch {
			second = &next
			if next.RecipeID == dish.RecipeID && alternate.RecipeID != "" {
				second = &alternate
			}
		}
		if req.recipeID != "" {
			if req.recipeID == dish.RecipeID {
				return dish, second, true
			}
			continue
		}
		fav := slices.Contains(plan.Params.Favorites, dish.RecipeID) || taste.favorite(dish.RecipeID)
		cookMin := dish.TimeMin
		if second != nil {
			cookMin += second.TimeMin
		}
		if (req.filter == "favorites" && !fav) || (req.filter == "faster" && cookMin >= cur.TimeMin) || !c.matchesSwap(dish, req.terms, pr) {
			continue
		}
		delta, added := price(dish, second)
		if (req.filter == "cheaper" && delta >= 0) || (req.filter == "same" && added > 0) {
			continue
		}
		results = append(results, ranked{SwapOption{
			Dish: dish, Image: choices[i].Image, CostDelta: delta, KcalDelta: dish.Kcal - cur.Kcal,
			Favorite: fav, NewProducts: added, Paired: paired, SecondDish: second,
		}, score, cookMin})
	}
	slices.SortStableFunc(results, func(a, b ranked) int {
		if req.filter == "cheaper" && a.option.CostDelta != b.option.CostDelta {
			return cmp.Compare(a.option.CostDelta, b.option.CostDelta)
		}
		if req.filter == "faster" && a.cookMin != b.cookMin {
			return cmp.Compare(a.cookMin, b.cookMin)
		}
		return cmp.Compare(a.score, b.score)
	})
	req.options.Total = len(results)
	start := min(req.offset, len(results))
	for _, v := range results[start:min(start+swapPageSize, len(results))] {
		// Для шести видимых карточек пересчитываем в том числе детские
		// порции и метки кухонь точно так же, как при записи недели.
		opt := v.option
		preview := cloneForSwap(plan)
		c.finishSwap(&preview, cell, opt.Dish, opt.SecondDish, pr)
		opt.Dish = preview.Days[cell.day].Dishes[cell.index]
		opt.DayKcal = preview.Days[cell.day].Kcal
		opt.PerMember = preview.Days[cell.day].PerMember
		opt.CostDelta = pr.round(swapTotal(preview, req.supplies) - swapTotal(plan, req.supplies))
		if opt.SecondDish != nil {
			second := preview.Days[cell.pair].Dishes[cell.pairIndex]
			opt.SecondDish = &second
		}
		req.options.Items = append(req.options.Items, opt)
	}
	return Dish{}, nil, false
}

func (c *Catalog) finishSwap(plan *Plan, cell swapCell, first Dish, second *Dish, pr pricer) {
	plan.Days[cell.day].Dishes[cell.index] = first
	if cell.pair >= 0 {
		if first.Batch {
			plan.Days[cell.pair].Dishes[cell.pairIndex] = asLeftover(first, pr.lang)
		} else {
			plan.Days[cell.pair].Dishes[cell.pairIndex] = *second
		}
	}
	c.finish(plan)
}

// В режиме покупок можно отдельно докупить часть домашних запасов.
// Они хранятся на устройстве и не меняют исходную анкету.
func swapTotal(plan Plan, supplies []string) float64 {
	total := plan.Totals.Cost
	if len(supplies) > 0 {
		for _, group := range plan.Shopping {
			for _, item := range group.Items {
				if item.Pantry && !item.AtHome && slices.Contains(supplies, item.IngredientID) {
					total += item.Cost
				}
			}
		}
	}
	return total
}

// Стоимость всей остальной недели считаем один раз. В need из finish
// остаются точные количества с учётом детских меню и пропусков дней.
// Для каждого варианта досчитываем только затронутые продукты.
func (c *Catalog) swapPrice(plan Plan, cell swapCell, pr pricer, supplies []string) func(Dish, *Dish) (float64, int) {
	bought := map[string]bool{}
	for _, group := range plan.Shopping {
		for _, item := range group.Items {
			if (!item.Pantry || slices.Contains(supplies, item.IngredientID)) && !item.AtHome && item.Buy > 0 {
				bought[item.IngredientID] = true
			}
		}
	}
	base := cloneForSwap(plan)
	remove := func(day, index int) {
		d := &base.Days[day]
		d.Dishes = slices.Delete(d.Dishes, index, index+1)
	}
	remove(cell.day, cell.index)
	if cell.pair >= 0 {
		remove(cell.pair, cell.pairIndex)
	}
	need := c.finish(&base)
	baseDelta := swapTotal(base, supplies) - swapTotal(plan, supplies)
	amount := make(map[string]float64)
	add := func(d Dish) {
		portions := plan.portionsForDish(d)
		if d.Batch {
			portions *= 2
		}
		include := func(id string) {
			for _, ri := range c.RecipeByID[id].Ingredients {
				amount[ri.IngredientID] += ri.Amount * portions
			}
		}
		include(d.RecipeID)
		if d.Side != nil {
			include(d.Side.RecipeID)
		}
	}
	return func(first Dish, second *Dish) (float64, int) {
		clear(amount)
		add(first)
		if second != nil {
			add(*second)
		}
		delta := baseDelta
		newProducts := 0
		for id, n := range amount {
			ing := c.Ingredients[id]
			if pr.atHome(ing) && !slices.Contains(supplies, id) {
				continue
			}
			price := pr
			price.buyPantry = true
			delta += addedCost(price, ing, need[id], n, plan.Params.Have)
			if !bought[id] && (!slices.Contains(plan.Params.Have, id) || need[id]+n > ing.Pack+1e-9) {
				newProducts++
			}
		}
		return pr.round(delta), newProducts
	}
}
