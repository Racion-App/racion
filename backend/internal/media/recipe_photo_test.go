package media

import (
	"bytes"
	"errors"
	"image"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/gen2brain/webp"
)

func TestRecipePhoto(t *testing.T) {
	const key = "recipe/2026/12/1234567890abcdef12345678.webp"
	var pic bytes.Buffer
	if err := webp.Encode(&pic, image.NewRGBA(image.Rect(0, 0, 20, 16))); err != nil {
		t.Fatal(err)
	}
	var hits atomic.Int32
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Query().Has("location") {
			_, _ = w.Write([]byte("<LocationConstraint>us-east-1</LocationConstraint>"))
			return
		}
		hits.Add(1)
		if r.URL.Path != "/photos/"+key || r.Method != http.MethodGet {
			http.NotFound(w, r)
			return
		}
		w.Header().Set("Content-Type", "image/webp")
		w.Header().Set("Last-Modified", time.Now().UTC().Format(http.TimeFormat))
		w.Header().Set("ETag", `"test"`)
		_, _ = w.Write(pic.Bytes())
	}))
	defer server.Close()
	s, err := New(Config{Endpoint: strings.TrimPrefix(server.URL, "http://"), Bucket: "photos", PublicURL: "/media/"})
	if err != nil {
		t.Fatal(err)
	}
	for _, bad := range []string{"https://example.com/" + key, "/images/photo.jpg", "/media/../" + key, "/media/avatar/" + key, "/media/" + key + "?x=1"} {
		if _, err := s.RecipePhoto(t.Context(), bad); !errors.Is(err, ErrBadImage) {
			t.Errorf("accepted %q: %v", bad, err)
		}
	}
	if hits.Load() != 0 {
		t.Fatal("unexpected object request")
	}
	for _, prefix := range []string{"/media", "https://cdn.example.com/racion"} {
		s.public = prefix
		img, err := s.RecipePhoto(t.Context(), prefix+"/"+key)
		if err != nil {
			t.Fatal(err)
		}
		if img.Bounds().Size() != image.Pt(20, 16) {
			t.Fatal(img.Bounds())
		}
	}
	if hits.Load() != 2 {
		t.Fatal("missing photo request")
	}
}
