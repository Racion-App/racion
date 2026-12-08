package postgres

import (
	"context"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"racion/internal/domain"
)

// Admin — агрегаты для панели администратора: люди, недели, события, ошибки.
type Admin struct{ pool *pgxpool.Pool }

// Counters — числа «сейчас» одной строкой.
func (r *Admin) Counters(ctx context.Context) (domain.AdminCounters, error) {
	var c domain.AdminCounters
	err := r.pool.QueryRow(ctx, `WITH first_plan AS (
		SELECT sid, min(ts) AS ts FROM events WHERE name = 'plan_created' GROUP BY sid
		HAVING min(ts) BETWEEN now() - interval '60 days' AND now() - interval '7 days')
	SELECT
		(SELECT count(*) FROM users),
		(SELECT count(*) FROM users WHERE created_at > now() - interval '7 days'),
		(SELECT count(DISTINCT user_id) FROM sessions WHERE expires_at > now() AND created_at > now() - interval '7 days'),
		(SELECT count(*) FROM plans),
		(SELECT count(*) FROM plans WHERE created_at > now() - interval '7 days'),
		(SELECT count(*) FROM plans WHERE user_id IS NOT NULL),
		(SELECT count(*) FROM user_recipes),
		(SELECT count(*) FROM households),
		(SELECT count(DISTINCT user_id) FROM push_subscriptions),
		(SELECT count(*) FROM push_subscriptions WHERE user_id IS NULL),
		(SELECT count(*) FROM recipe_comments),
		(SELECT count(*) FROM recipe_feedback),
		(SELECT count(*) FROM purchases WHERE bought_at > now() - interval '7 days'),
		(SELECT count(*) FROM events WHERE name = 'js_error' AND ts > now() - interval '7 days'),
		(SELECT count(*) FROM first_plan),
		(SELECT count(*) FROM first_plan f WHERE EXISTS (SELECT 1 FROM events e
			WHERE e.sid = f.sid AND e.name = 'plan_created' AND e.ts >= f.ts + interval '3 days'))`).Scan(
		&c.Users, &c.UsersWeek, &c.ActiveWeek, &c.Plans, &c.PlansWeek, &c.PlansOwned, &c.OwnRecipes, &c.Households, &c.PushUsers, &c.PushDevices, &c.Comments, &c.Feedback, &c.PurchasesWeek, &c.ErrorsWeek,
		&c.SecondWeekBase, &c.SecondWeek)
	return c, wrap("admin.counters", err)
}

// Daily — по дням за days дней: новые люди, новые недели, события квиза и js-ошибки.
func (r *Admin) Daily(ctx context.Context, days int) ([]domain.AdminDay, error) {
	rows, err := r.pool.Query(ctx, `WITH d AS (SELECT generate_series((now() - make_interval(days => $1 - 1))::date, now()::date, '1 day')::date AS day)
		SELECT d.day,
			(SELECT count(*) FROM users u WHERE u.created_at::date = d.day),
			(SELECT count(*) FROM plans p WHERE p.created_at::date = d.day),
			(SELECT count(DISTINCT sid) FROM events e WHERE e.ts::date = d.day),
			(SELECT count(DISTINCT sid) FROM events e WHERE e.ts::date = d.day AND e.name = 'quiz_step'),
			(SELECT count(*) FROM events e WHERE e.ts::date = d.day AND e.name = 'js_error')
		FROM d ORDER BY d.day`, days)
	if err != nil {
		return nil, wrap("admin.daily", err)
	}
	defer rows.Close()
	var out []domain.AdminDay
	for rows.Next() {
		var x domain.AdminDay
		var t time.Time
		if err := rows.Scan(&t, &x.Users, &x.Plans, &x.Visitors, &x.QuizStarts, &x.Errors); err != nil {
			return nil, wrap("admin.daily", err)
		}
		x.Day = t.Format("2006-01-02")
		out = append(out, x)
	}
	return out, wrap("admin.daily", rows.Err())
}

// Events — сколько раз какое событие за days дней (и сколько сессий).
func (r *Admin) Events(ctx context.Context, days int) ([]domain.AdminEvent, error) {
	rows, err := r.pool.Query(ctx, `SELECT name, count(*), count(DISTINCT sid) FROM events WHERE ts > now() - make_interval(days => $1)
		GROUP BY name ORDER BY count(*) DESC LIMIT 60`, days)
	if err != nil {
		return nil, wrap("admin.events", err)
	}
	defer rows.Close()
	var out []domain.AdminEvent
	for rows.Next() {
		var x domain.AdminEvent
		if err := rows.Scan(&x.Name, &x.Count, &x.Sessions); err != nil {
			return nil, wrap("admin.events", err)
		}
		out = append(out, x)
	}
	return out, wrap("admin.events", rows.Err())
}

// Top — популярное: страны и магазины недель, лайкнутые рецепты.
func (r *Admin) Top(ctx context.Context) (domain.AdminTop, error) {
	var t domain.AdminTop
	rows, err := r.pool.Query(ctx, `SELECT coalesce(nullif(params->>'country', ''), 'RU'), params->>'store', count(*) FROM plans WHERE created_at > now() - interval '30 days' GROUP BY 1, 2 ORDER BY 3 DESC LIMIT 15`)
	if err != nil {
		return t, wrap("admin.top", err)
	}
	for rows.Next() {
		var x domain.AdminPair
		var a, b *string
		if err := rows.Scan(&a, &b, &x.Count); err != nil {
			rows.Close()
			return t, wrap("admin.top", err)
		}
		x.Key = "RU" // старые недели без страны в параметрах — российские
		if a != nil && *a != "" {
			x.Key = *a
		}
		if b != nil {
			x.Key += " · " + *b
		}
		t.Stores = append(t.Stores, x)
	}
	rows.Close()
	rows, err = r.pool.Query(ctx, `SELECT recipe_id, count(*) FROM recipe_likes GROUP BY 1 ORDER BY 2 DESC LIMIT 15`)
	if err != nil {
		return t, wrap("admin.top", err)
	}
	defer rows.Close()
	for rows.Next() {
		var x domain.AdminPair
		if err := rows.Scan(&x.Key, &x.Count); err != nil {
			return t, wrap("admin.top", err)
		}
		t.Recipes = append(t.Recipes, x)
	}
	return t, wrap("admin.top", rows.Err())
}

// Errors — последние js-ошибки из аналитики: сообщение, адрес, браузер.
func (r *Admin) Errors(ctx context.Context, limit int) ([]domain.AdminError, error) {
	rows, err := r.pool.Query(ctx, `SELECT ts, sid, props->>'message', props->>'url', props->>'stack', props->>'ua' FROM events
		WHERE name = 'js_error' ORDER BY ts DESC LIMIT $1`, limit)
	if err != nil {
		return nil, wrap("admin.errors", err)
	}
	defer rows.Close()
	var out []domain.AdminError
	for rows.Next() {
		var x domain.AdminError
		var t time.Time
		var msg, url, stack, ua *string
		if err := rows.Scan(&t, &x.Sid, &msg, &url, &stack, &ua); err != nil {
			return nil, wrap("admin.errors", err)
		}
		x.At = t.UTC().Format(time.RFC3339)
		x.Message, x.URL, x.Stack, x.UA = deref(msg), deref(url), deref(stack), deref(ua)
		out = append(out, x)
	}
	return out, wrap("admin.errors", rows.Err())
}

// Users — последние аккаунты: почта, имя, когда пришли, сколько недель.
func (r *Admin) Users(ctx context.Context, search string, limit int) ([]domain.AdminUser, error) {
	rows, err := r.pool.Query(ctx, `SELECT u.id, u.email, u.name, u.created_at, (SELECT count(*) FROM plans p WHERE p.user_id = u.id),
		(SELECT max(created_at) FROM sessions s WHERE s.user_id = u.id), u.role, coalesce(u.nick, ''), u.rsya_disabled
		FROM users u WHERE $2 = '' OR NOT EXISTS (
			SELECT 1 FROM unnest(string_to_array(lower($2), ' ')) AS word
			WHERE strpos(lower(u.name), word) = 0)
		OR strpos(lower(u.nick), lower($2)) > 0 OR starts_with(u.id::text, lower($2))
		ORDER BY ($2 <> '' AND coalesce(lower(u.nick) = lower($2), false)) DESC, u.created_at DESC, u.id LIMIT $1`, limit, search)
	if err != nil {
		return nil, wrap("admin.users", err)
	}
	defer rows.Close()
	var out []domain.AdminUser
	for rows.Next() {
		var x domain.AdminUser
		var created time.Time
		var seen *time.Time
		if err := rows.Scan(&x.ID, &x.Email, &x.Name, &created, &x.Plans, &seen, &x.Role, &x.Nick, &x.RSYADisabled); err != nil {
			return nil, wrap("admin.users", err)
		}
		x.CreatedAt = created.UTC().Format(time.RFC3339)
		if seen != nil {
			x.LastSeen = seen.UTC().Format(time.RFC3339)
		}
		out = append(out, x)
	}
	return out, wrap("admin.users", rows.Err())
}

func (r *Admin) RSYAGroups(ctx context.Context) (map[string]bool, error) {
	rows, err := r.pool.Query(ctx, "SELECT role, disabled FROM rsya_groups")
	if err != nil {
		return nil, wrap("rsya.groups", err)
	}
	defer rows.Close()
	out := map[string]bool{}
	for rows.Next() {
		var role string
		var disabled bool
		if err := rows.Scan(&role, &disabled); err != nil {
			return nil, err
		}
		out[role] = disabled
	}
	return out, rows.Err()
}

func (r *Admin) SetUserRSYA(ctx context.Context, id string, disabled bool) error {
	tag, err := r.pool.Exec(ctx, "UPDATE users SET rsya_disabled=$2 WHERE id::text=$1", id, disabled)
	if err == nil && tag.RowsAffected() == 0 {
		return domain.ErrNotFound
	}
	return wrap("rsya.user", err)
}

func (r *Admin) SetGroupRSYA(ctx context.Context, group string, disabled bool) error {
	tag, err := r.pool.Exec(ctx, "UPDATE rsya_groups SET disabled=$2 WHERE role=$1", group, disabled)
	if err == nil && tag.RowsAffected() == 0 {
		return domain.ErrNotFound
	}
	return wrap("rsya.group", err)
}

func (r *Admin) RSYADisabled(ctx context.Context, id, group string) (bool, error) {
	var disabled bool
	err := r.pool.QueryRow(ctx, `SELECT u.rsya_disabled OR g.disabled FROM users u
		JOIN rsya_groups g ON g.role=$2 WHERE u.id=$1`, id, group).Scan(&disabled)
	return disabled, wrap("rsya.policy", err)
}

func deref(s *string) string {
	if s == nil {
		return ""
	}
	return *s
}

// NewSince — сколько рецептов базы и публичных подборок появилось после момента t (для дайджеста).
func (r *Admin) NewSince(ctx context.Context, t time.Time) (recipes, collections int, err error) {
	if err = r.pool.QueryRow(ctx, `SELECT count(*) FROM recipes WHERE NOT deleted AND created_at > $1`, t).Scan(&recipes); err != nil {
		return 0, 0, wrap("admin.new_recipes", err)
	}
	if err = r.pool.QueryRow(ctx, `SELECT count(*) FROM collections WHERE public AND curated AND created_at > $1`, t).Scan(&collections); err != nil {
		return 0, 0, wrap("admin.new_collections", err)
	}
	return recipes, collections, nil
}
