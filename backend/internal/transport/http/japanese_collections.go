package http

import (
	"slices"
	"strconv"

	"racion/internal/i18n"
)

type collectionDishLink struct {
	Label, Href, Duration string
}

type collectionDish struct{ id, label string }

type collectionGuide struct {
	QuickLabel, NavLabel, HowLabel, PlanLabel string
	Dishes                                    map[string][]collectionDish
}

var collectionGuides = map[i18n.Lang]collectionGuide{
	"ja": {
		QuickLabel: "食材や料理から選ぶ", NavLabel: "レシピの目次", HowLabel: "献立の作り方", PlanLabel: "この特集から1週間の献立を作る",
		Dishes: map[string][]collectionDish{
			"budget-week": nil,
			"airfryer": {
				{"af_pork_tenderloin", "豚ヒレ肉"},
				{"af_carrot_honey", "にんじん"},
				{"af_pork_ribs", "スペアリブ"},
				{"af_chicken_tandoori", "タンドリーチキン"},
			},
		},
	},
	"de": {
		QuickLabel: "Direkt zum Rezept", NavLabel: "In dieser Sammlung", HowLabel: "Tipps zur Planung", PlanLabel: "Mit diesen Rezepten die Woche planen",
		Dishes: map[string][]collectionDish{
			"budget-week": nil,
			"new-year-table": {
				{"ny_mulled_wine_nonalco", "Alkoholfreier Glühwein"},
				{"salmon_canapes", "Lachs-Canapés"},
				{"ny_mandarin_cheesecake_nobake", "Mandarinen-Cheesecake"},
			},
			"soups": {
				{"dumplings_soup", "Pelmenisuppe"},
				{"lentil_soup", "Rote Linsensuppe"},
				{"broccoli_cream_soup", "Brokkolicremesuppe"},
				{"pumpkin_cream_soup", "Kürbiscremesuppe"},
			},
		},
	},
	"it": {
		QuickLabel: "Vai alla ricetta", NavLabel: "In questa raccolta", HowLabel: "Come organizzarsi", PlanLabel: "Pianifica la settimana con queste ricette",
		Dishes: map[string][]collectionDish{
			"airfryer": {
				{"af_mackerel_lemon", "Sgombro al limone"},
				{"af_pork_ribs", "Costine di maiale"},
				{"af_brussels_bacon", "Cavoletti con bacon"},
			},
			"new-year-table": {
				{"ny_pike_perch_baked_veg", "Lucioperca al forno"},
				{"bd_tartlets_salmon", "Tartellette al salmone"},
				{"ny_canape_cheese_grapes", "Spiedini di prosciutto e uva"},
				{"ny_eggs_stuffed_caviar", "Uova farcite"},
			},
		},
	},
}

// Берём адрес и время из тех же карточек, что видны в подборке.
func collectionDishLinks(byID map[string]recipeCard, dishes []collectionDish, lang i18n.Lang) []collectionDishLink {
	var links []collectionDishLink
	for _, dish := range dishes {
		if c, ok := byID[dish.id]; ok {
			link := collectionDishLink{Label: dish.label, Href: c.Href}
			if c.TimeMin > 0 {
				link.Duration = c.TimeLabel
				if lang == "ja" {
					link.Duration = strconv.Itoa(c.TimeMin) + "分"
				}
			}
			links = append(links, link)
		}
	}
	return links
}

// Гарниры в каталоге встречаются и среди ужинов, и среди перекусов.
// Показываем каждый рецепт один раз, отдельно от основного блюда.
func airfryerCollectionGroups(cards []recipeCard, lang i18n.Lang) []extraGroup {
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
	for _, g := range []struct{ key, ja, it string }{
		{"meat", "豚肉・牛肉のおかず", "Carne"},
		{"poultry", "鶏肉・七面鳥のおかず", "Pollo e tacchino"},
		{"fish", "魚介のおかず", "Pesce e frutti di mare"},
		{"vegetables", "野菜・豆腐・豆のおかず", "Verdure, tofu e legumi"},
		{"sides", "付け合わせ", "Contorni"},
		{"breakfast", "朝食", "Colazione"},
		{"snack", "おやつ・おつまみ", "Dolci e spuntini"},
		{"other", "その他のレシピ", "Altre ricette"},
	} {
		if items := byKey[g.key]; len(items) > 0 {
			title := g.ja
			if lang == "it" {
				title = g.it
			}
			groups = append(groups, extraGroup{g.key, title, items})
		}
	}
	return groups
}

func germanSoupGroups(cards []recipeCard) []extraGroup {
	groups := []extraGroup{{"quick", "Bis 25 Minuten", nil}, {"medium", "26 bis 45 Minuten", nil}, {"long", "Über 45 Minuten", nil}, {"other", "Weitere Suppen", nil}}
	for _, card := range cards {
		i := 2
		switch {
		case card.TimeMin <= 0:
			i = 3
		case card.TimeMin <= 25:
			i = 0
		case card.TimeMin <= 45:
			i = 1
		}
		groups[i].Cards = append(groups[i].Cards, card)
	}
	return slices.DeleteFunc(groups, func(g extraGroup) bool { return len(g.Cards) == 0 })
}
