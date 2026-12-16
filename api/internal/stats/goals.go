package stats

import "math"

// GoalProgress derives cumulative progress from the driving habit's check-ins.
// Returns ok = false when the goal or its driving habit does not exist.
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

// GoalStatus maps pace delta to calm, non-punitive wording.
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
