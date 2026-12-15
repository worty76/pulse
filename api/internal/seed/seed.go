// Package seed builds the "Alex" sample data of the prototype. Every date is
// relative to the day it is built for, so the demo is never stale. Built for the
// prototype's own date (2026-12-15) it reproduces the golden seed exactly.
package seed

import (
	"context"
	"math"
	"time"

	"github.com/pulse/pulse/api/internal/domain"
	"github.com/pulse/pulse/api/internal/stats"
	"github.com/pulse/pulse/api/internal/store"
)

const anchor = "2026-12-15" // the date every constant below was written for

// roll is the prototype's FNV-1a hash, reduced to 0..99. It makes the sample
// history look lived in while staying deterministic.
func roll(s string) int {
	x := uint32(2166136261)
	for i := 0; i < len(s); i++ {
		x ^= uint32(s[i])
		x *= 16777619
	}
	return int(x % 100)
}

type spec struct {
	domain.Activity
	miss int
}

func fp(v float64) *float64 { return &v }
func sp(v string) *string   { return &v }

// Build returns Alex's data as of today (YYYY-MM-DD).
func Build(today string) store.Dataset {
	rel := func(orig string) string { return stats.AddDays(today, stats.DiffDays(anchor, orig)) }
	open := func(from string) []stats.Gap { return []stats.Gap{{From: rel(from)}} }
	wk, mf := []int{0, 1, 2, 3, 4, 5}, []int{0, 1, 2, 3, 4}

	specs := []spec{
		{domain.Activity{ID: "h1", Name: "Study one mathematics chapter", Description: "Linear algebra, one chapter a day", Category: "Learning", Type: "binary", Schedule: wk, GoalID: sp("g1"), Start: rel("2026-11-30"), Status: "active"}, 0},
		{domain.Activity{ID: "h2", Name: "Review previous chapters", Description: "Twice a week, redo two exercises from earlier chapters", Category: "Learning", Type: "binary", Schedule: []int{1, 4}, GoalID: sp("g1"), Start: rel("2026-11-30"), Status: "active"}, 15},
		{domain.Activity{ID: "h8", Name: "Learn 10 Japanese words", Description: "Genki I vocabulary deck", Category: "Learning", Type: "measurable", Target: fp(10), Unit: "words", Step: fp(1), Schedule: wk, GoalID: sp("g3"), Start: rel("2026-10-19"), Status: "active"}, 14},
		{domain.Activity{ID: "h3", Name: "Solve one algorithm problem", Description: "Medium difficulty, write up the approach", Category: "Engineering", Type: "binary", Schedule: mf, GoalID: sp("g2"), Start: rel("2026-10-05"), Status: "active"}, 16},
		{domain.Activity{ID: "h4", Name: "Review production metrics", Description: "Registrations, errors and payment health", Category: "Work", Type: "observation", Unit: "registrations", Schedule: mf, Start: rel("2026-10-01"), Status: "active"}, 8},
		{domain.Activity{ID: "h5", Name: "Check newly released features", Description: "Skim the changelog and the release channel", Category: "Work", Type: "binary", Schedule: mf, Start: rel("2026-10-12"), Status: "active"}, 22},
		{domain.Activity{ID: "h6", Name: "Read for 20 minutes", Description: "Paper book, no screen", Category: "Personal", Type: "measurable", Target: fp(20), Unit: "min", Step: fp(5), Schedule: wk, Start: rel("2026-10-01"), Status: "active"}, 18},
		{domain.Activity{ID: "h9", Name: "Drink 8 glasses of water", Description: "Tracked through the day", Category: "Personal", Type: "measurable", Target: fp(8), Unit: "glasses", Step: fp(1), Schedule: wk, Start: rel("2026-10-01"), Status: "active"}, 20},
		{domain.Activity{ID: "h7", Name: "Exercise", Description: "30 minutes of movement: run, lift or climb", Category: "Personal", Type: "binary", Schedule: []int{0, 2, 4, 5}, GoalID: sp("g4"), Start: rel("2026-10-01"), Status: "active"}, 24},
		{domain.Activity{ID: "h10", Name: "Evening stretch", Description: "Ten minutes before bed", Category: "Personal", Type: "binary", Schedule: wk, Start: rel("2026-10-01"), Status: "paused", Gaps: open("2026-12-01")}, 35},
		{domain.Activity{ID: "h11", Name: "Cold shower", Description: "Retired after a month", Category: "Personal", Type: "binary", Schedule: wk, Start: rel("2026-10-01"), Status: "archived", Gaps: open("2026-11-10")}, 40},
	}
	goals := []store.GoalRow{
		{Goal: domain.Goal{ID: "g1", Title: "Finish Mathematics Fundamentals", Description: "Work through the whole textbook, one chapter per study day, with a review twice a week so earlier chapters stay fresh.", Category: "Learning", Unit: "chapters", Driver: "h1", Start: rel("2026-11-30"), Deadline: rel("2027-02-14")}, Target: 30},
		{Goal: domain.Goal{ID: "g2", Title: "Improve problem-solving skills", Description: "Build a steady algorithm practice: one real problem a weekday, with the approach written down.", Category: "Engineering", Unit: "problems", Driver: "h3", Start: rel("2026-10-05"), Deadline: rel("2027-02-28")}, Target: 120},
		{Goal: domain.Goal{ID: "g3", Title: "Become proficient in Japanese", Description: "Reach a working N4 vocabulary through ten new words every study day.", Category: "Learning", Unit: "words", Driver: "h8", Start: rel("2026-10-19"), Deadline: rel("2027-09-30")}, Target: 2000},
		{Goal: domain.Goal{ID: "g4", Title: "Improve physical fitness", Description: "Four movement sessions a week through winter.", Category: "Personal", Unit: "sessions", Driver: "h7", Start: rel("2026-10-01"), Deadline: rel("2027-03-31")}, Target: 60},
	}

	blackout := map[string]bool{}
	for _, d := range []string{"2026-10-21", "2026-11-03", "2026-11-04", "2026-11-18"} {
		blackout[rel(d)] = true
	}
	skipDay := rel("2026-12-09")

	acts := make([]domain.Activity, len(specs))
	habits := make([]stats.Habit, len(specs))
	for i, sc := range specs {
		acts[i] = sc.Activity
		h := stats.Habit{ID: sc.ID, Type: sc.Type, Schedule: sc.Schedule, Start: sc.Start, Gaps: sc.Gaps}
		if sc.Target != nil {
			h.Target = *sc.Target
		}
		habits[i] = h
	}

	var checkins []store.CheckinRow
	for d := rel("2026-10-01"); d < today; d = stats.AddDays(d, 1) {
		for i, sc := range specs {
			if !habits[i].IsScheduled(d) || blackout[d] {
				continue
			}
			r := roll(sc.ID + d)
			done := float64(r) >= float64(sc.miss)*0.5
			if sc.ID == "h1" {
				done = d != skipDay
			}
			c := domain.Checkin{}
			switch sc.Type {
			case "measurable":
				t := *sc.Target
				switch {
				case done:
					v := t
					if r%4 == 0 {
						v += math.Ceil(t * 0.1)
					}
					c.Value = &v
				case r%2 == 0:
					v := math.Max(1, math.Floor(t*0.5))
					c.Value = &v
				default:
					continue
				}
			case "observation":
				if !done {
					continue
				}
				c.Done, c.Value = true, fp(float64(1180+(r*7)%160))
			default:
				if !done {
					continue
				}
				c.Done = true
			}
			checkins = append(checkins, store.CheckinRow{ActivityID: sc.ID, Date: d, Checkin: c})
		}
	}
	// Today, partway through.
	checkins = append(checkins,
		store.CheckinRow{ActivityID: "h8", Date: today, Checkin: domain.Checkin{Value: fp(10)}},
		store.CheckinRow{ActivityID: "h3", Date: today, Checkin: domain.Checkin{Done: true}},
		store.CheckinRow{ActivityID: "h4", Date: today, Checkin: domain.Checkin{Done: true, Value: fp(1284),
			Note: "Registrations up 4.2% on last Tuesday. Two failed payments, both expired cards.", Detail: []byte(`"Dashboard: signups / payments"`)}},
		store.CheckinRow{ActivityID: "h9", Date: today, Checkin: domain.Checkin{Value: fp(5)}},
	)

	notes := map[string]string{
		rel("2026-12-09"): "Skipped the chapter. The late deploy ate the evening. Picked it up Thursday and did two chapters of exercises.",
		rel("2026-12-14"): "Chapter 12 felt like the first one where the ideas clicked.",
		rel("2026-12-11"): "Good day. Solved the sliding window problem without hints.",
	}
	// This one only reads true on a Sunday, which is when it was written.
	if sunday := rel("2026-12-13"); stats.Dow(sunday) == 6 {
		notes[sunday] = "Sunday. Rest day, no plans. Went for a long walk instead."
	}

	at := func(orig string) time.Time {
		t, _ := time.Parse("2006-01-02", rel(orig))
		return t.Add(12 * time.Hour)
	}
	journal := []domain.JournalEntry{
		{ID: "j5", Date: rel("2026-12-14"), CreatedAt: at("2026-12-14"), Title: "Where the chapters finally connect", GoalIDs: []string{"g1"}, Body: "Chapter 12 on eigenvalues made the previous six feel connected. I kept thinking of a matrix as something that moves space, and eigenvectors as the directions that only stretch. I want to redo the exercises from chapter 9 with that picture in mind.\n\nNext week: start the review sessions with a blank page and rebuild the idea from scratch before opening the book."},
		{ID: "j4", Date: rel("2026-12-11"), CreatedAt: at("2026-12-11"), Title: "Sliding window, again", GoalIDs: []string{"g2"}, ActivityIDs: []string{"h3"}, Body: "Solved the longest substring problem cleanly. The trick was to stop thinking about windows and think about the invariant: what must always be true inside the window. Once I wrote that down, the code was ten lines."},
		{ID: "j3", Date: rel("2026-12-09"), CreatedAt: at("2026-12-09"), Title: "A missed day", ActivityIDs: []string{"h1"}, Body: "Skipped the chapter. A late deploy ate the evening and I was done by nine. No guilt about it. The plan already has slack and I am ahead of pace. What I want to notice is that I reached for the book anyway at ten and read three pages."},
		{ID: "j2", Date: rel("2026-12-03"), CreatedAt: at("2026-12-03"), Title: "Ten words a day adds up", GoalIDs: []string{"g3"}, Body: "About 330 words so far. The deck is easier when I say each word out loud and make one sentence. Particles are still the hard part: は and が keep swapping in my head."},
		{ID: "j1", Date: rel("2026-11-30"), CreatedAt: at("2026-11-30"), Title: "Starting the textbook", GoalIDs: []string{"g1"}, Body: "First chapter of the linear algebra book. Setting the deadline to mid February leaves room for exercises and a couple of bad weeks."},
	}
	for i := range journal {
		journal[i].UpdatedAt = journal[i].CreatedAt
		if journal[i].GoalIDs == nil {
			journal[i].GoalIDs = []string{}
		}
		if journal[i].ActivityIDs == nil {
			journal[i].ActivityIDs = []string{}
		}
	}

	return store.Dataset{Name: "Alex", Theme: "dark", Activities: acts, Goals: goals, Checkins: checkins, DayNotes: notes, Journal: journal}
}

// Load replaces all data in the store with Alex's, as of today.
func Load(ctx context.Context, s *store.Store, today string) error {
	return s.Import(ctx, Build(today))
}
