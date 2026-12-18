package http

import "net/http"

func (s *Server) myPotlucks(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "private, no-store")
	boards, err := s.svc.Potlucks.Mine(r.Context(), potluckActor(w, r, false))
	if err != nil {
		s.fail(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, boards)
}
