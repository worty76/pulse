// Package stats holds the pure derived-number logic of PULSE: day progress and
// status, streaks, consistency, goal pace and chart series.
//
// Dates are YYYY-MM-DD strings in the user's timezone so lexicographic
// comparison matches chronological order.
package stats

import (
	"encoding/json"
	"math"
	"time"
)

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

// Gap is a half-open date range [From, To) where the habit is paused or archived.
// To is nil while the gap remains open.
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

func (g Gap) MarshalJSON() ([]byte, error) {
	return json.Marshal([2]*string{&g.From, g.To})
}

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

// Checkins maps date -> habit ID -> check-in.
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

// jsRound matches JavaScript's Math.round (halves toward +Inf), which differs
// from Go's math.Round on negative numbers.
func jsRound(x float64) float64 { return math.Floor(x + 0.5) }

func toUTC(iso string) time.Time {
	t, err := time.Parse("2006-01-02", iso)
	if err != nil {
		return time.Time{}
	}
	return t
}

func AddDays(iso string, n int) string {
	return toUTC(iso).AddDate(0, 0, n).Format("2006-01-02")
}

func DiffDays(a, b string) int {
	return int(jsRound(toUTC(b).Sub(toUTC(a)).Hours() / 24))
}

// Dow returns the weekday index with Monday = 0.
func Dow(iso string) int { return (int(toUTC(iso).Weekday()) + 6) % 7 }

// LastDays returns the n dates ending at end, oldest first.
func LastDays(end string, n int) []string {
	out := make([]string, n)
	for i := range out {
		out[i] = AddDays(end, i-n+1)
	}
	return out
}

func clamp(v, a, b int) int { return max(a, min(b, v)) }
