package postgres

import (
	"context"
	"encoding/json"

	"github.com/jackc/pgx/v5/pgxpool"

	"racion/internal/domain"
)

type PartnershipRequests struct{ pool *pgxpool.Pool }

func (r *PartnershipRequests) Create(ctx context.Context, req domain.PartnershipRequest) error {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return wrap("partnership.begin", err)
	}
	defer tx.Rollback(ctx)
	tag, err := tx.Exec(ctx, `INSERT INTO partnership_requests (id, company, name, messenger, contact, proposal)
		VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (id) DO NOTHING`,
		req.ID, req.Company, req.Name, req.Messenger, req.Contact, req.Proposal)
	if err != nil {
		return wrap("partnership.create", err)
	}
	if tag.RowsAffected() == 0 {
		return nil // повтор той же отправки после потери ответа
	}
	for i, doc := range req.Documents {
		if _, err := tx.Exec(ctx, `INSERT INTO partnership_documents (request_id, number, name, content) VALUES ($1, $2, $3, $4)`,
			req.ID, i+1, doc.Name, doc.Content); err != nil {
			return wrap("partnership.attach", err)
		}
	}
	return wrap("partnership.commit", tx.Commit(ctx))
}

func (r *PartnershipRequests) List(ctx context.Context, limit, offset int) ([]domain.PartnershipRequest, error) {
	rows, err := r.pool.Query(ctx, `SELECT p.id, p.company, p.name, p.messenger, p.contact, p.proposal, p.created_at,
		COALESCE((SELECT jsonb_agg(jsonb_build_object('number', d.number, 'name', d.name) ORDER BY d.number)
			FROM partnership_documents d WHERE d.request_id = p.id), '[]'::jsonb)
		FROM partnership_requests p ORDER BY p.created_at DESC, p.id DESC LIMIT $1 OFFSET $2`, limit, offset)
	if err != nil {
		return nil, wrap("partnership.list", err)
	}
	defer rows.Close()
	items := make([]domain.PartnershipRequest, 0, limit)
	for rows.Next() {
		var item domain.PartnershipRequest
		var documents []byte
		if err := rows.Scan(&item.ID, &item.Company, &item.Name, &item.Messenger, &item.Contact, &item.Proposal, &item.CreatedAt, &documents); err != nil {
			return nil, wrap("partnership.scan", err)
		}
		if err := json.Unmarshal(documents, &item.Documents); err != nil {
			return nil, wrap("partnership.documents", err)
		}
		items = append(items, item)
	}
	return items, wrap("partnership.rows", rows.Err())
}

func (r *PartnershipRequests) Document(ctx context.Context, id string, number int) (domain.PartnershipDocument, error) {
	var doc domain.PartnershipDocument
	err := r.pool.QueryRow(ctx, `SELECT number, name, content FROM partnership_documents WHERE request_id = $1 AND number = $2`,
		id, number).Scan(&doc.Number, &doc.Name, &doc.Content)
	return doc, wrap("partnership.document", err)
}
