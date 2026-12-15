// Command pulse-api serves the PULSE REST API.
//
// Configuration (environment):
//
//	DATABASE_URL       PostgreSQL connection string (required)
//	PULSE_ADDR         listen address, default :8080
//	PULSE_ALLOW_SEED   "true" enables POST /seed; leave unset in production
//
// The API has no authentication. It must only be reachable from the web
// container (the internal Docker network), never from the public internet.
package main

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	httpapi "github.com/pulse/pulse/api/internal/http"
	"github.com/pulse/pulse/api/internal/store"
)

func main() {
	if err := run(); err != nil {
		slog.Error("pulse-api stopped", "err", err)
		os.Exit(1)
	}
}

func run() error {
	url := os.Getenv("DATABASE_URL")
	if url == "" {
		return errors.New("DATABASE_URL is not set")
	}
	addr := os.Getenv("PULSE_ADDR")
	if addr == "" {
		addr = ":8080"
	}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	if err := waitAndMigrate(ctx, url); err != nil {
		return err
	}
	st, err := store.Open(ctx, url)
	if err != nil {
		return err
	}
	defer st.Close()

	srv := &http.Server{
		Addr:              addr,
		Handler:           httpapi.NewRouter(httpapi.Config{Store: st, Now: time.Now, AllowSeed: os.Getenv("PULSE_ALLOW_SEED") == "true"}),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       15 * time.Second,
		WriteTimeout:      30 * time.Second,
		IdleTimeout:       60 * time.Second,
	}
	errc := make(chan error, 1)
	go func() {
		slog.Info("pulse-api listening", "addr", addr)
		errc <- srv.ListenAndServe()
	}()
	select {
	case err := <-errc:
		return err
	case <-ctx.Done():
	}
	slog.Info("shutting down")
	shutdown, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	return srv.Shutdown(shutdown)
}

// waitAndMigrate retries for a short while: in Compose the database may still be starting.
func waitAndMigrate(ctx context.Context, url string) error {
	var err error
	for i := 0; i < 30; i++ {
		if err = store.Migrate(ctx, url); err == nil {
			return nil
		}
		slog.Warn("database not ready, retrying", "err", err)
		select {
		case <-ctx.Done():
			return ctx.Err()
		case <-time.After(time.Second):
		}
	}
	return err
}
