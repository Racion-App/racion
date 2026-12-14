package metrika

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"net/url"
	"regexp"
	"sort"
	"strings"
	"time"
)

// LoadPostTitles настраивает подписи utm_campaign/utm_content при запуске сервера.
// Без словаря отчёт показывает сами метки.
func (c *Client) LoadPostTitles(raw string) error {
	var titles map[string]string
	if err := json.Unmarshal([]byte(raw), &titles); err != nil {
		return err
	}
	c.mu.Lock()
	c.postTitles = titles
	c.promotion = nil
	c.mu.Unlock()
	return nil
}

type Promotion struct {
	From      string         `json:"from"`
	To        string         `json:"to"`
	Fetched   time.Time      `json:"fetched"`
	HasPlans  bool           `json:"hasPlans"`
	HasTables bool           `json:"hasTables"`
	Partial   bool           `json:"partial"`
	Rows      []PromotionRow `json:"rows"`
}

// Строки не пересекаются. Без utm_content визит идёт только в итог площадки.
type PromotionRow struct {
	Source    string `json:"source"`
	Campaign  string `json:"campaign,omitempty"`
	Content   string `json:"content,omitempty"`
	Title     string `json:"title,omitempty"`
	Visits    int    `json:"visits"`
	Returning int    `json:"returning"`
	Bounces   int    `json:"bounces"`
	Plans     int    `json:"plans"`
	Tables    int    `json:"tables"`
}

func (c *Client) Promotion(ctx context.Context, days int) (*Promotion, error) {
	if !c.Enabled() || (days != 7 && days != 14 && days != 30) {
		return nil, errors.New("metrika: invalid promotion request")
	}
	now := time.Now().In(Moscow)
	to := now.AddDate(0, 0, -1).Format(time.DateOnly)
	c.mu.Lock()
	cached := c.promotion[days]
	titles := c.postTitles
	c.mu.Unlock()
	if cached != nil && cached.To == to && now.Sub(cached.Fetched) < 10*time.Minute {
		return cached, nil
	}
	out := &Promotion{From: now.AddDate(0, 0, -days).Format(time.DateOnly), To: to, Fetched: now}
	defs, err := c.goalDefs(ctx)
	if err != nil {
		return nil, err
	}
	metrics := []string{"ym:s:visits", "ym:s:bounceRate"}
	// Считаем визиты с целью. Два меню за один визит дают одну конверсию.
	for _, key := range []string{"plan_created", "table_built"} {
		for _, g := range defs {
			if g.key == key {
				metrics = append(metrics, fmt.Sprintf("ym:s:goal%dvisits", g.id))
				if key == "plan_created" {
					out.HasPlans = true
				} else {
					out.HasTables = true
				}
				break
			}
		}
	}
	q := url.Values{
		"metrics":    {strings.Join(metrics, ",")},
		"dimensions": {"ym:s:lastUTMSource,ym:s:lastUTMCampaign,ym:s:lastUTMContent,ym:s:lastSocialNetwork,ym:s:lastMessenger,ym:s:lastReferalSource,ym:s:isNewUser"},
		"date1":      {out.From}, "date2": {out.To}, "limit": {"10000"}, "include_undefined": {"true"},
	}
	var res struct {
		report
		TotalRows int  `json:"total_rows"`
		Sampled   bool `json:"sampled"`
	}
	if err := c.get(ctx, "/stat/v1/data", q, &res); err != nil {
		return nil, err
	}
	out.Partial = res.Sampled || res.TotalRows > len(res.Data)
	if err := out.aggregate(res.report, titles); err != nil {
		return nil, err
	}
	c.mu.Lock()
	if c.promotion == nil {
		c.promotion = map[int]*Promotion{}
	}
	c.promotion[days] = out
	c.mu.Unlock()
	return out, nil
}

// Только шесть площадок проекта. Не отдаём произвольные адреса входа и рефереры.
func socialSource(v string) string {
	switch strings.ToLower(strings.TrimSpace(v)) {
	case "vk", "vkontakte", "vk.ru", "vk.com":
		return "vk"
	case "ok", "odnoklassniki", "ok.ru":
		return "ok"
	case "telegram", "tg", "t.me", "telegram.me":
		return "telegram"
	case "ig", "instagram", "instagram.com":
		return "instagram"
	case "dzen", "dz", "zen", "dzen.ru", "zen.yandex.ru":
		return "dzen"
	case "youtube", "yt", "youtube.com", "youtu.be":
		return "youtube"
	}
	return ""
}

func referralSource(host string) string {
	host = strings.TrimSuffix(strings.ToLower(host), ".")
	for _, domain := range []string{"vk.ru", "vk.com", "ok.ru", "t.me", "telegram.me", "instagram.com", "dzen.ru", "zen.yandex.ru", "youtube.com", "youtu.be"} {
		if host == domain || strings.HasSuffix(host, "."+domain) {
			return socialSource(domain)
		}
	}
	return ""
}

var marketingTag = regexp.MustCompile("^[a-z0-9][a-z0-9_-]{0,47}$")

func cleanTag(tag string) string {
	tag = strings.ToLower(strings.TrimSpace(tag))
	if !marketingTag.MatchString(tag) || idSegment.MatchString("/"+tag) {
		return ""
	}
	return tag
}

func postTag(source, campaign, raw string, titles map[string]string) string {
	if campaign == "profile" {
		return ""
	}
	// В ОК предпросмотр иногда склеивает ep04 с началом следующей строки «Нас опять нет».
	// Исправляем только известные метки этой серии.
	if source == "ok" && campaign == "nas_opyat_net" {
		candidate := strings.TrimSuffix(strings.TrimSuffix(raw, "Нас"), "«")
		if titles[campaign+"/"+candidate] != "" {
			return candidate
		}
	}
	return cleanTag(raw)
}

func (out *Promotion) aggregate(r report, titles map[string]string) error {
	nMetrics := 2
	if out.HasPlans {
		nMetrics++
	}
	if out.HasTables {
		nMetrics++
	}
	type key struct{ source, campaign, content string }
	groups := map[key]*PromotionRow{}
	for _, d := range r.Data {
		dim, m := d.Dimensions, d.Metrics
		if len(dim) != 7 || len(m) != nMetrics {
			return errors.New("metrika: incomplete promotion report")
		}
		source := socialSource(dim[0].Name)
		if dim[0].Name == "" {
			source = socialSource(fmt.Sprint(dim[3].ID))
			if source == "" {
				source = socialSource(fmt.Sprint(dim[4].ID))
			}
			if source == "" {
				source = referralSource(dim[5].Name)
			}
		}
		if source == "" {
			continue
		}
		campaign := cleanTag(dim[1].Name)
		k := key{source: source, content: postTag(source, campaign, dim[2].Name, titles)}
		if k.content != "" {
			k.campaign = campaign
		}
		row := groups[k]
		if row == nil {
			row = &PromotionRow{Source: k.source, Campaign: k.campaign, Content: k.content, Title: titles[k.campaign+"/"+k.content]}
			groups[k] = row
		}
		row.Visits += int(m[0])
		if dim[6].ID == "no" {
			row.Returning += int(m[0])
		}
		row.Bounces += int(math.Round(m[0] * m[1] / 100))
		if out.HasPlans {
			row.Plans += int(m[2])
		}
		if out.HasTables {
			row.Tables += int(m[len(m)-1])
		}
	}
	out.Rows = make([]PromotionRow, 0, len(groups))
	for _, row := range groups {
		out.Rows = append(out.Rows, *row)
	}
	sort.Slice(out.Rows, func(i, j int) bool {
		a, b := out.Rows[i], out.Rows[j]
		if a.Source != b.Source {
			return a.Source < b.Source
		}
		if a.Campaign != b.Campaign {
			return a.Campaign < b.Campaign
		}
		return a.Content < b.Content
	})
	return nil
}
