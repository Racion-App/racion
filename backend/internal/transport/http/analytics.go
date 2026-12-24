package http

import (
	"net/http"
	"sort"
	"strings"

	"golang.org/x/text/language"
	"golang.org/x/text/language/display"

	"racion/internal/geo"
)

type analyticsMode uint8

const (
	waitForChoice analyticsMode = iota
	onlyMetrika
	allCounters
)

type analyticsRegions struct {
	worldwide analyticsMode
	countries map[string]analyticsMode
}

// Не выбираем страну по языку, валюте, параметрам адреса или данным браузера.
// Для ЕЭЗ, Великобритании и Швейцарии сохраняем предварительный выбор.
// Отдельно учитываем территории, которым GeoIP присваивает свой код.
func automaticCountry(code string) bool {
	switch code {
	case "AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR",
		"HU", "IE", "IT", "LV", "LT", "LU", "MT", "NL", "PL", "PT", "RO", "SK", "SI",
		"ES", "SE", "IS", "LI", "NO", "GB", "CH", "AX", "GF", "GP", "MF", "MQ",
		"RE", "YT", "SJ", "GI", "GG", "IM", "JE":
		return false
	}
	if len(code) != 2 || code == "UN" {
		return false
	}
	region, err := language.ParseRegion(code)
	return err == nil && region.IsCountry() && !region.IsPrivateUse() && region.Canonicalize().String() == code
}

func newAnalyticsRegions(id, full, basic string) analyticsRegions {
	var a analyticsRegions
	if id == "" {
		return a
	}
	for _, rule := range []struct {
		list string
		mode analyticsMode
	}{{full, allCounters}, {basic, onlyMetrika}} {
		list := strings.ToUpper(strings.TrimSpace(rule.list))
		if list == "ALL" {
			a.worldwide = rule.mode
			break
		}
		for _, raw := range strings.Split(list, ",") {
			cc := strings.TrimSpace(raw)
			if automaticCountry(cc) && a.countries[cc] == waitForChoice {
				if a.countries == nil {
					a.countries = make(map[string]analyticsMode)
				}
				a.countries[cc] = rule.mode
			}
		}
	}
	return a
}

func (a analyticsRegions) forCountry(code string) analyticsMode {
	if mode := a.countries[code]; mode != waitForChoice {
		return mode
	}
	if a.worldwide != waitForChoice && automaticCountry(code) {
		return a.worldwide
	}
	return waitForChoice
}

// Один текст для кэша публичной политики. Посетитель видит список правил,
// а результат для своего адреса получает только из ответа no-store.
type analyticsNames struct {
	Full, Basic           string
	FullWorld, BasicWorld bool
}

func (a analyticsRegions) names(lang string) analyticsNames {
	n := analyticsNames{FullWorld: a.worldwide == allCounters, BasicWorld: a.worldwide == onlyMetrika}
	if len(a.countries) == 0 {
		return n
	}
	dict := display.English.Regions()
	if lang == "ru" {
		dict = display.Russian.Regions()
	}
	names := map[analyticsMode][]string{}
	for cc, mode := range a.countries {
		name := dict.Name(language.MustParseRegion(cc))
		if name == "" {
			name = cc
		}
		names[mode] = append(names[mode], name)
	}
	for _, values := range names {
		sort.Strings(values)
	}
	n.Full = strings.Join(names[allCounters], ", ")
	n.Basic = strings.Join(names[onlyMetrika], ", ")
	return n
}

// Старый выбор, незавершённая запись или конфликт cookie требуют нового
// ответа. Отклоняем и события, которые успела накопить старая вкладка.
func analyticsDeclined(r *http.Request) bool {
	choices := make(map[string]string, 3)
	reviewed := false
	for _, c := range r.Cookies() {
		switch c.Name {
		case "racion_analytics_review":
			reviewed = true
		case "racion_analytics", "racion_analytics_choice", "racion_analytics_v2":
			if _, duplicate := choices[c.Name]; duplicate {
				return true
			}
			choices[c.Name] = c.Value
		}
	}
	if len(choices) == 0 {
		return reviewed
	}
	v := choices["racion_analytics_v2"]
	return (v != "1" && v != "basic") || choices["racion_analytics"] != v || choices["racion_analytics_choice"] != v
}

func (s *Server) analyticsPolicy(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "private, no-store")
	mode := waitForChoice
	siteOnly := false
	for _, cookie := range r.Cookies() {
		if cookie.Name == "racion_analytics_choice" && cookie.Value == "basic" {
			siteOnly = true
		}
	}
	if !siteOnly && !analyticsDeclined(r) && s.geo != nil {
		mode = s.analytics.forCountry(s.geo.Country(geo.ClientIP(r)))
	}
	writeJSON(w, http.StatusOK, map[string]bool{
		"basicMetrika":  mode == onlyMetrika,
		"fullAnalytics": mode == allCounters,
	})
}
