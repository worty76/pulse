package seed

import (
	"encoding/json"
	"os"
	"testing"

	"github.com/pulse/pulse/api/internal/stats"
)

// On the prototype's own date the generator must reproduce the golden seed exactly.
func TestBuildOnTheAnchorDateMatchesTheGoldenSeed(t *testing.T) {
	b, err := os.ReadFile("../stats/testdata/seed.json")
	if err != nil {
		t.Fatal(err)
	}
	var want struct {
		Habits   []struct{ ID, Name, Type, Status, Start string }
		Checkins stats.Checkins
		DayNotes map[string]string `json:"dayNotes"`
		Goals    []struct{ ID, Start, Deadline string }
		Journal  []struct{ ID, Date, Title string }
	}
	if err := json.Unmarshal(b, &want); err != nil {
		t.Fatal(err)
	}
	ds := Build("2026-12-15")

	if len(ds.Activities) != len(want.Habits) {
		t.Fatalf("activities %d want %d", len(ds.Activities), len(want.Habits))
	}
	for i, h := range want.Habits {
		a := ds.Activities[i]
		if a.ID != h.ID || a.Name != h.Name || a.Type != h.Type || a.Status != h.Status || a.Start != h.Start {
			t.Errorf("activity %d: got %+v want %+v", i, a, h)
		}
	}
	for i, g := range want.Goals {
		if ds.Goals[i].ID != g.ID || ds.Goals[i].Start != g.Start || ds.Goals[i].Deadline != g.Deadline {
			t.Errorf("goal %d: got %+v want %+v", i, ds.Goals[i], g)
		}
	}
	got := map[string]map[string]stats.Checkin{}
	n := 0
	for _, c := range ds.Checkins {
		if got[c.Date] == nil {
			got[c.Date] = map[string]stats.Checkin{}
		}
		got[c.Date][c.ActivityID] = stats.Checkin{Done: c.Done, Value: c.Value, Note: c.Note}
		n++
	}
	wantN := 0
	for date, day := range want.Checkins {
		for id, w := range day {
			wantN++
			g, ok := got[date][id]
			if !ok {
				t.Errorf("missing check-in %s %s", date, id)
				continue
			}
			if g.Done != w.Done || g.Note != w.Note || (g.Value == nil) != (w.Value == nil) || (g.Value != nil && *g.Value != *w.Value) {
				t.Errorf("check-in %s %s: got %+v want %+v", date, id, g, w)
			}
		}
	}
	if n != wantN {
		t.Errorf("check-ins %d want %d", n, wantN)
	}
	for d, note := range want.DayNotes {
		if ds.DayNotes[d] != note {
			t.Errorf("day note %s differs", d)
		}
	}
	if len(ds.Journal) != len(want.Journal) {
		t.Errorf("journal %d want %d", len(ds.Journal), len(want.Journal))
	}
}

// Shifted to another date the dataset keeps its shape: it is relative to today, not fixed.
func TestBuildFollowsToday(t *testing.T) {
	ds := Build("2027-03-04")
	last := ""
	for _, c := range ds.Checkins {
		if c.Date > last {
			last = c.Date
		}
	}
	if last != "2027-03-04" {
		t.Fatalf("latest check-in %s should be today", last)
	}
	for _, g := range ds.Goals {
		if g.Deadline <= "2027-03-04" {
			t.Errorf("goal %s deadline %s must be ahead of today", g.ID, g.Deadline)
		}
	}
}
