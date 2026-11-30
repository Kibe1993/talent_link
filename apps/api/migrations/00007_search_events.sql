-- +goose Up
-- Search event tracking for employer analytics and hiring trends (spec §5.7.1, §6.6; design §2.3.2.2).
-- Each row records one employer search with the query, filters, and result count.

CREATE TABLE search_events (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    employer_id uuid NOT NULL REFERENCES employer_profiles (id) ON DELETE CASCADE,
    query text NOT NULL,
    filters jsonb NOT NULL DEFAULT '{}',
    result_count integer NOT NULL DEFAULT 0,
    searched_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_search_events_employer_time ON search_events (employer_id, searched_at DESC);
CREATE INDEX idx_search_events_time ON search_events (searched_at DESC);

-- +goose Down

DROP TABLE IF EXISTS search_events;