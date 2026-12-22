package http

import (
	"bytes"
	"encoding/json"
	"html/template"
	"math"
	"net/http"
	"slices"
	"sort"
	"strconv"

	"go.uber.org/zap"

	"racion/internal/domain"
	"racion/internal/i18n"
	"racion/internal/planner"
	"racion/internal/service"
)

// Подборки, влитые в более полные: старый адрес ведёт на новый, чтобы не держать две страницы на один запрос.
var mergedCollections = map[string]string{
	"quick-dinners":   "quick20",
	"picnic-shashlik": "dacha-grill",
}

// Детские подборки: в шапке вместо общей кнопки вопрос «Сколько лет ребёнку?». Из поиска сюда приходят
// с запросами «меню на неделю ребёнку 2 года», и кнопка возраста сразу открывает анкету с ребёнком этого
// возраста (возраст в месяцах, как ?kid= на страницах «Меню ребёнка в N лет»).
var collectionKidAges = map[string][]int{
	"kids-1-3":    {12, 18, 24, 36},
	"kids-dinner": {24, 36, 60, 84},
}

type kidAgeLink struct{ Label, Href string }

// kidAgeLinks — кнопки возраста для детской подборки и ссылки на готовые недели этих возрастов (если такие
// страницы есть на языке страницы).
func kidAgeLinks(slug, colID string, pl pageLocale) (ages, examples []kidAgeLink) {
	home := pl.P + "/"
	if _, ok := collectionGuides[pl.L]; ok {
		home = homePath(pl.L)
	}
	for _, m := range collectionKidAges[slug] {
		label := planner.Child{AgeMonths: m}.AgeLabel(pl.L)
		ages = append(ages, kidAgeLink{label, home + "?s=2&kid=" + strconv.Itoa(m) + "&collection=" + colID + "&source=kid_collection"})
		if !topicLang(pl.L) {
			continue
		}
		for _, km := range kidMenuPresets {
			if km.Age == m {
				examples = append(examples, kidAgeLink{label, pl.P + "/menu/" + km.Slug})
			}
		}
	}
	return ages, examples
}

// pageTitle — заголовок вкладки: редакционный, если задан, иначе имя подборки.
func pageTitle(custom, name string) string {
	if custom != "" {
		return custom
	}
	return name
}

// Коллекции рецептов пользователя.

func (s *Server) myCollections(w http.ResponseWriter, r *http.Request) {
	u := requireUser(w, r)
	if u == nil {
		return
	}
	list, err := s.svc.Collections.List(r.Context(), u.ID)
	if err != nil {
		s.fail(w, r, err)
		return
	}
	writeJSON(w, 200, list)
}

func (s *Server) createCollection(w http.ResponseWriter, r *http.Request) {
	u := requireUser(w, r)
	if u == nil {
		return
	}
	var in struct {
		Name string `json:"name"`
	}
	if !decode(w, r, 1<<10, &in) {
		return
	}
	c, err := s.svc.Collections.Create(r.Context(), u.ID, in.Name)
	if err != nil {
		s.fail(w, r, err)
		return
	}
	writeJSON(w, 201, c)
}

func (s *Server) renameCollection(w http.ResponseWriter, r *http.Request) {
	u := requireUser(w, r)
	if u == nil {
		return
	}
	var in struct {
		Name string `json:"name"`
	}
	if !decode(w, r, 1<<10, &in) {
		return
	}
	if err := s.svc.Collections.Rename(r.Context(), u.ID, r.PathValue("id"), in.Name); err != nil {
		s.fail(w, r, err)
		return
	}
	w.WriteHeader(204)
}

func (s *Server) deleteCollection(w http.ResponseWriter, r *http.Request) {
	u := requireUser(w, r)
	if u == nil {
		return
	}
	if err := s.svc.Collections.Delete(r.Context(), u.ID, r.PathValue("id")); err != nil {
		s.fail(w, r, err)
		return
	}
	w.WriteHeader(204)
}

// toggleCollectionItem — PUT добавляет, DELETE убирает рецепт.
func (s *Server) toggleCollectionItem(on bool) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		u := requireUser(w, r)
		if u == nil {
			return
		}
		if err := s.svc.Collections.Toggle(r.Context(), u.ID, r.PathValue("id"), r.PathValue("recipe"), on); err != nil {
			s.fail(w, r, err)
			return
		}
		w.WriteHeader(204)
	}
}

// publishCollection — открыть/закрыть свою коллекцию по ссылке: {public: bool} → коллекция со slug.
func (s *Server) publishCollection(w http.ResponseWriter, r *http.Request) {
	u := requireUser(w, r)
	if u == nil {
		return
	}
	var in struct {
		Public bool `json:"public"`
	}
	if !decode(w, r, 1<<10, &in) {
		return
	}
	col, err := s.svc.Collections.Publish(r.Context(), u.ID, r.PathValue("id"), in.Public)
	if err != nil {
		s.fail(w, r, err)
		return
	}
	writeJSON(w, 200, col)
}

// publicCollections — редакционные подборки для приложения.
func (s *Server) publicCollections(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "public, max-age=300")
	lang := string(i18n.FromRequest(r))
	list := s.svc.Collections.Curated(r.Context())
	for i := range list {
		list[i] = list[i].Localized(lang)
	}
	writeJSON(w, 200, list)
}

// featuredCollections — подборки для подвала приложения, те же, что в серверном подвале: только имя
// и адрес. Весь список подборок весит под мегабайт, а подвалу на каждой странице нужны четыре строки.
func (s *Server) featuredCollections(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "public, max-age=600")
	lang := string(i18n.FromRequest(r))
	type link struct {
		Slug string `json:"slug"`
		Name string `json:"name"`
	}
	out := []link{}
	list := s.svc.Collections.Curated(r.Context())
	for _, slug := range featuredSlugs {
		for _, c := range list {
			if c.Slug == slug && c.Public {
				out = append(out, link{Slug: c.Slug, Name: c.Localized(lang).Name})
				break
			}
		}
	}
	writeJSON(w, 200, out)
}

func (s *Server) adminCollections(w http.ResponseWriter, r *http.Request) {
	if s.requirePerm(w, r, service.PermRecipes) == nil {
		return
	}
	list, err := s.svc.Collections.AdminList(r.Context())
	if err != nil {
		s.fail(w, r, err)
		return
	}
	writeJSON(w, 200, list)
}

func (s *Server) adminSaveCollection(w http.ResponseWriter, r *http.Request) {
	u := s.requirePerm(w, r, service.PermRecipes)
	if u == nil {
		return
	}
	var in service.CuratedInput
	if !decode(w, r, 64<<10, &in) {
		return
	}
	col, err := s.svc.Collections.SaveCurated(r.Context(), *u, in)
	if err == nil && col.Public {
		s.notifySearch("/collection/"+col.Slug, "/collections")
	}
	if err != nil {
		s.fail(w, r, err)
		return
	}
	writeJSON(w, 200, col)
}

func (s *Server) adminDeleteCollection(w http.ResponseWriter, r *http.Request) {
	if s.requirePerm(w, r, service.PermRecipes) == nil {
		return
	}
	if err := s.svc.Collections.AdminDelete(r.Context(), r.PathValue("id")); err != nil {
		s.fail(w, r, err)
		return
	}
	w.WriteHeader(204)
}

// У части подборок переведено лишь несколько версий. Порядок подстановки
// совпадает с Collection.Localized. Учитываем и отдельный редакционный текст.
func collectionContentLang(c domain.Collection) func(i18n.Lang) i18n.Lang {
	return func(l i18n.Lang) i18n.Lang {
		if l == i18n.RU || c.Names[string(l)] != "" || c.HasText(string(l)) {
			return l
		}
		if c.Names["en"] != "" || c.HasText("en") {
			return i18n.EN
		}
		return i18n.RU
	}
}

// Счётчики каталога и похожих подборок должны совпадать с видимыми карточками.
func (s *Server) pageCollections(r *http.Request, l i18n.Lang) []domain.Collection {
	list := s.svc.Collections.Curated(r.Context())
	if l != "de" && l != "it" {
		return list
	}
	filtered := list[:0]
	for _, c := range list {
		if c.Names[string(l)] == "" {
			continue
		}
		// Внутренние срезы остаются общими с кэшем Curated.
		ids := make([]string, 0, len(c.Recipes))
		for _, id := range c.Recipes {
			if rc, ok := s.catalog.RecipeByID[id]; ok && !rc.Hidden && (!rc.Own || rc.Status == service.StatusApproved) && hasLang(rc, l) {
				ids = append(ids, id)
			}
		}
		if len(ids) > 0 {
			c.Recipes = ids
			filtered = append(filtered, c)
		}
	}
	return filtered
}

// collectionPage — публичная подборка: /collection/{slug} и /{lang}/collection/{slug}.
func (s *Server) collectionPage(w http.ResponseWriter, r *http.Request) {
	pl, ok := s.localeFromPath(r)
	if !ok {
		s.notFoundPage(w, r)
		return
	}
	rememberCountry(w, r)
	if to, ok := mergedCollections[r.PathValue("slug")]; ok {
		http.Redirect(w, r, pl.P+"/collection/"+to, http.StatusMovedPermanently)
		return
	}
	col, recipes, err := s.svc.Collections.BySlug(r.Context(), r.PathValue("slug"))
	if err != nil {
		s.notFoundPage(w, r)
		return
	}
	col = col.Localized(string(pl.L))
	if col.Curated && (pl.L == "de" || pl.L == "it") && col.Names[string(pl.L)] != "" {
		recipes = slices.DeleteFunc(recipes, func(rc planner.Recipe) bool { return !hasLang(rc, pl.L) })
	}
	cards := make([]recipeCard, 0, len(recipes))
	for _, rc := range recipes {
		cards = append(cards, s.card(rc, pl))
	}
	cover := col.CoverAuto
	base := s.baseURL(r)
	text := col.TextFor(string(pl.L))
	planHref := "/?s=1&collection=" + col.ID
	guide, local := collectionGuides[pl.L]
	if local {
		// В подборках без локальной статьи оставляем описание и карточки.
		// Английский текст и FAQ не должны попадать в HTML и JSON-LD.
		text = col.SEO[string(pl.L)]
		planHref = homePath(pl.L) + "?s=1&collection=" + col.ID
		if col.Slug == "airfryer" {
			planHref += "&equipment=airfryer"
		}
	}
	// факты для шапки: число рецептов, разброс цены порции, времени и калорий
	type fact struct{ Value, Label string }
	var facts []fact
	if len(cards) > 0 {
		minC, maxC, minT, maxT, minK, maxK := cards[0].Cost, cards[0].Cost, cards[0].TimeMin, cards[0].TimeMin, cards[0].Kcal, cards[0].Kcal
		for _, c := range cards[1:] {
			minC, maxC = math.Min(minC, c.Cost), math.Max(maxC, c.Cost)
			minT, maxT = min(minT, c.TimeMin), max(maxT, c.TimeMin)
			minK, maxK = math.Min(minK, c.Kcal), math.Max(maxK, c.Kcal)
		}
		facts = append(facts, fact{strconv.Itoa(len(cards)), i18n.Plural(pl.L, len(cards), "catalog.recipe")})
		if maxC > 0 {
			facts = append(facts, fact{rangeLabel(formatMoney(pl.Country, minC), formatMoney(pl.Country, maxC)), i18n.T(pl.L, "coll.fact.cost")})
		}
		timeRange := rangeLabel(strconv.Itoa(minT), strconv.Itoa(maxT)) + " " + i18n.T(pl.L, "min")
		if maxT >= 60 {
			timeRange = i18n.Minutes(pl.L, minT) + " – " + i18n.Minutes(pl.L, maxT)
		}
		facts = append(facts, fact{timeRange, i18n.T(pl.L, "coll.fact.time")})
		facts = append(facts, fact{rangeLabel(strconv.Itoa(int(minK)), strconv.Itoa(int(maxK))), i18n.T(pl.L, "coll.fact.kcal")})
	}
	// готовые меню: блюда по id из подборки, итоги на человека — сумма цены и калорий порций, время как сумма
	type menuView struct {
		Title, Note, Money, Time, Kcal string
		Cards                          []recipeCard
	}
	byID := map[string]recipeCard{}
	for _, c := range cards {
		byID[c.ID] = c
	}
	var menus []menuView
	for _, m := range text.Menus {
		mv := menuView{Title: m.Title, Note: m.Note}
		var cost, kcal float64
		var mins int
		for _, id := range m.Recipes {
			c, ok := byID[id]
			if !ok {
				continue
			}
			mv.Cards = append(mv.Cards, c)
			cost += c.Cost
			kcal += c.Kcal
			mins += c.TimeMin
		}
		if len(mv.Cards) == 0 || (local && len(mv.Cards) != len(m.Recipes)) {
			continue
		}
		if cost > 0 {
			mv.Money = formatMoney(pl.Country, cost)
		}
		mv.Time = i18n.Minutes(pl.L, mins)
		if pl.L == "ja" {
			mv.Time = "合計" + strconv.Itoa(mins) + "分"
		}
		mv.Kcal = strconv.Itoa(int(kcal))
		menus = append(menus, mv)
	}
	// рецепты по приёмам пищи в их порядке; одна группа — без заголовка группы, только счётчик
	var groups []extraGroup
	// праздничная подборка (большинство блюд с тегом festive) — по курсам стола: салаты, закуски, первое,
	// горячее, десерт; обычная — по приёмам пищи
	// признак стола: много салатов, закусок и десертов, а не блюд по приёмам пищи
	table := 0
	for _, rc := range recipes {
		if hasTag(rc, "festive") || hasTag(rc, "salad") || hasTag(rc, "dessert") || rc.Slot == "snack" {
			table++
		}
	}
	if (pl.L == "ja" || pl.L == "it") && col.Slug == "airfryer" {
		groups = airfryerCollectionGroups(cards, pl.L)
	} else if pl.L == "de" && col.Slug == "soups" {
		groups = germanSoupGroups(cards)
	} else if col.Slug == "cocktails" || (len(recipes) > 0 && table*10 >= len(recipes)*4) {
		course := func(rc planner.Recipe) string {
			switch {
			case col.Slug == "cocktails":
				if !hasTag(rc, "alcohol") {
					return "mocktails"
				}
				if hasTag(rc, "shot") {
					return "shots"
				}
				return "mixed"
			case rc.Slot == "cocktail" || (col.Slug == "new-year-table" && hasTag(rc, "drink")):
				return "drinks"
			case hasTag(rc, "salad"):
				return "salads"
			case hasTag(rc, "dessert") || hasTag(rc, "sweet") || hasTag(rc, "drink"):
				return "desserts"
			case hasTag(rc, "soup"):
				return "soup"
			case rc.Slot == "snack" || hasTag(rc, "nocook"):
				return "starters"
			}
			return "mains"
		}
		byCourse := map[string][]recipeCard{}
		for i, rc := range recipes {
			k := course(rc)
			byCourse[k] = append(byCourse[k], cards[i])
		}
		for _, k := range []string{"salads", "starters", "soup", "mains", "desserts", "drinks", "mixed", "shots", "mocktails"} {
			if g := byCourse[k]; len(g) > 0 {
				groups = append(groups, extraGroup{k, i18n.T(pl.L, "course."+k), g})
			}
		}
	} else {
		for _, slot := range planner.RecipeSlotOrder {
			var g []recipeCard
			for _, c := range cards {
				if c.Slot == slot {
					g = append(g, c)
				}
			}
			if len(g) > 0 {
				groups = append(groups, extraGroup{slot, planner.SlotLabel(pl.L, slot), g})
			}
		}
	}
	if len(groups) == 1 {
		groups[0].Title = i18n.T(pl.L, "coll.recipes.title")
	}
	// другие подборки — перелинковка
	type colCard struct {
		Name, Slug, Cover, Href string
		Count                   int
	}
	var others []colCard
	allCurated := s.pageCollections(r, pl.L)
	// сначала подборки с общими рецептами (они ближе по теме), потом остальные по порядку
	mine := map[string]bool{}
	for _, card := range cards {
		mine[card.ID] = true
	}
	type scored struct {
		c     domain.Collection
		share int
	}
	var cand []scored
	for _, oc := range allCurated {
		if oc.ID == col.ID || !oc.Public {
			continue
		}
		n := 0
		for _, id := range oc.Recipes {
			if mine[id] {
				n++
			}
		}
		cand = append(cand, scored{oc, n})
	}
	sort.SliceStable(cand, func(i, j int) bool { return cand[i].share > cand[j].share })
	for _, sc := range cand {
		oc := sc.c.Localized(string(pl.L))
		others = append(others, colCard{Name: oc.Name, Slug: oc.Slug, Cover: oc.CoverAuto, Href: pl.P + "/collection/" + oc.Slug, Count: len(oc.Recipes)})
		if len(others) >= 8 {
			break
		}
	}
	kidAges, kidExamples := kidAgeLinks(col.Slug, col.ID, pl)
	// тексты подборок есть на русском и английском; на других языках заголовок — название подборки на этом
	// языке, а не английский заголовок: иначе у испанской и португальской страниц он один и тот же
	colTitle := text.Title
	if !col.HasText(string(pl.L)) {
		colTitle = ""
	}
	description := col.Description
	if col.Slug == "budget-week" && topicLang(pl.L) {
		colTitle = i18n.T(pl.L, "growth.budget.title")
		description = i18n.T(pl.L, "growth.budget.description")
	}
	meta := s.contentVersions(r, "/collection/"+col.Slug, pl.L, collectionContentLang(col))
	meta.User = currentUser(r) != nil
	meta.Title, meta.Description = pageTitle(colTitle, col.Name)+" — "+i18n.T(pl.L, "page.brand"), description
	meta.OGImage, meta.OGType, meta.OGWide = base+"/og/collection/"+col.Slug+".jpg?l="+string(pl.L), "article", true
	meta.JSONLD = collectionLD(base, pl, col.Name, description, col.Slug, cards, text.FAQ)
	data := map[string]any{
		"KidAges": kidAges, "KidExamples": kidExamples,
		"Base": meta,
		"L":    pl.L, "P": pl.P, "Country": pl.Country, "NavRecipes": true,
		"Col": col, "Cards": cards, "Cover": cover, "PlanHref": planHref, "Text": text, "Facts": facts, "Menus": menus, "Groups": groups, "Others": others, "OthersTotal": len(allCurated),
	}
	s.collectionExtras(col.Slug, pl, recipes, data)
	if dishes, ok := guide.Dishes[col.Slug]; ok {
		data["PlanHref"], data["PlanLabel"] = planHref, guide.PlanLabel
		data["Guide"] = guide
		data["QuickRecipes"] = collectionDishLinks(byID, dishes, pl.L)
	}
	if pl.L == i18n.RU {
		if col.Curated {
			data["Selections"] = s.selectionLinks(col.Slug, "")
			if col.Slug == "new-year-table" {
				data["Starters"] = s.partyStarters(pl)
				data["QuickMenu"] = quickPartyMenu
			}
		}
		for _, guide := range cocktailGuides {
			if guide.TableSlug == col.Slug {
				data["DrinkGuide"] = guide
			}
		}
		if col.Slug == "cocktails" {
			data["CocktailGuides"] = cocktailGuides
		}
	}
	if col.Slug == "cocktails" {
		data["PlanHref"] = pl.P + "/event/newyear"
		data["PlanLabel"] = i18n.T(pl.L, "feast.cta.btn")
	}
	var buf bytes.Buffer
	if err := pageTpl.ExecuteTemplate(&buf, "collection.html", data); err != nil {
		s.log.Error("collection page", zap.Error(err))
		s.errorPage(w, r, 500)
		return
	}
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	_, _ = w.Write(buf.Bytes())
}

// collectionItems — рецепты коллекции в том же виде, что избранное.
func (s *Server) collectionItems(w http.ResponseWriter, r *http.Request) {
	u := requireUser(w, r)
	if u == nil {
		return
	}
	list, err := s.svc.Collections.Items(r.Context(), u.ID, r.PathValue("id"))
	if err != nil {
		s.fail(w, r, err)
		return
	}
	lang := i18n.FromRequest(r)
	out := make([]favoriteView, 0, len(list))
	for _, rc := range list {
		out = append(out, favoriteView{ID: rc.ID, Title: rc.LocalTitle(lang), Slot: rc.Slot, Own: rc.Own, Image: rc.Image})
	}
	writeJSON(w, 200, out)
}

// collectionsPage — все редакционные подборки одной страницей (/collections, /{lang}/collections).
func (s *Server) collectionsPage(w http.ResponseWriter, r *http.Request) {
	pl, ok := s.localeFromPath(r)
	if !ok {
		s.notFoundPage(w, r)
		return
	}
	if _, ok := collectionGuides[pl.L]; ok {
		rememberCountry(w, r)
	}
	var cols []collectionCard
	for _, col := range s.pageCollections(r, pl.L) {
		col = col.Localized(string(pl.L))
		cols = append(cols, collectionCard{Name: col.Name, Slug: col.Slug, Description: col.Description, Cover: col.CoverAuto, Href: pl.P + "/collection/" + col.Slug, Count: len(col.Recipes)})
	}
	base := s.baseURL(r)
	data := map[string]any{
		"Base": pageBase{User: currentUser(r) != nil, Title: i18n.T(pl.L, "coll.public.title") + " — " + i18n.T(pl.L, "page.brand"), Description: i18n.T(pl.L, "coll.public.lead"), Canonical: base + pl.P + "/collections", OGImage: brandOG(base, pl.L), OGWide: true, Alternates: s.alternates(r, "/collections")},
		"L":    pl.L, "P": pl.P, "Country": pl.Country, "NavRecipes": true, "Collections": cols,
	}
	if pl.L == "tr" {
		data["Sections"] = groupTurkishCollections(cols)
	}
	if pl.L == i18n.RU {
		data["SelectionIndex"] = s.selectionIndex()
	}
	var buf bytes.Buffer
	if err := pageTpl.ExecuteTemplate(&buf, "collections.html", data); err != nil {
		s.log.Error("collections page", zap.Error(err))
		s.errorPage(w, r, 500)
		return
	}
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	_, _ = w.Write(buf.Bytes())
}

// collectionLD — подборка как ItemList рецептов плюс хлебные крошки: поисковики и ассистенты видят состав целиком.
func collectionLD(base string, pl pageLocale, name, desc, slug string, cards []recipeCard, faq []domain.QA, parents ...[2]string) template.JS {
	items := make([]map[string]any, 0, len(cards))
	for i, c := range cards {
		items = append(items, map[string]any{"@type": "ListItem", "position": i + 1, "url": base + pl.P + "/recipe/" + c.ID, "name": c.Title})
	}
	url := base + pl.P + "/collection/" + slug
	list := map[string]any{"@type": "ItemList", "@id": url + "#list", "url": url, "name": name, "description": desc, "numberOfItems": len(cards), "itemListElement": items, "inLanguage": string(pl.L)}
	home := "/"
	if _, ok := collectionGuides[pl.L]; ok {
		home = homePath(pl.L)
	}
	trail := [][2]string{{i18n.T(pl.L, "page.brand"), base + home}, {i18n.T(pl.L, "coll.public.title"), base + pl.P + "/collections"}}
	trail = append(trail, parents...)
	crumbs := breadcrumbLD(append(trail, [2]string{name, ""}))
	graph := []any{list, crumbs}
	if len(faq) > 0 {
		var qs []map[string]any
		for _, x := range faq {
			qs = append(qs, map[string]any{"@type": "Question", "name": x.Q, "acceptedAnswer": map[string]any{"@type": "Answer", "text": x.A}})
		}
		graph = append(graph, map[string]any{"@type": "FAQPage", "mainEntity": qs})
	}
	b, _ := json.Marshal(map[string]any{"@context": "https://schema.org", "@graph": graph})
	return template.JS(b)
}

// rangeLabel — «33–104» или одно значение, если границы совпали.
func rangeLabel(a, b string) string {
	if a == b {
		return a
	}
	return a + "–" + b
}
