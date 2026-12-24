package http

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"errors"
	"net/http"
	"net/url"
	"sort"
	"strconv"
	"strings"
	"time"

	"racion/internal/domain"
)

const vkMiniAppID = "54990418"

// Verify the original encoded vk_* fields, in key order, as sent by VK.
// https://github.com/VKCOM/vk-apps-launch-params
func vkMiniID(raw, secret string, now time.Time) string {
	if secret == "" || len(raw) > 8192 {
		return ""
	}
	fields := map[string]string{}
	var signed []string
	for _, pair := range strings.Split(raw, "&") {
		key, value, ok := strings.Cut(pair, "=")
		if !strings.HasPrefix(key, "vk_") && key != "sign" {
			continue
		}
		if !ok || strings.ContainsAny(key, "%+ ;") {
			return ""
		}
		if _, duplicate := fields[key]; duplicate {
			return ""
		}
		if _, err := url.QueryUnescape(value); err != nil {
			return ""
		}
		fields[key] = value
		if key != "sign" {
			signed = append(signed, pair)
		}
	}
	if fields["vk_app_id"] != vkMiniAppID {
		return ""
	}
	id, err := strconv.ParseInt(fields["vk_user_id"], 10, 64)
	if err != nil || id <= 0 || strconv.FormatInt(id, 10) != fields["vk_user_id"] {
		return ""
	}
	ts, err := strconv.ParseInt(fields["vk_ts"], 10, 64)
	if err != nil || ts < now.Add(-2*time.Hour).Unix() || ts > now.Add(time.Minute).Unix() {
		return ""
	}
	sort.Slice(signed, func(i, j int) bool {
		a, _, _ := strings.Cut(signed[i], "=")
		b, _, _ := strings.Cut(signed[j], "=")
		return a < b
	})
	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write([]byte(strings.Join(signed, "&")))
	expected := base64.RawURLEncoding.EncodeToString(mac.Sum(nil))
	if !hmac.Equal([]byte(fields["sign"]), []byte(expected)) {
		return ""
	}
	return fields["vk_user_id"]
}

// Only this restricted set of endpoints accepts a VK launch. Never issue a site
// cookie or accept a site login in place of a verified launch, even in a WebView.
func (s *Server) vkRoutes(mux *http.ServeMux, secret string) {
	mux.HandleFunc("GET /api/vk/status", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "private, no-store")
		writeJSON(w, 200, map[string]bool{"enabled": secret != ""})
	})
	protected := func(next http.HandlerFunc) http.HandlerFunc {
		return func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Cache-Control", "private, no-store")
			raw, ok := strings.CutPrefix(r.Header.Get("Authorization"), "VKMini ")
			if !ok || len(r.Header.Values("Authorization")) != 1 {
				writeErr(w, 401, "Откройте приложение заново через VK.")
				return
			}
			id := vkMiniID(raw, secret, time.Now())
			if id == "" {
				writeErr(w, 401, "Откройте приложение заново через VK.")
				return
			}
			create := false
			if r.Method == http.MethodPost && r.URL.Path == "/api/vk/account" {
				var in struct {
					Create bool `json:"create"`
				}
				if !decode(w, r, 1024, &in) {
					return
				}
				create = in.Create
			}
			u, err := s.svc.Accounts.VKMiniUser(r.Context(), id, create)
			if errors.Is(err, domain.ErrNotFound) {
				writeErr(w, 401, "Войдите через VK.")
				return
			}
			if err != nil {
				s.fail(w, r, err)
				return
			}
			if plan := r.PathValue("id"); plan != "" && !strings.HasSuffix(r.URL.Path, "/save") && !s.svc.Plans.CanSeeNames(r.Context(), plan, &u) {
				writeErr(w, 404, "Неделя недоступна.")
				return
			}
			next(w, r.WithContext(context.WithValue(r.Context(), userKey, &u)))
		}
	}
	mux.HandleFunc("POST /api/vk/account", s.limited(s.lim.write, protected(s.vkAccount)))
	mux.HandleFunc("GET /api/vk/weeks", protected(s.myPlans))
	mux.HandleFunc("POST /api/vk/plans", s.limited(s.lim.build, protected(s.createPlan)))
	mux.HandleFunc("GET /api/vk/plans/{id}", protected(s.getPlan))
	mux.HandleFunc("POST /api/vk/plans/{id}/swap", s.limited(s.lim.build, protected(s.swap)))
	mux.HandleFunc("GET /api/vk/plans/{id}/checks", protected(s.planChecks))
	mux.HandleFunc("PUT /api/vk/plans/{id}/checks", s.limited(s.lim.write, protected(s.setCheck)))
	mux.HandleFunc("POST /api/vk/plans/{id}/save", s.limited(s.lim.write, protected(s.vkSaveWeek)))
}

func (s *Server) vkAccount(w http.ResponseWriter, r *http.Request) {
	u := currentUser(r)
	weeks, err := s.svc.Plans.Mine(r.Context(), u.ID)
	if err != nil {
		s.fail(w, r, err)
		return
	}
	writeJSON(w, 200, map[string]any{"name": u.Name, "weeks": weeks})
}
func (s *Server) vkSaveWeek(w http.ResponseWriter, r *http.Request) {
	if err := s.svc.Plans.SaveGuestWeek(r.Context(), r.PathValue("id"), currentUser(r).ID); err != nil {
		s.fail(w, r, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
