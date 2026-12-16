package http

import (
	"racion/internal/i18n"
	"strings"
)

// Идентификаторы и длительность общедоступных занятий из frontend/src/lib/workouts.ts.
// Дневник, вес и история тренировок остаются на устройстве пользователя.
func kitchenPrograms() []map[string]any {
	var items []map[string]any
	for _, p := range []struct {
		id       string
		seconds  int
		activity string
	}{
		{"starter", 300, "walk"},
		{"chair", 360, "other"},
		{"steps", 1200, "walk"},
		{"basic", 1200, "gym"},
		{"legs", 1320, "gym"},
		{"mat", 960, "gym"},
		{"weights", 1140, "gym"},
		{"outdoor", 1320, "walk"},
		{"loosen", 240, "other"},
		{"wake", 480, "walk"},
		{"evening", 600, "other"},
		{"stable", 1080, "gym"},
		{"seatFlow", 480, "other"},
		{"kitchen", 180, "other"},
		{"floor", 1200, "gym"},
		{"glutes", 1500, "gym"},
		{"arms", 1080, "gym"},
		{"stride", 1500, "walk"},
		{"strideLong", 2040, "walk"},
		{"steady", 1080, "walk"},
		{"weighted", 1500, "gym"},
		{"support", 1080, "gym"},
		{"control", 1500, "gym"},
		{"floorShort", 780, "gym"},
		{"power45", 2700, "gym"},
		{"step30", 1800, "walk"},
		{"home40", 2400, "gym"},
		{"trek60", 3600, "walk"},
		{"form30", 1800, "gym"},
		{"support30", 1800, "gym"},
		{"beat35", 2100, "walk"},
		{"lift35", 2100, "gym"},
		{"lower35", 2100, "gym"},
		{"pace40", 2400, "walk"},
		{"mix40", 2400, "gym"},
		{"hike45", 2700, "walk"},
		{"mat45", 2700, "gym"},
		{"distance50", 3000, "walk"},
		{"round50", 3000, "gym"},
		{"strong50", 3000, "gym"},
		{"endurance55", 3300, "gym"},
		{"all60", 3600, "gym"},
	} {
		name := i18n.T(i18n.RU, "work."+p.id)
		if strings.HasPrefix(name, "work.") {
			continue
		}
		items = append(items, map[string]any{"название": name, "секунд": p.seconds, "тип": p.activity})
	}
	return items
}
