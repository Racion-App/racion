package planner

import (
	"slices"
	"strings"
	"unicode"
)

// everydayUnsuitable — порог исключения из автоматического подбора. Даже
// первый повтор (+6 в pick) предпочтительнее соуса вместо полноценного обеда.
const everydayUnsuitable = 8.0

// everydayPenalty оценивает роль блюда в обычной неделе. Не применяется
// к праздничному столу, гарнирам и явно выбранным пользователем рецептам.
func everydayPenalty(r Recipe) float64 {
	if r.Own {
		return 0
	}
	if r.IsJar() || r.Slot == "cocktail" {
		return everydayUnsuitable
	}
	main := r.Slot == "lunch" || r.Slot == "dinner"
	snack := r.Slot == "snack"
	for _, tag := range r.Tags {
		switch tag {
		case "side", "sauce", "preserve", "quickpickle", "bar", "alcohol", "festive":
			return everydayUnsuitable
		case "filling":
			// Тег есть и у полноценных фаршированных блюд на ужин.
			if snack {
				return everydayUnsuitable
			}
		case "starter", "dessert":
			if main {
				return everydayUnsuitable
			}
		}
	}
	has := func(tag string) bool { return slices.Contains(r.Tags, tag) }
	// У салата в желе нет обязательного тега festive. Желатин сам по себе
	// бывает и в обычном творожном десерте, майонез — в основных блюдах.
	var gelatin, mayo bool
	for _, item := range r.Ingredients {
		if item.Amount > 0 {
			gelatin = gelatin || item.IngredientID == "gelatin"
			mayo = mayo || item.IngredientID == "mayo"
		}
	}
	if gelatin && (mayo || has("salad")) {
		return everydayUnsuitable
	}
	if main && !has("soup") && onlyVegetablesAndDressing(r.Ingredients) {
		return everydayUnsuitable
	}

	// Основное название общее для всех языков. В части каталога у начинок
	// и фуршетных закусок есть только описание назначения в названии.
	title := strings.ToLower(r.Title)
	if main && appetizerOnly(r, title) {
		return everydayUnsuitable
	}
	if has("drink") && !(snack && strings.Contains(title, "смузи")) {
		return everydayUnsuitable
	}
	if strings.Contains(title, "в луковой шелухе") || strings.Contains(title, "к блинам") || strings.Contains(title, "для блинов") ||
		strings.Contains(title, "на новый год") || strings.Contains(title, "новогодн") ||
		strings.Contains(title, "фуршет") || strings.Contains(title, "тарталетк") {
		return everydayUnsuitable
	}
	// Целые слова отделяют торт от тортильи, соус от курицы в соусе.
	for word := range strings.FieldsFuncSeq(title, func(c rune) bool { return !unicode.IsLetter(c) }) {
		switch word {
		case "торт", "тортик", "кулич", "медовик", "канапе", "соус", "маринад", "заправка", "начинка":
			return everydayUnsuitable
		case "чизкейк", "пирожное", "бисквит":
			if !snack || r.TimeMin > 60 {
				return everydayUnsuitable
			}
		case "печенье", "фондан":
			if !snack {
				return everydayUnsuitable
			}
		case "закуска":
			if main {
				return everydayUnsuitable
			}
		}
	}

	// Простые сладкие завтраки и салаты с белком остаются в подборе.
	// Штрафы меньше повтора и бонуса за желаемый продукт (-2).
	if has("salad") && (r.TimeMin > 60 || strings.Contains(title, "слоёный") || strings.Contains(title, "слоеный")) {
		return 1.2
	}
	if snack && (has("spicy") || has("starter")) {
		return 1.8
	}
	if snack && r.TimeMin > 45 {
		return 0.9
	}
	if r.Slot == "breakfast" && has("dessert") {
		return 0.6
	}
	return 0
}

// В карточках без starter назначение иногда указано только в подводке.
// Явно упомянутый вариант обеда или ужина оставляем, как и тёплое
// основное блюдо, к которому планировщик сам подберёт гарнир.
func appetizerOnly(r Recipe, title string) bool {
	if NeedsSide(r) || slices.Contains(r.Tags, "soup") {
		return false
	}
	if strings.Contains(title, "нарезка") || strings.Contains(title, "сырная тарелка") ||
		strings.Contains(title, "мясная тарелка") || strings.Contains(title, "тарелка солений") {
		return true
	}
	// У старых карточек описания может не быть. Треугольники из ломтиков
	// плавленого сыра, в отличие от выпечки или кесадильи, подают как закуску.
	if strings.Contains(title, "треугольник") {
		cheese, dough := false, false
		for _, x := range r.Ingredients {
			switch x.IngredientID {
			case "cheese_processed":
				cheese = true
			case "tortilla", "lavash", "pita", "puff_pastry":
				dough = true
			default:
				dough = dough || strings.HasPrefix(x.IngredientID, "flour") ||
					strings.HasPrefix(x.IngredientID, "bread_") || strings.Contains(x.IngredientID, "dough")
			}
		}
		if cheese && !dough {
			return true
		}
	}
	description := strings.ToLower(strings.TrimSpace(r.Description))
	if !strings.Contains(description, "закуск") || strings.Contains(description, "обед") ||
		strings.Contains(description, "ужин") || strings.Contains(description, "основное блюдо") {
		return false
	}
	return strings.HasPrefix(description, "закуска из ") || strings.HasPrefix(description, "холодная закуска") ||
		strings.HasPrefix(description, "горячая закуска") || strings.HasSuffix(description, "как закуску.") ||
		strings.HasSuffix(description, "горячая закуска.") || strings.HasSuffix(description, "холодная закуска.")
}

// Только овощи с приправами — гарнир, в том числе под видом шашлыка.
// Amount бывает в граммах, миллилитрах или штуках. Не складываем эти
// величины и не отбрасываем дробные порции. Любой другой продукт (например,
// половина яйца, нут или сыр) исключает срабатывание этого правила.
func onlyVegetablesAndDressing(items []RecipeIngredient) bool {
	vegetables := false
	for _, item := range items {
		if item.Amount <= 0 {
			continue
		}
		switch item.IngredientID {
		case "beet", "beet_boiled", "carrot", "cabbage", "cucumber", "tomato",
			"bell_pepper", "eggplant", "zucchini", "radish", "daikon":
			vegetables = true
		case "salt", "sugar", "black_pepper", "allspice", "nutmeg", "paprika",
			"dill", "parsley", "basil", "cilantro", "mint", "oregano", "thyme_fresh", "thyme_dried",
			"garlic", "onion", "red_onion", "green_onion",
			"soy_sauce", "vinegar", "balsamic", "sunflower_oil", "olive_oil", "lemon":
			// Приправы и маринад.
		default:
			return false
		}
	}
	return vegetables
}
