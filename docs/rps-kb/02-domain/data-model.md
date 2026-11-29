# Data Model & Migrations

Migrations live in `apps/backend/migrations/`, applied with golang-migrate. **Run from the repo root**:
```bash
cd ~/Development/rps && set -a; source .env; set +a
migrate -path apps/backend/migrations -database "$DATABASE_URL" up      # or: version | force N | down 1
```

## Enum types (exact names — needed in migrations)
| Type | Values |
|---|---|
| `batch_phase` | cutting, stitching, packing, completed |
| `batch_status` | pending, in_progress, completed, cancelled, **awaiting_assignment** (added 006) |
| `worker_station` | cutter, stitcher, packer |
| `unit_status` | pending, packed, defective, dispatched, **rework** (added 012), **spare** (added 017) |
| `batch_event_kind` | created, cut_started, cut_completed, short_resolved, assigned, stitching_started, stitching_completed, packing_started, completed, cancelled, edited, claim_released (016; the last three written from U3), **scan_undone** (019) |

Postgres cannot drop an enum value; `ALTER TYPE … ADD VALUE IF NOT EXISTS` must not be used by a statement in the same transaction.

## Tables by migration

### 001 — users, audit_log
- `users(id uuid, email citext unique, password_hash, role owner|supervisor, …)`; `trigger_set_updated_at()`.
- `audit_log(id, actor_id, actor_role, entity_type, entity_id, action, before jsonb, after jsonb, ip, created_at)`.

### 002 — reference + batches + units
- `car_brands(id serial, name)`; `car_models(id serial, brand_id, name, size_class small|medium|large, pieces_per_set, piece_groups jsonb)` — `piece_groups` obsolete (whole-mat stitching), safe to drop later.
- `raw_materials(id uuid, roll_code unique, color, total_meters, remaining_meters, is_active, …)` — **renamed `material_lots` in 015**; rolls only; Slice C generalizes to `materials`.
- `batch_code_counters(year int PK, last_number int)` + `next_batch_code()` → `B-YYYY-NNN` (at least 3 digits, grows past 999 — migration 023; before it, LPAD cut batch 1000 to `100`).
- `batches(id uuid, batch_code unique, car_model_id, roll_id nullable, quantity, current_phase batch_phase default 'cutting', status batch_status default 'pending', notes, rework_count int, created_by → users, version int, created_at, updated_at, stickers_printed_at timestamptz [006])`.
- `batch_units(id uuid, batch_id, unit_code unique 'B-YYYY-NNN-NNN', unit_number, status default 'pending', packed_by → workers, packed_at, created_at, stitched_by → workers [005], stitched_at [005])`. **Inserted at batch creation** (Hard Rule 18) via `generate_series`.

### 003 — workers
- `workers(id uuid, name, phone, station worker_station, pin_hash bcrypt, enroll_code_hash unique (SHA-256 of the one-time enrollment code) + enroll_expires_at + enroll_tries, session_no (one phone per worker — D44), push_token + push_lang (en|hi) + push_token_at (the signed-in phone's notification address — N1, D47), is_active, created_by → users NOT NULL, last_login_at, …)`, `idx_workers_active`.

### 004 — phase_logs
- `phase_logs(id uuid, batch_id, phase batch_phase, worker_id, started_at default now(), completed_at nullable, quantity_completed nullable, notes)`.
- Original `idx_phase_logs_open UNIQUE(batch_id, phase) WHERE completed_at IS NULL` — **replaced in 005**.

### 005 — multi_worker_phases
- `batch_units` + `stitched_by`, `stitched_at`.
- Drop `idx_phase_logs_open`. New:
  - `idx_phase_logs_open_cutting UNIQUE(batch_id, phase) WHERE completed_at IS NULL AND phase='cutting'` → cutting stays one-worker.
  - `idx_phase_logs_open_per_worker UNIQUE(batch_id, phase, worker_id) WHERE completed_at IS NULL` → at most one open log per worker per batch+phase.
- `piece_rates(station worker_station PK, rate_per_piece numeric(10,2), updated_at)` seeded cutter 0 / stitcher 100 / packer 0.

### 006 — assignment_gate
- `ALTER TYPE batch_status ADD VALUE 'awaiting_assignment'`.
- `batch_assignments(batch_id → batches ON DELETE CASCADE, phase batch_phase, worker_id → workers, assigned_by → users, created_at, PK(batch_id, phase, worker_id))` + `idx_assignments_worker(worker_id, phase)`.
- `batches.stickers_printed_at`.

### 007 — assignment_quotas
- `batch_assignments.target_qty int CHECK (> 0)`, nullable (NULL = uncapped).

### 008 — car_model_barcode
- `ALTER TABLE car_models ADD COLUMN barcode TEXT UNIQUE;` (flat items carry barcode directly).

### 009 — product_lines
- `product_lines(id serial PK, code text unique, name text, is_active boolean default true)` seeded with `REX-R` (Rexine R), `REX-87` (Rexine 87), `PVC-18` (PVC mat 1.8 mm), `PVC-21` (PVC mat 2.1 mm).
- `ALTER TABLE car_models ADD COLUMN product_line_id INT REFERENCES product_lines(id);`
- `CREATE UNIQUE INDEX uq_car_models_item ON car_models (brand_id, lower(name), size_class, product_line_id);` (one flat item = brand + model + size + line).

### 010 — car_models_active_barcode_seq
- `ALTER TABLE car_models ADD COLUMN is_active BOOLEAN NOT NULL DEFAULT true;`
- `CREATE SEQUENCE car_barcode_seq START 10000001;` (generates scanner-safe 12-digit barcodes: 386 prefix + 8-digit sequence + Luhn check digit).

### 011 — short_cut
- `ALTER TABLE batches ADD COLUMN cut_qty INT NOT NULL DEFAULT 0;` (cumulative pieces reported cut by cutter).
- `ALTER TABLE batches ADD COLUMN parent_batch_id UUID REFERENCES batches(id);` (set on remainder batch created by short-cut split).
- `ALTER TABLE batches ADD COLUMN short_reason TEXT;` (reason notes recorded on short-cut reduction).
- Backfill: `UPDATE batches SET cut_qty = quantity WHERE current_phase <> 'cutting';`

### 012 — rework
- `ALTER TYPE unit_status ADD VALUE IF NOT EXISTS 'rework';`
- `rework_logs`:
  - `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
  - `unit_id UUID NOT NULL REFERENCES batch_units(id) ON DELETE CASCADE`
  - `batch_id UUID NOT NULL REFERENCES batches(id) ON DELETE CASCADE`
  - `round INT NOT NULL` (1-indexed counter per unit)
  - `reasons TEXT[] NOT NULL` (`stitching_fault`, `stain`, `cutting_fault`, `material_defect`, `other`)
  - `note TEXT`
  - `route TEXT NOT NULL CHECK (route IN ('stitcher', 'admin'))`
  - `flagged_by UUID NOT NULL REFERENCES workers(id)` (packer)
  - `flagged_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`
  - `decision TEXT CHECK (decision IN ('to_stitcher', 'recut', 'write_off'))` (set by admin)
  - `decided_by UUID REFERENCES users(id)`
  - `decided_at TIMESTAMPTZ`
  - `fixed_by UUID REFERENCES workers(id)` (stitcher)
  - `fixed_at TIMESTAMPTZ`
- `CREATE UNIQUE INDEX uq_rework_open ON rework_logs(unit_id) WHERE fixed_at IS NULL AND (decision IS NULL OR decision = 'to_stitcher');`
- `rework_photos`:
  - `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
  - `rework_id UUID NOT NULL REFERENCES rework_logs(id) ON DELETE CASCADE`
  - `path TEXT NOT NULL` (filename in `$UPLOAD_DIR/rework/`)
  - `created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`

### 013 — car_models_drop_name_unique
- `ALTER TABLE car_models DROP CONSTRAINT IF EXISTS car_models_brand_id_name_key;`
  Allows multiple product lines per car model name (superseded by `uq_car_models_item` from migration 009: `brand_id, lower(name), size_class, product_line_id`).

### 014 — report_indexes (U0 / audit P2)
- `idx_units_stitched_by (stitched_by, stitched_at) WHERE stitched_by IS NOT NULL`, `idx_units_packed_by (packed_by, packed_at) WHERE packed_by IS NOT NULL` — per-worker attribution (quota checks, worker pages, reports).
- `idx_rework_batch (batch_id)`, `idx_rework_flagged_at (flagged_at DESC)` — rework per batch / by date.
- `idx_batches_parent (parent_batch_id) WHERE parent_batch_id IS NOT NULL` — related (split / re-cut) batches.
- Indexes only, no data change. Slice C1 takes 015.

### 015 — materials (Slice C1a) — full design in `materials.md`
- Enums `material_unit` (m, sqm, pcs, spool, kg), `movement_kind` (receive, consume, adjust, waste, return).
- `material_types(id, code unique, name, unit, has_variants, min_level, sort, is_active)` — seeded REX-R, REX-87, PVC-18, PVC-21 (m, with variants).
- `material_variants(id, material_type_id, name, specs jsonb, is_active)` — specs that change consumption (roll width), never colour. `UNIQUE(id, material_type_id)` backs composite FKs.
- **`raw_materials` renamed `material_lots`**: `roll_code→lot_code`, `total_meters→qty_received`, `remaining_meters→qty_remaining` (numeric 12,3), + `material_type_id NOT NULL`, `variant_id`, `unit_cost`, `supplier`, `note`; `color` stays (colour is per lot). `batches.roll_id` unchanged (FK follows the rename).
- `material_movements(id, lot_id NULL=shortfall, material_type_id, variant_id, kind, qty signed, batch_id, phase_log_id, reason, actor_user_id, actor_worker_id, created_at)` + sign / shortfall CHECKs. Backfilled opening balance per lot.
- `consumption_groups(id, name, sort, is_active, default_for_size car_size unique)` seeded Small/Medium/Large; `car_models.consumption_group_id NOT NULL` (backfilled from size; BEFORE INSERT trigger fills it from `default_for_size`).
- `recipes(product_line_id × consumption_group_id unique)`, `recipe_lines(recipe_id, material_type_id, variant_id NULL=any, qty_per_mat > 0)`, `car_material_overrides(car_model_id, material_type_id, variant_id NULL=any, qty_per_mat ≥ 0)` — unique on `COALESCE(variant_id,0)`.
- `batch_material_plan(batch_id, phase_log_id, material_type_id, variant_id, source, qty_per_mat, mats, planned_qty, note)`; `uq_plan_completion_type (phase_log_id, material_type_id)` — one row per type per cutting completion.
- Down refuses once 015-era data exists (see `materials.md`).

### 016 — batch_events + app_settings (R1)
- `batch_events(id bigserial, batch_id → batches ON DELETE CASCADE, at, kind batch_event_kind, from_phase, to_phase, from_status, to_status, actor_user_id, actor_worker_id, data jsonb)`; indexes `(batch_id, at)`, `(kind, at)`. One row per transition, written in the same tx (`internal/batch/events.go`). See `batch-lifecycle.md` → Batch events.
- `app_settings(key pk, value jsonb, updated_at, updated_by)`; seeded `stuck_hours` = `{cutting:24, awaiting_assignment:24, stitching:48, packing:48}`.
- `backfill_batch_events()` rebuilds history for batches with **no** events (idempotent; `data.backfill = true`); run by the migration and at the end of `seeds/02-demo.sql`.

### 017 — spare_units (U3)
- `ALTER TYPE unit_status ADD VALUE IF NOT EXISTS 'spare'` — cut / stitched mats of a cancelled batch (D35). Down turns spares into `defective`.

### 018 — spare_reuse (U3)
- `batch_units.reused_from UUID → batches ON DELETE SET NULL` (the cancelled batch a reused spare came from) and
  `batch_units.prestitched BOOLEAN NOT NULL DEFAULT false` (it was already stitched when it moved; excluded from
  per-batch stitcher counts and stitching quotas, D36).

### 019 — scan_undone (U3)
- `ALTER TYPE batch_event_kind ADD VALUE IF NOT EXISTS 'scan_undone'` (D38). Down deletes those rows.

### 021 — worker_push (N1)
`workers.push_token TEXT` (Firebase Cloud Messaging token of the worker's signed-in phone, NULL = none),
`push_lang TEXT NOT NULL DEFAULT 'en' CHECK (en|hi)` (the language the server writes the notification in),
`push_token_at`. Set by `PUT /worker/me/push-token`; cleared on sign-out, on the next sign-in (the old phone stops
getting notifications) and when Firebase reports the token dead.

## Key invariants
- One open cutting log per batch; many open stitching/packing logs (one per joined worker).
- `phase_logs.quantity_completed` for stitching/packing = that worker's scan count, set when the phase auto-completes.
- Every unit's `stitched_by`/`packed_by` is set by the scan that completed it — the per-mat truth and the wage record.
- Quotas, when present on a phase, must sum to `batches.quantity` (stitching: minus `prestitched` units, U3).
- Cut units are always the lowest unit numbers (`unit_number ≤ cut_qty`): short cuts delete from the top, edits add /
  remove at the top, reused spares take numbers 1..k (U3).
- Short-cut policy: cutter reports cut count `N < Q`. Batch enters `awaiting_assignment` with short-cut banner. Admin chooses:
  1. `split`: batch quantity reduced to `N`, remainder batch `(Q - N)` created with `parent_batch_id`.
  2. `reduce`: batch quantity reduced to `N`, un-cut units marked cancelled, reason logged in `short_reason`.
  3. `recut`: cutter re-assigned to cut remaining `(Q - N)` pieces.
- Rework & completion policy (Slice B):
  - A batch at packing advances to `completed` if and only if all units are either `packed`, `defective`, or `dispatched`.
  - Units in `rework` or `pending` block batch completion.
  - Round 1 routing: stitching fault/stain/other → original stitcher (`bu.stitched_by`); cutting fault / material defect → admin.
  - Round 2+ routing: always escalates to admin.
  - Admin `recut` decision writes off the defective unit and spawns a new 1-mat batch.

## Report indexes (024)
`idx_rework_logs_unit(unit_id)` ("never reworked" per packed mat — without it the 1-year overview took 2 s on a
3-year load test), `idx_units_packed_at` / `idx_units_stitched_at` (partial, date ranges). After: 0.29 s / year, 16 ms / month.

## Reset (dev)
```bash
docker exec -it rps_postgres psql -U rps_dev -d rps -c "
TRUNCATE phase_logs, batch_units, batches, audit_log, batch_assignments, rework_logs, rework_photos RESTART IDENTITY CASCADE;
DELETE FROM batch_code_counters;
DELETE FROM workers WHERE name LIKE 'PM %' OR name LIKE 'Postman%';"
```
Workers, users, car models, rolls survive. Run `scripts/seed-dev.sh rps --force` (or `seeds/02-demo.sql` followed by `./scripts/seed-uploads.sh`) to re-seed realistic multi-phase demo data.

