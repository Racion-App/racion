package planner

import (
	"maps"
	"math"
	"slices"
	"sort"
	"strings"

	"racion/internal/i18n"
)

// Сохраняем состав блюд без исходного плана, данных семьи и ссылок на ботов.
type PotluckMenu struct {
	Title       string
	Lang        i18n.Lang
	Guests      int
	Dishes      []PotluckDish
	Ingredients map[string]PotluckIngredient
}

type PotluckRecipe struct {
	RecipeID string `json:"recipeId"`
	Servings int    `json:"servings"`
}

type PotluckDish struct {
	Title, Image, RecipeID string
	Servings               int
	Parts                  []RecipeIngredient
	Custom                 bool
}

type PotluckIngredient struct {
	Name, Unit string
	Step       float64
	Pantry     bool
}

type PotluckPurchase struct {
	ID     string  `json:"id"`
	Name   string  `json:"name"`
	Unit   string  `json:"unit"`
	Amount float64 `json:"amount"`
	Pantry bool    `json:"pantry,omitempty"`
}

func (c *Catalog) addPotluckPart(m *PotluckMenu, d *PotluckDish, ri RecipeIngredient, portions float64) bool {
	ing, ok := c.Ingredients[ri.IngredientID]
	ri.Amount *= portions
	if !ok || portions <= 0 || ri.Amount <= 0 || math.IsNaN(ri.Amount) || math.IsInf(ri.Amount, 0) {
		return false
	}
	// У уже распределённых блюд сохраняем название и размер упаковки.
	if saved, exists := m.Ingredients[ri.IngredientID]; exists {
		if saved.Unit != ing.Unit {
			return false
		}
	} else {
		step := ing.Pack
		if ing.Loose {
			step = looseStep(ing)
		}
		m.Ingredients[ri.IngredientID] = PotluckIngredient{ing.LocalName(m.Lang), ing.Unit, step, ing.Pantry}
	}
	d.Parts = append(d.Parts, ri)
	return true
}

// AddPotluckRecipes добавляет блюда в конец стола, сохраняя индексы занятых
// позиций. Заменяем меню только после проверки всего набора.
func (c *Catalog) AddPotluckRecipes(menu *PotluckMenu, recipes []PotluckRecipe, lang i18n.Lang) bool {
	if menu == nil || len(recipes) == 0 || len(recipes) > 60-len(menu.Dishes) {
		return false
	}
	next := *menu
	if next.Lang == "" {
		next.Lang = lang
	}
	next.Dishes = slices.Clone(menu.Dishes)
	next.Ingredients = maps.Clone(menu.Ingredients)
	if next.Ingredients == nil {
		next.Ingredients = make(map[string]PotluckIngredient)
	}
	seen := make(map[string]bool, len(menu.Dishes)+len(recipes))
	for _, d := range menu.Dishes {
		seen[d.RecipeID] = true
	}
	for _, item := range recipes {
		id := item.RecipeID
		if id == "" || seen[id] || strings.HasPrefix(id, "u_") || item.Servings < 1 || item.Servings > 40 {
			return false
		}
		r, ok := c.RecipeByID[id]
		if !ok || r.Own || r.Hidden || len(r.Ingredients) == 0 {
			return false
		}
		seen[id] = true
		d := PotluckDish{RecipeID: id, Servings: item.Servings, Title: r.LocalTitle(next.Lang), Image: r.Image}
		for _, ri := range r.Ingredients {
			if !c.addPotluckPart(&next, &d, ri, float64(item.Servings)) {
				return false
			}
		}
		next.Dishes = append(next.Dishes, d)
	}
	*menu = next
	return true
}

// В общий стол попадает только праздник. Меню первых дней января остаётся у хозяина.
func (c *Catalog) PotluckMenu(p Plan, lang i18n.Lang) (PotluckMenu, bool) {
	if p.Occasion == nil || len(p.Days) == 0 || p.Days[0].Skipped {
		return PotluckMenu{}, false
	}
	m := PotluckMenu{Guests: p.Occasion.Guests, Title: p.Occasion.Title, Lang: lang, Ingredients: map[string]PotluckIngredient{}}
	for _, dish := range p.Days[0].Dishes {
		if dish.Leftover {
			continue
		}
		r, ok := c.RecipeByID[dish.RecipeID]
		if !ok {
			return PotluckMenu{}, false
		}
		portions := p.portionsForDish(dish)
		if dish.Batch {
			portions *= 2
		}
		d := PotluckDish{Title: dish.Title, Servings: int(math.Ceil(portions))}
		if !dish.Own {
			d.Image = r.Image
			d.RecipeID = dish.RecipeID
		}
		for _, ri := range r.Ingredients {
			if !c.addPotluckPart(&m, &d, ri, portions) {
				return PotluckMenu{}, false
			}
		}
		if dish.Side != nil {
			side, ok := c.RecipeByID[dish.Side.RecipeID]
			if !ok {
				return PotluckMenu{}, false
			}
			d.Title += " + " + side.LocalTitle(lang)
			for _, ri := range side.Ingredients {
				if !c.addPotluckPart(&m, &d, ri, portions) {
					return PotluckMenu{}, false
				}
			}
		}
		m.Dishes = append(m.Dishes, d)
	}
	for _, extra := range c.NewYearTableExtras(&p) {
		ing := c.Ingredients[extra.IngredientID]
		d := PotluckDish{Title: ing.LocalName(lang), Image: ing.Image}
		if !c.addPotluckPart(&m, &d, extra, 1) {
			return PotluckMenu{}, false
		}
		m.Dishes = append(m.Dishes, d)
	}
	return m, len(m.Dishes) > 0
}

// Складываем до округления: одной упаковки может хватить на два блюда.
func (m PotluckMenu) Shopping(indices []int) []PotluckPurchase {
	need := map[string]float64{}
	result := []PotluckPurchase{}
	for _, i := range indices {
		d := m.Dishes[i]
		for _, ri := range d.Parts {
			need[ri.IngredientID] += ri.Amount
		}
		if d.Custom {
			result = append(result, PotluckPurchase{ID: "custom:" + d.Title, Name: d.Title})
		}
	}
	for id, amount := range need {
		ing := m.Ingredients[id]
		if ing.Step > 0 && !ing.Pantry {
			amount = roundUp(amount, ing.Step)
		}
		result = append(result, PotluckPurchase{ID: id, Name: ing.Name, Unit: ing.Unit, Amount: amount, Pantry: ing.Pantry})
	}
	sort.Slice(result, func(i, j int) bool {
		a, b := result[i], result[j]
		if a.Pantry != b.Pantry {
			return b.Pantry
		}
		return a.Name < b.Name
	})
	return result
}
