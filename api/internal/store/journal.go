package store

import (
	"context"
	"time"

	"github.com/pulse/pulse/api/internal/domain"
	"github.com/pulse/pulse/api/internal/store/db"
)

func entryFrom(e db.JournalEntry) domain.JournalEntry {
	return domain.JournalEntry{
		ID: e.ID, Date: fromDate(e.EntryDate), Title: e.Title, Body: e.Body, GoalIDs: []string{}, ActivityIDs: []string{},
		CreatedAt: e.CreatedAt.Time.UTC(), UpdatedAt: e.UpdatedAt.Time.UTC(),
	}
}

func (s *Store) Journal(ctx context.Context) ([]domain.JournalEntry, error) {
	rows, err := s.q.ListJournal(ctx)
	if err != nil {
		return nil, wrap("list journal", err)
	}
	links, err := s.q.ListJournalLinks(ctx)
	if err != nil {
		return nil, wrap("list journal links", err)
	}
	byID := map[string]*domain.JournalEntry{}
	out := make([]domain.JournalEntry, len(rows))
	for i, r := range rows {
		out[i] = entryFrom(r)
		byID[r.ID] = &out[i]
	}
	for _, l := range links {
		e := byID[l.EntryID]
		if e == nil {
			continue
		}
		if l.GoalID != nil {
			e.GoalIDs = append(e.GoalIDs, *l.GoalID)
		}
		if l.ActivityID != nil {
			e.ActivityIDs = append(e.ActivityIDs, *l.ActivityID)
		}
	}
	return out, nil
}

func (s *Store) JournalEntry(ctx context.Context, id string) (domain.JournalEntry, error) {
	all, err := s.Journal(ctx)
	if err != nil {
		return domain.JournalEntry{}, err
	}
	for _, e := range all {
		if e.ID == id {
			return e, nil
		}
	}
	return domain.JournalEntry{}, ErrNotFound
}

func writeLinks(ctx context.Context, q *db.Queries, id string, in domain.JournalInput) error {
	if err := q.DeleteJournalLinks(ctx, id); err != nil {
		return err
	}
	for _, g := range in.GoalIDs {
		g := g
		if err := q.InsertJournalGoalLink(ctx, db.InsertJournalGoalLinkParams{EntryID: id, GoalID: &g}); err != nil {
			return err
		}
	}
	for _, a := range in.ActivityIDs {
		a := a
		if err := q.InsertJournalActivityLink(ctx, db.InsertJournalActivityLinkParams{EntryID: id, ActivityID: &a}); err != nil {
			return err
		}
	}
	return nil
}

func (s *Store) CreateJournal(ctx context.Context, in domain.JournalInput, at time.Time) (domain.JournalEntry, error) {
	id := newID("j_")
	err := s.tx(ctx, func(q *db.Queries) error {
		if _, err := q.InsertJournal(ctx, db.InsertJournalParams{ID: id, Title: in.Title, Body: in.Body, EntryDate: toDate(in.Date), CreatedAt: tstz(at)}); err != nil {
			return err
		}
		return writeLinks(ctx, q, id, in)
	})
	if err != nil {
		return domain.JournalEntry{}, wrap("create journal", mapErr(err))
	}
	return s.JournalEntry(ctx, id)
}

func (s *Store) UpdateJournal(ctx context.Context, id string, in domain.JournalInput) (domain.JournalEntry, error) {
	err := s.tx(ctx, func(q *db.Queries) error {
		if _, err := q.UpdateJournal(ctx, db.UpdateJournalParams{ID: id, Title: in.Title, Body: in.Body, EntryDate: toDate(in.Date)}); err != nil {
			return err
		}
		return writeLinks(ctx, q, id, in)
	})
	if err != nil {
		return domain.JournalEntry{}, wrap("update journal", mapErr(err))
	}
	return s.JournalEntry(ctx, id)
}

func (s *Store) DeleteJournal(ctx context.Context, id string) error {
	n, err := s.q.DeleteJournal(ctx, id)
	if err != nil {
		return wrap("delete journal", err)
	}
	if n == 0 {
		return ErrNotFound
	}
	return nil
}
