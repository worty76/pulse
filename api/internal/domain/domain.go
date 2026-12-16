// Package domain holds the JSON shapes of the API. They mirror openapi.yaml.
package domain

import (
	"encoding/json"
	"time"

	"github.com/pulse/pulse/api/internal/stats"
)

type Activity struct {
	ID          string      `json:"id"`
	Name        string      `json:"name"`
	Description string      `json:"description,omitempty"`
	Category    string      `json:"category"`
	Type        string      `json:"type"`
	Schedule    []int       `json:"schedule"`
	GoalID      *string     `json:"goalId"`
	Start       string      `json:"start"`
	Status      string      `json:"status"`
	Gaps        []stats.Gap `json:"gaps,omitempty"`
	Once        string      `json:"once,omitempty"`
	Target      *float64    `json:"target,omitempty"`
	Unit        string      `json:"unit,omitempty"`
	Step        *float64    `json:"step,omitempty"`
}

type ActivityInput struct {
	Name        string   `json:"name"`
	Description string   `json:"description"`
	Category    string   `json:"category"`
	Type        string   `json:"type"`
	Schedule    []int    `json:"schedule"`
	GoalID      *string  `json:"goalId"`
	Once        string   `json:"once"`
	Target      *float64 `json:"target"`
	Unit        string   `json:"unit"`
	Step        *float64 `json:"step"`
}

type Checkin struct {
	Done   bool            `json:"done"`
	Value  *float64        `json:"value"`
	Note   string          `json:"note,omitempty"`
	Detail json.RawMessage `json:"detail,omitempty"`
	Focus  int             `json:"focus,omitempty"`
}

type Goal struct {
	ID          string `json:"id"`
	Title       string `json:"title"`
	Description string `json:"description,omitempty"`
	Category    string `json:"category"`
	Unit        string `json:"unit"`
	Start       string `json:"start"`
	Deadline    string `json:"deadline"`
	Driver      string `json:"driver"`
}

type GoalWithProgress struct {
	Goal
	Progress stats.GoalProgress `json:"progress"`
	Status   string             `json:"status"`
}

type GoalInput struct {
	Title       string  `json:"title"`
	Description string  `json:"description"`
	Category    string  `json:"category"`
	Target      float64 `json:"target"`
	Unit        string  `json:"unit"`
	Driver      string  `json:"driver"`
	Deadline    string  `json:"deadline"`
}

type DayItem struct {
	Activity Activity `json:"activity"`
	Checkin  *Checkin `json:"checkin,omitempty"`
	Done     bool     `json:"done"`
	Streak   int      `json:"streak"`
}

type Day struct {
	Today             string           `json:"today"`
	Date              string           `json:"date"`
	Status            string           `json:"status"`
	Progress          stats.Progress   `json:"progress"`
	Note              string           `json:"note,omitempty"`
	Items             []DayItem        `json:"items"`
	Week              []stats.DayPoint `json:"week"`
	WeeklyConsistency int              `json:"weeklyConsistency"`
}

type DaySummary struct {
	Date    string `json:"date"`
	InMonth bool   `json:"inMonth"`
	Status  string `json:"status"`
	Done    int    `json:"done"`
	Total   int    `json:"total"`
	Pct     int    `json:"pct"`
}

type JournalInput struct {
	// Date is the day the entry is about (YYYY-MM-DD). Empty means today on create, unchanged on update.
	Date        string   `json:"date"`
	Title       string   `json:"title"`
	Body        string   `json:"body"`
	GoalIDs     []string `json:"goalIds"`
	ActivityIDs []string `json:"activityIds"`
}

type JournalEntry struct {
	ID          string    `json:"id"`
	Date        string    `json:"date"`
	Title       string    `json:"title"`
	Body        string    `json:"body"`
	GoalIDs     []string  `json:"goalIds"`
	ActivityIDs []string  `json:"activityIds"`
	CreatedAt   time.Time `json:"createdAt"`
	UpdatedAt   time.Time `json:"updatedAt"`
}

type Settings struct {
	Name      string `json:"name"`
	Theme     string `json:"theme"`
	Timezone  string `json:"timezone"`
	WeekStart string `json:"weekStart"`
}

type HabitInsight struct {
	ID          string            `json:"id"`
	Name        string            `json:"name"`
	Category    string            `json:"category"`
	Consistency stats.Consistency `json:"consistency"`
	Streak      int               `json:"streak"`
}

type GoalInsight struct {
	ID       string             `json:"id"`
	Title    string             `json:"title"`
	Progress stats.GoalProgress `json:"progress"`
	Status   string             `json:"status"`
}

type MeasurableInsight struct {
	ID     string               `json:"id"`
	Name   string               `json:"name"`
	Target float64              `json:"target"`
	Unit   string               `json:"unit"`
	Series []stats.MeasurePoint `json:"series"`
}

// Trend compares the seven days ending yesterday with the seven before them.
type Trend struct {
	Current  int `json:"current"`
	Previous int `json:"previous"`
}

type Insights struct {
	// Since is the day the earliest activity started, or today when there is none.
	Since             string                `json:"since"`
	Today             string                `json:"today"`
	Week              []stats.DayPoint      `json:"week"`
	WeeklyConsistency int                   `json:"weeklyConsistency"`
	Trend             Trend                 `json:"trend"`
	Weekly            []stats.WeekPoint     `json:"weekly"`
	Heat              []stats.DayPoint      `json:"heat"`
	Categories        []stats.CategoryCount `json:"categories"`
	BestWeekday       stats.BestWeekday     `json:"bestWeekday"`
	Habits            []HabitInsight        `json:"habits"`
	Goals             []GoalInsight         `json:"goals"`
	Measurable        []MeasurableInsight   `json:"measurable"`
}

// ActivityDetail is an activity with what the drawer and editor derive for it.
type ActivityDetail struct {
	Activity
	stats.ActivityStats
}

type FeedingActivity struct {
	Activity    Activity          `json:"activity"`
	Drives      bool              `json:"drives"`
	Consistency stats.Consistency `json:"consistency"`
	Streak      int               `json:"streak"`
}

// GoalDetail is a goal with the numbers of its own screen.
type GoalDetail struct {
	GoalWithProgress
	stats.GoalDetail
	Activities []FeedingActivity `json:"activities"`
}
