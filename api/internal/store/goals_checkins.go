package store

import (
	"context"
	"time"

	"github.com/pulse/pulse/api/internal/domain"
	"github.com/pulse/pulse/api/internal/store/db"
)

// GoalRow is a goal as stored: the API's Goal plus its numeric target.
type GoalRow struct {
	domain.Goal
	Target float64
}

func goalFrom(g db.Goal) GoalRow {
	driver := ""
	if g.DriverActivityID != nil {
		driver = *g.DriverActivityID
	}
	return GoalRow{
		Goal: domain.Goal{ID: g.ID, Title: g.Title, Description: g.Description, Category: g.Category, Unit: g.Unit,
			Start: fromDate(g.StartDate), Deadline: fromDate(g.Deadline), Driver: driver},
		Target: g.Target,
	}
}

func (s *Store) Goals(ctx context.Context) ([]GoalRow, error) {
	rows, err := s.q.ListGoals(ctx)
	if err != nil {
		return nil, wrap("list goals", err)
	}
	out := make([]GoalRow, len(rows))
	for i, r := range rows {
		out[i] = goalFrom(r)
	}
	return out, nil
}

func (s *Store) Goal(ctx context.Context, id string) (GoalRow, error) {
	r, err := s.q.GetGoal(ctx, id)
	if err != nil {
		return GoalRow{}, wrap("get goal", mapErr(err))
	}
	return goalFrom(r), nil
}

// CreateGoal stores a goal that starts on start and links its driver activity to it.
func (s *Store) CreateGoal(ctx context.Context, in domain.GoalInput, start string, at time.Time) (GoalRow, error) {
	id := newID("g_")
	var row db.Goal
	err := s.tx(ctx, func(q *db.Queries) error {
		drv := in.Driver
		g, err := q.InsertGoal(ctx, db.InsertGoalParams{
			ID: id, Title: in.Title, Description: in.Description, Category: in.Category, Target: in.Target, Unit: in.Unit,
			StartDate: toDate(start), Deadline: toDate(in.Deadline), DriverActivityID: &drv, CreatedAt: tstz(at),
		})
		if err != nil {
			return err
		}
		row = g
		return q.LinkActivityToGoal(ctx, db.LinkActivityToGoalParams{ID: drv, GoalID: &id})
	})
	if err != nil {
		return GoalRow{}, wrap("create goal", mapErr(err))
	}
	s.invalidateSnapshot()
	return goalFrom(row), nil
}

func (s *Store) UpdateGoal(ctx context.Context, id string, in domain.GoalInput) (GoalRow, error) {
	var row db.Goal
	err := s.tx(ctx, func(q *db.Queries) error {
		drv := in.Driver
		g, err := q.UpdateGoal(ctx, db.UpdateGoalParams{
			ID: id, Title: in.Title, Description: in.Description, Category: in.Category, Target: in.Target,
			Unit: in.Unit, Deadline: toDate(in.Deadline), DriverActivityID: &drv,
		})
		if err != nil {
			return err
		}
		row = g
		return q.LinkActivityToGoal(ctx, db.LinkActivityToGoalParams{ID: drv, GoalID: &id})
	})
	if err != nil {
		return GoalRow{}, wrap("update goal", mapErr(err))
	}
	s.invalidateSnapshot()
	return goalFrom(row), nil
}

func checkinFrom(done bool, value *float64, note string, detail []byte, focus int32) domain.Checkin {
	return domain.Checkin{Done: done, Value: value, Note: note, Detail: detail, Focus: int(focus)}
}

func (s *Store) UpsertCheckin(ctx context.Context, activityID, date string, c domain.Checkin) (domain.Checkin, error) {
	var detail []byte
	if len(c.Detail) > 0 && string(c.Detail) != "null" {
		detail = c.Detail
	}
	r, err := s.q.UpsertCheckin(ctx, db.UpsertCheckinParams{
		ActivityID: activityID, Date: toDate(date), Done: c.Done, Value: c.Value, Note: c.Note, Detail: detail, Focus: int32(c.Focus),
	})
	if err != nil {
		return domain.Checkin{}, wrap("upsert checkin", mapErr(err))
	}
	s.invalidateSnapshot()
	return checkinFrom(r.Done, r.Value, r.Note, r.Detail, r.Focus), nil
}

func (s *Store) DeleteCheckin(ctx context.Context, activityID, date string) error {
	if err := s.q.DeleteCheckin(ctx, db.DeleteCheckinParams{ActivityID: activityID, Date: toDate(date)}); err != nil {
		return wrap("delete checkin", err)
	}
	s.invalidateSnapshot()
	return nil
}

// DayNote returns the note for a date, or "" when there is none.
func (s *Store) DayNote(ctx context.Context, date string) (string, error) {
	n, err := s.q.GetDayNote(ctx, toDate(date))
	if err != nil {
		if mapErr(err) == ErrNotFound {
			return "", nil
		}
		return "", wrap("day note", err)
	}
	return n, nil
}

// SetDayNote stores a note; an empty note removes it.
func (s *Store) SetDayNote(ctx context.Context, date, note string) error {
	if note == "" {
		return wrap("clear day note", s.q.DeleteDayNote(ctx, toDate(date)))
	}
	return wrap("set day note", s.q.UpsertDayNote(ctx, db.UpsertDayNoteParams{Date: toDate(date), Note: note}))
}
