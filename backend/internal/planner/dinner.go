package planner

import "strings"

// Записи одного участника с общей частотой — варианты одного пожелания.
// Индекс указывает на едока этой недели. Имена и идентификаторы не нужны.
type DinnerPref struct {
	For       string `json:"for"`       // family | adult:0 | child:0 ...
	Style     string `json:"style"`     // CuisineIDs
	Frequency string `json:"frequency"` // once | twice | often | only
}

type dinnerMask uint32

// Первые пять бит совпадают с проверенными метками старых ужинов.
const (
	dinnerHome dinnerMask = 1 << iota
	dinnerEurope
	dinnerAsia
	dinnerGeorgia
	dinnerFastFood
)

func dinnerBit(style string) dinnerMask {
	for i, id := range CuisineIDs() {
		if id == style {
			return 1 << i
		}
	}
	return 0
}

func dinnerBits(styles []string) (mask dinnerMask) {
	for _, id := range styles {
		mask |= dinnerBit(id)
	}
	return mask
}

func (m dinnerMask) styles() (out []string) {
	if m != 0 {
		for i, id := range CuisineIDs() {
			if m&(1<<i) != 0 {
				out = append(out, id)
			}
		}
	}
	return out
}

func dinnerTags(r Recipe) dinnerMask {
	// У гарнира может оказаться другая кухня. Для свободного ужина
	// такие блюда остаются доступными.
	if r.Own || (r.Slot != "" && r.Slot != "dinner") || NeedsSide(r) {
		return 0
	}
	return dinnerBits(RecipeCuisines(r))
}

func dinnerMatches(r Recipe, style string) bool { return dinnerTags(r)&dinnerBit(style) != 0 }

// Normalize ограничивает каждую группу восемью участниками.
const dinnerSeats = 1 + 8 + 8

func dinnerSeat(who string) int {
	if who == "family" {
		return 0
	}
	kind, index, ok := strings.Cut(who, ":")
	if !ok || len(index) != 1 || index[0] < '0' || index[0] > '7' {
		return -1
	}
	switch kind {
	case "adult":
		return 1 + int(index[0]-'0')
	case "child":
		return 9 + int(index[0]-'0')
	}
	return -1
}

func sharedMeal(p Params, seat int, slot string, day int) bool {
	switch {
	case seat == 0:
		for i := 1; i < dinnerSeats; i++ {
			if sharedMeal(p, i, slot, day) {
				return true
			}
		}
	case seat >= 1 && seat <= 8:
		i := seat - 1
		return (i < len(p.Members) && p.Members[i].eats(slot)) || (len(p.Members) == 0 && i < p.Adults)
	case seat >= 9 && seat < dinnerSeats:
		i := seat - 9
		return i < len(p.Kids) && p.Kids[i].MealSource(slot) == MealShared && !p.Kids[i].AwayOn(day, slot)
	}
	return false
}

type dinnerGroup struct {
	who  string
	mask dinnerMask
	freq string
	days [7]bool
}

func dinnerPriority(f string) int {
	switch f {
	case "once":
		return 1
	case "twice":
		return 2
	case "often":
		return 3
	case "only":
		return 4
	}
	return 0
}

// Группировка по месту даёт один голос независимо от числа записей.
// При повреждённых смешанных частотах сохраняем самую строгую группу.
// Иначе добавленная мягкая кухня могла бы незаметно ослабить «только».
func dinnerGroups(p Params) []dinnerGroup {
	if len(p.DinnerPrefs) == 0 {
		return nil
	}
	var seats [dinnerSeats]dinnerGroup
	for _, v := range p.DinnerPrefs {
		i, priority, bit := dinnerSeat(v.For), dinnerPriority(v.Frequency), dinnerBit(v.Style)
		if i < 0 || priority == 0 || bit == 0 {
			continue
		}
		g := &seats[i]
		if priority > dinnerPriority(g.freq) {
			*g = dinnerGroup{who: v.For, freq: v.Frequency}
		}
		if g.freq == v.Frequency {
			g.mask |= bit
		}
	}
	var out []dinnerGroup
	for i, g := range seats {
		if g.mask == 0 {
			continue
		}
		// Вкус остаётся для завтраков или обедов. В строгом выборе
		// участвуют только те, кто действительно будет за ужином.
		shared := false
		for _, slot := range p.Slots {
			for day := range g.days {
				if sharedMeal(p, i, slot, day) {
					shared = true
					if slot == "dinner" {
						g.days[day] = true
					}
				}
			}
		}
		if shared {
			out = append(out, g)
		}
	}
	return out
}

func normalizeDinnerPrefs(p Params) (out []DinnerPref) {
	for _, g := range dinnerGroups(p) {
		for _, id := range g.mask.styles() {
			out = append(out, DinnerPref{g.who, id, g.freq})
		}
	}
	return out
}

// Для каждого «только» достаточно одной метки из его собственного набора.
// Разные требования проверяются независимо, в том числе регион и страна.
type dinnerNight struct {
	required   [dinnerSeats]dinnerMask
	requested  dinnerMask
	want       dinnerMask
	impossible bool
}

func dinnerTable(groups []dinnerGroup, day int) (night dinnerNight) {
	n := 0
	for _, g := range groups {
		if day < 0 || day >= len(g.days) || !g.days[day] {
			continue
		}
		night.requested |= g.mask
		if g.freq == "only" {
			night.required[n] = g.mask
			n++
		}
	}
	return night
}

func (n dinnerNight) accepts(tags dinnerMask) bool {
	if n.impossible {
		return false
	}
	for _, oneOf := range n.required {
		if oneOf == 0 {
			break
		}
		if tags&oneOf == 0 {
			return false
		}
	}
	return true
}

type dinnerSchedule [7]dinnerNight

func (s *dinnerSchedule) strict(day int) bool {
	return day >= 0 && day < len(s) && s[day].required[0] != 0
}

func (s *dinnerSchedule) styles(day int) []string {
	if day < 0 || day >= len(s) {
		return nil
	}
	return s[day].want.styles()
}

func (s *dinnerSchedule) allows(day int, r Recipe) bool {
	if day < 0 || day >= len(s) || s[day].requested == 0 {
		return true
	}
	return !s[day].impossible && dinnerTags(r)&s[day].requested == s[day].want
}

func (s *dinnerSchedule) allowsRequired(day int, r Recipe) bool {
	return !s.strict(day) || s[day].accepts(dinnerTags(r))
}
