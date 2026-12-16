// Package store is the PostgreSQL layer: migrations, queries (sqlc) and the
// mapping between rows and the API's domain types.
package store

import (
	"context"
	"crypto/rand"
	"database/sql"
	"embed"
	"encoding/hex"
	"errors"
	"fmt"
	"sync"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"
	_ "github.com/jackc/pgx/v5/stdlib" // database/sql driver for goose
	"github.com/pressly/goose/v3"

	"github.com/pulse/pulse/api/internal/store/db"
)

//go:embed migrations/*.sql
var migrationsFS embed.FS

var (
	// ErrNotFound is returned when a row does not exist.
	ErrNotFound = errors.New("not found")
	// ErrBadRef is returned when a write points at a row that does not exist.
	ErrBadRef = errors.New("reference does not exist")
)

type Store struct {
	pool *pgxpool.Pool
	q    *db.Queries

	// Generation-guarded cache for Snapshot; any write bumps snapGen so an
	// in-flight read cannot repopulate stale data after a concurrent mutation.
	mu        sync.RWMutex
	snapGen   uint64
	snapToday string
	snapCache *Snapshot
}

func (s *Store) invalidateSnapshot() {
	s.mu.Lock()
	s.snapGen++
	s.snapToday = ""
	s.snapCache = nil
	s.mu.Unlock()
}

func Open(ctx context.Context, url string) (*Store, error) {
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		return nil, err
	}
	if err := pool.Ping(ctx); err != nil {
		pool.Close()
		return nil, err
	}
	return &Store{pool: pool, q: db.New(pool)}, nil
}

func (s *Store) Close() { s.pool.Close() }

// Migrate applies every pending migration.
func Migrate(ctx context.Context, url string) error {
	sdb, err := sql.Open("pgx", url)
	if err != nil {
		return err
	}
	defer sdb.Close()
	goose.SetBaseFS(migrationsFS)
	if err := goose.SetDialect("postgres"); err != nil {
		return err
	}
	return goose.UpContext(ctx, sdb, "migrations")
}

// Reset removes all user data and restores default settings. Used by tests and the seed command.
func (s *Store) Reset(ctx context.Context) error {
	err := s.tx(ctx, func(q *db.Queries) error {
		if err := q.WipeAll(ctx); err != nil {
			return err
		}
		_, err := q.UpdateSettings(ctx, db.UpdateSettingsParams{Name: "", Theme: "dark", Timezone: "UTC", WeekStart: "monday"})
		return err
	})
	if err == nil {
		s.invalidateSnapshot()
	}
	return err
}

func (s *Store) tx(ctx context.Context, fn func(q *db.Queries) error) error {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx) //nolint:errcheck // rollback after commit is a no-op
	if err := fn(s.q.WithTx(tx)); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

func newID(prefix string) string {
	b := make([]byte, 6)
	_, _ = rand.Read(b)
	return prefix + hex.EncodeToString(b)
}

func mapErr(err error) error {
	if err == nil {
		return nil
	}
	if errors.Is(err, pgx.ErrNoRows) {
		return ErrNotFound
	}
	var pg *pgconn.PgError
	if errors.As(err, &pg) && pg.Code == "23503" { // foreign_key_violation
		return ErrBadRef
	}
	return err
}

const dateLayout = "2006-01-02"

func toDate(s string) pgtype.Date {
	if s == "" {
		return pgtype.Date{}
	}
	t, err := time.Parse(dateLayout, s)
	if err != nil {
		return pgtype.Date{}
	}
	return pgtype.Date{Time: t, Valid: true}
}

func fromDate(d pgtype.Date) string {
	if !d.Valid {
		return ""
	}
	return d.Time.Format(dateLayout)
}

func ints(in []int16) []int {
	out := make([]int, len(in))
	for i, v := range in {
		out[i] = int(v)
	}
	return out
}

func int16s(in []int) []int16 {
	out := make([]int16, len(in))
	for i, v := range in {
		out[i] = int16(v)
	}
	return out
}

func wrap(op string, err error) error {
	if err == nil {
		return nil
	}
	if errors.Is(err, ErrNotFound) || errors.Is(err, ErrBadRef) {
		return err
	}
	return fmt.Errorf("%s: %w", op, err)
}

func toDatePtr(s *string) pgtype.Date {
	if s == nil {
		return pgtype.Date{}
	}
	return toDate(*s)
}
