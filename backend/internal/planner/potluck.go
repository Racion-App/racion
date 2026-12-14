package planner

import (
	"math"
	"sort"

	"racion/internal/i18n"
)

// Сохраняем состав блюд без исходного плана, данных семьи и ссылок на ботов.
type PotluckMenu struct {
	Title       string
	Guests      int
	Dishes      []PotluckDish
	Ingredients map[string]PotluckIngredient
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

// В общий стол попадает только праздник. Меню первых дней января остаётся у хозяина.
func (c *Catalog) PotluckMenu(p Plan, lang i18n.Lang) (PotluckMenu, bool) {
	if p.Occasion == nil || len(p.Days) == 0 || p.Days[0].Skipped {
		return PotluckMenu{}, false
	}
	m := PotluckMenu{Guests: p.Occasion.Guests, Title: p.Occasion.Title, Ingredients: map[string]PotluckIngredient{}}
	add := func(d *PotluckDish, ri RecipeIngredient, portions float64) bool {
		ing, ok := c.Ingredients[ri.IngredientID]
		if !ok || ri.Amount <= 0 || portions <= 0 {
			return false
		}
		step := ing.Pack
		if ing.Loose {
			step = looseStep(ing)
		}
		m.Ingredients[ri.IngredientID] = PotluckIngredient{ing.LocalName(lang), ing.Unit, step, ing.Pantry}
		ri.Amount *= portions
		d.Parts = append(d.Parts, ri)
		return true
	}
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
			if !add(&d, ri, portions) {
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
				if !add(&d, ri, portions) {
					return PotluckMenu{}, false
				}
			}
		}
		m.Dishes = append(m.Dishes, d)
	}
	for _, extra := range c.NewYearTableExtras(&p) {
		ing := c.Ingredients[extra.IngredientID]
		d := PotluckDish{Title: ing.LocalName(lang), Image: ing.Image}
		if !add(&d, extra, 1) {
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
