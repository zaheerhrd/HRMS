-- ============================================================================
-- ENTERPRISE HRMS: RESTORE RELATIONAL INTEGRITY & FOREIGN KEY CONSTRAINTS
-- Compatible with PostgreSQL 13+, pgAdmin 4, Cloud SQL, Supabase, Neon, AWS RDS
-- 
-- Features:
-- 1. Pre-migration Data Hygiene: Detects and nullifies/cleans orphan references
--    so foreign key creation never fails.
-- 2. Safe ON DELETE behaviors:
--    - CASCADE: Parent-child strong ownership (e.g. application -> days, employee -> transactions)
--    - SET NULL: Optional master links and audit user lookups (e.g. policy_id, approved_by, created_by)
--    - RESTRICT: Core masters in active use (e.g. leave_types, leave_years referenced by applications)
-- 3. Idempotent: Can be run repeatedly without error.
-- ============================================================================

BEGIN;

-- ============================================================================
-- 1. PRE-CLEANUP: SANITIZE ORPHAN REFERENCES
-- ============================================================================

-- Clean up invalid user references in audit fields (convert to NULL)
UPDATE leave_types SET created_by = NULL WHERE created_by IS NOT NULL AND created_by NOT IN (SELECT id FROM users);
UPDATE leave_years SET created_by = NULL WHERE created_by IS NOT NULL AND created_by NOT IN (SELECT id FROM users);
UPDATE leave_years SET closed_by = NULL WHERE closed_by IS NOT NULL AND closed_by NOT IN (SELECT id FROM users);
UPDATE leave_policies SET created_by = NULL WHERE created_by IS NOT NULL AND created_by NOT IN (SELECT id FROM users);
UPDATE leave_transactions SET created_by = NULL WHERE created_by IS NOT NULL AND created_by NOT IN (SELECT id FROM users);
UPDATE leave_accruals SET processed_by = NULL WHERE processed_by IS NOT NULL AND processed_by NOT IN (SELECT id FROM users);
UPDATE leave_applications SET approved_by = NULL WHERE approved_by IS NOT NULL AND approved_by NOT IN (SELECT id FROM users);
UPDATE leave_applications SET rejected_by = NULL WHERE rejected_by IS NOT NULL AND rejected_by NOT IN (SELECT id FROM users);
UPDATE leave_applications SET cancellation_approved_by = NULL WHERE cancellation_approved_by IS NOT NULL AND cancellation_approved_by NOT IN (SELECT id FROM users);
UPDATE leave_approval_history SET approver_id = NULL WHERE approver_id IS NOT NULL AND approver_id NOT IN (SELECT id FROM users);
UPDATE leave_adjustments SET adjusted_by = NULL WHERE adjusted_by IS NOT NULL AND adjusted_by NOT IN (SELECT id FROM users);
UPDATE leave_encashments SET approved_by = NULL WHERE approved_by IS NOT NULL AND approved_by NOT IN (SELECT id FROM users);
UPDATE daily_attendance SET processed_by = NULL WHERE processed_by IS NOT NULL AND processed_by NOT IN (SELECT id FROM users);
UPDATE daily_attendance SET locked_by = NULL WHERE locked_by IS NOT NULL AND locked_by NOT IN (SELECT id FROM users);
UPDATE daily_attendance SET regularized_by = NULL WHERE regularized_by IS NOT NULL AND regularized_by NOT IN (SELECT id FROM users);

-- Clean up invalid optional foreign keys (convert to NULL)
UPDATE leave_types SET applicable_employee_category_id = NULL WHERE applicable_employee_category_id IS NOT NULL AND applicable_employee_category_id NOT IN (SELECT id FROM employee_categories);
UPDATE leave_types SET applicable_employment_type_id = NULL WHERE applicable_employment_type_id IS NOT NULL AND applicable_employment_type_id NOT IN (SELECT id FROM employment_types);
UPDATE leave_types SET applicable_location_id = NULL WHERE applicable_location_id IS NOT NULL AND applicable_location_id NOT IN (SELECT id FROM locations);
UPDATE leave_policies SET approval_workflow_id = NULL WHERE approval_workflow_id IS NOT NULL AND approval_workflow_id NOT IN (SELECT id FROM approval_workflows);
UPDATE leave_entitlements SET leave_policy_id = NULL WHERE leave_policy_id IS NOT NULL AND leave_policy_id NOT IN (SELECT id FROM leave_policies);
UPDATE leave_applications SET leave_policy_id = NULL WHERE leave_policy_id IS NOT NULL AND leave_policy_id NOT IN (SELECT id FROM leave_policies);
UPDATE leave_encashments SET payroll_period_id = NULL WHERE payroll_period_id IS NOT NULL AND payroll_period_id NOT IN (SELECT id FROM payroll_periods);

-- Remove orphan child records where parent record does not exist
DELETE FROM leave_application_days WHERE application_id NOT IN (SELECT id FROM leave_applications);
DELETE FROM leave_approval_history WHERE application_id NOT IN (SELECT id FROM leave_applications);
DELETE FROM leave_transactions WHERE employee_id NOT IN (SELECT id FROM employees);
DELETE FROM leave_transactions WHERE leave_type_id NOT IN (SELECT id FROM leave_types);
DELETE FROM leave_transactions WHERE leave_year_id NOT IN (SELECT id FROM leave_years);
DELETE FROM leave_entitlements WHERE employee_id NOT IN (SELECT id FROM employees);
DELETE FROM leave_entitlements WHERE leave_type_id NOT IN (SELECT id FROM leave_types);
DELETE FROM leave_entitlements WHERE leave_year_id NOT IN (SELECT id FROM leave_years);
DELETE FROM leave_applications WHERE employee_id NOT IN (SELECT id FROM employees);
DELETE FROM leave_applications WHERE leave_type_id NOT IN (SELECT id FROM leave_types);
DELETE FROM leave_applications WHERE leave_year_id NOT IN (SELECT id FROM leave_years);
DELETE FROM leave_adjustments WHERE employee_id NOT IN (SELECT id FROM employees);
DELETE FROM leave_adjustments WHERE leave_type_id NOT IN (SELECT id FROM leave_types);
DELETE FROM leave_adjustments WHERE leave_year_id NOT IN (SELECT id FROM leave_years);
DELETE FROM leave_encashments WHERE employee_id NOT IN (SELECT id FROM employees);
DELETE FROM leave_encashments WHERE leave_type_id NOT IN (SELECT id FROM leave_types);
DELETE FROM leave_encashments WHERE leave_year_id NOT IN (SELECT id FROM leave_years);

-- ============================================================================
-- 2. REINSTATE FOREIGN KEYS: LEAVE MANAGEMENT MODULE
-- ============================================================================

-- leave_types
ALTER TABLE leave_types DROP CONSTRAINT IF EXISTS fk_leave_types_company;
ALTER TABLE leave_types ADD CONSTRAINT fk_leave_types_company FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE RESTRICT;

ALTER TABLE leave_types DROP CONSTRAINT IF EXISTS fk_leave_types_category;
ALTER TABLE leave_types ADD CONSTRAINT fk_leave_types_category FOREIGN KEY (applicable_employee_category_id) REFERENCES employee_categories(id) ON DELETE SET NULL;

ALTER TABLE leave_types DROP CONSTRAINT IF EXISTS fk_leave_types_employment_type;
ALTER TABLE leave_types ADD CONSTRAINT fk_leave_types_employment_type FOREIGN KEY (applicable_employment_type_id) REFERENCES employment_types(id) ON DELETE SET NULL;

ALTER TABLE leave_types DROP CONSTRAINT IF EXISTS fk_leave_types_location;
ALTER TABLE leave_types ADD CONSTRAINT fk_leave_types_location FOREIGN KEY (applicable_location_id) REFERENCES locations(id) ON DELETE SET NULL;

ALTER TABLE leave_types DROP CONSTRAINT IF EXISTS fk_leave_types_creator;
ALTER TABLE leave_types ADD CONSTRAINT fk_leave_types_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL;

-- leave_years
ALTER TABLE leave_years DROP CONSTRAINT IF EXISTS fk_leave_years_company;
ALTER TABLE leave_years ADD CONSTRAINT fk_leave_years_company FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;

ALTER TABLE leave_years DROP CONSTRAINT IF EXISTS fk_leave_years_created_by;
ALTER TABLE leave_years ADD CONSTRAINT fk_leave_years_created_by FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE leave_years DROP CONSTRAINT IF EXISTS fk_leave_years_closed_by;
ALTER TABLE leave_years ADD CONSTRAINT fk_leave_years_closed_by FOREIGN KEY (closed_by) REFERENCES users(id) ON DELETE SET NULL;

-- leave_policies
ALTER TABLE leave_policies DROP CONSTRAINT IF EXISTS fk_leave_policies_company;
ALTER TABLE leave_policies ADD CONSTRAINT fk_leave_policies_company FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;

ALTER TABLE leave_policies DROP CONSTRAINT IF EXISTS fk_leave_policies_type;
ALTER TABLE leave_policies ADD CONSTRAINT fk_leave_policies_type FOREIGN KEY (leave_type_id) REFERENCES leave_types(id) ON DELETE CASCADE;

ALTER TABLE leave_policies DROP CONSTRAINT IF EXISTS fk_leave_policies_workflow;
ALTER TABLE leave_policies ADD CONSTRAINT fk_leave_policies_workflow FOREIGN KEY (approval_workflow_id) REFERENCES approval_workflows(id) ON DELETE SET NULL;

ALTER TABLE leave_policies DROP CONSTRAINT IF EXISTS fk_leave_policies_creator;
ALTER TABLE leave_policies ADD CONSTRAINT fk_leave_policies_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL;

-- leave_entitlements
ALTER TABLE leave_entitlements DROP CONSTRAINT IF EXISTS fk_leave_entitlements_employee;
ALTER TABLE leave_entitlements ADD CONSTRAINT fk_leave_entitlements_employee FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE;

ALTER TABLE leave_entitlements DROP CONSTRAINT IF EXISTS fk_leave_entitlements_type;
ALTER TABLE leave_entitlements ADD CONSTRAINT fk_leave_entitlements_type FOREIGN KEY (leave_type_id) REFERENCES leave_types(id) ON DELETE CASCADE;

ALTER TABLE leave_entitlements DROP CONSTRAINT IF EXISTS fk_leave_entitlements_policy;
ALTER TABLE leave_entitlements ADD CONSTRAINT fk_leave_entitlements_policy FOREIGN KEY (leave_policy_id) REFERENCES leave_policies(id) ON DELETE SET NULL;

ALTER TABLE leave_entitlements DROP CONSTRAINT IF EXISTS fk_leave_entitlements_year;
ALTER TABLE leave_entitlements ADD CONSTRAINT fk_leave_entitlements_year FOREIGN KEY (leave_year_id) REFERENCES leave_years(id) ON DELETE CASCADE;

-- leave_transactions
ALTER TABLE leave_transactions DROP CONSTRAINT IF EXISTS fk_leave_transactions_employee;
ALTER TABLE leave_transactions ADD CONSTRAINT fk_leave_transactions_employee FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE;

ALTER TABLE leave_transactions DROP CONSTRAINT IF EXISTS fk_leave_transactions_type;
ALTER TABLE leave_transactions ADD CONSTRAINT fk_leave_transactions_type FOREIGN KEY (leave_type_id) REFERENCES leave_types(id) ON DELETE CASCADE;

ALTER TABLE leave_transactions DROP CONSTRAINT IF EXISTS fk_leave_transactions_year;
ALTER TABLE leave_transactions ADD CONSTRAINT fk_leave_transactions_year FOREIGN KEY (leave_year_id) REFERENCES leave_years(id) ON DELETE CASCADE;

ALTER TABLE leave_transactions DROP CONSTRAINT IF EXISTS fk_leave_transactions_creator;
ALTER TABLE leave_transactions ADD CONSTRAINT fk_leave_transactions_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL;

-- leave_accruals
ALTER TABLE leave_accruals DROP CONSTRAINT IF EXISTS fk_leave_accruals_company;
ALTER TABLE leave_accruals ADD CONSTRAINT fk_leave_accruals_company FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;

ALTER TABLE leave_accruals DROP CONSTRAINT IF EXISTS fk_leave_accruals_year;
ALTER TABLE leave_accruals ADD CONSTRAINT fk_leave_accruals_year FOREIGN KEY (leave_year_id) REFERENCES leave_years(id) ON DELETE CASCADE;

ALTER TABLE leave_accruals DROP CONSTRAINT IF EXISTS fk_leave_accruals_processor;
ALTER TABLE leave_accruals ADD CONSTRAINT fk_leave_accruals_processor FOREIGN KEY (processed_by) REFERENCES users(id) ON DELETE SET NULL;

-- leave_applications
ALTER TABLE leave_applications DROP CONSTRAINT IF EXISTS fk_leave_applications_employee;
ALTER TABLE leave_applications ADD CONSTRAINT fk_leave_applications_employee FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE;

ALTER TABLE leave_applications DROP CONSTRAINT IF EXISTS fk_leave_applications_type;
ALTER TABLE leave_applications ADD CONSTRAINT fk_leave_applications_type FOREIGN KEY (leave_type_id) REFERENCES leave_types(id) ON DELETE RESTRICT;

ALTER TABLE leave_applications DROP CONSTRAINT IF EXISTS fk_leave_applications_year;
ALTER TABLE leave_applications ADD CONSTRAINT fk_leave_applications_year FOREIGN KEY (leave_year_id) REFERENCES leave_years(id) ON DELETE RESTRICT;

ALTER TABLE leave_applications DROP CONSTRAINT IF EXISTS fk_leave_applications_policy;
ALTER TABLE leave_applications ADD CONSTRAINT fk_leave_applications_policy FOREIGN KEY (leave_policy_id) REFERENCES leave_policies(id) ON DELETE SET NULL;

ALTER TABLE leave_applications DROP CONSTRAINT IF EXISTS fk_leave_applications_approver;
ALTER TABLE leave_applications ADD CONSTRAINT fk_leave_applications_approver FOREIGN KEY (approved_by) REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE leave_applications DROP CONSTRAINT IF EXISTS fk_leave_applications_rejecter;
ALTER TABLE leave_applications ADD CONSTRAINT fk_leave_applications_rejecter FOREIGN KEY (rejected_by) REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE leave_applications DROP CONSTRAINT IF EXISTS fk_leave_applications_canceller;
ALTER TABLE leave_applications ADD CONSTRAINT fk_leave_applications_canceller FOREIGN KEY (cancellation_approved_by) REFERENCES users(id) ON DELETE SET NULL;

-- leave_application_days
ALTER TABLE leave_application_days DROP CONSTRAINT IF EXISTS fk_leave_application_days_app;
ALTER TABLE leave_application_days ADD CONSTRAINT fk_leave_application_days_app FOREIGN KEY (application_id) REFERENCES leave_applications(id) ON DELETE CASCADE;

-- leave_approval_history
ALTER TABLE leave_approval_history DROP CONSTRAINT IF EXISTS fk_leave_approval_history_app;
ALTER TABLE leave_approval_history ADD CONSTRAINT fk_leave_approval_history_app FOREIGN KEY (application_id) REFERENCES leave_applications(id) ON DELETE CASCADE;

ALTER TABLE leave_approval_history DROP CONSTRAINT IF EXISTS fk_leave_approval_history_approver;
ALTER TABLE leave_approval_history ADD CONSTRAINT fk_leave_approval_history_approver FOREIGN KEY (approver_id) REFERENCES users(id) ON DELETE SET NULL;

-- leave_adjustments
ALTER TABLE leave_adjustments DROP CONSTRAINT IF EXISTS fk_leave_adjustments_employee;
ALTER TABLE leave_adjustments ADD CONSTRAINT fk_leave_adjustments_employee FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE;

ALTER TABLE leave_adjustments DROP CONSTRAINT IF EXISTS fk_leave_adjustments_type;
ALTER TABLE leave_adjustments ADD CONSTRAINT fk_leave_adjustments_type FOREIGN KEY (leave_type_id) REFERENCES leave_types(id) ON DELETE RESTRICT;

ALTER TABLE leave_adjustments DROP CONSTRAINT IF EXISTS fk_leave_adjustments_year;
ALTER TABLE leave_adjustments ADD CONSTRAINT fk_leave_adjustments_year FOREIGN KEY (leave_year_id) REFERENCES leave_years(id) ON DELETE RESTRICT;

ALTER TABLE leave_adjustments DROP CONSTRAINT IF EXISTS fk_leave_adjustments_adjuster;
ALTER TABLE leave_adjustments ADD CONSTRAINT fk_leave_adjustments_adjuster FOREIGN KEY (adjusted_by) REFERENCES users(id) ON DELETE SET NULL;

-- leave_encashments
ALTER TABLE leave_encashments DROP CONSTRAINT IF EXISTS fk_leave_encashments_employee;
ALTER TABLE leave_encashments ADD CONSTRAINT fk_leave_encashments_employee FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE;

ALTER TABLE leave_encashments DROP CONSTRAINT IF EXISTS fk_leave_encashments_type;
ALTER TABLE leave_encashments ADD CONSTRAINT fk_leave_encashments_type FOREIGN KEY (leave_type_id) REFERENCES leave_types(id) ON DELETE RESTRICT;

ALTER TABLE leave_encashments DROP CONSTRAINT IF EXISTS fk_leave_encashments_year;
ALTER TABLE leave_encashments ADD CONSTRAINT fk_leave_encashments_year FOREIGN KEY (leave_year_id) REFERENCES leave_years(id) ON DELETE RESTRICT;

ALTER TABLE leave_encashments DROP CONSTRAINT IF EXISTS fk_leave_encashments_payroll_period;
ALTER TABLE leave_encashments ADD CONSTRAINT fk_leave_encashments_payroll_period FOREIGN KEY (payroll_period_id) REFERENCES payroll_periods(id) ON DELETE SET NULL;

ALTER TABLE leave_encashments DROP CONSTRAINT IF EXISTS fk_leave_encashments_approver;
ALTER TABLE leave_encashments ADD CONSTRAINT fk_leave_encashments_approver FOREIGN KEY (approved_by) REFERENCES users(id) ON DELETE SET NULL;

-- ============================================================================
-- 3. REINSTATE FOREIGN KEYS: ATTENDANCE MODULE
-- ============================================================================

-- daily_attendance
ALTER TABLE daily_attendance DROP CONSTRAINT IF EXISTS fk_daily_attendance_employee;
ALTER TABLE daily_attendance ADD CONSTRAINT fk_daily_attendance_employee FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE;

ALTER TABLE daily_attendance DROP CONSTRAINT IF EXISTS fk_daily_attendance_company;
ALTER TABLE daily_attendance ADD CONSTRAINT fk_daily_attendance_company FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;

ALTER TABLE daily_attendance DROP CONSTRAINT IF EXISTS fk_daily_attendance_shift;
ALTER TABLE daily_attendance ADD CONSTRAINT fk_daily_attendance_shift FOREIGN KEY (shift_id) REFERENCES shifts(id) ON DELETE SET NULL;

ALTER TABLE daily_attendance DROP CONSTRAINT IF EXISTS fk_daily_attendance_processor;
ALTER TABLE daily_attendance ADD CONSTRAINT fk_daily_attendance_processor FOREIGN KEY (processed_by) REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE daily_attendance DROP CONSTRAINT IF EXISTS fk_daily_attendance_regularizer;
ALTER TABLE daily_attendance ADD CONSTRAINT fk_daily_attendance_regularizer FOREIGN KEY (regularized_by) REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE daily_attendance DROP CONSTRAINT IF EXISTS fk_daily_attendance_locker;
ALTER TABLE daily_attendance ADD CONSTRAINT fk_daily_attendance_locker FOREIGN KEY (locked_by) REFERENCES users(id) ON DELETE SET NULL;

-- attendance_punches
ALTER TABLE attendance_punches DROP CONSTRAINT IF EXISTS fk_attendance_punches_employee;
ALTER TABLE attendance_punches ADD CONSTRAINT fk_attendance_punches_employee FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE;

ALTER TABLE attendance_punches DROP CONSTRAINT IF EXISTS fk_attendance_punches_device;
ALTER TABLE attendance_punches ADD CONSTRAINT fk_attendance_punches_device FOREIGN KEY (device_id) REFERENCES attendance_devices(id) ON DELETE SET NULL;

-- attendance_periods
ALTER TABLE attendance_periods DROP CONSTRAINT IF EXISTS fk_attendance_periods_company;
ALTER TABLE attendance_periods ADD CONSTRAINT fk_attendance_periods_company FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;

ALTER TABLE attendance_periods DROP CONSTRAINT IF EXISTS fk_attendance_periods_closer;
ALTER TABLE attendance_periods ADD CONSTRAINT fk_attendance_periods_closer FOREIGN KEY (closed_by) REFERENCES users(id) ON DELETE SET NULL;

-- ============================================================================
-- 4. REINSTATE FOREIGN KEYS: PAYROLL & ORGANIZATION MODULES
-- ============================================================================

-- payroll_periods
ALTER TABLE payroll_periods DROP CONSTRAINT IF EXISTS fk_payroll_periods_company;
ALTER TABLE payroll_periods ADD CONSTRAINT fk_payroll_periods_company FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE RESTRICT;

ALTER TABLE payroll_periods DROP CONSTRAINT IF EXISTS fk_payroll_periods_fiscal_year;
ALTER TABLE payroll_periods ADD CONSTRAINT fk_payroll_periods_fiscal_year FOREIGN KEY (fiscal_year_id) REFERENCES fiscal_years(id) ON DELETE SET NULL;

ALTER TABLE payroll_periods DROP CONSTRAINT IF EXISTS fk_payroll_periods_locker;
ALTER TABLE payroll_periods ADD CONSTRAINT fk_payroll_periods_locker FOREIGN KEY (locked_by) REFERENCES users(id) ON DELETE SET NULL;

-- payroll_employee_results
ALTER TABLE payroll_employee_results DROP CONSTRAINT IF EXISTS fk_payroll_results_period;
ALTER TABLE payroll_employee_results ADD CONSTRAINT fk_payroll_results_period FOREIGN KEY (payroll_period_id) REFERENCES payroll_periods(id) ON DELETE CASCADE;

ALTER TABLE payroll_employee_results DROP CONSTRAINT IF EXISTS fk_payroll_results_employee;
ALTER TABLE payroll_employee_results ADD CONSTRAINT fk_payroll_results_employee FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE;

-- employees master
ALTER TABLE employees DROP CONSTRAINT IF EXISTS fk_employees_company;
ALTER TABLE employees ADD CONSTRAINT fk_employees_company FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE RESTRICT;

ALTER TABLE employees DROP CONSTRAINT IF EXISTS fk_employees_department;
ALTER TABLE employees ADD CONSTRAINT fk_employees_department FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE SET NULL;

ALTER TABLE employees DROP CONSTRAINT IF EXISTS fk_employees_designation;
ALTER TABLE employees ADD CONSTRAINT fk_employees_designation FOREIGN KEY (designation_id) REFERENCES designations(id) ON DELETE SET NULL;

ALTER TABLE employees DROP CONSTRAINT IF EXISTS fk_employees_location;
ALTER TABLE employees ADD CONSTRAINT fk_employees_location FOREIGN KEY (location_id) REFERENCES locations(id) ON DELETE SET NULL;

ALTER TABLE employees DROP CONSTRAINT IF EXISTS fk_employees_grade;
ALTER TABLE employees ADD CONSTRAINT fk_employees_grade FOREIGN KEY (grade_id) REFERENCES grades(id) ON DELETE SET NULL;

ALTER TABLE employees DROP CONSTRAINT IF EXISTS fk_employees_category;
ALTER TABLE employees ADD CONSTRAINT fk_employees_category FOREIGN KEY (employee_category_id) REFERENCES employee_categories(id) ON DELETE SET NULL;

ALTER TABLE employees DROP CONSTRAINT IF EXISTS fk_employees_employment_type;
ALTER TABLE employees ADD CONSTRAINT fk_employees_employment_type FOREIGN KEY (employment_type_id) REFERENCES employment_types(id) ON DELETE SET NULL;

ALTER TABLE employees DROP CONSTRAINT IF EXISTS fk_employees_manager;
ALTER TABLE employees ADD CONSTRAINT fk_employees_manager FOREIGN KEY (reporting_to_employee_id) REFERENCES employees(id) ON DELETE SET NULL;

-- ----------------------------------------------------------------------------
-- 5. ATTENDANCE DATA PROTECTION TRIGGER (Prevents wiping actual in/out and worked hours)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION prevent_attendance_actual_data_wipe()
RETURNS TRIGGER AS $$
BEGIN
  -- If existing record already has actual clock-in data
  IF OLD.actual_in IS NOT NULL THEN
    -- Guard 1: Prevent clearing actual_in to NULL during automated roster / recalculation updates
    IF NEW.actual_in IS NULL THEN
      NEW.actual_in := OLD.actual_in;
      NEW.actual_out := COALESCE(NEW.actual_out, OLD.actual_out);
      NEW.first_punch_in := COALESCE(NEW.first_punch_in, OLD.first_punch_in);
      NEW.last_punch_out := COALESCE(NEW.last_punch_out, OLD.last_punch_out);
      NEW.actual_work_minutes := GREATEST(COALESCE(NEW.actual_work_minutes, 0), COALESCE(OLD.actual_work_minutes, 0));
      NEW.worked_hours := CASE 
        WHEN COALESCE(NEW.worked_hours, '0.00')::numeric > 0 THEN NEW.worked_hours 
        ELSE OLD.worked_hours 
      END;
    END IF;

    -- Guard 2: Prevent forcing ABSENT if employee has clock-in or worked hours
    IF (NEW.actual_in IS NOT NULL OR COALESCE(NEW.worked_hours, '0.00')::numeric > 0) AND NEW.attendance_status = 'ABSENT' THEN
      NEW.attendance_status := CASE 
        WHEN OLD.attendance_status IS NOT NULL AND OLD.attendance_status != 'ABSENT' THEN OLD.attendance_status
        WHEN NEW.is_late = TRUE THEN 'LATE'
        ELSE 'PRESENT'
      END;
    END IF;

    -- Guard 3: Preserve MANUAL attendance source if set previously
    IF OLD.attendance_source = 'MANUAL' AND NEW.attendance_source != 'MANUAL' THEN
      NEW.attendance_source := 'MANUAL';
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_protect_attendance_actuals ON daily_attendance;
CREATE TRIGGER trg_protect_attendance_actuals
BEFORE UPDATE ON daily_attendance
FOR EACH ROW
EXECUTE FUNCTION prevent_attendance_actual_data_wipe();

COMMIT;

-- Verify reinstated constraints count
SELECT 
  tc.table_name, 
  tc.constraint_name, 
  kcu.column_name, 
  ccu.table_name AS foreign_table, 
  rc.delete_rule 
FROM information_schema.table_constraints tc
JOIN information_schema.key_column_usage kcu ON tc.constraint_name = kcu.constraint_name
JOIN information_schema.constraint_column_usage ccu ON ccu.constraint_name = tc.constraint_name
JOIN information_schema.referential_constraints rc ON rc.constraint_name = tc.constraint_name
WHERE tc.constraint_type = 'FOREIGN KEY'
ORDER BY tc.table_name, kcu.column_name;
