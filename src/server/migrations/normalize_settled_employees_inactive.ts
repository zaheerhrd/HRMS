import { db } from '../../db/index.ts';
import { sql } from 'drizzle-orm';

/**
 * Idempotent migration to normalize all settled / closed / legacy separated employees
 * to employment_status = 'INACTIVE' and status = 'INACTIVE'.
 *
 * The separation method (RESIGNATION, TERMINATION, DISMISSAL, RETIREMENT, CONTRACT_EXPIRY, etc.)
 * remains preserved in `separation_cases.separation_type` and logged in `employee_status_history`.
 *
 * Rehired employees (with a newer REHIRE status history entry) are safely skipped.
 *
 * Run manually via: npx tsx src/server/migrations/normalize_settled_employees_inactive.ts
 */
async function run() {
  console.log('Normalizing settled/separated employee employment statuses to INACTIVE...');

  const result = await db.execute(sql`
    DO $$
    DECLARE
      rec RECORD;
      sep_method TEXT;
      updated_count INTEGER := 0;
    BEGIN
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

        updated_count := updated_count + 1;
      END LOOP;

      RAISE NOTICE 'Normalized % employee record(s) to INACTIVE.', updated_count;
    END $$;
  `);

  console.log('Normalization complete.', result ? '' : '');
}

run()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('Normalization failed:', err);
    process.exit(1);
  });
