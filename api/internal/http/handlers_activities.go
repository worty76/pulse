package httpapi

import (
	"errors"
	"net/http"
	"sort"
	"strings"

	"github.com/go-chi/chi/v5"

	"github.com/pulse/pulse/api/internal/domain"
	"github.com/pulse/pulse/api/internal/store"
)

var (
	activityTypes = map[string]bool{"binary": true, "measurable": true, "observation": true}
	statuses      = map[string]bool{"active": true, "paused": true, "archived": true}
)

// cleanActivity validates and normalises input. existingOnce preserves the
// stored one-off date on updates, since one-off activities may have an empty schedule.
func cleanActivity(in *domain.ActivityInput, existingOnce string) string {
	in.Name = strings.TrimSpace(in.Name)
	switch {
	case in.Name == "":
		return "An activity needs a name."
	case !activityTypes[in.Type]:
		return "The type must be binary, measurable or observation."
	case in.Type == "measurable" && (in.Target == nil || *in.Target <= 0):
		return "A measurable activity needs a target above zero."
	case in.Once != "" && !validDate(in.Once):
		return "The one-off date is not a valid date."
	}
	seen := map[int]bool{}
	sched := make([]int, 0, len(in.Schedule))
	for _, d := range in.Schedule {
		if d < 0 || d > 6 {
			return "Weekdays run from 0 (Monday) to 6 (Sunday)."
		}
		if !seen[d] {
			seen[d] = true
			sched = append(sched, d)
		}
	}
	sort.Ints(sched)
	in.Schedule = sched
	if len(sched) == 0 && in.Once == "" && existingOnce == "" {
		return "Choose at least one weekday, or a single date."
	}
	return ""
}

func (a *app) listActivities(w http.ResponseWriter, r *http.Request) {
	list, err := a.st.Activities(r.Context())
	if err != nil {
		internal(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, list)
}

func (a *app) getActivity(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "activityId")
	today, err := a.today(r)
	if err != nil {
		internal(w, r, err)
		return
	}
	date := r.URL.Query().Get("date")
	if date == "" {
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
	act, ok := snap.ByID[id]
	if !ok {
		notFound(w, "activity")
		return
	}
	st, _ := snap.State.ActivityStats(id, date)
	writeJSON(w, http.StatusOK, domain.ActivityDetail{Activity: act, ActivityStats: st})
}

func (a *app) createActivity(w http.ResponseWriter, r *http.Request) {
	var in domain.ActivityInput
	if decode(w, r, &in) != nil {
		return
	}
	if msg := cleanActivity(&in, ""); msg != "" {
		fail(w, http.StatusUnprocessableEntity, "invalid_activity", msg)
		return
	}
	today, err := a.today(r)
	if err != nil {
		internal(w, r, err)
		return
	}
	start := today
	if in.Once != "" {
		start = in.Once
	}
	act, err := a.st.CreateActivity(r.Context(), in, start, a.now())
	if err != nil {
		if errors.Is(err, store.ErrBadRef) {
			fail(w, http.StatusUnprocessableEntity, "invalid_activity", "That goal does not exist.")
			return
		}
		internal(w, r, err)
		return
	}
	writeJSON(w, http.StatusCreated, act)
}

func (a *app) updateActivity(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "activityId")
	cur, err := a.st.Activity(r.Context(), id)
	if err != nil {
		if errors.Is(err, store.ErrNotFound) {
			notFound(w, "activity")
			return
		}
		internal(w, r, err)
		return
	}
	var in domain.ActivityInput
	if decode(w, r, &in) != nil {
		return
	}
	if msg := cleanActivity(&in, cur.Once); msg != "" {
		fail(w, http.StatusUnprocessableEntity, "invalid_activity", msg)
		return
	}
	act, err := a.st.UpdateActivity(r.Context(), id, in)
	if err != nil {
		if errors.Is(err, store.ErrBadRef) {
			fail(w, http.StatusUnprocessableEntity, "invalid_activity", "That goal does not exist.")
			return
		}
		internal(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, act)
}

func (a *app) setActivityStatus(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "activityId")
	var in struct {
		Status string `json:"status"`
	}
	if decode(w, r, &in) != nil {
		return
	}
	if !statuses[in.Status] {
		fail(w, http.StatusUnprocessableEntity, "invalid_status", "The status must be active, paused or archived.")
		return
	}
	today, err := a.today(r)
	if err != nil {
		internal(w, r, err)
		return
	}
	act, err := a.st.SetStatus(r.Context(), id, in.Status, today)
	if err != nil {
		if errors.Is(err, store.ErrNotFound) {
			notFound(w, "activity")
			return
		}
		internal(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, act)
}
