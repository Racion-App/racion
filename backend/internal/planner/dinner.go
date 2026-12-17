package planner

import (
	"slices"
	"strings"
	"time"
)

// DinnerPref относится только к общему ужину. Индекс указывает на едока
// в параметрах этой недели, имя или идентификатор аккаунта не нужны.
type DinnerPref struct {
	For       string `json:"for"`       // adult:0, child:0, ...
	Style     string `json:"style"`     // home | europe | asia | georgia | fast_food
	Frequency string `json:"frequency"` // once | twice | often | only
}

// У блюда может быть несколько меток, например европейская кухня и фастфуд.
type dinnerMask uint8

const (
	dinnerHome dinnerMask = 1 << iota
	dinnerEurope
	dinnerAsia
	dinnerGeorgia
	dinnerFastFood
	dinnerMaskCount
)

func dinnerStyles() [5]string {
	return [...]string{"home", "europe", "asia", "georgia", "fast_food"}
}

func dinnerBit(style string) dinnerMask {
	for i, name := range dinnerStyles() {
		if name == style {
			return 1 << i
		}
	}
	return 0
}

func dinnerTags(r Recipe) dinnerMask {
	// У гарнира может оказаться другая кухня. За пределами тематических
	// ужинов блюда с гарниром остаются доступными.
	tags := dinnerLabels(r.ID)
	if tags == 0 || r.Own || (r.Slot != "" && r.Slot != "dinner") || NeedsSide(r) {
		return 0
	}
	return tags
}

func dinnerMatches(r Recipe, style string) bool {
	return dinnerTags(r)&dinnerBit(style) != 0
}

func dinnerAttendance(p Params, who string) (days [7]bool) {
	kind, index, ok := strings.Cut(who, ":")
	// Normalize ограничивает обе группы восемью участниками.
	if !ok || len(index) != 1 || index[0] < '0' || index[0] > '7' {
		return days
	}
	i := int(index[0] - '0')
	switch kind {
	case "adult":
		if i < len(p.Members) && p.Members[i].eats("dinner") || len(p.Members) == 0 && i < p.Adults {
			for d := range days {
				days[d] = true
			}
		}
	case "child":
		if i < len(p.Kids) && p.Kids[i].MealSource("dinner") == MealShared {
			for d := range days {
				days[d] = !p.Kids[i].AwayOn(d, "dinner")
			}
		}
	}
	return days
}

func normalizeDinnerPrefs(p Params) []DinnerPref {
	if len(p.DinnerPrefs) == 0 || !slices.Contains(p.Slots, "dinner") {
		return nil
	}
	var prefs []DinnerPref
	for _, v := range p.DinnerPrefs {
		switch v.Frequency {
		case "once", "twice", "often", "only":
		default:
			continue
		}
		days := dinnerAttendance(p, v.For)
		if dinnerBit(v.Style) == 0 || !slices.Contains(days[:], true) {
			continue
		}
		// Один голос на человека. Повтор мягкого ответа не снимает строгий.
		i := slices.IndexFunc(prefs, func(x DinnerPref) bool { return x.For == v.For })
		if i < 0 {
			prefs = append(prefs, v)
		} else if v.Frequency == "only" && prefs[i].Frequency != "only" {
			prefs[i] = v
		}
	}
	slices.SortFunc(prefs, func(a, b DinnerPref) int { return strings.Compare(a.For, b.For) })
	return prefs
}

type dinnerNight struct {
	required   dinnerMask // пересечение всех «только» за этим столом
	want       dinnerMask // пожелание на очереди
	avoid      dinnerMask // не превышать частоту, если есть альтернатива
	impossible bool
}

type dinnerSchedule [7]dinnerNight

func (s dinnerSchedule) strict(day int) bool {
	return day >= 0 && day < len(s) && s[day].required != 0
}

func (s dinnerSchedule) styles(day int) []string {
	if day < 0 || day >= len(s) {
		return nil
	}
	var out []string
	for i, style := range dinnerStyles() {
		if (s[day].required|s[day].want)&(1<<i) != 0 {
			out = append(out, style)
		}
	}
	return out
}

func (s dinnerSchedule) allows(day int, r Recipe) bool {
	if day < 0 || day >= len(s) || s[day] == (dinnerNight{}) {
		return true
	}
	night := s[day]
	tags := dinnerTags(r)
	need := night.required | night.want
	return !night.impossible && tags&need == need && tags&night.avoid == 0
}

// allowsRequired сохраняет все «только», когда при замене блюда
// выполнить ещё и мягкое пожелание оказалось невозможно.
func (s dinnerSchedule) allowsRequired(day int, r Recipe) bool {
	return !s.strict(day) || !s[day].impossible && dinnerTags(r)&s[day].required == s[day].required
}

// Группируем кандидатов один раз. Для очереди достаточно знать, сколько
// разных ужинов подходит под каждое сочетание пожеланий.
type dinnerChoices [dinnerMaskCount]int

func (c *dinnerChoices) count(need, avoid dinnerMask) int {
	n := 0
	for mask, count := range c {
		if dinnerMask(mask)&need == need && dinnerMask(mask)&avoid == 0 {
			n += count
		}
	}
	return n
}

func makeDinnerSchedule(p Params, pool []Recipe) (s dinnerSchedule) {
	prefs := normalizeDinnerPrefs(p)
	if len(prefs) == 0 {
		return s
	}
	var choices dinnerChoices
	seen := make(map[string]bool)
	for _, r := range pool {
		if r.Slot != "" && r.Slot != "dinner" {
			continue
		}
		mask := dinnerTags(r)
		// Для каждой комбинации интересны максимум семь разных блюд.
		// Для ужинов без пожеланий достаточно одного запасного варианта.
		if mask == 0 {
			choices[0] = 1
		} else if choices[mask] < len(s) && !seen[r.ID] {
			seen[r.ID] = true
			choices[mask]++
		}
	}

	// Один ужин исполняет совпадающие пожелания сразу для всех за столом.
	// Один и тот же стиль не получает дополнительные ходы за число голосов.
	var quota [dinnerMaskCount]int
	var queue []dinnerMask
	for _, v := range prefs {
		bit := dinnerBit(v.Style)
		for d, present := range dinnerAttendance(p, v.For) {
			if !present {
				continue
			}
			if v.Frequency == "only" {
				s[d].required |= bit
			} else {
				s[d].avoid |= bit
			}
		}
		if v.Frequency == "only" {
			continue
		}
		n := 7
		switch v.Frequency {
		case "once":
			n = 1
		case "twice":
			n = 2
		}
		if quota[bit] == 0 {
			queue = append(queue, bit)
		}
		quota[bit] = max(quota[bit], n)
	}
	for d, night := range s {
		s[d].impossible = night.required != 0 && choices.count(night.required, 0) == 0
	}
	if len(queue) == 0 {
		return s
	}

	// Не вынуждаем неделю повторять единственный доступный вариант.
	// Если кухня уже обеспечена строгим условием, второй раз её не назначаем.
	planned := 0
	for _, bit := range queue {
		have, free := 0, 0
		for _, night := range s {
			if night.avoid&bit == 0 || night.impossible {
				continue
			}
			if night.required&bit != 0 {
				have++
			} else if choices.count(night.required|bit, 0) > 0 {
				free++
			}
		}
		// Важно считать доступные именно за этим столом пересечения.
		// Условие «только Европа» исключает из частоты фастфуда все
		// неевропейские блюда, даже если в общем пуле их много.
		available := 0
		for mask, count := range choices {
			if count == 0 || dinnerMask(mask)&bit == 0 {
				continue
			}
			for _, night := range s {
				if night.avoid&bit != 0 && dinnerMask(mask)&night.required == night.required {
					available += count
					break
				}
			}
		}
		quota[bit] = min(free, max(0, min(quota[bit], available)-have))
		planned += quota[bit]
	}
	queue = slices.DeleteFunc(queue, func(bit dinnerMask) bool { return quota[bit] == 0 })
	planned = min(len(s), planned)
	start, _ := time.Parse("2006-01-02", p.StartDate)
	week := int(start.Unix() / (7 * 86400))
	if week < 0 {
		week = -week
	}
	// Сначала по одному вечеру, затем по второму и т.д. Первое право
	// выбора меняется каждую неделю. Редкие ужины разнесены по дням.
	assigned := 0
	var turns [dinnerMaskCount]int
	for round := 0; round < 7 && assigned < planned; round++ {
		for i := range queue {
			bit := queue[(week+i)%len(queue)]
			if quota[bit] <= round || assigned == planned {
				continue
			}
			first := assigned * 7 / planned
			if planned < 7 {
				first = (first + week) % 7
			}
			for step := range s {
				d := (first + step) % 7
				night := s[d]
				if night.want != 0 || night.avoid&bit == 0 || night.required&bit != 0 || choices.count(night.required|bit, 0) == 0 {
					continue
				}
				s[d].want = bit
				assigned++
				turns[bit]++
				break
			}
		}
	}
	// Если единственные европейские ужины в пуле — пиццы, они неизбежно
	// закрывают и запрос на фастфуд. Освобождаем лишний вечер, только
	// когда направление уже получило все свои ходы.
	for _, bit := range queue {
		for d, night := range s {
			need := night.required | night.want
			if night.want == 0 || night.avoid&bit == 0 || need&bit != 0 || choices.count(need, bit) > 0 {
				continue
			}
			if turns[bit] < quota[bit] {
				s[d].want |= bit
				turns[bit]++
				continue
			}
			for i, other := range s {
				if other.want == bit {
					s[d].want |= bit
					s[i].want = 0
					break
				}
			}
		}
	}
	for d, night := range s {
		need := night.required | night.want
		s[d].avoid &^= need
		if s[d].avoid != 0 && choices.count(need, s[d].avoid) == 0 {
			s[d].avoid = 0 // ограничение частоты не должно оставить день пустым
		}
	}
	return s
}
