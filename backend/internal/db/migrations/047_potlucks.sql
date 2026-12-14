CREATE TABLE potlucks (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    version bigint NOT NULL DEFAULT 1,
    board jsonb NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);
