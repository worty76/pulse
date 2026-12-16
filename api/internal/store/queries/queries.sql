-- name: GetSettings :one
SELECT name, theme, timezone, week_start FROM settings WHERE id = 1;

-- name: UpdateSettings :one
UPDATE settings SET name = $1, theme = $2, timezone = $3, week_start = $4 WHERE id = 1
RETURNING name, theme, timezone, week_start;

-- name: GetFocusFx :one
SELECT focus_fx FROM settings WHERE id = 1;

-- name: UpdateFocusFx :one
UPDATE settings SET focus_fx = $1 WHERE id = 1
RETURNING focus_fx;

-- name: ListActivities :many
SELECT * FROM activities ORDER BY created_at, id;

-- name: GetActivity :one
SELECT * FROM activities WHERE id = $1;

-- name: InsertActivity :one
INSERT INTO activities (id, name, description, category, type, schedule, goal_id, start_date, once_date, target, unit, step, status, created_at)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
RETURNING *;

-- name: UpdateActivity :one
UPDATE activities SET name = $2, description = $3, category = $4, type = $5, schedule = $6,
    goal_id = $7, target = $8, unit = $9, step = $10
WHERE id = $1 RETURNING *;

-- name: SetActivityStatus :exec
UPDATE activities SET status = $2 WHERE id = $1;

-- name: ListGaps :many
SELECT activity_id, from_date, to_date FROM activity_gaps ORDER BY activity_id, from_date;

-- name: OpenGap :exec
INSERT INTO activity_gaps (activity_id, from_date) VALUES ($1, $2)
ON CONFLICT (activity_id, from_date) DO UPDATE SET to_date = NULL;

-- name: CloseOpenGap :exec
UPDATE activity_gaps SET to_date = $2 WHERE activity_id = $1 AND to_date IS NULL AND from_date < $2;

-- name: DropEmptyOpenGap :exec
-- A gap opened and closed on the same day never hid a day, so it is removed.
DELETE FROM activity_gaps WHERE activity_id = $1 AND to_date IS NULL AND from_date >= $2;

-- name: ListGoals :many
SELECT * FROM goals ORDER BY created_at, id;

-- name: GetGoal :one
SELECT * FROM goals WHERE id = $1;

-- name: InsertGoal :one
INSERT INTO goals (id, title, description, category, target, unit, start_date, deadline, driver_activity_id, created_at)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING *;

-- name: UpdateGoal :one
UPDATE goals SET title = $2, description = $3, category = $4, target = $5, unit = $6, deadline = $7, driver_activity_id = $8
WHERE id = $1 RETURNING *;

-- name: ListCheckins :many
SELECT activity_id, date, done, value, note, detail, focus FROM checkins;

-- name: ListCheckinsOn :many
SELECT activity_id, date, done, value, note, detail, focus FROM checkins WHERE date = $1;

-- name: UpsertCheckin :one
INSERT INTO checkins (activity_id, date, done, value, note, detail, focus)
VALUES ($1, $2, $3, $4, $5, $6, $7)
ON CONFLICT (activity_id, date) DO UPDATE
SET done = EXCLUDED.done, value = EXCLUDED.value, note = EXCLUDED.note, detail = EXCLUDED.detail, focus = EXCLUDED.focus, updated_at = now()
RETURNING activity_id, date, done, value, note, detail, focus;

-- name: DeleteCheckin :exec
DELETE FROM checkins WHERE activity_id = $1 AND date = $2;

-- name: GetDayNote :one
SELECT note FROM day_notes WHERE date = $1;

-- name: UpsertDayNote :exec
INSERT INTO day_notes (date, note) VALUES ($1, $2)
ON CONFLICT (date) DO UPDATE SET note = EXCLUDED.note;

-- name: DeleteDayNote :exec
DELETE FROM day_notes WHERE date = $1;

-- name: ListJournal :many
SELECT * FROM journal_entries ORDER BY created_at DESC, id DESC;

-- name: GetJournal :one
SELECT * FROM journal_entries WHERE id = $1;

-- name: InsertJournal :one
INSERT INTO journal_entries (id, title, body, entry_date, created_at, updated_at)
VALUES ($1, $2, $3, $4, $5, $5) RETURNING *;

-- name: UpdateJournal :one
UPDATE journal_entries SET title = $2, body = $3, entry_date = $4, updated_at = now() WHERE id = $1 RETURNING *;

-- name: DeleteJournal :execrows
DELETE FROM journal_entries WHERE id = $1;

-- name: ListJournalLinks :many
SELECT entry_id, goal_id, activity_id FROM journal_links;

-- name: InsertJournalGoalLink :exec
INSERT INTO journal_links (entry_id, goal_id) VALUES ($1, $2) ON CONFLICT DO NOTHING;

-- name: InsertJournalActivityLink :exec
INSERT INTO journal_links (entry_id, activity_id) VALUES ($1, $2) ON CONFLICT DO NOTHING;

-- name: DeleteJournalLinks :exec
DELETE FROM journal_links WHERE entry_id = $1;

-- name: WipeAll :exec
TRUNCATE journal_links, journal_entries, day_notes, checkins, activity_gaps, activities, goals RESTART IDENTITY CASCADE;

-- name: LinkActivityToGoal :exec
-- An activity keeps the first goal it fed; driving a second goal does not move it.
UPDATE activities SET goal_id = $2 WHERE id = $1 AND goal_id IS NULL;

-- name: InsertGap :exec
INSERT INTO activity_gaps (activity_id, from_date, to_date) VALUES ($1, $2, $3);
