CREATE TABLE partnership_requests (
    id         text PRIMARY KEY,
    company    text NOT NULL,
    name       text NOT NULL,
    messenger  text NOT NULL CHECK (messenger IN ('telegram', 'whatsapp', 'max')),
    contact    text NOT NULL,
    proposal   text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX partnership_requests_recent ON partnership_requests (created_at DESC, id DESC);

CREATE TABLE partnership_documents (
    request_id text NOT NULL REFERENCES partnership_requests(id) ON DELETE CASCADE,
    number     smallint NOT NULL CHECK (number BETWEEN 1 AND 3),
    name       text NOT NULL,
    content    bytea NOT NULL CHECK (octet_length(content) BETWEEN 1 AND 10485760),
    PRIMARY KEY (request_id, number)
);
