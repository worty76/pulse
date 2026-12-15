package httpapi

import (
	"errors"
	"net/http"
	"sort"
	"strconv"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"

	"github.com/pulse/pulse/api/internal/domain"
	"github.com/pulse/pulse/api/internal/seed"
	"github.com/pulse/pulse/api/internal/stats"
	"github.com/pulse/pulse/api/internal/store"
)

// today is the current date in the user's timezone.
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
	writeJSON(w, 200, map[string]string{"status": "ok"})
}

func notFound(w http.ResponseWriter, what string) {
	fail(w, http.StatusNotFound, "not_found", "That "+what+" does not exist.")
}

// ---------- day ----------

func (a *app) getDay(w http.ResponseWriter, r *http.Request) {
	today, err := a.today(r)
	if err != nil {
		internal(w, r, err)
		return
	}
	date := chi.URLParam(r, "date")
	if date == "today" { // lets the client ask for "today" without knowing the server's date
		date = today
	}
	if !validDate(date) {
		fail(w, 422, "invalid_date", "Dates look like 2026-12-15.")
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
		it := domain.DayItem{Activity: snap.Activities[i], Streak: s.Streak(h.ID, date)}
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
	writeJSON(w, 200, domain.Day{
		Today: today, Date: date, Status: s.DayStatus(date), Progress: prog, Note: note, Items: items,
		Week: s.SeriesDaily(stats.AddDays(date, 6-stats.Dow(date)), 7), WeeklyConsistency: s.WeeklyConsistency(wend),
	})
}

func (a *app) putDayNote(w http.ResponseWriter, r *http.Request) {
	date := chi.URLParam(r, "date")
	if !validDate(date) {
		fail(w, 422, "invalid_date", "Dates look like 2026-12-15.")
		return
	}
	var in struct {
		Note string `json:"note"`
	}
	if decode(w, r, &in) != nil {
		return
	}
	if err := a.st.SetDayNote(r.Context(), date, strings.TrimSpace(in.Note)); err != nil {
		internal(w, r, err)
		return
	}
	writeJSON(w, 200, map[string]string{"date": date, "note": strings.TrimSpace(in.Note)})
}

// ---------- check-ins ----------

func (a *app) putCheckin(w http.ResponseWriter, r *http.Request) {
	id, date := chi.URLParam(r, "activityId"), chi.URLParam(r, "date")
	if !validDate(date) {
		fail(w, 422, "invalid_date", "Dates look like 2026-12-15.")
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
		fail(w, 422, "date_too_far_ahead", "A check-in can be recorded up to tomorrow, not further ahead.")
		return
	}
	var in domain.Checkin
	if decode(w, r, &in) != nil {
		return
	}
	if in.Value != nil && *in.Value < 0 {
		fail(w, 422, "invalid_checkin", "A value cannot be negative.")
		return
	}
	c, err := a.st.UpsertCheckin(r.Context(), id, date, in)
	if err != nil {
		internal(w, r, err)
		return
	}
	writeJSON(w, 200, c)
}

func (a *app) deleteCheckin(w http.ResponseWriter, r *http.Request) {
	id, date := chi.URLParam(r, "activityId"), chi.URLParam(r, "date")
	if !validDate(date) {
		fail(w, 422, "invalid_date", "Dates look like 2026-12-15.")
		return
	}
	if err := a.st.DeleteCheckin(r.Context(), id, date); err != nil {
		internal(w, r, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// ---------- activities ----------

var (
	activityTypes = map[string]bool{"binary": true, "measurable": true, "observation": true}
	statuses      = map[string]bool{"active": true, "paused": true, "archived": true}
)

// cleanActivity validates and normalises input. existingOnce is the once-date a stored
// activity already has, since a one-off activity is allowed an empty schedule.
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
	var sched []int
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
	if sched == nil {
		sched = []int{}
	}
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
	writeJSON(w, 200, list)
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
		fail(w, 422, "invalid_date", "Dates look like 2026-12-15.")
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
	writeJSON(w, 200, domain.ActivityDetail{Activity: act, ActivityStats: st})
}

func (a *app) createActivity(w http.ResponseWriter, r *http.Request) {
	var in domain.ActivityInput
	if decode(w, r, &in) != nil {
		return
	}
	if msg := cleanActivity(&in, ""); msg != "" {
		fail(w, 422, "invalid_activity", msg)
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
			fail(w, 422, "invalid_activity", "That goal does not exist.")
			return
		}
		internal(w, r, err)
		return
	}
	writeJSON(w, 201, act)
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
		fail(w, 422, "invalid_activity", msg)
		return
	}
	act, err := a.st.UpdateActivity(r.Context(), id, in)
	if err != nil {
		if errors.Is(err, store.ErrBadRef) {
			fail(w, 422, "invalid_activity", "That goal does not exist.")
			return
		}
		internal(w, r, err)
		return
	}
	writeJSON(w, 200, act)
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
		fail(w, 422, "invalid_status", "The status must be active, paused or archived.")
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
	writeJSON(w, 200, act)
}

// ---------- goals ----------

func withProgress(s *stats.State, g store.GoalRow) domain.GoalWithProgress {
	p, ok := s.GoalProgress(g.ID)
	if !ok {
		p = stats.GoalProgress{Target: g.Target}
	}
	return domain.GoalWithProgress{Goal: g.Goal, Progress: p, Status: stats.GoalStatus(p)}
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
	writeJSON(w, 200, out)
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
		out := domain.GoalDetail{GoalWithProgress: withProgress(snap.State, g), GoalDetail: gd, Activities: []domain.FeedingActivity{}}
		// The driver and every activity linked to the goal feed it.
		for _, act := range snap.Activities {
			if act.ID != g.Driver && (act.GoalID == nil || *act.GoalID != g.ID) {
				continue
			}
			out.Activities = append(out.Activities, domain.FeedingActivity{
				Activity: act, Drives: act.ID == g.Driver,
				Consistency: snap.State.HabitConsistency(act.ID, today, 30), Streak: snap.State.Streak(act.ID, today),
			})
		}
		sort.SliceStable(out.Activities, func(i, j int) bool { return out.Activities[i].Drives && !out.Activities[j].Drives })
		writeJSON(w, 200, out)
		return
	}
	notFound(w, "goal")
}

// cleanGoal validates a goal; start is the date the goal begins counting from.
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
		fail(w, 422, "invalid_goal", msg)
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
	writeJSON(w, 201, withProgress(snap.State, g))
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
		fail(w, 422, "invalid_goal", msg)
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
	writeJSON(w, 200, withProgress(snap.State, g))
}

// ---------- history and insights ----------

func (a *app) getHistory(w http.ResponseWriter, r *http.Request) {
	m := monthRe.FindStringSubmatch(r.URL.Query().Get("month"))
	if m == nil {
		fail(w, 422, "invalid_month", "The month looks like 2026-12.")
		return
	}
	year, _ := strconv.Atoi(m[1])
	month, _ := strconv.Atoi(m[2])
	if month < 1 || month > 12 {
		fail(w, 422, "invalid_month", "The month looks like 2026-12.")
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
		out[i] = domain.DaySummary{Date: c.Date, InMonth: c.InMonth, Status: snap.State.DayStatus(c.Date), Done: p.Done, Total: p.Total, Pct: p.Pct}
	}
	writeJSON(w, 200, out)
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
		Since: since, Today: end, Week: s.SeriesDaily(end, 7), WeeklyConsistency: s.WeeklyConsistency(end),
		Trend:  domain.Trend{Current: s.WeeklyConsistency(stats.AddDays(end, -1)), Previous: s.WeeklyConsistency(stats.AddDays(end, -8))},
		Weekly: s.WeeklySeries(end, 10), Heat: s.Heat(end, 11), Categories: s.CategoryShare(end, 30), BestWeekday: s.BestWeekday(end, 56),
		Habits: []domain.HabitInsight{}, Goals: []domain.GoalInsight{}, Measurable: []domain.MeasurableInsight{},
	}
	for _, act := range snap.Activities {
		if act.Once != "" || act.Status != "active" {
			continue
		}
		out.Habits = append(out.Habits, domain.HabitInsight{ID: act.ID, Name: act.Name, Category: act.Category,
			Consistency: s.HabitConsistency(act.ID, end, 30), Streak: s.Streak(act.ID, end)})
		if act.Type == "measurable" && act.Target != nil {
			out.Measurable = append(out.Measurable, domain.MeasurableInsight{ID: act.ID, Name: act.Name, Target: *act.Target, Unit: act.Unit,
				Series: s.MeasurableSeries(act.ID, end, 30)})
		}
	}
	sort.SliceStable(out.Habits, func(i, j int) bool { return out.Habits[i].Consistency.Pct > out.Habits[j].Consistency.Pct })
	for _, g := range snap.Goals {
		gp := withProgress(s, g)
		out.Goals = append(out.Goals, domain.GoalInsight{ID: g.ID, Title: g.Title, Progress: gp.Progress, Status: gp.Status})
	}
	writeJSON(w, 200, out)
}

// ---------- journal ----------

func (a *app) listJournal(w http.ResponseWriter, r *http.Request) {
	list, err := a.st.Journal(r.Context())
	if err != nil {
		internal(w, r, err)
		return
	}
	writeJSON(w, 200, list)
}

// cleanJournal normalises a journal body. fallback is the date used when none is given.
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
		fail(w, 422, "invalid_journal", msg)
		return
	}
	e, err := a.st.CreateJournal(r.Context(), in, a.now().UTC())
	if err != nil {
		if errors.Is(err, store.ErrBadRef) {
			fail(w, 422, "invalid_journal", "A linked goal or activity does not exist.")
			return
		}
		internal(w, r, err)
		return
	}
	writeJSON(w, 201, e)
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
		fail(w, 422, "invalid_journal", msg)
		return
	}
	e, err := a.st.UpdateJournal(r.Context(), id, in)
	if err != nil {
		switch {
		case errors.Is(err, store.ErrNotFound):
			notFound(w, "entry")
		case errors.Is(err, store.ErrBadRef):
			fail(w, 422, "invalid_journal", "A linked goal or activity does not exist.")
		default:
			internal(w, r, err)
		}
		return
	}
	writeJSON(w, 200, e)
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

// ---------- settings and seed ----------

func (a *app) getSettings(w http.ResponseWriter, r *http.Request) {
	s, err := a.st.Settings(r.Context())
	if err != nil {
		internal(w, r, err)
		return
	}
	writeJSON(w, 200, s)
}

func (a *app) updateSettings(w http.ResponseWriter, r *http.Request) {
	cur, err := a.st.Settings(r.Context())
	if err != nil {
		internal(w, r, err)
		return
	}
	// Only the fields that are sent change.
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
			fail(w, 422, "invalid_settings", "The name is too long.")
			return
		}
	}
	if in.Theme != nil {
		if *in.Theme != "dark" && *in.Theme != "light" {
			fail(w, 422, "invalid_settings", "The theme must be dark or light.")
			return
		}
		cur.Theme = *in.Theme
	}
	if in.WeekStart != nil {
		if *in.WeekStart != "monday" && *in.WeekStart != "sunday" {
			fail(w, 422, "invalid_settings", "The week starts on monday or sunday.")
			return
		}
		cur.WeekStart = *in.WeekStart
	}
	if in.Timezone != nil {
		if _, err := time.LoadLocation(*in.Timezone); err != nil || *in.Timezone == "" || *in.Timezone == "Local" {
			fail(w, 422, "invalid_timezone", "That is not a known timezone, for example Europe/Berlin.")
			return
		}
		cur.Timezone = *in.Timezone
	}
	s, err := a.st.UpdateSettings(r.Context(), cur)
	if err != nil {
		internal(w, r, err)
		return
	}
	writeJSON(w, 200, s)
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
	writeJSON(w, 200, map[string]string{"status": "seeded", "today": today})
}
