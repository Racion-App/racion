package http

import (
	"net/http"
	"racion/internal/geo"
)

// При противоречивых cookie отказ важнее любого другого значения.
func analyticsDeclined(r *http.Request) bool {
	for _, c := range r.Cookies() {
		if (c.Name == "racion_analytics" || c.Name == "racion_analytics_choice") && c.Value == "0" {
			return true
		}
	}
	return false
}

// Решение для конкретного запроса. Язык страницы, страна цен и данные
// браузера не подтверждают местоположение. При ошибке ждём разрешения.
func (s *Server) analyticsPolicy(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "private, no-store")
	inRU := false
	if (s.fullOptOutRU || s.metrikaOptOutRU) && !analyticsDeclined(r) && s.geo != nil {
		inRU = s.geo.Country(geo.ClientIP(r)) == "RU"
	}
	writeJSON(w, http.StatusOK, map[string]bool{
		"basicMetrika":  inRU && s.metrikaOptOutRU && !s.fullOptOutRU,
		"fullAnalytics": inRU && s.fullOptOutRU,
	})
}
