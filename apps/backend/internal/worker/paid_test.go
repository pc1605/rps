package worker

import (
	"context"
	"errors"
	"fmt"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/pc1605/rps/apps/backend/internal/factorytime"
	"github.com/pc1605/rps/apps/backend/internal/testutil"
)

// TestPaidThrough pins "salaries paid": once November is marked paid, the worker app shows nothing from November or
// earlier — the month list starts at December and a week that began in November keeps only its December days.
// Only ended months can be marked; clearing the mark shows everything again. Fixed dates, never the clock.
func TestPaidThrough(t *testing.T) {
	ctx := context.Background()
	pool := testutil.DB(t)
	s := NewService(pool)
	var adminID uuid.UUID
	var carID int
	if err := pool.QueryRow(ctx, `SELECT id FROM users LIMIT 1`).Scan(&adminID); err != nil {
		t.Fatal(err)
	}
	if err := pool.QueryRow(ctx, `SELECT id FROM car_models LIMIT 1`).Scan(&carID); err != nil {
		t.Fatal(err)
	}

	// The mark is shared by everyone: put the current one back afterwards.
	saved, err := paidThrough(ctx, pool)
	if err != nil {
		t.Fatal(err)
	}

	stamp := time.Now().UnixNano()
	w, err := s.Create(ctx, CreateInput{Name: fmt.Sprintf("T paid %d", stamp), Station: "stitcher", PIN: "4321"}, adminID, "owner", "127.0.0.1")
	if err != nil {
		t.Fatal(err)
	}
	var batchID uuid.UUID
	if err := pool.QueryRow(ctx, `
		INSERT INTO batches (batch_code, car_model_id, quantity, cut_qty, current_phase, status, created_by)
		VALUES ($1, $2, 3, 3, 'stitching', 'in_progress', $3) RETURNING id`, fmt.Sprintf("T-%d", stamp%1e9), carID, adminID).Scan(&batchID); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		_, _ = pool.Exec(ctx, `DELETE FROM batches WHERE id = $1`, batchID)
		_, _ = pool.Exec(ctx, `DELETE FROM workers WHERE id = $1`, w.ID)
		_, _ = s.SetPaidThrough(ctx, saved, time.Now(), adminID, "owner", "127.0.0.1")
	})

	loc := factorytime.Location()
	at := func(m time.Month, d int) time.Time { return time.Date(2026, m, d, 11, 0, 0, 0, loc) }
	// One mat each: Fri 27 Nov (last week), Mon 30 Nov (this week, November), Tue 1 Dec.
	for i, st := range []time.Time{at(11, 27), at(11, 30), at(12, 1)} {
		if _, err := pool.Exec(ctx, `
			INSERT INTO batch_units (batch_id, unit_code, unit_number, stitched_by, stitched_at)
			VALUES ($1, $2, $3, $4, $5)`, batchID, fmt.Sprintf("T-%d-%03d", stamp%1e9, i+1), i+1, w.ID, st); err != nil {
			t.Fatal(err)
		}
	}
	now := time.Date(2026, 12, 2, 12, 0, 0, 0, loc) // Wednesday; the week began Monday 30 Nov

	check := func(label string, week int, nov, dec int, first string) {
		t.Helper()
		sum, err := s.MySummary(ctx, w.ID, now)
		if err != nil {
			t.Fatal(err)
		}
		if sum.Week != week || sum.WeekOf != "2026-11-30" {
			t.Fatalf("%s: week = %d (of %s), want %d (of 2026-11-30)", label, sum.Week, sum.WeekOf, week)
		}
		for month, want := range map[string]int{"2026-11": nov, "2026-12": dec} {
			h, err := s.MyHistory(ctx, w.ID, month, now)
			if err != nil {
				t.Fatal(err)
			}
			if h.Total != want || h.FirstMonth != first {
				t.Fatalf("%s: %s total %d, first_month %s; want %d, %s", label, month, h.Total, h.FirstMonth, want, first)
			}
		}
	}

	if _, err := s.SetPaidThrough(ctx, nil, now, adminID, "owner", "127.0.0.1"); err != nil {
		t.Fatal(err)
	}
	check("nothing paid", 2, 2, 1, "2026-11")

	nov := "2026-11"
	got, err := s.SetPaidThrough(ctx, &nov, now, adminID, "owner", "127.0.0.1")
	if err != nil || got.Month == nil || *got.Month != nov {
		t.Fatalf("mark November paid: %v, %v", got, err)
	}
	check("November paid", 1, 0, 1, "2026-12")

	// The admin's own view of the worker is untouched.
	adm, err := s.Summary(ctx, w.ID, at(11, 1), at(12, 2))
	if err != nil {
		t.Fatal(err)
	}
	if adm.Total != 3 {
		t.Fatalf("admin summary = %d mats, want 3", adm.Total)
	}

	for _, bad := range []string{"2026-12", "2027-01", "2026-13", "Nov"} {
		if _, err := s.SetPaidThrough(ctx, &bad, now, adminID, "owner", "127.0.0.1"); !errors.Is(err, ErrInvalidInput) {
			t.Fatalf("mark %q paid: err = %v, want ErrInvalidInput", bad, err)
		}
	}

	if _, err := s.SetPaidThrough(ctx, nil, now, adminID, "owner", "127.0.0.1"); err != nil {
		t.Fatal(err)
	}
	check("cleared", 2, 2, 1, "2026-11")
}
