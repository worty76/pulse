package store

import (
	"context"
	"encoding/json"
	"time"

	"github.com/pulse/pulse/api/internal/domain"
	"github.com/pulse/pulse/api/internal/stats"
	"github.com/pulse/pulse/api/internal/store/db"
)

func (s *Store) Settings(ctx context.Context) (domain.Settings, error) {
	r, err := s.q.GetSettings(ctx)
	if err != nil {
		return domain.Settings{}, wrap("settings", mapErr(err))
	}
	return domain.Settings{Name: r.Name, Theme: r.Theme, Timezone: r.Timezone, WeekStart: r.WeekStart}, nil
}

func (s *Store) UpdateSettings(ctx context.Context, in domain.Settings) (domain.Settings, error) {
	r, err := s.q.UpdateSettings(ctx, db.UpdateSettingsParams{Name: in.Name, Theme: in.Theme, Timezone: in.Timezone, WeekStart: in.WeekStart})
	if err != nil {
		return domain.Settings{}, wrap("update settings", mapErr(err))
	}
	return domain.Settings{Name: r.Name, Theme: r.Theme, Timezone: r.Timezone, WeekStart: r.WeekStart}, nil
}

func (s *Store) FocusFx(ctx context.Context) (domain.FocusFx, error) {
	raw, err := s.q.GetFocusFx(ctx)
	if err != nil {
		return domain.FocusFx{}, wrap("get focus fx", mapErr(err))
	}
	fx, err := domain.ParseFocusFx(raw)
	if err != nil {
		// Corrupted JSON in storage never breaks the UI: fall back to defaults.
		return domain.DefaultFocusFx(), nil
	}
	return fx, nil
}

func (s *Store) UpdateFocusFx(ctx context.Context, in domain.FocusFx) (domain.FocusFx, error) {
	b, err := json.Marshal(in)
	if err != nil {
		return domain.FocusFx{}, wrap("marshal focus fx", err)
	}
	raw, err := s.q.UpdateFocusFx(ctx, b)
	if err != nil {
		return domain.FocusFx{}, wrap("update focus fx", mapErr(err))
	}
	fx, err := domain.ParseFocusFx(raw)
	if err != nil {
		return domain.DefaultFocusFx(), nil
	}
	return fx, nil
}

func activityFrom(a db.Activity, gaps []stats.Gap) domain.Activity {
	return domain.Activity{
		ID: a.ID, Name: a.Name, Description: a.Description, Category: a.Category, Type: a.Type,
		Schedule: ints(a.Schedule), GoalID: a.GoalID, Start: fromDate(a.StartDate), Status: a.Status,
		Gaps: gaps, Once: fromDate(a.OnceDate), Target: a.Target, Unit: a.Unit, Step: a.Step,
	}
}

func (s *Store) gapsByActivity(ctx context.Context, q *db.Queries) (map[string][]stats.Gap, error) {
	rows, err := q.ListGaps(ctx)
	if err != nil {
		return nil, err
	}
	m := map[string][]stats.Gap{}
	for _, r := range rows {
		g := stats.Gap{From: fromDate(r.FromDate)}
		if r.ToDate.Valid {
			t := fromDate(r.ToDate)
			g.To = &t
		}
		m[r.ActivityID] = append(m[r.ActivityID], g)
	}
	return m, nil
}

func (s *Store) Activities(ctx context.Context) ([]domain.Activity, error) {
	rows, err := s.q.ListActivities(ctx)
	if err != nil {
		return nil, wrap("list activities", err)
	}
	gaps, err := s.gapsByActivity(ctx, s.q)
	if err != nil {
		return nil, wrap("list gaps", err)
	}
	out := make([]domain.Activity, len(rows))
	for i, r := range rows {
		out[i] = activityFrom(r, gaps[r.ID])
	}
	return out, nil
}

func (s *Store) Activity(ctx context.Context, id string) (domain.Activity, error) {
	r, err := s.q.GetActivity(ctx, id)
	if err != nil {
		return domain.Activity{}, wrap("get activity", mapErr(err))
	}
	gaps, err := s.gapsByActivity(ctx, s.q)
	if err != nil {
		return domain.Activity{}, wrap("list gaps", err)
	}
	return activityFrom(r, gaps[id]), nil
}

// CreateActivity stores a new active activity that starts on start.
func (s *Store) CreateActivity(ctx context.Context, in domain.ActivityInput, start string, at time.Time) (domain.Activity, error) {
	r, err := s.q.InsertActivity(ctx, db.InsertActivityParams{
		ID: newID("a_"), Name: in.Name, Description: in.Description, Category: in.Category, Type: in.Type,
		Schedule: int16s(in.Schedule), GoalID: in.GoalID, StartDate: toDate(start), OnceDate: toDate(in.Once),
		Target: in.Target, Unit: in.Unit, Step: in.Step, Status: "active", CreatedAt: tstz(at),
	})
	if err != nil {
		return domain.Activity{}, wrap("insert activity", mapErr(err))
	}
	s.invalidateSnapshot()
	return activityFrom(r, nil), nil
}

func (s *Store) UpdateActivity(ctx context.Context, id string, in domain.ActivityInput) (domain.Activity, error) {
	r, err := s.q.UpdateActivity(ctx, db.UpdateActivityParams{
		ID: id, Name: in.Name, Description: in.Description, Category: in.Category, Type: in.Type,
		Schedule: int16s(in.Schedule), GoalID: in.GoalID, Target: in.Target, Unit: in.Unit, Step: in.Step,
	})
	if err != nil {
		return domain.Activity{}, wrap("update activity", mapErr(err))
	}
	s.invalidateSnapshot()
	return s.Activity(ctx, r.ID)
}

// SetStatus pauses, resumes or archives an activity as of today. Leaving "active" opens a
// date gap; returning to "active" closes it, so earlier days keep the schedule they had.
func (s *Store) SetStatus(ctx context.Context, id, status, today string) (domain.Activity, error) {
	err := s.tx(ctx, func(q *db.Queries) error {
		cur, err := q.GetActivity(ctx, id)
		if err != nil {
			return mapErr(err)
		}
		switch {
		case status == "active":
			if err := q.CloseOpenGap(ctx, db.CloseOpenGapParams{ActivityID: id, ToDate: toDate(today)}); err != nil {
				return err
			}
			if err := q.DropEmptyOpenGap(ctx, db.DropEmptyOpenGapParams{ActivityID: id, FromDate: toDate(today)}); err != nil {
				return err
			}
		case cur.Status == "active":
			if err := q.OpenGap(ctx, db.OpenGapParams{ActivityID: id, FromDate: toDate(today)}); err != nil {
				return err
			}
		}
		return q.SetActivityStatus(ctx, db.SetActivityStatusParams{ID: id, Status: status})
	})
	if err != nil {
		return domain.Activity{}, wrap("set status", mapErr(err))
	}
	s.invalidateSnapshot()
	return s.Activity(ctx, id)
}
