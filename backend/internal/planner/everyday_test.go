package planner

import (
	"slices"
	"testing"
)

func TestEverydayCatalogExamples(t *testing.T) {
	// Редакторские рецепты не входят в testCatalog. Состав на одну порцию
	// взят из каталога, единицы измерения сверяем с общей базой продуктов.
	c := testCatalog(t)
	for id, unit := range map[string]string{
		"beet": "g", "gelatin": "g", "mayo": "g", "eggs": "pcs", "soy_sauce": "ml",
	} {
		if got := c.Ingredients[id].Unit; got != unit {
			t.Errorf("%s: unit = %q, want %q", id, got, unit)
		}
	}
	for _, r := range []Recipe{
		{
			ID: "shashlyk_iz_marinovannoy_svekly", Title: "Шашлык из маринованной свёклы",
			Slot: "dinner", TimeMin: 135, Tags: []string{"vegetarian"},
			Ingredients: []RecipeIngredient{
				{"beet", 250}, {"soy_sauce", 10}, {"garlic", 5}, {"onion", 40},
				{"olive_oil", 15}, {"vinegar", 10}, {"dill", 5}, {"nutmeg", 0.5},
				{"allspice", 0.5}, {"black_pepper", 1}, {"salt", 1},
			},
		},
		{
			ID: "salat_novyy", Title: "Слоёный салат с курицей и грибами на желатине",
			Slot: "snack", TimeMin: 180, Tags: []string{"poultry", "salad"},
			Ingredients: []RecipeIngredient{
				{"chicken_legs", 80}, {"potato", 60}, {"carrot", 30}, {"mushrooms", 40},
				{"onion", 9}, {"pickles", 30}, {"eggs", 1}, {"cheese_hard", 15},
				{"gelatin", 2}, {"mayo", 30}, {"dill", 5}, {"sunflower_oil", 7}, {"salt", 2},
			},
		},
	} {
		if got := everydayPenalty(r); got < everydayUnsuitable {
			t.Errorf("%s: unexpected everyday candidate, penalty = %g", r.ID, got)
		}
		// Решение по составу сохраняется после переименования и перестановки продуктов.
		r.ID, r.Title, r.Tags = "", "Другое название", nil
		slices.Reverse(r.Ingredients)
		if got := everydayPenalty(r); got < everydayUnsuitable {
			t.Errorf("%s: ingredients alone gave penalty %g", r.Slot, got)
		}
	}
}

func TestEverydayRoles(t *testing.T) {
	for _, r := range []Recipe{
		{Title: "Торт «Наполеон»", Slot: "snack"},
		{Title: "Шоколадно-творожный чизкейк", Slot: "dinner", Tags: []string{"dessert"}},
		{Title: "Ягодный соус к блинам", Slot: "snack", Tags: []string{"quick", "sweet"}},
		{Title: "Курица с сыром и зеленью для блинов", Slot: "snack", Tags: []string{"poultry", "protein"}},
		{Title: "Маринованные огурцы", Slot: "snack", Jar: 0.5},
		{Title: "Пикули", Slot: "snack", Tags: []string{"quickpickle"}},
		{Title: "Помидоры в собственном соку", Slot: "snack", Tags: []string{"preserve"}},
		{Title: "Брокколи с чесноком", Slot: "dinner", Tags: []string{"side"}},
		{Title: "Ткемали из слив", Slot: "snack", Tags: []string{"filling"}},
		{Title: "Сырные шарики", Slot: "snack", Tags: []string{"festive", "starter"}},
		{Title: "Фуршетные шпажки из куриных сердечек", Slot: "snack"},
		{Title: "Салат с тунцом в яичных тарталетках", Slot: "lunch"},
		{Title: "Какао на молоке с пенкой", Slot: "breakfast", Tags: []string{"drink"}},
		{Title: "Закуска из форели", Slot: "lunch", Tags: []string{"starter"}},
	} {
		if got := everydayPenalty(r); got < everydayUnsuitable {
			t.Errorf("%s: unexpected everyday candidate, penalty = %g", r.Title, got)
		}
	}
	for _, r := range []Recipe{
		{Title: "Тортилья-вертушка на четыре начинки", Slot: "lunch"},
		{Title: "Курица в сметанном соусе с макаронами", Slot: "lunch"},
		{Title: "Фаршированные перцы в аэрогриле", Slot: "dinner", Tags: []string{"meat", "hearty", "filling"}},
		{
			Title: "Шашлык из свинины в духовке с луком", Slot: "dinner",
			Ingredients: []RecipeIngredient{{"pork_neck", 200}, {"onion", 100}},
		},
		{
			Title: "Десерт из ряженки с бананом", Slot: "snack", TimeMin: 20, Tags: []string{"dessert"},
			Ingredients: []RecipeIngredient{{"gelatin", 2.5}, {"ryazhenka", 70}, {"banana", 50}},
		},
		{
			Title: "Куриные окорочка с майонезом", Slot: "dinner",
			Ingredients: []RecipeIngredient{{"chicken_legs", 250}, {"mayo", 20}},
		},
		{Title: "Смузи из банана, кефира и ягод", Slot: "snack", Tags: []string{"drink"}},
		{Title: "Свекольная запеканка", Slot: "dinner", Ingredients: []RecipeIngredient{{"beet", 225}, {"eggs", 0.5}}},
		{Title: "ПП-чизкейк в стакане", Slot: "snack", TimeMin: 15},
		{Title: "Свой торт", Slot: "snack", Own: true},
	} {
		if got := everydayPenalty(r); got != 0 {
			t.Errorf("%s: penalty = %g, want 0", r.Title, got)
		}
	}
}

func TestEverydaySoftPenalty(t *testing.T) {
	for _, r := range []Recipe{
		{Title: "Слоёный салат с тунцом и рисом", Slot: "lunch", Tags: []string{"salad", "protein"}},
		{Title: "Дрожжевые пирожки с джемом", Slot: "snack", TimeMin: 95},
		{Title: "Спринг-роллы с креветками", Slot: "snack", Tags: []string{"starter"}},
	} {
		if got := everydayPenalty(r); got <= 0 || got >= 2 {
			t.Errorf("%s: penalty = %g, want smaller than the wanted ingredient bonus", r.Title, got)
		}
	}
}
