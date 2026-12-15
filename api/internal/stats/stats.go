// Package stats holds the pure derived-number logic of PULSE: day progress and
// status, streaks, consistency, goal pace and the chart series. It is a direct
// port of reference/prototype/src/lib/stats.js and is checked against output
// generated from that file (testdata/golden.json).
package stats

import (
	"encoding/json"
	"math"
	"time"
)

// Dates are YYYY-MM-DD strings in the user's timezone. They compare correctly
// as strings, which the port relies on exactly as the prototype does.

type Habit struct {
	ID       string  `json:"id"`
	Category string  `json:"category"`
	Type     string  `json:"type"` // binary | measurable | observation
	Schedule []int   `json:"schedule"`
	Start    string  `json:"start"`
	Once     string  `json:"once,omitempty"`
	Gaps     []Gap   `json:"gaps,omitempty"`
	Target   float64 `json:"target,omitempty"`
}

// Gap is a half-open date range [From, To) in which the habit is not scheduled.
// To is nil while the gap is still open (paused or archived).
type Gap struct {
	From string
	To   *string
}

func (g *Gap) UnmarshalJSON(b []byte) error {
	var raw [2]*string
	if err := json.Unmarshal(b, &raw); err != nil {
		return err
	}
	if raw[0] != nil {
		g.From = *raw[0]
	}
	g.To = raw[1]
	return nil
}

func (g Gap) MarshalJSON() ([]byte, error) { return json.Marshal([2]*string{&g.From, g.To}) }

type Goal struct {
	ID       string  `json:"id"`
	Target   float64 `json:"target"`
	Driver   string  `json:"driver"`
	Start    string  `json:"start"`
	Deadline string  `json:"deadline"`
}

type Checkin struct {
	Done  bool     `json:"done,omitempty"`
	Value *float64 `json:"value,omitempty"`
	Note  string   `json:"note,omitempty"`
}

// Checkins is date -> habit id -> check-in.
type Checkins map[string]map[string]Checkin

type State struct {
	Today    string   `json:"today"`
	Habits   []Habit  `json:"habits"`
	Goals    []Goal   `json:"goals"`
	Checkins Checkins `json:"checkins"`
}

type Progress struct {
	Done  int `json:"done"`
	Total int `json:"total"`
	Pct   int `json:"pct"`
}

type GoalProgress struct {
	Current   float64 `json:"current"`
	Target    float64 `json:"target"`
	Pct       int     `json:"pct"`
	Expected  float64 `json:"expected"`
	PaceDelta float64 `json:"paceDelta"`
	DaysLeft  int     `json:"daysLeft"`
	WeeksLeft float64 `json:"weeksLeft"`
}

type Consistency struct {
	Done  int `json:"done"`
	Total int `json:"total"`
	Pct   int `json:"pct"`
}

type DayPoint struct {
	Date   string `json:"date"`
	Done   int    `json:"done"`
	Total  int    `json:"total"`
	Pct    int    `json:"pct"`
	Status string `json:"status"`
}

type WeekPoint struct {
	Start string `json:"start"`
	End   string `json:"end"`
	Pct   int    `json:"pct"`
}

type MeasurePoint struct {
	Date      string   `json:"date"`
	Scheduled bool     `json:"scheduled"`
	Value     *float64 `json:"value"`
}

type CategoryCount struct {
	Category string `json:"category"`
	Count    int    `json:"count"`
	Pct      int    `json:"pct"`
}

type BestWeekday struct {
	Index int `json:"index"`
	Pct   int `json:"pct"`
}

type Cell struct {
	Date    string `json:"date"`
	InMonth bool   `json:"inMonth"`
}

// jsRound reproduces JavaScript's Math.round, which rounds halves toward +Inf
// (Go's math.Round rounds them away from zero, which differs for negatives).
func jsRound(x float64) float64 { return math.Floor(x + 0.5) }

func toUTC(iso string) time.Time {
	t, err := time.Parse("2006-01-02", iso)
	if err != nil {
		return time.Time{}
	}
	return t
}

func AddDays(iso string, n int) string { return toUTC(iso).AddDate(0, 0, n).Format("2006-01-02") }

func DiffDays(a, b string) int {
	return int(jsRound(toUTC(b).Sub(toUTC(a)).Hours() / 24))
}

// Dow is the weekday with Monday = 0.
func Dow(iso string) int { return (int(toUTC(iso).Weekday()) + 6) % 7 }

func clamp(v, a, b int) int { return max(a, min(b, v)) }

func (h Habit) IsDone(e *Checkin) bool {
	if e == nil {
		return false
	}
	if h.Type == "measurable" {
		v := 0.0
		if e.Value != nil {
			v = *e.Value
		}
		return v >= h.Target
	}
	return e.Done
}

func (s *State) entry(date, id string) *Checkin {
	if m, ok := s.Checkins[date]; ok {
		if e, ok := m[id]; ok {
			return &e
		}
	}
	return nil
}

func (s *State) habit(id string) *Habit {
	for i := range s.Habits {
		if s.Habits[i].ID == id {
			return &s.Habits[i]
		}
	}
	return nil
}

func (h Habit) IsScheduled(date string) bool {
	if h.Once != "" {
		return date == h.Once
	}
	if date < h.Start {
		return false
	}
	for _, g := range h.Gaps {
		if date >= g.From && (g.To == nil || date < *g.To) {
			return false
		}
	}
	d := Dow(date)
	for _, x := range h.Schedule {
		if x == d {
			return true
		}
	}
	return false
}

func (s *State) ScheduledHabits(date string) []Habit {
	var out []Habit
	for _, h := range s.Habits {
		if h.IsScheduled(date) {
			out = append(out, h)
		}
	}
	return out
}

func (s *State) DayProgress(date string) Progress {
	list := s.ScheduledHabits(date)
	done := 0
	for _, h := range list {
		if h.IsDone(s.entry(date, h.ID)) {
			done++
		}
	}
	p := Progress{Done: done, Total: len(list)}
	if len(list) > 0 {
		p.Pct = int(jsRound(float64(done) / float64(len(list)) * 100))
	}
	return p
}

// DayStatus is one of done, partial, missed, rest, open, future.
func (s *State) DayStatus(date string) string {
	if date > s.Today {
		return "future"
	}
	p := s.DayProgress(date)
	switch {
	case p.Total == 0:
		return "rest"
	case p.Done == p.Total:
		return "done"
	case p.Done == 0:
		if date == s.Today {
			return "open"
		}
		return "missed"
	}
	return "partial"
}

// LastDays returns the n dates ending at end, oldest first.
func LastDays(end string, n int) []string {
	out := make([]string, n)
	for i := range out {
		out[i] = AddDays(end, i-n+1)
	}
	return out
}

func (s *State) point(date string) DayPoint {
	p := s.DayProgress(date)
	return DayPoint{Date: date, Done: p.Done, Total: p.Total, Pct: p.Pct, Status: s.DayStatus(date)}
}

func (s *State) SeriesDaily(end string, n int) []DayPoint {
	days := LastDays(end, n)
	out := make([]DayPoint, len(days))
	for i, d := range days {
		out[i] = s.point(d)
	}
	return out
}

func (s *State) rate(dates []string) int {
	d, t := 0, 0
	for _, date := range dates {
		if date > s.Today {
			continue
		}
		p := s.DayProgress(date)
		d += p.Done
		t += p.Total
	}
	if t == 0 {
		return 0
	}
	return int(jsRound(float64(d) / float64(t) * 100))
}

func (s *State) WeeklyConsistency(end string) int { return s.rate(LastDays(end, 7)) }

func (s *State) WeeklySeries(end string, weeks int) []WeekPoint {
	out := make([]WeekPoint, weeks)
	for k := range out {
		e := AddDays(end, -7*(weeks-1-k))
		out[k] = WeekPoint{Start: AddDays(e, -6), End: e, Pct: s.rate(LastDays(e, 7))}
	}
	return out
}

// Streak counts consecutive scheduled-and-done days ending at end. A scheduled
// day that is still pending today does not break it; unscheduled days are skipped.
func (s *State) Streak(id, end string) int {
	h := s.habit(id)
	if h == nil {
		return 0
	}
	d, n := end, 0
	if h.IsScheduled(d) && !h.IsDone(s.entry(d, id)) {
		d = AddDays(d, -1)
	}
	for i := 0; i < 400 && d >= h.Start; i, d = i+1, AddDays(d, -1) {
		if !h.IsScheduled(d) {
			continue
		}
		if !h.IsDone(s.entry(d, id)) {
			break
		}
		n++
	}
	return n
}

func (s *State) HabitConsistency(id, end string, days int) Consistency {
	h := s.habit(id)
	var c Consistency
	if h == nil {
		return c
	}
	for _, date := range LastDays(end, days) {
		if date > s.Today || !h.IsScheduled(date) {
			continue
		}
		c.Total++
		if h.IsDone(s.entry(date, id)) {
			c.Done++
		}
	}
	if c.Total > 0 {
		c.Pct = int(jsRound(float64(c.Done) / float64(c.Total) * 100))
	}
	return c
}

func (s *State) MeasurableSeries(id, end string, days int) []MeasurePoint {
	h := s.habit(id)
	dates := LastDays(end, days)
	out := make([]MeasurePoint, len(dates))
	for i, date := range dates {
		pt := MeasurePoint{Date: date}
		if h != nil {
			pt.Scheduled = h.IsScheduled(date) && date <= s.Today
		}
		if e := s.entry(date, id); e != nil && e.Value != nil {
			v := *e.Value
			pt.Value = &v
		}
		out[i] = pt
	}
	return out
}

// GoalProgress derives progress from the driver habit's check-ins. ok is false
// when the goal or its driver does not exist.
func (s *State) GoalProgress(goalID string) (GoalProgress, bool) {
	var g *Goal
	for i := range s.Goals {
		if s.Goals[i].ID == goalID {
			g = &s.Goals[i]
		}
	}
	if g == nil {
		return GoalProgress{}, false
	}
	h := s.habit(g.Driver)
	if h == nil {
		return GoalProgress{}, false
	}
	current := 0.0
	for d := g.Start; d <= s.Today; d = AddDays(d, 1) {
		e := s.entry(d, h.ID)
		if e == nil {
			continue
		}
		if h.Type == "measurable" {
			if e.Value != nil {
				current += *e.Value
			}
		} else if e.Done {
			current++
		}
	}
	total := DiffDays(g.Start, g.Deadline) + 1
	elapsed := clamp(DiffDays(g.Start, s.Today)+1, 0, total)
	expected := g.Target * float64(elapsed) / float64(total)
	left := DiffDays(s.Today, g.Deadline)
	return GoalProgress{
		Current:   current,
		Target:    g.Target,
		Pct:       int(math.Min(100, jsRound(current/g.Target*100))),
		Expected:  expected,
		PaceDelta: jsRound((current-expected)*10) / 10,
		DaysLeft:  max(0, left),
		WeeksLeft: math.Max(0.1, float64(left)/7),
	}, true
}

// GoalStatus is the calm wording of pace: never "off track" or "failing".
func GoalStatus(p GoalProgress) string {
	if p.Current >= p.Target {
		return "Complete"
	}
	tol := p.Target * 0.04
	switch {
	case p.PaceDelta > tol:
		return "Ahead of pace"
	case p.PaceDelta >= -tol:
		return "On pace"
	}
	return "Slightly behind"
}

// CategoryShare lists completed counts per category in first-seen order.
func (s *State) CategoryShare(end string, days int) []CategoryCount {
	idx := map[string]int{}
	var out []CategoryCount
	for _, date := range LastDays(end, days) {
		if date > s.Today {
			continue
		}
		for _, h := range s.ScheduledHabits(date) {
			if !h.IsDone(s.entry(date, h.ID)) {
				continue
			}
			i, ok := idx[h.Category]
			if !ok {
				i = len(out)
				idx[h.Category] = i
				out = append(out, CategoryCount{Category: h.Category})
			}
			out[i].Count++
		}
	}
	tot := 0
	for _, c := range out {
		tot += c.Count
	}
	if tot == 0 {
		tot = 1
	}
	for i := range out {
		out[i].Pct = int(jsRound(float64(out[i].Count) / float64(tot) * 100))
	}
	return out
}

func (s *State) BestWeekday(end string, days int) BestWeekday {
	var d, t [7]int
	for _, date := range LastDays(end, days) {
		if date > s.Today {
			continue
		}
		p := s.DayProgress(date)
		d[Dow(date)] += p.Done
		t[Dow(date)] += p.Total
	}
	best, bi := -1.0, 0
	for i := 0; i < 7; i++ {
		r := -1.0
		if t[i] > 0 {
			r = float64(d[i]) / float64(t[i])
		}
		if r > best {
			best, bi = r, i
		}
	}
	return BestWeekday{Index: bi, Pct: int(jsRound(best * 100))}
}

// Heat returns weeks*7 days, Monday-first, ending in the week of end.
func (s *State) Heat(end string, weeks int) []DayPoint {
	start := AddDays(end, -Dow(end)-7*(weeks-1))
	out := make([]DayPoint, weeks*7)
	for i := range out {
		out[i] = s.point(AddDays(start, i))
	}
	return out
}

// MonthCells is a Monday-first grid of whole weeks for month 1-12.
func MonthCells(year, month int) []Cell {
	first := time.Date(year, time.Month(month), 1, 0, 0, 0, 0, time.UTC).Format("2006-01-02")
	dim := time.Date(year, time.Month(month)+1, 0, 0, 0, 0, 0, time.UTC).Day()
	lead := Dow(first)
	total := (lead + dim + 6) / 7 * 7
	out := make([]Cell, total)
	for i := range out {
		d := AddDays(first, i-lead)
		out[i] = Cell{Date: d, InMonth: d[:7] == first[:7]}
	}
	return out
}
