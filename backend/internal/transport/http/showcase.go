package http

import (
	"net/url"
	"strings"
)

// Use the canonical path so filter parameters cannot change the active tab.
func showcaseNav(canonical, prefix string) string {
	u, err := url.Parse(canonical)
	if err != nil {
		return ""
	}
	section, _, _ := strings.Cut(strings.TrimPrefix(strings.TrimPrefix(u.Path, prefix), "/"), "/")
	switch section {
	case "recipes", "recipe", "cook", "preserves", "quick-pickles", "weaning":
		return "recipes"
	case "collections", "collection", "topic", "menu", "selection", "cocktails":
		return "collections"
	case "features", "kitchen", "assistant", "products":
		return "services"
	}
	return ""
}
