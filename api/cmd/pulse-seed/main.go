// Command pulse-seed loads the "Alex" sample data, dated relative to today.
//
//	pulse-seed [-force]
//
// It replaces everything, so it refuses to run when data already exists unless -force is given.
package main

import (
	"context"
	"flag"
	"fmt"
	"os"
	"time"

	"github.com/pulse/pulse/api/internal/seed"
	"github.com/pulse/pulse/api/internal/store"
)

func main() {
	force := flag.Bool("force", false, "replace existing data")
	flag.Parse()
	if err := run(*force); err != nil {
		fmt.Fprintln(os.Stderr, "pulse-seed:", err)
		os.Exit(1)
	}
}

func run(force bool) error {
	url := os.Getenv("DATABASE_URL")
	if url == "" {
		return fmt.Errorf("DATABASE_URL is not set")
	}
	ctx := context.Background()
	if err := store.Migrate(ctx, url); err != nil {
		return err
	}
	st, err := store.Open(ctx, url)
	if err != nil {
		return err
	}
	defer st.Close()

	acts, err := st.Activities(ctx)
	if err != nil {
		return err
	}
	if len(acts) > 0 && !force {
		return fmt.Errorf("the database already has %d activities; run with -force to replace everything", len(acts))
	}
	s, err := st.Settings(ctx)
	if err != nil {
		return err
	}
	loc, err := time.LoadLocation(s.Timezone)
	if err != nil {
		loc = time.UTC
	}
	today := time.Now().In(loc).Format("2006-01-02")
	if err := seed.Load(ctx, st, today); err != nil {
		return err
	}
	fmt.Printf("Loaded the sample data for Alex, as of %s.\n", today)
	return nil
}
