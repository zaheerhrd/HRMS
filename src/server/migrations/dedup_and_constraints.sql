-- Deduplicate attendance_punches
DELETE FROM attendance_punches
WHERE id IN (
  SELECT id FROM (
    SELECT id, ROW_NUMBER() OVER (
      PARTITION BY employee_id, punch_time, punch_source 
      ORDER BY created_at ASC, id ASC
    ) as rn
    FROM attendance_punches
  ) t
  WHERE t.rn > 1
);

-- Add unique constraint to attendance_punches
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'uq_attendance_punches_emp_time_src'
  ) THEN
    ALTER TABLE attendance_punches 
    ADD CONSTRAINT uq_attendance_punches_emp_time_src 
    UNIQUE (employee_id, punch_time, punch_source);
  END IF;
END $$;

-- Deduplicate device_unmatched_punches
DELETE FROM device_unmatched_punches
WHERE id IN (
  SELECT id FROM (
    SELECT id, ROW_NUMBER() OVER (
      PARTITION BY raw_employee_ref, punch_time, punch_source 
      ORDER BY created_at ASC, id ASC
    ) as rn
    FROM device_unmatched_punches
  ) t
  WHERE t.rn > 1
);

-- Add unique constraint/index to device_unmatched_punches
CREATE UNIQUE INDEX IF NOT EXISTS uq_device_unmatched_punches_ref_time_src 
ON device_unmatched_punches (raw_employee_ref, punch_time, punch_source);
