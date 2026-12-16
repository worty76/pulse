package store

import (
	"context"
	"time"

	"github.com/pulse/pulse/api/internal/domain"
	"github.com/pulse/pulse/api/internal/store/db"
)

// CheckinRow is a check-in with its activity and date, used for bulk import.
type CheckinRow struct {
	ActivityID string
	Date       string
	domain.Checkin
}

// Dataset is a complete set of user data. Import replaces everything with it.
type Dataset struct {
	Name       string
	Theme      string
	Activities []domain.Activity // in display order; Gaps and Status are stored as given
	Goals      []GoalRow
	Checkins   []CheckinRow
	DayNotes   map[string]string
	Journal    []domain.JournalEntry
}

// Import wipes all user data and loads the dataset in one transaction. The timezone and
// week start of the existing settings are kept.
func (s *Store) Import(ctx context.Context, ds Dataset) error {
	base := time.Now().UTC().Truncate(time.Millisecond)
	err := wrap("import", s.tx(ctx, func(q *db.Queries) error {
		if err := q.WipeAll(ctx); err != nil {
			return err
		}
		cur, err := q.GetSettings(ctx)
		if err != nil {
			return err
		}
		if _, err := q.UpdateSettings(ctx, db.UpdateSettingsParams{Name: ds.Name, Theme: ds.Theme, Timezone: cur.Timezone, WeekStart: cur.WeekStart}); err != nil {
			return err
		}
		// Goals first (activities point at them); a goal's driver is checked at commit.
		for i, g := range ds.Goals {
			drv := g.Driver
			if _, err := q.InsertGoal(ctx, db.InsertGoalParams{
				ID: g.ID, Title: g.Title, Description: g.Description, Category: g.Category, Target: g.Target, Unit: g.Unit,
				StartDate: toDate(g.Start), Deadline: toDate(g.Deadline), DriverActivityID: &drv, CreatedAt: tstz(base.Add(time.Duration(i) * time.Millisecond)),
			}); err != nil {
				return err
			}
		}
		for i, a := range ds.Activities {
			if _, err := q.InsertActivity(ctx, db.InsertActivityParams{
				ID: a.ID, Name: a.Name, Description: a.Description, Category: a.Category, Type: a.Type, Schedule: int16s(a.Schedule),
				GoalID: a.GoalID, StartDate: toDate(a.Start), OnceDate: toDate(a.Once), Target: a.Target, Unit: a.Unit, Step: a.Step,
				Status: a.Status, CreatedAt: tstz(base.Add(time.Duration(i) * time.Millisecond)),
			}); err != nil {
				return err
			}
			for _, g := range a.Gaps {
				if err := q.InsertGap(ctx, db.InsertGapParams{ActivityID: a.ID, FromDate: toDate(g.From), ToDate: toDatePtr(g.To)}); err != nil {
					return err
				}
			}
		}
		for _, c := range ds.Checkins {
			var detail []byte
			if len(c.Detail) > 0 {
				detail = c.Detail
			}
			if _, err := q.UpsertCheckin(ctx, db.UpsertCheckinParams{ActivityID: c.ActivityID, Date: toDate(c.Date), Done: c.Done, Value: c.Value, Note: c.Note, Detail: detail, Focus: int32(c.Focus)}); err != nil {
				return err
			}
		}
		for d, n := range ds.DayNotes {
			if err := q.UpsertDayNote(ctx, db.UpsertDayNoteParams{Date: toDate(d), Note: n}); err != nil {
				return err
			}
		}
		for _, j := range ds.Journal {
			if _, err := q.InsertJournal(ctx, db.InsertJournalParams{ID: j.ID, Title: j.Title, Body: j.Body, EntryDate: toDate(j.Date), CreatedAt: tstz(j.CreatedAt)}); err != nil {
				return err
			}
			if err := writeLinks(ctx, q, j.ID, domain.JournalInput{GoalIDs: j.GoalIDs, ActivityIDs: j.ActivityIDs}); err != nil {
				return err
			}
		}
		return nil
	}))
	if err == nil {
		s.invalidateSnapshot()
	}
	return err
}
