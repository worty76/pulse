package domain

import (
	"encoding/json"
	"math"
)

// FocusFx holds the user's customizable Focus mode appearance and audio settings.
type FocusFx struct {
	Preset         string  `json:"preset"`
	Entry          string  `json:"entry"`
	Field          string  `json:"field"`
	FieldIntensity float64 `json:"fieldIntensity"`
	PulseSpikes    bool    `json:"pulseSpikes"`
	PointerReact   bool    `json:"pointerReact"`
	Timer          string  `json:"timer"`
	Sonar          bool    `json:"sonar"`
	TitleReveal    bool    `json:"titleReveal"`
	Finish         string  `json:"finish"`
	HoldMs         int     `json:"holdMs"`
	DoneSequence   string  `json:"doneSequence"`
	Sound          bool    `json:"sound"`
	Volume         float64 `json:"volume"`
	IdleFade       bool    `json:"idleFade"`
	Accent         string  `json:"accent"`
}

// DefaultFocusFx returns the Cinematic preset used as defaults for new installs and missing keys.
func DefaultFocusFx() FocusFx {
	return FocusFx{
		Preset:         "cinematic",
		Entry:          "wipe",
		Field:          "ridgeline",
		FieldIntensity: 0.75,
		PulseSpikes:    true,
		PointerReact:   true,
		Timer:          "odometer",
		Sonar:          true,
		TitleReveal:    true,
		Finish:         "hold",
		HoldMs:         720,
		DoneSequence:   "full",
		Sound:          true,
		Volume:         0.65,
		IdleFade:       true,
		Accent:         "lime",
	}
}

// ParseFocusFx decodes a JSON object into a validated, clamped FocusFx.
// Unknown keys are ignored; missing or invalid values fall back to Cinematic defaults.
func ParseFocusFx(raw []byte) (FocusFx, error) {
	if len(raw) == 0 {
		return DefaultFocusFx(), nil
	}
	var m map[string]any
	if err := json.Unmarshal(raw, &m); err != nil {
		return FocusFx{}, err
	}
	return NormalizeFocusFx(m), nil
}

// NormalizeFocusFx validates and clamps an arbitrary map into a FocusFx.
func NormalizeFocusFx(m map[string]any) FocusFx {
	out := DefaultFocusFx()
	if m == nil {
		return out
	}
	out.Preset = pickEnum(m["preset"], out.Preset, "calm", "cinematic", "custom")
	out.Entry = pickEnum(m["entry"], out.Entry, "flip", "wipe", "fade")
	out.Field = pickEnum(m["field"], out.Field, "off", "ridgeline")
	out.FieldIntensity = round2(pickFloat(m["fieldIntensity"], out.FieldIntensity, 0, 1))
	out.PulseSpikes = pickBool(m["pulseSpikes"], out.PulseSpikes)
	out.PointerReact = pickBool(m["pointerReact"], out.PointerReact)
	out.Timer = pickEnum(m["timer"], out.Timer, "static", "odometer")
	out.Sonar = pickBool(m["sonar"], out.Sonar)
	out.TitleReveal = pickBool(m["titleReveal"], out.TitleReveal)
	out.Finish = pickEnum(m["finish"], out.Finish, "press", "hold")
	out.HoldMs = int(math.Round(pickFloat(m["holdMs"], float64(out.HoldMs), 400, 1200)))
	out.DoneSequence = pickEnum(m["doneSequence"], out.DoneSequence, "simple", "full")
	out.Sound = pickBool(m["sound"], out.Sound)
	out.Volume = round2(pickFloat(m["volume"], out.Volume, 0, 1))
	out.IdleFade = pickBool(m["idleFade"], out.IdleFade)
	out.Accent = pickEnum(m["accent"], out.Accent, "lime", "blue", "ink")
	return out
}

func pickEnum(v any, fallback string, allowed ...string) string {
	s, ok := v.(string)
	if !ok {
		return fallback
	}
	for _, a := range allowed {
		if s == a {
			return s
		}
	}
	return fallback
}

func pickBool(v any, fallback bool) bool {
	b, ok := v.(bool)
	if !ok {
		return fallback
	}
	return b
}

func pickFloat(v any, fallback, min, max float64) float64 {
	f, ok := v.(float64)
	if !ok || math.IsNaN(f) || math.IsInf(f, 0) {
		return fallback
	}
	if f < min {
		return min
	}
	if f > max {
		return max
	}
	return f
}

func round2(v float64) float64 {
	return math.Round(v*100) / 100
}
