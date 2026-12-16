package httpapi

import (
	"net/http"
	"sort"
	"strconv"

	"github.com/pulse/pulse/api/internal/domain"
	"github.com/pulse/pulse/api/internal/stats"
)

func (a *app) getHistory(w http.ResponseWriter, r *http.Request) {
	m := monthRe.FindStringSubmatch(r.URL.Query().Get("month"))
	if m == nil {
		fail(w, http.StatusUnprocessableEntity, "invalid_month", "The month looks like 2026-12.")
		return
	}
	year, _ := strconv.Atoi(m[1])
	month, _ := strconv.Atoi(m[2])
	if month < 1 || month > 12 {
		fail(w, http.StatusUnprocessableEntity, "invalid_month", "The month looks like 2026-12.")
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
	cells := stats.MonthCells(year, month)
	out := make([]domain.DaySummary, len(cells))
	for i, c := range cells {
		p := snap.State.DayProgress(c.Date)
		out[i] = domain.DaySummary{
			Date:    c.Date,
			InMonth: c.InMonth,
			Status:  snap.State.DayStatus(c.Date),
			Done:    p.Done,
			Total:   p.Total,
			Pct:     p.Pct,
		}
	}
	writeJSON(w, http.StatusOK, out)
}

func (a *app) getInsights(w http.ResponseWriter, r *http.Request) {
	end, err := a.today(r)
	if err != nil {
		internal(w, r, err)
		return
	}
	snap, err := a.st.Snapshot(r.Context(), end)
	if err != nil {
		internal(w, r, err)
		return
	}

	s := snap.State
	since := end
	for _, act := range snap.Activities {
		if act.Once == "" && act.Start < since {
			since = act.Start
		}
	}
	out := domain.Insights{
		Since:             since,
		Today:             end,
		Week:              s.SeriesDaily(end, 7),
		WeeklyConsistency: s.WeeklyConsistency(end),
		Trend: domain.Trend{
			Current:  s.WeeklyConsistency(stats.AddDays(end, -1)),
			Previous: s.WeeklyConsistency(stats.AddDays(end, -8)),
		},
		Weekly:      s.WeeklySeries(end, 10),
		Heat:        s.Heat(end, 11),
		Categories:  s.CategoryShare(end, 30),
		BestWeekday: s.BestWeekday(end, 56),
		Habits:      []domain.HabitInsight{},
		Goals:       []domain.GoalInsight{},
		Measurable:  []domain.MeasurableInsight{},
	}

	for _, act := range snap.Activities {
		if act.Once != "" || act.Status != "active" {
			continue
		}
		out.Habits = append(out.Habits, domain.HabitInsight{
			ID:          act.ID,
			Name:        act.Name,
			Category:    act.Category,
			Consistency: s.HabitConsistency(act.ID, end, 30),
			Streak:      s.Streak(act.ID, end),
		})
		if act.Type == "measurable" && act.Target != nil {
			out.Measurable = append(out.Measurable, domain.MeasurableInsight{
				ID:     act.ID,
				Name:   act.Name,
				Target: *act.Target,
				Unit:   act.Unit,
				Series: s.MeasurableSeries(act.ID, end, 30),
			})
		}
	}
	sort.SliceStable(out.Habits, func(i, j int) bool {
		return out.Habits[i].Consistency.Pct > out.Habits[j].Consistency.Pct
	})
	for _, g := range snap.Goals {
		gp := withProgress(s, g)
		out.Goals = append(out.Goals, domain.GoalInsight{
			ID:       g.ID,
			Title:    g.Title,
			Progress: gp.Progress,
			Status:   gp.Status,
		})
	}
	writeJSON(w, http.StatusOK, out)
}
