package httpapi_test

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"testing"
	"time"

	httpapi "github.com/pulse/pulse/api/internal/http"
	"github.com/pulse/pulse/api/internal/store"
)

// These tests run against a real PostgreSQL 16 (no mocks). Set PULSE_TEST_DATABASE_URL;
// the default matches the local development cluster.
func dbURL() string {
	if u := os.Getenv("PULSE_TEST_DATABASE_URL"); u != "" {
		return u
	}
	return "postgres://postgres@127.0.0.1:5432/pulse_test?sslmode=disable"
}

var shared *store.Store

func TestMain(m *testing.M) {
	ctx := context.Background()
	if err := store.Migrate(ctx, dbURL()); err != nil {
		println("migrate:", err.Error())
		os.Exit(1)
	}
	st, err := store.Open(ctx, dbURL())
	if err != nil {
		println("open:", err.Error())
		os.Exit(1)
	}
	shared = st
	code := m.Run()
	st.Close()
	os.Exit(code)
}

type env struct {
	t   *testing.T
	srv *httptest.Server
	now *time.Time
}

// newEnv resets the database and fixes the clock at the given UTC instant.
func newEnv(t *testing.T, nowUTC string) *env {
	t.Helper()
	if err := shared.Reset(context.Background()); err != nil {
		t.Fatal(err)
	}
	ts, err := time.Parse(time.RFC3339, nowUTC)
	if err != nil {
		t.Fatal(err)
	}
	e := &env{t: t, now: &ts}
	h := httpapi.NewRouter(httpapi.Config{Store: shared, Now: func() time.Time { return *e.now }, AllowSeed: true})
	e.srv = httptest.NewServer(h)
	t.Cleanup(e.srv.Close)
	return e
}

type resp struct {
	Status int
	Body   map[string]any
	List   []any
	Raw    string
}

func (e *env) do(method, path string, body any) resp {
	e.t.Helper()
	var rd io.Reader
	if s, ok := body.(string); ok {
		rd = bytes.NewBufferString(s)
	} else if body != nil {
		b, _ := json.Marshal(body)
		rd = bytes.NewReader(b)
	}
	req, _ := http.NewRequest(method, e.srv.URL+path, rd)
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		e.t.Fatal(err)
	}
	defer res.Body.Close()
	raw, _ := io.ReadAll(res.Body)
	r := resp{Status: res.StatusCode, Raw: string(raw)}
	_ = json.Unmarshal(raw, &r.Body)
	_ = json.Unmarshal(raw, &r.List)
	return r
}

func (e *env) must(method, path string, body any, want int) resp {
	e.t.Helper()
	r := e.do(method, path, body)
	if r.Status != want {
		e.t.Fatalf("%s %s: status %d want %d: %s", method, path, r.Status, want, r.Raw)
	}
	return r
}

func errCode(t *testing.T, r resp) string {
	t.Helper()
	er, ok := r.Body["error"].(map[string]any)
	if !ok {
		t.Fatalf("not the error shape {error:{code,message}}: %s", r.Raw)
	}
	if er["code"] == "" || er["message"] == "" {
		t.Fatalf("error needs code and message: %s", r.Raw)
	}
	return er["code"].(string)
}

const tue = "2026-12-15T09:00:00Z" // a Tuesday, UTC

func every() []int { return []int{0, 1, 2, 3, 4, 5, 6} }

func (e *env) newActivity(in map[string]any) string {
	e.t.Helper()
	if _, ok := in["schedule"]; !ok {
		in["schedule"] = every()
	}
	if _, ok := in["category"]; !ok {
		in["category"] = "Personal"
	}
	if _, ok := in["type"]; !ok {
		in["type"] = "binary"
	}
	return e.must("POST", "/activities", in, 201).Body["id"].(string)
}

func TestSettingsDefaultsAndTimezoneValidation(t *testing.T) {
	e := newEnv(t, tue)
	s := e.must("GET", "/settings", nil, 200).Body
	if s["theme"] != "dark" || s["weekStart"] != "monday" {
		t.Fatalf("defaults: %v", s)
	}
	if code := errCode(t, e.must("PATCH", "/settings", map[string]any{"timezone": "Mars/Olympus"}, 422)); code != "invalid_timezone" {
		t.Fatalf("code %s", code)
	}
	r := e.must("PATCH", "/settings", map[string]any{"name": "Alex", "theme": "light", "timezone": "Asia/Ho_Chi_Minh"}, 200)
	if r.Body["name"] != "Alex" || r.Body["theme"] != "light" || r.Body["timezone"] != "Asia/Ho_Chi_Minh" {
		t.Fatalf("patch: %v", r.Body)
	}
}

func TestTodayIsComputedInTheUsersTimezone(t *testing.T) {
	// 20:00 UTC on the 15th is already the 16th in Ho Chi Minh City (UTC+7).
	e := newEnv(t, "2026-12-15T20:00:00Z")
	if got := e.must("GET", "/day/2026-12-15", nil, 200).Body["today"]; got != "2026-12-15" {
		t.Fatalf("utc today %v", got)
	}
	e.must("PATCH", "/settings", map[string]any{"timezone": "Asia/Ho_Chi_Minh"}, 200)
	if got := e.must("GET", "/day/2026-12-15", nil, 200).Body["today"]; got != "2026-12-16" {
		t.Fatalf("saigon today %v", got)
	}
}

func TestActivityValidation(t *testing.T) {
	e := newEnv(t, tue)
	bad := []map[string]any{
		{"name": "", "category": "Personal", "type": "binary", "schedule": every()},
		{"name": "x", "category": "Personal", "type": "nonsense", "schedule": every()},
		{"name": "x", "category": "Personal", "type": "measurable", "schedule": every()}, // needs a target
		{"name": "x", "category": "Personal", "type": "binary", "schedule": []int{9}},    // weekday out of range
		{"name": "x", "category": "Personal", "type": "binary", "schedule": []int{}},     // never scheduled and not once
	}
	for i, b := range bad {
		if code := errCode(t, e.must("POST", "/activities", b, 422)); code != "invalid_activity" {
			t.Fatalf("case %d code %s", i, code)
		}
	}
	e.must("POST", "/activities", map[string]any{"name": "One-off", "category": "Work", "type": "binary", "schedule": []int{}, "once": "2026-12-15"}, 201)
}

func TestCreateListAndPatchActivity(t *testing.T) {
	e := newEnv(t, tue)
	id := e.newActivity(map[string]any{"name": "Read", "type": "measurable", "target": 20, "unit": "min", "step": 5})
	a := e.must("GET", "/activities", nil, 200).List[0].(map[string]any)
	if a["id"] != id || a["start"] != "2026-12-15" || a["status"] != "active" || a["target"].(float64) != 20 {
		t.Fatalf("activity: %v", a)
	}
	p := e.must("PATCH", "/activities/"+id, map[string]any{"name": "Read more", "category": "Personal", "type": "measurable", "schedule": []int{0, 2, 4}, "target": 30, "unit": "min", "step": 5}, 200)
	if p.Body["name"] != "Read more" || p.Body["target"].(float64) != 30 {
		t.Fatalf("patch: %v", p.Body)
	}
	if errCode(t, e.must("PATCH", "/activities/nope", map[string]any{"name": "x", "category": "c", "type": "binary", "schedule": every()}, 404)) != "not_found" {
		t.Fatal("expected not_found")
	}
}

func TestCheckinUpsertIsIdempotentAndDeleteClears(t *testing.T) {
	e := newEnv(t, tue)
	id := e.newActivity(map[string]any{"name": "Walk"})
	for i := 0; i < 3; i++ {
		r := e.must("PUT", "/checkins/"+id+"/2026-12-15", map[string]any{"done": true, "note": "short"}, 200)
		if r.Body["done"] != true || r.Body["note"] != "short" {
			t.Fatalf("put: %v", r.Body)
		}
	}
	day := e.must("GET", "/day/2026-12-15", nil, 200).Body
	items := day["items"].([]any)
	if len(items) != 1 || items[0].(map[string]any)["done"] != true {
		t.Fatalf("day: %v", day)
	}
	if day["status"] != "done" {
		t.Fatalf("status %v", day["status"])
	}
	e.must("DELETE", "/checkins/"+id+"/2026-12-15", nil, 204)
	e.must("DELETE", "/checkins/"+id+"/2026-12-15", nil, 204) // deleting twice is fine
	day = e.must("GET", "/day/2026-12-15", nil, 200).Body
	if day["status"] != "open" || day["items"].([]any)[0].(map[string]any)["done"] != false {
		t.Fatalf("after delete: %v", day)
	}
}

func TestCheckinRejectsMoreThanOneDayAhead(t *testing.T) {
	e := newEnv(t, tue)
	id := e.newActivity(map[string]any{"name": "Walk"})
	e.must("PUT", "/checkins/"+id+"/2026-12-16", map[string]any{"done": true}, 200) // tomorrow is allowed
	r := e.must("PUT", "/checkins/"+id+"/2026-12-17", map[string]any{"done": true}, 422)
	if errCode(t, r) != "date_too_far_ahead" {
		t.Fatalf("code: %s", r.Raw)
	}
	if errCode(t, e.must("PUT", "/checkins/"+id+"/2026-13-45", map[string]any{"done": true}, 422)) != "invalid_date" {
		t.Fatal("bad date")
	}
	if errCode(t, e.must("PUT", "/checkins/"+id+"/not-a-date", map[string]any{"done": true}, 422)) != "invalid_date" {
		t.Fatal("bad date format")
	}
	if errCode(t, e.must("PUT", "/checkins/missing/2026-12-15", map[string]any{"done": true}, 404)) != "not_found" {
		t.Fatal("unknown activity")
	}
	if errCode(t, e.must("PUT", "/checkins/"+id+"/2026-12-15", map[string]any{"value": -3}, 422)) != "invalid_checkin" {
		t.Fatal("negative value")
	}
}

func TestTomorrowCheckinRespectsUsersTimezone(t *testing.T) {
	// 20:00 UTC Dec 15 is Dec 16 in Saigon, so Dec 17 is "tomorrow" and Dec 18 is too far.
	e := newEnv(t, "2026-12-15T20:00:00Z")
	e.must("PATCH", "/settings", map[string]any{"timezone": "Asia/Ho_Chi_Minh"}, 200)
	id := e.newActivity(map[string]any{"name": "Walk"})
	e.must("PUT", "/checkins/"+id+"/2026-12-17", map[string]any{"done": true}, 200)
	e.must("PUT", "/checkins/"+id+"/2026-12-18", map[string]any{"done": true}, 422)
}

func TestMeasurableDayProgressAndOvershoot(t *testing.T) {
	e := newEnv(t, tue)
	w := e.newActivity(map[string]any{"name": "Water", "type": "measurable", "target": 8, "unit": "glasses", "step": 1})
	e.newActivity(map[string]any{"name": "Walk"})
	e.must("PUT", "/checkins/"+w+"/2026-12-15", map[string]any{"value": 5}, 200)
	d := e.must("GET", "/day/2026-12-15", nil, 200).Body
	p := d["progress"].(map[string]any)
	if p["done"].(float64) != 0 || p["total"].(float64) != 2 || d["status"] != "open" {
		t.Fatalf("partial value is not done: %v", d)
	}
	e.must("PUT", "/checkins/"+w+"/2026-12-15", map[string]any{"value": 10}, 200)
	d = e.must("GET", "/day/2026-12-15", nil, 200).Body
	p = d["progress"].(map[string]any)
	if p["done"].(float64) != 1 || p["pct"].(float64) != 50 || d["status"] != "partial" {
		t.Fatalf("overshoot counts: %v", d)
	}
}

func TestDayStatusesRestMissedFuture(t *testing.T) {
	e := newEnv(t, tue)
	e.newActivity(map[string]any{"name": "Gym", "schedule": []int{0, 2}}) // Mon, Wed only
	st := func(date string) string { return e.must("GET", "/day/"+date, nil, 200).Body["status"].(string) }
	if st("2026-12-15") != "rest" { // Tuesday, nothing scheduled
		t.Fatal("tuesday should be rest")
	}
	if st("2026-12-16") != "future" {
		t.Fatal("wednesday is future")
	}
	// start is today, so earlier days are not scheduled for it and never "missed"
	if st("2026-12-14") != "rest" {
		t.Fatal("before start is rest")
	}
}

func TestPauseResumeAreStoredAsGapsAndKeepHistory(t *testing.T) {
	e := newEnv(t, tue)
	id := e.newActivity(map[string]any{"name": "Stretch"})
	e.must("PUT", "/checkins/"+id+"/2026-12-15", map[string]any{"done": true}, 200)

	// A later "today": pause on the 20th, resume on the 25th.
	setNow := func(s string) { ts, _ := time.Parse(time.RFC3339, s); *e.now = ts }
	setNow("2026-12-20T09:00:00Z")
	r := e.must("POST", "/activities/"+id+"/status", map[string]any{"status": "paused"}, 200)
	if r.Body["status"] != "paused" {
		t.Fatalf("%v", r.Body)
	}
	gaps := r.Body["gaps"].([]any)
	if len(gaps) != 1 || gaps[0].([]any)[0] != "2026-12-20" || gaps[0].([]any)[1] != nil {
		t.Fatalf("open gap expected: %v", gaps)
	}
	if n := len(e.must("GET", "/day/2026-12-21", nil, 200).Body["items"].([]any)); n != 0 {
		t.Fatalf("paused activity must not be scheduled (rest, not missed): %d items", n)
	}
	if got := e.must("GET", "/day/2026-12-20", nil, 200).Body["status"]; got != "rest" {
		t.Fatalf("the first paused day is rest, not missed: %v", got)
	}
	if n := len(e.must("GET", "/day/2026-12-15", nil, 200).Body["items"].([]any)); n != 1 {
		t.Fatal("history before the pause is untouched")
	}

	setNow("2026-12-25T09:00:00Z")
	r = e.must("POST", "/activities/"+id+"/status", map[string]any{"status": "active"}, 200)
	gaps = r.Body["gaps"].([]any)
	if r.Body["status"] != "active" || len(gaps) != 1 || gaps[0].([]any)[1] != "2026-12-25" {
		t.Fatalf("closed gap expected: %v", r.Body)
	}
	if n := len(e.must("GET", "/day/2026-12-25", nil, 200).Body["items"].([]any)); n != 1 {
		t.Fatal("scheduled again from the day it resumes")
	}
	if n := len(e.must("GET", "/day/2026-12-22", nil, 200).Body["items"].([]any)); n != 0 {
		t.Fatal("the gap stays honest")
	}
}

func TestPauseAndResumeOnTheSameDayLeavesNoGap(t *testing.T) {
	e := newEnv(t, tue)
	id := e.newActivity(map[string]any{"name": "Stretch"})
	e.must("POST", "/activities/"+id+"/status", map[string]any{"status": "paused"}, 200)
	r := e.must("POST", "/activities/"+id+"/status", map[string]any{"status": "active"}, 200)
	if g, _ := r.Body["gaps"].([]any); len(g) != 0 {
		t.Fatalf("no day was hidden, so no gap: %v", g)
	}
}

func TestArchiveThenInvalidStatus(t *testing.T) {
	e := newEnv(t, tue)
	id := e.newActivity(map[string]any{"name": "Cold shower"})
	r := e.must("POST", "/activities/"+id+"/status", map[string]any{"status": "archived"}, 200)
	if r.Body["status"] != "archived" {
		t.Fatal(r.Raw)
	}
	if errCode(t, e.must("POST", "/activities/"+id+"/status", map[string]any{"status": "gone"}, 422)) != "invalid_status" {
		t.Fatal("invalid status")
	}
}

func TestGoalsDeriveProgressFromTheDriver(t *testing.T) {
	e := newEnv(t, tue)
	drv := e.newActivity(map[string]any{"name": "Chapter", "schedule": []int{0, 1, 2, 3, 4, 5}})
	g := e.must("POST", "/goals", map[string]any{"title": "Finish the book", "target": 10, "unit": "chapters", "driver": drv, "deadline": "2026-12-24", "category": "Learning"}, 201).Body
	if g["start"] != "2026-12-15" {
		t.Fatalf("goal starts today: %v", g)
	}
	id := g["id"].(string)
	e.must("PUT", "/checkins/"+drv+"/2026-12-15", map[string]any{"done": true}, 200)
	got := e.must("GET", "/goals/"+id, nil, 200).Body
	p := got["progress"].(map[string]any)
	if p["current"].(float64) != 1 || p["target"].(float64) != 10 || p["pct"].(float64) != 10 {
		t.Fatalf("progress: %v", p)
	}
	if p["daysLeft"].(float64) != 9 {
		t.Fatalf("daysLeft: %v", p)
	}
	// one of ten days elapsed, so expected is 1: on pace.
	if got["status"] != "On pace" {
		t.Fatalf("status %v", got["status"])
	}
	if l := e.must("GET", "/goals", nil, 200).List; len(l) != 1 {
		t.Fatal("list")
	}
	// the activity now reports its goal
	acts := e.must("GET", "/activities", nil, 200).List
	if acts[0].(map[string]any)["goalId"] != id {
		t.Fatalf("driver should link to goal: %v", acts[0])
	}
}

func TestGoalValidationAndNotFound(t *testing.T) {
	e := newEnv(t, tue)
	drv := e.newActivity(map[string]any{"name": "Chapter"})
	cases := []map[string]any{
		{"title": "", "target": 5, "unit": "x", "driver": drv, "deadline": "2026-12-30"},
		{"title": "t", "target": 0, "unit": "x", "driver": drv, "deadline": "2026-12-30"},
		{"title": "t", "target": 5, "unit": "x", "driver": "ghost", "deadline": "2026-12-30"},
		{"title": "t", "target": 5, "unit": "x", "driver": drv, "deadline": "2026-12-01"}, // before start
		{"title": "t", "target": 5, "unit": "x", "driver": drv, "deadline": "soon"},
	}
	for i, c := range cases {
		if errCode(t, e.must("POST", "/goals", c, 422)) != "invalid_goal" {
			t.Fatalf("case %d", i)
		}
	}
	if errCode(t, e.must("GET", "/goals/ghost", nil, 404)) != "not_found" {
		t.Fatal("404")
	}
}

func TestDayNoteRoundTrip(t *testing.T) {
	e := newEnv(t, tue)
	e.must("PUT", "/day/2026-12-15/note", map[string]any{"note": "Quiet one."}, 200)
	if e.must("GET", "/day/2026-12-15", nil, 200).Body["note"] != "Quiet one." {
		t.Fatal("note not stored")
	}
	e.must("PUT", "/day/2026-12-15/note", map[string]any{"note": ""}, 200)
	if _, ok := e.must("GET", "/day/2026-12-15", nil, 200).Body["note"]; ok {
		t.Fatal("empty note clears")
	}
}

func TestHistoryIsWholeMondayFirstWeeks(t *testing.T) {
	e := newEnv(t, tue)
	r := e.must("GET", "/history?month=2026-12", nil, 200)
	if len(r.List)%7 != 0 || len(r.List) != 35 {
		t.Fatalf("cells: %d", len(r.List))
	}
	first := r.List[0].(map[string]any)
	if first["date"] != "2026-11-30" || first["inMonth"] != false {
		t.Fatalf("first cell: %v", first)
	}
	if errCode(t, e.must("GET", "/history?month=2026-1", nil, 422)) != "invalid_month" {
		t.Fatal("month format")
	}
}

func TestJournalCrud(t *testing.T) {
	e := newEnv(t, tue)
	drv := e.newActivity(map[string]any{"name": "Chapter"})
	g := e.must("POST", "/goals", map[string]any{"title": "Book", "target": 5, "unit": "ch", "driver": drv, "deadline": "2026-12-30"}, 201).Body["id"].(string)
	j := e.must("POST", "/journal", map[string]any{"title": "First", "body": "Hello", "goalIds": []string{g}, "activityIds": []string{drv}}, 201).Body
	id := j["id"].(string)
	if len(j["goalIds"].([]any)) != 1 || len(j["activityIds"].([]any)) != 1 || j["createdAt"] == nil {
		t.Fatalf("journal: %v", j)
	}
	*e.now = e.now.Add(time.Hour)
	e.must("POST", "/journal", map[string]any{"title": "Second", "body": "Later"}, 201)
	list := e.must("GET", "/journal", nil, 200).List
	if len(list) != 2 || list[0].(map[string]any)["title"] != "Second" {
		t.Fatalf("newest first: %v", list)
	}
	u := e.must("PUT", "/journal/"+id, map[string]any{"title": "First, edited", "body": "Hello again", "goalIds": []string{}}, 200).Body
	if u["title"] != "First, edited" || len(u["goalIds"].([]any)) != 0 {
		t.Fatalf("update: %v", u)
	}
	e.must("DELETE", "/journal/"+id, nil, 204)
	if errCode(t, e.must("DELETE", "/journal/"+id, nil, 404)) != "not_found" {
		t.Fatal("second delete")
	}
	if errCode(t, e.must("POST", "/journal", map[string]any{"title": "x", "goalIds": []string{"ghost"}}, 422)) != "invalid_journal" {
		t.Fatal("unknown link target")
	}
}

func TestErrorsAlwaysUseTheOneShape(t *testing.T) {
	e := newEnv(t, tue)
	if errCode(t, e.must("GET", "/nope", nil, 404)) != "not_found" {
		t.Fatal("unknown route")
	}
	if errCode(t, e.must("POST", "/activities", "{not json", 400)) != "bad_request" {
		t.Fatal("bad json")
	}
	if errCode(t, e.must("DELETE", "/settings", nil, 405)) != "method_not_allowed" {
		t.Fatal("method")
	}
	if errCode(t, e.must("GET", "/day/2026-02-30", nil, 422)) != "invalid_date" {
		t.Fatal("impossible date")
	}
}

func TestSeedEndpointLoadsAlexAndMatchesTheGolden(t *testing.T) {
	e := newEnv(t, tue)
	e.must("POST", "/seed", nil, 200)
	goals := e.must("GET", "/goals", nil, 200).List
	if len(goals) != 4 {
		t.Fatalf("goals: %d", len(goals))
	}
	var maths map[string]any
	for _, g := range goals {
		if g.(map[string]any)["id"] == "g1" {
			maths = g.(map[string]any)
		}
	}
	p := maths["progress"].(map[string]any)
	// The prototype's golden case: 12 of 30 chapters, 40%.
	if p["current"].(float64) != 12 || p["target"].(float64) != 30 || p["pct"].(float64) != 40 {
		t.Fatalf("maths goal: %v", p)
	}
	if e.must("GET", "/settings", nil, 200).Body["name"] != "Alex" {
		t.Fatal("name")
	}
	day := e.must("GET", "/day/2026-12-15", nil, 200).Body
	if day["status"] == "rest" || len(day["items"].([]any)) == 0 {
		t.Fatalf("seeded today: %v", day["status"])
	}
	ins := e.must("GET", "/insights", nil, 200).Body
	for _, k := range []string{"week", "weekly", "heat", "categories", "bestWeekday", "habits", "goals", "measurable"} {
		if ins[k] == nil {
			t.Fatalf("insights missing %s", k)
		}
	}
	if len(ins["weekly"].([]any)) != 10 {
		t.Fatal("ten weeks of trend")
	}
}

func TestSeedDisabledInProduction(t *testing.T) {
	if err := shared.Reset(context.Background()); err != nil {
		t.Fatal(err)
	}
	h := httpapi.NewRouter(httpapi.Config{Store: shared, Now: time.Now, AllowSeed: false})
	srv := httptest.NewServer(h)
	defer srv.Close()
	res, _ := http.Post(srv.URL+"/seed", "application/json", nil)
	if res.StatusCode != 404 {
		t.Fatalf("seed must be off: %d", res.StatusCode)
	}
}

func TestDayTodayAliasFollowsTheUsersTimezone(t *testing.T) {
	e := newEnv(t, "2026-12-15T20:00:00Z")
	e.must("PATCH", "/settings", map[string]any{"timezone": "Asia/Ho_Chi_Minh"}, 200)
	d := e.must("GET", "/day/today", nil, 200).Body
	if d["date"] != "2026-12-16" || d["today"] != "2026-12-16" {
		t.Fatalf("today alias: %v %v", d["date"], d["today"])
	}
}

func TestActivityDetail(t *testing.T) {
	e := newEnv(t, tue)
	id := e.newActivity(map[string]any{"name": "Walk"})
	e.must("PUT", "/checkins/"+id+"/2026-12-15", map[string]any{"done": true}, 200)
	d := e.must("GET", "/activities/"+id+"?date=2026-12-15", nil, 200).Body
	if d["id"] != id || d["streak"].(float64) != 1 {
		t.Fatalf("detail: %v", d)
	}
	days := d["days"].([]any)
	if len(days) != 28 {
		t.Fatalf("28 dots, got %d", len(days))
	}
	last := days[27].(map[string]any)
	if last["date"] != "2026-12-15" || last["done"] != true || last["scheduled"] != true {
		t.Fatalf("last dot: %v", last)
	}
	if first := days[0].(map[string]any); first["scheduled"] != false { // before the activity started
		t.Fatalf("a day before the start is unscheduled: %v", first)
	}
	if d["consistency"].(map[string]any)["done"].(float64) != 1 {
		t.Fatalf("consistency: %v", d["consistency"])
	}
	// no date parameter means today; a date ahead of today clamps the dots to today
	if got := e.must("GET", "/activities/"+id, nil, 200).Body["days"].([]any); got[27].(map[string]any)["date"] != "2026-12-15" {
		t.Fatal("default date is today")
	}
	if got := e.must("GET", "/activities/"+id+"?date=2026-12-30", nil, 200).Body["days"].([]any); got[27].(map[string]any)["date"] != "2026-12-15" {
		t.Fatal("future date clamps to today")
	}
	if errCode(t, e.must("GET", "/activities/ghost", nil, 404)) != "not_found" {
		t.Fatal("404")
	}
	if errCode(t, e.must("GET", "/activities/"+id+"?date=soon", nil, 422)) != "invalid_date" {
		t.Fatal("bad date")
	}
}

func TestGoalDetailMatchesThePrototypeNumbers(t *testing.T) {
	e := newEnv(t, tue)
	e.must("POST", "/seed", nil, 200)
	d := e.must("GET", "/goals/g1", nil, 200).Body
	// Golden values generated from the prototype's own logic (see gen_golden.mjs).
	for k, want := range map[string]float64{"remaining": 18, "last28": 12} {
		if d[k].(float64) != want {
			t.Errorf("%s = %v want %v", k, d[k], want)
		}
	}
	if d["finish"] != "2027-01-26" || d["daysBeforeDeadline"].(float64) != 19 {
		t.Errorf("projection: %v %v", d["finish"], d["daysBeforeDeadline"])
	}
	if n := len(d["weeks"].([]any)); n != 3 {
		t.Errorf("weeks that overlap the goal: %d", n)
	}
	if n := len(d["recent"].([]any)); n != 6 {
		t.Errorf("recent: %d", n)
	}
	acts := d["activities"].([]any)
	if len(acts) != 2 {
		t.Fatalf("feeding activities: %d", len(acts))
	}
	first := acts[0].(map[string]any)
	if first["activity"].(map[string]any)["id"] != "h1" || first["drives"] != true || first["streak"] == nil || first["consistency"] == nil {
		t.Fatalf("driver first: %v", first)
	}
	if acts[1].(map[string]any)["drives"] != false {
		t.Fatal("second feeds but does not drive")
	}
	// the list endpoint stays light
	if _, ok := e.must("GET", "/goals", nil, 200).List[0].(map[string]any)["weeks"]; ok {
		t.Fatal("list should not carry detail")
	}
}

func TestADriverDoesNotStealAnActivitysExistingGoal(t *testing.T) {
	e := newEnv(t, tue)
	drv := e.newActivity(map[string]any{"name": "Chapter"})
	g1 := e.must("POST", "/goals", map[string]any{"title": "A", "target": 5, "unit": "x", "driver": drv, "deadline": "2026-12-30"}, 201).Body["id"].(string)
	e.must("POST", "/goals", map[string]any{"title": "B", "target": 5, "unit": "x", "driver": drv, "deadline": "2026-12-31"}, 201)
	if got := e.must("GET", "/activities", nil, 200).List[0].(map[string]any)["goalId"]; got != g1 {
		t.Fatalf("activity keeps its first goal, got %v", got)
	}
}

func TestJournalHasAnEditableDate(t *testing.T) {
	e := newEnv(t, tue)
	j := e.must("POST", "/journal", map[string]any{"title": "Today"}, 201).Body
	if j["date"] != "2026-12-15" {
		t.Fatalf("defaults to today: %v", j["date"])
	}
	id := j["id"].(string)
	u := e.must("PUT", "/journal/"+id, map[string]any{"title": "Today", "date": "2026-12-01"}, 200).Body
	if u["date"] != "2026-12-01" {
		t.Fatalf("date edit: %v", u["date"])
	}
	if e.must("PUT", "/journal/"+id, map[string]any{"title": "x"}, 200).Body["date"] != "2026-12-01" {
		t.Fatal("omitting the date keeps it")
	}
	if errCode(t, e.must("PUT", "/journal/"+id, map[string]any{"title": "x", "date": "2026-12-16"}, 422)) != "invalid_journal" {
		t.Fatal("an entry cannot be dated in the future")
	}
	if errCode(t, e.must("POST", "/journal", map[string]any{"title": "x", "date": "tomorrow"}, 422)) != "invalid_journal" {
		t.Fatal("bad date")
	}
}

func TestHistoryCellsCarryPercentAndInsightsKnowWhereTheyStart(t *testing.T) {
	e := newEnv(t, tue)
	if got := e.must("GET", "/insights", nil, 200).Body["since"]; got != "2026-12-15" {
		t.Fatalf("empty history starts today: %v", got)
	}
	e.must("POST", "/seed", nil, 200)
	cells := e.must("GET", "/history?month=2026-12", nil, 200).List
	for _, c := range cells {
		if c.(map[string]any)["date"] == "2026-12-15" && c.(map[string]any)["pct"].(float64) != 38 {
			t.Fatalf("today is 3 of 8: %v", c)
		}
	}
	if got := e.must("GET", "/insights", nil, 200).Body["since"]; got != "2026-10-01" {
		t.Fatalf("since: %v", got)
	}
}
