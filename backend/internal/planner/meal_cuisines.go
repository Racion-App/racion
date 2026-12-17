package planner

// Частота и обязательный выбор действуют за общим ужином. В другие
// приёмы пищи учитываем пожелания только тех, кто ест за этим столом.
func mealCuisines(p Params, day int, slot string) (want dinnerMask) {
	if slot != "dinner" {
		for _, pref := range p.DinnerPrefs {
			if sharedMeal(p, dinnerSeat(pref.For), slot, day) {
				want |= dinnerBit(pref.Style)
			}
		}
	}
	return want
}
