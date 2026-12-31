import dotenv from 'dotenv';
dotenv.config();
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { Pool } from 'pg';
import { isDatabaseConfigured } from './index.ts';
import { seedInitialSecurityData } from './users.ts';
import { syncGranularPermissions } from '../server/services/rbacCatalogService.ts';
import { appendEmployeeAttendanceReportColumns } from '../server/services/employeeAttendanceReportHelper.ts';
import { autoSyncSchema } from './autoSyncSchema.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function createAdminPool(): Pool {
  if (process.env.DATABASE_URL) {
    return new Pool({
      connectionString: process.env.DATABASE_URL,
      max: 5,
      connectionTimeoutMillis: 15000,
    });
  }

  const host = process.env.SQL_HOST || process.env.PGHOST || process.env.DB_HOST || 'localhost';
  const user = process.env.SQL_ADMIN_USER || process.env.SQL_USER || process.env.PGUSER || process.env.DB_USER || 'postgres';
  const password = String(process.env.SQL_ADMIN_PASSWORD || process.env.SQL_PASSWORD || process.env.PGPASSWORD || process.env.DB_PASSWORD || '');
  const database = process.env.SQL_DB_NAME || process.env.PGDATABASE || process.env.DB_NAME || 'HRMS';
  const port = Number(process.env.SQL_PORT || process.env.PGPORT || process.env.DB_PORT || 5432);

  return new Pool({
    host,
    port,
    user,
    password,
    database,
    max: 5,
    connectionTimeoutMillis: 15000,
  });
}

/**
 * Initializes and verifies PostgreSQL database connection and auto-migrates
 * schema tables if they do not exist.
 */
export async function initializeDatabase(): Promise<{ connected: boolean }> {
  if (!isDatabaseConfigured()) {
    console.warn('[Database] No PostgreSQL connection configured — skipping DB initialization (mock mode active).');
    return { connected: false };
  }

  const pool = createAdminPool();
  console.log('[Database] Connecting to PostgreSQL database...');

  try {
    // 1. Verify live connection
    const client = await pool.connect();
    try {
      const res = await client.query('SELECT NOW() as current_time, current_database() as db_name, version() as pg_version;');
      console.log(`[Database] Connected successfully to "${res.rows[0].db_name}". DB Time: ${res.rows[0].current_time}`);
    } finally {
      client.release();
    }

    // 1b. Check whether the connected role has DDL/owner privileges (false for managed Cloud SQL runtime users)
    let canCreateInPublic = false;
    let canAlterSchema = false;
    const privClient = await pool.connect();
    try {
      const privRes = await privClient.query(`
        SELECT
          has_schema_privilege(current_user, 'public', 'CREATE') AS can_create,
          COALESCE((
            SELECT r.rolname = current_user
            FROM pg_class c
            JOIN pg_namespace n ON n.oid = c.relnamespace
            JOIN pg_roles r ON r.oid = c.relowner
            WHERE n.nspname = 'public' AND c.relname = 'employees'
          ), true) AS is_owner;
      `);
      canCreateInPublic = Boolean(privRes.rows[0]?.can_create);
      canAlterSchema = Boolean(privRes.rows[0]?.is_owner);
    } catch {
      canCreateInPublic = false;
      canAlterSchema = false;
    } finally {
      privClient.release();
    }
    const canRunDdl = canCreateInPublic && canAlterSchema;

    // 2. Verify schema table existence or apply schema.sql if empty
    const schemaPath = path.resolve(__dirname, '../../schema.sql');
    const clientTableCheck = await pool.connect();
    let hasUsersTable = false;
    try {
      const checkRes = await clientTableCheck.query(
        "SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'users';"
      );
      hasUsersTable = (checkRes.rowCount ?? 0) > 0;
    } finally {
      clientTableCheck.release();
    }

    if (!hasUsersTable && canCreateInPublic && fs.existsSync(schemaPath)) {
      console.log('[Database] Empty database detected. Applying schema.sql...');
      const schemaSql = fs.readFileSync(schemaPath, 'utf-8');
      const client = await pool.connect();
      try {
        await client.query(schemaSql);
        console.log('[Database] Schema initialization complete.');
      } catch (ddlError) {
        console.warn('[Database] Notice during schema.sql execution:', ddlError);
      } finally {
        client.release();
      }
    } else {
      console.log(
        canRunDdl
          ? '[Database] Schema tables verified.'
          : '[Database] Schema managed externally (data-only runtime role); skipping startup DDL.'
      );
    }

    // 2b. Auto-synchronize Drizzle ORM schema (DDL guarded internally) & run DML seeding/normalization
    try {
      await autoSyncSchema();
    } catch (syncErr: any) {
      console.warn('[Database] Notice during schema auto-synchronization:', syncErr.message);
    }

    if (canRunDdl) {
    const clientBulkImport = await pool.connect();
    try {
      await clientBulkImport.query(`
        CREATE TABLE IF NOT EXISTS bulk_import_templates (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          import_type VARCHAR(50) NOT NULL UNIQUE,
          module VARCHAR(50) NOT NULL,
          title VARCHAR(150) NOT NULL,
          description TEXT,
          template_version VARCHAR(20) NOT NULL DEFAULT 'v1.0.0',
          version_date DATE NOT NULL DEFAULT CURRENT_DATE,
          status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
          columns_definition JSONB NOT NULL,
          supported_modes JSONB NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS bulk_import_batches (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          batch_number VARCHAR(50) NOT NULL UNIQUE,
          company_id UUID REFERENCES companies(id) ON DELETE SET NULL,
          import_type VARCHAR(50) NOT NULL,
          template_version VARCHAR(20) NOT NULL DEFAULT 'v1.0.0',
          file_name VARCHAR(255) NOT NULL,
          file_size INTEGER DEFAULT 0,
          file_checksum VARCHAR(64),
          import_mode VARCHAR(30) NOT NULL DEFAULT 'INSERT_ONLY',
          status VARCHAR(30) NOT NULL DEFAULT 'UPLOADED',
          total_rows INTEGER NOT NULL DEFAULT 0,
          valid_rows INTEGER NOT NULL DEFAULT 0,
          error_rows INTEGER NOT NULL DEFAULT 0,
          warning_rows INTEGER NOT NULL DEFAULT 0,
          imported_rows INTEGER NOT NULL DEFAULT 0,
          skipped_rows INTEGER NOT NULL DEFAULT 0,
          failed_rows INTEGER NOT NULL DEFAULT 0,
          summary JSONB,
          column_mapping JSONB,
          can_rollback BOOLEAN NOT NULL DEFAULT true,
          is_rolled_back BOOLEAN NOT NULL DEFAULT false,
          rollback_notes TEXT,
          rolled_back_at TIMESTAMPTZ,
          rolled_back_by UUID REFERENCES users(id),
          uploaded_by UUID REFERENCES users(id),
          started_at TIMESTAMPTZ,
          completed_at TIMESTAMPTZ,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS bulk_import_errors (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          batch_id UUID NOT NULL REFERENCES bulk_import_batches(id) ON DELETE CASCADE,
          row_number INTEGER NOT NULL,
          field VARCHAR(100),
          provided_value TEXT,
          severity VARCHAR(20) NOT NULL DEFAULT 'ERROR',
          error_code VARCHAR(50),
          message TEXT NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS bulk_import_records (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          batch_id UUID NOT NULL REFERENCES bulk_import_batches(id) ON DELETE CASCADE,
          row_number INTEGER NOT NULL,
          record_id VARCHAR(64) NOT NULL,
          table_name VARCHAR(64) NOT NULL,
          action VARCHAR(20) NOT NULL,
          previous_data JSONB,
          new_data JSONB,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
      console.log('[Database] Bulk import framework tables verified.');
    } catch (tblErr) {
      console.warn('[Database] Notice creating bulk import tables:', tblErr);
    } finally {
      clientBulkImport.release();
    }

    // Auto-create/migrate employee_assignments table if missing or partially migrated
    const clientAssignments = await pool.connect();
    try {
      await clientAssignments.query(`
        CREATE TABLE IF NOT EXISTS employee_assignments (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
          company_id UUID NOT NULL REFERENCES companies(id) ON DELETE RESTRICT,
          location_id UUID NOT NULL REFERENCES locations(id) ON DELETE RESTRICT,
          department_id UUID NOT NULL REFERENCES departments(id) ON DELETE RESTRICT,
          section_id UUID REFERENCES sections(id) ON DELETE RESTRICT,
          designation_id UUID NOT NULL REFERENCES designations(id) ON DELETE RESTRICT,
          position_id UUID REFERENCES job_positions(id) ON DELETE RESTRICT,
          grade_id UUID REFERENCES grades(id) ON DELETE RESTRICT,
          cost_centre_id UUID REFERENCES cost_centres(id) ON DELETE SET NULL,
          shift_id UUID REFERENCES shifts(id) ON DELETE SET NULL,
          reporting_to_employee_id UUID REFERENCES employees(id) ON DELETE SET NULL,
          employment_type_id UUID REFERENCES employment_types(id) ON DELETE RESTRICT,
          employee_category_id UUID REFERENCES employee_categories(id) ON DELETE RESTRICT,
          effective_from DATE NOT NULL,
          effective_to DATE,
          is_current BOOLEAN NOT NULL DEFAULT true,
          assignment_type VARCHAR(30) NOT NULL DEFAULT 'PERMANENT',
          movement_request_id UUID,
          reason VARCHAR(100) NOT NULL DEFAULT 'Initial Joining',
          notes TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          created_by UUID REFERENCES users(id)
        );
      `);

      // Safely ensure missing columns exist on older installations without throwing permission errors
      await clientAssignments.query(`
        DO $$ BEGIN
          ALTER TABLE employee_assignments ADD COLUMN IF NOT EXISTS effective_from DATE;
          ALTER TABLE employee_assignments ADD COLUMN IF NOT EXISTS effective_to DATE;
          ALTER TABLE employee_assignments ADD COLUMN IF NOT EXISTS is_current BOOLEAN NOT NULL DEFAULT true;
          ALTER TABLE employee_assignments ADD COLUMN IF NOT EXISTS assignment_type VARCHAR(30) NOT NULL DEFAULT 'PERMANENT';
          ALTER TABLE employee_assignments ADD COLUMN IF NOT EXISTS reason VARCHAR(100) NOT NULL DEFAULT 'Initial Joining';
          ALTER TABLE employee_assignments ADD COLUMN IF NOT EXISTS notes TEXT;
        EXCEPTION WHEN OTHERS THEN NULL;
        END $$;
      `);
      console.log('[Database] Employee assignments table verified.');
    } catch (assignInitErr) {
      console.warn('[Database] Notice verifying employee_assignments table:', assignInitErr);
    } finally {
      clientAssignments.release();
    }
    }

    // Auto-create/migrate fiscal year framework and payroll period tables (DDL only when privileged)
    if (canRunDdl) {
    const clientFiscalYear = await pool.connect();
    try {
      // 1. Ensure fiscal_years exists first
      await clientFiscalYear.query(`
        CREATE TABLE IF NOT EXISTS fiscal_years (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          company_id UUID NOT NULL REFERENCES companies(id) ON DELETE RESTRICT,
          fiscal_year_code VARCHAR(30) NOT NULL,
          fiscal_year_name VARCHAR(100) NOT NULL,
          start_date DATE NOT NULL,
          end_date DATE NOT NULL,
          number_of_periods INTEGER NOT NULL DEFAULT 12,
          status VARCHAR(30) NOT NULL DEFAULT 'OPEN',
          is_current BOOLEAN NOT NULL DEFAULT true,
          opened_at TIMESTAMPTZ DEFAULT NOW(),
          opened_by UUID REFERENCES users(id) ON DELETE SET NULL,
          closed_at TIMESTAMPTZ,
          closed_by UUID REFERENCES users(id) ON DELETE SET NULL,
          reopened_at TIMESTAMPTZ,
          reopened_by UUID REFERENCES users(id) ON DELETE SET NULL,
          closing_notes TEXT,
          remarks TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          CONSTRAINT uq_company_fiscal_year_code UNIQUE (company_id, fiscal_year_code)
        );

        -- Ensure standard financial years exist for each company
        INSERT INTO fiscal_years (company_id, fiscal_year_code, fiscal_year_name, start_date, end_date, number_of_periods, status, is_current, remarks)
        SELECT c.id, 'FY-2026-27', 'FY 2026–2027', '2026-07-01', '2027-06-30', 12, 'OPEN', true, 'Pakistan Standard Financial Year (July 2026 to June 2027)'
        FROM companies c
        WHERE NOT EXISTS (
          SELECT 1 FROM fiscal_years fy WHERE fy.company_id = c.id AND fy.fiscal_year_code = 'FY-2026-27'
        );

        INSERT INTO fiscal_years (company_id, fiscal_year_code, fiscal_year_name, start_date, end_date, number_of_periods, status, is_current, remarks)
        SELECT c.id, 'FY-2025-26', 'FY 2025–2026', '2025-07-01', '2026-06-30', 12, 'CLOSED', false, 'Pre-Go-Live Prior Financial Year'
        FROM companies c
        WHERE NOT EXISTS (
          SELECT 1 FROM fiscal_years fy WHERE fy.company_id = c.id AND fy.fiscal_year_code = 'FY-2025-26'
        );
      `);

      // 2. Ensure payroll_periods exists (for fresh or partially migrated databases)
      await clientFiscalYear.query(`
        CREATE TABLE IF NOT EXISTS payroll_periods (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          company_id UUID NOT NULL REFERENCES companies(id) ON DELETE RESTRICT,
          fiscal_year_id UUID,
          period_code VARCHAR(60),
          sequence_number INTEGER DEFAULT 1,
          period_name VARCHAR(100) NOT NULL,
          salary_month VARCHAR(10) NOT NULL,
          start_date DATE NOT NULL,
          end_date DATE NOT NULL,
          cutoff_date DATE,
          status VARCHAR(30) NOT NULL DEFAULT 'DRAFT',
          attendance_status VARCHAR(30) DEFAULT 'OPEN',
          is_locked BOOLEAN NOT NULL DEFAULT false,
          locked_at TIMESTAMPTZ,
          locked_by UUID REFERENCES users(id) ON DELETE SET NULL,
          total_employees INTEGER DEFAULT 0,
          gross_payroll NUMERIC(15, 2) DEFAULT '0.00',
          total_deductions NUMERIC(15, 2) DEFAULT '0.00',
          net_payroll NUMERIC(15, 2) DEFAULT '0.00',
          processing_date TIMESTAMPTZ,
          approved_date TIMESTAMPTZ,
          finalized_date TIMESTAMPTZ,
          paid_date TIMESTAMPTZ,
          closed_date TIMESTAMPTZ,
          reopened_date TIMESTAMPTZ,
          reopened_by UUID REFERENCES users(id) ON DELETE SET NULL,
          reopen_reason TEXT,
          processed_by UUID REFERENCES users(id) ON DELETE SET NULL,
          approved_by UUID REFERENCES users(id) ON DELETE SET NULL,
          finalized_by UUID REFERENCES users(id) ON DELETE SET NULL,
          remarks TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        -- Ensure any existing payroll_periods table is migrated with newly introduced columns
        DO $$ BEGIN
          ALTER TABLE payroll_periods ADD COLUMN IF NOT EXISTS fiscal_year_id UUID;
          ALTER TABLE payroll_periods ADD COLUMN IF NOT EXISTS period_code VARCHAR(60);
          ALTER TABLE payroll_periods ALTER COLUMN period_code TYPE VARCHAR(60);
          ALTER TABLE attendance_periods ALTER COLUMN period_code TYPE VARCHAR(60);
          ALTER TABLE payroll_periods ADD COLUMN IF NOT EXISTS sequence_number INTEGER DEFAULT 1;
          ALTER TABLE payroll_periods ADD COLUMN IF NOT EXISTS attendance_status VARCHAR(30) DEFAULT 'OPEN';
          ALTER TABLE payroll_periods ADD COLUMN IF NOT EXISTS is_locked BOOLEAN NOT NULL DEFAULT false;
          ALTER TABLE payroll_periods ADD COLUMN IF NOT EXISTS locked_at TIMESTAMPTZ;
          ALTER TABLE payroll_periods ADD COLUMN IF NOT EXISTS locked_by UUID;
          ALTER TABLE payroll_periods ADD COLUMN IF NOT EXISTS closed_date TIMESTAMPTZ;
        EXCEPTION WHEN OTHERS THEN NULL;
        END $$;

        -- Safe foreign key from payroll_periods to fiscal_years
        DO $$ BEGIN
          IF NOT EXISTS (
            SELECT 1 FROM pg_constraint WHERE conname = 'fk_payroll_periods_fiscal_year'
          ) THEN
            ALTER TABLE payroll_periods ADD CONSTRAINT fk_payroll_periods_fiscal_year
            FOREIGN KEY (fiscal_year_id) REFERENCES fiscal_years(id) ON DELETE SET NULL;
          END IF;
        EXCEPTION WHEN OTHERS THEN NULL;
        END $$;

        -- Automatically link any unlinked payroll_periods to their company's open fiscal year
        UPDATE payroll_periods p
        SET fiscal_year_id = fy.id
        FROM fiscal_years fy
        WHERE p.company_id = fy.company_id
          AND fy.status = 'OPEN'
          AND p.fiscal_year_id IS NULL;
      `);

      // 3. Ensure fiscal year closing checklists & reopen requests exist
      await clientFiscalYear.query(`
        CREATE TABLE IF NOT EXISTS fiscal_year_closing_checklists (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          company_id UUID NOT NULL REFERENCES companies(id) ON DELETE RESTRICT,
          fiscal_year_id UUID NOT NULL REFERENCES fiscal_years(id) ON DELETE CASCADE,
          validation_summary JSONB NOT NULL,
          all_passed BOOLEAN NOT NULL DEFAULT false,
          validated_by UUID REFERENCES users(id) ON DELETE SET NULL,
          validated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          closed_at TIMESTAMPTZ,
          closed_by UUID REFERENCES users(id) ON DELETE SET NULL,
          remarks TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS fiscal_year_reopen_requests (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          company_id UUID NOT NULL REFERENCES companies(id) ON DELETE RESTRICT,
          fiscal_year_id UUID NOT NULL REFERENCES fiscal_years(id) ON DELETE CASCADE,
          payroll_period_id UUID REFERENCES payroll_periods(id) ON DELETE SET NULL,
          target_type VARCHAR(30) NOT NULL,
          reason TEXT NOT NULL,
          affected_module VARCHAR(50) NOT NULL DEFAULT 'PAYROLL',
          requested_by UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          status VARCHAR(30) NOT NULL DEFAULT 'PENDING',
          approved_by UUID REFERENCES users(id) ON DELETE SET NULL,
          approved_at TIMESTAMPTZ,
          rejection_reason TEXT,
          action_notes TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
      console.log('[Database] Fiscal Year & Monthly Period tables verified.');
    } catch (fyErr) {
      console.warn('[Database] Notice initializing fiscal year tables:', fyErr);
    } finally {
      clientFiscalYear.release();
    }
    }

    // Seed standard fiscal years and link any unlinked payroll periods (DML-only, safe for runtime roles)
    const clientFiscalSeed = await pool.connect();
    try {
      await clientFiscalSeed.query(`
        INSERT INTO fiscal_years (company_id, fiscal_year_code, fiscal_year_name, start_date, end_date, number_of_periods, status, is_current, remarks)
        SELECT c.id, 'FY-2026-27', 'FY 2026–2027', '2026-07-01', '2027-06-30', 12, 'OPEN', true, 'Pakistan Standard Financial Year (July 2026 to June 2027)'
        FROM companies c
        WHERE NOT EXISTS (
          SELECT 1 FROM fiscal_years fy WHERE fy.company_id = c.id AND fy.fiscal_year_code = 'FY-2026-27'
        );

        INSERT INTO fiscal_years (company_id, fiscal_year_code, fiscal_year_name, start_date, end_date, number_of_periods, status, is_current, remarks)
        SELECT c.id, 'FY-2025-26', 'FY 2025–2026', '2025-07-01', '2026-06-30', 12, 'CLOSED', false, 'Pre-Go-Live Prior Financial Year'
        FROM companies c
        WHERE NOT EXISTS (
          SELECT 1 FROM fiscal_years fy WHERE fy.company_id = c.id AND fy.fiscal_year_code = 'FY-2025-26'
        );

        UPDATE payroll_periods p
        SET fiscal_year_id = fy.id
        FROM fiscal_years fy
        WHERE p.company_id = fy.company_id
          AND fy.status = 'OPEN'
          AND p.fiscal_year_id IS NULL;
      `);
    } catch (fySeedErr) {
      console.warn('[Database] Notice seeding fiscal years:', fySeedErr);
    } finally {
      clientFiscalSeed.release();
    }

    // Auto-verify employee extensions & attendance settings (DDL only when privileged)
    if (canRunDdl) {
    const clientEmpExtensions = await pool.connect();
    try {
      await clientEmpExtensions.query(`ALTER TABLE employees ADD COLUMN IF NOT EXISTS confirmation_status VARCHAR(30) DEFAULT 'PROBATION';`);
      await clientEmpExtensions.query(`ALTER TABLE employees ADD COLUMN IF NOT EXISTS salary_payment_method VARCHAR(30) DEFAULT 'ONLINE_TRANSFER';`);

      // Ensure shift weekly off configurations and daily attendance weekly off source columns exist
      try {
        await clientEmpExtensions.query(`ALTER TABLE shifts ADD COLUMN IF NOT EXISTS weekly_off_days TEXT NOT NULL DEFAULT '["Sunday"]';`);
        await clientEmpExtensions.query(`ALTER TABLE shifts ADD COLUMN IF NOT EXISTS is_variable_weekly_off BOOLEAN NOT NULL DEFAULT false;`);
        await clientEmpExtensions.query(`ALTER TABLE daily_attendance ADD COLUMN IF NOT EXISTS weekly_off_source VARCHAR(30);`);
      } catch (shiftColErr) {
        console.warn('[Database] Notice adding shift weekly off columns:', shiftColErr);
      }

      try {
        await clientEmpExtensions.query(`ALTER TABLE employee_compensation ADD COLUMN IF NOT EXISTS payment_method VARCHAR(30) DEFAULT 'ONLINE_TRANSFER';`);
      } catch {
        // Table might not exist yet
      }

      try {
        await clientEmpExtensions.query(`ALTER TABLE employee_bank_accounts ADD COLUMN IF NOT EXISTS payment_method VARCHAR(30) DEFAULT 'ONLINE_TRANSFER';`);
      } catch {
        // Table might not exist yet
      }

      await clientEmpExtensions.query(`
        CREATE TABLE IF NOT EXISTS employee_attendance_settings (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          employee_id UUID NOT NULL UNIQUE REFERENCES employees(id) ON DELETE CASCADE,
          attendance_machine_id VARCHAR(50),
          web_in_allowed BOOLEAN NOT NULL DEFAULT true,
          web_out_allowed BOOLEAN NOT NULL DEFAULT true,
          mobile_in_allowed BOOLEAN NOT NULL DEFAULT false,
          mobile_out_allowed BOOLEAN NOT NULL DEFAULT false,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);

      await clientEmpExtensions.query(`
        CREATE TABLE IF NOT EXISTS payroll_period_exclusions (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          company_id UUID NOT NULL REFERENCES companies(id) ON DELETE RESTRICT,
          payroll_period_id UUID NOT NULL REFERENCES payroll_periods(id) ON DELETE CASCADE,
          employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
          exclusion_type VARCHAR(40) NOT NULL DEFAULT 'LONG_ABSENCE',
          reason TEXT NOT NULL,
          defer_loans BOOLEAN NOT NULL DEFAULT false,
          status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
          excluded_by UUID REFERENCES users(id) ON DELETE SET NULL,
          excluded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          released_by UUID REFERENCES users(id) ON DELETE SET NULL,
          released_at TIMESTAMPTZ,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        CREATE UNIQUE INDEX IF NOT EXISTS uq_payroll_period_exclusion_emp
          ON payroll_period_exclusions (payroll_period_id, employee_id);
      `);

      // Salary slips: remove duplicate snapshots (keep latest per employee + period) and enforce uniqueness
      try {
        await clientEmpExtensions.query(`
          DELETE FROM salary_slips s
          USING (
            SELECT id,
                   ROW_NUMBER() OVER (
                     PARTITION BY payroll_period_id, employee_id
                     ORDER BY published_at DESC NULLS LAST, created_at DESC, id DESC
                   ) AS rn
            FROM salary_slips
          ) d
          WHERE s.id = d.id AND d.rn > 1;
          CREATE UNIQUE INDEX IF NOT EXISTS uq_salary_slips_period_employee
            ON salary_slips (payroll_period_id, employee_id);
        `);
      } catch (slipIdxErr: any) {
        console.warn('[DB Init] Could not ensure unique index on salary_slips:', slipIdxErr?.message);
      }

      // Performance cycles: Clean up old phantom column "150" and ensure cycle_name is NOT NULL
      try {
        await clientEmpExtensions.query(`
          DO $$
          BEGIN
            IF EXISTS (
              SELECT 1 FROM information_schema.columns 
              WHERE table_schema = 'public' AND table_name = 'performance_cycles' AND column_name = '150'
            ) THEN
              ALTER TABLE performance_cycles DROP COLUMN "150";
            END IF;
            IF EXISTS (
              SELECT 1 FROM information_schema.columns 
              WHERE table_schema = 'public' AND table_name = 'performance_cycles' AND column_name = 'cycle_name'
            ) THEN
              ALTER TABLE performance_cycles ALTER COLUMN cycle_name SET NOT NULL;
            END IF;
          END $$;
        `);
      } catch (perfColErr) {
        console.warn('[Database] Notice cleaning up performance_cycles columns:', perfColErr);
      }

      // Benefit policies: Clean up old phantom column "200" to policy_name
      try {
        await clientEmpExtensions.query(`
          DO $$
          BEGIN
            IF EXISTS (
              SELECT 1 FROM information_schema.columns 
              WHERE table_schema = 'public' AND table_name = 'benefit_policies' AND column_name = '200'
            ) THEN
              IF NOT EXISTS (
                SELECT 1 FROM information_schema.columns 
                WHERE table_schema = 'public' AND table_name = 'benefit_policies' AND column_name = 'policy_name'
              ) THEN
                ALTER TABLE benefit_policies RENAME COLUMN "200" TO policy_name;
              ELSE
                ALTER TABLE benefit_policies DROP COLUMN "200";
              END IF;
            END IF;
            IF EXISTS (
              SELECT 1 FROM information_schema.columns 
              WHERE table_schema = 'public' AND table_name = 'benefit_policies' AND column_name = 'policy_name'
            ) THEN
              ALTER TABLE benefit_policies ALTER COLUMN policy_name SET NOT NULL;
            END IF;
          END $$;
        `);
      } catch (bpColErr) {
        console.warn('[Database] Notice cleaning up benefit_policies columns:', bpColErr);
      }

      // Training sessions: Clean up old phantom column "150" to organizer
      try {
        await clientEmpExtensions.query(`
          DO $$
          BEGIN
            IF EXISTS (
              SELECT 1 FROM information_schema.columns 
              WHERE table_schema = 'public' AND table_name = 'training_sessions' AND column_name = '150'
            ) THEN
              IF NOT EXISTS (
                SELECT 1 FROM information_schema.columns 
                WHERE table_schema = 'public' AND table_name = 'training_sessions' AND column_name = 'organizer'
              ) THEN
                ALTER TABLE training_sessions RENAME COLUMN "150" TO organizer;
              ELSE
                ALTER TABLE training_sessions DROP COLUMN "150";
              END IF;
            END IF;
          END $$;
        `);
      } catch (tsColErr) {
        console.warn('[Database] Notice cleaning up training_sessions columns:', tsColErr);
      }

      console.log('[Database] Employee extensions & attendance settings verified.');
    } catch (extErr) {
      console.warn('[Database] Notice verifying employee extensions:', extErr);
    } finally {
      clientEmpExtensions.release();
    }
    }

    // Seed default Recruitment Assessment Categories (11 standard categories) & sync saved report columns (DML-only)
    const clientDmlSeed = await pool.connect();
    try {
      try {
        await clientDmlSeed.query(`
          INSERT INTO recruitment_assessment_categories (id, category_code, category_name, description, is_system_default, is_active)
          VALUES
            (gen_random_uuid(), 'TECHNICAL_TEST', 'Technical Test', 'Domain-specific technical skills, equipment, engineering, or software proficiency', true, true),
            (gen_random_uuid(), 'APTITUDE_TEST', 'Aptitude Test', 'Numerical, verbal, logical, and analytical reasoning skills', true, true),
            (gen_random_uuid(), 'CODING_TEST', 'Coding Test', 'Programming, scripting, SQL, debugging, and algorithm implementation challenges', true, true),
            (gen_random_uuid(), 'PSYCHOMETRIC_TEST', 'Psychometric Test', 'Behavioral traits, personality alignment, and workplace work-style profiling', true, true),
            (gen_random_uuid(), 'CASE_STUDY', 'Case Study', 'Practical business, operational, or managerial problem-solving scenarios', true, true),
            (gen_random_uuid(), 'JOB_KNOWLEDGE_TEST', 'Job Knowledge Test', 'Role-specific SOPs, compliance standards, and practical job know-how', true, true),
            (gen_random_uuid(), 'GENERAL_KNOWLEDGE_TEST', 'General Knowledge Test', 'Industry awareness, general commercial knowledge, and foundational literacy', true, true),
            (gen_random_uuid(), 'COMMUNICATION_SKILLS_TEST', 'Communication Skills Test', 'Written comprehension, drafting clarity, and stakeholder communication', true, true),
            (gen_random_uuid(), 'MANAGEMENT_LEADERSHIP', 'Management / Leadership Assessment', 'People leadership, delegation, decision-making, and strategic execution', true, true),
            (gen_random_uuid(), 'SITUATIONAL_JUDGEMENT', 'Situational Judgement Test', 'Workplace ethics, conflict resolution, and priority judgement under realistic scenarios', true, true),
            (gen_random_uuid(), 'DEPARTMENT_SPECIFIC', 'Department-specific Assessment', 'Custom departmental operational or plant-specific evaluation', true, true)
          ON CONFLICT (category_code) DO NOTHING;
        `);
      } catch (recCatErr) {
        console.warn('[Database] Notice seeding recruitment assessment categories:', recCatErr);
      }

      try {
        const savedRes = await clientDmlSeed.query(`
          SELECT id, report_name, dataset, selected_columns, column_order, column_aliases
          FROM reporting_saved_reports
          WHERE dataset = 'employees'
            AND (LOWER(report_name) LIKE '%employee detail%' OR LOWER(report_name) LIKE '%employee dossier%')
        `);
        for (const row of savedRes.rows || []) {
          const selected: string[] = Array.isArray(row.selected_columns) ? row.selected_columns : [];
          const order: string[] = Array.isArray(row.column_order) ? row.column_order : [];
          const aliases: Record<string, string> =
            row.column_aliases && typeof row.column_aliases === 'object' ? { ...row.column_aliases } : {};
          const upgraded = appendEmployeeAttendanceReportColumns({
            selectedColumns: selected,
            columnOrder: order,
            columnAliases: aliases,
          });
          if (upgraded.changed) {
            await clientDmlSeed.query(
              `UPDATE reporting_saved_reports
               SET selected_columns = $1::jsonb, column_order = $2::jsonb, column_aliases = $3::jsonb, updated_at = NOW()
               WHERE id = $4`,
              [
                JSON.stringify(upgraded.selectedColumns),
                JSON.stringify(upgraded.columnOrder),
                JSON.stringify(upgraded.columnAliases),
                row.id,
              ]
            );
          }
        }
      } catch (repSyncErr) {
        console.warn('[Database] Notice syncing Employee Detail report columns:', repSyncErr);
      }
    } finally {
      clientDmlSeed.release();
    }

    // 3. Seed initial security roles and default system permissions
    await seedInitialSecurityData();
    await syncGranularPermissions();

    // Grant app user access to all tables and sequences (only when connected as DDL/admin user)
    if (canRunDdl && process.env.SQL_USER && process.env.SQL_USER !== process.env.SQL_ADMIN_USER) {
      try {
        const clientGrant = await pool.connect();
        try {
          await clientGrant.query(`GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO "${process.env.SQL_USER}";`);
          await clientGrant.query(`GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO "${process.env.SQL_USER}";`);
        } finally {
          clientGrant.release();
        }
      } catch (gErr) {
        console.warn('[Database] Notice granting privileges:', gErr);
      }
    }

    console.log('[Database] System initialization finished.');
    return { connected: true };
  } catch (error) {
    console.error('[Database] Database initialization error:', error);
    return { connected: false };
  } finally {
    await pool.end().catch(() => {});
  }
}
