-- +goose Up

ALTER TABLE checkins
    ADD COLUMN focus integer NOT NULL DEFAULT 0 CHECK (focus >= 0);

ALTER TABLE settings
    ADD COLUMN focus_fx jsonb NOT NULL DEFAULT '{}'::jsonb;

-- +goose Down
ALTER TABLE settings DROP COLUMN focus_fx;
ALTER TABLE checkins DROP COLUMN focus;
