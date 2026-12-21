package service

import (
	"context"
	"sync"
	"time"
)

// AdsMode хранится в одном ключе, чтобы смена режима была атомарной.
// Enabled по-прежнему означает разрешение на показ всей рекламы.
type AdsMode struct {
	Enabled   bool `json:"enabled"`
	KuperOnly bool `json:"kuperOnly"`
}

type Ads struct {
	settings SettingsRepo
	mu       sync.Mutex
	mode     AdsMode
	at       time.Time
}

func NewAds(settings SettingsRepo) *Ads { return &Ads{settings: settings} }

const adsKey = "ads.enabled"

// Рецепты и ссылки на магазины используют только общий выключатель.
func (a *Ads) Enabled(ctx context.Context) bool {
	return a.Mode(ctx).Enabled
}

func (a *Ads) Mode(ctx context.Context) AdsMode {
	a.mu.Lock()
	defer a.mu.Unlock()
	if time.Since(a.at) < 30*time.Second {
		return a.mode
	}
	v, err := a.settings.Get(ctx, adsKey)
	a.mode = AdsMode{Enabled: err == nil && v == "1", KuperOnly: err == nil && v == "kuper"}
	a.at = time.Now()
	return a.mode
}

func (a *Ads) SetEnabled(ctx context.Context, on bool) error {
	return a.SetMode(ctx, AdsMode{Enabled: on})
}

func (a *Ads) SetMode(ctx context.Context, mode AdsMode) error {
	v := "0"
	if mode.Enabled {
		v = "1"
		mode.KuperOnly = false
	} else if mode.KuperOnly {
		v = "kuper"
	}
	a.mu.Lock()
	defer a.mu.Unlock()
	if err := a.settings.Set(ctx, adsKey, v); err != nil {
		return err
	}
	a.mode, a.at = mode, time.Now()
	return nil
}
