package store

import (
	"context"
	"time"

	"github.com/jackc/pgx/v5/pgtype"

	"github.com/pulse/pulse/api/internal/domain"
	"github.com/pulse/pulse/api/internal/stats"
)

func tstz(t time.Time) pgtype.Timestamptz { return pgtype.Timestamptz{Time: t, Valid: true} }

// Snapshot is everything the derived numbers need, read in one go. The data of a
// single-user tracker is small, so the stats run in memory over the whole history
// and stay identical to the golden-tested implementation.
type Snapshot struct {
	State      *stats.State
	Activities []domain.Activity
	Goals      []GoalRow
	ByID       map[string]domain.Activity
	Checkins   map[string]map[string]domain.Checkin // date -> activity id -> check-in
}

// Snapshot returns a read-only view of all state needed for derived stats.
// Results are cached per calendar day and invalidated on any write so repeated
// reads avoid scanning the full check-in history. Callers must not mutate the
// returned Snapshot.
func (s *Store) Snapshot(ctx context.Context, today string) (*Snapshot, error) {
	s.mu.RLock()
	if s.snapCache != nil && s.snapToday == today {
		cached := s.snapCache
		s.mu.RUnlock()
		return cached, nil
	}
	gen := s.snapGen
	s.mu.RUnlock()

	acts, err := s.Activities(ctx)
	if err != nil {
		return nil, err
	}
	goals, err := s.Goals(ctx)
	if err != nil {
		return nil, err
	}
	rows, err := s.q.ListCheckins(ctx)
	if err != nil {
		return nil, wrap("list checkins", err)
	}
	snap := &Snapshot{
		State:      &stats.State{Today: today, Checkins: stats.Checkins{}},
		Activities: acts, Goals: goals,
		ByID:     map[string]domain.Activity{},
		Checkins: map[string]map[string]domain.Checkin{},
	}
	for _, a := range acts {
		snap.ByID[a.ID] = a
		h := stats.Habit{ID: a.ID, Category: a.Category, Type: a.Type, Schedule: a.Schedule, Start: a.Start, Once: a.Once, Gaps: a.Gaps}
		if a.Target != nil {
			h.Target = *a.Target
		}
		snap.State.Habits = append(snap.State.Habits, h)
	}
	for _, g := range goals {
		snap.State.Goals = append(snap.State.Goals, stats.Goal{ID: g.ID, Target: g.Target, Driver: g.Driver, Start: g.Start, Deadline: g.Deadline})
	}
	for _, r := range rows {
		date := fromDate(r.Date)
		c := checkinFrom(r.Done, r.Value, r.Note, r.Detail, r.Focus)
		if snap.Checkins[date] == nil {
			snap.Checkins[date] = map[string]domain.Checkin{}
			snap.State.Checkins[date] = map[string]stats.Checkin{}
		}
		snap.Checkins[date][r.ActivityID] = c
		snap.State.Checkins[date][r.ActivityID] = stats.Checkin{Done: r.Done, Value: r.Value, Note: r.Note}
	}
	s.mu.Lock()
	if s.snapGen == gen {
		s.snapToday = today
		s.snapCache = snap
	}
	s.mu.Unlock()
	return snap, nil
}
