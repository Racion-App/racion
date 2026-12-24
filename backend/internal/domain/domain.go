// Package domain — сущности и ошибки, общие для хранилища, сервисов и транспортов.
// Рецепты, продукты и планы живут в planner; здесь то, что вокруг них: люди, сессии, отметки, покупки.
package domain

import (
	"encoding/json"
	"errors"
	"fmt"
	"time"

	"racion/internal/planner"
)

// ── Ошибки ─────────────────────────────────────────────────────────────────
// Сервисы возвращают только их (плюс обёрнутые ошибки БД); транспорт переводит в статус и текст.

var (
	ErrNotFound     = errors.New("not found")
	ErrUnauthorized = errors.New("unauthorized")
	ErrForbidden    = errors.New("forbidden")
	ErrConflict     = errors.New("conflict")
	ErrBadInput     = errors.New("bad input")
)

// ValidationError — ошибка пользовательского ввода с ключом i18n; транспорт покажет текст на языке запроса.
type ValidationError struct {
	Key string
}

func (e *ValidationError) Error() string { return "validation: " + e.Key }

func Invalid(key string) error { return &ValidationError{Key: key} }

// Internal оборачивает сбой инфраструктуры, чтобы транспорт отдал 500 без деталей.
func Internal(op string, err error) error { return fmt.Errorf("%s: %w", op, err) }

// ── Люди и сессии ──────────────────────────────────────────────────────────

type User struct {
	ID       string          `json:"id"`
	Email    string          `json:"email"`
	Name     string          `json:"name"`
	Nick     string          `json:"nick"`     // публичное имя в комментариях и у своих рецептов
	Avatar   string          `json:"avatar"`   // ссылка на фото профиля (S3), пусто — монограмма
	Role     string          `json:"role"`     // "" | moderator | admin (админом делает и ADMIN_EMAILS)
	Defaults json.RawMessage `json:"defaults"` // последние ответы квиза
}

type Session struct {
	Token     string
	UserID    string
	ExpiresAt time.Time
}

// ── Планы ──────────────────────────────────────────────────────────────────

// PlanRecord — план в хранилище: сам план плюс владелец.
type PlanRecord struct {
	ID      string
	Plan    planner.Plan
	OwnerID *string
}

type PlanSummary struct {
	ID        string                `json:"id"`
	Title     string                `json:"title"`
	StartDate string                `json:"startDate"`
	Store     string                `json:"store"`
	Cost      float64               `json:"cost"`
	Country   planner.Country       `json:"country"`
	Portions  float64               `json:"portions"`
	CreatedAt string                `json:"createdAt"`
	Checked   int                   `json:"checked"`
	Items     int                   `json:"items"`
	Shared    bool                  `json:"shared"`             // чужой план, к которому присоединились
	Occasion  *planner.OccasionInfo `json:"occasion,omitempty"` // праздник вместо недели: в истории подписываем событием и датой
	Date      string                `json:"date,omitempty"`     // день праздника
}

// CheckInput — отметка «куплено» по позиции списка.
type CheckInput struct {
	ItemID  string  `json:"itemId"`
	Checked bool    `json:"checked"`
	Name    string  `json:"name"`
	Qty     string  `json:"qty"`
	Cost    float64 `json:"cost"`
}

type Purchase struct {
	ID       int64   `json:"id"`
	PlanID   *string `json:"planId"`
	ItemID   string  `json:"itemId"`
	Name     string  `json:"name"`
	Qty      string  `json:"qty"`
	Cost     float64 `json:"cost"`
	BoughtAt string  `json:"boughtAt"`
}

// Extra — свой товар в списке покупок плана.
type Extra struct {
	ID   int64   `json:"id"`
	Name string  `json:"name"`
	Qty  string  `json:"qty"`
	Due  *string `json:"due"` // YYYY-MM-DD
	Note string  `json:"note"`
}

// ── Свои рецепты ───────────────────────────────────────────────────────────

// OwnRecipeInput — то, что пользователь присылает при создании и правке своего рецепта.
type OwnRecipeInput struct {
	Title       string                     `json:"title"`
	Description string                     `json:"description"`
	Slot        string                     `json:"slot"`
	TimeMin     int                        `json:"timeMin"`
	Equipment   []string                   `json:"equipment"`
	Tags        []string                   `json:"tags"`
	Steps       []string                   `json:"steps"`
	Ingredients []planner.RecipeIngredient `json:"ingredients"`
	Image       string                     `json:"image"`  // ссылка на фото из нашего хранилища
	Source      string                     `json:"source"` // адрес страницы, с которой рецепт взят импортом
	Lang        string                     `json:"-"`      // язык текста: ставит транспорт по языку интерфейса
}

// ── Семья ──────────────────────────────────────────────────────────────────

type Household struct {
	ID          string
	OwnerID     string
	Name        string
	Adults      []planner.Member
	Kids        []planner.Child
	InviteToken string
}

type HouseholdAccount struct {
	UserID string `json:"userId"`
	Name   string `json:"name"`
	Nick   string `json:"nick"`
	Owner  bool   `json:"owner"`
	You    bool   `json:"you"`
}

// ── Лайки, избранное, комментарии ──────────────────────────────────────────

type RecipeStats struct {
	Likes     int     `json:"likes"`
	Comments  int     `json:"comments"`
	Favorites int     `json:"favorites"` // сколько людей добавили в избранное
	Liked     bool    `json:"liked"`
	Favorite  bool    `json:"favorite"`
	Rating    float64 `json:"rating"`   // средняя оценка 1–5, 0 — оценок нет
	Ratings   int     `json:"ratings"`  // сколько оценок
	MyRating  int     `json:"myRating"` // оценка этого посетителя, 0 — не ставил
}

type Comment struct {
	ID        int64  `json:"id"`
	UserID    string `json:"userId"`
	Nick      string `json:"nick"`
	Name      string `json:"name"`
	Body      string `json:"body"`
	HTML      string `json:"html"`             // тело в HTML из подмножества Markdown (сервер)
	Image     string `json:"image,omitempty"`  // фото к комментарию
	Avatar    string `json:"avatar,omitempty"` // аватар автора
	CreatedAt string `json:"createdAt"`
	Mine      bool   `json:"mine"`
}

// ── Аналитика ──────────────────────────────────────────────────────────────

type Event struct {
	Name  string
	Props json.RawMessage
	At    time.Time
}

// ── Уведомления ────────────────────────────────────────────────────────────

type PushSubscription struct {
	Endpoint string `json:"endpoint"`
	P256dh   string `json:"p256dh"`
	Auth     string `json:"auth"`
	Lang     string `json:"lang"`
}

// NotifySettings — напоминания: магазин в день недели и час (по местному времени, tz — смещение в минутах),
// вечером «что готовим завтра», в воскресенье «собрать неделю».
type NotifySettings struct {
	ShopDay   int  `json:"shopDay"`   // 0 — воскресенье … 6 — суббота
	ShopHour  int  `json:"shopHour"`  // 0…23, -1 — не напоминать о магазине
	Today     bool `json:"today"`     // утром: что готовим сегодня
	TodayHour int  `json:"todayHour"` // час утреннего напоминания
	Prep      bool `json:"prep"`      // вечером: что готовим завтра
	PrepHour  int  `json:"prepHour"`  // час вечернего напоминания
	PrepDay   bool `json:"prepDay"`   // режим заготовок: накануне и утром дня заготовок
	Week      bool `json:"week"`      // воскресенье: собрать следующую неделю
	Digest    bool `json:"digest"`    // раз в неделю: новые рецепты и подборки
	NoAsk     bool `json:"noAsk"`     // не спрашивать вечером «как было?» (по умолчанию спрашиваем)
	NoWean    bool `json:"noWean"`    // не напоминать про прикорм: продукт недели и «как прошла неделя» (по умолчанию напоминаем)
	Tz        int  `json:"tz"`        // минуты к UTC, как -(new Date()).getTimezoneOffset()
}

func DefaultNotify() NotifySettings {
	return NotifySettings{ShopDay: 0, ShopHour: 12, Today: true, TodayHour: 8, Prep: true, PrepHour: 19, PrepDay: true, Week: true, Digest: false, Tz: 180}
}

// DeviceNotify — напоминания устройства без аккаунта. Настроек в кабинете у него нет, поэтому меньше:
// вечернее «завтра готовим» выключено, а «как было?» без аккаунта записать некуда.
func DeviceNotify() NotifySettings {
	s := DefaultNotify()
	s.Prep = false
	s.NoAsk = true
	return s
}

// PushDevice — подписка без аккаунта: напоминания по неделям, открытым на этом устройстве.
type PushDevice struct {
	Sub      PushSubscription
	Settings NotifySettings
}

// MessengerChat — чат с ботом в Telegram или MAX. Аккаунт необязателен: неделю подключают по ссылке.
type MessengerChat struct {
	Platform string
	ChatID   string
	UserID   *string
	Lang     string
	Settings NotifySettings
	Blocked  bool
}

// StorePrice — товар сети по последней сверке с её каталогом.
type StorePrice struct {
	XMLID     int
	Name      string
	URL       string
	Unit      string  // «шт» или «кг»
	Weight    float64 // вес упаковки, кг
	Price     float64 // обычная цена
	Found     bool    // false — снят с продажи
	CheckedAt time.Time
}

// ChatPlan — неделя, подключённая к чату бота, и когда её подключили.
type ChatPlan struct {
	ID string
	At time.Time
}

type NotifyUser struct {
	UserID   string
	Settings NotifySettings
}

// PlanReminderInfo — план для напоминаний: даты, блюда по дням, сколько куплено.
type PlanReminderInfo struct {
	ID        string
	StartDate string
	Items     int
	Checked   int
	PrepDays  []PrepDayInfo       // режим заготовок: дни готовки
	Dishes    map[string][]string // дата → названия блюд
	Dinner    map[string]DishRef  // дата → ужин (для вопроса «как было?»)
	Weaning   []WeaningReminder   // прикорм: продукт недели у каждого ребёнка
}

// WeaningReminder — прикорм ребёнка в неделе плана: продукт недели, с чего начать и к чему прийти, что дальше.
type WeaningReminder struct {
	Age   string  // «8 мес»
	Food  string  // продукт недели
	First float64 // в понедельник
	Last  float64 // к воскресенью
	Unit  string  // g | ml | pcs
	Next  string  // следующий по списку
}

// PrepDayInfo — день заготовок для напоминаний: дата, число блюд и оценка времени у плиты.
type PrepDayInfo struct {
	Date     string
	Items    int
	TotalMin int
}

// DishRef — блюдо плана для уведомления.
type DishRef struct {
	RecipeID string
	Title    string
}

// Notification — что уходит на устройство.
type Notification struct {
	Title   string               `json:"title"`
	Body    string               `json:"body"`
	URL     string               `json:"url"`
	Tag     string               `json:"tag"`
	Actions []NotificationAction `json:"actions,omitempty"` // кнопки в уведомлении
	Recipe  string               `json:"recipe,omitempty"`  // для «как было?»: какой рецепт оценивают
}

// NotificationAction — кнопка уведомления: action уходит в service worker, title видит человек.
type NotificationAction struct {
	Action string `json:"action"`
	Title  string `json:"title"`
}

// CatalogRecipeInput — рецепт базы из админки; пустой ID — новый.
type CatalogRecipeInput struct {
	ID          string                     `json:"id"`
	Title       string                     `json:"title"`
	Description string                     `json:"description"`
	Slot        string                     `json:"slot"`
	TimeMin     int                        `json:"timeMin"`
	Batch       bool                       `json:"batch"`
	Keep        *int                       `json:"keep,omitempty"`   // режим заготовок: дней в холодильнике; nil — по правилам
	Freeze      bool                       `json:"freeze,omitempty"` // можно заморозить готовым
	Equipment   []string                   `json:"equipment"`
	Tags        []string                   `json:"tags"`
	Steps       []string                   `json:"steps"`
	Ingredients []planner.RecipeIngredient `json:"ingredients"`
	Image       string                     `json:"image"`
	Hidden      *bool                      `json:"hidden,omitempty"` // nil — не менять (новый через API: скрыт, из формы админки: виден)
	// I18n — переводы вместе с правкой текста: язык → название, описание, шаги. Переданные языки
	// заменяют прежние переводы; пустой объект {} — стереть все переводы; nil — не трогать.
	I18n map[string]planner.RecipeText `json:"i18n,omitempty"`
}

// Collection — папка рецептов пользователя.
type Collection struct {
	ID           string                    `json:"id"`
	Name         string                    `json:"name"`
	Recipes      []string                  `json:"recipes"`
	CreatedAt    string                    `json:"createdAt"`
	Public       bool                      `json:"public"`
	Curated      bool                      `json:"curated"` // редакционная: видна в каталоге
	Slug         string                    `json:"slug,omitempty"`
	Description  string                    `json:"description"`
	Cover        string                    `json:"cover"`
	CoverAuto    string                    `json:"coverAuto,omitempty"`    // обложка по умолчанию: фото первого рецепта
	Names        map[string]string         `json:"names,omitempty"`        // переводы названия по языкам (редакционные)
	Descriptions map[string]string         `json:"descriptions,omitempty"` // переводы описания
	Author       string                    `json:"author,omitempty"`       // ник владельца для публичной страницы
	SEO          map[string]CollectionText `json:"seo,omitempty"`          // редакционный текст по языкам
}

// CollectionText — текст страницы подборки: вступление (абзацы), как пользоваться (абзацы), вопросы-ответы.
type CollectionText struct {
	Title string           `json:"title,omitempty"` // заголовок вкладки, если должен отличаться от имени: «Что приготовить маме на 8 Марта: меню и 60 рецептов»
	Intro []string         `json:"intro,omitempty"`
	Menus []CollectionMenu `json:"menus,omitempty"` // готовые наборы блюд из подборки: «Завтрак в постель», «Стол на шестерых»
	How   []string         `json:"how,omitempty"`
	FAQ   []QA             `json:"faq,omitempty"`
}

// CollectionMenu — готовое меню внутри подборки; итоги по цене, времени и калориям считает страница.
type CollectionMenu struct {
	Title   string   `json:"title"`
	Note    string   `json:"note,omitempty"`
	Recipes []string `json:"recipes"`
}

// PageVersion — хеш содержимого страницы и когда он сменился в последний раз (lastmod, dateModified).
type PageVersion struct {
	Hash    string
	Changed time.Time
}

type QA struct {
	Q string `json:"q"`
	A string `json:"a"`
}

// TextFor — текст подборки на языке с запасом en → ru.
// HasText — есть ли у подборки свои тексты на языке (а не запасные с английского или русского).
func (c Collection) HasText(lang string) bool {
	t, ok := c.SEO[lang]
	return ok && (len(t.Intro) > 0 || len(t.FAQ) > 0 || len(t.Menus) > 0)
}

func (c Collection) TextFor(lang string) CollectionText {
	for _, code := range []string{lang, "en", "ru"} {
		if t, ok := c.SEO[code]; ok && (len(t.Intro) > 0 || len(t.FAQ) > 0 || len(t.Menus) > 0) {
			return t
		}
	}
	return CollectionText{}
}

// ── Админка ─────────────────────────────────────────────────────────────────

type AdminCounters struct {
	Users         int `json:"users"`
	UsersWeek     int `json:"usersWeek"`
	ActiveWeek    int `json:"activeWeek"` // входили за 7 дней
	Plans         int `json:"plans"`
	PlansWeek     int `json:"plansWeek"`
	PlansOwned    int `json:"plansOwned"`
	OwnRecipes    int `json:"ownRecipes"`
	Households    int `json:"households"`
	PushUsers     int `json:"pushUsers"`
	PushDevices   int `json:"pushDevices"` // подписки без аккаунта: напоминания по неделям устройства
	Comments      int `json:"comments"`
	Feedback      int `json:"feedback"`
	PurchasesWeek int `json:"purchasesWeek"`
	ErrorsWeek    int `json:"errorsWeek"`
	// Главная метрика удержания: собрали первую неделю 7–60 дней назад и сколько из них собрали ещё одну
	// хотя бы через три дня. Считается по браузеру (sid): кто сменил телефон, считается заново.
	SecondWeekBase int `json:"secondWeekBase"`
	SecondWeek     int `json:"secondWeek"`
}

type QuizFunnelDay struct {
	Day       string `json:"day"`
	Until     string `json:"until"`
	Steps     [7]int `json:"steps"`
	Advanced  int    `json:"advanced"`
	Returned  int    `json:"returned"`
	Submitted int    `json:"submitted"`
	Created   int    `json:"created"`
}

type AdminDay struct {
	Day        string `json:"day"`
	Users      int    `json:"users"`
	Plans      int    `json:"plans"`
	Visitors   int    `json:"visitors"` // сессий аналитики
	QuizStarts int    `json:"quizStarts"`
	Errors     int    `json:"errors"`
}

type AdminEvent struct {
	Name     string `json:"name"`
	Count    int    `json:"count"`
	Sessions int    `json:"sessions"`
}

type AdminPair struct {
	Key   string `json:"key"`
	Count int    `json:"count"`
}

type AdminTop struct {
	Stores  []AdminPair `json:"stores"`
	Recipes []AdminPair `json:"recipes"`
}

type AdminError struct {
	At      string `json:"at"`
	Sid     string `json:"sid"`
	Message string `json:"message"`
	URL     string `json:"url"`
	Stack   string `json:"stack"`
	UA      string `json:"ua"`
}

type AdminUser struct {
	Nick         string `json:"nick"`
	RSYADisabled bool   `json:"rsyaDisabled"`
	ID           string `json:"id"`
	Email        string `json:"email"`
	Name         string `json:"name"`
	CreatedAt    string `json:"createdAt"`
	Plans        int    `json:"plans"`
	LastSeen     string `json:"lastSeen,omitempty"`
	Role         string `json:"role"`
}

// Localized — копия подборки с названием и описанием на языке lang (если перевода нет — как есть).
func (c Collection) Localized(lang string) Collection {
	// нет перевода на язык — английский, потом русский (основные поля)
	for _, code := range []string{lang, "en"} {
		if code == "ru" {
			break
		}
		if n := c.Names[code]; n != "" {
			c.Name = n
			if d := c.Descriptions[code]; d != "" {
				c.Description = d
			}
			return c
		}
	}
	return c
}

// ── Переводы своих рецептов ──────────────────────────────────────────────────

type Translation struct {
	Lang      string `json:"lang"`
	Status    string `json:"status"` // queued | running | done | error
	Model     string `json:"model,omitempty"`
	Error     string `json:"error,omitempty"`
	UpdatedAt string `json:"updatedAt"`
}

// TranslationSummary — строка в списке своих рецептов: «готово 5 из 14, сейчас es (mistral/…)».
type TranslationSummary struct {
	Done    int    `json:"done"`
	Total   int    `json:"total"`
	Errors  int    `json:"errors"`
	Running string `json:"running,omitempty"` // язык, который переводится сейчас
	Model   string `json:"model,omitempty"`   // последняя модель, что переводила
}

type TranslationStatus struct {
	Source    string        `json:"source"`
	Enabled   bool          `json:"enabled"`
	Items     []Translation `json:"items"`
	Providers []string      `json:"providers"` // доступные сейчас provider/model
}

// HealthDay — доля удачных проверок компонента за день (страница /status)
type HealthDay struct {
	Component string
	Day       time.Time
	Total     int
	OK        int
}

// MessengerLogin — вход на сайт через бота: запрос страницы входа, который человек подтверждает в боте.
type MessengerLogin struct {
	TokenHash string // sha256 токена из ссылки на бота
	PollHash  string // sha256 секрета браузера, который ждёт подтверждения
	Platform  string
	Lang      string
	PlanID    string // неделя, которую забрать в аккаунт после входа
	Agent     string // «Chrome, Windows»: бот показывает, откуда входят
}
