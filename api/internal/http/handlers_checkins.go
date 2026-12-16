package httpapi

import (
	"errors"
	"net/http"

	"github.com/go-chi/chi/v5"

	"github.com/pulse/pulse/api/internal/domain"
	"github.com/pulse/pulse/api/internal/stats"
	"github.com/pulse/pulse/api/internal/store"
)

func (a *app) putCheckin(w http.ResponseWriter, r *http.Request) {
	id, date := chi.URLParam(r, "activityId"), chi.URLParam(r, "date")
	if !validDate(date) {
		fail(w, http.StatusUnprocessableEntity, "invalid_date", "Dates look like 2026-12-15.")
		return
	}
	if _, err := a.st.Activity(r.Context(), id); err != nil {
		if errors.Is(err, store.ErrNotFound) {
			notFound(w, "activity")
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
	if date > stats.AddDays(today, 1) {
		fail(w, http.StatusUnprocessableEntity, "date_too_far_ahead", "A check-in can be recorded up to tomorrow, not further ahead.")
		return
	}
	var in domain.Checkin
	if decode(w, r, &in) != nil {
		return
	}
	if in.Value != nil && *in.Value < 0 {
		fail(w, http.StatusUnprocessableEntity, "invalid_checkin", "A value cannot be negative.")
		return
	}
	if in.Focus < 0 {
		fail(w, http.StatusUnprocessableEntity, "invalid_checkin", "Focus seconds cannot be negative.")
		return
	}
	c, err := a.st.UpsertCheckin(r.Context(), id, date, in)
	if err != nil {
		internal(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, c)
}

func (a *app) deleteCheckin(w http.ResponseWriter, r *http.Request) {
	id, date := chi.URLParam(r, "activityId"), chi.URLParam(r, "date")
	if !validDate(date) {
		fail(w, http.StatusUnprocessableEntity, "invalid_date", "Dates look like 2026-12-15.")
		return
	}
	if err := a.st.DeleteCheckin(r.Context(), id, date); err != nil {
		internal(w, r, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
