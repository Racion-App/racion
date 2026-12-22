package http

import (
	"bytes"
	"encoding/json"
	"fmt"
	"html/template"
	"math"
	"net/http"
	"os"
	"path/filepath"
	"slices"
	"strconv"
	"strings"
	"time"
	"unicode"

	"go.uber.org/zap"

	"racion/internal/domain"
	"racion/internal/i18n"
	"racion/internal/planner"
	"racion/internal/service"
)

// Страница рецепта: все блоки считаются из данных, ничего не сочиняется.

// recipeQty сохраняет четверти плода и доли грамма в ингредиентах и JSON-LD.
// Для фасовок в списке покупок остаётся обычное округление.
func recipeQty(l i18n.Lang, amount float64, unit string) string {
	switch unit {
	case "pcs":
	case "ml", "g":
		if amount >= 1000 {
			amount /= 1000
			if unit == "ml" {
				unit = "l"
			} else {
				unit = "kg"
			}
		}
	default:
		return formatQty(l, amount, unit)
	}
	dec := i18n.Meta(l).Decimal
	if dec == "" {
		dec = ","
	}
	n := strconv.FormatFloat(math.Round(amount*1000)/1000, 'f', -1, 64)
	return strings.Replace(n, ".", dec, 1) + " " + i18n.T(l, "unit."+unit)
}

type ingredientLine struct {
	N        int
	ID       string
	Name     string
	Amount   float64
	Quantity string
	Unit     string
	Pantry   bool
	ToTaste  bool   // щепотка: меньше грамма, число не показываем
	PackNote string // «упаковка 800 г ≈ 390 ₽» — по справочным ценам, если есть
	Cost     float64
	Image    string
	Where    string // «не везде: Лента, Ашан, Metro» — продукт с ограниченной доступностью
}

type stepView struct {
	Number int
	Hint   *cookingHint
	Text   string
	HTML   template.HTML // текст шага, где первое упоминание продукта — ссылка на его строку с номером
}

type tagLink struct {
	Label string
	Href  string
}

var tagLabels = []struct{ Tag, Href string }{
	{"pp", "/recipes?tag=pp"},
	{"protein", "/recipes?tag=protein"},
	{"soup", "/recipes?tag=soup"},
	{"salad", "/recipes?tag=salad"},
	{"vegetarian", "/recipes?tag=vegetarian"},
	{"sweet", "/recipes?tag=sweet"},
	{"spicy", "/recipes?tag=spicy"},
	{"hearty", "/recipes?tag=hearty"},
	{"quick", "/recipes?time=20"},
	{"kids", "/recipes?tag=kids"},
	{"kidmenu", "/recipes?tag=kidmenu"},
	{"nocook", "/recipes?eq=nocook"},
	{"premium", "/recipes?tag=premium"},
}

// stem — основа слова для грубого поиска упоминаний продукта в тексте шага:
// первые четыре буквы («кури» ловит и «куриные», и «курицу»), короткие слова целиком,
// у четырёхбуквенных с гласной на конце гласную отбрасываем («яйца» → «яйц»).
func stem(w string) string {
	r := []rune(service.Norm(w))
	if len(r) < 3 {
		return ""
	}
	n := 4
	if len(r) < n {
		n = len(r)
	}
	if len(r) == 4 && strings.ContainsRune("аоыиеяуaeiouy", r[3]) {
		n = 3
	}
	return string(r[:n])
}

// wordMatches — начинается ли слово с основы. У трёхбуквенной основы допускаем
// только окончание: «мед» ловит «медом», но не «медленно».
func wordMatches(w, sm string) bool {
	w = service.Norm(w)
	return strings.HasPrefix(w, sm) && (len([]rune(sm)) > 3 || len([]rune(w)) <= len([]rune(sm))+2)
}

func markStep(text string, ings []ingredientLine, l i18n.Lang) template.HTML {
	type key struct {
		n      int
		sm, id string
		pantry bool
	}
	var keys []key
	for _, line := range ings {
		fields := strings.Fields(line.Name)
		if len(fields) == 0 || line.Pantry && l != i18n.RU {
			continue
		}
		if sm := stem(strings.TrimRight(fields[0], ",()")); sm != "" {
			keys = append(keys, key{line.N, sm, line.ID, line.Pantry})
		}
	}
	used := map[int]bool{}
	var b strings.Builder
	rs := []rune(text)
	for i := 0; i < len(rs); {
		if !unicode.IsLetter(rs[i]) {
			b.WriteString(template.HTMLEscapeString(string(rs[i])))
			i++
			continue
		}
		j := i + 1
		for j < len(rs) && unicode.IsLetter(rs[j]) {
			j++
		}
		raw := string(rs[i:j])
		w := service.Norm(raw)
		var prev, next string
		if l == i18n.RU {
			a, z := i, j
			for a > 0 && unicode.IsSpace(rs[a-1]) {
				a--
			}
			start := a
			for start > 0 && unicode.IsLetter(rs[start-1]) {
				start--
			}
			for z < len(rs) && unicode.IsSpace(rs[z]) {
				z++
			}
			end := z
			for end < len(rs) && unicode.IsLetter(rs[end]) {
				end++
			}
			prev, next = service.Norm(string(rs[start:a])), service.Norm(string(rs[z:end]))
		}
		best, n := 0, 0
		for _, k := range keys {
			basic := wordMatches(w, k.sm)
			if l != i18n.RU {
				if basic && !used[k.n] {
					n = k.n
					break
				}
				continue
			}
			score := ruStepMatch(k.id, w, prev, next, basic)
			if score > best {
				best, n = score, k.n
				if k.pantry {
					n = 0
				}
			} else if score == best {
				n = 0
			}
		}
		if n > 0 && !used[n] {
			used[n] = true
			fmt.Fprintf(&b, `<a class="steps__ref" href="#ing-%d">%s<sup>%d</sup></a>`, n, template.HTMLEscapeString(raw), n)
		} else {
			b.WriteString(template.HTMLEscapeString(raw))
		}
		i = j
	}
	return template.HTML(b.String())
}

// gramsOf — масса ингредиента в граммах для расчёта «на 100 г».
func gramsOf(ing planner.Ingredient, amount float64) float64 {
	if ing.Unit != "pcs" {
		return amount
	}
	switch ing.ID {
	case "eggs":
		return amount * 55
	case "avocado":
		return amount * 160
	default:
		return amount * 60
	}
}

func (srv *Server) recipePage(w http.ResponseWriter, r *http.Request) {
	s := *srv
	s.catalog = srv.svc.Catalog.Base()
	pl, ok := s.localeFromPath(r)
	if !ok {
		s.notFoundPage(w, r)
		return
	}
	rememberCountry(w, r)
	rc, err := s.svc.Recipes.Find(r.Context(), r.PathValue("id"))
	if err != nil || (rc.Hidden && !s.canEditCatalog(r)) {
		s.notFoundPage(w, r)
		return
	}
	s.svc.Recipes.CountView(r.Context(), rc, viewerID(r))
	l := pl.L
	tx := rc.Text(l)
	if l == i18n.RU && !rc.Own {
		tx = proofreadRecipe(rc.ID, tx)
	}
	kcal, prot, fat, carb := s.catalog.Nutrition(rc)
	cost, priced := recipePrice(s.catalog, rc, pl.Country.Code)
	allHome := pantryOnly(s.catalog, rc)
	pb := s.catalog.PriceBook()
	local := s.catalog.LocalPrices(pl.Country.Code)

	var ings []ingredientLine
	var ingNames []string
	var grams float64
	var dearest ingredientLine
	var japanMatches, costLines int
	for i, ri := range rc.Ingredients {
		ing := s.catalog.Ingredients[ri.IngredientID]
		pantry := ing.Pantry && !planner.JarBulk(rc, ri) && (!allHome || ri.Amount < 1)
		line := ingredientLine{N: i + 1, ID: ing.ID, Name: ing.LocalName(l), Amount: ri.Amount, Unit: ing.Unit, Pantry: pantry, Image: ing.Image}
		line.Quantity = recipeQty(l, ri.Amount, ing.Unit)
		line.ToTaste = ing.Pantry && ri.Amount < 1
		if priced && !pantry {
			pack, official := s.catalog.IngredientPrice(ing, pl.Country.Code)
			if pl.Country.Code == "JP" && ri.Amount > 0 {
				costLines++
				if official {
					japanMatches++
				}
			}
			line.Cost = ri.Amount * pack / ing.Pack
			// подпись цены показываем для официальных источников и для ручных ориентиров других стран
			if official || pl.Country.Code != "RU" {
				if !ing.Loose {
					line.PackNote = i18n.T(l, "recipe.pack", formatQty(l, ing.Pack, ing.Unit), formatMoney(pl.Country, pack))
				} else {
					line.PackNote = i18n.T(l, "recipe.perkg", formatMoney(pl.Country, pack/ing.Pack*1000))
				}
			}
			if line.Cost > dearest.Cost {
				dearest = line
			}
		}
		if lvl := planner.TierLevel(ing.Tier, pl.Country.Code); lvl > 0 && pl.Country.Code != "JP" {
			var names []string
			for _, st := range s.catalog.StoresOf(pl.Country.Code) {
				if planner.StoreLevel(st.Kind) >= lvl {
					names = append(names, st.Name)
				}
			}
			if len(names) > 0 {
				line.Where = i18n.T(l, "recipe.where", strings.Join(names, ", "))
			}
		}
		grams += gramsOf(ing, ri.Amount)
		ings = append(ings, line)
		ingNames = append(ingNames, fmt.Sprintf("%s — %s", line.Name, line.Quantity))
	}

	// В тексте шага продукты помечены номерами строк списка.
	steps := make([]stepView, 0, len(tx.Steps))
	hint := recipeHint(rc, l)
	for i, st := range tx.Steps {
		step := stepView{Number: i + 1, Text: st, HTML: markStep(st, ings, l)}
		if hint != nil && hint.Step == step.Number {
			step.Hint = hint
		}
		steps = append(steps, step)
	}

	var tags []tagLink
	// заготовка ведёт на свою страницу-подборку (она есть на ru, en, de), на других языках — в каталог с фильтром
	for _, t := range [][2]string{{"preserve", "/preserves"}, {"quickpickle", "/quick-pickles"}} {
		if hasTag(rc, t[0]) {
			href := "/recipes?tag=" + t[0]
			if topicLang(l) {
				href = t[1]
			}
			tags = append(tags, tagLink{i18n.T(l, "filter.tag."+t[0]), pl.P + href})
		}
	}
	timing := recipeTiming(rc)
	for _, t := range tagLabels {
		show := hasTag(rc, t.Tag)
		if t.Tag == "quick" {
			show = showQuickLink(rc, timing)
		}
		if show {
			tags = append(tags, tagLink{i18n.T(l, "tag."+t.Tag), pl.P + t.Href})
		}
	}

	kid := hasTag(rc, "kidmenu")
	var related []recipeCard
	for _, other := range relatedRecipes(s.catalog, rc, l) {
		if translatedCatalog(l) && !hasLang(other, l) {
			continue
		}
		related = append(related, s.card(other, pl))
	}

	// «Коротко» — только то, чего нет в шапке и боковой панели.
	var facts []string
	eq := equipmentLabels(l, rc.Equipment)
	// сочетаемость: к основному — гарниры, к гарниру — блюда и подпись «к мясу / птице / рыбе / ко всему»
	var sides []recipeCard
	sidesTitle, sideFor := "", ""
	if planner.NeedsSide(rc) {
		sidesTitle = i18n.T(l, "recipe.side.fits")
		for i, x := range s.catalog.SidesFor(rc) {
			if i >= 6 {
				break
			}
			sides = append(sides, s.card(x, pl))
		}
	} else if planner.IsSide(rc) {
		sidesTitle = i18n.T(l, "recipe.side.for")
		for i, x := range s.catalog.MainsFor(rc) {
			if i >= 6 {
				break
			}
			sides = append(sides, s.card(x, pl))
		}
		var kinds []string
		for _, k := range []string{"meat", "poultry", "fish"} {
			if hasTag(rc, "for_"+k) {
				kinds = append(kinds, i18n.T(l, "recipe.side."+k))
			}
		}
		if len(kinds) == 0 {
			kinds = []string{i18n.T(l, "recipe.side.any")}
		}
		sideFor = strings.Join(kinds, ", ")
	}
	var buy []service.BuyLink
	var offer *domain.Offer
	// реклама целиком под общим выключателем; предложение подбирается под технику и продукты рецепта с учётом региона по IP
	if s.svc.Ads.Enabled(r.Context()) {
		buy = s.svc.Partners.BuyLinks(r.Context(), pl.Country.Code, l, rc.Equipment)
		oq := service.OfferQuery{Country: pl.Country.Code, Place: "recipe", Match: append([]string{}, rc.Equipment...)}
		for _, in := range rc.Ingredients {
			oq.Match = append(oq.Match, in.IngredientID)
		}
		s.fillRegion(r, &oq)
		if picked := s.svc.Offers.Pick(r.Context(), oq, 1); len(picked) > 0 {
			offer = &picked[0]
		}
	}
	if rc.Batch {
		facts = append(facts, i18n.T(l, "recipe.fact.batch"))
	}
	if kid {
		facts = append(facts, i18n.T(l, "recipe.fact.kid", kidMinAge(rc)))
	}
	if hasTag(rc, "pp") {
		facts = append(facts, i18n.T(l, "recipe.fact.pp"))
	}

	// подпись под ценой: источник и период
	costNote := ""
	switch {
	case pl.Country.Code == "RU":
		period := ""
		if pb != nil {
			period = ", " + pb.PeriodLabel(l)
		}
		costNote = i18n.T(l, "recipe.cost.note.ru", period)
	case pl.Country.Code == "JP":
		costNote = i18n.T(l, "quiz.q1.hint.JP")
		if japanMatches > 0 && local != nil {
			costNote += " " + i18n.T(l, "recipe.cost.jp", japanMatches, costLines, local.PeriodLabel(l))
		}
	case local != nil:
		costNote = i18n.T(l, "recipe.cost.note", i18n.T(l, local.Source)+", "+local.PeriodLabel(l))
	default:
		costNote = i18n.T(l, "recipe.cost.note", i18n.T(l, "country."+pl.Country.Code))
	}
	if dearest.Name != "" {
		costNote += i18n.T(l, "recipe.cost.dearest", strings.ToLower(dearest.Name))
	}

	// заготовка: порция — одна банка; вместо «Порция … ккал» и белка — объём банки и срок хранения
	jarLabel, shelfLabel, storeNote, yield := "", "", "", i18n.T(l, "recipe.yield")
	if rc.Jar > 0 {
		jarLabel = i18n.T(l, "recipe.jar.size", litres(l, rc.Jar))
		yield = i18n.T(l, "recipe.yield.jar", jarLabel)
		keep := 0
		if rc.KeepDays != nil {
			keep = *rc.KeepDays
		}
		shelfLabel = jarShelf(l, rc)
		switch {
		case rc.Shelf > 0 && hasTag(rc, "cellar"):
			// квашеное и мочёное без закатки: срок тот же, но только в холоде
			storeNote = i18n.T(l, "recipe.store.cold", rc.Shelf, keep)
		case rc.Shelf > 0:
			storeNote = i18n.T(l, "recipe.store.shelf", rc.Shelf, keep)
		case rc.Freeze:
			storeNote = i18n.T(l, "recipe.store.freezer", keep)
		default:
			storeNote = i18n.T(l, "recipe.store.fridge", keep)
		}
	}

	base := s.baseURL(r)
	desc := tx.Description
	if desc == "" {
		desc = i18n.T(l, "recipe.meta.desc", tx.Title, rc.TimeMin, int(math.Round(kcal)))
	}
	pageURL := base + pl.P + "/recipe/" + rc.ID
	ldSteps := make([]map[string]string, 0, len(steps))
	for _, st := range steps {
		ldSteps = append(ldSteps, map[string]string{"@type": "HowToStep", "text": st.Text, "url": pageURL + "#step-" + strconv.Itoa(st.Number)})
	}
	ld := map[string]any{
		"@type": "Recipe", "@id": pageURL + "#recipe", "url": pageURL, "mainEntityOfPage": pageURL,
		"name": tx.Title, "description": desc, "recipeYield": yield,
		"inLanguage":         string(l),
		"recipeCategory":     planner.SlotLabel(l, rc.Slot),
		"recipeCuisine":      i18n.T(l, "recipe.cuisine"),
		"recipeIngredient":   ingNames,
		"recipeInstructions": ldSteps,
		"nutrition": map[string]any{"@type": "NutritionInformation", "calories": fmt.Sprintf("%d kcal", int(math.Round(kcal))), "servingSize": yield,
			"proteinContent": fmt.Sprintf("%d g", int(math.Round(prot))), "fatContent": fmt.Sprintf("%d g", int(math.Round(fat))), "carbohydrateContent": fmt.Sprintf("%d g", int(math.Round(carb)))},
		"keywords":  strings.Join(tagWords(l, rc.Tags), ", "),
		"author":    map[string]any{"@type": "Organization", "name": i18n.T(l, "page.brand"), "url": base + "/"},
		"publisher": map[string]any{"@type": "Organization", "name": i18n.T(l, "page.brand"), "url": base + "/", "logo": map[string]any{"@type": "ImageObject", "url": base + "/icons/icon-512.png"}},
	}
	if timing == nil {
		ld["totalTime"] = fmt.Sprintf("PT%dM", rc.TimeMin)
	} else if l != i18n.RU {
		// Не объявляем неполное время общим. Заметка написана только по-русски.
		timing = nil
	}
	if rc.Image != "" {
		// JPEG-копия первой: не все читалки разметки понимают WebP
		ld["image"] = []string{ogImage(base, rc.Image)}
		if webp := base + rc.Image; webp != ld["image"].([]string)[0] {
			ld["image"] = append(ld["image"].([]string), webp)
		}
	}
	// даты: появление рецепта в базе и последняя настоящая правка (service.PageVersions)
	if !rc.Created.IsZero() {
		ld["datePublished"] = rc.Created.Format("2006-01-02")
		mod := s.svc.Pages.LocalChanged("/recipe/"+rc.ID, l)
		if mod.Before(rc.Created) {
			mod = rc.Created
		}
		ld["dateModified"] = mod.Format("2006-01-02")
	}
	if priced {
		ld["estimatedCost"] = map[string]any{"@type": "MonetaryAmount", "currency": pl.Country.Currency, "value": fmt.Sprintf("%.2f", cost)}
	}
	var diets []string
	if hasTag(rc, "vegetarian") {
		diets = append(diets, "https://schema.org/VegetarianDiet")
	}
	if hasTag(rc, "vegan") {
		diets = append(diets, "https://schema.org/VeganDiet")
	}
	if len(diets) > 0 {
		ld["suitableForDiet"] = diets
	}
	slotHref := pl.P + "/recipes?slot=" + rc.Slot
	slotCrumb := planner.SlotLabel(l, rc.Slot)
	allLabel := i18n.T(l, "recipe.all", i18n.T(l, "slots."+rc.Slot))
	if kid {
		slotHref = pl.P + "/recipes?tag=kidmenu"
		slotCrumb = i18n.T(l, "recipe.crumb.kids")
		allLabel = i18n.T(l, "recipe.all.kids")
	}
	// банка живёт на своей странице: крошка и «все» ведут туда (на других языках — в каталог с фильтром)
	if rc.IsJar() {
		h := hubQuick
		if hasTag(rc, "preserve") {
			h = hubPreserves
		}
		slotCrumb = i18n.T(l, "jars."+h.Key+".tab")
		allLabel = slotCrumb
		slotHref = pl.P + "/recipes?tag=" + h.Tag
		if topicLang(l) {
			slotHref = pl.P + h.Path
		}
		ld["recipeCategory"] = slotCrumb
	}
	crumbs := breadcrumbLD([][2]string{{i18n.T(l, "page.brand"), base + "/"}, {i18n.T(l, "catalog.title"), base + pl.P + "/recipes"}, {slotCrumb, base + slotHref}, {tx.Title, ""}})
	stats := s.svc.Social.Stats(r.Context(), rc.ID, viewerOrVoter(r))
	if stats.Ratings >= 3 { // рейтинг в сниппет только когда за ним стоят реальные голоса
		ld["aggregateRating"] = map[string]any{"@type": "AggregateRating", "ratingValue": fmt.Sprintf("%.1f", stats.Rating), "ratingCount": stats.Ratings, "bestRating": 5, "worstRating": 1}
	}
	ldJSON, _ := json.Marshal(map[string]any{"@context": "https://schema.org", "@graph": []any{ld, crumbs}})
	// заголовок для поиска без повторов на языке (см. titles.go); свои рецепты не в каталоге и не в индексе
	pageTitleOf := tx.Title
	if !rc.Own {
		pageTitleOf = s.recipePageTitle(l, rc, tx.Title)
	}
	viewer := currentUser(r)
	comments, _ := s.svc.Social.Comments(r.Context(), rc.ID, viewerID(r))
	type commentView struct {
		domain.Comment
		When string
	}
	cviews := make([]commentView, 0, len(comments))
	for _, c := range comments {
		when := ""
		if t, err := time.Parse(time.RFC3339, c.CreatedAt); err == nil {
			when = i18n.DayMonthYear(l, t.Day(), int(t.Month()), t.Year())
		}
		cviews = append(cviews, commentView{c, when})
	}
	// подборки, где есть этот рецепт: перелинковка на страницы-вопросы («Что приготовить на ужин»)
	type colLink struct {
		Name, Href, Cover string
		Count             int
	}
	var inCols []colLink
	entry := recipeEntry(rc, l)
	if !rc.Own {
		for _, oc := range s.pageCollections(r, l) {
			if !oc.Public || !slices.Contains(oc.Recipes, rc.ID) {
				continue
			}
			entry.addTopic(oc.Slug, l)
			if len(inCols) < 4 {
				oc = oc.Localized(string(l))
				inCols = append(inCols, colLink{Name: oc.Name, Href: pl.P + "/collection/" + oc.Slug, Cover: oc.CoverAuto, Count: len(oc.Recipes)})
			}
			if len(inCols) >= 4 && (!entry.Prominent || l == "ja" || entry.Topic != "") {
				break
			}
		}
	}
	notes := rc.NotesFor(l)
	if translatedCatalog(l) {
		notes = rc.Notes[string(l)]
	}
	var sourceChannel string
	rc.Source, sourceChannel = recipeSource(rc)
	data := map[string]any{
		"SourceChannel": sourceChannel,
		"Nutrients":     recipeNutrients(s.catalog, rc, l),
		"InCollections": inCols, "Topics": s.topicsFor(rc, l, pl.P),
		"Viewer": viewer, "Stats": stats, "StarsOn": starsOn(stats), "Comments": cviews, "Author": rc.Author, "Photos": s.svc.Media.Enabled(),
		"Base": pageBase{User: currentUser(r) != nil, Title: pageTitleOf + " — " + i18n.T(l, "page.brand"), Description: desc, Canonical: base + pl.P + "/recipe/" + rc.ID, OGImage: recipeCardURL(base, rc.ID, string(l), pl.Country.Code, rc.Image), OGType: "article", OGWide: true, JSONLD: template.JS(ldJSON),
			Alternates: s.recipeAlternates(r, rc), NoIndex: rc.Own || !hasLang(rc, l)},
		"L": l, "P": pl.P, "Country": pl.Country,
		"NavRecipes": true, "PlanFromRecipe": planner.CanPlanFromRecipe(rc),
		"Entry": entry,
		"R":     rc, "Title": tx.Title, "Description": tx.Description, "Kcal": kcal, "Protein": prot, "Fat": fat, "Carb": carb,
		"Pct":    map[string]int{"Kcal": int(math.Round(kcal / 20)), "Protein": int(math.Round(prot / 0.75)), "Fat": int(math.Round(fat / 0.7)), "Carb": int(math.Round(carb / 2.6))},
		"Per100": kcal / math.Max(grams, 1) * 100,
		"Cost":   cost, "Priced": priced, "CostNote": costNote, "JapanSource": japanMatches > 0,
		"JarLabel": jarLabel, "ShelfLabel": shelfLabel, "StoreNote": storeNote, "GlassML": s.catalog.GlassML(rc),
		"Ings": ings, "Steps": steps, "Hint": hint, "Timing": timing, "Related": related, "Kid": kid, "Tags": tags, "Sides": sides, "SidesTitle": sidesTitle, "SideFor": sideFor, "Notes": notesPtr(notes),
		"Equipment": eq, "Buy": buy, "Offer": offer, "SlotHref": slotHref, "SlotCrumb": slotCrumb, "AllLabel": allLabel, "Facts": facts,
	}
	if !rc.Own && !rc.Hidden && priced && cost > 0 && hasLang(rc, l) {
		data["Shop"] = shoppingFor(s.catalog, ings, related, pl)
	}
	var buf bytes.Buffer
	if l == i18n.RU && !rc.Own {
		if priced && cost > 0 && !rc.IsJar() {
			data["PortionTotals"] = portionTotals(pl.Country, cost)
		}
		if !rc.Hidden {
			data["AskRecipe"] = rc.ID
			data["KitchenGuides"] = kitchenRecipeLinks(rc)
		}
		menus := append(recipeMenuLinks(rc.ID), s.selectionsForRecipe(rc.ID)...)
		var cuisines []recipeMenuLink
		for _, link := range shelfLinks(s.catalog, rc.ID) {
			if strings.HasPrefix(link.Href, "/recipes/cuisine/") {
				cuisines = append(cuisines, link)
			} else {
				menus = append(menus, link)
			}
		}
		data["CuisineLinks"], data["MenuLinks"] = cuisines, menus
	}
	if err := pageTpl.ExecuteTemplate(&buf, "recipe.html", data); err != nil {
		s.log.Error("recipe page", zap.Error(err))
		s.errorPage(w, r, 500)
		return
	}
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	_, _ = w.Write(buf.Bytes())
}

// ogImage — картинка для превью ссылки: JPEG-копия фото блюда (мессенджеры не все понимают WebP);
// без фото — брендовая картинка на языке страницы.
func ogImage(base, img string) string {
	if img == "" {
		return ""
	}
	// JPEG-копия есть не у всех фото (в октябре 2026 — у 458 из 1629): без файла ссылка вела на страницу
	// «не найдено», и в разметке рецепта стояла битая картинка. Нет копии — отдаём сам WebP, его читают и
	// Google, и Яндекс.
	if jpg := strings.TrimSuffix(img, ".webp") + ".jpg"; strings.HasSuffix(img, ".webp") && imagesDir != "" {
		if _, err := os.Stat(filepath.Join(imagesDir, strings.TrimPrefix(jpg, "/images/"))); err == nil {
			return base + jpg
		}
	}
	return base + img
}

// brandOG — брендовая картинка 1200×630 на языке (frontend/public/og/<lang>.png).
func brandOG(base string, l i18n.Lang) string {
	return base + "/og/" + string(l) + ".png"
}

// portionTotals использует тот же курс и округление, что цена в шапке.
// Округляем только итог, чтобы на большую семью не копилась погрешность.
func portionTotals(country planner.Country, cost float64) []string {
	totals := make([]string, 12)
	for i := range totals {
		n := i + 1
		unit := "порций"
		if n == 1 {
			unit = "порцию"
		} else if n <= 4 {
			unit = "порции"
		}
		totals[i] = fmt.Sprintf("На %d %s ≈ %s", n, unit, formatMoney(country, float64(n)*cost))
	}
	return totals
}

func kidMinAge(r planner.Recipe) int {
	for _, t := range r.Tags {
		var m int
		if n, _ := fmt.Sscanf(t, "age%d", &m); n == 1 {
			return m
		}
	}
	return 12
}

// starsOn — сколько звёзд закрасить: своя оценка, а без неё округлённая средняя.
func starsOn(st domain.RecipeStats) int {
	if st.MyRating > 0 {
		return st.MyRating
	}
	return int(math.Round(st.Rating))
}

// notesPtr — nil для пустых заметок, чтобы шаблон не рисовал пустой раздел.
func notesPtr(n planner.Notes) *planner.Notes {
	if n.Empty() {
		return nil
	}
	return &n
}

// litres — объём банки с разделителем языка: 0,5 по-русски, 0.5 по-английски, по-китайски и по-японски.
func litres(l i18n.Lang, v float64) string {
	out := strconv.FormatFloat(v, 'f', -1, 64)
	if l != "en" && l != "zh" && l != "ja" {
		out = strings.Replace(out, ".", ",", 1)
	}
	return out
}
