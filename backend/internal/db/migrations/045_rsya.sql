ALTER TABLE users ADD COLUMN IF NOT EXISTS rsya_disabled boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS rsya_groups (
    role text PRIMARY KEY CHECK (role IN ('user', 'moderator', 'admin')),
    disabled boolean NOT NULL DEFAULT false
);
INSERT INTO rsya_groups (role) VALUES ('user'), ('moderator'), ('admin')
ON CONFLICT DO NOTHING;
