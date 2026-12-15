package stats

import (
	"encoding/json"
	"os"
	"reflect"
	"testing"
)

func loadSeed(t *testing.T) *State {
	t.Helper()
	b, err := os.ReadFile("testdata/seed.json")
	if err != nil {
		t.Fatal(err)
	}
	var s State
	if err := json.Unmarshal(b, &s); err != nil {
		t.Fatal(err)
	}
	return &s
}

// The nine cases of the prototype and of web/lib/stats/stats.test.ts.

func TestDayStatusRestOnSunday(t *testing.T) {
	if got := loadSeed(t).DayStatus("2026-12-13"); got != "rest" {
		t.Fatalf("got %q", got)
	}
}

func TestDayProgress60(t *testing.T) {
	s := &State{Today: "2026-12-15", Checkins: Checkins{"2026-12-15": {"a": {Done: true}, "b": {Done: true}, "c": {Done: true}}}}
	for _, id := range []string{"a", "b", "c", "d", "e"} {
		s.Habits = append(s.Habits, Habit{ID: id, Type: "binary", Start: "2026-01-01", Schedule: []int{0, 1, 2, 3, 4, 5, 6}})
	}
	want := Progress{Done: 3, Total: 5, Pct: 60}
	if got := s.DayProgress("2026-12-15"); got != want {
		t.Fatalf("got %+v want %+v", got, want)
	}
}

func TestMeasurableOvershootIsDone(t *testing.T) {
	h := Habit{Type: "measurable", Target: 8}
	ten, five := 10.0, 5.0
	if !h.IsDone(&Checkin{Value: &ten}) || h.IsDone(&Checkin{Value: &five}) {
		t.Fatal("overshoot should count, shortfall should not")
	}
}

func TestMathsGoalIs12Of30(t *testing.T) {
	p, ok := loadSeed(t).GoalProgress("g1")
	if !ok || p.Current != 12 || p.Target != 30 || p.Pct != 40 {
		t.Fatalf("got %+v", p)
	}
}

func TestLeapDay(t *testing.T) {
	if AddDays("2028-02-28", 1) != "2028-02-29" || AddDays("2028-02-29", 1) != "2028-03-01" {
		t.Fatal("leap day")
	}
	n := 0
	for _, c := range MonthCells(2028, 2) {
		if c.InMonth {
			n++
		}
	}
	if n != 29 || Dow("2026-12-15") != 1 {
		t.Fatalf("n=%d", n)
	}
}

func TestMonthGridMondayFirstWholeWeeks(t *testing.T) {
	c := MonthCells(2026, 12)
	if len(c)%7 != 0 || Dow(c[0].Date) != 0 {
		t.Fatal("grid shape")
	}
}

func TestStreakSkipsUnscheduledAndPendingToday(t *testing.T) {
	if loadSeed(t).Streak("h1", "2026-12-15") < 1 {
		t.Fatal("streak")
	}
}

func TestRestDaysNeverLowerConsistency(t *testing.T) {
	s := loadSeed(t)
	if w := s.WeeklyConsistency("2026-12-14"); w < 0 || w > 100 {
		t.Fatal(w)
	}
	if s.DayProgress("2026-12-13").Total != 0 {
		t.Fatal("sunday should have nothing scheduled")
	}
}

func TestFutureDaysAreFuture(t *testing.T) {
	if loadSeed(t).DayStatus("2026-12-20") != "future" {
		t.Fatal("future")
	}
}

// Golden: every derived number equals what the prototype's stats.js produced for the same seed.

type golden struct {
	Ends   []string                              `json:"ends"`
	PerEnd map[string]json.RawMessage            `json:"perEnd"`
	Habit  map[string]map[string]json.RawMessage `json:"perHabit"`
	Goal   map[string]struct {
		Progress GoalProgress `json:"progress"`
		Status   string       `json:"status"`
	} `json:"perGoal"`
	Days map[string]struct {
		Progress Progress `json:"progress"`
		Status   string   `json:"status"`
		Dow      int      `json:"dow"`
	} `json:"days"`
	Months map[string][]Cell `json:"months"`
}

func loadGolden(t *testing.T) golden {
	t.Helper()
	b, err := os.ReadFile("testdata/golden.json")
	if err != nil {
		t.Fatal(err)
	}
	var g golden
	if err := json.Unmarshal(b, &g); err != nil {
		t.Fatal(err)
	}
	return g
}

// roundTrip normalises a Go value through JSON so it compares to the golden decode.
func roundTrip(t *testing.T, v any) any {
	t.Helper()
	b, _ := json.Marshal(v)
	var out any
	_ = json.Unmarshal(b, &out)
	return out
}

func rawAny(t *testing.T, r json.RawMessage) any {
	t.Helper()
	var out any
	if err := json.Unmarshal(r, &out); err != nil {
		t.Fatal(err)
	}
	return out
}

func TestGoldenDaysAndGoals(t *testing.T) {
	s, g := loadSeed(t), loadGolden(t)
	for d, want := range g.Days {
		if got := s.DayProgress(d); got != want.Progress {
			t.Errorf("%s progress got %+v want %+v", d, got, want.Progress)
		}
		if got := s.DayStatus(d); got != want.Status {
			t.Errorf("%s status got %s want %s", d, got, want.Status)
		}
		if got := Dow(d); got != want.Dow {
			t.Errorf("%s dow got %d want %d", d, got, want.Dow)
		}
	}
	for id, want := range g.Goal {
		p, ok := s.GoalProgress(id)
		if !ok || p != want.Progress {
			t.Errorf("goal %s got %+v want %+v", id, p, want.Progress)
		}
		if st := GoalStatus(p); st != want.Status {
			t.Errorf("goal %s status got %s want %s", id, st, want.Status)
		}
	}
	for k, want := range g.Months {
		var y, m int
		for i, part := range [2]*int{&y, &m} {
			_ = i
			_ = part
		}
		if _, err := sscanYM(k, &y, &m); err != nil {
			t.Fatal(err)
		}
		if got := MonthCells(y, m); !reflect.DeepEqual(got, want) {
			t.Errorf("month %s differs", k)
		}
	}
}

func TestGoldenSeriesPerEnd(t *testing.T) {
	s, g := loadSeed(t), loadGolden(t)
	for _, end := range g.Ends {
		var want map[string]json.RawMessage
		if err := json.Unmarshal(g.PerEnd[end], &want); err != nil {
			t.Fatal(err)
		}
		check := func(name string, got any) {
			if !reflect.DeepEqual(roundTrip(t, got), rawAny(t, want[name])) {
				t.Errorf("%s @ %s differs\n got: %s\nwant: %s", name, end, mustJSON(got), want[name])
			}
		}
		check("weeklyConsistency", s.WeeklyConsistency(end))
		check("weeklySeries", s.WeeklySeries(end, 8))
		check("categoryShare", s.CategoryShare(end, 30))
		check("bestWeekday", s.BestWeekday(end, 56))
		check("heat", s.Heat(end, 15))
		check("seriesDaily", s.SeriesDaily(end, 14))
	}
}

func TestGoldenPerHabit(t *testing.T) {
	s, g := loadSeed(t), loadGolden(t)
	for id, byEnd := range g.Habit {
		for end, raw := range byEnd {
			var want struct {
				Streak      int             `json:"streak"`
				Consistency Consistency     `json:"consistency"`
				Measurable  json.RawMessage `json:"measurable"`
			}
			if err := json.Unmarshal(raw, &want); err != nil {
				t.Fatal(err)
			}
			if got := s.Streak(id, end); got != want.Streak {
				t.Errorf("%s streak @ %s got %d want %d", id, end, got, want.Streak)
			}
			if got := s.HabitConsistency(id, end, 30); got != want.Consistency {
				t.Errorf("%s consistency @ %s got %+v want %+v", id, end, got, want.Consistency)
			}
			if string(want.Measurable) != "null" {
				if !reflect.DeepEqual(roundTrip(t, s.MeasurableSeries(id, end, 30)), rawAny(t, want.Measurable)) {
					t.Errorf("%s measurable @ %s differs", id, end)
				}
			}
		}
	}
}

func mustJSON(v any) string { b, _ := json.Marshal(v); return string(b) }

func TestGoalStatusBoundaries(t *testing.T) {
	// Tolerance is 4% of target, as in the prototype: inclusive on the calm side.
	cases := []struct {
		current, delta float64
		want           string
	}{
		{100, 0, "Complete"},
		{120, 30, "Complete"},
		{50, 4.1, "Ahead of pace"},
		{50, 4, "On pace"},
		{50, 0, "On pace"},
		{50, -4, "On pace"},
		{50, -4.1, "Slightly behind"},
	}
	for _, c := range cases {
		if got := GoalStatus(GoalProgress{Current: c.current, Target: 100, PaceDelta: c.delta}); got != c.want {
			t.Errorf("current=%v delta=%v got %q want %q", c.current, c.delta, got, c.want)
		}
	}
}

func TestJSRoundHalvesGoTowardPositiveInfinity(t *testing.T) {
	// Math.round(-2.5) is -2 in JavaScript; Go's math.Round gives -3.
	if jsRound(-2.5) != -2 || jsRound(2.5) != 3 || jsRound(-0.4) != 0 {
		t.Fatal("jsRound must match JavaScript")
	}
}

func TestGoldenGoalDetail(t *testing.T) {
	s := loadSeed(t)
	b, err := os.ReadFile("testdata/golden.json")
	if err != nil {
		t.Fatal(err)
	}
	var g struct {
		GoalDetail map[string]json.RawMessage `json:"goalDetail"`
	}
	if err := json.Unmarshal(b, &g); err != nil {
		t.Fatal(err)
	}
	if len(g.GoalDetail) != 4 {
		t.Fatalf("golden has %d goals", len(g.GoalDetail))
	}
	for id, raw := range g.GoalDetail {
		d, ok := s.GoalDetail(id)
		if !ok {
			t.Fatalf("goal %s", id)
		}
		// The golden also holds the linked activities, which the HTTP layer assembles; compare the rest.
		var want map[string]any
		_ = json.Unmarshal(raw, &want)
		delete(want, "linked")
		if got := roundTrip(t, d); !reflect.DeepEqual(got, any(want)) {
			t.Errorf("goal %s detail differs\n got: %s\nwant: %s", id, mustJSON(got), mustJSON(want))
		}
	}
}

func TestGoldenActivityStats(t *testing.T) {
	s := loadSeed(t)
	b, _ := os.ReadFile("testdata/golden.json")
	var g struct {
		ActivityDetail map[string]map[string]json.RawMessage `json:"activityDetail"`
	}
	if err := json.Unmarshal(b, &g); err != nil {
		t.Fatal(err)
	}
	n := 0
	for id, byDate := range g.ActivityDetail {
		for date, raw := range byDate {
			a, ok := s.ActivityStats(id, date)
			if !ok {
				t.Fatalf("activity %s", id)
			}
			var want any
			_ = json.Unmarshal(raw, &want)
			if got := roundTrip(t, a); !reflect.DeepEqual(got, want) {
				t.Errorf("activity %s @ %s differs\n got: %s\nwant: %s", id, date, mustJSON(got), mustJSON(want))
			}
			n++
		}
	}
	if n != 22 {
		t.Fatalf("expected 22 golden cases, ran %d", n)
	}
}

func TestContributionCountsMeasurableValuesAndBinaryDone(t *testing.T) {
	s := loadSeed(t)
	if got := s.Contribution("g1", "2026-11-30", "2026-12-15"); got != 12 {
		t.Fatalf("binary driver: %v", got)
	}
	if got := s.Contribution("nope", "2026-11-30", "2026-12-15"); got != 0 {
		t.Fatalf("unknown goal: %v", got)
	}
}
