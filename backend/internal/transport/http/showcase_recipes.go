package http

// Берём готовые карточки текущего каталога: язык, цены и доступность
// у витрины те же, что у обычных результатов. Пагинацию не меняем.
func showcaseRecipes(cards []recipeCard) (featured, quick []recipeCard) {
	seen := make(map[string]bool)
	selectCards := func(ids []string, maxMinutes int) []recipeCard {
		out := make([]recipeCard, 0, len(ids))
		add := func(c recipeCard) {
			if seen[c.ID] || c.Image == "" || c.Title == "" || c.Jar || c.Kid || c.Slot == "cocktail" || c.TimeMin < 1 || (maxMinutes > 0 && c.TimeMin > maxMinutes) {
				return
			}
			seen[c.ID] = true
			out = append(out, c)
		}
		for _, id := range ids {
			for _, c := range cards {
				if c.ID == id {
					add(c)
					break
				}
			}
		}
		// В локальной базе или после снятия блюда с публикации выбор может
		// быть меньше. Сохраняем ограничение времени и уникальность.
		for _, c := range cards {
			if len(out) == len(ids) {
				break
			}
			add(c)
		}
		return out
	}
	featured = selectCards([]string{"as_ramen_chicken_egg", "syrniki", "salmon_rice", "lasagna_classic"}, 0)
	quick = selectCards([]string{"pasta_pesto_chicken", "caesar_shrimp", "avocado_toast", "as_fried_rice_shrimp"}, 20)
	return featured, quick
}
