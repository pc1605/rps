package batch

import (
	"context"
	"errors"
	"fmt"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/pc1605/rps/apps/backend/internal/testutil"
)

// TestBatchCodePast999 pins migration 023: the 999th batch of a year is B-YYYY-999 and the 1000th B-YYYY-1000.
// Before it, LPAD cut 1000 to "100" — the code of batch 100 — and every batch after the 999th failed to save.
func TestBatchCodePast999(t *testing.T) {
	ctx := context.Background()
	pool := testutil.DB(t)
	s := NewService(pool, t.TempDir())

	var adminID uuid.UUID
	if err := pool.QueryRow(ctx, `SELECT id FROM users LIMIT 1`).Scan(&adminID); err != nil {
		t.Fatal(err)
	}
	car := testCar(t, pool, "code999")

	// Move this year's counter to 998 and put it back afterwards (the batches made here are deleted first).
	year := time.Now().Year()
	var saved *int
	if err := pool.QueryRow(ctx, `SELECT last_number FROM batch_code_counters WHERE year = $1`, year).Scan(&saved); err != nil && !errors.Is(err, pgx.ErrNoRows) {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `INSERT INTO batch_code_counters (year, last_number) VALUES ($1, 998)
		ON CONFLICT (year) DO UPDATE SET last_number = 998`, year); err != nil {
		t.Fatal(err)
	}
	var made []uuid.UUID
	t.Cleanup(func() {
		for _, id := range made {
			_, _ = pool.Exec(ctx, `DELETE FROM batches WHERE id = $1`, id)
		}
		if saved != nil {
			_, _ = pool.Exec(ctx, `UPDATE batch_code_counters SET last_number = $2 WHERE year = $1`, year, *saved)
		} else {
			_, _ = pool.Exec(ctx, `DELETE FROM batch_code_counters WHERE year = $1`, year)
		}
	})

	for _, want := range []string{"999", "1000", "1001"} {
		b, err := s.Create(ctx, CreateInput{CarModelID: car, Quantity: 2}, adminID, "owner", "127.0.0.1")
		if err != nil {
			t.Fatalf("batch %s: %v", want, err)
		}
		made = append(made, b.ID)
		if code := fmt.Sprintf("B-%d-%s", year, want); b.BatchCode != code {
			t.Fatalf("batch code = %s, want %s", b.BatchCode, code)
		}
		var unit string
		if err := pool.QueryRow(ctx, `SELECT unit_code FROM batch_units WHERE batch_id = $1 AND unit_number = 2`, b.ID).Scan(&unit); err != nil {
			t.Fatal(err)
		}
		if wantUnit := b.BatchCode + "-002"; unit != wantUnit {
			t.Fatalf("unit code = %s, want %s", unit, wantUnit)
		}
	}
}

// TestBatchQuantityCap: a batch holds at most MaxQuantity mats (mat codes end in 3 digits) — on create and on edit.
func TestBatchQuantityCap(t *testing.T) {
	ctx := context.Background()
	pool := testutil.DB(t)
	s := NewService(pool, t.TempDir())

	var adminID uuid.UUID
	if err := pool.QueryRow(ctx, `SELECT id FROM users LIMIT 1`).Scan(&adminID); err != nil {
		t.Fatal(err)
	}
	car := testCar(t, pool, "cap999")

	if _, err := s.Create(ctx, CreateInput{CarModelID: car, Quantity: MaxQuantity + 1}, adminID, "owner", "127.0.0.1"); !errors.Is(err, ErrInvalidInput) {
		t.Fatalf("create %d mats: err = %v, want ErrInvalidInput", MaxQuantity+1, err)
	}

	b, err := s.Create(ctx, CreateInput{CarModelID: car, Quantity: MaxQuantity}, adminID, "owner", "127.0.0.1")
	if err != nil {
		t.Fatalf("create %d mats: %v", MaxQuantity, err)
	}
	t.Cleanup(func() { _, _ = pool.Exec(ctx, `DELETE FROM batches WHERE id = $1`, b.ID) })
	var n int
	var last string
	if err := pool.QueryRow(ctx, `SELECT COUNT(*), MAX(unit_code) FROM batch_units WHERE batch_id = $1`, b.ID).Scan(&n, &last); err != nil {
		t.Fatal(err)
	}
	if n != MaxQuantity || last != b.BatchCode+"-999" {
		t.Fatalf("%d units, last %s; want %d, %s-999", n, last, MaxQuantity, b.BatchCode)
	}

	over := MaxQuantity + 1
	if err := s.Edit(ctx, b.ID, EditInput{Quantity: &over}, adminID, "owner", "127.0.0.1"); !errors.Is(err, ErrInvalidInput) {
		t.Fatalf("edit to %d mats: err = %v, want ErrInvalidInput", over, err)
	}
}
