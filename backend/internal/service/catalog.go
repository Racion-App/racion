package service

import (
	"context"
	"encoding/json"
	"net/url"
	"path"
	"strings"
	"sync"
	"time"

	"racion/internal/domain"
	"racion/internal/i18n"
	"racion/internal/planner"
)

// Catalog — справочники для квиза и каталога: страны, магазины, продукты, фильтры, поиск (search.go).
type Catalog struct {
	catalog *planner.CatalogRef
	docs    sync.Map // i18n.Lang → []searchDoc
	samples sync.Map // код страны → *sampleEntry
}

// Sample — пример недели для первого экрана квиза. Считается тем же планировщиком при стартовых ответах:
// двое взрослых, завтрак, обед и ужин, первая сеть страны. На экране поэтому не цифра из головы,
// а то, что человек и правда получит, если ничего не менять.
type Sample struct {
	Country string      `json:"country"` // по какой стране считали: квиз сверяет со своей, пока грузится новая мета
	Dishes  int         `json:"dishes"`
	Items   int         `json:"items"`
	Cost    float64     `json:"cost"`
	Store   string      `json:"store"`
	Days    []SampleDay `json:"days"`
}

type SampleDay struct {
	Label  string       `json:"label"`
	Dishes []SampleDish `json:"dishes"`
}

type SampleDish struct {
	ID      string  `json:"id"`
	Title   string  `json:"title"`
	Slot    string  `json:"slot"`
	Minutes int     `json:"minutes"`
	Kcal    float64 `json:"kcal"`
	Image   string  `json:"image,omitempty"`
	Href    string  `json:"href,omitempty"`
}

// Одну неделю и её стоимость используем для всех языков страны. При смене
// каталога пересчитываем неделю и сбрасываем все её переводы одновременно.
type sampleEntry struct {
	mu     sync.Mutex
	cat    *planner.Catalog
	store  planner.Store
	base   Sample
	days   []planner.Day
	byLang map[i18n.Lang]*Sample
}

func (c *Catalog) Sample(country planner.Country, lang i18n.Lang) *Sample {
	if _, ok := i18n.Valid(string(lang)); !ok {
		lang = i18n.RU
	}
	v, ok := c.samples.Load(country.Code)
	if !ok {
		v, _ = c.samples.LoadOrStore(country.Code, &sampleEntry{})
	}
	e := v.(*sampleEntry)
	e.mu.Lock()
	defer e.mu.Unlock()
	cat := c.catalog.Load()
	if e.cat != cat {
		e.build(cat, country, lang)
	}
	if e.byLang == nil {
		return nil
	}
	if s := e.byLang[lang]; s != nil {
		return s
	}

	s := e.base
	s.Store = e.store.Localized(lang).Name
	s.Days = make([]SampleDay, 0, len(e.days))
	for _, d := range e.days {
		day := SampleDay{Label: planner.DayLabel(lang, d.Index), Dishes: make([]SampleDish, 0, len(d.Dishes))}
		for _, dish := range d.Dishes {
			day.Dishes = append(day.Dishes, sampleDish(cat, lang, dish))
		}
		s.Dishes += len(day.Dishes)
		s.Days = append(s.Days, day)
	}
	e.byLang[lang] = &s
	return &s
}

func (e *sampleEntry) build(cat *planner.Catalog, country planner.Country, lang i18n.Lang) {
	e.cat, e.days, e.byLang = cat, nil, nil
	var store planner.Store
	for _, st := range cat.StoreList {
		if st.Country == country.Code && len(st.Regions) == 0 {
			store = st
			break
		}
	}
	if store.Code == "" {
		return
	}
	plan := cat.Build(planner.Params{
		Country: country.Code, Store: store.Code, Lang: string(lang), Adults: 2,
		Slots: []string{"breakfast", "lunch", "dinner"}, Equipment: []string{"stove", "oven", "microwave"},
	})
	e.store = store
	e.base = Sample{Country: country.Code, Items: plan.Totals.Items, Cost: plan.Totals.Cost}
	e.days = plan.Days
	e.byLang = make(map[i18n.Lang]*Sample)
}

func sampleDish(cat *planner.Catalog, lang i18n.Lang, d planner.Dish) SampleDish {
	// Планировщик уже включил гарнир в калорийность и время приготовления.
	s := SampleDish{ID: d.RecipeID, Title: d.Title, Slot: d.Slot, Minutes: d.TimeMin, Kcal: d.Kcal}
	if r, ok := cat.RecipeByID[d.RecipeID]; ok && !r.Hidden && (!r.Own || r.Public) {
		s.Title = r.LocalTitle(lang)
		if s.ID != "" && s.ID != "." && s.ID != ".." && !strings.ContainsAny(s.ID, "/\\") {
			s.Href = "/recipe/" + url.PathEscape(s.ID)
			if lang != i18n.RU {
				s.Href = "/" + string(lang) + s.Href
			}
		}
		if (strings.HasPrefix(r.Image, "/images/") || strings.HasPrefix(r.Image, "/media/recipe/")) &&
			path.Clean(r.Image) == r.Image && !strings.ContainsAny(r.Image, "\\?#%") {
			s.Image = r.Image
		}
	}
	if d.Side != nil {
		title := d.Side.Title
		if side, ok := cat.RecipeByID[d.Side.RecipeID]; ok {
			title = side.LocalTitle(lang)
		}
		if title != "" {
			s.Title += " + " + title
		}
	}
	return s
}

func (c *Catalog) Base() *planner.Catalog { return c.catalog.Load() }

// HasTag — есть ли у рецепта тег.
func HasTag(r planner.Recipe, t string) bool {
	for _, x := range r.Tags {
		if x == t {
			return true
		}
	}
	return false
}

type Labeled struct {
	ID    string `json:"id"`
	Label string `json:"label"`
}

type ExcludePreset struct {
	ID    string `json:"id"`
	Label string `json:"label"`
	Kind  string `json:"kind"` // ingredient | tag
}

// Часто исключаемые продукты — плитки на шаге «Что не готовим?». Подпись берётся из базы продуктов
// (короткое имя) или из i18n для тегов.
var excludePresets = []struct{ ID, Kind string }{
	{"liver_chicken", "ingredient"}, {"cottage_cheese", "ingredient"}, {"eggplant", "ingredient"}, {"olives", "ingredient"},
	{"pearl_barley", "ingredient"}, {"beef_stew", "ingredient"}, {"pork_neck", "ingredient"}, {"mushrooms", "ingredient"},
	{"spicy", "tag"}, {"offal", "tag"}, {"sausages", "ingredient"}, {"shrimp", "ingredient"}, {"pumpkin", "ingredient"}, {"beet", "ingredient"},
	// целые группы: вегетарианцу хватает четырёх отметок вместо поиска по продуктам
	{"meat", "tag"}, {"poultry", "tag"}, {"fish", "tag"}, {"seafood", "tag"},
}

// ShortLabel — «Свинина (шея)» → «Свинина», «Творог 5%» → «Творог».
func ShortLabel(name string) string {
	if i := strings.Index(name, " ("); i > 0 {
		name = name[:i]
	}
	fields := strings.Fields(name)
	out := fields[:0]
	for _, f := range fields {
		if strings.HasSuffix(f, "%") {
			continue
		}
		out = append(out, f)
	}
	return strings.Join(out, " ")
}

// Regions — регионы и города Росстата (без федеральных округов) для таргетинга и геоподбора.
func (c *Catalog) Regions() []planner.Region {
	out := []planner.Region{}
	if pb := c.catalog.Load().PriceBook(); pb != nil {
		for _, rg := range pb.Regions {
			if rg.Kind != "district" {
				out = append(out, rg)
			}
		}
	}
	return out
}

// Meta — всё, что нужно квизу, на языке; geoCountry — страна посетителя, если известна.
type Meta struct {
	Lang           i18n.Lang              `json:"lang"`
	Countries      []map[string]any       `json:"countries"`
	Stores         []planner.Store        `json:"stores"`
	Regions        []planner.Region       `json:"regions"`
	Prices         map[string]any         `json:"prices"`
	LocalPrices    map[string]any         `json:"localPrices"`
	Allergens      []Labeled              `json:"allergens"`
	Equipment      []Labeled              `json:"equipment"`
	Slots          []Labeled              `json:"slots"`
	Goals          []map[string]any       `json:"goals"`
	Feeding        []Labeled              `json:"feeding"`
	BudgetPresets  []planner.BudgetPreset `json:"budgetPresets"`
	FormulaBrands  []planner.FormulaBrand `json:"formulaBrands"`
	WeaningFoods   []WeaningFoodView      `json:"weaningFoods"` // продукты прикорма по порядку введения
	ExcludePresets []ExcludePreset        `json:"excludePresets"`
	Ingredients    []Labeled              `json:"ingredients"`
	Recipes        int                    `json:"recipes"`
	GeoCountry     string                 `json:"geoCountry"`
	GeoLang        string                 `json:"geoLang"`             // язык по стране посетителя
	GeoRegion      string                 `json:"geoRegion,omitempty"` // регион или город Росстата по IP: квиз подставит его сам
	AI             bool                   `json:"ai"`                  // помощник для своих рецептов включён
	Photos         bool                   `json:"photos"`              // загрузка фото включена (есть S3)
	Bots           map[string]string      `json:"bots,omitempty"`      // боты по мессенджерам: telegram → имя бота
	Sample         *Sample                `json:"sample,omitempty"`    // пример недели для первого экрана
}

func (c *Catalog) Meta(lang i18n.Lang, country planner.Country, geoCountry string) Meta {
	m := Meta{Lang: lang, GeoCountry: geoCountry, Recipes: len(c.catalog.Load().Recipes)}
	for _, id := range planner.Allergens {
		m.Allergens = append(m.Allergens, Labeled{id, planner.AllergenLabel(lang, id)})
	}
	for _, id := range planner.EquipmentOrder {
		m.Equipment = append(m.Equipment, Labeled{id, planner.EquipmentLabel(lang, id)})
	}
	for _, id := range planner.SlotOrder {
		m.Slots = append(m.Slots, Labeled{id, planner.SlotLabel(lang, id)})
	}
	for _, id := range planner.Goals {
		m.Goals = append(m.Goals, map[string]any{"id": id, "label": planner.GoalLabel(lang, id), "kcal": planner.GoalKcal[id]})
	}
	for _, id := range planner.FeedingModes {
		m.Feeding = append(m.Feeding, Labeled{id, planner.FeedingLabel(lang, id)})
	}
	for _, cy := range planner.Countries {
		m.Countries = append(m.Countries, map[string]any{"code": cy.Code, "label": i18n.T(lang, "country."+cy.Code), "currency": cy.Currency, "symbol": cy.Symbol,
			"decimals": cy.Decimals, "locale": cy.Locale, "hasRegions": cy.HasRegions, "presets": planner.BudgetPresetsFor(lang, cy), "default": cy.Default})
	}
	m.Stores = make([]planner.Store, 0, len(c.catalog.Load().StoreList))
	for _, st := range c.catalog.Load().StoreList {
		m.Stores = append(m.Stores, st.Localized(lang))
	}
	for _, p := range excludePresets {
		label := i18n.T(lang, "tag."+p.ID)
		if p.Kind == "ingredient" {
			label = ShortLabel(c.catalog.Load().Ingredients[p.ID].LocalName(lang))
		}
		m.ExcludePresets = append(m.ExcludePresets, ExcludePreset{p.ID, label, p.Kind})
	}
	// продукты для поиска в стоп-продуктах: только то, что реально встречается в рецептах и не «домашнее»
	used := map[string]bool{}
	for _, rc := range c.catalog.Load().Recipes {
		for _, ri := range rc.Ingredients {
			used[ri.IngredientID] = true
		}
	}
	m.Ingredients = make([]Labeled, 0, len(used))
	for id := range used {
		if ing := c.catalog.Load().Ingredients[id]; !ing.Pantry {
			m.Ingredients = append(m.Ingredients, Labeled{id, ing.LocalName(lang)})
		}
	}
	sortLabeled(m.Ingredients)
	// регионы: РФ, регионы и города (без федеральных округов — их никто не выбирает)
	m.Regions = []planner.Region{}
	if pb := c.catalog.Load().PriceBook(); pb != nil {
		for _, rg := range pb.Regions {
			if rg.Kind != "district" {
				m.Regions = append(m.Regions, rg)
			}
		}
		m.Prices = map[string]any{"source": i18n.T(lang, "price.rosstat"), "period": pb.PeriodLabel(lang), "weeklyDate": pb.WeeklyLabel(lang)}
	}
	m.LocalPrices = map[string]any{}
	for _, cy := range planner.Countries {
		if lp := c.catalog.Load().LocalPrices(cy.Code); lp != nil {
			m.LocalPrices[cy.Code] = map[string]any{"source": i18n.T(lang, lp.Source), "period": lp.PeriodLabel(lang)}
		}
	}
	m.BudgetPresets = planner.BudgetPresetsFor(lang, country)
	m.Sample = c.Sample(country, lang)
	m.FormulaBrands = planner.FormulaBrandsFor(lang)
	for _, f := range planner.WeaningFoods {
		v := WeaningFoodView{ID: f.ID, Group: f.Group, From: f.From}
		cat := c.catalog.Load()
		v.Name = cat.WeaningName(f.ID, lang)
		if ing, ok := cat.Ingredients[f.ID]; ok {
			v.Image = ing.Image
		}
		if f.Group == "yolk" {
			v.Name = i18n.T(lang, "weaning.yolk")
		}
		m.WeaningFoods = append(m.WeaningFoods, v)
	}
	return m
}

// IngredientRef — продукт для формы своего рецепта.
type IngredientRef struct {
	ID       string `json:"id"`
	Label    string `json:"label"`
	Unit     string `json:"unit"`
	Pantry   bool   `json:"pantry"`
	Category string `json:"category"`
}

// Ingredients — вся база продуктов по алфавиту на языке.
func (c *Catalog) Ingredients(lang i18n.Lang) []IngredientRef {
	out := make([]IngredientRef, 0, len(c.catalog.Load().Ingredients))
	for _, ing := range c.catalog.Load().Ingredients {
		out = append(out, IngredientRef{ing.ID, ing.LocalName(lang), ing.Unit, ing.Pantry, ing.Category})
	}
	for i := 1; i < len(out); i++ {
		for j := i; j > 0 && strings.ToLower(out[j].Label) < strings.ToLower(out[j-1].Label); j-- {
			out[j], out[j-1] = out[j-1], out[j]
		}
	}
	return out
}

func sortLabeled(v []Labeled) {
	for i := 1; i < len(v); i++ {
		for j := i; j > 0 && strings.ToLower(v[j].Label) < strings.ToLower(v[j-1].Label); j-- {
			v[j], v[j-1] = v[j-1], v[j]
		}
	}
}

// ── Аналитика ──────────────────────────────────────────────────────────────

type Events struct {
	repo EventRepo
}

type EventIn struct {
	Name  string          `json:"name"`
	Props json.RawMessage `json:"props"`
	Ts    int64           `json:"ts"`
}

// Track принимает пачку событий как есть; пустые имена и раздутые props отбрасываются.
func (e *Events) Track(ctx context.Context, sid string, in []EventIn) error {
	if sid == "" || len(sid) > 64 || len(in) == 0 || len(in) > 50 {
		return domain.ErrBadInput
	}
	events := make([]domain.Event, 0, len(in))
	for _, x := range in {
		if x.Name == "" || len(x.Name) > 64 {
			continue
		}
		props := x.Props
		if len(props) == 0 || len(props) > 4<<10 {
			props = json.RawMessage(`{}`)
		}
		at := time.Now()
		if x.Ts > 0 {
			at = time.UnixMilli(x.Ts)
		}
		events = append(events, domain.Event{Name: x.Name, Props: props, At: at})
	}
	if len(events) == 0 {
		return nil
	}
	return e.repo.AddBatch(ctx, sid, events)
}

// WeaningFoodView — продукт прикорма для квиза: «что малыш уже ест».
type WeaningFoodView struct {
	ID    string `json:"id"`
	Group string `json:"group"`
	From  int    `json:"from"` // с какого месяца по программе вскармливания
	Name  string `json:"name"`
	Image string `json:"img,omitempty"`
}
