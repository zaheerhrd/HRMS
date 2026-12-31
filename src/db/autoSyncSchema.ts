import dotenv from 'dotenv';
dotenv.config();
import { is, getTableColumns, getTableName } from 'drizzle-orm';
import { getTableConfig, PgTable } from 'drizzle-orm/pg-core';
import { Pool } from 'pg';
import * as schema from './schema.ts';
import {
  escapeIdentifier,
  extractDrizzleDefaultSql,
  buildSetDefaultStatement,
  buildCreateIndexStatements,
} from './schemaDefaultHelper.ts';

/**
 * Creates an administrative connection pool for schema introspection and DDL execution.
 */
function getMigrationPool(): Pool {
  return new Pool({
    host: process.env.SQL_HOST || process.env.PGHOST || 'localhost',
    user: process.env.SQL_ADMIN_USER || process.env.SQL_USER || 'postgres',
    password: String(process.env.SQL_ADMIN_PASSWORD || process.env.SQL_PASSWORD || process.env.PGPASSWORD || ''),
    database: process.env.SQL_DB_NAME || process.env.PGDATABASE || 'HRMS',
    port: Number(process.env.SQL_PORT || process.env.PGPORT || 5432),
    max: 2,
    connectionTimeoutMillis: 15000,
  });
}

/**
 * Maps Drizzle column SQL types into safe PostgreSQL column DDL definitions.
 */
function resolvePostgresColumnType(column: any): string {
  // getSQLType returns types like 'uuid', 'varchar(100)', 'numeric(15, 2)', 'boolean', 'timestamp with time zone', etc.
  let sqlType = column.getSQLType?.() || 'text';
  
  // Format serial or identity types
  if (sqlType === 'serial') {
    return 'SERIAL';
  }
  if (sqlType === 'bigserial') {
    return 'BIGSERIAL';
  }

  return sqlType;
}

/**
 * Inspects all Drizzle schema table and column definitions and automatically synchronizes
 * them with the live PostgreSQL database.
 * 
 * - Creates any missing tables.
 * - Adds any missing columns to existing tables using `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`.
 * - Prevents runtime PostgreSQL "column does not exist" errors on newly added schema fields.
 */
export async function autoSyncSchema(): Promise<{ addedTables: string[]; addedColumns: string[] }> {
  const pool = getMigrationPool();
  const addedTables: string[] = [];
  const addedColumns: string[] = [];

  const client = await pool.connect();
  try {
    console.log('[Schema Auto-Sync] Inspecting database tables and columns...');

    // 1. Fetch all existing public tables and columns in a single query
    const tableRes = await client.query(`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public' AND table_type = 'BASE TABLE';
    `);
    const existingTables = new Set<string>(tableRes.rows.map(r => r.table_name));

    const colRes = await client.query(`
      SELECT table_name, column_name, column_default
      FROM information_schema.columns
      WHERE table_schema = 'public';
    `);
    const existingColumns = new Set<string>(colRes.rows.map(r => `${r.table_name}.${r.column_name}`));
    const existingColumnDefaults = new Map<string, string | null>(
      colRes.rows.map(r => [`${r.table_name}.${r.column_name}`, r.column_default ?? null])
    );

    // 1b. Check whether the connected role has DDL/owner privileges
    let canRunDdl = false;
    try {
      const privRes = await client.query(`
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
      canRunDdl = Boolean(privRes.rows[0]?.can_create && privRes.rows[0]?.is_owner);
    } catch {
      canRunDdl = false;
    }

    if (!canRunDdl) {
      console.log('[Schema Auto-Sync] Data-only runtime role detected; skipping DDL sync and running seed/link checks.');
    }

    // 2. Iterate over all Drizzle schema entities (DDL only when privileged)
    if (canRunDdl) for (const [exportName, exportedEntity] of Object.entries(schema)) {
      if (!is(exportedEntity, PgTable)) {
        continue;
      }

      const tableName = getTableName(exportedEntity);
      const columns = getTableColumns(exportedEntity);
      const columnEntries = Object.entries(columns);

      if (columnEntries.length === 0) {
        continue;
      }

      // Case A: Table does not exist in PostgreSQL
      if (!existingTables.has(tableName)) {
        try {
          const colDefs: string[] = [];
          for (const [colProp, col] of columnEntries) {
            const colName = col.name;
            const sqlType = resolvePostgresColumnType(col);
            let def = `${escapeIdentifier(colName)} ${sqlType}`;

            if (col.primary) {
              def += ' PRIMARY KEY';
            } else if (col.isUnique) {
              def += ' UNIQUE';
            }

            const defaultExpr = extractDrizzleDefaultSql(col);
            if (defaultExpr) {
              def += ` DEFAULT ${defaultExpr}`;
            }

            colDefs.push(def);
          }

          const createTableSql = `CREATE TABLE IF NOT EXISTS ${escapeIdentifier(tableName)} (\n  ${colDefs.join(',\n  ')}\n);`;
          await client.query(createTableSql);

          const indexStatements = buildCreateIndexStatements(
            tableName,
            getTableConfig(exportedEntity).indexes
          );
          for (const idxSql of indexStatements) {
            await client.query(idxSql);
          }

          existingTables.add(tableName);
          addedTables.push(tableName);
          console.log(`[Schema Auto-Sync] Created missing table: "${tableName}"`);
        } catch (err: any) {
          console.warn(`[Schema Auto-Sync] Warning creating table "${tableName}":`, err.message);
        }
        continue;
      }

      // Case B: Table exists, check for any newly defined columns or missing column defaults
      for (const [colProp, col] of columnEntries) {
        const colName = col.name;
        const colIdentifier = `${tableName}.${colName}`;
        const defaultExpr = extractDrizzleDefaultSql(col);

        if (!existingColumns.has(colIdentifier)) {
          const sqlType = resolvePostgresColumnType(col);

          // Build safe ADD COLUMN query.
          // Note: Avoid NOT NULL on added columns without a default to prevent errors on existing records.
          let addColSql = `ALTER TABLE ${escapeIdentifier(tableName)} ADD COLUMN IF NOT EXISTS ${escapeIdentifier(colName)} ${sqlType}`;
          if (defaultExpr) {
            addColSql += ` DEFAULT ${defaultExpr}`;
          }

          try {
            await client.query(addColSql);
            existingColumns.add(colIdentifier);
            existingColumnDefaults.set(colIdentifier, defaultExpr);
            addedColumns.push(colIdentifier);
            console.log(`[Schema Auto-Sync] Added missing column: "${colIdentifier}" (${sqlType})`);
          } catch (colErr: any) {
            console.warn(`[Schema Auto-Sync] Warning adding column "${colIdentifier}":`, colErr.message);
          }
        } else if (defaultExpr && existingColumnDefaults.get(colIdentifier) == null) {
          // Repair missing DEFAULT constraints (e.g. UUID PKs missing gen_random_uuid() or timestamps missing NOW())
          try {
            await client.query(buildSetDefaultStatement(tableName, colName, defaultExpr));
            existingColumnDefaults.set(colIdentifier, defaultExpr);
            console.log(`[Schema Auto-Sync] Restored missing DEFAULT (${defaultExpr}) on "${colIdentifier}"`);
          } catch (defErr: any) {
            console.warn(`[Schema Auto-Sync] Notice setting default on "${colIdentifier}":`, defErr.message);
          }
        }
      }
    }

    // Case C: Install PostgreSQL trigger to strictly prevent overlapping active leave applications
    if (canRunDdl) try {
      await client.query(`
        CREATE OR REPLACE FUNCTION prevent_duplicate_leave_applications()
        RETURNS TRIGGER AS $$
        DECLARE
          v_existing RECORD;
        BEGIN
          IF NEW.status NOT IN ('REJECTED', 'CANCELLED', 'WITHDRAWN') THEN
            SELECT id, application_number, from_date, to_date, status INTO v_existing
            FROM leave_applications
            WHERE employee_id = NEW.employee_id
              AND status NOT IN ('REJECTED', 'CANCELLED', 'WITHDRAWN')
              AND from_date <= NEW.to_date
              AND to_date >= NEW.from_date
              AND (NEW.id IS NULL OR id != NEW.id)
            LIMIT 1;

            IF FOUND THEN
              IF NEW.from_date = NEW.to_date AND v_existing.from_date = v_existing.to_date
                 AND NEW.is_half_day = TRUE AND NEW.half_day_type IN ('FIRST_HALF', 'SECOND_HALF') THEN
                IF EXISTS (
                  SELECT 1 FROM leave_applications
                  WHERE id = v_existing.id
                    AND is_half_day = TRUE
                    AND half_day_type IN ('FIRST_HALF', 'SECOND_HALF')
                    AND half_day_type != NEW.half_day_type
                ) THEN
                  RETURN NEW;
                END IF;
              END IF;

              RAISE EXCEPTION 'Leave conflict on date %: Employee already has an active leave application (%) with status %',
                v_existing.from_date, v_existing.application_number, v_existing.status;
            END IF;
          END IF;
          RETURN NEW;
        END;
        $$ LANGUAGE plpgsql;

        DROP TRIGGER IF EXISTS trg_prevent_duplicate_leave ON leave_applications;
        CREATE TRIGGER trg_prevent_duplicate_leave
        BEFORE INSERT OR UPDATE OF from_date, to_date, status, employee_id
        ON leave_applications
        FOR EACH ROW
        EXECUTE FUNCTION prevent_duplicate_leave_applications();
      `);
      console.log('[Schema Auto-Sync] Enforced PostgreSQL duplicate leave prevention trigger on leave_applications.');
    } catch (trgErr: any) {
      console.warn('[Schema Auto-Sync] Notice during leave trigger creation:', trgErr.message);
    }

    // Case D: Install PostgreSQL trigger to protect actual attendance data during roster/shift updates and safely coerce time columns
    if (canRunDdl) try {
      await client.query(`
        -- Ensure attendance_punches punch_time is timestamptz and all time columns are VARCHAR(30)
        ALTER TABLE attendance_punches ALTER COLUMN punch_time TYPE TIMESTAMPTZ USING punch_time::timestamptz;
        ALTER TABLE attendance_punches ADD COLUMN IF NOT EXISTS scheduled_in VARCHAR(30);
        ALTER TABLE attendance_punches ADD COLUMN IF NOT EXISTS scheduled_out VARCHAR(30);
        ALTER TABLE attendance_punches ADD COLUMN IF NOT EXISTS actual_in VARCHAR(30);
        ALTER TABLE attendance_punches ADD COLUMN IF NOT EXISTS actual_out VARCHAR(30);
        ALTER TABLE attendance_punches ADD COLUMN IF NOT EXISTS punch_in VARCHAR(30);
        ALTER TABLE attendance_punches ADD COLUMN IF NOT EXISTS punch_out VARCHAR(30);

        -- Ensure daily_attendance time columns are VARCHAR(30)
        ALTER TABLE daily_attendance ALTER COLUMN scheduled_in TYPE VARCHAR(30);
        ALTER TABLE daily_attendance ALTER COLUMN scheduled_out TYPE VARCHAR(30);
        ALTER TABLE daily_attendance ALTER COLUMN actual_in TYPE VARCHAR(30);
        ALTER TABLE daily_attendance ALTER COLUMN actual_out TYPE VARCHAR(30);
        ALTER TABLE daily_attendance ALTER COLUMN first_punch_in TYPE VARCHAR(30);
        ALTER TABLE daily_attendance ALTER COLUMN last_punch_out TYPE VARCHAR(30);
        ALTER TABLE daily_attendance ADD COLUMN IF NOT EXISTS punch_in VARCHAR(30);
        ALTER TABLE daily_attendance ADD COLUMN IF NOT EXISTS punch_out VARCHAR(30);

        CREATE OR REPLACE FUNCTION prevent_attendance_actual_data_wipe()
        RETURNS TRIGGER AS $$
        BEGIN
          -- Normalize/cast first_punch_in if provided as ISO timestamp or unformatted string
          IF NEW.first_punch_in IS NOT NULL THEN
            BEGIN
              IF NEW.first_punch_in::text LIKE '%T%' OR NEW.first_punch_in::text LIKE '%-%' THEN
                NEW.first_punch_in := to_char((NEW.first_punch_in::timestamptz AT TIME ZONE 'Asia/Karachi'), 'HH24:MI:SS');
              ELSIF NEW.first_punch_in::text ~ '^[0-9]{2}:[0-9]{2}(:[0-9]{2})?$' THEN
                IF length(NEW.first_punch_in::text) = 5 THEN
                  NEW.first_punch_in := NEW.first_punch_in::text || ':00';
                END IF;
              END IF;
            EXCEPTION WHEN OTHERS THEN
              -- If unparseable as a time, leave unchanged
            END;
          END IF;

          -- Normalize/cast last_punch_out if provided as ISO timestamp or unformatted string
          IF NEW.last_punch_out IS NOT NULL THEN
            BEGIN
              IF NEW.last_punch_out::text LIKE '%T%' OR NEW.last_punch_out::text LIKE '%-%' THEN
                NEW.last_punch_out := to_char((NEW.last_punch_out::timestamptz AT TIME ZONE 'Asia/Karachi'), 'HH24:MI:SS');
              ELSIF NEW.last_punch_out::text ~ '^[0-9]{2}:[0-9]{2}(:[0-9]{2})?$' THEN
                IF length(NEW.last_punch_out::text) = 5 THEN
                  NEW.last_punch_out := NEW.last_punch_out::text || ':00';
                END IF;
              END IF;
            EXCEPTION WHEN OTHERS THEN
              -- If unparseable as a time, leave unchanged
            END;
          END IF;

          -- If existing record already has actual clock-in data (only during UPDATE)
          IF TG_OP = 'UPDATE' AND OLD.actual_in IS NOT NULL THEN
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
        BEFORE INSERT OR UPDATE ON daily_attendance
        FOR EACH ROW
        EXECUTE FUNCTION prevent_attendance_actual_data_wipe();
      `);
      console.log('[Schema Auto-Sync] Enforced PostgreSQL actual attendance data protection trigger on daily_attendance.');
    } catch (trgAttErr: any) {
      console.warn('[Schema Auto-Sync] Notice during attendance trigger creation:', trgAttErr.message);
    }

    // Case E: Relax any legacy NOT NULL constraints on all loan tables (employee_loans, loan_applications, loan_repayment_schedules, etc.)
    if (canRunDdl) try {
      await client.query(`
        DO $$ 
        DECLARE
            tbl text;
            r RECORD;
        BEGIN
            FOR tbl IN SELECT unnest(ARRAY[
                'employee_loans', 
                'loan_applications', 
                'loan_repayment_schedules', 
                'loan_disbursements', 
                'loan_recoveries', 
                'loan_settlements', 
                'loan_adjustments',
                'salary_advances'
            ]) LOOP
                IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = tbl) THEN
                    FOR r IN (
                        SELECT column_name 
                        FROM information_schema.columns 
                        WHERE table_schema = 'public' 
                          AND table_name = tbl 
                          AND is_nullable = 'NO'
                          AND column_name NOT IN ('id', 'company_id')
                    ) LOOP
                        EXECUTE format('ALTER TABLE %I ALTER COLUMN %I DROP NOT NULL;', tbl, r.column_name);
                    END LOOP;
                END IF;
            END LOOP;

            IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'loan_applications' AND column_name = 'requested_installments') THEN
                ALTER TABLE "loan_applications" ALTER COLUMN "requested_installments" SET DEFAULT 12;
            END IF;

            IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'loan_repayment_schedules' AND column_name = 'installment_amount') THEN
                ALTER TABLE "loan_repayment_schedules" ALTER COLUMN "installment_amount" SET DEFAULT 0.00;
            END IF;
            IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'loan_repayment_schedules' AND column_name = 'paid_amount') THEN
                ALTER TABLE "loan_repayment_schedules" ALTER COLUMN "paid_amount" SET DEFAULT 0.00;
            END IF;

            -- Deduplicate loan_disbursements if multiple disbursement records exist for the same loan
            IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'loan_disbursements') THEN
                DELETE FROM loan_disbursements
                WHERE id IN (
                    SELECT id FROM (
                        SELECT id, ROW_NUMBER() OVER (PARTITION BY loan_id ORDER BY created_at ASC) as rnum
                        FROM loan_disbursements
                    ) t
                    WHERE t.rnum > 1
                );

                -- Sync any employee_loans that already have a recorded disbursement to ACTIVE
                UPDATE employee_loans el
                SET loan_status = 'ACTIVE',
                    disbursed_amount = COALESCE(ld.disbursed_amount, el.approved_amount),
                    disbursement_date = COALESCE(ld.disbursement_date, CURRENT_DATE),
                    updated_at = NOW()
                FROM loan_disbursements ld
                WHERE el.id = ld.loan_id 
                  AND el.loan_status IN ('APPROVED', 'DISBURSEMENT_PENDING');
            END IF;
        END $$;
      `);
      console.log('[Schema Auto-Sync] Enforced legacy column nullability safety across all loan tables.');
    } catch (legErr: any) {
      console.warn('[Schema Auto-Sync] Notice during legacy column relaxation on loan tables:', legErr.message);
    }

    // Case F: device_sync_logs TIMESTAMPTZ migration and nullable foreign keys
    if (canRunDdl) try {
      await client.query(`
        DO $$ 
        BEGIN
          IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'device_sync_logs') THEN
            -- Alter start_time
            IF EXISTS (
              SELECT 1 FROM information_schema.columns 
              WHERE table_name = 'device_sync_logs' AND column_name = 'start_time' AND data_type = 'time without time zone'
            ) THEN
              ALTER TABLE device_sync_logs ALTER COLUMN start_time TYPE TIMESTAMPTZ USING (CURRENT_DATE + start_time)::timestamptz;
            ELSE
              ALTER TABLE device_sync_logs ALTER COLUMN start_time TYPE TIMESTAMPTZ USING start_time::timestamptz;
            END IF;

            -- Alter end_time
            IF EXISTS (
              SELECT 1 FROM information_schema.columns 
              WHERE table_name = 'device_sync_logs' AND column_name = 'end_time' AND data_type = 'time without time zone'
            ) THEN
              ALTER TABLE device_sync_logs ALTER COLUMN end_time TYPE TIMESTAMPTZ USING (CURRENT_DATE + end_time)::timestamptz;
            ELSE
              ALTER TABLE device_sync_logs ALTER COLUMN end_time TYPE TIMESTAMPTZ USING end_time::timestamptz;
            END IF;

            ALTER TABLE device_sync_logs ALTER COLUMN device_id DROP NOT NULL;
            ALTER TABLE device_sync_logs ALTER COLUMN connector_id DROP NOT NULL;
          END IF;

          -- Provide biometric_devices compatibility view pointing to attendance_devices
          IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'attendance_devices') THEN
            CREATE OR REPLACE VIEW biometric_devices AS SELECT * FROM attendance_devices;
          END IF;
        END $$;
      `);
      console.log('[Schema Auto-Sync] Enforced device_sync_logs TIMESTAMPTZ and nullable device_id/connector_id columns.');
    } catch (syncLogErr: any) {
      console.warn('[Schema Auto-Sync] Notice during device_sync_logs migration:', syncLogErr.message);
    }

    // Case G: Allow organizational master standards (departments, designations, grades, positions, etc.) to be shared/global across all companies
    try {
      if (canRunDdl) {
      await client.query(`
        DO $$ 
        DECLARE
          t text;
        BEGIN
          FOR t IN SELECT unnest(ARRAY[
            'locations',
            'departments',
            'sections',
            'designations',
            'grades',
            'job_positions',
            'cost_centres',
            'employee_categories',
            'employment_types',
            'shifts',
            'work_calendars',
            'salary_structures',
            'leave_types',
            'leave_policies'
          ]) LOOP
            IF EXISTS (
              SELECT 1 FROM information_schema.columns 
              WHERE table_schema = 'public' AND table_name = t AND column_name = 'company_id' AND is_nullable = 'NO'
            ) THEN
              EXECUTE format('ALTER TABLE %I ALTER COLUMN company_id DROP NOT NULL;', t);
            END IF;
          END LOOP;

          FOR t IN SELECT unnest(ARRAY[
            'job_positions',
            'cost_centres',
            'shifts',
            'sections',
            'work_calendars'
          ]) LOOP
            IF EXISTS (
              SELECT 1 FROM information_schema.columns 
              WHERE table_schema = 'public' AND table_name = t AND column_name = 'location_id' AND is_nullable = 'NO'
            ) THEN
              EXECUTE format('ALTER TABLE %I ALTER COLUMN location_id DROP NOT NULL;', t);
            END IF;
          END LOOP;

          -- Ensure weekly_off_swaps table exists for paired rest-day substitutions
          CREATE TABLE IF NOT EXISTS weekly_off_swaps (
            id uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
            batch_id uuid NOT NULL,
            company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
            employee_id uuid NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
            original_off_date date NOT NULL,
            substitute_off_date date NOT NULL,
            shift_id uuid REFERENCES shifts(id) ON DELETE SET NULL,
            reason_type varchar(40) NOT NULL DEFAULT 'OTHER',
            reason text,
            status varchar(20) NOT NULL DEFAULT 'ACTIVE',
            created_at timestamp with time zone NOT NULL DEFAULT now(),
            updated_at timestamp with time zone NOT NULL DEFAULT now(),
            created_by uuid REFERENCES users(id),
            cancelled_at timestamp with time zone,
            cancelled_by uuid REFERENCES users(id),
            cancel_reason text
          );
          CREATE INDEX IF NOT EXISTS idx_weekly_off_swaps_emp_orig ON weekly_off_swaps(employee_id, original_off_date);
          CREATE INDEX IF NOT EXISTS idx_weekly_off_swaps_emp_sub ON weekly_off_swaps(employee_id, substitute_off_date);
          CREATE INDEX IF NOT EXISTS idx_weekly_off_swaps_batch ON weekly_off_swaps(batch_id);
          CREATE INDEX IF NOT EXISTS idx_weekly_off_swaps_company_status ON weekly_off_swaps(company_id, status);

          -- Requisition approvals legacy column nullability safety & default values
          IF EXISTS (
            SELECT 1 FROM information_schema.columns 
            WHERE table_schema = 'public' AND table_name = 'requisition_approvals' AND column_name = 'approver_id' AND is_nullable = 'NO'
          ) THEN
            ALTER TABLE requisition_approvals ALTER COLUMN approver_id DROP NOT NULL;
          END IF;
          IF EXISTS (
            SELECT 1 FROM information_schema.columns 
            WHERE table_schema = 'public' AND table_name = 'requisition_approvals' AND column_name = 'approval_level' AND is_nullable = 'NO'
          ) THEN
            ALTER TABLE requisition_approvals ALTER COLUMN approval_level DROP NOT NULL;
          END IF;
          IF EXISTS (
            SELECT 1 FROM information_schema.columns 
            WHERE table_schema = 'public' AND table_name = 'requisition_approvals' AND column_name = 'status' AND is_nullable = 'NO'
          ) THEN
            ALTER TABLE requisition_approvals ALTER COLUMN status DROP NOT NULL;
          END IF;
          IF EXISTS (
            SELECT 1 FROM information_schema.columns 
            WHERE table_schema = 'public' AND table_name = 'requisition_approvals' AND column_name = 'action_date'
          ) THEN
            ALTER TABLE requisition_approvals ALTER COLUMN action_date SET DEFAULT now();
          END IF;
          IF EXISTS (
            SELECT 1 FROM information_schema.columns 
            WHERE table_schema = 'public' AND table_name = 'requisition_approvals' AND column_name = 'level_order'
          ) THEN
            ALTER TABLE requisition_approvals ALTER COLUMN level_order SET DEFAULT 1;
          END IF;
          IF EXISTS (
            SELECT 1 FROM information_schema.columns 
            WHERE table_schema = 'public' AND table_name = 'requisition_approvals' AND column_name = 'level_name'
          ) THEN
            ALTER TABLE requisition_approvals ALTER COLUMN level_name SET DEFAULT 'Management Approval';
          END IF;
        END $$;
      `);
      console.log('[Schema Auto-Sync] Enforced nullable company_id for shared master standards and requisition_approvals safety.');
      }

      // Auto-link users and employees by email/userId to ensure company_id and employee_id are populated
      await client.query(`
        UPDATE users u 
        SET company_id = e.company_id, employee_id = e.id 
        FROM employees e 
        WHERE (e.user_id = u.id OR LOWER(e.official_email) = LOWER(u.email) OR LOWER(e.personal_email) = LOWER(u.email)) 
          AND (u.company_id IS NULL OR u.employee_id IS NULL);

        UPDATE employees e 
        SET user_id = u.id 
        FROM users u 
        WHERE (LOWER(e.official_email) = LOWER(u.email) OR LOWER(e.personal_email) = LOWER(u.email)) 
          AND e.user_id IS NULL;
      `);
      console.log('[Schema Auto-Sync] Linked user accounts to employee profiles and company assignments.');
    } catch (sharedErr: any) {
      console.warn('[Schema Auto-Sync] Notice during master standards relaxation:', sharedErr.message);
    }

    // Case H: Pre-populate standard shared categories for Employee Relations & Grievances (Phase 13)
    try {
      if (existingTables.has('er_categories')) {
        const catCountRes = await client.query(`SELECT COUNT(*)::int as cnt FROM er_categories;`);
        if (catCountRes.rows[0]?.cnt === 0) {
          await client.query(`
            INSERT INTO er_categories (id, category_code, category_name, category_type, description, default_sla_days, confidentiality_default, status)
            VALUES 
              (gen_random_uuid(), 'CAT-COND', 'Workplace Conduct & Behaviour', 'COMPLAINT', 'Issues relating to professional demeanor, insubordination, or abusive language', 5, 'CONFIDENTIAL', 'ACTIVE'),
              (gen_random_uuid(), 'CAT-HARS', 'Harassment & Anti-Bullying', 'COMPLAINT', 'Protection against discrimination, verbal, physical or sexual harassment', 3, 'HIGHLY_CONFIDENTIAL', 'ACTIVE'),
              (gen_random_uuid(), 'CAT-COMP', 'Compensation & Benefits Dispute', 'GRIEVANCE', 'Disputes regarding salary computations, allowances, overtime or deductions', 7, 'NORMAL', 'ACTIVE'),
              (gen_random_uuid(), 'CAT-WORK', 'Working Conditions & Occupational Health', 'GRIEVANCE', 'Facility cleanliness, ergonomics, physical safety and workplace amenities', 7, 'NORMAL', 'ACTIVE'),
              (gen_random_uuid(), 'CAT-PEER', 'Interpersonal / Peer Conflict', 'CONFLICT', 'Friction between coworkers, team communication breakdown or coordination disputes', 5, 'CONFIDENTIAL', 'ACTIVE'),
              (gen_random_uuid(), 'CAT-SUPV', 'Employee vs Supervisor Conflict', 'CONFLICT', 'Disagreements regarding task allocation, workload or performance expectations', 5, 'CONFIDENTIAL', 'ACTIVE'),
              (gen_random_uuid(), 'CAT-CNS-PERF', 'Performance & Goal Coaching', 'COUNSELLING', 'Structured counselling regarding missed targets, quality slips or capability development', 14, 'CONFIDENTIAL', 'ACTIVE'),
              (gen_random_uuid(), 'CAT-CNS-ATTN', 'Attendance & Punctuality Counselling', 'COUNSELLING', 'Discussion on habitual tardiness, unannounced leave, or adherence to shift schedule', 10, 'CONFIDENTIAL', 'ACTIVE'),
              (gen_random_uuid(), 'CAT-FDBK-GEN', 'General Workplace Feedback & Suggestions', 'FEEDBACK', 'Suggestions for operational improvement, culture enhancement, or employee wellness', 14, 'NORMAL', 'ACTIVE'),
              (gen_random_uuid(), 'CAT-FDBK-POL', 'HR Policy & Process Feedback', 'FEEDBACK', 'Employee feedback and recommendations on company guidelines and standard operating procedures', 14, 'NORMAL', 'ACTIVE');
          `);
          console.log('[Schema Auto-Sync] Seeded standard Employee Relations & Grievances categories.');
        }
      }
    } catch (erSeedErr: any) {
      console.warn('[Schema Auto-Sync] Notice during ER categories seed:', erSeedErr.message);
    }

    // Case I: Pre-populate standard shared categories for Discipline & Disciplinary Management (Phase 14)
    try {
      if (existingTables.has('discipline_misconduct_categories')) {
        const discCatCountRes = await client.query(`SELECT COUNT(*)::int as cnt FROM discipline_misconduct_categories;`);
        if (discCatCountRes.rows[0]?.cnt === 0) {
          await client.query(`
            INSERT INTO discipline_misconduct_categories (id, category_code, category_name, severity, description, default_sla_days, show_cause_required_default, investigation_required_default, confidentiality_default, status)
            VALUES 
              (gen_random_uuid(), 'MISC-ATTN-LATE', 'Habitual Tardiness & Late Arrival', 'MINOR', 'Repeated failure to report to work on time without valid justification', 7, false, false, 'CONFIDENTIAL', 'ACTIVE'),
              (gen_random_uuid(), 'MISC-ATTN-AWOL', 'Unauthorized Absence / Job Abandonment', 'MAJOR', 'Absence from duty without prior approval or submission of leave application for more than 3 consecutive days', 10, true, false, 'CONFIDENTIAL', 'ACTIVE'),
              (gen_random_uuid(), 'MISC-COND-INSUB', 'Insubordination & Refusal of Lawful Instruction', 'MAJOR', 'Willful refusal to carry out reasonable and lawful orders given by authorized supervisors or management', 10, true, true, 'CONFIDENTIAL', 'ACTIVE'),
              (gen_random_uuid(), 'MISC-COND-VIOL', 'Workplace Violence & Physical Altercation', 'GROSS_MISCONDUCT', 'Engaging in physical fighting, threats of bodily harm, assault or dangerous behavior on company premises', 5, true, true, 'HIGHLY_CONFIDENTIAL', 'ACTIVE'),
              (gen_random_uuid(), 'MISC-COND-HARS', 'Harassment, Abuse & Bullying', 'GROSS_MISCONDUCT', 'Sexual harassment, racial or religious discrimination, intimidation, or verbal abuse of any colleague', 5, true, true, 'HIGHLY_CONFIDENTIAL', 'ACTIVE'),
              (gen_random_uuid(), 'MISC-INT-THEFT', 'Theft, Embezzlement & Fraud', 'GROSS_MISCONDUCT', 'Misappropriation of company funds, stealing tools/equipment, forging attendance or expense claims', 7, true, true, 'RESTRICTED', 'ACTIVE'),
              (gen_random_uuid(), 'MISC-INT-BREACH', 'Breach of Confidentiality & Data Theft', 'MAJOR', 'Unauthorized disclosure, copying or distribution of proprietary trade secrets, employee records or client data', 7, true, true, 'RESTRICTED', 'ACTIVE'),
              (gen_random_uuid(), 'MISC-PROP-DMG', 'Willful Damage to Company Property', 'MAJOR', 'Intentional damage, destruction, or gross negligence resulting in breakdown of company assets or vehicles', 10, true, false, 'CONFIDENTIAL', 'ACTIVE'),
              (gen_random_uuid(), 'MISC-SFTY-VIOL', 'Gross Safety / PPE Non-Compliance', 'MAJOR', 'Deliberate bypass of machine safety guards, smoking in hazardous areas, or non-compliance with critical OSHA standards', 7, true, false, 'CONFIDENTIAL', 'ACTIVE'),
              (gen_random_uuid(), 'MISC-DRUG-ALC', 'Substance Abuse & Intoxication on Duty', 'GROSS_MISCONDUCT', 'Possession, consumption, or being under the influence of illegal drugs or alcohol during working hours', 5, true, true, 'HIGHLY_CONFIDENTIAL', 'ACTIVE'),
              (gen_random_uuid(), 'MISC-GEN-CODE', 'Violation of General Company Code of Conduct', 'MODERATE', 'Non-adherence to dress code, internet abuse, conflict of interest, or unauthorized outside employment', 14, false, false, 'NORMAL', 'ACTIVE');
          `);
          console.log('[Schema Auto-Sync] Seeded standard Disciplinary Misconduct categories.');
        }
      }
    } catch (discSeedErr: any) {
      console.warn('[Schema Auto-Sync] Notice during Disciplinary categories seed:', discSeedErr.message);
    }

    // Case J: Pre-populate standard Clearance Departments for Separation Management (Phase 15)
    try {
      if (existingTables.has('separation_clearance_departments')) {
        const deptCountRes = await client.query(`SELECT COUNT(*)::int as cnt FROM separation_clearance_departments;`);
        if (deptCountRes.rows[0]?.cnt === 0) {
          await client.query(`
            INSERT INTO separation_clearance_departments (id, department_code, department_name, default_assignee_role, standard_checklist_json, display_order, is_active)
            VALUES
              (gen_random_uuid(), 'LINE_MANAGER', 'Reporting Manager / Operations', 'MANAGER', '["Knowledge transfer completed","Handover of active projects & client files","Handover of physical work tools/cabinet keys","Confirmation of last working date"]', 1, true),
              (gen_random_uuid(), 'HR', 'Human Resources', 'HR_MANAGER', '["Exit interview completed or formally declined","Leave balance audited for encashment","Medical insurance cancellation initiated","Original documents/files returned to employee"]', 2, true),
              (gen_random_uuid(), 'IT', 'Information Technology', 'IT_ADMIN', '["Company email & Google Workspace account suspended","ERP & HRMS system credentials revoked","Laptop, charger, monitor & peripherals inspected & received","VPN, 2FA tokens & digital certificates revoked"]', 3, true),
              (gen_random_uuid(), 'FINANCE_ACCOUNTS', 'Finance & Accounts', 'FINANCE_OFFICER', '["Outstanding company loan balance verified","Salary advances verified & balanced","Petty cash & travel expense imprests settled","Final tax adjustment computed"]', 4, true),
              (gen_random_uuid(), 'ADMIN_FACILITIES', 'Administration & Facilities', 'ADMIN_OFFICER', '["Physical employee ID badge surrendered","Biometric fingerprint/face enrollment deregistered","Office locker/drawer keys handed over","Company sim card / mobile handset returned"]', 5, true),
              (gen_random_uuid(), 'COMPANY_ASSETS', 'Assets & Equipment Custodian', 'ASSET_MANAGER', '["Company vehicle & fuel card returned & inspected","Toolbox, diagnostic meters, machinery accessories returned","Asset clearance request formally signed off in Asset Module"]', 6, true),
              (gen_random_uuid(), 'STORES_INVENTORY', 'Stores & Inventory', 'STORE_INCHARGE', '["Consumable tools return verified","Safety harness, specialized PPE & safety boots returned","Material requisition authority cancelled"]', 7, true),
              (gen_random_uuid(), 'SECURITY', 'Security & Gate Control', 'SECURITY_OFFICER', '["Security gate pass card returned","Vehicle windscreen entry sticker removed","Permanent contractor/worker gate blacklist check"]', 8, true);
          `);
          console.log('[Schema Auto-Sync] Seeded standard Separation Clearance departments.');
        }
      }
    } catch (sepSeedErr: any) {
      console.warn('[Schema Auto-Sync] Notice during Separation clearance departments seed:', sepSeedErr.message);
    }

    // Case K: Relax legacy NOT NULL constraints & convert legacy varchar UUID columns on Leave tables
    if (canRunDdl) try {
      await client.query(`
        DO $$
        DECLARE
          col_pair text[];
          t_name text;
          c_name text;
        BEGIN
          IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'leave_approval_history' AND column_name = 'approver_user_id' AND is_nullable = 'NO') THEN
            ALTER TABLE leave_approval_history ALTER COLUMN approver_user_id DROP NOT NULL;
          END IF;
          IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'leave_approval_history' AND column_name = 'action_at') THEN
            ALTER TABLE leave_approval_history ALTER COLUMN action_at SET DEFAULT now();
          END IF;
          IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'leave_approval_history' AND column_name = 'action_date') THEN
            ALTER TABLE leave_approval_history ALTER COLUMN action_date SET DEFAULT now();
            IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'leave_approval_history' AND column_name = 'action_at') THEN
              UPDATE leave_approval_history SET action_date = COALESCE(action_at, now()) WHERE action_date IS NULL;
            ELSE
              UPDATE leave_approval_history SET action_date = now() WHERE action_date IS NULL;
            END IF;
          END IF;
          IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'leave_types' AND column_name = 'type_code' AND is_nullable = 'NO') THEN
            ALTER TABLE leave_types ALTER COLUMN type_code DROP NOT NULL;
          END IF;
          IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'leave_types' AND column_name = 'type_name' AND is_nullable = 'NO') THEN
            ALTER TABLE leave_types ALTER COLUMN type_name DROP NOT NULL;
          END IF;
          IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'leave_adjustments' AND column_name = 'days' AND is_nullable = 'NO') THEN
            ALTER TABLE leave_adjustments ALTER COLUMN days DROP NOT NULL;
          END IF;
          IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'leave_adjustments' AND column_name = 'authorized_by' AND is_nullable = 'NO') THEN
            ALTER TABLE leave_adjustments ALTER COLUMN authorized_by DROP NOT NULL;
          END IF;
          IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'leave_encashments' AND column_name = 'days_to_encash' AND is_nullable = 'NO') THEN
            ALTER TABLE leave_encashments ALTER COLUMN days_to_encash DROP NOT NULL;
          END IF;
          IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'leave_approval_history' AND column_name = 'approver_user_id') THEN
            UPDATE leave_approval_history SET approver_user_id = approver_id WHERE approver_user_id IS NULL AND approver_id IS NOT NULL;
          END IF;
          -- Ensure leave and daily_attendance string columns match Drizzle widths (prevents legacy VARCHAR(30) overflows)
          DECLARE
            v_col RECORD;
          BEGIN
            FOR v_col IN
              SELECT * FROM (VALUES
                ('leave_applications', 'application_number', 50, 'VARCHAR(50)'),
                ('leave_applications', 'contact_during_leave', 100, 'VARCHAR(100)'),
                ('leave_applications', 'status', 30, 'VARCHAR(30)'),
                ('leave_applications', 'approval_status', 30, 'VARCHAR(30)'),
                ('leave_applications', 'half_day_type', 20, 'VARCHAR(20)'),
                ('leave_applications', 'reason', 500, 'TEXT'),
                ('leave_applications', 'approval_remarks', 500, 'TEXT'),
                ('leave_application_days', 'day_type', 30, 'VARCHAR(30)'),
                ('leave_application_days', 'holiday_or_off_reason', 150, 'VARCHAR(150)'),
                ('leave_approval_history', 'level_name', 100, 'VARCHAR(100)'),
                ('leave_approval_history', 'action', 30, 'VARCHAR(30)'),
                ('leave_approval_history', 'previous_status', 30, 'VARCHAR(30)'),
                ('leave_approval_history', 'new_status', 30, 'VARCHAR(30)'),
                ('leave_approval_history', 'comments', 500, 'TEXT'),
                ('leave_transactions', 'transaction_type', 50, 'VARCHAR(50)'),
                ('leave_transactions', 'reference_type', 50, 'VARCHAR(50)'),
                ('leave_transactions', 'remarks', 500, 'TEXT'),
                ('daily_attendance', 'attendance_status', 30, 'VARCHAR(30)'),
                ('daily_attendance', 'attendance_source', 30, 'VARCHAR(30)'),
                ('daily_attendance', 'leave_type_code', 50, 'VARCHAR(50)'),
                ('daily_attendance', 'remarks', 500, 'TEXT')
              ) AS t(tbl, col, min_len, target_type)
            LOOP
              IF EXISTS (
                SELECT 1 FROM information_schema.columns
                WHERE table_schema = 'public'
                  AND table_name = v_col.tbl
                  AND column_name = v_col.col
                  AND character_maximum_length IS NOT NULL
                  AND character_maximum_length < v_col.min_len
              ) THEN
                BEGIN
                  EXECUTE format('ALTER TABLE %I ALTER COLUMN %I TYPE %s', v_col.tbl, v_col.col, v_col.target_type);
                EXCEPTION WHEN OTHERS THEN
                  RAISE NOTICE 'Skipped widening %.% to %: %', v_col.tbl, v_col.col, v_col.target_type, SQLERRM;
                END;
              END IF;
            END LOOP;
          END;

          -- Normalize legacy character varying UUID columns in leave_* tables to proper uuid type
          FOREACH col_pair SLICE 1 IN ARRAY ARRAY[
            ['leave_transactions', 'created_by'],
            ['leave_transactions', 'reference_id'],
            ['leave_accruals', 'processed_by'],
            ['leave_policies', 'created_by'],
            ['leave_years', 'closed_by'],
            ['leave_years', 'created_by'],
            ['leave_adjustments', 'approved_by'],
            ['leave_adjustments', 'rejected_by']
          ] LOOP
            t_name := col_pair[1];
            c_name := col_pair[2];
            IF EXISTS (
              SELECT 1 FROM information_schema.columns
              WHERE table_schema = 'public'
                AND table_name = t_name
                AND column_name = c_name
                AND data_type <> 'uuid'
            ) THEN
              EXECUTE format(
                'ALTER TABLE %I ALTER COLUMN %I TYPE uuid USING (CASE WHEN trim(coalesce(%I::text, '''')) ~* ''^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'' THEN trim(%I::text)::uuid ELSE NULL END);',
                t_name, c_name, c_name, c_name
              );
            END IF;
          END LOOP;
        END $$;
      `);
      console.log('[Schema Auto-Sync] Enforced nullable legacy columns and uuid types across leave tables.');
    } catch (leaveMigErr: any) {
      console.warn('[Schema Auto-Sync] Notice during leave table migration:', leaveMigErr.message);
    }

    // Case L: Ensure payroll_settings Cash income-tax exemption default & sync bulk-imported payment methods
    try {
      await client.query(`
        DO $$
        BEGIN
          IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'payroll_settings' AND column_name = 'exempt_cash_salary_from_income_tax') THEN
            UPDATE payroll_settings SET exempt_cash_salary_from_income_tax = true WHERE exempt_cash_salary_from_income_tax IS NULL;
          END IF;

          -- Sync bulk-imported employee_compensation rows that defaulted to ONLINE_TRANSFER when Employee Master specifies CASH or CROSS_CHEQUE
          IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'employee_compensation') THEN
            UPDATE employee_compensation ec
            SET payment_method = UPPER(TRIM(e.salary_payment_method)),
                updated_at = NOW()
            FROM employees e
            WHERE ec.employee_id = e.id
              AND ec.is_current = true
              AND UPPER(TRIM(ec.payment_method)) = 'ONLINE_TRANSFER'
              AND COALESCE(ec.cash_salary_allocation, 0) = 0
              AND UPPER(TRIM(COALESCE(e.salary_payment_method, ''))) IN ('CASH', 'CROSS_CHEQUE')
              AND COALESCE(ec.remarks, '') LIKE 'Imported via Bulk Data Uploader%';
          END IF;
        END $$;
      `);
      console.log('[Schema Auto-Sync] Verified payroll Cash tax-exemption setting and synced bulk-imported disbursement methods.');
    } catch (paySyncErr: any) {
      console.warn('[Schema Auto-Sync] Notice during payroll payment-method sync:', paySyncErr.message);
    }

    // Case M: Ensure unique indexes/constraints on Phase 3B recruitment assessment tables (for existing databases)
    if (canRunDdl) try {
      await client.query(`
        DO $$
        BEGIN
          IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'recruitment_assessment_categories') THEN
            DELETE FROM recruitment_assessment_categories a
            USING recruitment_assessment_categories b
            WHERE a.ctid > b.ctid AND a.category_code = b.category_code;
            CREATE UNIQUE INDEX IF NOT EXISTS uq_rec_cat_code ON recruitment_assessment_categories (category_code);
            CREATE INDEX IF NOT EXISTS idx_rec_cat_active ON recruitment_assessment_categories (is_active);
          END IF;

          IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'recruitment_questionnaires') THEN
            CREATE UNIQUE INDEX IF NOT EXISTS uq_rec_questionnaire_code ON recruitment_questionnaires (questionnaire_code);
          END IF;

          IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'candidate_test_assignments') THEN
            CREATE UNIQUE INDEX IF NOT EXISTS uq_cta_assignment_number ON candidate_test_assignments (assignment_number);
            CREATE UNIQUE INDEX IF NOT EXISTS uq_cta_access_token ON candidate_test_assignments (access_token);
            CREATE UNIQUE INDEX IF NOT EXISTS uq_cta_access_token_hash ON candidate_test_assignments (access_token_hash);
          END IF;

          IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'candidate_test_attempts') THEN
            CREATE UNIQUE INDEX IF NOT EXISTS uq_ctat_submission_ref ON candidate_test_attempts (submission_ref);
          END IF;

          IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'recruitment_comparison_configs') THEN
            CREATE UNIQUE INDEX IF NOT EXISTS uq_rcc_vacancy_id ON recruitment_comparison_configs (vacancy_id);
          END IF;
        END $$;
      `);
      console.log('[Schema Auto-Sync] Verified unique indexes on recruitment assessment & testing tables.');
    } catch (recIdxErr: any) {
      console.warn('[Schema Auto-Sync] Notice ensuring recruitment assessment indexes:', recIdxErr.message);
    }

    // Normalize existing settled/closed/separated employees to employment_status = 'INACTIVE'
    // (separation method remains preserved in separation_cases.separation_type and employee_status_history)
    try {
      await client.query(`
        DO $$
        DECLARE
          rec RECORD;
          sep_method TEXT;
        BEGIN
          IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'employees') THEN
            FOR rec IN
              SELECT DISTINCT
                e.id,
                e.employment_status,
                e.status,
                e.last_working_date
              FROM employees e
              WHERE
                (
                  e.employment_status IN ('RESIGNED', 'TERMINATED', 'DISMISSED', 'RETIRED', 'CONTRACT_EXPIRED', 'FORMER_EMPLOYEE')
                )
                OR (
                  e.status = 'INACTIVE'
                  AND e.employment_status <> 'INACTIVE'
                  AND e.employment_status <> 'DECEASED'
                )
                OR (
                  e.employment_status <> 'INACTIVE'
                  AND e.employment_status <> 'DECEASED'
                  AND EXISTS (
                    SELECT 1
                    FROM separation_cases sc
                    LEFT JOIN separation_final_settlements sfs ON sfs.case_id = sc.id
                    WHERE sc.employee_id = e.id
                      AND (
                        sc.status = 'COMPLETED'
                        OR sc.current_stage IN ('SETTLEMENT_PAID', 'CLOSED')
                        OR sfs.status = 'PAYMENT_PROCESSED'
                      )
                      AND NOT EXISTS (
                        SELECT 1
                        FROM employee_status_history h
                        WHERE h.employee_id = e.id
                          AND h.new_status IN ('ACTIVE', 'PROBATION', 'CONFIRMED')
                          AND h.change_reason ILIKE '%rehire%'
                          AND h.created_at > GREATEST(sc.updated_at, COALESCE(sfs.updated_at, sc.updated_at))
                      )
                  )
                )
            LOOP
              SELECT sc.separation_type INTO sep_method
              FROM separation_cases sc
              WHERE sc.employee_id = rec.id
              ORDER BY sc.created_at DESC
              LIMIT 1;

              UPDATE employees
              SET
                employment_status = 'INACTIVE',
                status = 'INACTIVE',
                updated_at = NOW()
              WHERE id = rec.id;

              IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'employee_status_history') THEN
                INSERT INTO employee_status_history (
                  employee_id,
                  previous_status,
                  new_status,
                  change_reason,
                  effective_date,
                  remarks
                ) VALUES (
                  rec.id,
                  rec.employment_status,
                  'INACTIVE',
                  'Normalized settled/separated employment status to INACTIVE' || CASE WHEN sep_method IS NOT NULL THEN ' (Method: ' || sep_method || ')' ELSE '' END,
                  COALESCE(rec.last_working_date, CURRENT_DATE),
                  'Previous employment status: ' || COALESCE(rec.employment_status, 'UNKNOWN') || CASE WHEN sep_method IS NOT NULL THEN '. Separation method preserved in separation case: ' || sep_method ELSE '' END
                );
              END IF;
            END LOOP;
          END IF;
        END $$;
      `);
      console.log('[Schema Auto-Sync] Verified settled/separated employees are normalized to INACTIVE.');
    } catch (normErr: any) {
      console.warn('[Schema Auto-Sync] Notice normalizing settled employees to INACTIVE:', normErr.message);
    }

    if (addedTables.length > 0 || addedColumns.length > 0) {
      console.log(`[Schema Auto-Sync] Complete: ${addedTables.length} table(s) created, ${addedColumns.length} column(s) added.`);
    } else {
      console.log('[Schema Auto-Sync] All tables and columns are up-to-date with Drizzle schema.');
    }

    return { addedTables, addedColumns };
  } finally {
    client.release();
    await pool.end();
  }
}

// Allow direct CLI execution: `npx tsx src/db/autoSyncSchema.ts`
if (process.argv[1] && process.argv[1].endsWith('autoSyncSchema.ts')) {
  autoSyncSchema()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('[Schema Auto-Sync] Fatal error:', err);
      process.exit(1);
    });
}
