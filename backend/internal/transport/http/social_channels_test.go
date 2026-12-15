package http

import (
	"bytes"
	"html/template"
	"strings"
	"testing"

	"racion/internal/i18n"
)

func TestSocialChannelsInFooter(t *testing.T) {
	for _, lang := range i18n.Langs {
		var out bytes.Buffer
		err := pageTpl.ExecuteTemplate(&out, "foot", struct {
			pageLocale
			Base pageBase
		}{pageLocale: pageLocale{L: lang}})
		if err != nil {
			t.Fatalf("%s: %v", lang, err)
		}
		html := out.String()
		for _, channel := range []string{"vk", "telegram", "youtube", "dzen", "ok", "instagram"} {
			if strings.Count(html, `data-channel="`+channel+`"`) != 1 {
				t.Errorf("%s: expected one link for %s", lang, channel)
			}
		}
		for _, key := range []string{"community.title", "community.text"} {
			if text := i18n.T(lang, key); text == "" || text == key || !strings.Contains(html, template.HTMLEscapeString(text)) {
				t.Errorf("%s: missing %s", lang, key)
			}
		}
	}
}
