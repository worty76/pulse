package stats

import "time"

// CategoryShare returns completed counts per category in first-seen order.
func (s *State) CategoryShare(end string, days int) []CategoryCount {
	idx := map[string]int{}
	out := make([]CategoryCount, 0)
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

// MonthCells returns a Monday-first calendar grid of whole weeks for month 1-12.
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
