package counties

import (
	"context"

	db "hrassistant/api/internal/db/sqlc"
)

// Postgres reads county reference data.
type Postgres struct {
	q *db.Queries
}

func NewPostgres(q *db.Queries) *Postgres {
	return &Postgres{q: q}
}

func (p *Postgres) List(ctx context.Context) ([]County, error) {
	rows, err := p.q.ListCounties(ctx)
	if err != nil {
		return nil, err
	}
	items := make([]County, 0, len(rows))
	for _, row := range rows {
		items = append(items, County{
			ID:   row.ID.String(),
			Code: row.Code,
			Name: row.Name,
		})
	}
	return items, nil
}
