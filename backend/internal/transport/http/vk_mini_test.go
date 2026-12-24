package http

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"net/http"
	"net/http/httptest"
	"strconv"
	"strings"
	"testing"
	"time"

	"racion/internal/domain"
	"racion/internal/planner"
	"racion/internal/service"
)

// Fixtures are issued only with a local test key.
func TestVKMiniLaunch(t *testing.T) {
	const key = "test-key-not-for-deployment"
	now := time.Unix(1780000000, 0)
	const fields = "vk_app_id=54990418&vk_platform=mobile_web&vk_ref=menu%2Fhome&vk_ts=1780000000&vk_user_id=203"
	sign := func(input string) string {
		mac := hmac.New(sha256.New, []byte(key))
		mac.Write([]byte(input))
		return "&sign=" + base64.RawURLEncoding.EncodeToString(mac.Sum(nil))
	}
	raw := "vk_user_id=203&vk_ts=1780000000&vk_platform=mobile_web&vk_ref=menu%2Fhome&vk_app_id=54990418&ref=ignored" + sign(fields)
	if got := vkMiniID(raw, key, now); got != "203" {
		t.Fatalf("expected signed user 203, got %q", got)
	}
	for _, test := range []struct {
		name, raw, key string
		at             time.Time
	}{
		{"disabled", raw, "", now},
		{"unsigned", fields, key, now},
		{"expired", raw, key, now.Add(3 * time.Hour)},
		{"future", raw, key, now.Add(-2 * time.Minute)},
		{"duplicate", raw + "&vk_user_id=203", key, now},
		{"duplicate signature", raw + sign(fields), key, now},
		{"changed user", strings.Replace(raw, "203", "204", 1), key, now},
	} {
		if vkMiniID(test.raw, test.key, test.at) != "" {
			t.Errorf("%s should fail", test.name)
		}
	}
	for _, input := range []string{strings.Replace(fields, "54990418", "100", 1), strings.Replace(fields, "203", "0", 1)} {
		if vkMiniID(input+sign(input), key, now) != "" {
			t.Error("wrong application or guest")
		}
	}
}

func TestVKMiniGuestDoesNotInheritSiteLogin(t *testing.T) {
	for _, key := range []string{"", "fixture"} {
		s := &Server{lim: newLimits()}
		mux := http.NewServeMux()
		s.vkRoutes(mux, key)
		for _, route := range []string{"GET /api/vk/weeks", "POST /api/vk/plans", "POST /api/vk/account", "GET /api/vk/plans/sample/checks", "POST /api/vk/plans/sample/save"} {
			method, path, _ := strings.Cut(route, " ")
			req := httptest.NewRequest(method, path, nil)
			req.AddCookie(&http.Cookie{Name: sessionCookie, Value: "site-fixture"})
			res := httptest.NewRecorder()
			mux.ServeHTTP(res, req)
			if res.Code != 401 || res.Header().Get("Set-Cookie") != "" || !strings.Contains(res.Header().Get("Cache-Control"), "no-store") {
				t.Errorf("wrong guest response for %s: %d", route, res.Code)
			}
		}
	}
}

type vkMiniUsers struct {
	service.UserRepo
	linked  map[string]domain.User
	created int
}

func (u *vkMiniUsers) ByOAuth(_ context.Context, provider, id string) (domain.User, error) {
	if row, ok := u.linked[id]; ok && provider == "vk" {
		return row, nil
	}
	return domain.User{}, domain.ErrNotFound
}
func (u *vkMiniUsers) EnsureVKUser(_ context.Context, id string) error {
	u.created++
	u.linked[id] = domain.User{ID: "new", Name: "New VK user"}
	return nil
}

type vkMiniPlans struct{ service.PlanRepo }

func (vkMiniPlans) ByUser(_ context.Context, id string) ([]domain.PlanSummary, error) {
	if id == "existing" {
		return []domain.PlanSummary{{Title: "Saved week"}}, nil
	}
	return []domain.PlanSummary{}, nil
}

func TestVKMiniAutomaticEntry(t *testing.T) {
	const key = "vk-entry-fixture"
	users := &vkMiniUsers{linked: map[string]domain.User{"703": {ID: "existing", Name: "Site VK user"}}}
	srv := &Server{lim: newLimits(), svc: service.New(service.Repos{Users: users, Plans: vkMiniPlans{}}, planner.NewCatalogRef(&planner.Catalog{}), "", "")}
	mux := http.NewServeMux()
	srv.vkRoutes(mux, key)
	enter := func(id string, expected string, created int) {
		t.Helper()
		raw := "vk_app_id=" + vkMiniAppID + "&vk_ts=" + strconv.FormatInt(time.Now().Unix(), 10) + "&vk_user_id=" + id
		mac := hmac.New(sha256.New, []byte(key))
		mac.Write([]byte(raw))
		req := httptest.NewRequest(http.MethodPost, "/api/vk/account?lang=ru", strings.NewReader(`{"create":true}`))
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("Authorization", "VKMini "+raw+"&sign="+base64.RawURLEncoding.EncodeToString(mac.Sum(nil)))
		res := httptest.NewRecorder()
		mux.ServeHTTP(res, req)
		if res.Code != 200 || !strings.Contains(res.Body.String(), expected) || users.created != created || res.Header().Get("Set-Cookie") != "" {
			t.Fatalf("unexpected result for %s: HTTP %d, created=%d", id, res.Code, users.created)
		}
	}
	enter("703", "Saved week", 0)
	enter("704", "New VK user", 1)
	enter("704", "New VK user", 1)
	enter("703", "Saved week", 1)
}
