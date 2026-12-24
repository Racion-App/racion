package config

import "testing"

func TestAnalyticsCountryConfig(t *testing.T) {
	for _, prefix := range []string{"METRIKA", "ANALYTICS"} {
		t.Setenv(prefix+"_OPT_OUT_RU", "1")
		for value, want := range map[string]string{"": "RU", "off": "off", "all": "all", "JP,US": "JP,US"} {
			t.Setenv(prefix+"_OPT_OUT_COUNTRIES", value)
			if got := optOutCountries(prefix); got != want {
				t.Errorf("%s %q: got %q", prefix, value, got)
			}
		}
	}
}
