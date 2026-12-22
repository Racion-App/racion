package http

import (
	"slices"
	"strconv"
)

type japaneseDishLink struct {
	Label, Href, Duration string
}

// Берём адрес и время из тех же карточек, что видны в подборке.
func japaneseAirfryerLinks(byID map[string]recipeCard) []japaneseDishLink {
	var links []japaneseDishLink
	for _, dish := range []struct{ id, label string }{
		{"af_pork_tenderloin", "豚ヒレ肉"},
		{"af_carrot_honey", "にんじん"},
		{"af_pork_ribs", "スペアリブ"},
		{"af_chicken_tandoori", "タンドリーチキン"},
	} {
		if c, ok := byID[dish.id]; ok {
			link := japaneseDishLink{Label: dish.label, Href: c.Href}
			if c.TimeMin > 0 {
				link.Duration = strconv.Itoa(c.TimeMin) + "分"
			}
			links = append(links, link)
		}
	}
	return links
}

// Гарниры в каталоге встречаются и среди ужинов, и среди перекусов.
// Показываем каждый рецепт один раз, отдельно от основного блюда.
func japaneseAirfryerGroups(cards []recipeCard) []extraGroup {
	byKey := make(map[string][]recipeCard)
	for _, card := range cards {
		key := "other"
		switch {
		case slices.Contains(card.Tags, "side"):
			key = "sides"
		case card.Slot == "breakfast", card.Slot == "snack":
			key = card.Slot
		case slices.Contains(card.Tags, "poultry"):
			key = "poultry"
		case slices.Contains(card.Tags, "meat"):
			key = "meat"
		case slices.Contains(card.Tags, "fish"), slices.Contains(card.Tags, "seafood"):
			key = "fish"
		case slices.Contains(card.Tags, "vegetarian"):
			key = "vegetables"
		}
		byKey[key] = append(byKey[key], card)
	}
	var groups []extraGroup
	for _, g := range []struct{ key, title string }{
		{"meat", "豚肉・牛肉のおかず"},
		{"poultry", "鶏肉・七面鳥のおかず"},
		{"fish", "魚介のおかず"},
		{"vegetables", "野菜・豆腐・豆のおかず"},
		{"sides", "付け合わせ"},
		{"breakfast", "朝食"},
		{"snack", "おやつ・おつまみ"},
		{"other", "その他のレシピ"},
	} {
		if items := byKey[g.key]; len(items) > 0 {
			groups = append(groups, extraGroup{g.key, g.title, items})
		}
	}
	return groups
}
