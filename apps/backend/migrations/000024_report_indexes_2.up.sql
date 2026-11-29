-- Reports over a long range (load test: 3 years, ~100k mats). "Never reworked" looked up rework_logs per packed
-- mat with only a partial (open-rework) index → a full scan per mat: the overview took 2 s for a year and grew
-- with mats × reworks. Stitched/packed date ranges scanned every mat.
CREATE INDEX IF NOT EXISTS idx_rework_logs_unit ON rework_logs (unit_id);
CREATE INDEX IF NOT EXISTS idx_units_packed_at ON batch_units (packed_at) WHERE packed_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_units_stitched_at ON batch_units (stitched_at) WHERE stitched_at IS NOT NULL;
