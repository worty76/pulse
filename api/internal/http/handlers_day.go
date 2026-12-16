package httpapi

import (
	"net/http"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"

	"github.com/pulse/pulse/api/internal/domain"
	"github.com/pulse/pulse/api/internal/stats"
)

// today resolves the current YYYY-MM-DD date in the user's configured timezone.
func (a *app) today(r *http.Request) (string, error) {
	s, err := a.st.Settings(r.Context())
	if err != nil {
		return "", err
	}
	loc, err := time.LoadLocation(s.Timezone)
	if err != nil {
		loc = time.UTC
	}
	return a.now().In(loc).Format("2006-01-02"), nil
}

func (a *app) health(w http.ResponseWriter, r *http.Request) {
	if _, err := a.st.Settings(r.Context()); err != nil {
		fail(w, http.StatusServiceUnavailable, "unavailable", "The database is not reachable.")
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

func notFound(w http.ResponseWriter, what string) {
	fail(w, http.StatusNotFound, "not_found", "That "+what+" does not exist.")
}

func (a *app) getDay(w http.ResponseWriter, r *http.Request) {
	today, err := a.today(r)
	if err != nil {
		internal(w, r, err)
		return
	}
	date := chi.URLParam(r, "date")
	if date == "today" {
		// Lets clients request "today" without knowing the server's timezone clock.
		date = today
	}
	if !validDate(date) {
		fail(w, http.StatusUnprocessableEntity, "invalid_date", "Dates look like 2026-12-15.")
		return
	}
	snap, err := a.st.Snapshot(r.Context(), today)
	if err != nil {
		internal(w, r, err)
		return
	}
	note, err := a.st.DayNote(r.Context(), date)
	if err != nil {
		internal(w, r, err)
		return
	}

	s := snap.State
	prog := s.DayProgress(date)
	items := []domain.DayItem{}
	for i, h := range s.Habits {
		if !h.IsScheduled(date) {
			continue
		}
		it := domain.DayItem{
			Activity: snap.Activities[i],
			Streak:   s.Streak(h.ID, date),
		}
		if c, ok := snap.Checkins[date][h.ID]; ok {
			c := c
			it.Checkin = &c
			sc := s.Checkins[date][h.ID]
			it.Done = h.IsDone(&sc)
		}
		items = append(items, it)
	}

	wend := date
	if date > today {
		wend = today
	}
	writeJSON(w, http.StatusOK, domain.Day{
		Today:             today,
		Date:              date,
		Status:            s.DayStatus(date),
		Progress:          prog,
		Note:              note,
		Items:             items,
		Week:              s.SeriesDaily(stats.AddDays(date, 6-stats.Dow(date)), 7),
		WeeklyConsistency: s.WeeklyConsistency(wend),
	})
}

func (a *app) putDayNote(w http.ResponseWriter, r *http.Request) {
	date := chi.URLParam(r, "date")
	if !validDate(date) {
		fail(w, http.StatusUnprocessableEntity, "invalid_date", "Dates look like 2026-12-15.")
		return
	}
	var in struct {
		Note string `json:"note"`
	}
	if decode(w, r, &in) != nil {
		return
	}
	trimmed := strings.TrimSpace(in.Note)
	if err := a.st.SetDayNote(r.Context(), date, trimmed); err != nil {
		internal(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{"date": date, "note": trimmed})
}
