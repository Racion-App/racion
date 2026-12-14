package metrika

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
	"testing"
	"time"
)

type promoTransport func(*http.Request) (*http.Response, error)

func (f promoTransport) RoundTrip(req *http.Request) (*http.Response, error) { return f(req) }

func TestPromotion(t *testing.T) {
	c := New("123", "test")
	if err := c.LoadPostTitles(`{"nas_opyat_net/ep01":"Первый выпуск"}`); err != nil {
		t.Fatal(err)
	}
	c.goals = []goalDef{{key: "table_built", id: 12}, {key: "plan_created", id: 34}}
	c.goalsAt = time.Now()
	calls := 0
	c.http.Transport = promoTransport(func(r *http.Request) (*http.Response, error) {
		calls++
		q := r.URL.Query()
		if q.Get("include_undefined") != "true" || q.Get("metrics") != "ym:s:visits,ym:s:bounceRate,ym:s:goal34visits,ym:s:goal12visits" {
			t.Fatal(q)
		}
		d1, _ := time.Parse(time.DateOnly, q.Get("date1"))
		d2, _ := time.Parse(time.DateOnly, q.Get("date2"))
		if d2.Sub(d1) != 6*24*time.Hour || q.Get("date2") != time.Now().In(Moscow).AddDate(0, 0, -1).Format(time.DateOnly) {
			t.Fatal(q)
		}
		body := `{"total_rows":7,"data":[
   {"dimensions":[{"name":"OK"},{"name":"nas_opyat_net"},{"name":"ep01"},{"id":"vkontakte"},{},{},{"id":"no"}],"metrics":[3,33.333333,2,1]},
   {"dimensions":[{"name":"ok"},{"name":"nas_opyat_net"},{"name":"ep01"},{},{},{},{"id":"yes"}],"metrics":[2,100,0,0]},
   {"dimensions":[{},{},{},{"id":"vkontakte"},{},{},{"id":"yes"}],"metrics":[10,0,7,0]},
   {"dimensions":[{},{},{},{},{"id":"telegram"},{},{"id":"yes"}],"metrics":[2,0,1,1]},
   {"dimensions":[{},{"name":"secret"},{"name":"x@y.net"},{},{},{"name":"m.vk.com"},{"id":"no"}],"metrics":[1,0,1,0]},
   {"dimensions":[{},{},{},{},{},{"name":"fakevk.com"},{"id":"no"}],"metrics":[9,0,2,0]},
   {"dimensions":[{"name":"other"},{},{},{"id":"vkontakte"},{},{},{}],"metrics":[9,0,2,0]}
  ]}`
		return &http.Response{StatusCode: 200, Body: io.NopCloser(strings.NewReader(body))}, nil
	})
	out, err := c.Promotion(context.Background(), 7)
	if err != nil {
		t.Fatal(err)
	}
	if !out.HasPlans || !out.HasTables || out.Partial || len(out.Rows) != 3 {
		t.Fatal(out)
	}
	ok, tg, vk := out.Rows[0], out.Rows[1], out.Rows[2]
	if ok.Source != "ok" || ok.Title != "Первый выпуск" || ok.Visits != 5 || ok.Bounces != 3 || ok.Returning != 3 || ok.Plans != 2 || ok.Tables != 1 {
		t.Fatal(ok)
	}
	if tg.Source != "telegram" || tg.Visits != 2 || vk.Source != "vk" || vk.Visits != 11 || vk.Content != "" || vk.Campaign != "" {
		t.Fatal(tg, vk)
	}
	if again, err := c.Promotion(context.Background(), 7); again != out || err != nil || calls != 1 {
		t.Fatal("cache", err)
	}
	if _, err := c.Promotion(context.Background(), 365); err == nil || calls != 1 {
		t.Fatal("invalid period")
	}
}

func TestPromotionUnavailableGoals(t *testing.T) {
	for _, tc := range []struct {
		metrics string
		tables  bool
		want    int
	}{{"2,0", false, 0}, {"2,0,1", true, 1}} {
		var r report
		if err := json.Unmarshal([]byte(fmt.Sprintf(`{"data":[{"dimensions":[{"name":"tg"},{"name":"winter_table"},{"name":"card003"},{},{},{},{}],"metrics":[%s]}]}`, tc.metrics)), &r); err != nil {
			t.Fatal(err)
		}
		out := Promotion{HasTables: tc.tables}
		if err := out.aggregate(r, nil); err != nil || len(out.Rows) != 1 || out.Rows[0].Tables != tc.want || out.Rows[0].Title != "" || out.Rows[0].Content != "card003" || out.HasPlans {
			t.Fatal(out, err)
		}
		out.HasPlans = true
		if err := out.aggregate(r, nil); err == nil {
			t.Fatal("missing metrics")
		}
	}
}

func TestPostTags(t *testing.T) {
	titles := map[string]string{"nas_opyat_net/ep04": "title"}
	for _, v := range []string{"ep04", "ep04Нас", "ep04«Нас"} {
		if postTag("ok", "nas_opyat_net", v, titles) != "ep04" {
			t.Fatal(v)
		}
	}
	if postTag("ok", "profile", "cover", titles) != "" ||
		postTag("ok", "nas_opyat_net", "ep99«Нас", titles) != "" ||
		postTag("tg", "other", "private@example.test", titles) != "" {
		t.Fatal("invalid tag")
	}
}
