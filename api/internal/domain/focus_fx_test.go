package domain

import "testing"

func TestParseFocusFxDefaultsAndUnknownKeys(t *testing.T) {
	fx, err := ParseFocusFx([]byte(`{"preset":"calm","unknownField":123}`))
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	want := DefaultFocusFx()
	want.Preset = "calm"
	if fx != want {
		t.Fatalf("got %+v, want %+v", fx, want)
	}
}

func TestParseFocusFxClampsAndRejectsInvalidEnums(t *testing.T) {
	fx, err := ParseFocusFx([]byte(`{
		"preset": "turbo",
		"entry": "zoom",
		"fieldIntensity": 5.2,
		"holdMs": 50,
		"volume": -1,
		"accent": "pink",
		"sound": "yes"
	}`))
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if fx.Preset != "cinematic" || fx.Entry != "wipe" || fx.Accent != "lime" {
		t.Fatalf("invalid enums did not fall back: %+v", fx)
	}
	if fx.FieldIntensity != 1 || fx.HoldMs != 400 || fx.Volume != 0 {
		t.Fatalf("out-of-range numbers were not clamped: %+v", fx)
	}
	if !fx.Sound {
		t.Fatalf("non-bool sound did not fall back to default true")
	}

	fx2, err := ParseFocusFx([]byte(`{"fieldIntensity":-0.5,"holdMs":9999,"volume":2.4}`))
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if fx2.FieldIntensity != 0 || fx2.HoldMs != 1200 || fx2.Volume != 1 {
		t.Fatalf("upper/lower bounds failed: %+v", fx2)
	}
}
