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

  RETURN 'B-' || yr || '-' || LPAD(num::TEXT, 3, '0');
END;
$$ LANGUAGE plpgsql;
