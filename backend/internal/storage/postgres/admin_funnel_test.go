package postgres

import (
	"os"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"racion/internal/domain"
)

func TestQuizFunnelPostgres(t *testing.T) {
	dsn := os.Getenv("RACION_FUNNEL_TEST_DATABASE_URL")
	if dsn == "" {
		t.Skip("set RACION_FUNNEL_TEST_DATABASE_URL for local PostgreSQL")
	}
	cfg, err := pgxpool.ParseConfig(dsn)
	if err != nil || cfg.ConnConfig.Host != "127.0.0.1" {
		t.Fatal("expected a local PostgreSQL test database")
	}
	cfg.MaxConns = 1
	cfg.ConnConfig.RuntimeParams["search_path"] = "pg_temp"
	ctx := t.Context()
	pool, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	_, err = pool.Exec(ctx, `
 CREATE TEMP TABLE events(sid text, name text, props jsonb, ts timestamptz);
 INSERT INTO events
 SELECT sid, CASE WHEN step IN ('plan_created','plan_submit') THEN step ELSE 'quiz_step' END,
   jsonb_build_object('mode',mode,'step',step), '2026-12-23 21:00:00+00'::timestamptz + n * interval '1 minute'
 FROM (VALUES
 ('a','steps','1',0),('a','steps','3',1),('a','steps','3',2),('a','steps','2',3),
 ('a','steps','4',4),('a','steps','plan_submit',5),('a','steps','plan_created',6),
 ('b','steps','4',0),('b','steps','3',1),('b','steps','2',2),('b','pro','4',3),
 ('b','steps','4',60),('b','steps','plan_created',2),('b','steps','1',3),
 ('c','steps','3',-1440),('c','steps','4',-1380),('d','pro','3',3),
 ('anon','steps','3',0),('','steps','3',1)
 ) AS fixture(sid,mode,step,n)`)
	if err != nil {
		t.Fatal(err)
	}
	rows, err := (&Admin{pool: pool}).quizFunnelAt(ctx, time.Date(2026, 12, 23, 22, 0, 23, 0, time.UTC))
	if err != nil {
		t.Fatal(err)
	}
	today := domain.QuizFunnelDay{Day: "2026-12-24", Until: "01:00", Steps: [7]int{2, 2, 2, 2}, Advanced: 1, Returned: 1, Submitted: 1, Created: 1}
	yesterday := domain.QuizFunnelDay{Day: "2026-12-23", Until: "01:00", Steps: [7]int{0, 0, 1}}
	if len(rows) != 8 || rows[0] != today || rows[1] != yesterday || rows[7] != (domain.QuizFunnelDay{Day: "2026-12-17", Until: "01:00"}) {
		t.Fatalf("unexpected windows: %+v", rows)
	}
}
