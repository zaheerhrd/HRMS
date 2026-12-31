import dotenv from 'dotenv';
dotenv.config();
import { Pool } from 'pg';

const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 5432),
  user: process.env.DB_USER || 'postgres',
  password: String(process.env.DB_PASSWORD || 'zaheerhr'),
  database: process.env.DB_NAME || 'HRMS',
});

async function runMigration() {
  const client = await pool.connect();
  try {
    console.log('[Migration] Creating Polls & Voting tables...');
    await client.query('BEGIN;');

    // 1. polls table
    await client.query(`
      CREATE TABLE IF NOT EXISTS polls (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        company_id UUID REFERENCES companies(id) ON DELETE CASCADE,
        title VARCHAR(255) NOT NULL,
        description TEXT NOT NULL,
        category VARCHAR(100) NOT NULL DEFAULT 'GENERAL',
        status VARCHAR(30) NOT NULL DEFAULT 'DRAFT',
        start_date TIMESTAMP WITH TIME ZONE NOT NULL,
        closing_date TIMESTAMP WITH TIME ZONE NOT NULL,
        allow_multiple BOOLEAN NOT NULL DEFAULT FALSE,
        is_anonymous BOOLEAN NOT NULL DEFAULT TRUE,
        show_results_to_employees BOOLEAN NOT NULL DEFAULT TRUE,
        allow_comments BOOLEAN NOT NULL DEFAULT FALSE,
        target_type VARCHAR(50) NOT NULL DEFAULT 'ALL',
        target_companies TEXT,
        target_locations TEXT,
        target_departments TEXT,
        target_designations TEXT,
        target_employee_ids TEXT,
        total_eligible_count INTEGER NOT NULL DEFAULT 0,
        total_votes_count INTEGER NOT NULL DEFAULT 0,
        created_by UUID REFERENCES users(id) ON DELETE SET NULL,
        published_by UUID REFERENCES users(id) ON DELETE SET NULL,
        published_at TIMESTAMP WITH TIME ZONE,
        closed_by UUID REFERENCES users(id) ON DELETE SET NULL,
        closed_at TIMESTAMP WITH TIME ZONE,
        cancelled_by UUID REFERENCES users(id) ON DELETE SET NULL,
        cancelled_at TIMESTAMP WITH TIME ZONE,
        cancellation_reason TEXT,
        created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_polls_company ON polls(company_id);
      CREATE INDEX IF NOT EXISTS idx_polls_status ON polls(status);
      CREATE INDEX IF NOT EXISTS idx_polls_start_date ON polls(start_date);
      CREATE INDEX IF NOT EXISTS idx_polls_closing_date ON polls(closing_date);
      CREATE INDEX IF NOT EXISTS idx_polls_category ON polls(category);
    `);

    // 2. poll_options table
    await client.query(`
      CREATE TABLE IF NOT EXISTS poll_options (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        poll_id UUID NOT NULL REFERENCES polls(id) ON DELETE CASCADE,
        option_text VARCHAR(500) NOT NULL,
        display_order INTEGER NOT NULL DEFAULT 0,
        vote_count INTEGER NOT NULL DEFAULT 0,
        created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_poll_options_poll ON poll_options(poll_id);
    `);

    // 3. poll_recipients table
    await client.query(`
      CREATE TABLE IF NOT EXISTS poll_recipients (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        poll_id UUID NOT NULL REFERENCES polls(id) ON DELETE CASCADE,
        employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
        user_id UUID REFERENCES users(id) ON DELETE SET NULL,
        has_voted BOOLEAN NOT NULL DEFAULT FALSE,
        voted_at TIMESTAMP WITH TIME ZONE,
        notified_at TIMESTAMP WITH TIME ZONE,
        reminder_sent_at TIMESTAMP WITH TIME ZONE,
        created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_poll_recipients UNIQUE (poll_id, employee_id)
      );
      CREATE INDEX IF NOT EXISTS idx_poll_recipients_poll ON poll_recipients(poll_id);
      CREATE INDEX IF NOT EXISTS idx_poll_recipients_emp ON poll_recipients(employee_id);
      CREATE INDEX IF NOT EXISTS idx_poll_recipients_voted ON poll_recipients(has_voted);
    `);

    // 4. poll_votes table
    await client.query(`
      CREATE TABLE IF NOT EXISTS poll_votes (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        poll_id UUID NOT NULL REFERENCES polls(id) ON DELETE CASCADE,
        option_id UUID NOT NULL REFERENCES poll_options(id) ON DELETE CASCADE,
        employee_id UUID REFERENCES employees(id) ON DELETE SET NULL,
        user_id UUID REFERENCES users(id) ON DELETE SET NULL,
        ip_address VARCHAR(100),
        created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_poll_votes_poll ON poll_votes(poll_id);
      CREATE INDEX IF NOT EXISTS idx_poll_votes_option ON poll_votes(option_id);
      CREATE INDEX IF NOT EXISTS idx_poll_votes_emp ON poll_votes(employee_id);
    `);

    // 5. poll_comments table
    await client.query(`
      CREATE TABLE IF NOT EXISTS poll_comments (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        poll_id UUID NOT NULL REFERENCES polls(id) ON DELETE CASCADE,
        employee_id UUID REFERENCES employees(id) ON DELETE SET NULL,
        user_id UUID REFERENCES users(id) ON DELETE SET NULL,
        comment_text TEXT NOT NULL,
        created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_poll_comments_poll ON poll_comments(poll_id);
    `);

    await client.query('COMMIT;');
    console.log('[Migration] Polls & Voting tables successfully created in PostgreSQL!');
  } catch (err) {
    await client.query('ROLLBACK;');
    console.error('[Migration] Failed to migrate Polls tables:', err);
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

runMigration().catch((e) => {
  console.error(e);
  process.exit(1);
});
