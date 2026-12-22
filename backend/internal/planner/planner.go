package planner

import (
	"fmt"
	"hash/fnv"
	"math"
	"math/rand"
	"racion/internal/i18n"
	"slices"
	"sort"
	"strconv"
	"strings"
	"time"
)

// Доля дневного бюджета и калорий на приём пищи; нормируется по выбранным приёмам.
var slotShare = map[string]float64{
	"breakfast": 0.25,
	"lunch":     0.35,
	"dinner":    0.30,
	"snack":     0.10,
}

// cart — что уже «в корзине» на момент выбора блюда: нужно для бонуса за доедание.
type cart struct {
	need   map[string]float64 // ингредиент → сколько уже требуется на неделю
	wanted map[string]int     // продукт из «хочется» → сколько раз уже в меню
}

// homeLeft — сколько домашнего запаса продукта ещё не расписано по блюдам (в единицах продукта).
func (c *cart) homeLeft(ing Ingredient, have []string) float64 {
	if !slices.Contains(have, ing.ID) {
		return 0
	}
	return ing.Pack - c.need[ing.ID]
}

func (c *cart) leftover(ing Ingredient) float64 {
	need := c.need[ing.ID]
	if need == 0 {
		return 0
	}
	if ing.Loose {
		return roundUp(need, looseStep(ing)) - need
	}
	packs := math.Ceil(need / ing.Pack)
	return packs*ing.Pack - need
}

func looseStep(ing Ingredient) float64 {
	if ing.Pack <= 200 {
		return 50
	}
	return 100
}

func roundUp(v, step float64) float64 {
	return math.Ceil(v/step-1e-9) * step
}

// Seed делает план воспроизводимым: одинаковые ответы → одинаковая неделя.
func Seed(p Params) int64 {
	return profileSeed(p, true)
}

func profileSeed(p Params, energy bool) int64 {
	// Сохраняем исходную последовательность полей: новый ноль в %v структуры
	// поменял бы выбор рецептов у каждой семьи со старой анкетой.
	members := make([]string, len(p.Members))
	for i, m := range p.Members {
		members[i] = fmt.Sprintf("{%v %v %v %v %v}", m.Name, m.Goal, m.Appetite, m.Slots, m.Mom)
	}
	kids := make([]string, len(p.Kids))
	for i, k := range p.Kids {
		kids[i] = fmt.Sprintf("{%v %v %v %v %v %v %v %v %v %v %v %v %v %v %v %v %v %v}",
			k.Name, k.AgeMonths, k.Feeding, k.SharesMeals, k.Formula, k.FormulaBrand, k.FormulaMl, k.FormulaFeeds, k.Breast,
			k.Meals, k.Introduced, k.Avoid, k.ID, k.Diary, k.Sex, k.Allergens, k.AgeAt, k.Away)
	}
	h := fnv.New64a()
	fmt.Fprintf(h, "%s|%s|%d|%v|%s|%.0f|%s|%.0f|%s|%s|%s|%s|%s|%s|%s",
		p.Store, p.Region, p.Adults, kids, p.Goal, p.KcalTarget, p.BudgetMode, p.BudgetValue,
		strings.Join(sorted(p.Allergens), ","),
		strings.Join(sorted(p.Exclude), ","),
		strings.Join(sorted(p.ExcludeTags), ","),
		strings.Join(sorted(p.Equipment), ","),
		strings.Join(sorted(p.Slots), ","),
		p.StartDate,
		strings.Join(sorted(p.ExcludeRecipes), ","))
	fmt.Fprintf(h, "|%v|%s|%s|%s", members, strings.Join(sorted(p.Wants), ","), strings.Join(sorted(p.Favorites), ","), strings.Join(sorted(p.Have), ","))
	fmt.Fprintf(h, "|%s|%s|%s|%v", strings.Join(sorted(p.Liked), ","), strings.Join(sorted(p.Meh), ","), strings.Join(sorted(p.CollectionIDs), ","), p.Compact)
	if p.BuyPantry || len(p.DinnerPrefs) != 0 {
		fmt.Fprintf(h, "|dinners:%v|pantry:%t", p.DinnerPrefs, p.BuyPantry)
	}
	if energy {
		for i, m := range p.Members {
			if m.KcalTarget > 0 {
				fmt.Fprintf(h, "|kcal:%d:%v", i, m.KcalTarget)
			}
		}
		for i, k := range p.Kids {
			if p.eerFactor(k) > 0 {
				fmt.Fprintf(h, "|eer:%d:%d", i, k.EER)
			}
		}
	}
	return int64(h.Sum64() & math.MaxInt64)
}

func sorted(s []string) []string {
	out := slices.Clone(s)
	sort.Strings(out)
	return out
}

// Normalize приводит параметры к допустимым значениям.
func (c *Catalog) Normalize(p Params) Params {
	if _, ok := i18n.Valid(p.Lang); !ok {
		p.Lang = string(i18n.RU)
	}
	if _, ok := countryBy[p.Country]; !ok {
		p.Country = "RU"
	}
	if p.Country != "RU" {
		p.Region = ""
	} else if pb := c.PriceBook(); pb != nil {
		if _, ok := pb.RegionBy[p.Region]; !ok {
			p.Region = "643"
		}
	}
	if st, ok := c.Stores[p.Store]; !ok || st.Country != p.Country || (len(st.Regions) > 0 && !slices.Contains(st.Regions, p.Region)) {
		p.Store = ""
		if list := c.StoresOf(p.Country); len(list) > 0 {
			p.Store = list[0].Code
		}
	}
	// без взрослых можно, только если есть дети: «меню только для ребёнка»
	if p.Adults < 0 || (p.Adults < 1 && len(p.Kids) == 0) {
		p.Adults = 1
	}
	if p.Adults > 8 {
		p.Adults = 8
	}
	if len(p.Kids) > 8 {
		p.Kids = p.Kids[:8]
	}
	for i := range p.Kids {
		k := &p.Kids[i]
		*k = k.normalized()
		k.Diary = nil // история дневника живёт в семье и черновике, плану она не нужна
	}
	if !slices.Contains(Goals, p.Goal) {
		p.Goal = "none"
	}
	if !(p.KcalTarget >= 0 && p.KcalTarget <= 6000) {
		p.KcalTarget = 0
	}
	if p.KcalTarget > 0 && p.KcalTarget < 1000 {
		p.KcalTarget = 1000
	}
	if p.BudgetMode != "week" {
		p.BudgetMode = "perPersonDay"
	}
	if p.Prep != PrepOne && p.Prep != PrepTwo {
		p.Prep = PrepNone
	}
	if p.BudgetValue < 0 || p.BudgetValue > 1_000_000 {
		p.BudgetValue = 0
	}
	if p.Country == "JP" {
		p.BudgetValue = math.Round(p.BudgetValue)
	}
	slots := make([]string, 0, 4)
	for _, s := range SlotOrder {
		if slices.Contains(p.Slots, s) {
			slots = append(slots, s)
		}
	}
	if len(slots) == 0 {
		slots = []string{"breakfast", "lunch", "dinner"}
	}
	p.Slots = slots
	if len(p.Equipment) == 0 {
		p.Equipment = []string{"stove"}
	}
	p = normalizeMembers(p)
	if p.Adults == 0 {
		p.Prep = PrepNone // меню только для детей: ребёнку готовят каждый день, заготовок на неделю нет
	}
	wants := []string{}
	for _, id := range p.Wants {
		if _, ok := c.Ingredients[id]; ok && !slices.Contains(wants, id) && len(wants) < 10 {
			wants = append(wants, id)
		}
	}
	p.Wants = wants
	have := []string{}
	for _, id := range p.Have {
		if _, ok := c.Ingredients[id]; ok && !slices.Contains(have, id) && len(have) < 40 {
			have = append(have, id)
		}
	}
	p.Have = have
	if p.StartDate == "" {
		p.StartDate = nextMonday(time.Now()).Format("2006-01-02")
	} else if t, err := time.Parse("2006-01-02", p.StartDate); err != nil {
		p.StartDate = nextMonday(time.Now()).Format("2006-01-02")
	} else {
		p.StartDate = t.Format("2006-01-02")
	}
	// возраст растёт сам: «8 мес» в октябре — в плане на декабрь уже 10
	if start, err := time.Parse("2006-01-02", p.StartDate); err == nil {
		for i := range p.Kids {
			before := p.Kids[i].AgeMonths
			p.Kids[i].grow(start)
			if p.Kids[i].AgeMonths != before {
				p.Kids[i] = p.Kids[i].normalized()
			}
		}
	}
	if p.Allergens == nil {
		p.Allergens = []string{}
	}
	if p.Exclude == nil {
		p.Exclude = []string{}
	}
	if p.ExcludeTags == nil {
		p.ExcludeTags = []string{}
	}
	if p.Kids == nil {
		p.Kids = []Child{}
	}
	p.DinnerPrefs = normalizeDinnerPrefs(p)
	if p.TasteMemory != nil || (p.taste == nil && len(p.Favorites) > 0) {
		p.taste = c.compileTaste(p.TasteMemory, p.Favorites)
		p.TasteMemory = nil
	}
	return p
}

// NextMonday — ближайший понедельник (сегодня, если понедельник).
func NextMonday(t time.Time) time.Time { return nextMonday(t) }

func nextMonday(t time.Time) time.Time {
	t = time.Date(t.Year(), t.Month(), t.Day(), 0, 0, 0, 0, t.Location())
	wd := int(t.Weekday()) // Sunday = 0
	if wd == 1 {
		return t
	}
	delta := (8 - wd) % 7
	if delta == 0 {
		delta = 7
	}
	return t.AddDate(0, 0, delta)
}

// Portions — сколько взрослых порций готовим с учётом детей за общим столом.
func Portions(p Params) float64 {
	v := float64(p.Adults)
	for _, k := range p.Kids {
		if factor := p.eerFactor(k); factor > 0 {
			v += k.portionFactor(factor)
		} else {
			v += k.PortionFactor()
		}
	}
	return math.Round(v*100) / 100
}

func hasEquipment(have []string, need string) bool {
	if slices.Contains(have, need) {
		return true
	}
	for _, alt := range EquipmentAlternatives[need] {
		if slices.Contains(have, alt) {
			return true
		}
	}
	return false
}

// effective — параметры с учётом детских ограничений (жёстко, как просили).
type effective struct {
	Params
	adultCocktail bool
	bar           bool
	kidExclude    []string
	kidTags       []string
	kidAllergens  []string // аллергии детей, которые едят с общего стола
	momExclude    []string // беременность и кормление грудью: печень, сыры с плесенью, тунец, алкоголь…
	momRaw        bool     // без сырого мяса и рыбы (тег raw)
	storeLevel    int      // ассортимент выбранного магазина; без магазина — всё доступно
}

func (c *Catalog) effective(p Params) effective {
	e := effective{Params: p, storeLevel: 3}
	e.kidExclude, e.kidTags, _ = kidsRestrictions(p.Kids)
	for _, k := range p.Kids {
		if k.eatsShared() {
			e.kidAllergens = append(e.kidAllergens, k.Allergens...)
			e.kidExclude = append(e.kidExclude, k.Avoid...)
		}
	}
	for _, m := range p.Members {
		switch {
		case strings.HasPrefix(m.Mom, "pregnant"):
			e.momExclude, e.momRaw = append(e.momExclude, momExclude...), true
		case m.Mom == "nursing":
			e.momExclude, e.momRaw = append(e.momExclude, nursingExclude...), true
		}
	}
	if st, ok := c.Stores[p.Store]; ok {
		e.storeLevel = StoreLevel(st.Kind)
	}
	return e
}

// allowed — проходит ли рецепт фильтры пользователя.
func (c *Catalog) allowed(r Recipe, e effective) bool {
	if r.Hidden || (slices.Contains(r.Tags, "bar") && !e.bar) || (slices.Contains(r.Tags, "alcohol") && !e.adultCocktail) {
		return false
	}
	for _, eq := range r.Equipment {
		if !hasEquipment(e.Equipment, eq) {
			return false
		}
	}
	if slices.Contains(e.ExcludeRecipes, r.ID) {
		return false
	}
	for _, t := range r.Tags {
		if slices.Contains(e.ExcludeTags, t) || slices.Contains(e.kidTags, t) || (e.momRaw && t == "raw") {
			return false
		}
	}
	for _, ri := range r.Ingredients {
		if slices.Contains(e.Exclude, ri.IngredientID) || slices.Contains(e.kidExclude, ri.IngredientID) || slices.Contains(e.momExclude, ri.IngredientID) {
			return false
		}
		ing, ok := c.Ingredients[ri.IngredientID]
		if !ok {
			return false
		}
		if TierLevel(ing.Tier, e.Country) > e.storeLevel && !slices.Contains(e.Have, ri.IngredientID) {
			return false // в «Пятёрочке» утки нет: не предлагать, пока не выбран магазин побольше
		}
		for _, a := range ing.Allergens {
			if slices.Contains(e.Allergens, a) || slices.Contains(e.kidAllergens, a) {
				return false
			}
		}
	}
	return true
}

// Allowed — публичная версия для тестов и API.
func (c *Catalog) Allowed(r Recipe, p Params) bool { return c.allowed(r, c.effective(p)) }

// NutritionFor возвращает КБЖУ указанного количества продукта.
// Для штучных продуктов справочные значения даны на штуку, для остальных на 100 г или мл.
func (ing Ingredient) NutritionFor(amount float64) (kcal, prot, fat, carb float64) {
	if ing.Unit != "pcs" {
		amount /= 100
	}
	return ing.Kcal * amount, ing.Protein * amount, ing.Fat * amount, ing.Carb * amount
}

// Nutrition — КБЖУ на одну порцию.
func (c *Catalog) Nutrition(r Recipe) (kcal, prot, fat, carb float64) {
	for _, ri := range r.Ingredients {
		k, p, f, b := c.Ingredients[ri.IngredientID].NutritionFor(ri.Amount)
		kcal += k
		prot += p
		fat += f
		carb += b
	}
	return
}

// costPerPortion — стоимость порции без «домашних» продуктов, по ценнику плана.
func (c *Catalog) costPerPortion(r Recipe, pr pricer) float64 {
	var sum float64
	for _, ri := range r.Ingredients {
		ing := c.Ingredients[ri.IngredientID]
		if pr.atHome(ing) && !JarBulk(r, ri) {
			continue
		}
		sum += ri.Amount * pr.unitPrice(ing)
	}
	return sum
}

// JarBulk — кладовой продукт, который уходит в банку заметной долей упаковки: сахар в варенье, уксус и масло
// в салатах. Его специально покупают под заготовки, поэтому в цену банки он входит; соль и специи — нет.
func JarBulk(r Recipe, ri RecipeIngredient) bool { return r.IsJar() && ri.Amount >= 30 }

func mainIngredient(r Recipe) string {
	if len(r.Ingredients) == 0 {
		return ""
	}
	return r.Ingredients[0].IngredientID
}

type scored struct {
	scale   float64
	r       Recipe
	score   float64
	reused  []string
	over    float64 // насколько дороже цели (доля)
	kcal    float64
	wanted  string // продукт из «хочется», за который дан бонус
	fav     bool
	compact bool // почти из тех же продуктов, что уже в списке (режим «меньше разных продуктов»)
}

// targets — цели ячейки: деньги и калории на порцию.
type targets struct {
	cuisines     dinnerMask
	taste        mealTaste
	repair       *savingLimit
	portionLimit float64
	lastMeal     bool
	variety      bool
	picks        map[string]bool
	shared       map[string]bool
	batch        bool    // можно ли сегодня сварить обед на два дня
	packWeight   float64 // насколько важна доплата за упаковки
	cost         float64
	kcal         float64
	goal         string
	economy      bool // бюджет на уровне «экономно»: дешевле — лучше
	premium      bool // бюджет на уровне «премиум»: дорогие блюда получают бонус
	wants        []string
	favs         []string
	have         []string // что есть дома: блюда с этими продуктами ставим раньше, пока запас не израсходован
	liked        []string // «понравилось» после ужина
	coll         []string // рецепты коллекции, из которой собираем неделю
	meh          []string // «не зашло» один раз: штраф, но не запрет
	compact      bool     // «меньше разных продуктов»: блюда из уже выбранных продуктов, новые позиции — штраф
}

// budgetMode — режим по бюджету на человека в день относительно пресетов страны.
func budgetMode(perDay float64, cy Country) (economy, premium bool) {
	return perDay <= cy.Presets[0]*1.1, perDay >= cy.Presets[3]*0.9
}

func specialDish(r Recipe) bool {
	return slices.Contains(r.Tags, "festive") || slices.Contains(r.Tags, "filling") || slices.Contains(r.Tags, "side") || slices.Contains(r.Tags, "sauce")
}

// pick выбирает лучший рецепт для ячейки.
func (c *Catalog) pick(pool []Recipe, day int, slot string, portions float64, pr pricer,
	tg targets, used map[string]int, dayMains map[int][]string, ct *cart, rng *rand.Rand) (scored, bool) {

	weekday := day < 5
	// Для нереалистично маленькой суммы штраф за новую пачку иначе
	// одинаково максимален и для крупы, и для дорогого мяса. Сама цель
	// на чеке и в объяснениях остаётся той, что ввёл человек.
	costScale := max(tg.cost, .7*pr.country.Presets[0]*slotShare[slot])
	best := scored{score: math.Inf(1)}
	found := false
	for _, r := range pool {
		s := scored{r: r}
		// Подходящая кухня влияет на место в списке уже разрешённых
		// кандидатов. Страна и регион не дают двойной бонус.
		if tg.cuisines != 0 && tg.cuisines&dinnerBits(RecipeCuisines(r)) != 0 {
			s.score -= 1.8
		}
		if tg.variety {
			s.score += varietyPenalty(r, day, dayMains)
		}
		if tg.repair != nil && (used[r.ID] > 1 || (used[r.ID] > 0 && !tg.repair.repeat) || NeedsSide(r) || repeatPenalty(r, day, dayMains) >= 6) {
			continue
		}
		// повтор блюда на неделе — почти запрет
		if n := used[r.ID]; n > 0 {
			s.score += 6 * float64(n)
			if tg.repair != nil && tg.repair.repeat {
				s.score -= 4
			}
		}
		// «хочется на неделе»: блюдо с таким продуктом получает бонус, пока продукт не подан дважды;
		// человек попросил его сам, так что перерасход по бюджету прощается наполовину
		for _, ri := range r.Ingredients {
			if slices.Contains(tg.wants, ri.IngredientID) && ct.wanted[ri.IngredientID] < 2 {
				s.score -= 2.0
				if ct.wanted[ri.IngredientID] == 0 {
					s.score -= 3
				}
				s.wanted = ri.IngredientID
				break
			}
		}
		// «есть дома»: пока домашний запас не расписан, блюдо с ним получает бонус; скоропортящееся — больше,
		// его надо использовать первым
		for _, ri := range r.Ingredients {
			if ing, ok := c.Ingredients[ri.IngredientID]; ok && ct.homeLeft(ing, tg.have) > 0 {
				if ing.Perishable {
					s.score -= 1.2
				} else {
					s.score -= 0.7
				}
				break
			}
		}
		kcal, protein, _, _ := c.Nutrition(r)
		s.scale = 1
		batch := tg.batch && r.Batch && !tg.picks[r.ID]
		if tg.portionLimit > 1 && !batch && !tg.picks[r.ID] {
			s.scale = c.portionScale(r, kcal, tg.kcal, tg.portionLimit, portions)
			// При большой цели сравниваем блюда по доле доступного
			// увеличения, иначе маленькие порции выигрывают за счёт цены.
			s.score += 1.3 * (s.scale - 1) * .35 / (tg.portionLimit - 1)
		}
		cost := c.costPerPortion(r, pr) * s.scale
		if tg.cost > 0 {
			// При заведомо недостаточном бюджете цена не должна
			// вытеснить все остальные критерии.
			over := min(1.5, (cost-tg.cost)/costScale)
			s.over = (cost - tg.cost) / tg.cost
			if over > 0 && s.wanted != "" {
				s.score += 1.5 * math.Pow(over, 1.4)
			} else if over > 0 {
				s.score += 3 * math.Pow(over, 1.4)
			} else if tg.economy {
				s.score += 0.3 * over // экономный режим: дешевле — лучше
			} else if tg.premium && over < -0.4 {
				s.score += 1.5 * (-over - 0.4) // щедрый бюджет: сильно дешевле цели — тоже мимо
			}
		}
		// «премиум»: при щедром бюджете дорогие блюда идут чаще, при обычном — реже
		if slices.Contains(r.Tags, "premium") {
			if tg.premium {
				s.score -= 1.0
			} else {
				s.score += 0.4
			}
		}
		// Неподходящие блюда уже отсеяли до prepPool. Конкретный выбор
		// пользователя может вернуть в пул и праздничное блюдо.
		if penalty := everydayPenalty(r); penalty < everydayUnsuitable {
			s.score += penalty
		}
		// своё блюдо: человек его добавил сам, значит хочет видеть в неделе
		if r.Own && used[r.ID] == 0 {
			s.score -= 5.0
		}
		// избранное: заметный, но не решающий бонус — неделя не должна состоять из одного любимого
		if slices.Contains(tg.favs, r.ID) {
			s.score -= 0.9
			s.fav = true
		}
		// неделя из коллекции: её рецепты идут первыми, остальное добирается по правилам
		if slices.Contains(tg.coll, r.ID) {
			s.score -= 2.5
		}
		// Такой же вес, как у подборки. Сохраняем пересчёт порций, заготовки
		// и возможность заменить дорогое блюдо при оптимизации покупок.
		if tg.shared[r.ID] && used[r.ID] == 0 {
			s.score -= 2.5
		}
		// ответы после ужина: семья сказала сама, без анкет
		liked, meh := slices.Contains(tg.liked, r.ID), slices.Contains(tg.meh, r.ID)
		if liked {
			s.score -= 0.6
		}
		if meh {
			s.score += 1.5
		}
		// Одну и ту же отметку в кабинете и на устройстве учитываем один раз.
		// Прямая оценка важнее предположения по заменам или кухне.
		if tg.taste.recipes != nil && !s.fav && !liked && !meh {
			s.score -= tg.taste.bonus(r)
		}

		// калории под цель; блюдо без гарнира оцениваем вместе с типичным гарниром
		if slot == "breakfast" && kcal > 0 && protein*4 < .1*kcal {
			s.score += 1.2
		}
		// В основных приёмах при прочих равных выбираем полноценное блюдо.
		if (slot == "lunch" || slot == "dinner") && kcal > 0 && protein*4 < .12*kcal {
			s.score += .8
		}
		kcal *= s.scale
		if NeedsSide(r) {
			kcal += sideKcalTypical
		}
		if tg.repair != nil && math.Abs(math.Round(kcal)-tg.repair.ideal) > tg.repair.tolerance {
			continue
		}
		s.kcal = kcal
		if tg.kcal > 0 {
			// Цель уже учитывает выбранный режим. Недобор и перебор
			// одинаково нежелательны, даже при снижении веса.
			dev := math.Abs(kcal-tg.kcal) / tg.kcal
			s.score += 3*dev + 12*dev*dev
			if tg.portionLimit > normalPortionLimit {
				s.score += 9 * max(0, dev-.025)
				if tg.lastMeal {
					// Позже восполнить остаток уже не получится.
					s.score += 20 * dev
				}
			}
		}
		// теги под цель
		switch tg.goal {
		case "lose", "healthy":
			if slices.Contains(r.Tags, "pp") {
				s.score -= 0.35
			}
			if slices.Contains(r.Tags, "heavy") {
				s.score += 0.5
			}
			if slices.Contains(r.Tags, "sweet") {
				if tg.goal == "lose" {
					s.score += 0.4
				} else {
					s.score += 0.15
				}
			}
		case "gain":
			if slices.Contains(r.Tags, "protein") || slices.Contains(r.Tags, "hearty") {
				s.score -= 0.3
			}
		}
		// разнообразие по главному ингредиенту
		s.score += repeatPenalty(r, day, dayMains)
		main := mainIngredient(r)
		if slices.Contains(dayMains[day], main) {
			s.score += 2.8
		}
		if day > 0 && slices.Contains(dayMains[day-1], main) {
			s.score += 1.4
		}
		if day > 1 && slices.Contains(dayMains[day-2], main) {
			s.score += 0.3
		}
		// Разные варианты одного и того же блюда не должны занимать
		// половину недели. Считаем повторы основы и в днях с остатками.
		same := 0
		for d := 0; d < 7; d++ {
			if d != day && slices.Contains(dayMains[d], main) {
				same++
			}
		}
		if same >= 2 {
			s.score += .55 * float64(same-1)
		}
		// доедание: уже купленное с остатком — бонус; новая скоропортящаяся упаковка ради малой доли — штраф
		var reuse, add float64
		servings := portions
		if batch {
			servings *= 2
		}
		for _, ri := range r.Ingredients {
			ing := c.Ingredients[ri.IngredientID]
			if pr.atHome(ing) {
				continue
			}
			needNow := ri.Amount * (servings * s.scale)
			if tg.packWeight > 0 {
				add += addedCost(pr, ing, ct.need[ing.ID], needNow, tg.have)
			}
			left := ct.leftover(ing)
			if left > 0 && left >= needNow*0.8 {
				b := 0.2
				if ing.Perishable {
					b = 0.35
				}
				if left >= needNow*3 {
					b += 0.15 // кочан капусты или тыква куском: остаток большой, доедать его важнее
				}
				reuse -= b
				s.reused = append(s.reused, ing.ID)
			} else if ct.need[ing.ID] == 0 && ing.Perishable && !ing.Loose && needNow < 0.4*ing.Pack {
				reuse += 0.25
			}
		}
		if tg.repair != nil && add >= tg.repair.removable {
			continue
		}
		s.score += math.Max(-1.2, math.Min(1.0, reuse))
		if tg.packWeight > 0 && servings > 0 && costScale > 0 {
			// Дорого открывать новую пачку ради пары ложек. Ограничиваем
			// штраф, чтобы при очень маленьком бюджете не терять приёмы пищи.
			extra := add / (servings * costScale)
			weight := tg.packWeight
			if s.wanted != "" || r.Own {
				weight *= .4
			}
			s.score += weight * min(4, .45*extra+.5*max(0, extra-1))
		}
		// «меньше разных продуктов»: каждый новый продукт в списке — минус, каждый уже лежащий в корзине — плюс;
		// специи и масло не считаются, они и так дома
		if tg.compact {
			newOnes, known := 0, 0
			for _, ri := range r.Ingredients {
				ing, ok := c.Ingredients[ri.IngredientID]
				if !ok || pr.atHome(ing) {
					continue
				}
				if ct.need[ing.ID] > 0 {
					known++
				} else {
					newOnes++
				}
			}
			s.score += 0.3*float64(newOnes) - 0.2*float64(known)
			s.compact = known >= 2 && newOnes <= 1
		}
		// время
		if weekday && slot == "dinner" && r.TimeMin > 45 {
			s.score += 0.4
		}
		if slot == "breakfast" && r.TimeMin > 20 {
			s.score += 0.3
		}
		if weekday && slot == "lunch" && r.TimeMin > 75 {
			s.score += 0.3
		}
		// детерминированный «шум», чтобы неделя не была одинаковой у всех
		s.score += rng.Float64() * 0.75
		if s.score < best.score {
			best = s
			found = true
		}
	}
	return best, found
}

// whyCode — из чего собирается подпись «почему выбрано».
func whyCode(s scored, tg targets) WhyCode {
	wc := WhyCode{Batch: s.r.Batch, Wanted: s.wanted, Favorite: s.fav, Compact: s.compact}
	if len(s.reused) > 0 {
		wc.Reused = s.reused
		if len(wc.Reused) > 2 {
			wc.Reused = wc.Reused[:2]
		}
	}
	if tg.cost > 0 {
		switch {
		case s.over <= -0.25:
			wc.Cost = "cheaper"
		case s.over <= 0.15:
			wc.Cost = "inbudget"
		default:
			wc.Cost = "pricier"
		}
	}
	if tg.kcal > 0 && tg.goal != "none" {
		dev := (s.kcal - tg.kcal) / tg.kcal
		switch {
		case math.Abs(dev) <= 0.15:
			wc.Kcal = "kcalok"
		case dev < 0:
			wc.Kcal = "lighter"
		default:
			wc.Kcal = "denser"
		}
	}
	return wc
}

// renderWhy — подпись «почему» на языке.
func (c *Catalog) renderWhy(wc WhyCode, l i18n.Lang) string {
	if wc.Leftover {
		return i18n.T(l, "why.leftover")
	}
	parts := []string{}
	if wc.Compact {
		parts = append(parts, i18n.T(l, "why.compact"))
	}
	if len(wc.Reused) > 0 {
		short := make([]string, 0, len(wc.Reused))
		for _, id := range wc.Reused {
			short = append(short, shortName(c.Ingredients[id].LocalName(l)))
		}
		parts = append(parts, i18n.T(l, "why.eating", strings.ToLower(strings.Join(short, i18n.T(l, "why.and")))))
	}
	if wc.Cost != "" {
		parts = append(parts, i18n.T(l, "why."+wc.Cost))
	}
	if wc.Kcal != "" {
		parts = append(parts, i18n.T(l, "why."+wc.Kcal))
	}
	if wc.Batch {
		parts = append(parts, i18n.T(l, "why.batch"))
	}
	if wc.Wanted != "" {
		parts = append([]string{i18n.T(l, "why.wanted", strings.ToLower(shortName(c.Ingredients[wc.Wanted].LocalName(l))))}, parts...)
	}
	if wc.Favorite {
		parts = append([]string{i18n.T(l, "why.favorite")}, parts...)
	}
	return strings.Join(parts, " · ")
}

func (c *Catalog) why(s scored, tg targets, l i18n.Lang) (string, WhyCode) {
	wc := whyCode(s, tg)
	return c.renderWhy(wc, l), wc
}

// Localize пересобирает подписи плана на другом языке: названия блюд и продуктов, дни, группы,
// «почему», цель, источник цен. Числа не меняются.
func (c *Catalog) Localize(plan Plan, l i18n.Lang) Plan {
	// подписи пересобираем всегда, даже если язык совпадает: в сохранённом плане могли остаться
	// старые названия (перевод рецепта поправили, или план собрали при ошибке фолбэка)
	plan.Lang = string(l)
	plan.Params.Lang = string(l)
	days := make([]Day, len(plan.Days))
	for i, d := range plan.Days {
		d.Label = DayLabel(l, d.Index)
		if plan.Occasion != nil {
			// у стола, набранного вручную, события нет и ID пустой — тогда название своё, не по ключу события
			key := "basket.title"
			if plan.Occasion.ID != "" {
				key = "occasion." + plan.Occasion.ID + ".title"
			}
			d.Label = i18n.T(l, key)
			plan.Occasion.Title = d.Label
			if i > 0 && plan.Occasion.ID == "newyear" && plan.Params.NewYear != nil {
				if date, err := time.Parse("2006-01-02", d.Date); err == nil && date.Day() <= 3 {
					d.Label = i18n.T(l, "feast.january.day", date.Day(), plan.Params.NewYear.January[date.Day()-1])
				}
			}
		}
		d.Dishes = slices.Clone(d.Dishes)
		for j := range d.Dishes {
			dish := &d.Dishes[j]
			dish.Title = c.RecipeByID[dish.RecipeID].LocalTitle(l)
			if dish.Side != nil {
				side := *dish.Side
				side.Title = c.RecipeByID[side.RecipeID].LocalTitle(l)
				dish.Side = &side
			}
			dish.Why = c.renderWhy(dish.WhyCode, l)
			if dish.Course != "" {
				dish.Why = i18n.T(l, "course."+dish.Course)
			}
		}
		days[i] = d
	}
	plan.Days = days
	menus := make([]KidMenu, len(plan.KidsMenus))
	for i, km := range plan.KidsMenus {
		if km.Child < len(plan.Params.Kids) {
			km.AgeLabel = plan.Params.Kids[km.Child].AgeLabel(l)
		}
		km.Days = slices.Clone(km.Days)
		for j := range km.Days {
			km.Days[j].Label = DayLabel(l, km.Days[j].Index)
			km.Days[j].Dishes = slices.Clone(km.Days[j].Dishes)
			for k := range km.Days[j].Dishes {
				km.Days[j].Dishes[k].Title = c.kidDishTitle(km.Days[j].Dishes[k], l)
			}
		}
		puree := false
		for _, x := range i18n.Langs {
			if km.Note == i18n.T(x, "kidmenu.note.puree") {
				puree = true
			}
		}
		if puree {
			km.Note = i18n.T(l, "kidmenu.note.puree")
		} else if km.Note != "" {
			km.Note = i18n.T(l, "kidmenu.note.general")
		}
		menus[i] = km
	}
	plan.KidsMenus = menus
	plan.Goal.Label = GoalLabel(l, plan.Goal.Level)
	// Список покупок, предупреждения и источник цен проще пересчитать: числа те же, подписи новые.
	plan.Shopping = nil // не заменяем подписи и ссылки на блюда в исходном плане
	c.finish(&plan)
	if plan.Occasion != nil {
		plan.Warnings = occasionWarnings(plan, l)
	} else {
		plan.Warnings = c.warnings(plan.Params, l, nil)
	}
	return plan
}

// Build собирает неделю.
func (c *Catalog) Build(p Params) Plan {
	p = c.Normalize(p)
	seed := Seed(p)
	return c.build(p, seed, 0, nil)
}

func (c *Catalog) budget(p Params, portions float64) Budget {
	cy := CountryOf(p.Country)
	b := Budget{Mode: p.BudgetMode, Value: p.BudgetValue}
	switch {
	case portions <= 0: // меню только для детей, которые едят отдельно: общего стола нет
		b.TargetWeek = p.BudgetValue
	case p.BudgetMode == "week" && p.BudgetValue > 0:
		b.TargetWeek = p.BudgetValue
		b.PerDay = cy.RoundMoney(p.BudgetValue / (portions * 7))
	case p.BudgetValue > 0:
		b.PerDay = p.BudgetValue
		b.TargetWeek = cy.RoundMoney(p.BudgetValue * portions * 7)
	default:
		b.PerDay = cy.Default
		b.TargetWeek = cy.RoundMoney(cy.Default * portions * 7)
	}
	return b
}

func goalOf(p Params) Goal {
	g := Goal{Level: p.Goal, Label: GoalLabel(i18n.Lang(p.Lang), p.Goal), KcalTarget: p.KcalTarget}
	if g.KcalTarget == 0 {
		_, g.KcalTarget = adultEnergy(p)
	}
	if g.KcalTarget == 0 {
		g.KcalTarget = GoalKcal[p.Goal]
	}
	return g
}

func (c *Catalog) pricerFor(p Params) pricer {
	idx := c.Stores[p.Store].PriceIndex
	if idx <= 0 {
		idx = 1
	}
	return pricer{pb: c.PriceBook(), local: c.LocalPrices(p.Country), store: c.StorePrices(p.Store), region: p.Region, idx: idx, country: CountryOf(p.Country), lang: i18n.Lang(p.Lang), buyPantry: p.BuyPantry}
}

func (c *Catalog) build(p Params, seed int64, swaps int, picks map[string]bool) Plan {
	weight := 0.0
	if p.BudgetValue > 0 {
		weight = 1
	}
	plan := c.buildWeek(p, seed, swaps, picks, weight)
	// У очень тесного бюджета проверяем ещё один состав корзины.
	// Даты, лимит, калории и ответы анкеты сохраняются.
	if weight > 0 && plan.Totals.Cost > plan.Budget.TargetWeek && plan.Portions > 0 && len(picks) == 0 {
		weight = 1.9
		if weeklyPortionLimit(p) > normalPortionLimit {
			weight = 3
		}
		other := c.buildWeek(p, seed, swaps, picks, weight)
		if preferCheaperWeek(plan, other) {
			if weeklyPortionLimit(p) > normalPortionLimit {
				c.spaceRepeats(&other)
			}
			return other
		}
	} else if plan.Portions > 0 && len(picks) == 0 && c.needsVariety(plan) {
		// Не больше двух проходов. Альтернативный вариант должен выдержать
		// те же ограничения и пройти сравнение цены, порций и повторов.
		p.variety = true
		other := c.buildWeek(p, seed, swaps, picks, weight)
		other.Params.variety = false
		if c.preferVariety(plan, other) {
			return other
		}
	}
	return plan
}

func (c *Catalog) buildWeek(p Params, seed int64, swaps int, picks map[string]bool, packWeight float64) Plan {
	rng := rand.New(rand.NewSource(seed + int64(swaps)*7919))
	e := c.effective(p)
	store := c.Stores[p.Store]
	pr := c.pricerFor(p)
	portions := Portions(p)
	perSlot := slotPortions(p)
	budget := c.budget(p, portions)
	goal := goalOf(p)

	// общий стол: нет взрослых и детей с общего стола — блюд для семьи нет, только детские меню
	// если все едят вне дома, у этого приёма нет порций и покупок
	famSlots := p.Slots
	if portions <= 0 {
		famSlots = nil
	} else {
		famSlots = slices.DeleteFunc(slices.Clone(p.Slots), func(s string) bool { return perSlot[s] <= 0 })
	}
	var shareSum float64
	for _, s := range famSlots {
		shareSum += slotShare[s]
	}

	lang := i18n.Lang(p.Lang)
	pools := map[string][]Recipe{}
	for _, s := range famSlots {
		for _, r := range c.Recipes {
			if r.Slot == s && c.allowed(r, e) && weeklyCandidate(r, p, picks) {
				pools[s] = append(pools[s], r)
			}
		}
	}
	dinners := weeklyDinners(p, pools["dinner"])
	warnings := c.warnings(p, lang, picks)

	start, _ := time.Parse("2006-01-02", p.StartDate)
	days := make([]Day, 7)
	for d := range days {
		days[d] = Day{Index: d, Date: start.AddDate(0, 0, d).Format("2006-01-02"), Label: DayLabel(lang, d), Dishes: []Dish{}}
	}

	used := map[string]int{}
	dayMains := map[int][]string{}
	ct := &cart{need: map[string]float64{}, wanted: map[string]int{}}
	leftover := map[int]map[string]Dish{}
	daily := weeklyEnergy(p, goal)

	for d := 0; d < 7; d++ {
		slots := slices.DeleteFunc(slices.Clone(famSlots), func(s string) bool { return dayPortions(p, perSlot, d, s) <= 0 })
		for _, slot := range slots {
			if dish, ok := leftover[d][slot]; ok {
				days[d].Dishes = append(days[d].Dishes, dish)
				continue
			}
			pool := prepPool(p.Prep, dinners.candidates(pools[slot], d, slot), d)
			pool = preferredPool(pool, picks, used)
			if len(pool) == 0 {
				continue
			}
			tg := targets{cost: budget.PerDay * slotShare[slot] / shareSum, kcal: energyTarget(days[d], slot, slots, daily), goal: goal.Level, have: p.Have, packWeight: packWeight}
			tg.economy, tg.premium = budgetMode(budget.PerDay, CountryOf(p.Country))
			tg.portionLimit = weeklyPortionLimit(p)
			tg.cuisines = mealCuisines(p, d, slot)
			tg.taste = p.mealTaste(d, slot)
			// В экономном варианте можно перенести часть нагрузки с
			// дорогого обеда на завтрак. Цель дня при этом та же.
			if tg.portionLimit > normalPortionLimit && slices.Contains(slots, "breakfast") && slices.Contains(slots, "lunch") && slices.Contains(slots, "dinner") {
				if packWeight > 1 && slot == "breakfast" {
					tg.kcal *= 1.15
				}
				tg.lastMeal = slot == slots[len(slots)-1]
			}
			tg.variety = p.variety
			tg.picks = picks
			tg.shared = p.shared
			tg.wants = p.Wants
			tg.favs = p.Favorites
			tg.compact = p.Compact
			tg.liked, tg.meh = p.Liked, p.Meh
			tg.coll = p.CollectionIDs
			// батч только для обедов и только в чётные дни (пн, ср, пт): суп на два дня
			batchDay := slot == "lunch" && d%2 == 0 && d < 6
			// пятничный суп на субботу не варим, если в субботу едоков больше (ребёнок в будни в саду)
			if batchDay && dayPortions(p, perSlot, d+1, slot) != dayPortions(p, perSlot, d, slot) {
				batchDay = false
			}
			tg.batch = batchDay
			portionsHere := dayPortions(p, perSlot, d, slot)
			s, ok := c.pick(pool, d, slot, portionsHere, pr, tg, used, dayMains, ct, rng)
			if !ok {
				continue
			}
			r := s.r
			used[r.ID]++
			noteMeal(dayMains, d, r)
			dish := c.weeklyDish(s, slot, portionsHere, pr)
			dinners.mark(&dish, d, s.r)
			dish.Picked = picks[r.ID]
			if dish.Portions > 0 {
				portionsHere = dish.Portions
			} else if portionsHere != perSlot[slot] {
				dish.Portions = portionsHere
			}
			if pi, ok := prepAllowed(p.Prep, r, d); ok && p.Prep != PrepNone {
				dish.Prep = &pi
			}
			mult := 1.0
			if batchDay && r.Batch && !dish.Picked {
				dish.Batch = true
				mult = 2
				noteMeal(dayMains, d+1, r, true)
			}
			sc := s
			if !dish.Batch {
				sc.r.Batch = false
			}
			dish.Why, dish.WhyCode = c.why(sc, tg, lang)
			if s.wanted != "" {
				ct.wanted[s.wanted]++
			}
			if NeedsSide(r) && (slot == "lunch" || slot == "dinner") {
				if side, ok := c.pickSide(r, e, tg.kcal-dish.Kcal, sideRecent(days, d), nil, pr, rng); ok {
					c.attachSide(&dish, side, pr)
					for _, ri := range side.Ingredients {
						ct.need[ri.IngredientID] += ri.Amount * portionsHere * mult
					}
				}
			}
			if dish.Batch {
				leftover[d+1] = map[string]Dish{slot: asLeftover(dish, lang)}
			}
			days[d].Dishes = append(days[d].Dishes, dish)
			for _, ri := range r.Ingredients {
				ct.need[ri.IngredientID] += ri.Amount * portionsHere * mult
			}
		}
	}

	// Личные ориентиры меняют только общий стол. Оставляем прежний порядок
	// детских рецептов, прикорма и перекусов с собой.
	kidSeed := seed
	if len(p.Kids) > 0 && (slices.ContainsFunc(p.Members, func(m Member) bool { return m.KcalTarget > 0 }) ||
		slices.ContainsFunc(p.Kids, func(k Child) bool { return k.EER > 0 })) {
		kidSeed = profileSeed(p, false)
	}
	kidsMenus := []KidMenu{}
	for i, k := range p.Kids {
		switch k.Feeding {
		case FeedSeparate:
			kidsMenus = append(kidsMenus, c.buildKidMenu(i, k, p, pr, rand.New(rand.NewSource(kidSeed+int64(i)*101+int64(swaps)*7919))))
		case FeedMix, FeedJars:
			if k.AgeMonths >= 12 {
				km := c.buildKidMenu(i, k, p, pr, rand.New(rand.NewSource(kidSeed+int64(i)*101+int64(swaps)*7919)))
				kidsMenus = append(kidsMenus, km)
				break
			}
			fallthrough
		case FeedWeaning:
			al, ex := kidAvoid(k, p)
			kidsMenus = append(kidsMenus, KidMenu{Child: i, AgeLabel: k.AgeLabel(lang), Factor: 1, Days: []KidDay{},
				Weaning: c.buildWeaning(k, lang, al, ex), Note: i18n.T(lang, "weaning.note")})
		}
	}

	for i, k := range p.Kids {
		kidsMenus = c.addLunchbox(kidsMenus, i, k, p, pr, rand.New(rand.NewSource(kidSeed+int64(i)*131+int64(swaps)*7919)))
	}

	plan := Plan{
		Params:       p,
		Lang:         p.Lang,
		Country:      CountryOf(p.Country),
		Store:        store,
		Portions:     portions,
		SlotPortions: perSlot,
		Members:      memberViews(p, lang),
		Days:         days,
		KidsMenus:    kidsMenus,
		Seed:         seed,
		Swaps:        swaps,
		GeneratedAt:  time.Now().UTC().Format(time.RFC3339),
		Warnings:     warnings,
		Notes:        []string{},
		Budget:       budget,
		Goal:         goal,
	}
	need := c.finish(&plan)
	if budget.Value > 0 && plan.Totals.Cost > budget.TargetWeek && shareSum > 0 {
		c.saveOnPacks(&plan, pools, dinners, need, used, ct, pr, daily, shareSum, packWeight > 1, rng)
	}
	plan.Params.taste = nil
	return plan
}

// warnings — предупреждения о тесных фильтрах и детских ограничениях на языке.
func (c *Catalog) warnings(p Params, lang i18n.Lang, picks map[string]bool) []string {
	e := c.effective(p)
	warnings := []string{}
	perSlot := slotPortions(p)
	for _, s := range p.Slots {
		if perSlot[s] <= 0 {
			continue
		}
		n := 0
		for _, r := range c.Recipes {
			if r.Slot == s && c.allowed(r, e) && weeklyCandidate(r, p, picks) {
				n++
			}
		}
		if n == 0 {
			warnings = append(warnings, i18n.T(lang, "warn.none", strings.ToLower(SlotLabel(lang, s))))
		} else if n < 7 {
			warnings = append(warnings, i18n.T(lang, "warn.few", SlotLabel(lang, s), n))
		}
	}
	_, kidTags, minAge := kidsRestrictions(p.Kids)
	if minAge >= 0 && minAge < 36 {
		warnings = append(warnings, i18n.T(lang, "warn.kid3"))
	} else if len(kidTags) > 0 {
		warnings = append(warnings, i18n.T(lang, "warn.kid7"))
	}
	// соль и специи из общего блюда не убрать — порцию малышу откладывают до них
	if minAge >= 0 && minAge < 12 {
		warnings = append(warnings, i18n.T(lang, "warn.kid1.salt"))
	} else if minAge >= 0 && minAge < 36 {
		warnings = append(warnings, i18n.T(lang, "warn.kid3.salt"))
	}
	return warnings
}

func (c *Catalog) dish(r Recipe, slot string, pr pricer) Dish {
	k, prot, f, cb := c.Nutrition(r)
	return Dish{
		Slot:     slot,
		RecipeID: r.ID,
		Title:    r.LocalTitle(pr.lang),
		TimeMin:  r.TimeMin,
		Kcal:     math.Round(k),
		Protein:  math.Round(prot),
		Fat:      math.Round(f),
		Carb:     math.Round(cb),
		Cost:     pr.round(c.costPerPortion(r, pr)),
		Own:      r.Own,
	}
}

// finish пересчитывает итоги дней, список покупок, детские строки и источник цен. Вызывается после Build и Swap.
func (c *Catalog) finish(plan *Plan) map[string]float64 {
	p := plan.Params
	if plan.Occasion == nil {
		plan.KidFactors = p.kidFactors()
	}
	pr := c.pricerFor(p)
	lang := pr.lang
	plan.Store = plan.Store.Localized(lang)
	if plan.Occasion == nil {
		c.syncSkippedBatches(plan, lang)
	}
	c.kidNotes(plan, lang)
	need := map[string]float64{}
	// Для старых клиентов остаётся одно название на блюдо. В uses один
	// рецепт может встретиться в разные дни или в разных приёмах.
	type references struct {
		titles      []string
		uses        []ShopUse
		lastCooking int
	}
	refs := make(map[string]*references, len(plan.Days)*8)
	cooking := 0
	record := func(id string, use ShopUse, uniqueTitle bool) {
		ref := refs[id]
		if ref == nil {
			ref = &references{}
			refs[id] = ref
		}
		// В своём рецепте продукт может идти двумя строками, например
		// молоко в тесто и в начинку. Это по-прежнему одна готовка.
		if use.RecipeID != "" && ref.lastCooking == cooking {
			ref.uses[len(ref.uses)-1].Amount += use.Amount
			return
		}
		if !uniqueTitle || !slices.Contains(ref.titles, use.Title) {
			ref.titles = append(ref.titles, use.Title)
		}
		ref.uses = append(ref.uses, use)
		ref.lastCooking = cooking
	}
	addRecipe := func(r Recipe, use ShopUse) {
		cooking++
		use.Title, use.RecipeID, use.Image = r.LocalTitle(lang), r.ID, r.Image
		if use.Kid {
			use.Title = i18n.T(lang, "kid.tag", use.Title)
		}
		for _, ri := range r.Ingredients {
			use.Amount = ri.Amount * use.Portions
			need[ri.IngredientID] += use.Amount
			record(ri.IngredientID, use, true)
		}
	}
	var kcal, prot, fat, carb, usedCost float64
	cookMin := 0
	factors, _ := memberFactors(p)
	eatenDays := 0.0
	for _, d := range plan.Days {
		if !d.Skipped {
			eatenDays++
		}
	}
	if eatenDays == 0 {
		eatenDays = 1
	}
	for d := range plan.Days {
		day := &plan.Days[d]
		day.Kcal, day.Protein, day.Fat, day.Carb, day.Cost, day.CookMin = 0, 0, 0, 0, 0, 0
		day.PerMember = make([]float64, len(p.Members))
		if day.Skipped {
			continue
		}
		covers := 0
		if plan.Occasion != nil && plan.Occasion.ID == "newyear" {
			covers = plan.Occasion.Guests
			if d > 0 && p.NewYear != nil {
				date, err := time.Parse("2006-01-02", day.Date)
				if err == nil && date.Month() == time.January && date.Day() <= 3 {
					covers = p.NewYear.January[date.Day()-1]
				}
			}
		}
		for i := range day.Dishes {
			dish := &day.Dishes[i]
			if len(p.DinnerPrefs) > 0 && dish.Slot != "dinner" {
				tags := dinnerBits(RecipeCuisines(c.RecipeByID[dish.RecipeID]))
				dish.Cuisines = (tags & mealCuisines(p, d, dish.Slot)).styles()
			}
		}
		for _, dish := range day.Dishes {
			share := 1.0
			if covers > 0 && dish.Servings > 0 {
				share = float64(dish.Servings) / float64(covers)
			}
			day.Kcal += dish.Kcal * share
			day.Protein += dish.Protein * share
			day.Fat += dish.Fat * share
			day.Carb += dish.Carb * share
			day.Cost += dish.Cost * plan.portionsForDish(dish) / max(1, dish.PortionScale)
			for i, m := range p.Members {
				if m.eats(dish.Slot) {
					day.PerMember[i] += math.Round(dish.Kcal * factors[i] * share)
				}
			}
			if dish.Leftover {
				continue
			}
			day.CookMin += dish.TimeMin
			use := ShopUse{Day: &d, Slot: dish.Slot, Portions: plan.portionsForDish(dish), Batch: dish.Batch}
			if dish.Batch {
				use.Portions *= 2
			}
			addRecipe(c.RecipeByID[dish.RecipeID], use)
			if dish.Side != nil {
				if sr, ok := c.RecipeByID[dish.Side.RecipeID]; ok {
					use.Side = true
					addRecipe(sr, use)
				}
			}
		}
		if d == 0 {
			for _, item := range c.NewYearTableExtras(plan) {
				id := item.IngredientID
				need[id] += item.Amount
				record(id, ShopUse{Title: i18n.T(lang, "feast.extras"), Amount: item.Amount, Day: &d}, false)
				day.Cost += item.Amount * pr.unitPrice(c.Ingredients[id])
			}
		}
		day.Cost = pr.round(day.Cost)
		usedCost += day.Cost
		kcal += day.Kcal
		prot += day.Protein
		fat += day.Fat
		carb += day.Carb
		cookMin += day.CookMin
	}

	// Детские меню: продукты идут в общий список, стоимость — отдельной строкой и в «съедите за неделю».
	var kidsMenuCost float64
	kidDay := func(index int) *int {
		if index < 0 || index >= len(plan.Days) {
			return nil
		}
		return &index
	}
	for _, km := range plan.KidsMenus {
		if km.Weaning != nil {
			tag := i18n.T(lang, "weaning.tag")
			weekly := weaningNeed(km.Weaning, func(day int, id string, amount float64) {
				record(id, ShopUse{Title: tag, Amount: amount, Day: kidDay(day), Kid: true}, true)
			})
			for id, v := range weekly {
				need[id] += v
			}
		}
		for _, d := range km.Days {
			day := kidDay(d.Index)
			for _, dish := range d.Dishes {
				if dish.Kind == KidBedtime { // кефир перед сном малышу 1–3 лет
					need["kefir"] += bedtimeKefirMl
					record("kefir", ShopUse{Title: i18n.T(lang, "kid.bedtime.tag"), Amount: bedtimeKefirMl, Day: day, Slot: dish.Slot, Kid: true}, true)
					continue
				}
				r, ok := c.RecipeByID[dish.RecipeID]
				if !ok {
					continue
				}
				kidsMenuCost += dish.Cost
				f := km.Factor
				if dish.Factor > 0 {
					f = dish.Factor
				}
				addRecipe(r, ShopUse{Day: day, Slot: dish.Slot, Portions: f, Kid: true})
			}
		}
	}
	usedCost += kidsMenuCost

	groups := map[string]*ShopGroup{}
	var total, pantryTotal, rosstatCost, storeCost, pricedCost, babyTotal, homeSaved float64
	items := 0
	add := func(item ShopItem, pantry bool) {
		g, ok := groups[item.Category]
		if !ok {
			g = &ShopGroup{Category: item.Category, Label: CategoryLabel(lang, item.Category)}
			groups[item.Category] = g
		}
		g.Items = append(g.Items, item)
		if pantry {
			pantryTotal += item.Cost
		} else {
			g.Cost += item.Cost
			total += item.Cost
			pricedCost += item.Cost
			if item.Rosstat {
				rosstatCost += item.Cost
			}
			if item.Store {
				storeCost += item.Cost
			}
		}
		items++
	}
	for id, n := range need {
		ing := c.Ingredients[id]
		packPrice, fromRosstat := pr.packPrice(ing)
		_, fromStore := pr.storeItem(ing)
		item := ShopItem{
			IngredientID: id, Name: ing.LocalName(lang), Category: ing.Category, Unit: ing.Unit,
			Needed: round1(n), Pack: ing.Pack, Loose: ing.Loose, Pantry: pr.atHome(ing), Rosstat: fromRosstat && !fromStore, Store: fromStore,
			UsedIn: refs[id].titles, Uses: refs[id].uses, Image: ing.Image,
		}
		// дома есть одна типовая упаковка: покупаем только остаток
		if slices.Contains(p.Have, id) {
			item.Home = math.Min(ing.Pack, round1(n))
			n -= ing.Pack
		}
		switch {
		case n <= 1e-9:
			item.AtHome = true
			if ing.Loose {
				homeSaved += pr.round(roundUp(item.Needed, looseStep(ing)) * packPrice / ing.Pack)
			} else {
				homeSaved += pr.round(math.Max(1, math.Ceil(item.Needed/ing.Pack-1e-9)) * packPrice)
			}
		case ing.Loose:
			item.Buy = roundUp(n, looseStep(ing))
			item.Cost = pr.round(item.Buy * packPrice / ing.Pack)
			if item.Home > 0 {
				homeSaved += pr.round(roundUp(item.Home, looseStep(ing)) * packPrice / ing.Pack)
			}
		default:
			packs := int(math.Ceil(n/ing.Pack - 1e-9))
			if packs < 1 {
				packs = 1
			}
			item.Packs = packs
			item.Buy = float64(packs) * ing.Pack
			item.Cost = pr.round(float64(packs) * packPrice)
			if item.Home > 0 {
				homeSaved += pr.round(packPrice)
			}
		}
		add(item, item.Pantry || item.AtHome)
	}
	baby, notes := c.babyItems(p.Kids, plan.KidsMenus, pr)
	notes = append(notes, momNotes(p, lang)...)
	if p.Prep != PrepNone {
		for _, k := range p.Kids {
			if k.AgeMonths < 36 && k.eatsShared() {
				notes = append(notes, i18n.T(lang, "note.kid.fresh"))
				break
			}
		}
	}
	for _, it := range baby {
		add(it, false)
		babyTotal += it.Cost
	}

	// После пропуска всей недели список остаётся массивом, в том числе
	// при повторной загрузке сохранённой недели через Localize.
	if plan.Shopping == nil {
		plan.Shopping = []ShopGroup{}
	} else {
		plan.Shopping = plan.Shopping[:0]
	}
	for _, cat := range CategoryOrder {
		if g, ok := groups[cat]; ok {
			sort.Slice(g.Items, func(i, j int) bool { return g.Items[i].Name < g.Items[j].Name })
			g.Cost = pr.round(g.Cost)
			plan.Shopping = append(plan.Shopping, *g)
		}
	}
	plan.PrepDays = c.prepDays(plan)
	plan.Totals = Totals{
		Cost:          pr.round(total),
		PantryCost:    pr.round(pantryTotal),
		BabyCost:      pr.round(babyTotal),
		KidsMenuCost:  pr.round(kidsMenuCost),
		UsedCost:      pr.round(usedCost),
		HomeSaved:     pr.round(homeSaved),
		Items:         items,
		KcalPerDay:    math.Round(kcal / eatenDays),
		ProteinPerDay: math.Round(prot / eatenDays),
		FatPerDay:     math.Round(fat / eatenDays),
		CarbPerDay:    math.Round(carb / eatenDays),
		CookMin:       cookMin,
	}

	// Источник цен
	src := PriceSource{Name: i18n.T(lang, "price.estimate"), RegionCode: p.Region}
	switch {
	case pr.country.Code == "RU" && pr.pb != nil:
		src.Name = i18n.T(lang, "price.rosstat")
		src.Period = pr.pb.PeriodLabel(lang)
		src.WeeklyDate = pr.pb.WeeklyLabel(lang)
		if r, ok := pr.pb.RegionBy[p.Region]; ok {
			src.Region = r.Name
		}
	case pr.country.Code != "RU" && pr.local != nil && (pr.country.Code != "JP" || rosstatCost > 0):
		src.Name = i18n.T(lang, pr.local.Source)
		src.Period = pr.local.PeriodLabel(lang)
		src.Region = i18n.T(lang, "country."+pr.country.Code)
	case pr.country.Code != "RU":
		src.Name = i18n.T(lang, "price.curated")
		src.Region = i18n.T(lang, "country."+pr.country.Code)
	}
	if pricedCost > 0 {
		src.Coverage = math.Round(rosstatCost/pricedCost*100) / 100
	}
	if pr.store != nil && storeCost > 0 && pricedCost > 0 {
		src.Store = c.Stores[p.Store].Name
		src.StoreDate = pr.store.DateLabel(lang)
		src.StoreCoverage = math.Round(storeCost/pricedCost*100) / 100
	}
	plan.PriceSource = src
	plan.Notes = notes
	if plan.Notes == nil {
		plan.Notes = []string{}
	}
	return need
}

func round1(v float64) float64 { return math.Round(v*10) / 10 }

// Swap заменяет блюдо в ячейке (день, приём). Батч-пара (обед на два дня) меняется целиком.
func (c *Catalog) Swap(plan Plan, day int, slot string) (Plan, error) {
	return c.swap(plan, day, slot, nil)
}

func (c *Catalog) swap(plan Plan, day int, slot string, request *swapRequest) (Plan, error) {
	if day < 0 || day >= len(plan.Days) {
		return plan, fmt.Errorf("day out of range")
	}
	if request != nil && (plan.Occasion != nil || plan.Basket != nil || plan.Days[day].Skipped) {
		return plan, fmt.Errorf("plan.readonly")
	}
	if base, _, ok := strings.Cut(slot, "#"); ok && plan.Occasion != nil {
		if !slices.Contains(plan.Params.Slots, base) {
			return plan, fmt.Errorf("slot not in plan")
		}
	} else if !slices.Contains(plan.Params.Slots, slot) {
		return plan, fmt.Errorf("slot not in plan")
	}
	original := plan
	plan = cloneForSwap(plan)
	p := c.Normalize(plan.Params)
	plan.Params = p
	e := c.effective(p)
	pr := c.pricerFor(p)
	plan.Portions = Portions(p)
	plan.SlotPortions = slotPortions(p)
	plan.Members = memberViews(p, pr.lang)

	// События заменяют блюда в рамках курса, отдельно от обычной недели.
	if plan.Occasion != nil {
		plan.Params.taste = nil
		return c.swapOccasion(plan, day, slot, pr, targets{})
	}
	c.syncSkippedBatches(&plan, pr.lang)
	cell, err := findSwapCell(plan, day, slot)
	if err != nil {
		return original, err
	}
	day = cell.day
	cur := plan.Days[day].Dishes[cell.index]
	rejected := cell.rejections(plan, "", slot, cur.RecipeID)
	sideRejected := cell.rejections(plan, "side:", slot, "")
	dinnerSwap := dinnerSwapRule(p, cur, day)

	// Исключаем отказы до отбора по срокам хранения: резервный выбор
	// в prepPool тоже должен быть без отвергнутых и неподходящих рецептов.
	var pool []Recipe
	// При сравнении всех вариантов не перебираем весь каталог заново
	// ради гарнира к каждой котлете. Ограничения проверяет pickSide.
	sides := *c
	sides.Recipes = nil
	for _, r := range c.Recipes {
		if weeklySide(r) {
			sides.Recipes = append(sides.Recipes, r)
		}
		if r.Slot == slot && !slices.Contains(rejected, r.ID) && c.allowed(r, e) && weeklyCandidate(r, p, nil) && dinnerSwap.allows(r) {
			pool = append(pool, r)
		}
	}
	if len(pool) == 0 {
		if request != nil && request.recipeID == "" {
			return original, nil
		}
		return original, fmt.Errorf("plan.noalt")
	}

	// Одинаково учитываем блюда остальной недели и новую первую порцию,
	// если второму дню пары понадобится самостоятельный обед.
	used := map[string]int{}
	dayMains := map[int][]string{}
	ct := &cart{need: map[string]float64{}, wanted: map[string]int{}}
	account := func(d int, dish Dish) {
		r := c.RecipeByID[dish.RecipeID]
		noteMeal(dayMains, d, r, dish.Leftover)
		if dish.Leftover {
			return
		}
		used[r.ID]++
		portions := plan.portionsForDish(dish)
		if dish.Batch {
			portions *= 2
		}
		add := func(recipe Recipe) {
			for _, ri := range recipe.Ingredients {
				ct.need[ri.IngredientID] += ri.Amount * portions
			}
		}
		add(r)
		if dish.Side != nil {
			add(c.RecipeByID[dish.Side.RecipeID])
		}
		if dish.WhyCode.Wanted != "" {
			ct.wanted[dish.WhyCode.Wanted]++
		}
	}
	for d, dd := range plan.Days {
		if dd.Skipped {
			continue
		}
		for _, dish := range dd.Dishes {
			if (d == day || d == cell.pair) && dish.Slot == slot {
				continue
			}
			account(d, dish)
		}
	}

	swaps := plan.Swaps + 1
	rng := rand.New(rand.NewSource(plan.Seed + int64(swaps)*7919 + int64(day*10) + int64(len(slot))))
	budget := c.budget(p, plan.Portions)
	goal := goalOf(p)
	daily := weeklyEnergy(p, goal)
	var shareSum float64
	for _, s := range p.Slots {
		if plan.SlotPortions[s] > 0 {
			shareSum += slotShare[s]
		}
	}
	if plan.SlotPortions[slot] <= 0 {
		return original, fmt.Errorf("plan.noalt")
	}
	tg := targets{
		cost: budget.PerDay * slotShare[slot] / shareSum, goal: goal.Level,
		wants: p.Wants, favs: p.Favorites, have: p.Have, liked: p.Liked, meh: p.Meh,
		coll: p.CollectionIDs, compact: p.Compact,
	}
	if budget.Value > 0 {
		tg.packWeight = 1
	}
	tg.economy, tg.premium = budgetMode(budget.PerDay, CountryOf(p.Country))

	dayP := func(d int) float64 { return dayPortions(p, plan.SlotPortions, d, slot) }
	// Цели и вкусы одни для всех вариантов одного дня.
	mealTargets := func(d int) targets {
		t := tg
		t.portionLimit = weeklyPortionLimit(p)
		t.kcal = energyTarget(plan.Days[d], slot, swapSlots(p, plan.SlotPortions, d), daily)
		t.lastMeal = true
		t.cuisines = mealCuisines(p, d, slot)
		t.taste = p.mealTaste(d, slot)
		return t
	}
	firstTargets := mealTargets(day)
	var secondTargets targets
	if cell.pair >= 0 {
		secondTargets = mealTargets(cell.pair)
	}
	replace := func(d int, batch bool, choices []Recipe) (Dish, float64, bool) {
		portions := dayP(d)
		if portions <= 0 {
			return Dish{}, 0, false
		}
		tg := firstTargets
		if d == cell.pair {
			tg = secondTargets
		}
		tg.batch = batch
		s, ok := c.pick(choices, d, slot, portions, pr, tg, used, dayMains, ct, rng)
		if !ok {
			return Dish{}, 0, false
		}
		dish := c.weeklyDish(s, slot, portions, pr)
		dish.DinnerStyles = dinnerSwap.styles(s.r)
		if dish.Portions == 0 && portions != plan.SlotPortions[slot] {
			dish.Portions = portions
		}
		if pi, ok := prepAllowed(p.Prep, s.r, d); ok && p.Prep != PrepNone {
			dish.Prep = &pi
		}
		dish.Batch = batch && s.r.Batch
		s.r.Batch = dish.Batch
		dish.Why, dish.WhyCode = c.why(s, tg, pr.lang)
		if NeedsSide(s.r) && (slot == "lunch" || slot == "dinner") {
			if side, ok := sides.pickSide(s.r, e, tg.kcal-dish.Kcal, sideRecent(plan.Days, d), sideRejected, pr, rng); ok {
				c.attachSide(&dish, side, pr)
			}
		}
		return dish, s.score, true
	}

	batch := cell.pair >= 0 && slot == "lunch" && dayP(day) == dayP(cell.pair)
	choices := prepPool(p.Prep, pool, day)
	var secondChoices []Recipe
	if cell.pair >= 0 {
		secondChoices = prepPool(p.Prep, pool, cell.pair)
	}
	var first Dish
	var second *Dish
	var ok bool
	if request == nil {
		first, _, ok = replace(day, batch, choices)
	} else {
		first, second, ok = c.selectSwap(request, plan, cell, batch, choices, secondChoices, pr, replace)
		if request.recipeID == "" {
			return original, nil
		}
	}
	if !ok {
		return original, fmt.Errorf("plan.noalt")
	}
	if cell.pair >= 0 && !first.Batch && second == nil {
		// В быстрой замене второй обед можно подобрать уже с учётом
		// новых продуктов и гарнира первого.
		plan.Days[day].Dishes[cell.index] = first
		account(day, first)
		next, _, ok := replace(cell.pair, false, avoidRecipe(secondChoices, first.RecipeID))
		if !ok {
			return original, fmt.Errorf("plan.noalt")
		}
		second = &next
	}
	plan.Swaps = swaps
	plan.Budget = budget
	plan.Goal = goal
	plan.Params.taste = nil
	c.finishSwap(&plan, cell, first, second, pr)
	return plan, nil
}

func dishIndex(d Day, slot string) int {
	for i, dish := range d.Dishes {
		if dish.Slot == slot {
			return i
		}
	}
	return -1
}

// shortName убирает жирность и уточнения в скобках: «Молоко 2,5%» → «Молоко», «Свинина (шея)» → «Свинина».
func shortName(n string) string {
	if i := strings.Index(n, " ("); i > 0 {
		n = n[:i]
	}
	fields := strings.Fields(n)
	out := fields[:0]
	for _, f := range fields {
		if strings.HasSuffix(f, "%") {
			continue
		}
		out = append(out, f)
	}
	return strings.Join(out, " ")
}

// swapOccasion — замена блюда события: другой рецепт того же курса, не из уже стоящих на столе.
func (c *Catalog) swapOccasion(plan Plan, day int, slot string, pr pricer, tg targets) (Plan, error) {
	di := dishIndex(plan.Days[day], slot)
	// у события все блюда в одном приёме: конкретное указывается как "dinner#3"
	if base, idx, ok := strings.Cut(slot, "#"); ok {
		slot = base
		if n, err := strconv.Atoi(idx); err == nil && n >= 0 && n < len(plan.Days[day].Dishes) {
			di = n
		}
	}
	if di < 0 {
		return plan, fmt.Errorf("no dish in that cell")
	}
	cur := plan.Days[day].Dishes[di]
	o, ok := OccasionByID(plan.Occasion.ID)
	if !ok {
		return plan, fmt.Errorf("plan.readonly")
	}
	var course OccasionCourse
	january := 0
	if day > 0 && o.ID == "newyear" {
		date, err := time.Parse("2006-01-02", plan.Days[day].Date)
		if err == nil {
			january = date.Day()
		}
	}
	for _, cs := range o.menuCourses(plan.Params.NewYear, january) {
		if cs.Key == cur.Course {
			course = cs
		}
	}
	onTable := map[string]bool{}
	for _, d := range plan.Days[day].Dishes {
		onTable[d.RecipeID] = true
	}
	key := fmt.Sprintf("%d:%s:%d", day, slot, di)
	rejected := append(slices.Clone(plan.Rejected[key]), cur.RecipeID)
	e := c.effective(plan.Params)
	e.adultCocktail = cur.Course == "cocktails"
	e.bar = e.adultCocktail || cur.Course == "drinks"
	// сначала рецепты курса (pool), запасные по тегам — только если из pool ничего не осталось;
	// без этого закуску 14 февраля меняло на «детский борщик»: у курса с pool нет правил по тегам, и fits пускал всё
	var pool, backup []Recipe
	for _, r := range c.Recipes {
		if !c.allowed(r, e) || onTable[r.ID] || slices.Contains(rejected, r.ID) {
			continue
		}
		if slices.Contains(course.Pool, r.ID) {
			pool = append(pool, r)
		} else if course.hasRules() && course.fits(r) {
			backup = append(backup, r)
		}
	}
	if len(pool) == 0 {
		pool = backup
	}
	if len(pool) == 0 {
		return plan, fmt.Errorf("plan.noalt")
	}
	rng := rand.New(rand.NewSource(plan.Seed + int64(len(rejected))*7919 + int64(di)))
	r := pool[rng.Intn(len(pool))]
	d := c.dish(r, "dinner", pr)
	d.Servings, d.Portions = cur.Servings, cur.Portions
	d.DrinkML = c.GlassML(r) * d.Servings
	d.Course = cur.Course
	d.Why = i18n.T(i18n.Lang(plan.Params.Lang), "course."+cur.Course)
	_ = tg
	plan.Days[day].Dishes[di] = d
	plan.Rejected[key] = rejected
	plan.Swaps++
	c.finish(&plan)
	return plan, nil
}

// kidNotes — детские подсказки к плану на его языке: как подать малышу блюдо с общего стола («виноград —
// на четвертинки»), то же у блюд детского меню и норма ккал, белка и питья по возрасту в детском меню.
func (c *Catalog) kidNotes(plan *Plan, l i18n.Lang) {
	kids := plan.Params.Kids
	for d := range plan.Days {
		for j := range plan.Days[d].Dishes {
			dish := &plan.Days[d].Dishes[j]
			dish.KidNote, dish.KidPortion = "", ""
			young := -1 // самый младший, кто ест это блюдо с общего стола в этот день
			var portions []string
			seen := map[string]bool{}
			r0 := c.RecipeByID[dish.RecipeID]
			kind := dishPortionKind(r0, dish.Slot, dish.Side != nil)
			for i, k := range kids {
				if k.MealSource(dish.Slot) != MealShared || k.AwayOn(d, dish.Slot) {
					continue
				}
				if young < 0 || k.AgeMonths < young {
					young = k.AgeMonths
				}
				if i < len(plan.KidFactors) && plan.KidFactors[i] > 0 {
					continue // личная доля заменяет общую подсказку по возрасту
				}
				if p := KidPortion(kind, dish.Side != nil, k.AgeMonths, l); p != "" {
					if line := k.AgeLabel(l) + " — " + p; !seen[line] {
						seen[line] = true
						portions = append(portions, line)
					}
				}
			}
			if young < 0 || plan.Occasion != nil {
				continue
			}
			if len(portions) > 0 {
				dish.KidPortion = i18n.T(l, "kid.portion.line", strings.Join(portions, "; "))
			}
			r := c.RecipeByID[dish.RecipeID]
			if dish.Side != nil {
				if sr, ok := c.RecipeByID[dish.Side.RecipeID]; ok {
					r.Ingredients = append(slices.Clone(r.Ingredients), sr.Ingredients...)
				}
			}
			dish.KidNote = c.ChokeNote(r, young, l)
		}
	}
	for i := range plan.KidsMenus {
		km := &plan.KidsMenus[i]
		if km.Child >= len(kids) || km.Weaning != nil {
			continue
		}
		age := kids[km.Child].AgeMonths
		km.AgeLabel = kids[km.Child].AgeLabel(l)
		km.Norm = KidNorm(age, kids[km.Child].Sex, l)
		if km.Child < len(plan.KidFactors) && plan.KidFactors[km.Child] > 0 {
			km.Norm = "" // личный ориентир уже указан рядом с долей ребёнка
		}
		for d := range km.Days {
			for j := range km.Days[d].Dishes {
				x := &km.Days[d].Dishes[j]
				if x.Kind == MealShared && d < len(plan.Days) {
					// После замены в общей неделе ребёнок видит то же блюдо.
					x.Ref = ""
					if idx := dishIndex(plan.Days[d], x.Slot); idx >= 0 {
						x.Ref = plan.Days[d].Dishes[idx].RecipeID
					}
					x.Title = c.kidDishTitle(*x, l)
				}
				x.Note = ""
				if r, ok := c.RecipeByID[x.RecipeID]; ok {
					x.Note = c.ChokeNote(r, age, l)
				}
			}
		}
	}
}

// momNotes — заметки к плану, если в семье беременная или кормящая: что убрали из меню и почему.
func momNotes(p Params, l i18n.Lang) []string {
	var out []string
	for _, key := range []string{"pregnant", "nursing"} {
		personal := p.KcalTarget > 0 || slices.ContainsFunc(p.Members, func(m Member) bool {
			return strings.HasPrefix(m.Mom, key) && m.KcalTarget > 0
		})
		for _, m := range p.Members {
			if strings.HasPrefix(m.Mom, key) {
				note := i18n.T(l, "note.mom."+key)
				if personal {
					if key == "nursing" {
						note = i18n.T(l, "note.mom.nursing.target")
					}
				} else if add := momKcal[m.Mom]; key == "pregnant" && add > 0 {
					note += " " + i18n.T(l, "note.mom.kcal", add)
				}
				out = append(out, note)
				break
			}
		}
	}
	return out
}
