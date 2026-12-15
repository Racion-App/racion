package service

import (
	"encoding/json"
	"fmt"
	"net/http"
	"slices"
	"testing"

	"go.uber.org/zap"
)

type indexNowTransport func(*http.Request) (*http.Response, error)

func (f indexNowTransport) RoundTrip(req *http.Request) (*http.Response, error) {
	return f(req)
}

func TestIndexNowAllBatches(t *testing.T) {
	x := NewIndexNow(nil, "https://example.org", zap.NewNop())
	x.key = "12345678"
	const count = 20007
	for i := 0; i < count; i++ {
		x.pending[fmt.Sprintf("%s/recipe/%d", x.base, i)] = struct{}{}
	}
	want := x.pending
	var sizes []int
	x.client.Transport = indexNowTransport(func(r *http.Request) (*http.Response, error) {
		defer r.Body.Close()
		var body struct {
			Host, Key, KeyLocation string
			URLList                []string
		}
		if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
			t.Fatal(err)
		}
		if body.Host != "example.org" || body.Key != x.key || body.KeyLocation != x.base+"/"+x.key+".txt" {
			t.Fatal("wrong verification data")
		}
		sizes = append(sizes, len(body.URLList))
		for _, u := range body.URLList {
			if _, ok := want[u]; !ok {
				t.Fatalf("unexpected or repeated URL: %s", u)
			}
			delete(want, u)
		}
		return &http.Response{StatusCode: 202, Body: http.NoBody}, nil
	})
	x.flush()
	x.flush()
	if len(want) != 0 || !slices.Equal(sizes, []int{10000, 10000, 7}) {
		t.Fatalf("remaining %d, batch sizes %v", len(want), sizes)
	}
}
