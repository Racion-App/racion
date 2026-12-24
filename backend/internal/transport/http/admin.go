package http

import (
	"net/http"
	"strconv"

	"racion/internal/service"
)

// Админка: только для почт из ADMIN_EMAILS. Чужим — 404, чтобы не подсказывать, что ручка есть.

func (s *Server) adminOverview(w http.ResponseWriter, r *http.Request) {
	if s.requirePerm(w, r, service.PermStats) == nil {
		return
	}
	days, _ := strconv.Atoi(r.URL.Query().Get("days"))
	out, err := s.svc.Admin.Overview(r.Context(), days)
	if err != nil {
		s.fail(w, r, err)
		return
	}
	writeJSON(w, 200, out)
}

func (s *Server) adminQuizFunnel(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "private, no-store")
	if s.requirePerm(w, r, service.PermStats) == nil {
		return
	}
	out, err := s.svc.Admin.QuizFunnel(r.Context())
	if err != nil {
		s.fail(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, out)
}

func (s *Server) adminErrors(w http.ResponseWriter, r *http.Request) {
	if s.requirePerm(w, r, service.PermErrors) == nil {
		return
	}
	out, err := s.svc.Admin.Errors(r.Context())
	if err != nil {
		s.fail(w, r, err)
		return
	}
	writeJSON(w, 200, out)
}

func (s *Server) adminUsers(w http.ResponseWriter, r *http.Request) {
	if s.requirePerm(w, r, service.PermUsers) == nil {
		return
	}
	w.Header().Set("Cache-Control", "private, no-store")
	out, err := s.svc.Admin.Users(r.Context(), r.URL.Query().Get("q"))
	if err != nil {
		s.fail(w, r, err)
		return
	}
	writeJSON(w, 200, out)
}

func (s *Server) rsyaPolicy(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "private, no-store")
	disabled, err := s.svc.Admin.RSYADisabled(r.Context(), currentUser(r))
	if err != nil {
		s.fail(w, r, err)
		return
	}
	writeJSON(w, 200, map[string]bool{"enabled": !disabled})
}

func (s *Server) adminRSYAGroups(w http.ResponseWriter, r *http.Request) {
	if s.requirePerm(w, r, service.PermUsers) == nil {
		return
	}
	w.Header().Set("Cache-Control", "private, no-store")
	groups, err := s.svc.Admin.RSYAGroups(r.Context())
	if err != nil {
		s.fail(w, r, err)
		return
	}
	writeJSON(w, 200, groups)
}

func (s *Server) adminSetRSYA(w http.ResponseWriter, r *http.Request) {
	if s.requirePerm(w, r, service.PermUsers) == nil {
		return
	}
	var body struct {
		Disabled *bool `json:"disabled"`
	}
	if !decode(w, r, 1024, &body) {
		return
	}
	if body.Disabled == nil {
		writeErr(w, 400, "disabled is required")
		return
	}
	var err error
	if group := r.PathValue("group"); group != "" {
		err = s.svc.Admin.SetGroupRSYA(r.Context(), group, *body.Disabled)
	} else {
		err = s.svc.Admin.SetUserRSYA(r.Context(), r.PathValue("id"), *body.Disabled)
	}
	if err != nil {
		s.fail(w, r, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// adminLogs — последние записи из кольца: ?level=warn&n=200.
func (s *Server) adminLogs(w http.ResponseWriter, r *http.Request) {
	if s.requirePerm(w, r, service.PermLogs) == nil {
		return
	}
	n, _ := strconv.Atoi(r.URL.Query().Get("n"))
	if n <= 0 || n > 1000 {
		n = 200
	}
	level := r.URL.Query().Get("level")
	if level == "" {
		level = "info"
	}
	if s.logs == nil {
		writeJSON(w, 200, []any{})
		return
	}
	writeJSON(w, 200, s.logs.Last(n, level))
}
