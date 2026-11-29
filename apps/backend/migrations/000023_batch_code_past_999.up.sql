-- Batch numbers past 999 in a year. LPAD(x, 3) also CUTS longer text: batch 1000 became "B-2026-100" — the
-- code of batch 100 — so from the 1000th batch of a year every new batch failed (unique batch_code).
-- Now numbers keep at least 3 digits and grow past them: B-2026-999, B-2026-1000.
CREATE OR REPLACE FUNCTION next_batch_code()
RETURNS TEXT AS $$
DECLARE
  yr  INT := EXTRACT(YEAR FROM NOW())::INT;
  num INT;
BEGIN
  INSERT INTO batch_code_counters (year, last_number)
  VALUES (yr, 1)
  ON CONFLICT (year)
  DO UPDATE SET last_number = batch_code_counters.last_number + 1
  RETURNING last_number INTO num;

  RETURN 'B-' || yr || '-' || LPAD(num::TEXT, GREATEST(3, LENGTH(num::TEXT)), '0');
END;
$$ LANGUAGE plpgsql;
