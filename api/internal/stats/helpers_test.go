package stats

import "fmt"

func sscanYM(k string, y, m *int) (int, error) { return fmt.Sscanf(k, "%d-%d", y, m) }
