package seed

import (
	"errors"
	"io/fs"
	"testing"
)

func TestYouTubeWatchLinks(t *testing.T) {
	const watch = "https://www.youtube.com/watch?v=AbC9x56-_78"
	for _, s := range []string{watch, watch + "&t=124s"} {
		if !youtubeWatch.MatchString(s) {
			t.Errorf("missing valid video %q", s)
		}
	}
	for _, s := range []string{
		"http://www.youtube.com/watch?v=AbC9x56-_78",
		"https://www.youtube.com.example.org/watch?v=AbC9x56-_78",
		"https://www.youtube.com/watch?v=short",
		watch + "&list=other", watch + "&t=-1s", watch + "#other", watch + "\n",
	} {
		if youtubeWatch.MatchString(s) {
			t.Errorf("unexpected video %q", s)
		}
	}
}

func TestEmbeddedVideoSources(t *testing.T) {
	rows, err := load[VideoSource]("recipes_youtube.json")
	if errors.Is(err, fs.ErrNotExist) {
		t.Skip("catalog without video recipes")
	}
	if err != nil {
		t.Fatal(err)
	}
	sources := VideoSources()
	for _, row := range rows {
		if src, ok := sources[row.ID]; !ok || src != row {
			t.Errorf("check channel and watch link for %q", row.ID)
		}
	}
	if len(sources) != len(rows) {
		t.Fatalf("got %d sources for %d recipes", len(sources), len(rows))
	}
}
