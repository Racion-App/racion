package planner

import (
	"slices"
	"time"
)

// Считаем только сочетания, реально встречающиеся в допустимом пуле.
// На неделю достаточно семи разных рецептов с одной комбинацией меток.
type dinnerChoice struct {
	mask  dinnerMask
	count int
	used  int
}

func dinnerChoices(pool []Recipe, tags []dinnerMask, requested dinnerMask) []dinnerChoice {
	counts := make(map[dinnerMask]int)
	seen := make(map[string]bool)
	for i, r := range pool {
		if r.Slot != "" && r.Slot != "dinner" {
			continue
		}
		m := tags[i] & requested
		if m == 0 {
			counts[m] = 1
			continue
		}
		if counts[m] < 7 && !seen[r.ID] {
			counts[m]++
			seen[r.ID] = true
		}
	}
	out := make([]dinnerChoice, 0, len(counts))
	for mask, n := range counts {
		out = append(out, dinnerChoice{mask: mask, count: n})
	}
	slices.SortFunc(out, func(a, b dinnerChoice) int { return int(a.mask) - int(b.mask) })
	return out
}

type dinnerTurn struct {
	dinnerGroup
	quota, served int
}

func dinnerTurns(groups []dinnerGroup, s *dinnerSchedule, choices []dinnerChoice) (queue []dinnerTurn, planned int) {
	for _, g := range groups {
		if g.freq == "only" {
			continue
		}
		limit := 7
		switch g.freq {
		case "once":
			limit = 1
		case "twice":
			limit = 2
		}
		// Частота суммарная для набора кухонь. Один рецепт учитываем
		// один раз, даже когда ему подходят и страна, и регион.
		available := 0
		for _, c := range choices {
			if c.mask&g.mask == 0 {
				continue
			}
			for d, present := range g.days {
				if present && s[d].accepts(c.mask) {
					available += c.count
					break
				}
			}
		}
		if n := min(limit, available); n > 0 {
			queue = append(queue, dinnerTurn{dinnerGroup: g, quota: n})
			planned += n
		}
	}
	return queue, min(7, planned)
}

// Сначала избегаем превышения частоты и нехватки разных рецептов.
// Затем стараемся одной тарелкой исполнить несколько разовых пожеланий,
// чередовать кухни внутри группы и не повторять вчерашний выбор.
type dinnerRank [5]int

func pickDinner(choices []dinnerChoice, queue []dinnerTurn, night dinnerNight, day, week int, pivot, previous dinnerMask) int {
	best := make([]int, 0, dinnerSeats)
	var rank dinnerRank
	// Ротация должна идти между подходящими вариантами, независимо от
	// числа посторонних кухонь или наличия обычного ужина в пуле.
	for i := range choices {
		c := choices[i]
		if !night.accepts(c.mask) || (pivot != 0 && c.mask&pivot == 0) {
			continue
		}
		var score dinnerRank
		for _, t := range queue {
			if !t.days[day] || c.mask&t.mask == 0 {
				continue
			}
			if t.served >= t.quota {
				score[0]++
			} else if t.freq != "often" {
				score[2]--
			}
		}
		if c.mask != 0 && c.used >= c.count {
			score[1]++
		}
		if c.mask != 0 && c.mask == previous {
			score[3]++
		}
		score[4] = c.used
		order := slices.Compare(score[:], rank[:])
		if len(best) == 0 || order < 0 {
			best = append(best[:0], i)
			rank = score
		} else if order == 0 {
			best = append(best, i)
		}
	}
	if len(best) == 0 {
		return -1
	}
	return best[week%len(best)]
}

func dinnerPoolTags(pool []Recipe) []dinnerMask {
	tags := make([]dinnerMask, len(pool))
	for i := range pool {
		tags[i] = dinnerTags(pool[i])
	}
	return tags
}

func makeDinnerSchedule(p Params, pool []Recipe) dinnerSchedule {
	return scheduleDinners(p, pool, dinnerPoolTags(pool))
}

func scheduleDinners(p Params, pool []Recipe, tags []dinnerMask) (s dinnerSchedule) {
	groups := dinnerGroups(p)
	var requested dinnerMask
	for d := range s {
		s[d] = dinnerTable(groups, d)
		requested |= s[d].requested
	}
	if requested == 0 {
		return s
	}
	choices := dinnerChoices(pool, tags, requested)
	queue, planned := dinnerTurns(groups, &s, choices)
	start, _ := time.Parse("2006-01-02", p.StartDate)
	week := int(start.Unix() / (7 * 86400))
	if week < 0 {
		week = -week
	}
	var used [7]bool
	var previous dinnerMask
	assign := func(day int, pivot dinnerMask) bool {
		i := pickDinner(choices, queue, s[day], day, week, pivot, previous)
		if i < 0 {
			return false
		}
		choices[i].used++
		m := choices[i].mask & s[day].requested
		s[day].want = m
		used[day] = true
		previous = m
		for j := range queue {
			if queue[j].days[day] && m&queue[j].mask != 0 {
				queue[j].served++
			}
		}
		return true
	}

	// За круг каждый участник получает по одному ходу. Совпадающие
	// пожелания закрываются одним ужином. Первый ход переходит с неделей.
	assigned := 0
	for round := 0; round < 7 && assigned < planned; round++ {
		for i := range queue {
			t := queue[(week+i)%len(queue)]
			if t.served > round || t.served >= t.quota || assigned == planned {
				continue
			}
			first := assigned * 7 / planned
			if planned < 7 {
				first = (first + week) % 7
			}
			for step := range s {
				d := (first + step) % 7
				if !used[d] && t.days[d] && assign(d, t.mask) {
					assigned++
					break
				}
			}
		}
	}
	// В свободные дни подбираем альтернативу. Строгие ограничения
	// сохраняются и в отсутствии вариантов, тогда API вернёт конфликт.
	for d := range s {
		if !used[d] && !assign(d, 0) && s.strict(d) {
			s[d].impossible = true
		}
	}
	return s
}
