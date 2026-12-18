package http

import (
	"net/http"
	"racion/internal/i18n"
	"racion/internal/planner"
	"racion/internal/service"
)

func tasteActor(w http.ResponseWriter, r *http.Request, issue bool) string {
	w.Header().Set("Cache-Control", "private, no-store")
	return participant(w, r, issue, "racion_taste", "/api/taste", 30)
}

// Имена и подписи остаются на устройстве. Серверу нужны только отметки и номера едоков.
func (s *Server) tasteCuisines(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Memory []planner.TasteSignal `json:"memory"`
		Member int                   `json:"member"`
	}
	if !decode(w, r, 64<<10, &req) {
		return
	}
	if len(req.Memory) > planner.MaxTasteSignals || req.Member < 0 || req.Member > 16 {
		writeErr(w, 400, "bad request")
		return
	}
	w.Header().Set("Cache-Control", "private, no-store")
	var favorites []string
	if user := currentUser(r); user != nil && req.Member == 0 {
		favorites = s.svc.Social.FavoriteIDs(r.Context(), user.ID)
	}
	writeJSON(w, 200, s.catalog.TopTasteCuisines(req.Memory, req.Member, favorites...))
}

func (s *Server) tasteDeck(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Params   planner.Params `json:"params"`
		Previous []string       `json:"previous"`
	}
	if !decode(w, r, 128<<10, &req) {
		return
	}
	cards, err := s.svc.Plans.TasteDeck(r.Context(), req.Params, req.Previous, i18n.FromRequest(r), currentUser(r))
	if err != nil {
		s.fail(w, r, err)
		return
	}
	w.Header().Set("Cache-Control", "private, no-store")
	writeJSON(w, 200, cards)
}

func (s *Server) tasteInvite(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Deck []string `json:"deck"`
	}
	if !decode(w, r, 128<<10, &req) {
		return
	}
	id, err := s.svc.TastePairs.Start(r.Context(), req.Deck, tasteActor(w, r, true))
	if err != nil {
		s.fail(w, r, err)
		return
	}
	writeJSON(w, 201, map[string]string{"id": id})
}

func (s *Server) tasteRoom(w http.ResponseWriter, r *http.Request) {
	var room service.TasteRoom
	var err error
	id, l := r.PathValue("id"), i18n.FromRequest(r)
	actor := tasteActor(w, r, r.Method == http.MethodGet)
	if r.Method == http.MethodPut {
		var req struct {
			Likes []string `json:"likes"`
		}
		if !decode(w, r, 128<<10, &req) {
			return
		}
		room, err = s.svc.TastePairs.Vote(r.Context(), id, actor, req.Likes, l)
	} else {
		room, err = s.svc.TastePairs.Room(r.Context(), id, actor, l)
	}
	if err != nil {
		s.fail(w, r, err)
		return
	}
	writeJSON(w, 200, room)
}

func (s *Server) tastePlan(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Params planner.Params `json:"params"`
		Likes  []string       `json:"likes"`
		Passes []string       `json:"passes"`
		Pair   string         `json:"pair"`
	}
	if !decode(w, r, 128<<10, &req) {
		return
	}
	if req.Pair != "" {
		var err error
		req.Likes, req.Passes, err = s.svc.TastePairs.Choices(r.Context(), req.Pair, tasteActor(w, r, false))
		if err != nil {
			s.fail(w, r, err)
			return
		}
	}
	plan, err := s.svc.Plans.CreateTaste(r.Context(), req.Params, req.Likes, req.Passes, i18n.FromRequest(r), currentUser(r))
	if err != nil {
		s.fail(w, r, err)
		return
	}
	s.links(&plan)
	writeJSON(w, 201, plan)
}
