package planner

import (
	"encoding/json"
	"slices"
	"testing"
)

func TestYouTubeRecipesInAutomaticWeek(t *testing.T) {
	var file struct {
		Items []struct {
			Recipe
			Minutes int                 `json:"time"`
			Pairs   [][]json.RawMessage `json:"ingredients"`
		}
	}
	mustLoad(t, "../seed/data/recipes_youtube.json", &file)
	if len(file.Items) == 0 {
		t.Fatal("empty video recipe catalog")
	}
	c := testCatalog(t)
	p := baseParams()
	p.Kids, p.Goal, p.Store, p.Equipment = nil, "healthy", "lenta", EquipmentOrder
	for _, row := range file.Items {
		r := row.Recipe
		r.TimeMin = row.Minutes
		if _, exists := c.RecipeByID[r.ID]; exists || r.ID == "" {
			t.Fatalf("duplicate or empty recipe ID %q", r.ID)
		}
		for _, pair := range row.Pairs {
			var ri RecipeIngredient
			if len(pair) != 2 || json.Unmarshal(pair[0], &ri.IngredientID) != nil || json.Unmarshal(pair[1], &ri.Amount) != nil || ri.Amount <= 0 {
				t.Fatalf("%s: invalid ingredient %s", r.ID, pair)
			}
			r.Ingredients = append(r.Ingredients, ri)
		}
		c.Recipes = append(c.Recipes, r)
		c.RecipeByID[r.ID] = r

		t.Run(r.ID, func(t *testing.T) {
			if r.Own || !slices.Contains(SlotOrder, r.Slot) || !weeklyCandidate(r, p, nil) || !c.Allowed(r, p) {
				t.Fatalf("not eligible for automatic %s", r.Slot)
			}
			// Проверяем каждое блюдо без зависимости от его места в рейтинге.
			// Для одного приёма остаётся один кандидат, явного выбора нет.
			single := *c
			single.Recipes = []Recipe{r}
			one := p
			one.Slots = []string{r.Slot}
			week := single.Build(one)
			if len(week.Days) != 7 || week.Totals.KcalPerDay <= 0 || week.Totals.Cost <= 0 {
				t.Fatalf("incomplete automatic week: %+v", week.Totals)
			}
			for _, day := range week.Days {
				if len(day.Dishes) != 1 {
					t.Fatalf("%s: expected one meal, got %d", day.Label, len(day.Dishes))
				}
				d := day.Dishes[0]
				if d.Picked || d.RecipeID != r.ID || d.Slot != r.Slot || d.Kcal <= 0 || d.Cost <= 0 {
					t.Fatalf("%s: unexpected meal %+v", day.Label, d)
				}
			}
			checkShopAmounts(t, week)
			for _, ri := range r.Ingredients {
				x := shopItemByID(t, week, ri.IngredientID)
				if x.Needed <= 0 || x.Buy < x.Needed || !slices.ContainsFunc(x.Uses, func(u ShopUse) bool { return u.RecipeID == r.ID && u.Slot == r.Slot }) {
					t.Errorf("missing purchase or recipe use for %s", ri.IngredientID)
				}
			}
		})
	}
	week := c.Build(p)
	checkShopAmounts(t, week)
	var items []ShopItem
	for _, group := range week.Shopping {
		items = append(items, group.Items...)
	}
	if cost := c.ListCost(items, week.Country.Code, week.Store.Code); cost <= 0 || cost != week.Totals.Cost {
		t.Fatalf("mixed catalog: list cost %.2f, plan cost %.2f", cost, week.Totals.Cost)
	}
}
