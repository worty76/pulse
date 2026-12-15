package stats

import "math"

type WeekValue struct {
	End   string  `json:"end"`
	Value float64 `json:"value"`
}

type DayValue struct {
	Date  string  `json:"date"`
	Value float64 `json:"value"`
}

// GoalDetail is what the goal screen derives beyond plain progress.
type GoalDetail struct {
	Remaining     float64 `json:"remaining"`
	NeededPerWeek float64 `json:"neededPerWeek"`
	// Last28 is the contribution over the last 28 days; Finish projects it forward.
	Last28 float64 `json:"last28"`
	// Finish is nil when there is no pace to project from, or the goal is complete.
	Finish *string `json:"finish"`
	// DaysBeforeDeadline is positive when the projection lands before the deadline, negative after.
	DaysBeforeDeadline *int        `json:"daysBeforeDeadline"`
	Weeks              []WeekValue `json:"weeks"`
	Recent             []DayValue  `json:"recent"`
}

func (s *State) goal(id string) *Goal {
	for i := range s.Goals {
		if s.Goals[i].ID == id {
			return &s.Goals[i]
		}
	}
	return nil
}

// Contribution is how much the goal's driver added between from and to, inclusive:
// the logged value for a measurable driver, one per completed day otherwise.
func (s *State) Contribution(goalID, from, to string) float64 {
	g := s.goal(goalID)
	if g == nil {
		return 0
	}
	h := s.habit(g.Driver)
	if h == nil {
		return 0
	}
	n := 0.0
	for d := from; d <= to; d = AddDays(d, 1) {
		e := s.entry(d, h.ID)
		if e == nil {
			continue
		}
		if h.Type == "measurable" {
			if e.Value != nil {
				n += *e.Value
			}
		} else if e.Done {
			n++
		}
	}
	return n
}

func (s *State) GoalDetail(goalID string) (GoalDetail, bool) {
	g := s.goal(goalID)
	p, ok := s.GoalProgress(goalID)
	if g == nil || !ok {
		return GoalDetail{}, false
	}
	d := GoalDetail{Weeks: []WeekValue{}, Recent: []DayValue{}}
	d.Remaining = math.Max(0, g.Target-p.Current)
	d.NeededPerWeek = d.Remaining / p.WeeksLeft
	d.Last28 = s.Contribution(goalID, AddDays(s.Today, -27), s.Today)
	if rate := d.Last28 / 28; rate > 0 && d.Remaining > 0 {
		f := AddDays(s.Today, int(math.Ceil(d.Remaining/rate)))
		days := DiffDays(f, g.Deadline)
		d.Finish, d.DaysBeforeDeadline = &f, &days
	}
	var weeks []WeekValue
	for k := 0; k < 8; k++ {
		e := AddDays(s.Today, -7*(7-k))
		weeks = append(weeks, WeekValue{End: e, Value: s.Contribution(goalID, AddDays(e, -6), e)})
	}
	// Weeks that ended before the goal started are dropped, but the latest always stays.
	for i, w := range weeks {
		if w.End >= g.Start || i == len(weeks)-1 {
			d.Weeks = append(d.Weeks, w)
		}
	}
	for day := s.Today; day >= g.Start && len(d.Recent) < 6; day = AddDays(day, -1) {
		if v := s.Contribution(goalID, day, day); v != 0 {
			d.Recent = append(d.Recent, DayValue{Date: day, Value: v})
		}
	}
	return d, true
}

type Dot struct {
	Date      string `json:"date"`
	Scheduled bool   `json:"scheduled"`
	Done      bool   `json:"done"`
}

// ActivityStats is what the drawer and the habit editor show for one activity.
type ActivityStats struct {
	// Streak is counted as of the viewed date.
	Streak int `json:"streak"`
	// Consistency covers the 30 days ending today.
	Consistency Consistency `json:"consistency"`
	// Days are the 28 days ending at the viewed date (or today, when that is ahead).
	Days []Dot `json:"days"`
}

func (s *State) ActivityStats(id, date string) (ActivityStats, bool) {
	h := s.habit(id)
	if h == nil {
		return ActivityStats{}, false
	}
	end := date
	if end > s.Today {
		end = s.Today
	}
	a := ActivityStats{Streak: s.Streak(id, date), Consistency: s.HabitConsistency(id, s.Today, 30)}
	for _, d := range LastDays(end, 28) {
		a.Days = append(a.Days, Dot{Date: d, Scheduled: h.IsScheduled(d), Done: h.IsDone(s.entry(d, id))})
	}
	return a, true
}
