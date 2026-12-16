package httpapi

import (
	"errors"
	"net/http"
	"strings"

	"github.com/go-chi/chi/v5"

	"github.com/pulse/pulse/api/internal/domain"
	"github.com/pulse/pulse/api/internal/store"
)

func (a *app) listJournal(w http.ResponseWriter, r *http.Request) {
	list, err := a.st.Journal(r.Context())
	if err != nil {
		internal(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, list)
}

// cleanJournal normalises a journal payload; fallback supplies the date when omitted.
func cleanJournal(in *domain.JournalInput, today, fallback string) string {
	in.Title = strings.TrimSpace(in.Title)
	if in.Date == "" {
		in.Date = fallback
	}
	if !validDate(in.Date) || in.Date > today {
		return "The entry needs a real date that is not in the future."
	}
	if in.GoalIDs == nil {
		in.GoalIDs = []string{}
	}
	if in.ActivityIDs == nil {
		in.ActivityIDs = []string{}
	}
	return ""
}

func (a *app) createJournal(w http.ResponseWriter, r *http.Request) {
	var in domain.JournalInput
	if decode(w, r, &in) != nil {
		return
	}
	today, err := a.today(r)
	if err != nil {
		internal(w, r, err)
		return
	}
	if msg := cleanJournal(&in, today, today); msg != "" {
		fail(w, http.StatusUnprocessableEntity, "invalid_journal", msg)
		return
	}
	e, err := a.st.CreateJournal(r.Context(), in, a.now().UTC())
	if err != nil {
		if errors.Is(err, store.ErrBadRef) {
			fail(w, http.StatusUnprocessableEntity, "invalid_journal", "A linked goal or activity does not exist.")
			return
		}
		internal(w, r, err)
		return
	}
	writeJSON(w, http.StatusCreated, e)
}

func (a *app) updateJournal(w http.ResponseWriter, r *http.Request) {
	var in domain.JournalInput
	if decode(w, r, &in) != nil {
		return
	}
	id := chi.URLParam(r, "id")
	cur, err := a.st.JournalEntry(r.Context(), id)
	if err != nil {
		if errors.Is(err, store.ErrNotFound) {
			notFound(w, "entry")
			return
		}
		internal(w, r, err)
		return
	}
	today, err := a.today(r)
	if err != nil {
		internal(w, r, err)
		return
	}
	if msg := cleanJournal(&in, today, cur.Date); msg != "" {
		fail(w, http.StatusUnprocessableEntity, "invalid_journal", msg)
		return
	}
	e, err := a.st.UpdateJournal(r.Context(), id, in)
	if err != nil {
		switch {
		case errors.Is(err, store.ErrNotFound):
			notFound(w, "entry")
		case errors.Is(err, store.ErrBadRef):
			fail(w, http.StatusUnprocessableEntity, "invalid_journal", "A linked goal or activity does not exist.")
		default:
			internal(w, r, err)
		}
		return
	}
	writeJSON(w, http.StatusOK, e)
}

func (a *app) deleteJournal(w http.ResponseWriter, r *http.Request) {
	if err := a.st.DeleteJournal(r.Context(), chi.URLParam(r, "id")); err != nil {
		if errors.Is(err, store.ErrNotFound) {
			notFound(w, "entry")
			return
		}
		internal(w, r, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
