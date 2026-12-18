package postgres

import (
	"os"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"

	"racion/internal/domain"
	"racion/internal/planner"
)

func TestPotluckMinePostgres(t *testing.T) {
	dsn := os.Getenv("RACION_POTLUCK_TEST_DATABASE_URL")
	if dsn == "" {
		t.Skip("set RACION_POTLUCK_TEST_DATABASE_URL for local PostgreSQL")
	}
	cfg, err := pgxpool.ParseConfig(dsn)
	if err != nil || cfg.ConnConfig.Host != "127.0.0.1" {
		t.Fatal("expected a local PostgreSQL test database")
	}
	// Ограничиваем поиск временной схемой единственного соединения.
	cfg.MaxConns = 1
	cfg.ConnConfig.RuntimeParams["search_path"] = "pg_temp"
	ctx := t.Context()
	pool, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	if _, err := pool.Exec(ctx, `CREATE TEMP TABLE potlucks (
	    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), version bigint NOT NULL DEFAULT 1,
	    board jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now())`); err != nil {
		t.Fatal(err)
	}
	// Старая форма JSON с теми же ключами, что и при первом выпуске.
	if _, err := pool.Exec(ctx, `INSERT INTO potlucks(board,created_at) VALUES
	    ('{"Host":"alice","Menu":{"Title":"Old","Guests":4,"Dishes":[{},{}]},"Claims":{"1":{"Actor":"bob","Name":"guest"}}}', '2025-01-01'),
	    ('{"Host":"other","Menu":{"Title":"Other","Guests":1,"Dishes":[{}]},"Claims":{"0":{"Actor":"other","Name":"alice"}}}', '2025-02-01')`); err != nil {
		t.Fatal(err)
	}
	repo := &Potlucks{pool: pool}
	b := domain.Potluck{Host: "bob", Menu: planner.PotluckMenu{Guests: 6, Title: "New", Dishes: []planner.PotluckDish{
		{RecipeID: "u_1", Image: "private"}, {RecipeID: "dish", Image: "public"}, {Custom: true},
	}}, Claims: map[int]domain.PotluckClaim{0: {Actor: "alice"}, 1: {Actor: "alice"}, 2: {Actor: "bob"}}}
	if err := repo.Insert(ctx, &b); err != nil {
		t.Fatal(err)
	}
	list := func(actor string) []domain.PotluckSummary {
		t.Helper()
		out, err := repo.Mine(ctx, actor)
		if err != nil {
			t.Fatal(err)
		}
		return out
	}
	a, host := list("alice"), list("bob")
	if len(a) != 2 || a[0].ID != b.ID || a[0].Image != "public" || a[0].Host || a[0].Taken != 3 ||
		a[0].Mine != 2 || a[0].Total != 3 || a[0].Guests != 6 || !a[1].Host || a[1].Title != "Old" ||
		len(host) != 2 || !host[0].Host || host[0].Mine != 1 || host[1].Mine != 1 || len(list("anonymous")) != 0 {
		t.Fatal("unexpected participants or totals", a, host)
	}
	b.Claims = map[int]domain.PotluckClaim{}
	if err := repo.Save(ctx, &b); err != nil {
		t.Fatal(err)
	}
	if len(list("alice")) != 1 || len(list("bob")) != 2 {
		t.Fatal("released claims left in the guest list or removed the host")
	}
	if _, err := pool.Exec(ctx, `INSERT INTO potlucks(board,created_at)
	    SELECT board, now() + n*interval '1 day' FROM potlucks,generate_series(1,31) n WHERE id=$1`, b.ID); err != nil {
		t.Fatal(err)
	}
	latest := list("bob")
	if len(latest) != 30 || !latest[0].CreatedAt.After(latest[29].CreatedAt) {
		t.Fatal("expected 30 latest boards")
	}
}
