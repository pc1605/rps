package worker

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/pc1605/rps/apps/backend/internal/audit"
	"github.com/pc1605/rps/apps/backend/internal/factorytime"
)

// Salaries paid (owner): once the owner has paid a month's salaries, the worker app stops showing that month and
// every earlier one — the counts were settled. One mark for all workers, kept in app_settings. The admin's own
// screens and reports keep the full history.
const paidKey = "workers_paid_through"

// PaidThrough is the last month whose salaries are paid ("2026-11"); nil = none marked yet.
type PaidThrough struct {
	Month *string `json:"month"`
}

type querier interface {
	QueryRow(ctx context.Context, sql string, args ...any) pgx.Row
}

func paidThrough(ctx context.Context, q querier) (*string, error) {
	var raw []byte
	err := q.QueryRow(ctx, `SELECT value FROM app_settings WHERE key = $1`, paidKey).Scan(&raw)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	var p PaidThrough
	if err := json.Unmarshal(raw, &p); err != nil {
		return nil, fmt.Errorf("%s setting: %w", paidKey, err)
	}
	return p.Month, nil
}

// visibleFrom: the first moment the worker app may show — the start of the month after the paid one (factory
// time). Zero when no month is paid.
func (s *Service) visibleFrom(ctx context.Context) (time.Time, error) {
	m, err := paidThrough(ctx, s.pool)
	if err != nil || m == nil {
		return time.Time{}, err
	}
	t, err := time.ParseInLocation(monthLayout, *m, factorytime.Location())
	if err != nil {
		return time.Time{}, fmt.Errorf("%s setting: %w", paidKey, err)
	}
	return t.AddDate(0, 1, 0), nil
}

// PaidThrough — GET /workers/paid-through.
func (s *Service) PaidThrough(ctx context.Context) (*PaidThrough, error) {
	m, err := paidThrough(ctx, s.pool)
	if err != nil {
		return nil, err
	}
	return &PaidThrough{Month: m}, nil
}

// SetPaidThrough — PUT /workers/paid-through {month}: mark salaries paid through a month that has ended, move the
// mark back (a month pressed by mistake), or clear it (null). tx + audit.
func (s *Service) SetPaidThrough(ctx context.Context, month *string, now time.Time, userID uuid.UUID, role, ip string) (*PaidThrough, error) {
	if month != nil {
		t, err := time.ParseInLocation(monthLayout, *month, factorytime.Location())
		if err != nil {
			return nil, fmt.Errorf("%w: month must be YYYY-MM", ErrInvalidInput)
		}
		today := factorytime.StartOfDay(now)
		thisMonth := time.Date(today.Year(), today.Month(), 1, 0, 0, 0, 0, today.Location())
		if !t.Before(thisMonth) {
			return nil, fmt.Errorf("%w: only a month that has ended can be marked paid", ErrInvalidInput)
		}
		m := t.Format(monthLayout)
		month = &m
	}
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)
	before, err := paidThrough(ctx, tx)
	if err != nil {
		return nil, err
	}
	after := PaidThrough{Month: month}
	if month == nil {
		_, err = tx.Exec(ctx, `DELETE FROM app_settings WHERE key = $1`, paidKey)
	} else {
		val, _ := json.Marshal(after)
		_, err = tx.Exec(ctx, `
			INSERT INTO app_settings (key, value, updated_at, updated_by) VALUES ($1, $2, NOW(), $3)
			ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW(), updated_by = EXCLUDED.updated_by`,
			paidKey, val, userID)
	}
	if err != nil {
		return nil, err
	}
	if err := audit.Write(ctx, tx, audit.Entry{
		ActorID: userID.String(), ActorRole: role, EntityType: "app_setting", EntityID: paidKey,
		Action: audit.ActionUpdate, Before: PaidThrough{Month: before}, After: after, IP: ip,
	}); err != nil {
		return nil, err
	}
	return &after, tx.Commit(ctx)
}
