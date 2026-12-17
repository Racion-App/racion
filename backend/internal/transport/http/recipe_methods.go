package http

import (
	"net/url"
	"sort"
	"strconv"
	"strings"

	"racion/internal/i18n"
	"racion/internal/planner"
)

const methodPageSize = 24

// Способ приготовления берём из рецепта. Совместимость техники в планировщике
// не означает, что в рецепте для духовки есть инструкция для аэрогриля.
func methodDish(r planner.Recipe) bool {
	return r.ID != "" && !r.Hidden && !r.Own && !r.IsJar() && r.Slot != "cocktail"
}

func usesPan(r planner.Recipe) bool {
	if strings.Contains(strings.ToLower(r.Title), "сковород") {
		return true
	}
	for _, step := range r.Steps {
		if strings.Contains(step, "сковород") || strings.Contains(step, "Сковород") {
			return true
		}
	}
	return false
}

type methodFilter struct {
	Label, Href string
	Active      bool
	Count       int
}
type methodOptions struct {
	Query, Slot, Order string
	Page               int
}

func parseMethodOptions(q url.Values) (methodOptions, bool) {
	f := methodOptions{Query: strings.TrimSpace(q.Get("q")), Slot: q.Get("slot"), Order: q.Get("order"), Page: 1}
	if len([]rune(f.Query)) > 100 {
		return f, false
	}
	switch f.Slot {
	case "", "breakfast", "lunch", "dinner", "snack":
	default:
		return f, false
	}
	switch f.Order {
	case "", "time", "cost":
	default:
		return f, false
	}
	if q.Has("page") {
		p, err := strconv.Atoi(q.Get("page"))
		if err != nil || p < 1 {
			return f, false
		}
		f.Page = p
	}
	return f, true
}

func (f methodOptions) href(path string) string {
	q := url.Values{}
	if f.Query != "" {
		q.Set("q", f.Query)
	}
	if f.Order != "" {
		q.Set("order", f.Order)
	}
	if f.Slot != "" {
		q.Set("slot", f.Slot)
	}
	if f.Page > 1 {
		q.Set("page", strconv.Itoa(f.Page))
	}
	if len(q) == 0 {
		return path
	}
	return path + "?" + q.Encode()
}

type methodResult struct {
	Options                         methodOptions
	Meals, Sorts                    []methodFilter
	Total, Found, Pages, Start, End int
	Priced                          bool
	Cards                           []recipeCard
}

func (s *Server) methodResults(g recipeShelf, ids []string, pl pageLocale, q url.Values) (*methodResult, bool) {
	f, ok := parseMethodOptions(q)
	if !ok {
		return nil, false
	}
	out := &methodResult{Options: f, Total: len(ids)}
	pool := make([]planner.Recipe, 0, len(ids))
	for _, id := range ids {
		pool = append(pool, s.catalog.RecipeByID[id])
	}
	if f.Query != "" {
		pool = s.svc.Catalog.Search(f.Query, pool, pl.L)
	}
	counts := map[string]int{}
	filtered := make([]planner.Recipe, 0, len(pool))
	for _, r := range pool {
		counts[r.Slot]++
		if f.Slot == "" || f.Slot == r.Slot {
			filtered = append(filtered, r)
		}
	}
	counts[""] = len(pool)
	for _, tab := range [][2]string{{"", "Все"}, {"breakfast", "Завтрак"}, {"lunch", "Обед"}, {"dinner", "Ужин"}, {"snack", "Перекус"}} {
		slot, label := tab[0], tab[1]
		if slot != "" && counts[slot] == 0 && slot != f.Slot {
			continue
		}
		next := f
		next.Slot = slot
		next.Page = 1
		out.Meals = append(out.Meals, methodFilter{Label: label, Href: next.href(g.path()), Active: slot == f.Slot, Count: counts[slot]})
	}
	out.Found = len(filtered)
	out.Pages = max(1, (out.Found+methodPageSize-1)/methodPageSize)
	if f.Page > out.Pages {
		return nil, false
	}
	for _, r := range filtered {
		if _, ok := recipePrice(s.catalog, r, pl.Country.Code); ok {
			out.Priced = true
			break
		}
	}
	for _, item := range [][2]string{{"", "По списку"}, {"time", "Быстрее"}, {"cost", "Дешевле"}} {
		if item[0] == "cost" && !out.Priced && f.Order != "cost" {
			continue
		}
		next := f
		next.Order = item[0]
		next.Page = 1
		out.Sorts = append(out.Sorts, methodFilter{Label: item[1], Href: next.href(g.path()), Active: item[0] == f.Order})
	}
	switch f.Order {
	case "time":
		sort.SliceStable(filtered, func(i, j int) bool { return filtered[i].TimeMin < filtered[j].TimeMin })
	case "cost":
		costs := make(map[string]float64, len(filtered))
		for _, r := range filtered {
			if cost, priced := recipePrice(s.catalog, r, pl.Country.Code); priced && cost > 0 {
				costs[r.ID] = cost
			}
		}
		sort.SliceStable(filtered, func(i, j int) bool {
			a, b := costs[filtered[i].ID], costs[filtered[j].ID]
			return a > 0 && (b == 0 || a < b)
		})
	}
	offset := (f.Page - 1) * methodPageSize
	out.Start = offset + 1
	out.End = min(out.Found, offset+methodPageSize)
	for _, r := range filtered[offset:out.End] {
		out.Cards = append(out.Cards, s.card(r, pl))
	}
	return out, true
}

func (m *methodResult) pager(data map[string]any, path string) {
	data["Page"], data["Pages"] = m.Options.Page, m.Pages
	addRecipePager(data, m.Options.Page, m.Pages, func(n int) string {
		f := m.Options
		f.Page = n
		return f.href(path)
	})
}

func recipeCount(n int) string {
	return strconv.Itoa(n) + " " + i18n.Plural(i18n.RU, n, "catalog.recipe")
}
