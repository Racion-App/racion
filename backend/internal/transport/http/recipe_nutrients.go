package http

import (
	"math"
	"sort"
	"strconv"
	"strings"

	"racion/internal/i18n"
	"racion/internal/planner"
)

// Состав одной порции не зависит от числа порций в списке покупок.
type nutrientRow struct {
	Line            int
	Name, Quantity  string
	Energy, Protein float64
}

func (row nutrientRow) CaloriesText() string { return nutrientText(row.Energy) }
func (row nutrientRow) ProteinText() string  { return nutrientText(row.Protein) }

func (row nutrientRow) EnergyShare(total float64) float64 {
	if total <= 0 {
		return 0
	}
	return math.Round(10000*row.Energy/total) / 100
}

func nutrientText(v float64) string {
	if v > 0 && v < .05 {
		return "<0,1"
	}
	return strings.Replace(strconv.FormatFloat(math.Round(v*10)/10, 'f', -1, 64), ".", ",", 1)
}

func recipeNutrients(cat *planner.Catalog, r planner.Recipe, l i18n.Lang) []nutrientRow {
	if l != i18n.RU || r.Own || r.Hidden {
		return nil
	}
	var rows []nutrientRow
	for i, ri := range r.Ingredients {
		ing, ok := cat.Ingredients[ri.IngredientID]
		if !ok || ri.Amount < 0 {
			return nil
		}
		energy, protein, _, _ := ing.NutritionFor(ri.Amount)
		if energy == 0 && protein == 0 {
			continue
		}
		quantity := recipeQty(l, ri.Amount, ing.Unit)
		if ing.Pantry && ri.Amount < 1 {
			quantity = i18n.T(l, "unit.totaste")
		}
		rows = append(rows, nutrientRow{Line: i + 1, Name: ing.LocalName(l), Quantity: quantity, Energy: energy, Protein: protein})
	}
	sort.SliceStable(rows, func(i, j int) bool { return rows[i].Energy > rows[j].Energy })
	return rows
}
