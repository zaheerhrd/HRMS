import dotenv from 'dotenv';
dotenv.config();
import { Pool } from 'pg';

const pool = new Pool({
  host: process.env.SQL_HOST || process.env.DB_HOST || 'localhost',
  port: Number(process.env.SQL_PORT || process.env.DB_PORT || 5432),
  user: process.env.SQL_USER || process.env.DB_USER || 'postgres',
  password: String(process.env.SQL_PASSWORD || process.env.DB_PASSWORD || 'zaheerhr'),
  database: process.env.SQL_DB_NAME || process.env.DB_NAME || 'HRMS',
});

async function runMigration() {
  const client = await pool.connect();
  try {
    console.log('[Migration] Creating Employee Surveys tables in PostgreSQL...');
    await client.query('BEGIN;');

    // 1. surveys table
    await client.query(`
      CREATE TABLE IF NOT EXISTS surveys (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        company_id UUID REFERENCES companies(id) ON DELETE CASCADE,
        title VARCHAR(255) NOT NULL,
        description TEXT NOT NULL,
        category VARCHAR(100) NOT NULL DEFAULT 'GENERAL_FEEDBACK',
        instructions TEXT,
        status VARCHAR(30) NOT NULL DEFAULT 'DRAFT',
        start_date TIMESTAMP WITH TIME ZONE NOT NULL,
        closing_date TIMESTAMP WITH TIME ZONE NOT NULL,
        is_anonymous BOOLEAN NOT NULL DEFAULT TRUE,
        allow_multiple_submissions BOOLEAN NOT NULL DEFAULT FALSE,
        allow_editing_before_closing BOOLEAN NOT NULL DEFAULT FALSE,
        show_results_to_participants BOOLEAN NOT NULL DEFAULT TRUE,
        is_mandatory BOOLEAN NOT NULL DEFAULT FALSE,
        estimated_minutes INTEGER DEFAULT 5,
        target_type VARCHAR(50) NOT NULL DEFAULT 'ALL',
        target_companies TEXT,
        target_locations TEXT,
        target_departments TEXT,
        target_designations TEXT,
        target_employee_ids TEXT,
        total_eligible_count INTEGER NOT NULL DEFAULT 0,
        total_responses_count INTEGER NOT NULL DEFAULT 0,
        created_by UUID REFERENCES users(id) ON DELETE SET NULL,
        published_by UUID REFERENCES users(id) ON DELETE SET NULL,
        published_at TIMESTAMP WITH TIME ZONE,
        closed_by UUID REFERENCES users(id) ON DELETE SET NULL,
        closed_at TIMESTAMP WITH TIME ZONE,
        archived_by UUID REFERENCES users(id) ON DELETE SET NULL,
        archived_at TIMESTAMP WITH TIME ZONE,
        created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_surveys_company ON surveys(company_id);
      CREATE INDEX IF NOT EXISTS idx_surveys_status ON surveys(status);
      CREATE INDEX IF NOT EXISTS idx_surveys_start_date ON surveys(start_date);
      CREATE INDEX IF NOT EXISTS idx_surveys_closing_date ON surveys(closing_date);
      CREATE INDEX IF NOT EXISTS idx_surveys_category ON surveys(category);
    `);

    // 2. survey_questions table
    await client.query(`
      CREATE TABLE IF NOT EXISTS survey_questions (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        survey_id UUID NOT NULL REFERENCES surveys(id) ON DELETE CASCADE,
        question_text TEXT NOT NULL,
        question_type VARCHAR(50) NOT NULL,
        description TEXT,
        is_required BOOLEAN NOT NULL DEFAULT TRUE,
        display_order INTEGER NOT NULL DEFAULT 0,
        config JSONB,
        created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_survey_questions_survey ON survey_questions(survey_id);
      CREATE INDEX IF NOT EXISTS idx_survey_questions_order ON survey_questions(survey_id, display_order);
    `);

    // 3. survey_question_options table
    await client.query(`
      CREATE TABLE IF NOT EXISTS survey_question_options (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        question_id UUID NOT NULL REFERENCES survey_questions(id) ON DELETE CASCADE,
        survey_id UUID NOT NULL REFERENCES surveys(id) ON DELETE CASCADE,
        option_text VARCHAR(500) NOT NULL,
        display_order INTEGER NOT NULL DEFAULT 0,
        created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_survey_q_options_question ON survey_question_options(question_id);
      CREATE INDEX IF NOT EXISTS idx_survey_q_options_survey ON survey_question_options(survey_id);
    `);

    // 4. survey_recipients table (Audience eligibility and participation tracking ledger)
    await client.query(`
      CREATE TABLE IF NOT EXISTS survey_recipients (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        survey_id UUID NOT NULL REFERENCES surveys(id) ON DELETE CASCADE,
        employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
        user_id UUID REFERENCES users(id) ON DELETE SET NULL,
        status VARCHAR(30) NOT NULL DEFAULT 'PENDING',
        started_at TIMESTAMP WITH TIME ZONE,
        completed_at TIMESTAMP WITH TIME ZONE,
        draft_answers JSONB,
        notified_at TIMESTAMP WITH TIME ZONE,
        reminder_sent_at TIMESTAMP WITH TIME ZONE,
        created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
      );
      CREATE UNIQUE INDEX IF NOT EXISTS uq_survey_recipients ON survey_recipients(survey_id, employee_id);
      CREATE INDEX IF NOT EXISTS idx_survey_recipients_survey ON survey_recipients(survey_id);
      CREATE INDEX IF NOT EXISTS idx_survey_recipients_emp ON survey_recipients(employee_id);
      CREATE INDEX IF NOT EXISTS idx_survey_recipients_status ON survey_recipients(status);
    `);

    // 5. survey_responses table (Response submissions)
    await client.query(`
      CREATE TABLE IF NOT EXISTS survey_responses (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        survey_id UUID NOT NULL REFERENCES surveys(id) ON DELETE CASCADE,
        employee_id UUID REFERENCES employees(id) ON DELETE SET NULL,
        user_id UUID REFERENCES users(id) ON DELETE SET NULL,
        ip_address VARCHAR(100),
        submitted_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_survey_responses_survey ON survey_responses(survey_id);
      CREATE INDEX IF NOT EXISTS idx_survey_responses_emp ON survey_responses(employee_id);
    `);

    // 6. survey_answers table (Individual answers per question)
    await client.query(`
      CREATE TABLE IF NOT EXISTS survey_answers (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        response_id UUID NOT NULL REFERENCES survey_responses(id) ON DELETE CASCADE,
        survey_id UUID NOT NULL REFERENCES surveys(id) ON DELETE CASCADE,
        question_id UUID NOT NULL REFERENCES survey_questions(id) ON DELETE CASCADE,
        selected_option_ids JSONB,
        numeric_rating INTEGER,
        text_answer TEXT,
        created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_survey_answers_response ON survey_answers(response_id);
      CREATE INDEX IF NOT EXISTS idx_survey_answers_survey ON survey_answers(survey_id);
      CREATE INDEX IF NOT EXISTS idx_survey_answers_question ON survey_answers(question_id);
    `);

    await client.query('COMMIT;');
    console.log('✅ Employee Surveys tables and indexes created successfully!');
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
