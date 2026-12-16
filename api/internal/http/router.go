// Package httpapi is the REST layer. Its contract is openapi.yaml.
package httpapi

import (
	"log/slog"
	"net/http"
	"time"

	"github.com/go-chi/chi/v5"

	"github.com/pulse/pulse/api/internal/store"
)

type Config struct {
	Store *store.Store
	// Now is the clock; "today" is derived from it in the user's timezone.
	Now func() time.Time
	// AllowSeed registers POST /seed. Leave it off in production.
	AllowSeed bool
}

type app struct {
	st        *store.Store
	now       func() time.Time
	allowSeed bool
}

func NewRouter(c Config) http.Handler {
	if c.Now == nil {
		c.Now = time.Now
	}
	a := &app{st: c.Store, now: c.Now, allowSeed: c.AllowSeed}
	r := chi.NewRouter()
	r.Use(recoverer, logger)

	r.Get("/healthz", a.health)

	r.Get("/day/{date}", a.getDay)
	r.Put("/day/{date}/note", a.putDayNote)
	r.Put("/checkins/{activityId}/{date}", a.putCheckin)
	r.Delete("/checkins/{activityId}/{date}", a.deleteCheckin)

	r.Get("/activities", a.listActivities)
	r.Post("/activities", a.createActivity)
	r.Get("/activities/{activityId}", a.getActivity)
	r.Patch("/activities/{activityId}", a.updateActivity)
	r.Post("/activities/{activityId}/status", a.setActivityStatus)

	r.Get("/goals", a.listGoals)
	r.Post("/goals", a.createGoal)
	r.Get("/goals/{goalId}", a.getGoal)
	r.Patch("/goals/{goalId}", a.updateGoal)

	r.Get("/history", a.getHistory)
	r.Get("/insights", a.getInsights)

	r.Get("/journal", a.listJournal)
	r.Post("/journal", a.createJournal)
	r.Put("/journal/{id}", a.updateJournal)
	r.Delete("/journal/{id}", a.deleteJournal)

	r.Get("/settings", a.getSettings)
	r.Patch("/settings", a.updateSettings)
	r.Get("/settings/focus-fx", a.getFocusFx)
	r.Put("/settings/focus-fx", a.putFocusFx)

	if c.AllowSeed {
		r.Post("/seed", a.seed)
	}

	r.NotFound(func(w http.ResponseWriter, _ *http.Request) {
		fail(w, 404, "not_found", "There is nothing at this address.")
	})
	r.MethodNotAllowed(func(w http.ResponseWriter, _ *http.Request) {
		fail(w, 405, "method_not_allowed", "This address does not accept that method.")
	})
	return r
}

func recoverer(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		defer func() {
			if rec := recover(); rec != nil {
				slog.Error("panic", "path", r.URL.Path, "panic", rec)
				fail(w, 500, "internal", "Something went wrong on our side.")
			}
		}()
		next.ServeHTTP(w, r)
	})
}

func logger(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		sw := &statusWriter{ResponseWriter: w, status: 200}
		next.ServeHTTP(sw, r)
		slog.Info("request", "method", r.Method, "path", r.URL.Path, "status", sw.status, "ms", time.Since(start).Milliseconds())
	})
}

type statusWriter struct {
	http.ResponseWriter
	status int
}

func (s *statusWriter) WriteHeader(c int) { s.status = c; s.ResponseWriter.WriteHeader(c) }
