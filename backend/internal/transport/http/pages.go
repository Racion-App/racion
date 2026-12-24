package http

import (
	"bytes"
	"embed"
	"encoding/json"
	"fmt"
	"html/template"
	"io"
	"math"
	"net/http"
	"net/url"
	"slices"
	"sort"
	"strconv"
	"strings"

	"go.uber.org/zap"

	"racion/internal/i18n"
	"racion/internal/planner"
	"racion/internal/service"
	"racion/locales"
)

//go:embed templates/*.html
var templateFS embed.FS

// metrikaID — счётчик Яндекс Метрики для SSR-страниц (config METRIKA_ID); подключает ssr.js по <meta>, не inline (CSP).
var metrikaID string

var pageTpl = template.Must(template.New("").Funcs(template.FuncMap{
	"ogLocale":       ogLocale,
	"showcaseNav":    showcaseNav,
	"discoveryLinks": func() []recipeMenuLink { return discoveryLinks },
	"metrika":        func() string { return metrikaID },
	"lower":          strings.ToLower,
	"t":              func(l i18n.Lang, key string, args ...any) string { return i18n.T(l, key, args...) },
	"money":          formatMoney,
	"qty":            formatQty,
	"kcal":           func(v float64) string { return strconv.Itoa(int(math.Round(v))) },
	"mul":            func(a, b float64) float64 { return a * b },
	"json":           func(v any) template.JS { b, _ := json.Marshal(v); return template.JS(b) },
	"safeHTML":       func(s string) template.HTML { return template.HTML(s) }, // только для HTML, собранного сервером из Markdown
	"add":            func(a, b int) int { return a + b },
	"sub":            func(a, b int) int { return a - b },
	"plural":         func(l i18n.Lang, n int, key string) string { return i18n.Plural(l, n, key) },
	// dict — несколько значений одним аргументом для вложенного шаблона: (dict "L" .L "Items" .Plate)
	"dict": func(kv ...any) map[string]any {
		m := make(map[string]any, len(kv)/2)
		for i := 0; i+1 < len(kv); i += 2 {
			if k, ok := kv[i].(string); ok {
				m[k] = kv[i+1]
			}
		}
		return m
	},
	"minutes": func(l i18n.Lang, m int) string { return i18n.Minutes(l, m) },
	// host — имя сайта из ссылки на источник рецепта: «https://www.eda.ru/recepty/…» → «eda.ru»
	"host": func(raw string) string {
		u, err := url.Parse(raw)
		if err != nil {
			return ""
		}
		return strings.TrimPrefix(u.Hostname(), "www.")
	},
	"seq": func(n int) []int {
		out := make([]int, n)
		for i := range out {
			out[i] = i + 1
		}
		return out
	},
	"langMeta":   func(l i18n.Lang) locales.Meta { return i18n.Meta(l) },
	"featured":   func(l i18n.Lang, p string) []FootLink { return featuredLinks(l, p) },
	"topicLang":  func(l i18n.Lang) bool { return topicLang(l) },
	"months":     func() []string { return []string{"4–5", "6", "7", "8", "9–12"} },
	"appVersion": AppVersion,
}).ParseFS(templateFS, "templates/*.html"))

// FootLink — ссылка в подвале на подборку-вопрос («Что приготовить на ужин»): с каждой страницы сайта.
type FootLink struct{ Name, Href string }

// featuredSlugs — подборки, которые держим в подвале всего сайта: самые частые поисковые вопросы.
var featuredSlugs = []string{"dinner-ideas", "birthday-table", "new-year-table", "kids-party", "budget-week", "kids-1-3"}

// featuredFn ставит сервер при старте: шаблоны разбираются раньше, чем есть каталог.
var featuredFn func(l i18n.Lang, p string) []FootLink

func featuredLinks(l i18n.Lang, p string) []FootLink {
	if featuredFn == nil {
		return nil
	}
	return featuredFn(l, p)
}

// pageLang — язык страницы по префиксу пути: /en/..., /de/...; без префикса — русский.
// Страна для цен: ru → Россия (Росстат), en → США, de → Германия.
type pageLocale struct {
	L       i18n.Lang
	P       string // префикс ссылок: "" | "/en" | "/de"
	Country planner.Country
}

// Для языков без своей витрины доступны цены страны по умолчанию.
func langCountry(l i18n.Lang) string {
	if l == "pt" {
		return "PT"
	}
	return planner.CountryOf(i18n.Meta(l).Country).Code
}

// HTML каталога кэшируется по адресу и cookie страны. Без выбора пользователя
// цена на всех серверных страницах зависит только от языка. Геоподстановка остаётся в анкете.
func (s *Server) stableLocale(r *http.Request) (pageLocale, bool) {
	return s.localeFromPath(r)
}

func selectedCountry(r *http.Request) (planner.Country, bool) {
	if cy, ok := countryValid(r.URL.Query().Get("country")); ok {
		return cy, true
	}
	if c, err := r.Cookie("racion_country"); err == nil {
		return countryValid(c.Value)
	}
	return planner.Country{}, false
}

func (s *Server) localeFromPath(r *http.Request) (pageLocale, bool) {
	l := i18n.RU
	if p := r.URL.Path; len(p) > 3 && p[0] == '/' && p[3] == '/' {
		if lv, ok := i18n.Valid(p[1:3]); ok && lv != i18n.RU {
			l = lv
		}
	}
	if cy, ok := selectedCountry(r); ok {
		return pageLocale{L: l, P: prefix(l), Country: cy}, true
	}
	return pageLocale{L: l, P: prefix(l), Country: planner.CountryOf(langCountry(l))}, true
}

func countryValid(code string) (planner.Country, bool) {
	for _, c := range planner.Countries {
		if c.Code == code {
			return c, true
		}
	}
	return planner.Country{}, false
}

func prefix(l i18n.Lang) string {
	if l == i18n.RU {
		return ""
	}
	return "/" + string(l)
}

// formatMoney и formatQty живут в планировщике: ими же пишет боты в Telegram и MAX.
func formatMoney(c planner.Country, v float64) string { return c.Money(v) }

func formatQty(l i18n.Lang, v float64, unit string) string { return planner.FormatQty(l, v, unit) }

// tagWords — теги рецепта словами языка (tag.<id>), без подписи — пропускаем: в keywords идут слова, не коды
func tagWords(l i18n.Lang, tags []string) []string {
	out := []string{}
	for _, t := range tags {
		if v := i18n.T(l, "tag."+t); v != "tag."+t {
			out = append(out, v)
		}
	}
	return out
}

// breadcrumbLD — BreadcrumbList для @graph: пары «название, ссылка».
func breadcrumbLD(items [][2]string) map[string]any {
	list := make([]map[string]any, 0, len(items))
	for i, it := range items {
		el := map[string]any{"@type": "ListItem", "position": i + 1, "name": it[0]}
		if it[1] != "" {
			el["item"] = it[1]
		}
		list = append(list, el)
	}
	return map[string]any{"@type": "BreadcrumbList", "itemListElement": list}
}

func hasTag(r planner.Recipe, t string) bool { return service.HasTag(r, t) }

type recipeCard struct {
	ProteinGrams int
	ID           string
	Title        string
	Slot         string
	Slot_        string
	TimeMin      int
	Kcal         float64
	Cost         float64
	Money        string
	TimeLabel    string
	KcalLabel    string
	Image        string
	Tags         []string
	Kid          bool
	Desc         string
	Href         string
	AddLabel     string // «Добавить в стол» на языке страницы: внутри шаблона карточки язык недоступен
	AddedLabel   string
	Have         string // «есть 3 из 5 · докупить: лук, сметана» — при фильтре «есть дома»
	Jar          bool   // банка: вместо приёма пищи объём, вместо ккал срок, без кнопки «В стол»
	Guide        bool   `json:"-"` // пошаговый рецепт без пересчёта порций

	SelectionLabel string // Дополнительная подпись в тематических подборках
}

func (s *Server) card(r planner.Recipe, pl pageLocale) recipeCard {
	kcal, _, _, _ := s.catalog.Nutrition(r)
	cost, priced := recipePrice(s.catalog, r, pl.Country.Code)
	tx := r.Text(pl.L)
	c := recipeCard{
		ID: r.ID, Title: tx.Title, Slot: r.Slot, Slot_: planner.SlotLabel(pl.L, r.Slot), TimeMin: r.TimeMin,
		Kcal: kcal, Cost: cost, Image: r.Image, Tags: r.Tags, Kid: hasTag(r, "kidmenu"), Desc: tx.Description,
		Href:       pl.P + "/recipe/" + r.ID,
		TimeLabel:  i18n.Minutes(pl.L, r.TimeMin),
		KcalLabel:  i18n.T(pl.L, "recipe.kcal", strconv.Itoa(int(math.Round(kcal)))),
		AddLabel:   i18n.T(pl.L, "table.add"),
		AddedLabel: i18n.T(pl.L, "table.added"),
	}
	if priced && cost > 0 {
		c.Money = formatMoney(pl.Country, cost)
	}
	if r.IsJar() {
		c.Jar = true
		c.Slot_ = i18n.T(pl.L, "recipe.jar.size", litres(pl.L, r.Jar))
		c.KcalLabel = jarShelf(pl.L, r)
	}
	return c
}

// jarShelf — срок хранения банки одной подписью: «до 12 мес.», «в холодильнике», «в морозилке».
func jarShelf(l i18n.Lang, r planner.Recipe) string {
	switch {
	case r.Shelf > 0:
		return i18n.T(l, "recipe.shelf.months", r.Shelf)
	case r.Freeze:
		return i18n.T(l, "recipe.shelf.freezer")
	default:
		return i18n.T(l, "recipe.shelf.fridge")
	}
}

type pageBase struct {
	Title           string
	Description     string
	Canonical       string
	OGImage         string
	OGImageType     string
	OGType          string // article для рецепта и подборки, website для остального
	OGWide          bool   // картинка 1200×630 (брендовая), иначе фото блюда 768×512
	JSONLD          template.JS
	Alternates      []altLink // hreflang
	LanguageOptions []altLink // если интерфейс переведён шире, чем основной текст
	NoIndex         bool      // свой рецепт пользователя: поисковикам не показываем
	User            bool      // есть сессия: иконка кабинета в шапке подсвечена, как в приложении
	NoTracking      bool      // на страницах с контактами не подключаем внешние скрипты
}

type altLink struct {
	Lang    string
	Href    string
	Name    string // название языка на нём самом
	English string
	Flag    string
}

// contentVersions оставляет все языки в меню, но для поиска объединяет копии
// с одним текстом. Правило выбора языка совпадает с правилом для карты сайта.
func (s *Server) contentVersions(r *http.Request, path string, l i18n.Lang, contentLang func(i18n.Lang) i18n.Lang) pageBase {
	base := pageBase{Canonical: s.baseURL(r) + prefix(contentLang(l)) + path, LanguageOptions: s.alternates(r, path)}
	for _, alt := range base.LanguageOptions {
		if lang := i18n.Lang(alt.Lang); contentLang(lang) == lang {
			base.Alternates = append(base.Alternates, alt)
		}
	}
	return base
}

func (s *Server) baseURL(r *http.Request) string {
	if s.publicURL != "" {
		return s.publicURL
	}
	scheme := "http"
	if r.TLS != nil || strings.EqualFold(r.Header.Get("X-Forwarded-Proto"), "https") {
		scheme = "https"
	}
	host := r.Header.Get("X-Forwarded-Host")
	if host == "" {
		host = r.Host
	}
	return scheme + "://" + host
}

// alternates — та же страница на всех языках для hreflang и переключателя.
func (s *Server) alternates(r *http.Request, path string) []altLink {
	base := s.baseURL(r)
	out := make([]altLink, 0, 3)
	for _, l := range i18n.Langs {
		m := i18n.Meta(l)
		out = append(out, altLink{Lang: string(l), Href: base + prefix(l) + path, Name: m.Name, English: m.English, Flag: m.Flag})
	}
	return out
}

// hasLang — есть ли у рецепта текст на языке: русский — основные поля, остальные — перевод. Без перевода
// страница показывает английский или русский текст, поэтому в индекс и в hreflang она не идёт.
func hasLang(rc planner.Recipe, l i18n.Lang) bool {
	if l == i18n.RU {
		return true
	}
	t, ok := rc.I18n[string(l)]
	return ok && t.Title != ""
}

// В этих каталогах нет перехода на английскую карточку вместо перевода.
func translatedCatalog(l i18n.Lang) bool {
	return l == "ja" || l == "de" || l == "it"
}

// recipeAlternates — версии рецепта только на тех языках, где у него есть текст.
func (s *Server) recipeAlternates(r *http.Request, rc planner.Recipe) []altLink {
	var out []altLink
	for _, al := range s.alternates(r, "/recipe/"+rc.ID) {
		if hasLang(rc, i18n.Lang(al.Lang)) {
			out = append(out, al)
		}
	}
	return out
}

const perPage = 36

type filterView struct {
	Param   string
	Label   string
	Options []struct {
		ID, Label, Href string
		On              bool
	}
	Slider *priceSlider // у группы «цена» вместо чипов ползунок
}

// priceSlider — «не дороже N» одним движением: шкала от половины нижнего порога страны до двух верхних,
// крайнее правое значение = без ограничения. Value — текущий порог (или Max, если фильтра нет).
type priceSlider struct {
	Min, Max, Step, Lo, Hi float64 // шкала и текущие границы (Lo=Min и Hi=Max — без ограничения)
	Label, Any, Symbol     string
	Active                 bool
	Quick                  []struct {
		Label, Href string
		On          bool
	}
}

// recipesPage — /recipes: каталог с фильтрами, умным поиском и постраничкой. Обычный HTML, без React.
// rememberCountry — ?country=XX на странице: запоминаем в cookie, как выбор в квизе.
func rememberCountry(w http.ResponseWriter, r *http.Request) {
	if cy, ok := countryValid(r.URL.Query().Get("country")); ok {
		http.SetCookie(w, &http.Cookie{Name: "racion_country", Value: cy.Code, Path: "/", MaxAge: 365 * 24 * 3600, SameSite: http.SameSiteLaxMode})
		http.SetCookie(w, &http.Cookie{Name: "racion_country_chosen", Value: "1", Path: "/", MaxAge: 365 * 24 * 3600, SameSite: http.SameSiteLaxMode})
	}
}

// catalogCards orders the same set of recipes before HTML or mini app pagination.
func (s *Server) catalogCards(pl pageLocale, q string, active service.ActiveFilters) ([]recipeCard, bool) {
	// по запросу находим и банки: «огурцы на зиму» не должны вести в пустой список
	match := active
	if q != "" {
		match = service.ActiveFilters{"jar": {"1"}}
		for k, v := range active {
			match[k] = v
		}
	}
	var pool []planner.Recipe
	for _, rc := range s.catalog.Recipes {
		// Фильтруем до поиска и пагинации, чтобы совпали и счётчики.
		if translatedCatalog(pl.L) && !hasLang(rc, pl.L) {
			continue
		}
		if s.svc.Catalog.Matches(rc, match, pl.Country) {
			pool = append(pool, rc)
		}
	}
	var scores map[string]int
	have := active["have"]
	switch {
	case q != "":
		if pl.L == i18n.RU {
			scores = make(map[string]int)
		}
		pool = s.svc.Catalog.SearchWithScores(q, pool, pl.L, scores)
	case len(have) > 0:
		// сначала то, для чего всё уже есть, потом — где в дело идёт больше своих продуктов и меньше докупать
		type score struct{ used, missing int }
		sc := make(map[string]score, len(pool))
		for _, rc := range pool {
			used, _, miss := s.svc.Catalog.HaveMatch(rc, have)
			sc[rc.ID] = score{used, len(miss)}
		}
		sort.SliceStable(pool, func(i, j int) bool {
			a, b := sc[pool[i].ID], sc[pool[j].ID]
			if (a.missing == 0) != (b.missing == 0) {
				return a.missing == 0
			}
			if a.used != b.used {
				return a.used > b.used
			}
			if a.missing != b.missing {
				return a.missing < b.missing
			}
			return pool[i].LocalTitle(pl.L) < pool[j].LocalTitle(pl.L)
		})
	default:
		sort.Slice(pool, func(i, j int) bool { return pool[i].LocalTitle(pl.L) < pool[j].LocalTitle(pl.L) })
	}
	all := make([]recipeCard, 0, len(pool))
	for _, rc := range pool {
		c := s.card(rc, pl)
		if len(have) > 0 {
			c.Have = s.haveLine(rc, have, pl.L)
		}
		all = append(all, c)
	}
	regular := len(all)
	if pl.L == i18n.RU {
		all = withChefRecipes(all, q, active, scores)
	}
	return all, len(all) > regular
}

func (s *Server) recipesPage(w http.ResponseWriter, r *http.Request) {
	pl, ok := s.localeFromPath(r)
	if !ok {
		s.notFoundPage(w, r)
		return
	}
	rememberCountry(w, r)
	q := strings.TrimSpace(r.URL.Query().Get("q"))
	if len(q) > 80 {
		q = q[:80]
	}
	// старые ссылки вида ?f=pp
	legacy := r.URL.Query().Get("f")
	active := catalogSelection(r)
	// «есть дома»: продукты приходят id из ссылок или названием из поля ввода
	if hv := s.svc.Catalog.ResolveHave(r.URL.Query()["have"], pl.L); len(hv) > 0 {
		active["have"] = hv
	}
	switch legacy {
	case "breakfast", "lunch", "dinner", "snack":
		active["slot"] = []string{legacy}
	case "pp", "soup", "salad":
		active["tag"] = append(active["tag"], legacy)
	case "kids":
		active["tag"] = append(active["tag"], "kidmenu")
	case "quick":
		active["time"] = []string{"20"}
	}
	page, _ := strconv.Atoi(r.URL.Query().Get("p"))
	if page < 1 {
		page = 1
	}

	have := active["have"]
	all, mixed := s.catalogCards(pl, q, active)
	total := len(all)
	pages := (total + perPage - 1) / perPage
	if pages == 0 {
		pages = 1
	}
	if page > pages {
		page = pages
	}
	lo, hi := (page-1)*perPage, page*perPage
	if hi > total {
		hi = total
	}

	// ссылка с набором фильтров; toggle переключает одно значение
	query := func(f service.ActiveFilters, p int) string {
		v := url.Values{}
		if q != "" {
			v.Set("q", q)
		}
		for _, g := range service.CatalogFilters {
			for _, x := range f[g.Param] {
				v.Add(g.Param, x)
			}
		}
		if p > 1 {
			v.Set("p", strconv.Itoa(p))
		}
		if enc := v.Encode(); enc != "" {
			return "/recipes?" + enc
		}
		return "/recipes"
	}
	link := func(f service.ActiveFilters, p int) string { return pl.P + query(f, p) }
	toggle := func(param, id string, multi bool) service.ActiveFilters {
		out := service.ActiveFilters{}
		if id == "" { // снять фильтр целиком
			for k, v := range active {
				if k != param {
					out[k] = v
				}
			}
			return out
		}
		for k, v := range active {
			out[k] = append([]string{}, v...)
		}
		if out.Has(param, id) {
			var rest []string
			for _, x := range out[param] {
				if x != id {
					rest = append(rest, x)
				}
			}
			out[param] = rest
		} else if multi {
			out[param] = append(out[param], id)
		} else {
			out[param] = []string{id}
		}
		return out
	}
	views := make([]filterView, 0, len(service.CatalogFilters))
	activeCount := 0
	var titleParts []string
	// быстрые вкладки по приёму пищи над сеткой: «Все» снимает slot, остальное — обычные фильтры
	type slotTab struct {
		ID, Label, Href string
		On              bool
	}
	slotTabs := []slotTab{{Label: i18n.T(pl.L, "catalog.all"), Href: link(toggle("slot", "", false), 1), On: len(active["slot"]) == 0}}
	for _, g := range service.CatalogFilters {
		if g.Param != "slot" {
			continue
		}
		for _, o := range g.Options {
			slotTabs = append(slotTabs, slotTab{ID: o, Label: filterLabel(pl, g.Param, o), Href: link(toggle(g.Param, o, g.Multi), 1), On: active.Has(g.Param, o)})
		}
	}
	sectionTitle := i18n.T(pl.L, "catalog.section.all")
	if len(active["slot"]) == 1 {
		sectionTitle = filterLabel(pl, "slot", active["slot"][0])
	}
	if len(have) > 0 {
		sectionTitle = i18n.T(pl.L, "catalog.section.have")
	}
	if q != "" {
		sectionTitle = i18n.T(pl.L, "catalog.section.search", q)
	}
	// «есть дома»: продукты чипами, клик убирает продукт
	type haveChip struct{ Name, Href string }
	var haveChips []haveChip
	for _, id := range have {
		name := s.catalog.Ingredients[id].LocalName(pl.L)
		haveChips = append(haveChips, haveChip{name, link(toggle("have", id, true), 1)})
		activeCount++
		titleParts = append(titleParts, strings.ToLower(name))
	}
	for _, g := range service.CatalogFilters {
		if g.Param == "pmin" {
			continue // нижняя граница цены — часть ползунка «price», своей группы на странице у неё нет
		}
		fv := filterView{Param: g.Param, Label: i18n.T(pl.L, "filter."+g.Param)}
		if g.Param == "price" {
			lv := pl.Country.PriceLevels
			sl := &priceSlider{Min: lv[0] / 2, Max: lv[2] * 2, Symbol: pl.Country.Symbol, Any: i18n.T(pl.L, "filter.price.any")}
			sl.Step = 1
			if pl.Country.Decimals > 0 {
				sl.Step = 0.1
			} else if sl.Max >= 1000 {
				sl.Step = 10
			} else if sl.Max >= 200 {
				sl.Step = 5
			}
			sl.Lo, sl.Hi = sl.Min, sl.Max
			if v := active["price"]; len(v) > 0 {
				if idx, ok := map[string]int{"1": 0, "2": 1, "3": 2}[v[0]]; ok {
					sl.Hi = lv[idx]
				} else if f, err := strconv.ParseFloat(v[0], 64); err == nil {
					sl.Hi = math.Min(f, sl.Max)
				}
				sl.Active = true
			}
			if v := active["pmin"]; len(v) > 0 {
				if f, err := strconv.ParseFloat(v[0], 64); err == nil {
					sl.Lo = math.Max(f, sl.Min)
					sl.Active = true
				}
			}
			switch {
			case !sl.Active:
				sl.Label = sl.Any
			case sl.Lo > sl.Min && sl.Hi < sl.Max:
				sl.Label = i18n.T(pl.L, "filter.price.range", formatMoney(pl.Country, sl.Lo), formatMoney(pl.Country, sl.Hi))
			case sl.Lo > sl.Min:
				sl.Label = i18n.T(pl.L, "filter.price.from", formatMoney(pl.Country, sl.Lo))
			default:
				sl.Label = i18n.T(pl.L, "filter.price.upto", formatMoney(pl.Country, sl.Hi))
			}
			if sl.Active {
				activeCount++
				titleParts = append(titleParts, strings.ToLower(sl.Label))
			}
			// быстрые пороги «до N»: снимают нижнюю границу
			for i, lim := range lv {
				id := strconv.Itoa(i + 1)
				next := toggle("price", id, false)
				delete(next, "pmin")
				on := len(active["pmin"]) == 0 && len(active["price"]) > 0 && (active["price"][0] == id || active["price"][0] == strconv.FormatFloat(lim, 'f', -1, 64))
				if on {
					next = toggle("price", id, false) // toggle снял price — оставляем как есть (клик по активному чипу сбрасывает)
				}
				sl.Quick = append(sl.Quick, struct {
					Label, Href string
					On          bool
				}{i18n.T(pl.L, "filter.price.upto", formatMoney(pl.Country, lim)), link(next, 1), on})
			}
			fv.Slider = sl
			views = append(views, fv)
			continue
		}
		for _, o := range g.Options {
			on := active.Has(g.Param, o)
			label := filterLabel(pl, g.Param, o)
			if on {
				activeCount++
				titleParts = append(titleParts, strings.ToLower(label))
			}
			fv.Options = append(fv.Options, struct {
				ID, Label, Href string
				On              bool
			}{o, label, link(toggle(g.Param, o, g.Multi), 1), on})
		}
		views = append(views, fv)
	}

	base := s.baseURL(r)
	title := i18n.T(pl.L, "catalog.title") + " — " + i18n.T(pl.L, "page.brand")
	if len(titleParts) > 0 {
		title = i18n.T(pl.L, "catalog.title") + ": " + strings.Join(titleParts, ", ") + " — " + i18n.T(pl.L, "page.brand")
	}
	if q != "" {
		title = "«" + q + "» — " + i18n.T(pl.L, "catalog.search") + " · " + i18n.T(pl.L, "page.brand")
	}
	// вторая и дальше страницы каталога — с номером, иначе у всех один заголовок
	metaDesc := i18n.T(pl.L, "catalog.meta", total, i18n.Plural(pl.L, total, "catalog.recipe"))
	if mixed {
		metaDesc = recipeCount(total) + ". Найдите блюдо по названию или продукту. Откройте пошаговый рецепт или выберите блюда с расчётом порций для меню на неделю."
	}
	cocktailCategory := pl.L == i18n.RU && activeCount == 1 && active.Has("slot", "cocktail") && q == ""
	const cocktailHeading = "Рецепты коктейлей в домашних условиях"
	batchCategory := pl.L == i18n.RU && len(active) == 1 && len(active["tag"]) == 1 && active.Has("tag", "batch") && q == ""
	const batchHeading = "Что приготовить на несколько дней"
	const batchDescription = "Индейку с корнеплодами удобно запечь на несколько обедов. Если нужен завтрак на всю семью, выберите пирог или запеканку. В каждом рецепте есть вес продуктов и цена порции."
	if batchCategory {
		title = batchHeading + " — Рацион"
		metaDesc = batchDescription
	}
	if cocktailCategory {
		title = cocktailHeading + " — Рацион"
		metaDesc = "Алкогольные и безалкогольные коктейли с фото, составом и пропорциями. Выберите напиток на Новый год, Рождество, Хэллоуин, день рождения или вечер пятницы."
	}
	if page > 1 {
		pn := i18n.T(pl.L, "catalog.page.n", page)
		title = strings.TrimSuffix(title, " — "+i18n.T(pl.L, "page.brand")) + " — " + pn + " — " + i18n.T(pl.L, "page.brand")
		metaDesc = pn + ". " + metaDesc
	}
	// canonical без цены и валюты: те же рецепты в другой валюте — не отдельная страница; поиск и ценовые
	// срезы не индексируем, чтобы не плодить почти одинаковые страницы
	canon := service.ActiveFilters{}
	for k, v := range active {
		if k != "price" && k != "pmin" {
			canon[k] = v
		}
	}
	data := map[string]any{
		"Base": pageBase{
			Title:       title,
			Description: metaDesc,
			Canonical:   base + link(canon, page),
			NoIndex:     q != "" || len(active["price"]) > 0 || len(active["pmin"]) > 0 || len(have) > 0,
			OGImage:     brandOG(base, pl.L),
			OGWide:      true,
			JSONLD:      catalogLD(base, pl, title, link(canon, page)),
			Alternates:  s.alternates(r, query(active, page)),
		},
		"L": pl.L, "P": pl.P, "Country": pl.Country,
		"NavRecipes": true, "SlotTabs": slotTabs, "SectionTitle": sectionTitle,
		"Viewer":  currentUser(r),
		"Filters": views, "ActiveCount": activeCount, "Q": q, "ResetHref": link(service.ActiveFilters{}, 1),
		"Items": all[lo:hi], "Total": total, "Page": page, "Pages": pages,
		"Prev": "", "Next": "",
	}
	if cocktailCategory {
		data["CatalogHeading"] = cocktailHeading
		if page == 1 {
			data["CocktailGuides"] = cocktailGuides
		}
	}
	if batchCategory {
		data["CatalogHeading"] = batchHeading
		if page == 1 {
			data["CatalogIntro"] = batchDescription
		}
	}
	addRecipePager(data, page, pages, func(n int) string { return link(active, n) })
	// опубликованные рецепты пользователей — на первой странице без фильтров и поиска
	if page == 1 && q == "" && activeCount == 0 {
		if approved, err := s.svc.Moderation.Approved(r.Context(), 12); err == nil && len(approved) > 0 {
			var cards []recipeCard
			for _, rc := range approved {
				if translatedCatalog(pl.L) && !hasLang(rc, pl.L) {
					continue
				}
				cards = append(cards, s.card(rc, pl))
			}
			data["Community"] = cards
		}
	}
	data["CountryLabel"] = i18n.T(pl.L, "country."+pl.Country.Code)
	// редакционные подборки — на первой странице каталога
	if page == 1 && q == "" && activeCount == 0 {
		data["Features"], data["Quick"] = showcaseRecipes(all)
		data["QuickHref"] = link(toggle("time", "20", false), 1)
		type colCard struct {
			Name, Slug, Description, Cover, Href string
			Count                                int
		}
		var cols []colCard
		// банки первыми: свои страницы у них есть на ru, en, de
		if topicLang(pl.L) {
			for _, h := range jarHubs {
				if n, cover := s.jarHubStat(h); n > 0 {
					cols = append(cols, colCard{Name: i18n.T(pl.L, "jars."+h.Key+".tab"), Cover: cover, Href: pl.P + h.Path, Count: n})
				}
			}
		}
		all := s.svc.Collections.Curated(r.Context())
		data["CollectionsTotal"] = len(all)
		if len(all) > 8 {
			all = all[:8]
		}
		for _, col := range all {
			col = col.Localized(string(pl.L))
			cols = append(cols, colCard{Name: col.Name, Slug: col.Slug, Description: col.Description, Cover: col.CoverAuto, Href: pl.P + "/collection/" + col.Slug, Count: len(col.Recipes)})
		}
		data["Collections"] = cols
	}
	// скрытые поля формы поиска — чтобы фильтры не терялись при вводе запроса
	var hidden []struct{ Name, Value string }
	for _, g := range service.CatalogFilters {
		for _, x := range active[g.Param] {
			hidden = append(hidden, struct{ Name, Value string }{g.Param, x})
		}
	}
	data["Hidden"] = hidden
	data["HaveChips"] = haveChips
	// подсказки «есть дома»: весь список — для поиска на странице, первые частые — чипами «часто дома»
	opts := s.svc.Catalog.HaveOptions(pl.L)
	optsJSON, _ := json.Marshal(opts)
	data["HaveJSON"] = template.JS(optsJSON)
	type haveQuick struct{ Name, Image, Href string }
	var quick []haveQuick
	for _, o := range opts {
		if len(quick) == 10 {
			break
		}
		if !slices.Contains(have, o.ID) {
			quick = append(quick, haveQuick{o.Name, o.Image, link(toggle("have", o.ID, true), 1)})
		}
	}
	data["HaveQuick"] = quick
	var buf bytes.Buffer
	if err := pageTpl.ExecuteTemplate(&buf, "recipes.html", data); err != nil {
		s.log.Error("recipes page", zap.Error(err))
		s.errorPage(w, r, 500)
		return
	}
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	_, _ = w.Write(buf.Bytes())
}

// Keep the planner's embedded catalog and the public recipe page on the same filters.
func catalogSelection(r *http.Request) service.ActiveFilters {
	query := r.URL.Query()
	active := service.ActiveFilters{}
	for _, g := range service.CatalogFilters {
		for _, v := range query[g.Param] {
			for _, o := range g.Options {
				if o == v && !active.Has(g.Param, v) {
					active[g.Param] = append(active[g.Param], v)
				}
			}
			// цена — ползунок: любое число в валюте страны («не дороже» price, «не дешевле» pmin)
			if (g.Param == "price" || g.Param == "pmin") && len(active[g.Param]) == 0 {
				if f, err := strconv.ParseFloat(v, 64); err == nil && f > 0 && f < 1e6 {
					active[g.Param] = []string{strconv.FormatFloat(f, 'f', -1, 64)}
				}
			}
		}
		if !g.Multi && len(active[g.Param]) > 1 {
			active[g.Param] = active[g.Param][:1]
		}
	}
	return active
}

type catalogOption struct {
	ID    string `json:"id"`
	Label string `json:"label"`
}
type catalogGroup struct {
	Param    string          `json:"param"`
	Label    string          `json:"label"`
	Multiple bool            `json:"multiple"`
	Options  []catalogOption `json:"options"`
}

func catalogGroups(pl pageLocale) []catalogGroup {
	var groups []catalogGroup
	for _, g := range service.CatalogFilters {
		if len(g.Options) == 0 {
			continue
		}
		group := catalogGroup{Param: g.Param, Label: i18n.T(pl.L, "filter."+g.Param), Multiple: g.Multi}
		for _, id := range g.Options {
			group.Options = append(group.Options, catalogOption{ID: id, Label: filterLabel(pl, g.Param, id)})
		}
		groups = append(groups, group)
	}
	return groups
}

// filterLabel — подпись варианта фильтра; ценовые пороги зависят от страны.
func filterLabel(pl pageLocale, param, id string) string {
	if param == "price" {
		idx, _ := strconv.Atoi(id)
		if idx >= 1 && idx <= 3 {
			return i18n.T(pl.L, "filter.price.upto", formatMoney(pl.Country, pl.Country.PriceLevels[idx-1]))
		}
	}
	if param == "eq" && !slices.Contains([]string{"stove", "nooven", "nocook"}, id) {
		return planner.EquipmentLabel(pl.L, id) // техника: подписи как в квизе, на всех языках
	}
	return i18n.T(pl.L, "filter."+param+"."+id)
}

func equipmentLabels(l i18n.Lang, ids []string) []string {
	out := make([]string, 0, len(ids))
	for _, id := range ids {
		out = append(out, planner.EquipmentLabel(l, id))
	}
	return out
}

func (s *Server) notFoundPage(w http.ResponseWriter, r *http.Request) { s.errorPage(w, r, 404) }

// errorPage — страница ошибки в общем оформлении: 404, 403, 500, 503. Тексты — page.<код>.title / .text.
func (s *Server) errorPage(w http.ResponseWriter, r *http.Request, code int) {
	pl, ok := s.localeFromPath(r)
	if !ok {
		pl = pageLocale{L: i18n.FromRequest(r), Country: planner.CountryOf("RU")}
		if pl.L != i18n.RU {
			pl.P = "/" + string(pl.L)
		}
	}
	key := strconv.Itoa(code)
	if _, known := map[int]bool{404: true, 403: true, 500: true, 503: true}[code]; !known {
		key = "500"
	}
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(code)
	_ = pageTpl.ExecuteTemplate(w, "error.html", map[string]any{
		"Base": pageBase{User: currentUser(r) != nil, Title: i18n.T(pl.L, "page."+key+".title") + " — " + i18n.T(pl.L, "page.brand"), Canonical: s.baseURL(r) + r.URL.Path, NoIndex: true},
		"L":    pl.L, "P": pl.P, "Country": pl.Country, "Code": code,
		"Title": i18n.T(pl.L, "page."+key+".title"), "Text": i18n.T(pl.L, "page."+key+".text"),
	})
}

// recipesAPI — тот же каталог в JSON для приложения (поиск, «больше не предлагать»).
func (s *Server) recipesAPI(w http.ResponseWriter, r *http.Request) {
	l := i18n.FromRequest(r)
	pl := pageLocale{L: l, P: prefix(l), Country: planner.CountryOf(r.URL.Query().Get("country"))}
	q := strings.TrimSpace(r.URL.Query().Get("q"))
	active := service.ActiveFilters{}
	withFilters := r.URL.Query().Get("view") == "mini"
	if withFilters {
		active = catalogSelection(r)
	} else if slot := r.URL.Query().Get("slot"); slot != "" {
		active["slot"] = []string{slot}
	}
	// Only the new mini app knows how to display a guide without a planner ID.
	includeGuides := withFilters && r.URL.Query().Get("guides") == "1"
	var out []recipeCard
	if includeGuides {
		if len(q) > 80 {
			q = q[:80]
		}
		out, _ = s.catalogCards(pl, q, active)
	} else {
		var pool []planner.Recipe
		for _, rc := range s.catalog.Recipes {
			if s.svc.Catalog.Matches(rc, active, pl.Country) {
				pool = append(pool, rc)
			}
		}
		pool = s.svc.Catalog.Search(q, pool, l)
		out = make([]recipeCard, 0, len(pool))
		for _, rc := range pool {
			out = append(out, s.card(rc, pl))
		}
		if q == "" {
			sort.Slice(out, func(i, j int) bool { return out[i].Title < out[j].Title })
		}
	}
	// Постраничность: без неё ответ на весь каталог весит больше мегабайта, и публичным его не сделать.
	total := len(out)
	offset := clampInt(intParam(r, "offset"), 0, total)
	limit := intParam(r, "limit")
	if limit <= 0 {
		limit = 50
	}
	limit = clampInt(limit, 1, 200)
	end := offset + limit
	if end > total {
		end = total
	}
	result := map[string]any{"total": total, "offset": offset, "limit": limit, "items": out[offset:end]}
	if includeGuides {
		result["items"] = miniCards(out[offset:end])
	}
	if withFilters && offset == 0 {
		result["filters"] = catalogGroups(pl)
	}
	writeJSON(w, 200, result)
}

// intParam — целое из строки запроса; неверное значение считается отсутствующим.
func intParam(r *http.Request, name string) int {
	n, err := strconv.Atoi(r.URL.Query().Get(name))
	if err != nil {
		return 0
	}
	return n
}

func clampInt(v, lo, hi int) int {
	if v < lo {
		return lo
	}
	if v > hi {
		return hi
	}
	return v
}

func firstNonEmpty(a, b string) string {
	if a != "" {
		return a
	}
	return b
}

// ogLocale — og:locale по языку страницы.
func ogLocale(l i18n.Lang) string {
	m := map[i18n.Lang]string{"ru": "ru_RU", "en": "en_US", "de": "de_DE", "es": "es_ES", "fr": "fr_FR", "it": "it_IT", "pt": "pt_BR", "pl": "pl_PL", "uk": "uk_UA", "tr": "tr_TR", "kk": "kk_KZ", "nl": "nl_NL", "cs": "cs_CZ", "zh": "zh_CN", "ja": "ja_JP"}
	if v, ok := m[l]; ok {
		return v
	}
	return "en_US"
}

// catalogLD — крошки каталога; сам список постраничный, его перечисляет sitemap.
func catalogLD(base string, pl pageLocale, title, path string) template.JS {
	crumbs := breadcrumbLD([][2]string{{i18n.T(pl.L, "page.brand"), base + "/"}, {i18n.T(pl.L, "catalog.title"), base + pl.P + "/recipes"}})
	page := map[string]any{"@type": "CollectionPage", "name": title, "url": base + path, "inLanguage": string(pl.L), "isPartOf": map[string]any{"@type": "WebSite", "name": i18n.T(pl.L, "page.brand"), "url": base + "/"}}
	b, _ := json.Marshal(map[string]any{"@context": "https://schema.org", "@graph": []any{page, crumbs}})
	return template.JS(b)
}

//go:embed openapi.json
var openapiSpec []byte

// openapiJSON — /openapi.json: описание публичного API для ассистентов и интеграций.
func (s *Server) openapiJSON(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Cache-Control", "public, max-age=3600")
	w.Header().Set("Access-Control-Allow-Origin", "*")
	_, _ = w.Write(openapiSpec)
}

// llmsFeatures — возможности в llms.txt из тех же строк, что страница /features: по-английски и
// по-русски (русские ответы нейросетей Яндекса и других берут текст на языке вопроса).
func (s *Server) llmsFeatures(w io.Writer, base string) {
	section := func(l i18n.Lang, head, page, stores string) {
		fmt.Fprintf(w, "## %s\n\n%s\n\n", head, i18n.T(l, "features.lead"))
		for _, row := range publicTools(l) {
			fmt.Fprintf(w, "- [%s](%s%s%s) — %s\n", row.Title, base, prefix(l), row.Path, row.Text)
		}
		for i := 1; i <= featureCount; i++ {
			n := strconv.Itoa(i)
			fmt.Fprintf(w, "- **%s**: %s\n", i18n.T(l, "features."+n+".t"), i18n.T(l, "features."+n+".d", stores))
		}
		fmt.Fprintf(w, "- [%s](%s)\n\n", i18n.T(l, "features.all"), page)
	}
	section(i18n.EN, "Features", base+"/en/features", fmt.Sprintf("Grocery prices in %d countries", len(planner.Countries)))
	section(i18n.RU, "По-русски: что умеет Рацион", base+"/features", s.storeNames("RU", i18n.RU))
}

// llmsTxt — /llms.txt: краткое описание сайта для ассистентов и поисковых моделей (какие страницы читать, где API).
func (s *Server) llmsTxt(w http.ResponseWriter, r *http.Request) {
	base := s.baseURL(r)
	w.Header().Set("Content-Type", "text/plain; charset=utf-8")
	w.Header().Set("Cache-Control", "public, max-age=3600")
	fmt.Fprintf(w, `# Racion

> Racion builds a free weekly menu and a shopping list with estimated grocery costs. Choose your household size, dietary needs, kitchen equipment and budget. Racion supports %d languages and estimates prices in %d countries.

`, len(i18n.Langs), len(planner.Countries))
	s.llmsFeatures(w, base)
	fmt.Fprintf(w, `## Recipes

- [Recipe catalog](%[1]s/recipes): server-rendered HTML, filters by meal, time, calories, price and equipment; every recipe page carries schema.org Recipe JSON-LD with ingredients per portion, steps, nutrition and estimated cost.
- [English catalog](%[1]s/en/recipes), [German](%[1]s/de/recipes), [Spanish](%[1]s/es/recipes), [French](%[1]s/fr/recipes), [Japanese](%[1]s/ja/recipes). Other languages follow the same /<code>/recipes pattern.
- [Collections](%[1]s/collections): curated sets (holiday tables, quick dinners, dacha and grill) as schema.org ItemList.
- [Winter preserves](%[1]s/en/preserves) and [quick pickles](%[1]s/en/quick-pickles): canning and fridge pickles where every recipe is one jar (0.25–3 l) with sterilizing time, jar price and shelf life; Russian at /preserves and /quick-pickles, German at /de/…. These jars never enter the weekly plan.
- [Sitemap](%[1]s/sitemap.xml): all recipe and collection pages in every language.

## API

- [OpenAPI 3.1 description](%[1]s/openapi.json): the whole public API in one file.
- No key and no account. "GET %[1]s/api/recipes?q=chicken&country=RU&limit=20" searches the catalogue; "GET %[1]s/api/recipes/syrniki?country=DE" returns one recipe with ingredients per portion, steps, nutrition and the cost of a portion in euro.
- "POST %[1]s/api/plans" is the point of the whole service: send who eats, where they shop and what they cannot have, get seven days of dishes and one shopping list rounded to whole packs with an estimated total. The response carries an id, and %[1]s/plan/<id> is the same plan as a page for a person — link to it rather than retelling the JSON.
- "POST %[1]s/api/baskets" builds the same receipt from a list of recipe ids you choose yourself, each with its own number of servings.
- "GET %[1]s/api/meta?country=RU" lists countries, stores with their price index, allergens and exclusion presets — everything needed to fill the parameters in.
- Label grocery costs as estimates when quoting them. Where available, Racion uses national statistics and adjusts prices for the selected chain. In Japan, Racion uses median prices across cities from the Statistics Bureau's Retail Price Survey and estimates prices for other ingredients. Actual prices vary by store.

## Policies

- [Terms of use](%[1]s/terms): recipes and photos are for personal, non-commercial use. Building a product on the API is fine; republishing the recipe corpus is not.
- [Privacy policy](%[1]s/privacy)
- Crawling and training on the public pages is allowed; robots.txt is the source of truth for what may be fetched.
- Do not fetch /plan/, /table, /me, /login, /admin — personal plans and private pages.

## About

- [Source code](https://github.com/Racion-App/racion) (AGPL-3.0)
- Contact: info@racion.app
`, base)
}

// Юридические страницы: условия и политика. Тексты — в legal.html на русском и английском; остальные языки
// получают английскую версию (перевод юридического текста без юриста — хуже, чем понятный английский).
var legalEmail string

const legalUpdated = "2026-09-19"

func (s *Server) legalPage(w http.ResponseWriter, r *http.Request) {
	pl, _ := s.localeFromPath(r)
	doc := "privacy"
	updated := "2026-12-24"
	if strings.HasSuffix(r.URL.Path, "/terms") {
		doc = "terms"
		updated = legalUpdated
	}
	other, otherKey := "privacy", "legal.privacy"
	if doc == "privacy" {
		other, otherKey = "terms", "legal.terms"
	}
	textLang := "en"
	if pl.L == i18n.RU || pl.L == "uk" || pl.L == "kk" {
		textLang = "ru"
	}
	title := i18n.T(pl.L, "legal."+doc)
	base := s.baseURL(r)
	email := legalEmail
	if email == "" {
		email = "info@racion.app"
	}
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	_ = pageTpl.ExecuteTemplate(w, "legal.html", map[string]any{
		"Base": pageBase{User: currentUser(r) != nil, Title: title + " — " + i18n.T(pl.L, "page.brand"), Description: i18n.T(pl.L, "legal."+doc+".desc"), Canonical: base + pl.P + "/" + doc, OGImage: brandOG(base, pl.L), OGWide: true, Alternates: s.alternates(r, "/"+doc)},
		"L":    pl.L, "P": pl.P, "Country": pl.Country,
		"FullOptOutRU":    s.fullOptOutRU,
		"MetrikaOptOutRU": s.metrikaOptOutRU,
		"Title":           title, "Doc": doc + "_" + textLang, "Updated": humanDate(pl.L, updated), "Other": other, "OtherTitle": i18n.T(pl.L, otherKey), "Email": email,
	})
}

// ardManifest — /.well-known/ard.json (и прежнее имя ai-catalog.json): записи Agentic Resource Discovery,
// по которым реестры агентов находят каталог рецептов и llms.txt.
func (s *Server) ardManifest(w http.ResponseWriter, r *http.Request) {
	base := s.baseURL(r)
	host := strings.TrimPrefix(strings.TrimPrefix(base, "https://"), "http://")
	entries := []map[string]any{
		{
			"identifier": "urn:air:" + host + ":site:recipes", "displayName": "Racion recipe catalog", "type": "text/html",
			"url": base + "/recipes", "description": fmt.Sprintf("%d recipes with ingredients per serving, instructions, nutrition and estimated costs in %d countries. Recipe pages include schema.org Recipe JSON-LD. Browse the catalog in %d languages at /<lang>/recipes.", s.visibleRecipes(), len(planner.Countries), len(i18n.Langs)),
			"representativeQueries": []string{"weekly dinner recipes under 500 kcal", "what to cook with chicken and rice", "cheap family dinners with prices"},
		},
		{
			"identifier": "urn:air:" + host + ":site:collections", "displayName": "Racion curated collections", "type": "text/html",
			"url": base + "/collections", "description": "Curated recipe sets: holiday tables, quick dinners, dacha and grill, kids party — schema.org ItemList.",
			"representativeQueries": []string{"new year table menu", "quick dinners for a week", "what to grill at the dacha"},
		},
		{
			"identifier": "urn:air:" + host + ":doc:llms", "displayName": "Racion llms.txt", "type": "text/markdown",
			"url": base + "/llms.txt", "description": "Site overview for language models: what to read, what the API does, usage terms.",
			"representativeQueries": []string{"how to use racion.app data", "racion recipe usage terms"},
		},
		{
			"identifier": "urn:air:" + host + ":api:openapi", "displayName": "Racion API", "type": "application/json",
			"url": base + "/openapi.json", "description": "Public read API and plan building, OpenAPI 3.1, no key required. POST /api/plans turns who-eats-what into seven days of dishes and one shopping list rounded to whole packs with an estimated cost.",
			"representativeQueries": []string{"meal planning API with grocery prices", "build a weekly menu and shopping list programmatically", "recipe API with cost per serving"},
		},
	}
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Cache-Control", "public, max-age=3600")
	_ = json.NewEncoder(w).Encode(map[string]any{"specVersion": "1.0", "host": map[string]any{"displayName": "Racion", "identifier": "did:web:" + host, "documentationUrl": base + "/llms.txt", "logoUrl": base + "/icons/icon-512.png"}, "entries": entries})
}

// haveLine — подпись карточки при фильтре «есть дома»: сколько продуктов уже есть и что докупить.
func (s *Server) haveLine(rc planner.Recipe, have []string, l i18n.Lang) string {
	used, need, missing := s.svc.Catalog.HaveMatch(rc, have)
	if len(missing) == 0 {
		return i18n.T(l, "catalog.have.all")
	}
	names := make([]string, 0, len(missing))
	for _, ing := range missing {
		names = append(names, strings.ToLower(ing.LocalName(l)))
	}
	if len(names) > 4 {
		names = append(names[:4], "…")
	}
	return i18n.T(l, "catalog.have.some", used, need, strings.Join(names, ", "))
}

func addRecipePager(data map[string]any, page, pages int, href func(int) string) {
	if page > 1 {
		data["Prev"] = href(page - 1)
	}
	if page < pages {
		data["Next"] = href(page + 1)
	}
	// номера страниц: первая, последняя, соседи текущей; пропуски — многоточием
	type pageLink struct {
		N    int
		Href string
		On   bool
		Gap  bool
	}
	var pager []pageLink
	last := 0
	for n := 1; n <= pages; n++ {
		if n == 1 || n == pages || (n >= page-2 && n <= page+2) {
			if last > 0 && n-last > 1 {
				pager = append(pager, pageLink{Gap: true})
			}
			pager = append(pager, pageLink{N: n, Href: href(n), On: n == page})
			last = n
		}
	}
	data["Pager"] = pager
}
