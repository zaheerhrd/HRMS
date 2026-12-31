-- ============================================================================
-- MIGRATION SCRIPT: FIX PAYROLL DUPLICATE ENTRIES & ATTENDANCE INTEGRITY
-- Target Tables: draft_payroll_batches, draft_payroll_employee_results,
--                draft_payroll_component_results, payroll_employee_results,
--                payroll_settings
-- ============================================================================

-- 1. PURGE DUPLICATE DRAFT RECORDS (Keep only the latest batch and result per period & employee)
BEGIN;

-- Step 1A: Identify and delete duplicate draft_payroll_employee_results
-- keeping only the latest calculated_at / id for each (payroll_period_id, employee_id)
WITH ranked_draft_results AS (
  SELECT id,
         ROW_NUMBER() OVER (
           PARTITION BY payroll_period_id, employee_id 
           ORDER BY calculated_at DESC, id DESC
         ) as rn
  FROM draft_payroll_employee_results
)
DELETE FROM draft_payroll_component_results
WHERE draft_employee_result_id IN (
  SELECT id FROM ranked_draft_results WHERE rn > 1
);

WITH ranked_draft_results AS (
  SELECT id,
         ROW_NUMBER() OVER (
           PARTITION BY payroll_period_id, employee_id 
           ORDER BY calculated_at DESC, id DESC
         ) as rn
  FROM draft_payroll_employee_results
)
DELETE FROM draft_payroll_employee_results
WHERE id IN (
  SELECT id FROM ranked_draft_results WHERE rn > 1
);

-- Step 1B: Clean up obsolete/abandoned unposted draft batches that have no employee results
DELETE FROM draft_payroll_batches
WHERE status <> 'POSTED'
  AND id NOT IN (
    SELECT DISTINCT draft_batch_id 
    FROM draft_payroll_employee_results 
    WHERE draft_batch_id IS NOT NULL
  );

-- Step 1C: Clean up duplicates in official payroll_employee_results if any exist
WITH ranked_official_results AS (
  SELECT id,
         ROW_NUMBER() OVER (
           PARTITION BY payroll_period_id, employee_id 
           ORDER BY calculated_at DESC, id DESC
         ) as rn
  FROM payroll_employee_results
)
DELETE FROM payroll_component_results
WHERE payroll_employee_result_id IN (
  SELECT id FROM ranked_official_results WHERE rn > 1
);

WITH ranked_official_results AS (
  SELECT id,
         ROW_NUMBER() OVER (
           PARTITION BY payroll_period_id, employee_id 
           ORDER BY calculated_at DESC, id DESC
         ) as rn
  FROM payroll_employee_results
)
DELETE FROM payroll_employee_results
WHERE id IN (
  SELECT id FROM ranked_official_results WHERE rn > 1
);

-- 2. ADD COMPOSITE CONSTRAINTS & UNIQUE INDEXES
-- Enforce database-level idempotency: An employee can NEVER have more than 1 draft result per period
CREATE UNIQUE INDEX IF NOT EXISTS uq_draft_emp_period_result 
ON draft_payroll_employee_results (payroll_period_id, employee_id);

CREATE UNIQUE INDEX IF NOT EXISTS uq_draft_emp_result 
ON draft_payroll_employee_results (draft_batch_id, employee_id);

CREATE UNIQUE INDEX IF NOT EXISTS uq_payroll_emp_period_result 
ON payroll_employee_results (payroll_period_id, employee_id);

-- 3. EXTEND PAYROLL_SETTINGS WITH ATTENDANCE POLICY
ALTER TABLE payroll_settings 
ADD COLUMN IF NOT EXISTS missing_attendance_policy VARCHAR(50) NOT NULL DEFAULT 'ASSUME_PRESENT_WITH_WARNING';

COMMIT;
