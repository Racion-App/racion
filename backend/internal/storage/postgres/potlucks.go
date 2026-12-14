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
