package http

import (
	"net/http"

	"racion/internal/i18n"
)

func (s *Server) planRegionQuotes(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "private, no-store")
	lang := i18n.FromRequest(r)
	plan, err := s.svc.Plans.Get(r.Context(), r.PathValue("id"), lang)
	if err != nil {
		s.fail(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, s.svc.Catalog.Base().RegionQuotes(plan, lang))
}
