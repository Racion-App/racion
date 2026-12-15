package postgres

import (
	"context"
	"github.com/jackc/pgx/v5/pgxpool"
	"racion/internal/domain"
)

type TastePairs struct{ pool *pgxpool.Pool }

func (p *TastePairs) Insert(ctx context.Context, host string, deck []string) (string, error) {
	var id string
	err := p.pool.QueryRow(ctx, `INSERT INTO taste_pairs(host,deck) VALUES ($1,$2) RETURNING id`, host, deck).Scan(&id)
	return id, wrap("taste.insert", err)
}

func (p *TastePairs) Get(ctx context.Context, id string) (domain.TastePair, error) {
	r := domain.TastePair{ID: id}
	err := p.pool.QueryRow(ctx, `SELECT host, COALESCE(guest,''), deck, host_likes, guest_likes FROM taste_pairs
 WHERE id=$1 AND expires_at>now()`, id).Scan(&r.Host, &r.Guest, &r.Deck, &r.HostLikes, &r.GuestLikes)
	return r, wrap("taste.get", err)
}

// Место второго участника занимает тот, кто первым отправил ответ, а не предпросмотр ссылки.
// Одновременные голоса владельца и гостя обновляют разные столбцы.
func (p *TastePairs) Vote(ctx context.Context, id, actor string, likes []string, host bool) error {
	q := `UPDATE taste_pairs SET guest=$2,guest_likes=$3
 WHERE id=$1 AND host<>$2 AND guest IS NULL AND expires_at>now()`
	if host {
		q = `UPDATE taste_pairs SET host_likes=$3 WHERE id=$1 AND host=$2 AND host_likes IS NULL AND expires_at>now()`
	}
	result, err := p.pool.Exec(ctx, q, id, actor, likes)
	if err != nil {
		return wrap("taste.vote", err)
	}
	if result.RowsAffected() == 0 {
		return domain.ErrConflict
	}
	return nil
}
