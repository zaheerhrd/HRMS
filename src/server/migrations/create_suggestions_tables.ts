import dotenv from 'dotenv';
dotenv.config();
import { Pool } from 'pg';

const pool = new Pool({
  host: process.env.SQL_HOST || process.env.DB_HOST || 'localhost',
  port: Number(process.env.SQL_PORT || process.env.DB_PORT || 5432),
  user: process.env.SQL_USER || process.env.DB_USER || 'postgres',
  password: String(process.env.DB_PASSWORD || 'zaheerhr'),
  database: process.env.SQL_DB_NAME || process.env.DB_NAME || 'HRMS',
});

async function runMigration() {
  const client = await pool.connect();
  try {
    console.log('[Migration] Creating Suggestion Box tables in PostgreSQL...');
    await client.query('BEGIN;');

    // 1. suggestions table
    await client.query(`
      CREATE TABLE IF NOT EXISTS suggestions (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        ref_number VARCHAR(50) NOT NULL UNIQUE,
        tracking_token VARCHAR(100) NOT NULL,
        company_id UUID REFERENCES companies(id) ON DELETE CASCADE,
        employee_id UUID REFERENCES employees(id) ON DELETE SET NULL,
        is_anonymous BOOLEAN NOT NULL DEFAULT FALSE,
        title VARCHAR(255) NOT NULL,
        category VARCHAR(100) NOT NULL DEFAULT 'GENERAL_SUGGESTIONS',
        description TEXT NOT NULL,
        problem_identified TEXT,
        proposed_solution TEXT,
        expected_benefits TEXT,
        target_department_id UUID REFERENCES departments(id) ON DELETE SET NULL,
        priority VARCHAR(20) NOT NULL DEFAULT 'MEDIUM',
        status VARCHAR(50) NOT NULL DEFAULT 'SUBMITTED',
        assigned_to_department_id UUID REFERENCES departments(id) ON DELETE SET NULL,
        assigned_to_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
        assigned_date TIMESTAMP WITH TIME ZONE,
        target_implementation_date DATE,
        actual_implementation_date DATE,
        implementation_status VARCHAR(50) DEFAULT 'NOT_STARTED',
        implementation_notes TEXT,
        attachments_json JSONB,
        created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_suggestions_ref ON suggestions(ref_number);
      CREATE INDEX IF NOT EXISTS idx_suggestions_company ON suggestions(company_id);
      CREATE INDEX IF NOT EXISTS idx_suggestions_employee ON suggestions(employee_id);
      CREATE INDEX IF NOT EXISTS idx_suggestions_status ON suggestions(status);
      CREATE INDEX IF NOT EXISTS idx_suggestions_category ON suggestions(category);
      CREATE INDEX IF NOT EXISTS idx_suggestions_anonymous ON suggestions(is_anonymous);
      CREATE INDEX IF NOT EXISTS idx_suggestions_created ON suggestions(created_at);
    `);

    // 2. suggestion_evaluations table
    await client.query(`
      CREATE TABLE IF NOT EXISTS suggestion_evaluations (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        suggestion_id UUID NOT NULL REFERENCES suggestions(id) ON DELETE CASCADE,
        evaluator_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
        feasibility VARCHAR(50) NOT NULL,
        estimated_implementation_cost NUMERIC(14, 2),
        expected_cost_savings NUMERIC(14, 2),
        expected_productivity_improvement TEXT,
        expected_quality_improvement TEXT,
        safety_welfare_impact TEXT,
        implementation_complexity VARCHAR(30),
        evaluation_comments TEXT NOT NULL,
        final_recommendation VARCHAR(50) NOT NULL,
        evaluated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_sug_eval_suggestion ON suggestion_evaluations(suggestion_id);
      CREATE INDEX IF NOT EXISTS idx_sug_eval_user ON suggestion_evaluations(evaluator_user_id);
    `);

    // 3. suggestion_status_history table
    await client.query(`
      CREATE TABLE IF NOT EXISTS suggestion_status_history (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        suggestion_id UUID NOT NULL REFERENCES suggestions(id) ON DELETE CASCADE,
        action VARCHAR(100) NOT NULL,
        previous_status VARCHAR(50),
        new_status VARCHAR(50) NOT NULL,
        changed_by_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
        notes TEXT,
        changed_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_sug_hist_suggestion ON suggestion_status_history(suggestion_id);
      CREATE INDEX IF NOT EXISTS idx_sug_hist_date ON suggestion_status_history(changed_at);
    `);

    // 4. suggestion_communications table
    await client.query(`
      CREATE TABLE IF NOT EXISTS suggestion_communications (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        suggestion_id UUID NOT NULL REFERENCES suggestions(id) ON DELETE CASCADE,
        sender_type VARCHAR(20) NOT NULL DEFAULT 'HR',
        sender_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
        is_internal_note BOOLEAN NOT NULL DEFAULT FALSE,
        message_text TEXT NOT NULL,
        created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_sug_comm_suggestion ON suggestion_communications(suggestion_id);
      CREATE INDEX IF NOT EXISTS idx_sug_comm_internal ON suggestion_communications(is_internal_note);
    `);

    // 5. suggestion_rewards table
    await client.query(`
      CREATE TABLE IF NOT EXISTS suggestion_rewards (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        suggestion_id UUID NOT NULL REFERENCES suggestions(id) ON DELETE CASCADE,
        reward_type VARCHAR(50) NOT NULL DEFAULT 'RECOGNITION_AWARD',
        reward_amount NUMERIC(14, 2),
        recognition_date DATE NOT NULL DEFAULT CURRENT_DATE,
        approved_by_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
        remarks TEXT,
        created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_sug_rewards_suggestion ON suggestion_rewards(suggestion_id);
    `);

    await client.query('COMMIT;');
    console.log('✅ Suggestion Box tables and indexes created successfully!');
  } catch (error) {
    await client.query('ROLLBACK;');
    console.error('❌ Migration failed:', error);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

runMigration();
