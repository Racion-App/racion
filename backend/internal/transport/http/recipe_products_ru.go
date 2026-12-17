package http

import "strings"

// В русских шагах четыре буквы часто совпадают у разных продуктов и у
// глаголов («перец», «перемешать»). Более точное название имеет приоритет.
// Если в составе два вида масла, одно слово «масло» не выбирает ни одно.
var oilStem = map[string]string{
	"butter": "сливочн", "sunflower_oil": "подсолнечн", "olive_oil": "оливков", "sesame_oil": "кунжутн",
	"ghee": "топлен", "coconut_oil": "кокосов", "rapeseed_oil": "рапсов", "truffle_oil": "трюфельн",
}

func ruStepMatch(id, w, prev, next string, basic bool) int {
	near := func(root string) bool { return strings.HasPrefix(prev, root) || strings.HasPrefix(next, root) }
	rank := func(specific bool) int {
		if specific {
			return 2
		}
		return 1
	}
	switch id {
	case "olives_black":
		if strings.HasPrefix(w, "маслин") {
			return 2
		}
		return 0
	case "bell_pepper", "black_pepper", "peppercorns_black", "chili_fresh", "chili_flakes", "allspice", "peppers_roasted", "white_pepper":
		if w == "чили" && (id == "chili_fresh" || id == "chili_flakes") {
			return 2
		}
		if w != "перец" && !strings.HasPrefix(w, "перц") {
			return 0
		}
		switch id {
		case "bell_pepper":
			return rank(near("болгарск") || near("сладк"))
		case "white_pepper":
			return rank(near("бел"))
		case "peppers_roasted":
			return rank(near("печен") || near("запечен"))
		case "black_pepper":
			return rank(near("черн") || near("молот"))
		case "peppercorns_black":
			return rank(near("горош"))
		case "allspice":
			return rank(near("душист"))
		default:
			return rank(near("чили"))
		}
	case "butter", "sunflower_oil", "olive_oil", "sesame_oil", "ghee", "coconut_oil", "rapeseed_oil", "truffle_oil":
		switch w {
		case "масло", "маслом", "масла", "масле", "маслу":
		default:
			return 0
		}
		if near(oilStem[id]) {
			return 2
		}
		if near("растительн") {
			if id == "butter" || id == "ghee" {
				return 0
			}
			return rank(id == "sunflower_oil")
		}
		// Явное название исключает подстановку другого масла даже при
		// неполном списке продуктов.
		for _, name := range oilStem {
			if near(name) {
				return 0
			}
		}
		return 1
	case "cream", "cream_20", "heavy_cream":
		if w == "сливки" || w == "сливок" || strings.HasPrefix(w, "сливка") {
			return 1
		}
		return 0
	case "onion", "green_onion", "red_onion", "shallot":
		if w == "шалот" && id == "shallot" {
			return 2
		}
		switch w {
		case "лук", "лука", "луке", "луком", "луку":
		default:
			return 0
		}
		switch id {
		case "green_onion":
			return rank(near("зелен") || near("перья"))
		case "red_onion":
			return rank(near("красн") || near("фиолет"))
		case "shallot":
			return rank(near("шалот"))
		default:
			return rank(near("репчат"))
		}
	case "eggs", "eggs_quail":
		if !strings.HasPrefix(w, "яйц") && !strings.HasPrefix(w, "яиц") {
			return 0
		}
		return rank(id == "eggs_quail" && near("перепел") || id == "eggs" && near("курин"))
	case "bar_limejuice", "bar_lemonjuice":
		if w == "сок" || w == "соком" || w == "сока" || w == "соку" {
			if near("лайм") && id == "bar_limejuice" || near("лимон") && id == "bar_lemonjuice" {
				return 2
			}
		}
		return 0
	case "pumpkin_seeds":
		if (strings.HasPrefix(w, "семеч") || strings.HasPrefix(w, "семен")) && near("тыквен") {
			return 2
		}
		return 0
	}
	if basic {
		return 1
	}
	return 0
}
