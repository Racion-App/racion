package seed

import (
	"regexp"
	"strings"
)

// VideoSource хранит ссылку и канал, по мотивам ролика которого составлен
// рецепт. Это редакционные данные, они не участвуют в расчёте порций.
type VideoSource struct {
	ID      string `json:"id"`
	URL     string `json:"source"`
	Channel string `json:"author"`
}

var youtubeWatch = regexp.MustCompile(`^https://www\.youtube\.com/watch\?v=[a-zA-Z0-9_-]{11}(&t=[0-9]{1,7}s)?$`)

func VideoSources() map[string]VideoSource {
	rows, err := load[VideoSource]("recipes_youtube.json")
	if err != nil {
		return nil
	}
	sources := make(map[string]VideoSource, len(rows))
	for _, row := range rows {
		row.Channel = strings.TrimSpace(row.Channel)
		if row.ID != "" && row.Channel != "" && youtubeWatch.MatchString(row.URL) {
			sources[row.ID] = row
		}
	}
	return sources
}
