package httpapi

import (
	"net/http"
	"strings"
	"time"

	"github.com/pulse/pulse/api/internal/seed"
)

func (a *app) getSettings(w http.ResponseWriter, r *http.Request) {
	s, err := a.st.Settings(r.Context())
	if err != nil {
		internal(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, s)
}

func (a *app) updateSettings(w http.ResponseWriter, r *http.Request) {
	cur, err := a.st.Settings(r.Context())
	if err != nil {
		internal(w, r, err)
		return
	}
	// Pointer fields preserve omitted values on partial PATCH updates.
	var in struct {
		Name      *string `json:"name"`
		Theme     *string `json:"theme"`
		Timezone  *string `json:"timezone"`
		WeekStart *string `json:"weekStart"`
	}
	if decode(w, r, &in) != nil {
		return
	}
	if in.Name != nil {
		cur.Name = strings.TrimSpace(*in.Name)
		if len([]rune(cur.Name)) > 80 {
			fail(w, http.StatusUnprocessableEntity, "invalid_settings", "The name is too long.")
			return
		}
	}
	if in.Theme != nil {
		if *in.Theme != "dark" && *in.Theme != "light" {
			fail(w, http.StatusUnprocessableEntity, "invalid_settings", "The theme must be dark or light.")
			return
		}
		cur.Theme = *in.Theme
	}
	if in.WeekStart != nil {
		if *in.WeekStart != "monday" && *in.WeekStart != "sunday" {
			fail(w, http.StatusUnprocessableEntity, "invalid_settings", "The week starts on monday or sunday.")
			return
		}
		cur.WeekStart = *in.WeekStart
	}
	if in.Timezone != nil {
		if _, err := time.LoadLocation(*in.Timezone); err != nil || *in.Timezone == "" || *in.Timezone == "Local" {
			fail(w, http.StatusUnprocessableEntity, "invalid_timezone", "That is not a known timezone, for example Europe/Berlin.")
			return
		}
		cur.Timezone = *in.Timezone
	}
	s, err := a.st.UpdateSettings(r.Context(), cur)
	if err != nil {
		internal(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, s)
}

func (a *app) seed(w http.ResponseWriter, r *http.Request) {
	today, err := a.today(r)
	if err != nil {
		internal(w, r, err)
		return
	}
	if err := seed.Load(r.Context(), a.st, today); err != nil {
		internal(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{"status": "seeded", "today": today})
}
