package http

import (
	"math"
	"net/url"
	"sort"
	"strconv"
	"strings"

	"racion/internal/i18n"
	"racion/internal/planner"
)

const shelfPageSize = 24

func shelfDish(r planner.Recipe) bool {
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

type shelfFilter struct {
	Label, Href string
	Active      bool
	Count       int
}

type shelfOptions struct {
	Query, Slot, Order, Limit string
	Page, Servings            int
	maxCost                   float64
}

func parseShelfOptions(g recipeShelf, q url.Values) (shelfOptions, bool) {
	f := shelfOptions{Query: strings.TrimSpace(q.Get("q")), Slot: q.Get("slot"), Order: q.Get("order"), Page: 1, Servings: 1}
	if len([]rune(f.Query)) > 100 || (g.Target != 0 && f.Slot != "") {
		return f, false
	}
	switch f.Slot {
	case "", "breakfast", "lunch", "dinner", "snack":
	default:
		return f, false
	}
	switch f.Order {
	case "", "time", "cost":
	case "protein":
		if g.Target == 0 {
			return f, false
		}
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
	if g.Section == "budget" {
		if v := q.Get("servings"); v != "" {
			n, err := strconv.Atoi(v)
			if err != nil || n < 1 || n > 12 {
				return f, false
			}
			f.Servings = n
		}
		v := strings.ReplaceAll(strings.TrimSpace(q.Get("limit")), ",", ".")
		if v != "" {
			whole, frac, _ := strings.Cut(v, ".")
			if len(whole) == 0 || len(whole) > 9 || len(frac) > 2 || strings.Trim(whole+frac, "0123456789") != "" {
				return f, false
			}
			n, err := strconv.ParseFloat(v, 64)
			if err != nil {
				return f, false
			}
			f.maxCost = n
			f.Limit = strconv.FormatFloat(n, 'f', -1, 64)
		}
	}
	return f, true
}

func (f shelfOptions) filtered() bool {
	return f.Query != "" || f.Slot != "" || f.Order != "" || f.Servings > 1 || f.Limit != ""
}

func (f shelfOptions) href(path string) string {
	q := url.Values{}
	if f.Query != "" {
		q.Set("q", f.Query)
	}
	if f.Slot != "" {
		q.Set("slot", f.Slot)
	}
	if f.Order != "" {
		q.Set("order", f.Order)
	}
	if f.Servings > 1 {
		q.Set("servings", strconv.Itoa(f.Servings))
	}
	if f.Limit != "" {
		q.Set("limit", f.Limit)
	}
	if f.Page > 1 {
		q.Set("page", strconv.Itoa(f.Page))
	}
	if len(q) == 0 {
		return path
	}
	return path + "?" + q.Encode()
}

type shelfResult struct {
	Options                         shelfOptions
	Meals, Sorts                    []shelfFilter
	Total, Found, Pages, Start, End int
	MinKcal, MaxKcal                int
	Minimum, ServingLabel           string
	Priced, Filtered                bool
	Cards                           []recipeCard
}

func (s *Server) shelfResults(g recipeShelf, ids []string, pl pageLocale, q url.Values) (*shelfResult, bool) {
	f, ok := parseShelfOptions(g, q)
	if !ok {
		return nil, false
	}
	out := &shelfResult{Options: f, Total: len(ids), Filtered: f.filtered(), ServingLabel: "за порцию"}
	if f.Servings > 1 {
		out.ServingLabel = "за " + strconv.Itoa(f.Servings) + " порции"
		if f.Servings >= 5 {
			out.ServingLabel = "за " + strconv.Itoa(f.Servings) + " порций"
		}
	}
	pool := make([]planner.Recipe, 0, len(ids))
	proteins := map[string]int{}
	for _, id := range ids {
		r := s.catalog.RecipeByID[id]
		pool = append(pool, r)
		if g.Target != 0 {
			k, p, _, _ := s.catalog.Nutrition(r)
			proteins[id] = int(math.Round(p))
			kcal := int(math.Round(k))
			if out.MinKcal == 0 || kcal < out.MinKcal {
				out.MinKcal = kcal
			}
			out.MaxKcal = max(out.MaxKcal, kcal)
		}
	}
	if f.Query != "" {
		pool = s.svc.Catalog.Search(f.Query, pool, pl.L)
	}
	counts := map[string]int{}
	costs := map[string]float64{}
	filtered := pool[:0]
	budget := g.Section == "budget"
	var minimum float64
	for _, r := range pool {
		matches := f.Slot == "" || f.Slot == r.Slot
		if budget || f.Order == "cost" || (!out.Priced && matches) {
			if cost, priced := recipePrice(s.catalog, r, pl.Country.Code); priced && cost > 0 {
				out.Priced = true
				total := pl.Country.RoundMoney(cost * float64(f.Servings))
				costs[r.ID] = total
				if matches && (minimum == 0 || total < minimum) {
					minimum = total
				}
			}
		}
		if f.Limit != "" && (costs[r.ID] <= 0 || costs[r.ID] > f.maxCost) {
			continue
		}
		counts[r.Slot]++
		counts[""]++
		if matches {
			filtered = append(filtered, r)
		}
	}
	if minimum > 0 {
		out.Minimum = formatMoney(pl.Country, minimum)
	}
	if g.Target == 0 {
		for _, tab := range [][2]string{{"", "Все"}, {"breakfast", "Завтрак"}, {"lunch", "Обед"}, {"dinner", "Ужин"}, {"snack", "Перекус"}} {
			slot, label := tab[0], tab[1]
			if !budget && slot != "" && counts[slot] == 0 && slot != f.Slot {
				continue
			}
			next := f
			next.Slot, next.Page = slot, 1
			out.Meals = append(out.Meals, shelfFilter{Label: label, Href: next.href(g.path()), Active: slot == f.Slot, Count: counts[slot]})
		}
	}
	out.Found = len(filtered)
	out.Pages = max(1, (out.Found+shelfPageSize-1)/shelfPageSize)
	if f.Page > out.Pages {
		return nil, false
	}
	for _, item := range [][2]string{{"", "По списку"}, {"time", "Быстрее"}, {"cost", "Дешевле"}, {"protein", "Больше белка"}} {
		if item[0] == "cost" && !out.Priced && f.Order != "cost" || item[0] == "protein" && g.Target == 0 {
			continue
		}
		next := f
		next.Order, next.Page = item[0], 1
		out.Sorts = append(out.Sorts, shelfFilter{Label: item[1], Href: next.href(g.path()), Active: item[0] == f.Order})
	}
	// Сначала отбираем и сортируем весь каталог. На страницу выводим только её часть.
	switch f.Order {
	case "time":
		sort.SliceStable(filtered, func(i, j int) bool { return filtered[i].TimeMin < filtered[j].TimeMin })
	case "protein":
		sort.SliceStable(filtered, func(i, j int) bool { return proteins[filtered[i].ID] > proteins[filtered[j].ID] })
	case "cost":
		sort.SliceStable(filtered, func(i, j int) bool {
			a, b := costs[filtered[i].ID], costs[filtered[j].ID]
			return a > 0 && (b == 0 || a < b)
		})
	}
	offset := (f.Page - 1) * shelfPageSize
	out.Start = offset + 1
	out.End = min(out.Found, offset+shelfPageSize)
	for _, r := range filtered[offset:out.End] {
		card := s.card(r, pl)
		if g.Target != 0 {
			card.ProteinGrams = proteins[r.ID]
			card.SelectionLabel = strconv.Itoa(card.ProteinGrams) + " г белка"
		}
		if budget && costs[r.ID] > 0 {
			card.Money = formatMoney(pl.Country, costs[r.ID])
		}
		out.Cards = append(out.Cards, card)
	}
	return out, true
}

func (m *shelfResult) pager(data map[string]any, path string) {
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
