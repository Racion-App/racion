package http

import (
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestPotluckGuestCookie(t *testing.T) {
	req := httptest.NewRequest(http.MethodGet, "https://racion.app/api/potlucks/example", nil)
	w := httptest.NewRecorder()
	first := potluckActor(w, req, true)
	cookies := w.Result().Cookies()
	if first == "" || len(cookies) != 1 {
		t.Fatal("missing participant")
	}
	c := cookies[0]
	if !c.HttpOnly || !c.Secure || c.SameSite != http.SameSiteLaxMode || c.Path != "/api/potlucks" || first == c.Value {
		t.Fatal("participant credential must be private")
	}
	stranger := httptest.NewRecorder()
	if potluckActor(stranger, req, false) != "" || len(stranger.Result().Cookies()) > 0 {
		t.Fatal("write without an established browser")
	}
	if potluckActor(stranger, req, true) == first {
		t.Fatal("shared identity")
	}
	req.AddCookie(c)
	if potluckActor(httptest.NewRecorder(), req, false) != first {
		t.Fatal("returning guest not recognized")
	}
}
