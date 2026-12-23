package http

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"net/http"
	"strconv"
	"strings"

	"racion/internal/domain"
	"racion/internal/i18n"
	"racion/internal/planner"
	"racion/internal/service"
)

// В общей ссылке только id стола. Ключ участника остаётся в HttpOnly cookie,
// в базе храним хеш, а другим участникам отдаём только имя.
func potluckActor(w http.ResponseWriter, r *http.Request, issue bool) string {
	return participant(w, r, issue, "racion_potluck", "/api/potlucks", 180)
}

func participant(w http.ResponseWriter, r *http.Request, issue bool, key, path string, days int) string {
	// Внутри VK это сторонний контекст. Для участника общего стола или
	// парного выбора используем отдельную cookie в разделе верхнего сайта.
	// Заголовок выбирает хранилище, он не подтверждает личность участника.
	secure := r.TLS != nil || strings.EqualFold(r.Header.Get("X-Forwarded-Proto"), "https")
	site := r.Header.Get("Sec-Fetch-Site")
	frame := secure && r.Header.Get("X-Racion-VK") == "iframe" && (site == "" || site == "same-origin")
	sameSite := http.SameSiteLaxMode
	if frame {
		key += "_vk"
		sameSite = http.SameSiteNoneMode
	}
	cookie, err := r.Cookie(key)
	var token string
	if err == nil && len(cookie.Value) == 64 {
		if _, err := hex.DecodeString(cookie.Value); err == nil {
			token = cookie.Value
		}
	}
	if token == "" {
		if !issue {
			return ""
		}
		var secret [32]byte
		rand.Read(secret[:])
		token = hex.EncodeToString(secret[:])
		http.SetCookie(w, &http.Cookie{Name: key, Value: token, Path: path, HttpOnly: true,
			Secure: secure, SameSite: sameSite, Partitioned: frame, MaxAge: days * 24 * 60 * 60})
	}
	sum := sha256.Sum256([]byte(token))
	return hex.EncodeToString(sum[:])
}

// До 60 пар идентификатор–порции плюс название стола.
const potluckBodyLimit = 16 << 10

func (s *Server) potluckMenu(r *http.Request, onlyRecipes bool) (planner.PotluckMenu, error) {
	q := r.URL.Query()
	lang := i18n.FromRequest(r)
	if onlyRecipes && q.Has("plan") {
		return planner.PotluckMenu{}, domain.ErrBadInput
	}
	if id := q.Get("plan"); id != "" {
		return s.svc.Plans.PotluckMenu(r.Context(), id, lang)
	}
	variant := q.Get("variant")
	if variant == "" {
		variant = "6"
	}
	country, ok := countryValid(q.Get("country"))
	if !ok {
		country = planner.CountryOf(langCountry(lang))
	}
	for _, v := range feastVariants {
		if variant != v.Key {
			continue
		}
		guests := v.Guests
		if values, present := q["guests"]; present {
			n, err := strconv.Atoi(q.Get("guests"))
			if len(values) != 1 || err != nil || n < 1 || n > 40 {
				return planner.PotluckMenu{}, domain.ErrBadInput
			}
			guests = n
		}
		// Для своего стола берём из шаблона только число гостей. В том числе
		// не добавляем в покупки напитки и продукты праздничного меню.
		if onlyRecipes {
			return planner.PotluckMenu{
				Guests: guests, Lang: lang, Title: i18n.T(lang, "potluck.title"),
			}, nil
		}
		plan, ok := s.feastPlanForGuests(v, pageLocale{L: lang, P: prefix(lang), Country: country}, guests)
		if !ok {
			break
		}
		menu, ok := s.catalog.PotluckMenu(plan, lang)
		if ok {
			return menu, nil
		}
	}
	return planner.PotluckMenu{}, domain.ErrBadInput
}

func (s *Server) startPotluck(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "private, no-store")
	var input struct {
		Title       string                  `json:"title"`
		Recipes     []planner.PotluckRecipe `json:"recipes"`
		OnlyRecipes bool                    `json:"onlyRecipes"`
	}
	if r.Method == http.MethodPost {
		if !strings.HasPrefix(r.Header.Get("Content-Type"), "application/json") {
			writeErr(w, 415, "json required")
			return
		}
		// Старые страницы создают стол без тела запроса.
		if r.ContentLength != 0 && !decode(w, r, potluckBodyLimit, &input) {
			return
		}
	}
	menu, err := s.potluckMenu(r, input.OnlyRecipes)
	if err != nil {
		s.fail(w, r, err)
		return
	}
	if (input.OnlyRecipes || len(input.Recipes) > 0) && !s.svc.Catalog.Base().AddPotluckRecipes(&menu, input.Recipes, i18n.FromRequest(r)) {
		s.fail(w, r, domain.ErrBadInput)
		return
	}
	var actor string
	status := http.StatusOK
	if r.Method == http.MethodPost {
		actor = potluckActor(w, r, true)
		status = http.StatusCreated
	}
	board, err := s.svc.Potlucks.StartNamed(r.Context(), menu, actor, input.Title)
	if err != nil {
		s.fail(w, r, err)
		return
	}
	writeJSON(w, status, board)
}

func (s *Server) potluck(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "private, no-store")
	var change *service.PotluckChange
	if r.Method == http.MethodPut {
		change = &service.PotluckChange{Lang: i18n.FromRequest(r)}
		if !decode(w, r, potluckBodyLimit, change) {
			return
		}
	}
	actor := potluckActor(w, r, change == nil)
	board, err := s.svc.Potlucks.Board(r.Context(), r.PathValue("id"), actor, change)
	if err != nil {
		s.fail(w, r, err)
		return
	}
	writeJSON(w, 200, board)
}

func (s *Server) ogPotluck(w http.ResponseWriter, r *http.Request) {
	l := i18n.FromRequest(r)
	id := r.PathValue("id")
	if !service.IsPlanID(id) {
		http.NotFound(w, r)
		return
	}
	base := s.baseURL(r)
	s.writeOG(w, ogData{Lang: string(l), Locale: ogLocale(l), Brand: i18n.T(l, "page.brand"), Title: i18n.T(l, "potluck.title"),
		Description: i18n.T(l, "potluck.invite"), URL: base + "/potluck/" + id, Image: brandOG(base, l)})
}
