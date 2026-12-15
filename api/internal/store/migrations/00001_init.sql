-- +goose Up

-- Single user: settings is a singleton row.
CREATE TABLE settings (
    id          smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    name        text NOT NULL DEFAULT '',
    theme       text NOT NULL DEFAULT 'dark' CHECK (theme IN ('dark', 'light')),
    timezone    text NOT NULL DEFAULT 'UTC',
    week_start  text NOT NULL DEFAULT 'monday' CHECK (week_start IN ('monday', 'sunday'))
);
INSERT INTO settings (id) VALUES (1);

CREATE TABLE goals (
    id                 text PRIMARY KEY,
    title              text NOT NULL CHECK (title <> ''),
    description        text NOT NULL DEFAULT '',
    category           text NOT NULL DEFAULT '',
    target             double precision NOT NULL CHECK (target > 0),
    unit               text NOT NULL DEFAULT '',
    start_date         date NOT NULL,
    deadline           date NOT NULL,
    driver_activity_id text,
    created_at         timestamptz NOT NULL DEFAULT now(),
    CHECK (deadline >= start_date)
);

CREATE TABLE activities (
    id          text PRIMARY KEY,
    name        text NOT NULL CHECK (name <> ''),
    description text NOT NULL DEFAULT '',
    category    text NOT NULL DEFAULT '',
    type        text NOT NULL CHECK (type IN ('binary', 'measurable', 'observation')),
    -- Weekdays the activity repeats on, Monday = 0.
    schedule    smallint[] NOT NULL DEFAULT '{}' CHECK (schedule <@ ARRAY[0,1,2,3,4,5,6]::smallint[]),
    goal_id     text REFERENCES goals (id) ON DELETE SET NULL,
    start_date  date NOT NULL,
    once_date   date,
    target      double precision,
    unit        text NOT NULL DEFAULT '',
    step        double precision,
    status      text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'archived')),
    created_at  timestamptz NOT NULL DEFAULT now(),
    CHECK (type <> 'measurable' OR target > 0)
);

ALTER TABLE goals
    ADD CONSTRAINT goals_driver_fk FOREIGN KEY (driver_activity_id) REFERENCES activities (id)
    ON DELETE SET NULL DEFERRABLE INITIALLY DEFERRED;

-- Pause and archive are date gaps [from_date, to_date): history stays honest.
-- to_date NULL means the gap is still open.
CREATE TABLE activity_gaps (
    activity_id text NOT NULL REFERENCES activities (id) ON DELETE CASCADE,
    from_date   date NOT NULL,
    to_date     date,
    PRIMARY KEY (activity_id, from_date),
    CHECK (to_date IS NULL OR to_date >= from_date)
);
CREATE UNIQUE INDEX activity_gaps_one_open ON activity_gaps (activity_id) WHERE to_date IS NULL;

CREATE TABLE checkins (
    activity_id text NOT NULL REFERENCES activities (id) ON DELETE CASCADE,
    date        date NOT NULL,
    done        boolean NOT NULL DEFAULT false,
    value       double precision,
    note        text NOT NULL DEFAULT '',
    detail      jsonb,
    updated_at  timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (activity_id, date)
);
CREATE INDEX checkins_by_date ON checkins (date);

CREATE TABLE day_notes (
    date date PRIMARY KEY,
    note text NOT NULL
);

CREATE TABLE journal_entries (
    id         text PRIMARY KEY,
    title      text NOT NULL DEFAULT '',
    body       text NOT NULL DEFAULT '',
    -- The day the entry is about; editable, unlike created_at.
    entry_date date NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE journal_links (
    entry_id    text NOT NULL REFERENCES journal_entries (id) ON DELETE CASCADE,
    goal_id     text REFERENCES goals (id) ON DELETE CASCADE,
    activity_id text REFERENCES activities (id) ON DELETE CASCADE,
    CHECK ((goal_id IS NULL) <> (activity_id IS NULL))
);
CREATE UNIQUE INDEX journal_links_goal ON journal_links (entry_id, goal_id) WHERE goal_id IS NOT NULL;
CREATE UNIQUE INDEX journal_links_activity ON journal_links (entry_id, activity_id) WHERE activity_id IS NOT NULL;

-- +goose Down
DROP TABLE journal_links, journal_entries, day_notes, checkins, activity_gaps;
ALTER TABLE goals DROP CONSTRAINT goals_driver_fk;
DROP TABLE activities, goals, settings;
