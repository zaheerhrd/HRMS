import { db } from '../../db/index.ts';
import { sql } from 'drizzle-orm';

export async function createTrainingQuizTables() {
  console.log('--- Creating Training Quizzes Database Tables ---');

  // 1. Reusable Question Bank
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS training_question_bank (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      category VARCHAR(100) NOT NULL DEFAULT 'GENERAL',
      topic VARCHAR(150),
      difficulty_level VARCHAR(20) NOT NULL DEFAULT 'MEDIUM',
      question_type VARCHAR(50) NOT NULL,
      question_text TEXT NOT NULL,
      instructions TEXT,
      answer_options_json JSONB,
      correct_answers_json JSONB,
      default_marks NUMERIC(5, 2) NOT NULL DEFAULT 1.00,
      allow_partial_marks BOOLEAN NOT NULL DEFAULT FALSE,
      attachment_url TEXT,
      attachment_name VARCHAR(255),
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      created_by UUID REFERENCES users(id),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_tqb_company ON training_question_bank(company_id);
    CREATE INDEX IF NOT EXISTS idx_tqb_category ON training_question_bank(category);
    CREATE INDEX IF NOT EXISTS idx_tqb_type ON training_question_bank(question_type);
  `);

  // 2. Quiz Master Table
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS training_quizzes (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      program_id UUID REFERENCES training_programs(id) ON DELETE SET NULL,
      session_id UUID REFERENCES training_sessions(id) ON DELETE SET NULL,
      quiz_code VARCHAR(50) NOT NULL,
      title VARCHAR(255) NOT NULL,
      description TEXT,
      topic VARCHAR(150),
      instructions TEXT,
      total_marks NUMERIC(6, 2) NOT NULL DEFAULT 100.00,
      passing_percentage NUMERIC(5, 2) NOT NULL DEFAULT 60.00,
      time_limit_minutes INTEGER NOT NULL DEFAULT 30,
      max_attempts INTEGER NOT NULL DEFAULT 1,
      start_date TIMESTAMPTZ NOT NULL,
      closing_date TIMESTAMPTZ NOT NULL,
      target_type VARCHAR(50) NOT NULL DEFAULT 'ALL',
      target_companies JSONB,
      target_locations JSONB,
      target_departments JSONB,
      target_sections JSONB,
      target_designations JSONB,
      target_employees JSONB,
      is_mandatory BOOLEAN NOT NULL DEFAULT FALSE,
      randomize_questions BOOLEAN NOT NULL DEFAULT FALSE,
      allow_review_answers BOOLEAN NOT NULL DEFAULT TRUE,
      show_results_mode VARCHAR(50) NOT NULL DEFAULT 'IMMEDIATELY',
      scoring_method VARCHAR(30) NOT NULL DEFAULT 'HIGHEST_SCORE',
      retake_waiting_hours INTEGER NOT NULL DEFAULT 0,
      status VARCHAR(30) NOT NULL DEFAULT 'DRAFT',
      created_by UUID REFERENCES users(id),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT uq_company_quiz_code UNIQUE(company_id, quiz_code)
    );
    CREATE INDEX IF NOT EXISTS idx_tq_company ON training_quizzes(company_id);
    CREATE INDEX IF NOT EXISTS idx_tq_program ON training_quizzes(program_id);
    CREATE INDEX IF NOT EXISTS idx_tq_session ON training_quizzes(session_id);
    CREATE INDEX IF NOT EXISTS idx_tq_status ON training_quizzes(status);
  `);

  // 3. Quiz Questions Table
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS training_quiz_questions (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      quiz_id UUID NOT NULL REFERENCES training_quizzes(id) ON DELETE CASCADE,
      question_bank_id UUID REFERENCES training_question_bank(id) ON DELETE SET NULL,
      question_type VARCHAR(50) NOT NULL,
      question_text TEXT NOT NULL,
      instructions TEXT,
      answer_options_json JSONB,
      correct_answers_json JSONB,
      marks NUMERIC(5, 2) NOT NULL DEFAULT 1.00,
      allow_partial_marks BOOLEAN NOT NULL DEFAULT FALSE,
      display_order INTEGER NOT NULL DEFAULT 1,
      is_mandatory BOOLEAN NOT NULL DEFAULT TRUE,
      explanation TEXT,
      attachment_url TEXT,
      attachment_name VARCHAR(255),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_tqq_quiz ON training_quiz_questions(quiz_id);
    CREATE INDEX IF NOT EXISTS idx_tqq_order ON training_quiz_questions(quiz_id, display_order);
  `);

  // 4. Quiz Assignments Table
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS training_quiz_assignments (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      quiz_id UUID NOT NULL REFERENCES training_quizzes(id) ON DELETE CASCADE,
      employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      is_mandatory BOOLEAN NOT NULL DEFAULT FALSE,
      due_date TIMESTAMPTZ,
      status VARCHAR(30) NOT NULL DEFAULT 'PENDING',
      assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      completed_at TIMESTAMPTZ,
      CONSTRAINT uq_quiz_employee_assignment UNIQUE(quiz_id, employee_id)
    );
    CREATE INDEX IF NOT EXISTS idx_tqa_quiz ON training_quiz_assignments(quiz_id);
    CREATE INDEX IF NOT EXISTS idx_tqa_emp ON training_quiz_assignments(employee_id);
    CREATE INDEX IF NOT EXISTS idx_tqa_status ON training_quiz_assignments(status);
  `);

  // 5. Quiz Attempts Table
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS training_quiz_attempts (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      quiz_id UUID NOT NULL REFERENCES training_quizzes(id) ON DELETE CASCADE,
      assignment_id UUID REFERENCES training_quiz_assignments(id) ON DELETE SET NULL,
      employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      attempt_number INTEGER NOT NULL DEFAULT 1,
      started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      submitted_at TIMESTAMPTZ,
      duration_seconds INTEGER DEFAULT 0,
      total_score_obtained NUMERIC(6, 2) DEFAULT 0.00,
      max_possible_score NUMERIC(6, 2) DEFAULT 0.00,
      percentage_obtained NUMERIC(5, 2) DEFAULT 0.00,
      is_passed BOOLEAN DEFAULT FALSE,
      evaluation_status VARCHAR(30) NOT NULL DEFAULT 'AUTO_EVALUATED',
      evaluator_user_id UUID REFERENCES users(id),
      evaluator_remarks TEXT,
      evaluated_at TIMESTAMPTZ,
      questions_snapshot JSONB,
      status VARCHAR(30) NOT NULL DEFAULT 'IN_PROGRESS',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_tqat_quiz ON training_quiz_attempts(quiz_id);
    CREATE INDEX IF NOT EXISTS idx_tqat_emp ON training_quiz_attempts(employee_id);
    CREATE INDEX IF NOT EXISTS idx_tqat_eval ON training_quiz_attempts(evaluation_status);
  `);

  // 6. Quiz Attempt Answers Table
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS training_quiz_attempt_answers (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      attempt_id UUID NOT NULL REFERENCES training_quiz_attempts(id) ON DELETE CASCADE,
      question_id UUID NOT NULL REFERENCES training_quiz_questions(id) ON DELETE CASCADE,
      question_type VARCHAR(50) NOT NULL,
      question_text_snapshot TEXT,
      employee_answer_json JSONB,
      is_correct BOOLEAN,
      marks_awarded NUMERIC(5, 2) DEFAULT 0.00,
      max_marks NUMERIC(5, 2) NOT NULL DEFAULT 1.00,
      evaluator_feedback TEXT,
      evaluated_by UUID REFERENCES users(id),
      evaluated_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_tqaa_attempt ON training_quiz_attempt_answers(attempt_id);
    CREATE INDEX IF NOT EXISTS idx_tqaa_question ON training_quiz_attempt_answers(question_id);
  `);

  console.log('--- Successfully created all 6 Training Quizzes tables & indexes ---');
}

if (process.argv[1]?.endsWith('create_training_quiz_tables.ts')) {
  createTrainingQuizTables()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Migration failed:', err);
      process.exit(1);
    });
}
