package postgres

import (
	"context"

	"github.com/jackc/pgx/v5/pgxpool"

	"racion/internal/domain"
)

type Potlucks struct{ pool *pgxpool.Pool }

func (r *Potlucks) Insert(ctx context.Context, b *domain.Potluck) error {
	return wrap("potluck.create", r.pool.QueryRow(ctx,
		"INSERT INTO potlucks(board) VALUES ($1) RETURNING id,version", b).Scan(&b.ID, &b.Version))
}

func (r *Potlucks) Get(ctx context.Context, id string) (domain.Potluck, error) {
	var b domain.Potluck
	err := r.pool.QueryRow(ctx, "SELECT board,id,version FROM potlucks WHERE id=$1", id).Scan(&b, &b.ID, &b.Version)
	return b, wrap("potluck.get", err)
}

// В сохранённом JSON Host и Claims.*.Actor содержат хеши. Гость видит стол,
// пока за ним числится хотя бы одно блюдо. Из базы не нужны имена и состав блюд.
func (r *Potlucks) Mine(ctx context.Context, actor string) ([]domain.PotluckSummary, error) {
	rows, err := r.pool.Query(ctx, `
		SELECT id, board #>> '{Menu,Title}', (board #>> '{Menu,Guests}')::int,
		       board->>'Host' = $1, claims.taken, jsonb_array_length(board #> '{Menu,Dishes}'),
		       claims.mine, created_at,
		       COALESCE((
		         SELECT dish->>'Image' FROM jsonb_array_elements(board #> '{Menu,Dishes}') AS dish
		         WHERE dish->>'Image' <> '' AND dish->>'RecipeID' <> '' AND left(dish->>'RecipeID', 2) <> 'u_'
		         LIMIT 1
		       ), '')
		FROM potlucks
		CROSS JOIN LATERAL (
			SELECT count(*) AS taken, count(*) FILTER (WHERE value->>'Actor' = $1) AS mine
			FROM jsonb_each(NULLIF(board->'Claims', 'null'::jsonb))
		) AS claims
		WHERE board->>'Host' = $1 OR claims.mine > 0
		ORDER BY created_at DESC, id DESC
		LIMIT 30`, actor)
	if err != nil {
		return nil, wrap("potluck.mine", err)
	}
	defer rows.Close()
	out := []domain.PotluckSummary{}
	for rows.Next() {
		var b domain.PotluckSummary
		if err := rows.Scan(&b.ID, &b.Title, &b.Guests, &b.Host, &b.Taken, &b.Total, &b.Mine, &b.CreatedAt, &b.Image); err != nil {
			return nil, wrap("potluck.mine", err)
		}
		b.CreatedAt = b.CreatedAt.UTC()
		out = append(out, b)
	}
	return out, wrap("potluck.mine", rows.Err())
}

// Если стол уже изменился, возвращаем конфликт и сохраняем первый выбор.
func (r *Potlucks) Save(ctx context.Context, b *domain.Potluck) error {
	result, err := r.pool.Exec(ctx, "UPDATE potlucks SET board=$1,version=version+1 WHERE id=$2 AND version=$3", b, b.ID, b.Version)
	if err != nil {
		return wrap("potluck.update", err)
	}
	if result.RowsAffected() == 0 {
		return domain.ErrConflict
	}
	b.Version++
	return nil
}
