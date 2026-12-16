package httpapi

import (
	"errors"
	"net/http"
	"sort"
	"strings"

	"github.com/go-chi/chi/v5"

	"github.com/pulse/pulse/api/internal/domain"
	"github.com/pulse/pulse/api/internal/stats"
	"github.com/pulse/pulse/api/internal/store"
)

func withProgress(s *stats.State, g store.GoalRow) domain.GoalWithProgress {
	p, ok := s.GoalProgress(g.ID)
	if !ok {
		p = stats.GoalProgress{Target: g.Target}
	}
	return domain.GoalWithProgress{
		Goal:     g.Goal,
		Progress: p,
		Status:   stats.GoalStatus(p),
	}
}

func (a *app) listGoals(w http.ResponseWriter, r *http.Request) {
	today, err := a.today(r)
	if err != nil {
		internal(w, r, err)
		return
	}
	snap, err := a.st.Snapshot(r.Context(), today)
	if err != nil {
		internal(w, r, err)
		return
	}
	out := make([]domain.GoalWithProgress, len(snap.Goals))
	for i, g := range snap.Goals {
		out[i] = withProgress(snap.State, g)
	}
	writeJSON(w, http.StatusOK, out)
}

func (a *app) getGoal(w http.ResponseWriter, r *http.Request) {
	today, err := a.today(r)
	if err != nil {
		internal(w, r, err)
		return
	}
	snap, err := a.st.Snapshot(r.Context(), today)
	if err != nil {
		internal(w, r, err)
		return
	}
	id := chi.URLParam(r, "goalId")
	for _, g := range snap.Goals {
		if g.ID != id {
			continue
		}
		gd, _ := snap.State.GoalDetail(id)
		out := domain.GoalDetail{
			GoalWithProgress: withProgress(snap.State, g),
			GoalDetail:       gd,
			Activities:       []domain.FeedingActivity{},
		}
		// Both the driving activity and any activity explicitly linked to the goal feed it.
		for _, act := range snap.Activities {
			if act.ID != g.Driver && (act.GoalID == nil || *act.GoalID != g.ID) {
				continue
			}
			out.Activities = append(out.Activities, domain.FeedingActivity{
				Activity:    act,
				Drives:      act.ID == g.Driver,
				Consistency: snap.State.HabitConsistency(act.ID, today, 30),
				Streak:      snap.State.Streak(act.ID, today),
			})
		}
		sort.SliceStable(out.Activities, func(i, j int) bool {
			return out.Activities[i].Drives && !out.Activities[j].Drives
		})
		writeJSON(w, http.StatusOK, out)
		return
	}
	notFound(w, "goal")
}

// cleanGoal validates goal input against start, the date the goal begins counting from.
func (a *app) cleanGoal(r *http.Request, in *domain.GoalInput, start string) string {
	in.Title = strings.TrimSpace(in.Title)
	switch {
	case in.Title == "":
		return "A goal needs a title."
	case in.Target <= 0:
		return "The target must be above zero."
	case !validDate(in.Deadline):
		return "The deadline is not a valid date."
	case in.Deadline < start:
		return "The deadline cannot be before the goal starts."
	}
	if _, err := a.st.Activity(r.Context(), in.Driver); err != nil {
		return "The driving activity does not exist."
	}
	return ""
}

func (a *app) createGoal(w http.ResponseWriter, r *http.Request) {
	var in domain.GoalInput
	if decode(w, r, &in) != nil {
		return
	}
	today, err := a.today(r)
	if err != nil {
		internal(w, r, err)
		return
	}
	if msg := a.cleanGoal(r, &in, today); msg != "" {
		fail(w, http.StatusUnprocessableEntity, "invalid_goal", msg)
		return
	}
	g, err := a.st.CreateGoal(r.Context(), in, today, a.now())
	if err != nil {
		internal(w, r, err)
		return
	}
	snap, err := a.st.Snapshot(r.Context(), today)
	if err != nil {
		internal(w, r, err)
		return
	}
	writeJSON(w, http.StatusCreated, withProgress(snap.State, g))
}

func (a *app) updateGoal(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "goalId")
	cur, err := a.st.Goal(r.Context(), id)
	if err != nil {
		if errors.Is(err, store.ErrNotFound) {
			notFound(w, "goal")
			return
		}
		internal(w, r, err)
		return
	}
	var in domain.GoalInput
	if decode(w, r, &in) != nil {
		return
	}
	if msg := a.cleanGoal(r, &in, cur.Start); msg != "" {
		fail(w, http.StatusUnprocessableEntity, "invalid_goal", msg)
		return
	}
	g, err := a.st.UpdateGoal(r.Context(), id, in)
	if err != nil {
		internal(w, r, err)
		return
	}
	today, err := a.today(r)
	if err != nil {
		internal(w, r, err)
		return
	}
	snap, err := a.st.Snapshot(r.Context(), today)
	if err != nil {
		internal(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, withProgress(snap.State, g))
}
