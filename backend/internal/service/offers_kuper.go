package service

import (
	"net/url"
	"regexp"
	"strings"

	"racion/internal/domain"
)

const kuperOfferID = "kuper-b2c"

var (
	kuperErid = regexp.MustCompile(`^[a-zA-Z0-9]{8,64}$`)
	kuperHost = regexp.MustCompile(`^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]([a-z0-9-]{0,61}[a-z0-9])?$`)
)

// Сохраняем исходную ссылку кампании целиком. Ссылку и erid проверяем и при
// показе, поскольку в хранилище могут остаться записи от предыдущей версии.
func validateKuperOffer(x domain.Offer) error {
	switch {
	case x.Country != "RU":
		return domain.Invalid("admin.offers.err.country")
	case x.Place != "cart" || !x.Affiliate:
		return domain.Invalid("admin.offers.err.place")
	case !x.Active && x.URL == "" && x.Erid == "":
		return nil
	case !kuperErid.MatchString(x.Erid):
		return domain.Invalid("admin.offers.err.erid")
	}
	u, err := url.Parse(x.URL)
	if err != nil || u.Scheme != "https" || u.User != nil || strings.ContainsAny(x.URL, " \\") {
		return domain.Invalid("admin.offers.err.url")
	}
	host := strings.TrimSuffix(strings.ToLower(u.Hostname()), ".")
	if !kuperHost.MatchString(host) || host == "kuper.ru" || host == "www.kuper.ru" ||
		host == "m.kuper.ru" || host == "cpa.kuper.ru" || strings.HasSuffix(host, ".cpa.kuper.ru") {
		return domain.Invalid("admin.offers.err.url")
	}
	decoded, err := url.PathUnescape(x.URL)
	if err != nil || strings.ContainsAny(decoded, "{}\r\n") {
		return domain.Invalid("admin.offers.err.url")
	}
	params, err := url.ParseQuery(u.RawQuery)
	if err != nil || len(params["erid"]) != 1 || params.Get("erid") != x.Erid {
		return domain.Invalid("admin.offers.err.erid")
	}
	for k := range params {
		if k != "erid" && strings.EqualFold(k, "erid") {
			return domain.Invalid("admin.offers.err.erid")
		}
	}
	return nil
}
