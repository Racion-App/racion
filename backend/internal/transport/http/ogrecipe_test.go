package http

import (
	"image"
	"image/jpeg"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"racion/internal/service"
)

func TestOGRecipePhotoVersion(t *testing.T) {
	url := func(photo string) string { return recipeCardURL("https://racion.app", "pie", "ru", "RU", photo) }
	const orig = "https://racion.app/og/recipe/pie.jpg?l=ru&c=RU"
	if url("/images/recipes/pie.webp") != orig || url("") != orig {
		t.Fatal("changed static URL")
	}
	a, b := url("/media/recipe/old.webp"), url("/media/recipe/new.webp")
	if a == b || !strings.HasPrefix(a, orig+"&v=") || strings.Contains(a, "old.webp") {
		t.Fatal(a, b)
	}
}

func TestOGRecipeLocalImage(t *testing.T) {
	old := imagesDir
	t.Cleanup(func() { imagesDir = old })
	imagesDir = t.TempDir()
	s := &Server{svc: &service.Services{}}
	f, err := os.Create(filepath.Join(imagesDir, "pie.jpg"))
	if err != nil {
		t.Fatal(err)
	}
	if err := jpeg.Encode(f, image.NewRGBA(image.Rect(0, 0, 10, 8)), nil); err != nil {
		t.Fatal(err)
	}
	if err := f.Close(); err != nil {
		t.Fatal(err)
	}
	img := s.loadPhoto(t.Context(), "/images/pie.webp")
	if img == nil || img.Bounds().Size() != image.Pt(10, 8) {
		t.Fatal("missing local image")
	}
	for _, name := range []string{"", "/media/recipe/pie.webp", "https://example.com/pie.jpg", "/images/../pie.jpg"} {
		if s.loadPhoto(t.Context(), name) != nil {
			t.Error(name)
		}
	}
}
