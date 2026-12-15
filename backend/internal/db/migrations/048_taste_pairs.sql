CREATE TABLE taste_pairs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    deck text[] NOT NULL CHECK (cardinality(deck) BETWEEN 1 AND 16),
    host text NOT NULL,
    guest text,
    host_likes text[],
    guest_likes text[],
    expires_at timestamptz NOT NULL DEFAULT (now() + interval '7 days'),
    CHECK (guest IS NULL OR guest <> host)
);
CREATE INDEX taste_pairs_expiry ON taste_pairs(expires_at);
