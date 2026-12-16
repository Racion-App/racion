package http

import "racion/internal/i18n"

var quickPartyMenu = struct {
	Title, Intro string
	IDs          []string
}{
	"Три закуски без плиты и духовки",
	"Сначала разложите мясную нарезку с корнишонами. Затем нарежьте помидоры и моцареллу для капрезе. Багет с творожным сыром и лососем соберите перед подачей, чтобы хлеб сохранил хруст.",
	[]string{"bd_meat_platter", "bd_caprese_platter", "baguette_salmon_cream_cheese"},
}

func (s *Server) partyStarters(pl pageLocale) []recipeCard {
	if pl.L != i18n.RU {
		return nil
	}
	var cards []recipeCard
	for _, id := range quickPartyMenu.IDs {
		rc, ok := s.catalog.RecipeByID[id]
		if !ok || rc.Hidden || len(rc.Equipment) != 0 {
			return nil
		}
		cards = append(cards, s.card(rc, pl))
	}
	return cards
}

type collectionCard struct {
	Name, Slug, Description, Cover, Href string
	Count                                int
}

type collectionSection struct {
	Key, Title string
	Cards      []collectionCard
}

var turkishSections = []struct {
	Key, Title string
	Slugs      []string
}{
	{"everyday", "Günlük öğünler", []string{"breakfast-ideas", "lunch-ideas", "dinner-ideas", "quick20", "no-oven", "chicken-dinners", "soups", "lunchbox", "budget-week"}},
	{"family", "Çocuklar için", []string{"kids-1-3", "kids-dinner", "kids-party"}},
	{"special", "Davet sofraları", []string{"guests-quick", "birthday-table", "festive-table", "new-year-table", "cocktails", "christmas-table", "valentines-dinner", "womens-day-brunch", "mens-day", "easter-table", "thanksgiving-dinner", "halloween-party", "maslenitsa-week", "oktoberfest-home"}},
	{"light", "Salatalar ve dengeli öğünler", []string{"salads", "pp-salads", "pp-breakfasts", "protein", "bowls", "vegetarian", "lent-menu"}},
	{"kitchen", "Mutfaklar ve pişirme yöntemleri", []string{"airfryer", "dacha-grill", "pizza-home", "georgian", "asia", "desserts", "viral-feed", "childhood-food", "screen-food"}},
}

// Сохраняем новые подборки, даже если для них ещё не выбрали раздел.
func groupTurkishCollections(cards []collectionCard) []collectionSection {
	bySlug := make(map[string]collectionCard, len(cards))
	for _, card := range cards {
		bySlug[card.Slug] = card
	}
	var sections []collectionSection
	for _, def := range turkishSections {
		group := collectionSection{Key: def.Key, Title: def.Title}
		for _, slug := range def.Slugs {
			if card, ok := bySlug[slug]; ok {
				group.Cards = append(group.Cards, card)
				delete(bySlug, slug)
			}
		}
		if len(group.Cards) > 0 {
			sections = append(sections, group)
		}
	}
	more := collectionSection{Key: "more", Title: "Diğer koleksiyonlar"}
	for _, card := range cards {
		if _, ok := bySlug[card.Slug]; ok {
			more.Cards = append(more.Cards, card)
			delete(bySlug, card.Slug)
		}
	}
	if len(more.Cards) > 0 {
		sections = append(sections, more)
	}
	return sections
}
