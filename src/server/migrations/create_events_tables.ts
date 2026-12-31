import { db } from '../../db/index.ts';
import { sql } from 'drizzle-orm';

export async function runEventsMigration() {
  console.log('--- Migrating Events & Invitations Tables ---');

  // 1. events
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS events (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      company_id UUID REFERENCES companies(id) ON DELETE SET NULL,
      title VARCHAR(255) NOT NULL,
      category VARCHAR(100) NOT NULL DEFAULT 'COMPANY_MEETING',
      description TEXT NOT NULL,
      objectives TEXT,
      event_date DATE NOT NULL,
      start_time VARCHAR(10) NOT NULL,
      end_time VARCHAR(10) NOT NULL,
      event_type VARCHAR(30) NOT NULL DEFAULT 'PHYSICAL',
      venue VARCHAR(255),
      meeting_platform VARCHAR(100),
      meeting_link TEXT,
      organizer_department_id UUID REFERENCES departments(id) ON DELETE SET NULL,
      contact_person_name VARCHAR(255) NOT NULL,
      contact_details VARCHAR(255) NOT NULL,
      target_type VARCHAR(50) NOT NULL DEFAULT 'ALL',
      target_companies JSONB,
      target_locations JSONB,
      target_departments JSONB,
      target_sections JSONB,
      target_designations JSONB,
      target_employee_ids JSONB,
      is_registration_required BOOLEAN NOT NULL DEFAULT false,
      registration_deadline TIMESTAMP WITH TIME ZONE,
      max_capacity INTEGER,
      allow_guest_participation BOOLEAN NOT NULL DEFAULT false,
      max_guests_per_employee INTEGER NOT NULL DEFAULT 0,
      attachments JSONB,
      banner_url TEXT,
      status VARCHAR(30) NOT NULL DEFAULT 'DRAFT',
      cancellation_reason TEXT,
      feedback_enabled BOOLEAN NOT NULL DEFAULT false,
      total_invited_count INTEGER NOT NULL DEFAULT 0,
      total_accepted_count INTEGER NOT NULL DEFAULT 0,
      total_declined_count INTEGER NOT NULL DEFAULT 0,
      total_registered_count INTEGER NOT NULL DEFAULT 0,
      total_attended_count INTEGER NOT NULL DEFAULT 0,
      published_at TIMESTAMP WITH TIME ZONE,
      cancelled_at TIMESTAMP WITH TIME ZONE,
      completed_at TIMESTAMP WITH TIME ZONE,
      created_by UUID REFERENCES users(id) ON DELETE SET NULL,
      created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
    );
  `);

  await db.execute(sql`
    CREATE INDEX IF NOT EXISTS idx_events_company ON events(company_id);
    CREATE INDEX IF NOT EXISTS idx_events_date ON events(event_date);
    CREATE INDEX IF NOT EXISTS idx_events_status ON events(status);
    CREATE INDEX IF NOT EXISTS idx_events_category ON events(category);
    CREATE INDEX IF NOT EXISTS idx_events_type ON events(event_type);
  `);

  // 2. event_invitations
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS event_invitations (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
      employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      user_id UUID REFERENCES users(id) ON DELETE SET NULL,
      invitation_status VARCHAR(30) NOT NULL DEFAULT 'INVITED',
      rsvp_status VARCHAR(30) NOT NULL DEFAULT 'PENDING',
      rsvp_at TIMESTAMP WITH TIME ZONE,
      rsvp_notes TEXT,
      notified_at TIMESTAMP WITH TIME ZONE,
      reminder_sent_at TIMESTAMP WITH TIME ZONE,
      created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
      CONSTRAINT uq_event_invitation UNIQUE (event_id, employee_id)
    );
  `);

  await db.execute(sql`
    CREATE INDEX IF NOT EXISTS idx_event_invitations_event ON event_invitations(event_id);
    CREATE INDEX IF NOT EXISTS idx_event_invitations_employee ON event_invitations(employee_id);
    CREATE INDEX IF NOT EXISTS idx_event_invitations_rsvp ON event_invitations(rsvp_status);
  `);

  // 3. event_registrations
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS event_registrations (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
      employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      user_id UUID REFERENCES users(id) ON DELETE SET NULL,
      registration_status VARCHAR(30) NOT NULL DEFAULT 'CONFIRMED',
      ticket_code VARCHAR(50) NOT NULL UNIQUE,
      guest_count INTEGER NOT NULL DEFAULT 0,
      special_requirements TEXT,
      registered_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
      cancelled_at TIMESTAMP WITH TIME ZONE,
      cancellation_reason TEXT,
      CONSTRAINT uq_event_registration UNIQUE (event_id, employee_id)
    );
  `);

  await db.execute(sql`
    CREATE INDEX IF NOT EXISTS idx_event_registrations_event ON event_registrations(event_id);
    CREATE INDEX IF NOT EXISTS idx_event_registrations_employee ON event_registrations(employee_id);
    CREATE INDEX IF NOT EXISTS idx_event_registrations_status ON event_registrations(registration_status);
    CREATE INDEX IF NOT EXISTS idx_event_registrations_ticket ON event_registrations(ticket_code);
  `);

  // 4. event_attendance
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS event_attendance (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
      employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      attendance_status VARCHAR(30) NOT NULL DEFAULT 'PRESENT',
      check_in_method VARCHAR(30) NOT NULL DEFAULT 'MANUAL',
      check_in_time TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
      marked_by_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
      notes TEXT,
      CONSTRAINT uq_event_attendance UNIQUE (event_id, employee_id)
    );
  `);

  await db.execute(sql`
    CREATE INDEX IF NOT EXISTS idx_event_attendance_event ON event_attendance(event_id);
    CREATE INDEX IF NOT EXISTS idx_event_attendance_employee ON event_attendance(employee_id);
    CREATE INDEX IF NOT EXISTS idx_event_attendance_status ON event_attendance(attendance_status);
  `);

  // 5. event_feedback
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS event_feedback (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
      employee_id UUID REFERENCES employees(id) ON DELETE SET NULL,
      is_anonymous BOOLEAN NOT NULL DEFAULT true,
      overall_rating INTEGER NOT NULL,
      organization_rating INTEGER NOT NULL,
      venue_rating INTEGER NOT NULL,
      content_rating INTEGER NOT NULL,
      suggestions TEXT,
      comments TEXT,
      created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
    );
  `);

  await db.execute(sql`
    CREATE INDEX IF NOT EXISTS idx_event_feedback_event ON event_feedback(event_id);
    CREATE INDEX IF NOT EXISTS idx_event_feedback_employee ON event_feedback(employee_id);
  `);

  console.log('✅ Successfully migrated all 5 Events & Invitations tables.');
}

if (import.meta.url.endsWith(process.argv[1]) || process.argv[1]?.includes('create_events_tables')) {
  runEventsMigration()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('❌ Migration failed:', err);
      process.exit(1);
    });
}
