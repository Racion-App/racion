package service

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"net/mail"
	"racion/internal/i18n"
	"slices"
	"strings"
	"time"

	"golang.org/x/crypto/bcrypt"

	"racion/internal/domain"
	letters "racion/internal/mail"
	"racion/internal/planner"
)

const SessionTTL = 90 * 24 * time.Hour

// Accounts — регистрация, вход, профиль, нелюбимые рецепты, история покупок.
type Accounts struct {
	users     UserRepo
	resets    ResetRepo
	sessions  SessionRepo
	mailer    Mailer // nil — письма не шлём (восстановление пароля недоступно)
	baseURL   string
	plans     PlanRepo
	dislikes  DislikeRepo
	purchases PurchaseRepo
	catalog   *planner.CatalogRef
	mediaOwns func(url string) bool                                         // ссылка ведёт в наше хранилище фото
	importPic func(ctx context.Context, userID, src string) (string, error) // аватар от внешнего сервиса → наше хранилище
}

// SetAvatarImporter — как забирать аватар у провайдера входа (CSP не пускает чужие картинки).
func (a *Accounts) SetAvatarImporter(f func(ctx context.Context, userID, src string) (string, error)) {
	a.importPic = f
}

type Credentials struct {
	Email    string    `json:"email"`
	Password string    `json:"password"`
	Name     string    `json:"name"`
	Lang     i18n.Lang `json:"-"` // язык приветственного письма — язык страницы, с которой регистрируются
}

func (c *Credentials) clean() error {
	c.Email = strings.ToLower(strings.TrimSpace(c.Email))
	c.Name = strings.TrimSpace(c.Name)
	if _, err := mail.ParseAddress(c.Email); err != nil || len(c.Email) > 200 {
		return domain.Invalid("auth.bad_email")
	}
	if len(c.Password) < 8 {
		return domain.Invalid("auth.short_password")
	}
	if len(c.Password) > 200 {
		return domain.Invalid("auth.long_password")
	}
	if len(c.Name) > 80 {
		c.Name = c.Name[:80]
	}
	return nil
}

func newToken() string {
	b := make([]byte, 32)
	_, _ = rand.Read(b)
	return hex.EncodeToString(b)
}

// Register создаёт аккаунт и сессию; claimPlan — гостевой план, который надо привязать к аккаунту.
func (a *Accounts) Register(ctx context.Context, c Credentials, claimPlan string) (domain.User, domain.Session, error) {
	if err := c.clean(); err != nil {
		return domain.User{}, domain.Session{}, err
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(c.Password), bcrypt.DefaultCost)
	if err != nil {
		return domain.User{}, domain.Session{}, domain.Internal("hash", err)
	}
	u, err := a.users.Create(ctx, c.Email, string(hash), c.Name)
	if errors.Is(err, domain.ErrConflict) {
		return domain.User{}, domain.Session{}, domain.Invalid("auth.exists")
	}
	if err != nil {
		return domain.User{}, domain.Session{}, err
	}
	s, err := a.startSession(ctx, u.ID, claimPlan)
	if err == nil {
		a.welcome(ctx, u.Email, c.Lang, claimPlan)
	}
	return u, s, err
}

// OAuthProfile — что рассказал внешний сервис.
type OAuthProfile struct {
	Provider, ID, Email, Name, Avatar string
	Lang                              i18n.Lang // язык приветственного письма новому пользователю
}

// LoginOAuth — вход через внешний сервис: знакомый аккаунт → сессия; незнакомый с известной почтой →
// привязка к существующему пользователю; иначе новый пользователь без пароля (его можно задать через
// «забыли пароль»). Без почты от провайдера — служебный адрес, который человек потом меняет в кабинете.
func (a *Accounts) LoginOAuth(ctx context.Context, pr OAuthProfile, claimPlan string) (domain.User, domain.Session, error) {
	if pr.ID == "" {
		return domain.User{}, domain.Session{}, domain.Invalid("auth.oauth.failed")
	}
	created := false
	u, err := a.users.ByOAuth(ctx, pr.Provider, pr.ID)
	if errors.Is(err, domain.ErrNotFound) {
		email := strings.ToLower(strings.TrimSpace(pr.Email))
		if _, perr := mail.ParseAddress(email); perr != nil {
			email = pr.Provider + "-" + pr.ID + "@login.racion.app"
		}
		u, _, err = a.users.ByEmail(ctx, email)
		if errors.Is(err, domain.ErrNotFound) {
			name := strings.TrimSpace(pr.Name)
			if len(name) > 80 {
				name = name[:80]
			}
			u, err = a.users.Create(ctx, email, "", name)
			created = err == nil
			if err == nil && pr.Avatar != "" && a.importPic != nil {
				if url, perr := a.importPic(ctx, u.ID, pr.Avatar); perr == nil && url != "" {
					_ = a.users.SetAvatar(ctx, u.ID, url)
					u.Avatar = url
				}
			}
		}
		if err != nil {
			return domain.User{}, domain.Session{}, err
		}
		if err := a.users.LinkOAuth(ctx, pr.Provider, pr.ID, u.ID, email); err != nil {
			return domain.User{}, domain.Session{}, err
		}
	} else if err != nil {
		return domain.User{}, domain.Session{}, err
	}
	s, err := a.startSession(ctx, u.ID, claimPlan)
	if err == nil && created {
		a.welcome(ctx, u.Email, pr.Lang, claimPlan)
	}
	return u, s, err
}

// welcome — приветственное письмо новому аккаунту: табло с числом блюд недели, с которой человек
// пришёл, и кнопка к ней. Служебным адресам (вход без почты от провайдера) не пишем. Отправка в фоне:
// письмо не задерживает вход, а сбой почты его не ломает (SendLetter сам пишет сбой в лог).
func (a *Accounts) welcome(ctx context.Context, email string, lang i18n.Lang, planID string) {
	if a.mailer == nil || strings.HasSuffix(email, "@login.racion.app") {
		return
	}
	l := letters.Letter{Kind: "welcome", Lang: lang, BaseURL: a.baseURL, Link: a.baseURL + "/"}
	if IsPlanID(planID) {
		if rec, err := a.plans.Get(ctx, planID); err == nil {
			l.Week, l.Link = true, a.baseURL+"/plan/"+planID
			l.Board = letters.WelcomeBoard(lang, rec.Plan.DishCount())
		}
	}
	if lang != "" && lang != "ru" {
		l.Link += "?lang=" + string(lang)
	}
	go func() { _ = a.mailer.SendLetter(email, l) }()
}

// ExternalLogin — итог входа из мини-приложения мессенджера.
type ExternalLogin struct {
	Status  string // login, created, linked, other или guest — см. LoginExternal
	User    *domain.User
	Session *domain.Session
}

// LoginExternal — вход из мини-приложения по профилю, подпись которого мессенджер уже подтвердил.
// Вошёл на сайте, мессенджер не привязан — привязываем к этому аккаунту (linked); привязан к другому —
// ничего не трогаем (other). Не вошёл, привязка есть — открываем сессию (login). Привязки нет — аккаунт
// заводим, только когда человек сам нажал «Войти» (created), иначе остаётся гостем (guest).
func (a *Accounts) LoginExternal(ctx context.Context, pr OAuthProfile, viewer *domain.User, create bool, claimPlan string) (ExternalLogin, error) {
	known, err := a.users.ByOAuth(ctx, pr.Provider, pr.ID)
	found := err == nil
	if err != nil && !errors.Is(err, domain.ErrNotFound) {
		return ExternalLogin{}, err
	}
	switch {
	case viewer != nil && found && known.ID == viewer.ID:
		return ExternalLogin{Status: "linked"}, nil
	case viewer != nil && found:
		return ExternalLogin{Status: "other"}, nil
	case viewer != nil:
		if err := a.users.LinkOAuth(ctx, pr.Provider, pr.ID, viewer.ID, ""); err != nil {
			return ExternalLogin{}, err
		}
		return ExternalLogin{Status: "linked"}, nil
	case found:
		s, err := a.startSession(ctx, known.ID, claimPlan)
		if err != nil {
			return ExternalLogin{}, err
		}
		return ExternalLogin{Status: "login", User: &known, Session: &s}, nil
	case create:
		u, s, err := a.LoginOAuth(ctx, pr, claimPlan)
		if err != nil {
			return ExternalLogin{}, err
		}
		return ExternalLogin{Status: "created", User: &u, Session: &s}, nil
	}
	return ExternalLogin{Status: "guest"}, nil
}

// Link привязывает внешний аккаунт к пользователю. Если он привязан к другому аккаунту, переносим
// только при move: человек сам подтвердил это из кабинета.
func (a *Accounts) Link(ctx context.Context, userID, provider, id string, move bool) error {
	known, err := a.users.ByOAuth(ctx, provider, id)
	switch {
	case err == nil && known.ID != userID && !move:
		return domain.Invalid("auth.link.other")
	case err != nil && !errors.Is(err, domain.ErrNotFound):
		return err
	}
	return a.users.LinkOAuth(ctx, provider, id, userID, "")
}

// Unlink отвязывает внешний сервис. Последний способ войти в аккаунт отвязать нельзя.
func (a *Accounts) Unlink(ctx context.Context, userID, provider string) error {
	links, err := a.users.OAuthProviders(ctx, userID)
	if err != nil || !slices.Contains(links, provider) {
		return err
	}
	ok, err := a.users.UnlinkOAuth(ctx, userID, provider)
	if err != nil {
		return err
	}
	if !ok {
		return domain.Invalid("auth.unlink.last")
	}
	return nil
}

// Links — к каким внешним сервисам привязан аккаунт.
func (a *Accounts) Links(ctx context.Context, userID string) ([]string, error) {
	return a.users.OAuthProviders(ctx, userID)
}

// VKMiniUser is called only after the VK Mini Apps signature has been checked.
// A signed launch may create a missing account. Existing VK links always take precedence.
func (a *Accounts) VKMiniUser(ctx context.Context, id string, create bool) (domain.User, error) {
	u, err := a.ByLink(ctx, "vk", id)
	if !create || !errors.Is(err, domain.ErrNotFound) {
		return u, err
	}
	if err = a.users.EnsureVKUser(ctx, id); err != nil {
		return domain.User{}, err
	}
	return a.ByLink(ctx, "vk", id)
}

// ByLink — пользователь по привязанному внешнему аккаунту.
func (a *Accounts) ByLink(ctx context.Context, provider, id string) (domain.User, error) {
	return a.users.ByOAuth(ctx, provider, id)
}

// Login проверяет пароль и открывает сессию. Неверная почта и неверный пароль неразличимы.
func (a *Accounts) Login(ctx context.Context, c Credentials, claimPlan string) (domain.User, domain.Session, error) {
	c.Email = strings.ToLower(strings.TrimSpace(c.Email))
	u, hash, err := a.users.ByEmail(ctx, c.Email)
	if errors.Is(err, domain.ErrNotFound) || (err == nil && (hash == "" || bcrypt.CompareHashAndPassword([]byte(hash), []byte(c.Password)) != nil)) {
		return domain.User{}, domain.Session{}, domain.ErrUnauthorized
	}
	if err != nil {
		return domain.User{}, domain.Session{}, err
	}
	s, err := a.startSession(ctx, u.ID, claimPlan)
	return u, s, err
}

// SetMailer подключает отправку писем
func (a *Accounts) SetMailer(m Mailer) { a.mailer = m }

const ResetTTL = time.Hour

// Forgot шлёт письмо со ссылкой на смену пароля. Ответ одинаковый, есть адрес в базе или нет.
func (a *Accounts) Forgot(ctx context.Context, email string, lang i18n.Lang) error {
	email = strings.ToLower(strings.TrimSpace(email))
	if email == "" || a.mailer == nil {
		return nil
	}
	u, _, err := a.users.ByEmail(ctx, email)
	if err != nil {
		return nil // неизвестный адрес: молчим, чтобы по ответу нельзя было проверить, есть ли аккаунт
	}
	token := newToken()
	if err := a.resets.Create(ctx, hashToken(token), u.ID, time.Now().Add(ResetTTL)); err != nil {
		return err
	}
	link := a.baseURL + "/login?reset=" + token
	if lang != "" && lang != "ru" {
		link = a.baseURL + "/login?reset=" + token + "&lang=" + string(lang)
	}
	minutes := int(ResetTTL.Minutes())
	return a.mailer.SendLetter(email, letters.Letter{Kind: "reset", Lang: lang, BaseURL: a.baseURL, Link: link, Minutes: minutes, Board: letters.ResetBoard(lang, minutes)})
}

// Reset меняет пароль по одноразовой ссылке и сразу открывает сессию.
func (a *Accounts) Reset(ctx context.Context, token, password, claimPlan string) (domain.User, domain.Session, error) {
	if len(token) != 64 || len(password) < 8 || len(password) > 200 {
		return domain.User{}, domain.Session{}, domain.ErrBadInput
	}
	userID, err := a.resets.Take(ctx, hashToken(token))
	if errors.Is(err, domain.ErrNotFound) {
		return domain.User{}, domain.Session{}, domain.Invalid("auth.reset.bad")
	}
	if err != nil {
		return domain.User{}, domain.Session{}, err
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		return domain.User{}, domain.Session{}, domain.Internal("hash", err)
	}
	if err := a.users.SetPassword(ctx, userID, string(hash)); err != nil {
		return domain.User{}, domain.Session{}, err
	}
	s, err := a.startSession(ctx, userID, claimPlan)
	if err != nil {
		return domain.User{}, domain.Session{}, err
	}
	u, err := a.sessions.UserByToken(ctx, s.Token)
	return u, s, err
}

func hashToken(t string) string {
	h := sha256.Sum256([]byte(t))
	return hex.EncodeToString(h[:])
}

func (a *Accounts) startSession(ctx context.Context, userID, claimPlan string) (domain.Session, error) {
	s := domain.Session{Token: newToken(), UserID: userID, ExpiresAt: time.Now().Add(SessionTTL)}
	if err := a.sessions.Create(ctx, s.Token, userID, s.ExpiresAt); err != nil {
		return domain.Session{}, err
	}
	if IsPlanID(claimPlan) {
		_ = a.plans.Claim(ctx, claimPlan, userID)
	}
	return s, nil
}

func (a *Accounts) Logout(ctx context.Context, token string) error {
	if token == "" {
		return nil
	}
	return a.sessions.Delete(ctx, token)
}

// UserByToken — пользователь по сессии; пусто и nil, если сессии нет.
func (a *Accounts) UserByToken(ctx context.Context, token string) (*domain.User, error) {
	if token == "" {
		return nil, nil
	}
	u, err := a.sessions.UserByToken(ctx, token)
	if errors.Is(err, domain.ErrNotFound) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &u, nil
}

type ProfileUpdate struct {
	Name     *string         `json:"name"`
	Nick     *string         `json:"nick"`
	Avatar   *string         `json:"avatar"` // ссылка из нашего хранилища или "" (убрать)
	Defaults json.RawMessage `json:"defaults"`
}

// SetMedia подключает проверку ссылок на фото (после сборки сервисов).
func (a *Accounts) SetMedia(owns func(url string) bool) { a.mediaOwns = owns }

// UpdateProfile — имя и сохранённые ответы квиза.
func (a *Accounts) UpdateProfile(ctx context.Context, u domain.User, upd ProfileUpdate) (domain.User, error) {
	if upd.Name != nil {
		n := strings.TrimSpace(*upd.Name)
		if len(n) > 80 {
			n = n[:80]
		}
		if err := a.users.SetName(ctx, u.ID, n); err != nil {
			return u, err
		}
		u.Name = n
	}
	if upd.Nick != nil {
		nick, err := NormalizeNick(*upd.Nick)
		if err != nil {
			return u, err
		}
		if err := a.users.SetNick(ctx, u.ID, nick); err != nil {
			if errors.Is(err, domain.ErrConflict) {
				return u, domain.Invalid("nick.taken")
			}
			return u, err
		}
		u.Nick = nick
	}
	if upd.Avatar != nil {
		if *upd.Avatar != "" && (a.mediaOwns == nil || !a.mediaOwns(*upd.Avatar)) {
			return u, domain.Invalid("photo.bad")
		}
		if err := a.users.SetAvatar(ctx, u.ID, *upd.Avatar); err != nil {
			return u, err
		}
		u.Avatar = *upd.Avatar
	}
	if len(upd.Defaults) > 0 && json.Valid(upd.Defaults) {
		if err := a.users.SetDefaults(ctx, u.ID, upd.Defaults); err != nil {
			return u, err
		}
		u.Defaults = upd.Defaults
	}
	return u, nil
}

// ── Нелюбимые рецепты ──────────────────────────────────────────────────────

type DislikedRecipe struct {
	ID    string `json:"id"`
	Title string `json:"title"`
	Slot  string `json:"slot"`
}

// DislikeIDs — id нелюбимых рецептов; при ошибке БД — пусто, план соберётся и без них.
func (a *Accounts) DislikeIDs(ctx context.Context, userID string) []string {
	ids, _ := a.dislikes.List(ctx, userID)
	return ids
}

func (a *Accounts) Dislikes(ctx context.Context, userID string) ([]DislikedRecipe, error) {
	ids, err := a.dislikes.List(ctx, userID)
	if err != nil {
		return nil, err
	}
	out := make([]DislikedRecipe, 0, len(ids))
	for _, id := range ids {
		if rc, ok := a.catalog.Load().RecipeByID[id]; ok {
			out = append(out, DislikedRecipe{id, rc.Title, rc.Slot})
		}
	}
	return out, nil
}

func (a *Accounts) AddDislike(ctx context.Context, userID, recipeID string) error {
	if _, ok := a.catalog.Load().RecipeByID[recipeID]; !ok {
		return domain.ErrNotFound
	}
	return a.dislikes.Add(ctx, userID, recipeID)
}

func (a *Accounts) RemoveDislike(ctx context.Context, userID, recipeID string) error {
	return a.dislikes.Remove(ctx, userID, recipeID)
}

// Purchases — история покупок за days дней (1…365, по умолчанию 60).
func (a *Accounts) Purchases(ctx context.Context, userID string, days int) ([]domain.Purchase, error) {
	if days <= 0 || days > 365 {
		days = 60
	}
	return a.purchases.Recent(ctx, userID, days)
}

// EnsureExternal — аккаунт человека из мессенджера или другого внешнего сервиса: привязанный, а если
// такого нет — новый, со служебной почтой и привязкой (почту и пароль человек потом задаст в кабинете).
func (a *Accounts) EnsureExternal(ctx context.Context, provider, id string) (domain.User, error) {
	if u, err := a.users.ByOAuth(ctx, provider, id); err == nil || !errors.Is(err, domain.ErrNotFound) {
		return u, err
	}
	email := provider + "-" + id + "@login.racion.app"
	u, _, err := a.users.ByEmail(ctx, email)
	if errors.Is(err, domain.ErrNotFound) {
		u, err = a.users.Create(ctx, email, "", "")
	}
	if err != nil {
		return domain.User{}, err
	}
	if err := a.users.LinkOAuth(ctx, provider, id, u.ID, email); err != nil {
		return domain.User{}, err
	}
	return u, nil
}

// SessionFor — сессия для аккаунта, который уже подтвердил себя (вход через бота); неделю забирает в аккаунт.
func (a *Accounts) SessionFor(ctx context.Context, userID, claimPlan string) (domain.User, domain.Session, error) {
	s, err := a.startSession(ctx, userID, claimPlan)
	if err != nil {
		return domain.User{}, domain.Session{}, err
	}
	u, err := a.sessions.UserByToken(ctx, s.Token)
	return u, s, err
}
