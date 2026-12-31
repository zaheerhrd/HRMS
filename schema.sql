-- ============================================================================
-- ENTERPRISE HRMS: COMPLETE POSTGRESQL & PGADMIN 4 MIGRATION / REPAIR DDL
-- Compatible with PostgreSQL 13+, Cloud SQL, Supabase, Neon, AWS RDS, pgAdmin 4
-- Uses: CREATE TABLE IF NOT EXISTS & ALTER TABLE ... ADD COLUMN IF NOT EXISTS
-- Ensures all audit columns (created_by, updated_by) allow NULL.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TABLE IF NOT EXISTS "approval_levels" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workflow_id" uuid NOT NULL,
	"level_order" integer NOT NULL,
	"level_name" varchar(100) NOT NULL,
	"approver_type" varchar(50) NOT NULL,
	"position_id" uuid,
	"role_id" uuid,
	"user_id" uuid,
	"sla_hours" integer DEFAULT 48 NOT NULL,
	"auto_escalate" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "approval_levels" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "approval_levels" ADD COLUMN IF NOT EXISTS "workflow_id" uuid;
ALTER TABLE "approval_levels" ADD COLUMN IF NOT EXISTS "level_order" integer;
ALTER TABLE "approval_levels" ADD COLUMN IF NOT EXISTS "level_name" varchar(100);
ALTER TABLE "approval_levels" ADD COLUMN IF NOT EXISTS "approver_type" varchar(50);
ALTER TABLE "approval_levels" ADD COLUMN IF NOT EXISTS "position_id" uuid;
ALTER TABLE "approval_levels" ADD COLUMN IF NOT EXISTS "role_id" uuid;
ALTER TABLE "approval_levels" ADD COLUMN IF NOT EXISTS "user_id" uuid;
ALTER TABLE "approval_levels" ADD COLUMN IF NOT EXISTS "sla_hours" integer DEFAULT 48 NOT NULL;
ALTER TABLE "approval_levels" ADD COLUMN IF NOT EXISTS "auto_escalate" boolean DEFAULT false NOT NULL;
ALTER TABLE "approval_levels" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "approval_workflows" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"location_id" uuid,
	"department_id" uuid,
	"employee_category_id" uuid,
	"grade_id" uuid,
	"request_type" varchar(50) NOT NULL,
	"workflow_name" varchar(150) NOT NULL,
	"description" text,
	"status" varchar(20) DEFAULT 'ACTIVE' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_by" uuid
);;

ALTER TABLE "approval_workflows" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "approval_workflows" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "approval_workflows" ADD COLUMN IF NOT EXISTS "location_id" uuid;
ALTER TABLE "approval_workflows" ADD COLUMN IF NOT EXISTS "department_id" uuid;
ALTER TABLE "approval_workflows" ADD COLUMN IF NOT EXISTS "employee_category_id" uuid;
ALTER TABLE "approval_workflows" ADD COLUMN IF NOT EXISTS "grade_id" uuid;
ALTER TABLE "approval_workflows" ADD COLUMN IF NOT EXISTS "request_type" varchar(50);
ALTER TABLE "approval_workflows" ADD COLUMN IF NOT EXISTS "workflow_name" varchar(150);
ALTER TABLE "approval_workflows" ADD COLUMN IF NOT EXISTS "description" text;
ALTER TABLE "approval_workflows" ADD COLUMN IF NOT EXISTS "status" varchar(20) DEFAULT 'ACTIVE' NOT NULL;
ALTER TABLE "approval_workflows" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "approval_workflows" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "approval_workflows" ADD COLUMN IF NOT EXISTS "created_by" uuid;
ALTER TABLE "approval_workflows" ADD COLUMN IF NOT EXISTS "updated_by" uuid;

CREATE TABLE IF NOT EXISTS "attendance_adjustments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"daily_attendance_id" uuid NOT NULL,
	"regularization_id" uuid,
	"original_in" varchar(10),
	"original_out" varchar(10),
	"original_status" varchar(30),
	"adjusted_in" varchar(10),
	"adjusted_out" varchar(10),
	"adjusted_status" varchar(30),
	"adjustment_reason" text NOT NULL,
	"adjusted_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "attendance_adjustments" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "attendance_adjustments" ADD COLUMN IF NOT EXISTS "daily_attendance_id" uuid;
ALTER TABLE "attendance_adjustments" ADD COLUMN IF NOT EXISTS "regularization_id" uuid;
ALTER TABLE "attendance_adjustments" ADD COLUMN IF NOT EXISTS "original_in" varchar(10);
ALTER TABLE "attendance_adjustments" ADD COLUMN IF NOT EXISTS "original_out" varchar(10);
ALTER TABLE "attendance_adjustments" ADD COLUMN IF NOT EXISTS "original_status" varchar(30);
ALTER TABLE "attendance_adjustments" ADD COLUMN IF NOT EXISTS "adjusted_in" varchar(10);
ALTER TABLE "attendance_adjustments" ADD COLUMN IF NOT EXISTS "adjusted_out" varchar(10);
ALTER TABLE "attendance_adjustments" ADD COLUMN IF NOT EXISTS "adjusted_status" varchar(30);
ALTER TABLE "attendance_adjustments" ADD COLUMN IF NOT EXISTS "adjustment_reason" text;
ALTER TABLE "attendance_adjustments" ADD COLUMN IF NOT EXISTS "adjusted_by" uuid;
ALTER TABLE "attendance_adjustments" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "attendance_devices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"location_id" uuid NOT NULL,
	"device_code" varchar(50) NOT NULL,
	"device_name" varchar(150) NOT NULL,
	"device_ip" varchar(50),
	"port" integer DEFAULT 4370,
	"device_type" varchar(50) DEFAULT 'Biometric/Fingerprint' NOT NULL,
	"status" varchar(30) DEFAULT 'ACTIVE' NOT NULL,
	"last_sync_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "attendance_devices" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "attendance_devices" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "attendance_devices" ADD COLUMN IF NOT EXISTS "location_id" uuid;
ALTER TABLE "attendance_devices" ADD COLUMN IF NOT EXISTS "device_code" varchar(50);
ALTER TABLE "attendance_devices" ADD COLUMN IF NOT EXISTS "device_name" varchar(150);
ALTER TABLE "attendance_devices" ADD COLUMN IF NOT EXISTS "device_ip" varchar(50);
ALTER TABLE "attendance_devices" ADD COLUMN IF NOT EXISTS "port" integer DEFAULT 4370;
ALTER TABLE "attendance_devices" ADD COLUMN IF NOT EXISTS "device_type" varchar(50) DEFAULT 'Biometric/Fingerprint' NOT NULL;
ALTER TABLE "attendance_devices" ADD COLUMN IF NOT EXISTS "status" varchar(30) DEFAULT 'ACTIVE' NOT NULL;
ALTER TABLE "attendance_devices" ADD COLUMN IF NOT EXISTS "last_sync_at" timestamp with time zone;
ALTER TABLE "attendance_devices" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "attendance_locations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"location_id" uuid,
	"location_name" varchar(150) NOT NULL,
	"latitude" numeric(10, 7) NOT NULL,
	"longitude" numeric(10, 7) NOT NULL,
	"radius_meters" integer DEFAULT 200 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "attendance_locations" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "attendance_locations" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "attendance_locations" ADD COLUMN IF NOT EXISTS "location_id" uuid;
ALTER TABLE "attendance_locations" ADD COLUMN IF NOT EXISTS "location_name" varchar(150);
ALTER TABLE "attendance_locations" ADD COLUMN IF NOT EXISTS "latitude" numeric(10, 7);
ALTER TABLE "attendance_locations" ADD COLUMN IF NOT EXISTS "longitude" numeric(10, 7);
ALTER TABLE "attendance_locations" ADD COLUMN IF NOT EXISTS "radius_meters" integer DEFAULT 200 NOT NULL;
ALTER TABLE "attendance_locations" ADD COLUMN IF NOT EXISTS "is_active" boolean DEFAULT true NOT NULL;
ALTER TABLE "attendance_locations" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "attendance_locations" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "attendance_overtime_records" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"daily_attendance_id" uuid,
	"overtime_date" date NOT NULL,
	"overtime_type" varchar(30) NOT NULL,
	"eligible_minutes" integer DEFAULT 0 NOT NULL,
	"eligible_hours" numeric(5, 2) DEFAULT '0.00' NOT NULL,
	"requested_hours" numeric(5, 2) DEFAULT '0.00' NOT NULL,
	"approved_hours" numeric(5, 2) DEFAULT '0.00' NOT NULL,
	"hourly_rate" numeric(10, 2) DEFAULT '0.00',
	"rate_multiplier" numeric(3, 2) DEFAULT '1.50' NOT NULL,
	"status" varchar(30) DEFAULT 'CALCULATED' NOT NULL,
	"approved_by" uuid,
	"approval_remarks" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "attendance_overtime_records" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "attendance_overtime_records" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "attendance_overtime_records" ADD COLUMN IF NOT EXISTS "employee_id" uuid;
ALTER TABLE "attendance_overtime_records" ADD COLUMN IF NOT EXISTS "daily_attendance_id" uuid;
ALTER TABLE "attendance_overtime_records" ADD COLUMN IF NOT EXISTS "overtime_date" date;
ALTER TABLE "attendance_overtime_records" ADD COLUMN IF NOT EXISTS "overtime_type" varchar(30);
ALTER TABLE "attendance_overtime_records" ADD COLUMN IF NOT EXISTS "eligible_minutes" integer DEFAULT 0 NOT NULL;
ALTER TABLE "attendance_overtime_records" ADD COLUMN IF NOT EXISTS "eligible_hours" numeric(5, 2) DEFAULT '0.00' NOT NULL;
ALTER TABLE "attendance_overtime_records" ADD COLUMN IF NOT EXISTS "requested_hours" numeric(5, 2) DEFAULT '0.00' NOT NULL;
ALTER TABLE "attendance_overtime_records" ADD COLUMN IF NOT EXISTS "approved_hours" numeric(5, 2) DEFAULT '0.00' NOT NULL;
ALTER TABLE "attendance_overtime_records" ADD COLUMN IF NOT EXISTS "hourly_rate" numeric(10, 2) DEFAULT '0.00';
ALTER TABLE "attendance_overtime_records" ADD COLUMN IF NOT EXISTS "rate_multiplier" numeric(3, 2) DEFAULT '1.50' NOT NULL;
ALTER TABLE "attendance_overtime_records" ADD COLUMN IF NOT EXISTS "status" varchar(30) DEFAULT 'CALCULATED' NOT NULL;
ALTER TABLE "attendance_overtime_records" ADD COLUMN IF NOT EXISTS "approved_by" uuid;
ALTER TABLE "attendance_overtime_records" ADD COLUMN IF NOT EXISTS "approval_remarks" text;
ALTER TABLE "attendance_overtime_records" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "attendance_overtime_records" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "attendance_periods" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"period_name" varchar(100) NOT NULL,
	"period_code" varchar(30) NOT NULL,
	"start_date" date NOT NULL,
	"end_date" date NOT NULL,
	"status" varchar(30) DEFAULT 'OPEN' NOT NULL,
	"closed_by" uuid,
	"closed_at" timestamp with time zone,
	"remarks" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "attendance_periods" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "attendance_periods" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "attendance_periods" ADD COLUMN IF NOT EXISTS "period_name" varchar(100);
ALTER TABLE "attendance_periods" ADD COLUMN IF NOT EXISTS "period_code" varchar(30);
ALTER TABLE "attendance_periods" ADD COLUMN IF NOT EXISTS "start_date" date;
ALTER TABLE "attendance_periods" ADD COLUMN IF NOT EXISTS "end_date" date;
ALTER TABLE "attendance_periods" ADD COLUMN IF NOT EXISTS "status" varchar(30) DEFAULT 'OPEN' NOT NULL;
ALTER TABLE "attendance_periods" ADD COLUMN IF NOT EXISTS "closed_by" uuid;
ALTER TABLE "attendance_periods" ADD COLUMN IF NOT EXISTS "closed_at" timestamp with time zone;
ALTER TABLE "attendance_periods" ADD COLUMN IF NOT EXISTS "remarks" text;
ALTER TABLE "attendance_periods" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "attendance_periods" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "attendance_processing_batches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"batch_number" varchar(50) NOT NULL,
	"date_from" date NOT NULL,
	"date_to" date NOT NULL,
	"location_id" uuid,
	"department_id" uuid,
	"employees_processed" integer DEFAULT 0 NOT NULL,
	"total_present" integer DEFAULT 0 NOT NULL,
	"total_absent" integer DEFAULT 0 NOT NULL,
	"total_late" integer DEFAULT 0 NOT NULL,
	"total_overtime_hours" numeric(8, 2) DEFAULT '0.00' NOT NULL,
	"status" varchar(30) DEFAULT 'COMPLETED' NOT NULL,
	"error_details" text,
	"processed_by" uuid,
	"processed_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "attendance_processing_batches" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "attendance_processing_batches" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "attendance_processing_batches" ADD COLUMN IF NOT EXISTS "batch_number" varchar(50);
ALTER TABLE "attendance_processing_batches" ADD COLUMN IF NOT EXISTS "date_from" date;
ALTER TABLE "attendance_processing_batches" ADD COLUMN IF NOT EXISTS "date_to" date;
ALTER TABLE "attendance_processing_batches" ADD COLUMN IF NOT EXISTS "location_id" uuid;
ALTER TABLE "attendance_processing_batches" ADD COLUMN IF NOT EXISTS "department_id" uuid;
ALTER TABLE "attendance_processing_batches" ADD COLUMN IF NOT EXISTS "employees_processed" integer DEFAULT 0 NOT NULL;
ALTER TABLE "attendance_processing_batches" ADD COLUMN IF NOT EXISTS "total_present" integer DEFAULT 0 NOT NULL;
ALTER TABLE "attendance_processing_batches" ADD COLUMN IF NOT EXISTS "total_absent" integer DEFAULT 0 NOT NULL;
ALTER TABLE "attendance_processing_batches" ADD COLUMN IF NOT EXISTS "total_late" integer DEFAULT 0 NOT NULL;
ALTER TABLE "attendance_processing_batches" ADD COLUMN IF NOT EXISTS "total_overtime_hours" numeric(8, 2) DEFAULT '0.00' NOT NULL;
ALTER TABLE "attendance_processing_batches" ADD COLUMN IF NOT EXISTS "status" varchar(30) DEFAULT 'COMPLETED' NOT NULL;
ALTER TABLE "attendance_processing_batches" ADD COLUMN IF NOT EXISTS "error_details" text;
ALTER TABLE "attendance_processing_batches" ADD COLUMN IF NOT EXISTS "processed_by" uuid;
ALTER TABLE "attendance_processing_batches" ADD COLUMN IF NOT EXISTS "processed_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "attendance_punches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"employee_id" uuid NOT NULL,
	"device_id" uuid,
	"punch_time" timestamp with time zone NOT NULL,
	"punch_date" date,
	"punch_type" varchar(20) DEFAULT 'CHECK_IN' NOT NULL,
	"punch_source" varchar(30) DEFAULT 'DEVICE' NOT NULL,
	"latitude" numeric(10, 7),
	"longitude" numeric(10, 7),
	"location_accuracy" numeric(10, 2),
	"is_manual" boolean DEFAULT false NOT NULL,
	"manual_entry_reason" text,
	"verified_by" uuid,
	"device_employee_reference" varchar(50),
	"ip_address" varchar(50),
	"raw_reference" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "attendance_punches" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "attendance_punches" ADD COLUMN IF NOT EXISTS "employee_id" uuid;
ALTER TABLE "attendance_punches" ADD COLUMN IF NOT EXISTS "device_id" uuid;
ALTER TABLE "attendance_punches" ADD COLUMN IF NOT EXISTS "punch_time" timestamp with time zone;
ALTER TABLE "attendance_punches" ADD COLUMN IF NOT EXISTS "punch_date" date;
ALTER TABLE "attendance_punches" ADD COLUMN IF NOT EXISTS "punch_type" varchar(20) DEFAULT 'CHECK_IN' NOT NULL;
ALTER TABLE "attendance_punches" ADD COLUMN IF NOT EXISTS "punch_source" varchar(30) DEFAULT 'DEVICE' NOT NULL;
ALTER TABLE "attendance_punches" ADD COLUMN IF NOT EXISTS "latitude" numeric(10, 7);
ALTER TABLE "attendance_punches" ADD COLUMN IF NOT EXISTS "longitude" numeric(10, 7);
ALTER TABLE "attendance_punches" ADD COLUMN IF NOT EXISTS "location_accuracy" numeric(10, 2);
ALTER TABLE "attendance_punches" ADD COLUMN IF NOT EXISTS "is_manual" boolean DEFAULT false NOT NULL;
ALTER TABLE "attendance_punches" ADD COLUMN IF NOT EXISTS "manual_entry_reason" text;
ALTER TABLE "attendance_punches" ADD COLUMN IF NOT EXISTS "verified_by" uuid;
ALTER TABLE "attendance_punches" ADD COLUMN IF NOT EXISTS "device_employee_reference" varchar(50);
ALTER TABLE "attendance_punches" ADD COLUMN IF NOT EXISTS "ip_address" varchar(50);
ALTER TABLE "attendance_punches" ADD COLUMN IF NOT EXISTS "raw_reference" text;
ALTER TABLE "attendance_punches" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "attendance_regularizations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"attendance_date" date NOT NULL,
	"daily_attendance_id" uuid,
	"regularization_type" varchar(50) NOT NULL,
	"requested_in" varchar(10),
	"requested_out" varchar(10),
	"reason" text NOT NULL,
	"supporting_document_url" text,
	"status" varchar(30) DEFAULT 'SUBMITTED' NOT NULL,
	"requested_by" uuid,
	"requested_at" timestamp with time zone DEFAULT now() NOT NULL,
	"approved_by" uuid,
	"approved_at" timestamp with time zone,
	"approval_remarks" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "attendance_regularizations" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "attendance_regularizations" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "attendance_regularizations" ADD COLUMN IF NOT EXISTS "employee_id" uuid;
ALTER TABLE "attendance_regularizations" ADD COLUMN IF NOT EXISTS "attendance_date" date;
ALTER TABLE "attendance_regularizations" ADD COLUMN IF NOT EXISTS "daily_attendance_id" uuid;
ALTER TABLE "attendance_regularizations" ADD COLUMN IF NOT EXISTS "regularization_type" varchar(50);
ALTER TABLE "attendance_regularizations" ADD COLUMN IF NOT EXISTS "requested_in" varchar(10);
ALTER TABLE "attendance_regularizations" ADD COLUMN IF NOT EXISTS "requested_out" varchar(10);
ALTER TABLE "attendance_regularizations" ADD COLUMN IF NOT EXISTS "reason" text;
ALTER TABLE "attendance_regularizations" ADD COLUMN IF NOT EXISTS "supporting_document_url" text;
ALTER TABLE "attendance_regularizations" ADD COLUMN IF NOT EXISTS "status" varchar(30) DEFAULT 'SUBMITTED' NOT NULL;
ALTER TABLE "attendance_regularizations" ADD COLUMN IF NOT EXISTS "requested_by" uuid;
ALTER TABLE "attendance_regularizations" ADD COLUMN IF NOT EXISTS "requested_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "attendance_regularizations" ADD COLUMN IF NOT EXISTS "approved_by" uuid;
ALTER TABLE "attendance_regularizations" ADD COLUMN IF NOT EXISTS "approved_at" timestamp with time zone;
ALTER TABLE "attendance_regularizations" ADD COLUMN IF NOT EXISTS "approval_remarks" text;
ALTER TABLE "attendance_regularizations" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "attendance_regularizations" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "audit_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid,
	"action" varchar(50) NOT NULL,
	"module" varchar(50) NOT NULL,
	"table_name" varchar(50) NOT NULL,
	"record_id" varchar(64) NOT NULL,
	"previous_state" jsonb,
	"new_state" jsonb,
	"ip_address" varchar(45),
	"user_agent" text,
	"performed_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "audit_logs" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "audit_logs" ADD COLUMN IF NOT EXISTS "user_id" uuid;
ALTER TABLE "audit_logs" ADD COLUMN IF NOT EXISTS "action" varchar(50);
ALTER TABLE "audit_logs" ADD COLUMN IF NOT EXISTS "module" varchar(50);
ALTER TABLE "audit_logs" ADD COLUMN IF NOT EXISTS "table_name" varchar(50);
ALTER TABLE "audit_logs" ADD COLUMN IF NOT EXISTS "record_id" varchar(64);
ALTER TABLE "audit_logs" ADD COLUMN IF NOT EXISTS "previous_state" jsonb;
ALTER TABLE "audit_logs" ADD COLUMN IF NOT EXISTS "new_state" jsonb;
ALTER TABLE "audit_logs" ADD COLUMN IF NOT EXISTS "ip_address" varchar(45);
ALTER TABLE "audit_logs" ADD COLUMN IF NOT EXISTS "user_agent" text;
ALTER TABLE "audit_logs" ADD COLUMN IF NOT EXISTS "performed_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "bank_salary_batches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"batch_number" varchar(50) NOT NULL,
	"company_id" uuid NOT NULL,
	"payroll_period_id" uuid NOT NULL,
	"bank_name" varchar(100) NOT NULL,
	"company_account_number" varchar(50),
	"total_employees" integer DEFAULT 0 NOT NULL,
	"total_net_amount" numeric(15, 2) DEFAULT '0.00' NOT NULL,
	"status" varchar(30) DEFAULT 'PREPARED' NOT NULL,
	"format_type" varchar(50) DEFAULT 'STANDARD_EXCEL' NOT NULL,
	"generated_at" timestamp with time zone,
	"generated_by" uuid,
	"disbursed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "bank_salary_batches" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "bank_salary_batches" ADD COLUMN IF NOT EXISTS "batch_number" varchar(50);
ALTER TABLE "bank_salary_batches" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "bank_salary_batches" ADD COLUMN IF NOT EXISTS "payroll_period_id" uuid;
ALTER TABLE "bank_salary_batches" ADD COLUMN IF NOT EXISTS "bank_name" varchar(100);
ALTER TABLE "bank_salary_batches" ADD COLUMN IF NOT EXISTS "company_account_number" varchar(50);
ALTER TABLE "bank_salary_batches" ADD COLUMN IF NOT EXISTS "total_employees" integer DEFAULT 0 NOT NULL;
ALTER TABLE "bank_salary_batches" ADD COLUMN IF NOT EXISTS "total_net_amount" numeric(15, 2) DEFAULT '0.00' NOT NULL;
ALTER TABLE "bank_salary_batches" ADD COLUMN IF NOT EXISTS "status" varchar(30) DEFAULT 'PREPARED' NOT NULL;
ALTER TABLE "bank_salary_batches" ADD COLUMN IF NOT EXISTS "format_type" varchar(50) DEFAULT 'STANDARD_EXCEL' NOT NULL;
ALTER TABLE "bank_salary_batches" ADD COLUMN IF NOT EXISTS "generated_at" timestamp with time zone;
ALTER TABLE "bank_salary_batches" ADD COLUMN IF NOT EXISTS "generated_by" uuid;
ALTER TABLE "bank_salary_batches" ADD COLUMN IF NOT EXISTS "disbursed_at" timestamp with time zone;
ALTER TABLE "bank_salary_batches" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "bank_salary_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"batch_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"bank_name" varchar(100),
	"account_title" varchar(150),
	"account_number" varchar(50),
	"iban" varchar(50),
	"net_salary" numeric(15, 2) NOT NULL,
	"payment_reference" varchar(100),
	"status" varchar(30) DEFAULT 'PENDING' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "bank_salary_items" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "bank_salary_items" ADD COLUMN IF NOT EXISTS "batch_id" uuid;
ALTER TABLE "bank_salary_items" ADD COLUMN IF NOT EXISTS "employee_id" uuid;
ALTER TABLE "bank_salary_items" ADD COLUMN IF NOT EXISTS "bank_name" varchar(100);
ALTER TABLE "bank_salary_items" ADD COLUMN IF NOT EXISTS "account_title" varchar(150);
ALTER TABLE "bank_salary_items" ADD COLUMN IF NOT EXISTS "account_number" varchar(50);
ALTER TABLE "bank_salary_items" ADD COLUMN IF NOT EXISTS "iban" varchar(50);
ALTER TABLE "bank_salary_items" ADD COLUMN IF NOT EXISTS "net_salary" numeric(15, 2);
ALTER TABLE "bank_salary_items" ADD COLUMN IF NOT EXISTS "payment_reference" varchar(100);
ALTER TABLE "bank_salary_items" ADD COLUMN IF NOT EXISTS "status" varchar(30) DEFAULT 'PENDING' NOT NULL;
ALTER TABLE "bank_salary_items" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "candidate_applications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"application_number" varchar(30) NOT NULL,
	"candidate_id" uuid NOT NULL,
	"vacancy_id" uuid NOT NULL,
	"application_date" date DEFAULT CURRENT_DATE NOT NULL,
	"source_id" uuid,
	"agency_id" uuid,
	"recruiter_user_id" uuid,
	"current_stage" varchar(30) DEFAULT 'NEW' NOT NULL,
	"application_status" varchar(30) DEFAULT 'NEW' NOT NULL,
	"rejection_reason" text,
	"remarks" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "candidate_applications_application_number_unique" UNIQUE("application_number")
);;

ALTER TABLE "candidate_applications" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "candidate_applications" ADD COLUMN IF NOT EXISTS "application_number" varchar(30);
ALTER TABLE "candidate_applications" ADD COLUMN IF NOT EXISTS "candidate_id" uuid;
ALTER TABLE "candidate_applications" ADD COLUMN IF NOT EXISTS "vacancy_id" uuid;
ALTER TABLE "candidate_applications" ADD COLUMN IF NOT EXISTS "application_date" date DEFAULT CURRENT_DATE NOT NULL;
ALTER TABLE "candidate_applications" ADD COLUMN IF NOT EXISTS "source_id" uuid;
ALTER TABLE "candidate_applications" ADD COLUMN IF NOT EXISTS "agency_id" uuid;
ALTER TABLE "candidate_applications" ADD COLUMN IF NOT EXISTS "recruiter_user_id" uuid;
ALTER TABLE "candidate_applications" ADD COLUMN IF NOT EXISTS "current_stage" varchar(30) DEFAULT 'NEW' NOT NULL;
ALTER TABLE "candidate_applications" ADD COLUMN IF NOT EXISTS "application_status" varchar(30) DEFAULT 'NEW' NOT NULL;
ALTER TABLE "candidate_applications" ADD COLUMN IF NOT EXISTS "rejection_reason" text;
ALTER TABLE "candidate_applications" ADD COLUMN IF NOT EXISTS "remarks" text;
ALTER TABLE "candidate_applications" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "candidate_applications" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "candidate_assessments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"application_id" uuid NOT NULL,
	"candidate_id" uuid NOT NULL,
	"assessment_name" varchar(150) NOT NULL,
	"assessment_type" varchar(50) NOT NULL,
	"conducted_date" date DEFAULT CURRENT_DATE NOT NULL,
	"max_marks" numeric(6, 2) DEFAULT '100.00' NOT NULL,
	"obtained_marks" numeric(6, 2) NOT NULL,
	"passing_percentage" numeric(5, 2) DEFAULT '60.00' NOT NULL,
	"percentage" numeric(5, 2) NOT NULL,
	"result" varchar(20) NOT NULL,
	"evaluator_user_id" uuid,
	"document_url" text,
	"remarks" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "candidate_assessments" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "candidate_assessments" ADD COLUMN IF NOT EXISTS "application_id" uuid;
ALTER TABLE "candidate_assessments" ADD COLUMN IF NOT EXISTS "candidate_id" uuid;
ALTER TABLE "candidate_assessments" ADD COLUMN IF NOT EXISTS "assessment_name" varchar(150);
ALTER TABLE "candidate_assessments" ADD COLUMN IF NOT EXISTS "assessment_type" varchar(50);
ALTER TABLE "candidate_assessments" ADD COLUMN IF NOT EXISTS "conducted_date" date DEFAULT CURRENT_DATE NOT NULL;
ALTER TABLE "candidate_assessments" ADD COLUMN IF NOT EXISTS "max_marks" numeric(6, 2) DEFAULT '100.00' NOT NULL;
ALTER TABLE "candidate_assessments" ADD COLUMN IF NOT EXISTS "obtained_marks" numeric(6, 2);
ALTER TABLE "candidate_assessments" ADD COLUMN IF NOT EXISTS "passing_percentage" numeric(5, 2) DEFAULT '60.00' NOT NULL;
ALTER TABLE "candidate_assessments" ADD COLUMN IF NOT EXISTS "percentage" numeric(5, 2);
ALTER TABLE "candidate_assessments" ADD COLUMN IF NOT EXISTS "result" varchar(20);
ALTER TABLE "candidate_assessments" ADD COLUMN IF NOT EXISTS "evaluator_user_id" uuid;
ALTER TABLE "candidate_assessments" ADD COLUMN IF NOT EXISTS "document_url" text;
ALTER TABLE "candidate_assessments" ADD COLUMN IF NOT EXISTS "remarks" text;
ALTER TABLE "candidate_assessments" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "candidate_interviews" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"application_id" uuid NOT NULL,
	"candidate_id" uuid NOT NULL,
	"vacancy_id" uuid NOT NULL,
	"round_number" integer DEFAULT 1 NOT NULL,
	"interview_type" varchar(50) NOT NULL,
	"interview_mode" varchar(30) DEFAULT 'In-Person' NOT NULL,
	"scheduled_date" date NOT NULL,
	"scheduled_time" varchar(10) NOT NULL,
	"location_venue" varchar(200),
	"meeting_link" text,
	"interview_status" varchar(30) DEFAULT 'SCHEDULED' NOT NULL,
	"overall_result" varchar(30),
	"remarks" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "candidate_interviews" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "candidate_interviews" ADD COLUMN IF NOT EXISTS "application_id" uuid;
ALTER TABLE "candidate_interviews" ADD COLUMN IF NOT EXISTS "candidate_id" uuid;
ALTER TABLE "candidate_interviews" ADD COLUMN IF NOT EXISTS "vacancy_id" uuid;
ALTER TABLE "candidate_interviews" ADD COLUMN IF NOT EXISTS "round_number" integer DEFAULT 1 NOT NULL;
ALTER TABLE "candidate_interviews" ADD COLUMN IF NOT EXISTS "interview_type" varchar(50);
ALTER TABLE "candidate_interviews" ADD COLUMN IF NOT EXISTS "interview_mode" varchar(30) DEFAULT 'In-Person' NOT NULL;
ALTER TABLE "candidate_interviews" ADD COLUMN IF NOT EXISTS "scheduled_date" date;
ALTER TABLE "candidate_interviews" ADD COLUMN IF NOT EXISTS "scheduled_time" varchar(10);
ALTER TABLE "candidate_interviews" ADD COLUMN IF NOT EXISTS "location_venue" varchar(200);
ALTER TABLE "candidate_interviews" ADD COLUMN IF NOT EXISTS "meeting_link" text;
ALTER TABLE "candidate_interviews" ADD COLUMN IF NOT EXISTS "interview_status" varchar(30) DEFAULT 'SCHEDULED' NOT NULL;
ALTER TABLE "candidate_interviews" ADD COLUMN IF NOT EXISTS "overall_result" varchar(30);
ALTER TABLE "candidate_interviews" ADD COLUMN IF NOT EXISTS "remarks" text;
ALTER TABLE "candidate_interviews" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "candidate_interviews" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "candidate_offers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"offer_number" varchar(30) NOT NULL,
	"application_id" uuid NOT NULL,
	"candidate_id" uuid NOT NULL,
	"position_id" uuid NOT NULL,
	"designation_id" uuid NOT NULL,
	"grade_id" uuid NOT NULL,
	"template_id" uuid,
	"base_salary" numeric(15, 2) NOT NULL,
	"allowances_breakdown" jsonb,
	"gross_salary" numeric(15, 2) NOT NULL,
	"benefits_summary" text,
	"offer_date" date DEFAULT CURRENT_DATE NOT NULL,
	"joining_date" date NOT NULL,
	"expiry_date" date NOT NULL,
	"offer_status" varchar(30) DEFAULT 'DRAFT' NOT NULL,
	"generated_offer_letter_text" text,
	"candidate_signed_document_url" text,
	"acceptance_rejection_date" date,
	"acceptance_notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "candidate_offers_offer_number_unique" UNIQUE("offer_number")
);;

ALTER TABLE "candidate_offers" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "candidate_offers" ADD COLUMN IF NOT EXISTS "offer_number" varchar(30);
ALTER TABLE "candidate_offers" ADD COLUMN IF NOT EXISTS "application_id" uuid;
ALTER TABLE "candidate_offers" ADD COLUMN IF NOT EXISTS "candidate_id" uuid;
ALTER TABLE "candidate_offers" ADD COLUMN IF NOT EXISTS "position_id" uuid;
ALTER TABLE "candidate_offers" ADD COLUMN IF NOT EXISTS "designation_id" uuid;
ALTER TABLE "candidate_offers" ADD COLUMN IF NOT EXISTS "grade_id" uuid;
ALTER TABLE "candidate_offers" ADD COLUMN IF NOT EXISTS "template_id" uuid;
ALTER TABLE "candidate_offers" ADD COLUMN IF NOT EXISTS "base_salary" numeric(15, 2);
ALTER TABLE "candidate_offers" ADD COLUMN IF NOT EXISTS "allowances_breakdown" jsonb;
ALTER TABLE "candidate_offers" ADD COLUMN IF NOT EXISTS "gross_salary" numeric(15, 2);
ALTER TABLE "candidate_offers" ADD COLUMN IF NOT EXISTS "benefits_summary" text;
ALTER TABLE "candidate_offers" ADD COLUMN IF NOT EXISTS "offer_date" date DEFAULT CURRENT_DATE NOT NULL;
ALTER TABLE "candidate_offers" ADD COLUMN IF NOT EXISTS "joining_date" date;
ALTER TABLE "candidate_offers" ADD COLUMN IF NOT EXISTS "expiry_date" date;
ALTER TABLE "candidate_offers" ADD COLUMN IF NOT EXISTS "offer_status" varchar(30) DEFAULT 'DRAFT' NOT NULL;
ALTER TABLE "candidate_offers" ADD COLUMN IF NOT EXISTS "generated_offer_letter_text" text;
ALTER TABLE "candidate_offers" ADD COLUMN IF NOT EXISTS "candidate_signed_document_url" text;
ALTER TABLE "candidate_offers" ADD COLUMN IF NOT EXISTS "acceptance_rejection_date" date;
ALTER TABLE "candidate_offers" ADD COLUMN IF NOT EXISTS "acceptance_notes" text;
ALTER TABLE "candidate_offers" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "candidate_offers" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "candidate_resumes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"candidate_id" uuid NOT NULL,
	"application_id" uuid,
	"file_name" varchar(200) NOT NULL,
	"file_url" text NOT NULL,
	"file_type" varchar(50) DEFAULT 'PDF',
	"file_size_bytes" integer,
	"version" varchar(20) DEFAULT '1.0',
	"is_current" boolean DEFAULT true NOT NULL,
	"uploaded_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "candidate_resumes" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "candidate_resumes" ADD COLUMN IF NOT EXISTS "candidate_id" uuid;
ALTER TABLE "candidate_resumes" ADD COLUMN IF NOT EXISTS "application_id" uuid;
ALTER TABLE "candidate_resumes" ADD COLUMN IF NOT EXISTS "file_name" varchar(200);
ALTER TABLE "candidate_resumes" ADD COLUMN IF NOT EXISTS "file_url" text;
ALTER TABLE "candidate_resumes" ADD COLUMN IF NOT EXISTS "file_type" varchar(50) DEFAULT 'PDF';
ALTER TABLE "candidate_resumes" ADD COLUMN IF NOT EXISTS "file_size_bytes" integer;
ALTER TABLE "candidate_resumes" ADD COLUMN IF NOT EXISTS "version" varchar(20) DEFAULT '1.0';
ALTER TABLE "candidate_resumes" ADD COLUMN IF NOT EXISTS "is_current" boolean DEFAULT true NOT NULL;
ALTER TABLE "candidate_resumes" ADD COLUMN IF NOT EXISTS "uploaded_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "candidate_screenings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"application_id" uuid NOT NULL,
	"screened_by_user_id" uuid NOT NULL,
	"screening_date" date DEFAULT CURRENT_DATE NOT NULL,
	"qualification_match" boolean DEFAULT true NOT NULL,
	"experience_match" boolean DEFAULT true NOT NULL,
	"skills_match" boolean DEFAULT true NOT NULL,
	"salary_fit" boolean DEFAULT true NOT NULL,
	"notice_period_acceptable" boolean DEFAULT true NOT NULL,
	"screening_result" varchar(20) NOT NULL,
	"recommendation" varchar(30) NOT NULL,
	"comments" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "candidate_screenings" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "candidate_screenings" ADD COLUMN IF NOT EXISTS "application_id" uuid;
ALTER TABLE "candidate_screenings" ADD COLUMN IF NOT EXISTS "screened_by_user_id" uuid;
ALTER TABLE "candidate_screenings" ADD COLUMN IF NOT EXISTS "screening_date" date DEFAULT CURRENT_DATE NOT NULL;
ALTER TABLE "candidate_screenings" ADD COLUMN IF NOT EXISTS "qualification_match" boolean DEFAULT true NOT NULL;
ALTER TABLE "candidate_screenings" ADD COLUMN IF NOT EXISTS "experience_match" boolean DEFAULT true NOT NULL;
ALTER TABLE "candidate_screenings" ADD COLUMN IF NOT EXISTS "skills_match" boolean DEFAULT true NOT NULL;
ALTER TABLE "candidate_screenings" ADD COLUMN IF NOT EXISTS "salary_fit" boolean DEFAULT true NOT NULL;
ALTER TABLE "candidate_screenings" ADD COLUMN IF NOT EXISTS "notice_period_acceptable" boolean DEFAULT true NOT NULL;
ALTER TABLE "candidate_screenings" ADD COLUMN IF NOT EXISTS "screening_result" varchar(20);
ALTER TABLE "candidate_screenings" ADD COLUMN IF NOT EXISTS "recommendation" varchar(30);
ALTER TABLE "candidate_screenings" ADD COLUMN IF NOT EXISTS "comments" text;
ALTER TABLE "candidate_screenings" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "candidate_selections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"application_id" uuid NOT NULL,
	"candidate_id" uuid NOT NULL,
	"vacancy_id" uuid NOT NULL,
	"recommended_designation_id" uuid NOT NULL,
	"recommended_grade_id" uuid NOT NULL,
	"proposed_salary" numeric(15, 2) NOT NULL,
	"employment_type_id" uuid,
	"employee_category_id" uuid,
	"proposed_joining_date" date NOT NULL,
	"reporting_manager_employee_id" uuid,
	"cost_centre_id" uuid,
	"selection_status" varchar(30) DEFAULT 'PENDING_APPROVAL' NOT NULL,
	"selection_remarks" text,
	"approved_by_user_id" uuid,
	"approval_date" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "candidate_selections" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "candidate_selections" ADD COLUMN IF NOT EXISTS "application_id" uuid;
ALTER TABLE "candidate_selections" ADD COLUMN IF NOT EXISTS "candidate_id" uuid;
ALTER TABLE "candidate_selections" ADD COLUMN IF NOT EXISTS "vacancy_id" uuid;
ALTER TABLE "candidate_selections" ADD COLUMN IF NOT EXISTS "recommended_designation_id" uuid;
ALTER TABLE "candidate_selections" ADD COLUMN IF NOT EXISTS "recommended_grade_id" uuid;
ALTER TABLE "candidate_selections" ADD COLUMN IF NOT EXISTS "proposed_salary" numeric(15, 2);
ALTER TABLE "candidate_selections" ADD COLUMN IF NOT EXISTS "employment_type_id" uuid;
ALTER TABLE "candidate_selections" ADD COLUMN IF NOT EXISTS "employee_category_id" uuid;
ALTER TABLE "candidate_selections" ADD COLUMN IF NOT EXISTS "proposed_joining_date" date;
ALTER TABLE "candidate_selections" ADD COLUMN IF NOT EXISTS "reporting_manager_employee_id" uuid;
ALTER TABLE "candidate_selections" ADD COLUMN IF NOT EXISTS "cost_centre_id" uuid;
ALTER TABLE "candidate_selections" ADD COLUMN IF NOT EXISTS "selection_status" varchar(30) DEFAULT 'PENDING_APPROVAL' NOT NULL;
ALTER TABLE "candidate_selections" ADD COLUMN IF NOT EXISTS "selection_remarks" text;
ALTER TABLE "candidate_selections" ADD COLUMN IF NOT EXISTS "approved_by_user_id" uuid;
ALTER TABLE "candidate_selections" ADD COLUMN IF NOT EXISTS "approval_date" timestamp with time zone;
ALTER TABLE "candidate_selections" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "candidate_sources" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"source_code" varchar(30) NOT NULL,
	"source_name" varchar(100) NOT NULL,
	"source_type" varchar(50) NOT NULL,
	"description" text,
	"status" varchar(20) DEFAULT 'ACTIVE' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "candidate_sources_source_code_unique" UNIQUE("source_code")
);;

ALTER TABLE "candidate_sources" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "candidate_sources" ADD COLUMN IF NOT EXISTS "source_code" varchar(30);
ALTER TABLE "candidate_sources" ADD COLUMN IF NOT EXISTS "source_name" varchar(100);
ALTER TABLE "candidate_sources" ADD COLUMN IF NOT EXISTS "source_type" varchar(50);
ALTER TABLE "candidate_sources" ADD COLUMN IF NOT EXISTS "description" text;
ALTER TABLE "candidate_sources" ADD COLUMN IF NOT EXISTS "status" varchar(20) DEFAULT 'ACTIVE' NOT NULL;
ALTER TABLE "candidate_sources" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "candidates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"candidate_number" varchar(30) NOT NULL,
	"first_name" varchar(100) NOT NULL,
	"middle_name" varchar(100),
	"last_name" varchar(100) NOT NULL,
	"full_name" varchar(250) NOT NULL,
	"father_name" varchar(150),
	"identity_number" varchar(50),
	"date_of_birth" date,
	"gender" varchar(20),
	"mobile" varchar(50) NOT NULL,
	"email" varchar(150) NOT NULL,
	"city" varchar(100),
	"province" varchar(100),
	"country" varchar(100) DEFAULT 'Pakistan',
	"current_employer" varchar(150),
	"current_designation" varchar(150),
	"current_salary" numeric(15, 2),
	"expected_salary" numeric(15, 2),
	"notice_period_days" integer DEFAULT 30,
	"total_experience_years" numeric(4, 1) DEFAULT '0.0',
	"relevant_experience_years" numeric(4, 1) DEFAULT '0.0',
	"highest_qualification" varchar(100),
	"primary_skills" text,
	"source_id" uuid,
	"candidate_status" varchar(30) DEFAULT 'AVAILABLE' NOT NULL,
	"converted_employee_id" uuid,
	"remarks" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "candidates_candidate_number_unique" UNIQUE("candidate_number")
);;

ALTER TABLE "candidates" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "candidates" ADD COLUMN IF NOT EXISTS "candidate_number" varchar(30);
ALTER TABLE "candidates" ADD COLUMN IF NOT EXISTS "first_name" varchar(100);
ALTER TABLE "candidates" ADD COLUMN IF NOT EXISTS "middle_name" varchar(100);
ALTER TABLE "candidates" ADD COLUMN IF NOT EXISTS "last_name" varchar(100);
ALTER TABLE "candidates" ADD COLUMN IF NOT EXISTS "full_name" varchar(250);
ALTER TABLE "candidates" ADD COLUMN IF NOT EXISTS "father_name" varchar(150);
ALTER TABLE "candidates" ADD COLUMN IF NOT EXISTS "identity_number" varchar(50);
ALTER TABLE "candidates" ADD COLUMN IF NOT EXISTS "date_of_birth" date;
ALTER TABLE "candidates" ADD COLUMN IF NOT EXISTS "gender" varchar(20);
ALTER TABLE "candidates" ADD COLUMN IF NOT EXISTS "mobile" varchar(50);
ALTER TABLE "candidates" ADD COLUMN IF NOT EXISTS "email" varchar(150);
ALTER TABLE "candidates" ADD COLUMN IF NOT EXISTS "city" varchar(100);
ALTER TABLE "candidates" ADD COLUMN IF NOT EXISTS "province" varchar(100);
ALTER TABLE "candidates" ADD COLUMN IF NOT EXISTS "country" varchar(100) DEFAULT 'Pakistan';
ALTER TABLE "candidates" ADD COLUMN IF NOT EXISTS "current_employer" varchar(150);
ALTER TABLE "candidates" ADD COLUMN IF NOT EXISTS "current_designation" varchar(150);
ALTER TABLE "candidates" ADD COLUMN IF NOT EXISTS "current_salary" numeric(15, 2);
ALTER TABLE "candidates" ADD COLUMN IF NOT EXISTS "expected_salary" numeric(15, 2);
ALTER TABLE "candidates" ADD COLUMN IF NOT EXISTS "notice_period_days" integer DEFAULT 30;
ALTER TABLE "candidates" ADD COLUMN IF NOT EXISTS "total_experience_years" numeric(4, 1) DEFAULT '0.0';
ALTER TABLE "candidates" ADD COLUMN IF NOT EXISTS "relevant_experience_years" numeric(4, 1) DEFAULT '0.0';
ALTER TABLE "candidates" ADD COLUMN IF NOT EXISTS "highest_qualification" varchar(100);
ALTER TABLE "candidates" ADD COLUMN IF NOT EXISTS "primary_skills" text;
ALTER TABLE "candidates" ADD COLUMN IF NOT EXISTS "source_id" uuid;
ALTER TABLE "candidates" ADD COLUMN IF NOT EXISTS "candidate_status" varchar(30) DEFAULT 'AVAILABLE' NOT NULL;
ALTER TABLE "candidates" ADD COLUMN IF NOT EXISTS "converted_employee_id" uuid;
ALTER TABLE "candidates" ADD COLUMN IF NOT EXISTS "remarks" text;
ALTER TABLE "candidates" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "candidates" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "companies" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_code" varchar(20) NOT NULL,
	"company_name" varchar(150) NOT NULL,
	"legal_name" varchar(200) NOT NULL,
	"registration_number" varchar(100),
	"ntn" varchar(50),
	"strn" varchar(50),
	"address" text NOT NULL,
	"city" varchar(100) NOT NULL,
	"province" varchar(100) NOT NULL,
	"country" varchar(100) DEFAULT 'Pakistan' NOT NULL,
	"phone" varchar(50),
	"email" varchar(150),
	"status" varchar(20) DEFAULT 'ACTIVE' NOT NULL,
	"effective_from" date DEFAULT CURRENT_DATE NOT NULL,
	"effective_to" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	CONSTRAINT "companies_company_code_unique" UNIQUE("company_code")
);;

ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "company_code" varchar(20);
ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "company_name" varchar(150);
ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "legal_name" varchar(200);
ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "registration_number" varchar(100);
ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "ntn" varchar(50);
ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "strn" varchar(50);
ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "address" text;
ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "city" varchar(100);
ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "province" varchar(100);
ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "country" varchar(100) DEFAULT 'Pakistan' NOT NULL;
ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "phone" varchar(50);
ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "email" varchar(150);
ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "status" varchar(20) DEFAULT 'ACTIVE' NOT NULL;
ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "effective_from" date DEFAULT CURRENT_DATE NOT NULL;
ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "effective_to" date;
ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "created_by" uuid;
ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "updated_by" uuid;

CREATE TABLE IF NOT EXISTS "competency_library" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"competency_code" varchar(50) NOT NULL,
	"competency_name" varchar(150) NOT NULL,
	"category" varchar(100) DEFAULT 'CORE' NOT NULL,
	"description" text,
	"applicable_grade_id" uuid,
	"applicable_category_id" uuid,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid
);;

ALTER TABLE "competency_library" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "competency_library" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "competency_library" ADD COLUMN IF NOT EXISTS "competency_code" varchar(50);
ALTER TABLE "competency_library" ADD COLUMN IF NOT EXISTS "competency_name" varchar(150);
ALTER TABLE "competency_library" ADD COLUMN IF NOT EXISTS "category" varchar(100) DEFAULT 'CORE' NOT NULL;
ALTER TABLE "competency_library" ADD COLUMN IF NOT EXISTS "description" text;
ALTER TABLE "competency_library" ADD COLUMN IF NOT EXISTS "applicable_grade_id" uuid;
ALTER TABLE "competency_library" ADD COLUMN IF NOT EXISTS "applicable_category_id" uuid;
ALTER TABLE "competency_library" ADD COLUMN IF NOT EXISTS "is_active" boolean DEFAULT true NOT NULL;
ALTER TABLE "competency_library" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "competency_library" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "competency_library" ADD COLUMN IF NOT EXISTS "created_by" uuid;

CREATE TABLE IF NOT EXISTS "cost_centres" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"location_id" uuid,
	"department_id" uuid,
	"cost_centre_code" varchar(30) NOT NULL,
	"cost_centre_name" varchar(150) NOT NULL,
	"parent_cost_centre_id" uuid,
	"description" text,
	"status" varchar(20) DEFAULT 'ACTIVE' NOT NULL,
	"effective_from" date DEFAULT CURRENT_DATE NOT NULL,
	"effective_to" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_by" uuid
);;

ALTER TABLE "cost_centres" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "cost_centres" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "cost_centres" ADD COLUMN IF NOT EXISTS "location_id" uuid;
ALTER TABLE "cost_centres" ADD COLUMN IF NOT EXISTS "department_id" uuid;
ALTER TABLE "cost_centres" ADD COLUMN IF NOT EXISTS "cost_centre_code" varchar(30);
ALTER TABLE "cost_centres" ADD COLUMN IF NOT EXISTS "cost_centre_name" varchar(150);
ALTER TABLE "cost_centres" ADD COLUMN IF NOT EXISTS "parent_cost_centre_id" uuid;
ALTER TABLE "cost_centres" ADD COLUMN IF NOT EXISTS "description" text;
ALTER TABLE "cost_centres" ADD COLUMN IF NOT EXISTS "status" varchar(20) DEFAULT 'ACTIVE' NOT NULL;
ALTER TABLE "cost_centres" ADD COLUMN IF NOT EXISTS "effective_from" date DEFAULT CURRENT_DATE NOT NULL;
ALTER TABLE "cost_centres" ADD COLUMN IF NOT EXISTS "effective_to" date;
ALTER TABLE "cost_centres" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "cost_centres" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "cost_centres" ADD COLUMN IF NOT EXISTS "created_by" uuid;
ALTER TABLE "cost_centres" ADD COLUMN IF NOT EXISTS "updated_by" uuid;

CREATE TABLE IF NOT EXISTS "daily_attendance" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"employee_id" uuid NOT NULL,
	"company_id" uuid NOT NULL,
	"location_id" uuid NOT NULL,
	"department_id" uuid,
	"section_id" uuid,
	"shift_id" uuid,
	"roster_id" uuid,
	"attendance_date" date NOT NULL,
	"first_punch_in" timestamp with time zone,
	"last_punch_out" timestamp with time zone,
	"scheduled_in" varchar(10),
	"scheduled_out" varchar(10),
	"actual_in" varchar(10),
	"actual_out" varchar(10),
	"actual_work_minutes" integer DEFAULT 0 NOT NULL,
	"break_minutes" integer DEFAULT 0 NOT NULL,
	"late_minutes" integer DEFAULT 0 NOT NULL,
	"early_departure_minutes" integer DEFAULT 0 NOT NULL,
	"overtime_minutes" integer DEFAULT 0 NOT NULL,
	"scheduled_hours" numeric(5, 2) DEFAULT '8.00',
	"worked_hours" numeric(5, 2) DEFAULT '0.00',
	"normal_hours" numeric(5, 2) DEFAULT '0.00',
	"overtime_hours" numeric(5, 2) DEFAULT '0.00',
	"short_hours" numeric(5, 2) DEFAULT '0.00',
	"absent_hours" numeric(5, 2) DEFAULT '0.00',
	"attendance_status" varchar(30) DEFAULT 'PRESENT' NOT NULL,
	"attendance_source" varchar(30) DEFAULT 'BIOMETRIC',
	"is_leave" boolean DEFAULT false NOT NULL,
	"leave_type_code" varchar(50),
	"is_late" boolean DEFAULT false NOT NULL,
	"is_half_day" boolean DEFAULT false NOT NULL,
	"is_overtime" boolean DEFAULT false NOT NULL,
	"is_regularized" boolean DEFAULT false NOT NULL,
	"regularization_status" varchar(30) DEFAULT 'NONE',
	"regularization_reason" text,
	"regularized_by" uuid,
	"approval_status" varchar(30) DEFAULT 'APPROVED',
	"processing_status" varchar(30) DEFAULT 'PROCESSED',
	"remarks" text,
	"processed_at" timestamp with time zone DEFAULT now(),
	"processed_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "daily_attendance" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "daily_attendance" ADD COLUMN IF NOT EXISTS "employee_id" uuid;
ALTER TABLE "daily_attendance" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "daily_attendance" ADD COLUMN IF NOT EXISTS "location_id" uuid;
ALTER TABLE "daily_attendance" ADD COLUMN IF NOT EXISTS "department_id" uuid;
ALTER TABLE "daily_attendance" ADD COLUMN IF NOT EXISTS "section_id" uuid;
ALTER TABLE "daily_attendance" ADD COLUMN IF NOT EXISTS "shift_id" uuid;
ALTER TABLE "daily_attendance" ADD COLUMN IF NOT EXISTS "roster_id" uuid;
ALTER TABLE "daily_attendance" ADD COLUMN IF NOT EXISTS "attendance_date" date;
ALTER TABLE "daily_attendance" ADD COLUMN IF NOT EXISTS "first_punch_in" timestamp with time zone;
ALTER TABLE "daily_attendance" ADD COLUMN IF NOT EXISTS "last_punch_out" timestamp with time zone;
ALTER TABLE "daily_attendance" ADD COLUMN IF NOT EXISTS "scheduled_in" varchar(10);
ALTER TABLE "daily_attendance" ADD COLUMN IF NOT EXISTS "scheduled_out" varchar(10);
ALTER TABLE "daily_attendance" ADD COLUMN IF NOT EXISTS "actual_in" varchar(10);
ALTER TABLE "daily_attendance" ADD COLUMN IF NOT EXISTS "actual_out" varchar(10);
ALTER TABLE "daily_attendance" ADD COLUMN IF NOT EXISTS "actual_work_minutes" integer DEFAULT 0 NOT NULL;
ALTER TABLE "daily_attendance" ADD COLUMN IF NOT EXISTS "break_minutes" integer DEFAULT 0 NOT NULL;
ALTER TABLE "daily_attendance" ADD COLUMN IF NOT EXISTS "late_minutes" integer DEFAULT 0 NOT NULL;
ALTER TABLE "daily_attendance" ADD COLUMN IF NOT EXISTS "early_departure_minutes" integer DEFAULT 0 NOT NULL;
ALTER TABLE "daily_attendance" ADD COLUMN IF NOT EXISTS "overtime_minutes" integer DEFAULT 0 NOT NULL;
ALTER TABLE "daily_attendance" ADD COLUMN IF NOT EXISTS "scheduled_hours" numeric(5, 2) DEFAULT '8.00';
ALTER TABLE "daily_attendance" ADD COLUMN IF NOT EXISTS "worked_hours" numeric(5, 2) DEFAULT '0.00';
ALTER TABLE "daily_attendance" ADD COLUMN IF NOT EXISTS "normal_hours" numeric(5, 2) DEFAULT '0.00';
ALTER TABLE "daily_attendance" ADD COLUMN IF NOT EXISTS "overtime_hours" numeric(5, 2) DEFAULT '0.00';
ALTER TABLE "daily_attendance" ADD COLUMN IF NOT EXISTS "short_hours" numeric(5, 2) DEFAULT '0.00';
ALTER TABLE "daily_attendance" ADD COLUMN IF NOT EXISTS "absent_hours" numeric(5, 2) DEFAULT '0.00';
ALTER TABLE "daily_attendance" ADD COLUMN IF NOT EXISTS "attendance_status" varchar(30) DEFAULT 'PRESENT' NOT NULL;
ALTER TABLE "daily_attendance" ADD COLUMN IF NOT EXISTS "attendance_source" varchar(30) DEFAULT 'BIOMETRIC';
ALTER TABLE "daily_attendance" ADD COLUMN IF NOT EXISTS "is_leave" boolean DEFAULT false NOT NULL;
ALTER TABLE "daily_attendance" ADD COLUMN IF NOT EXISTS "leave_type_code" varchar(50);
ALTER TABLE "daily_attendance" ADD COLUMN IF NOT EXISTS "is_late" boolean DEFAULT false NOT NULL;
ALTER TABLE "daily_attendance" ADD COLUMN IF NOT EXISTS "is_half_day" boolean DEFAULT false NOT NULL;
ALTER TABLE "daily_attendance" ADD COLUMN IF NOT EXISTS "is_overtime" boolean DEFAULT false NOT NULL;
ALTER TABLE "daily_attendance" ADD COLUMN IF NOT EXISTS "is_regularized" boolean DEFAULT false NOT NULL;
ALTER TABLE "daily_attendance" ADD COLUMN IF NOT EXISTS "regularization_status" varchar(30) DEFAULT 'NONE';
ALTER TABLE "daily_attendance" ADD COLUMN IF NOT EXISTS "regularization_reason" text;
ALTER TABLE "daily_attendance" ADD COLUMN IF NOT EXISTS "regularized_by" uuid;
ALTER TABLE "daily_attendance" ADD COLUMN IF NOT EXISTS "approval_status" varchar(30) DEFAULT 'APPROVED';
ALTER TABLE "daily_attendance" ADD COLUMN IF NOT EXISTS "processing_status" varchar(30) DEFAULT 'PROCESSED';
ALTER TABLE "daily_attendance" ADD COLUMN IF NOT EXISTS "remarks" text;
ALTER TABLE "daily_attendance" ADD COLUMN IF NOT EXISTS "processed_at" timestamp with time zone DEFAULT now();
ALTER TABLE "daily_attendance" ADD COLUMN IF NOT EXISTS "processed_by" uuid;
ALTER TABLE "daily_attendance" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "daily_attendance" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "departments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"location_id" uuid,
	"department_code" varchar(20) NOT NULL,
	"department_name" varchar(150) NOT NULL,
	"parent_department_id" uuid,
	"department_head_employee_id" uuid,
	"cost_center_id" uuid,
	"status" varchar(20) DEFAULT 'ACTIVE' NOT NULL,
	"effective_from" date DEFAULT CURRENT_DATE NOT NULL,
	"effective_to" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_by" uuid
);;

ALTER TABLE "departments" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "departments" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "departments" ADD COLUMN IF NOT EXISTS "location_id" uuid;
ALTER TABLE "departments" ADD COLUMN IF NOT EXISTS "department_code" varchar(20);
ALTER TABLE "departments" ADD COLUMN IF NOT EXISTS "department_name" varchar(150);
ALTER TABLE "departments" ADD COLUMN IF NOT EXISTS "parent_department_id" uuid;
ALTER TABLE "departments" ADD COLUMN IF NOT EXISTS "department_head_employee_id" uuid;
ALTER TABLE "departments" ADD COLUMN IF NOT EXISTS "cost_center_id" uuid;
ALTER TABLE "departments" ADD COLUMN IF NOT EXISTS "status" varchar(20) DEFAULT 'ACTIVE' NOT NULL;
ALTER TABLE "departments" ADD COLUMN IF NOT EXISTS "effective_from" date DEFAULT CURRENT_DATE NOT NULL;
ALTER TABLE "departments" ADD COLUMN IF NOT EXISTS "effective_to" date;
ALTER TABLE "departments" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "departments" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "departments" ADD COLUMN IF NOT EXISTS "created_by" uuid;
ALTER TABLE "departments" ADD COLUMN IF NOT EXISTS "updated_by" uuid;

CREATE TABLE IF NOT EXISTS "designations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"designation_code" varchar(20) NOT NULL,
	"designation_name" varchar(150) NOT NULL,
	"description" text,
	"status" varchar(20) DEFAULT 'ACTIVE' NOT NULL,
	"effective_from" date DEFAULT CURRENT_DATE NOT NULL,
	"effective_to" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_by" uuid
);;

ALTER TABLE "designations" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "designations" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "designations" ADD COLUMN IF NOT EXISTS "designation_code" varchar(20);
ALTER TABLE "designations" ADD COLUMN IF NOT EXISTS "designation_name" varchar(150);
ALTER TABLE "designations" ADD COLUMN IF NOT EXISTS "description" text;
ALTER TABLE "designations" ADD COLUMN IF NOT EXISTS "status" varchar(20) DEFAULT 'ACTIVE' NOT NULL;
ALTER TABLE "designations" ADD COLUMN IF NOT EXISTS "effective_from" date DEFAULT CURRENT_DATE NOT NULL;
ALTER TABLE "designations" ADD COLUMN IF NOT EXISTS "effective_to" date;
ALTER TABLE "designations" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "designations" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "designations" ADD COLUMN IF NOT EXISTS "created_by" uuid;
ALTER TABLE "designations" ADD COLUMN IF NOT EXISTS "updated_by" uuid;

CREATE TABLE IF NOT EXISTS "document_templates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"template_code" varchar(30) NOT NULL,
	"template_name" varchar(150) NOT NULL,
	"document_type" varchar(50) NOT NULL,
	"template_content" text NOT NULL,
	"version" varchar(20) DEFAULT '1.0' NOT NULL,
	"status" varchar(20) DEFAULT 'ACTIVE' NOT NULL,
	"effective_from" date DEFAULT CURRENT_DATE NOT NULL,
	"effective_to" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_by" uuid
);;

ALTER TABLE "document_templates" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "document_templates" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "document_templates" ADD COLUMN IF NOT EXISTS "template_code" varchar(30);
ALTER TABLE "document_templates" ADD COLUMN IF NOT EXISTS "template_name" varchar(150);
ALTER TABLE "document_templates" ADD COLUMN IF NOT EXISTS "document_type" varchar(50);
ALTER TABLE "document_templates" ADD COLUMN IF NOT EXISTS "template_content" text;
ALTER TABLE "document_templates" ADD COLUMN IF NOT EXISTS "version" varchar(20) DEFAULT '1.0' NOT NULL;
ALTER TABLE "document_templates" ADD COLUMN IF NOT EXISTS "status" varchar(20) DEFAULT 'ACTIVE' NOT NULL;
ALTER TABLE "document_templates" ADD COLUMN IF NOT EXISTS "effective_from" date DEFAULT CURRENT_DATE NOT NULL;
ALTER TABLE "document_templates" ADD COLUMN IF NOT EXISTS "effective_to" date;
ALTER TABLE "document_templates" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "document_templates" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "document_templates" ADD COLUMN IF NOT EXISTS "created_by" uuid;
ALTER TABLE "document_templates" ADD COLUMN IF NOT EXISTS "updated_by" uuid;

CREATE TABLE IF NOT EXISTS "employee_addresses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"employee_id" uuid NOT NULL,
	"address_type" varchar(40) NOT NULL,
	"address_line_1" text NOT NULL,
	"address_line_2" text,
	"city" varchar(100) NOT NULL,
	"district" varchar(100),
	"province" varchar(100) NOT NULL,
	"country" varchar(100) DEFAULT 'Pakistan' NOT NULL,
	"postal_code" varchar(20),
	"effective_from" date DEFAULT CURRENT_DATE NOT NULL,
	"effective_to" date,
	"is_current" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "employee_addresses" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "employee_addresses" ADD COLUMN IF NOT EXISTS "employee_id" uuid;
ALTER TABLE "employee_addresses" ADD COLUMN IF NOT EXISTS "address_type" varchar(40);
ALTER TABLE "employee_addresses" ADD COLUMN IF NOT EXISTS "address_line_1" text;
ALTER TABLE "employee_addresses" ADD COLUMN IF NOT EXISTS "address_line_2" text;
ALTER TABLE "employee_addresses" ADD COLUMN IF NOT EXISTS "city" varchar(100);
ALTER TABLE "employee_addresses" ADD COLUMN IF NOT EXISTS "district" varchar(100);
ALTER TABLE "employee_addresses" ADD COLUMN IF NOT EXISTS "province" varchar(100);
ALTER TABLE "employee_addresses" ADD COLUMN IF NOT EXISTS "country" varchar(100) DEFAULT 'Pakistan' NOT NULL;
ALTER TABLE "employee_addresses" ADD COLUMN IF NOT EXISTS "postal_code" varchar(20);
ALTER TABLE "employee_addresses" ADD COLUMN IF NOT EXISTS "effective_from" date DEFAULT CURRENT_DATE NOT NULL;
ALTER TABLE "employee_addresses" ADD COLUMN IF NOT EXISTS "effective_to" date;
ALTER TABLE "employee_addresses" ADD COLUMN IF NOT EXISTS "is_current" boolean DEFAULT true NOT NULL;
ALTER TABLE "employee_addresses" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "employee_assignments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"employee_id" uuid NOT NULL,
	"company_id" uuid NOT NULL,
	"location_id" uuid NOT NULL,
	"department_id" uuid NOT NULL,
	"section_id" uuid,
	"designation_id" uuid NOT NULL,
	"position_id" uuid,
	"grade_id" uuid,
	"cost_centre_id" uuid,
	"shift_id" uuid,
	"reporting_to_employee_id" uuid,
	"employment_type_id" uuid,
	"employee_category_id" uuid,
	"effective_from" date NOT NULL,
	"effective_to" date,
	"is_current" boolean DEFAULT true NOT NULL,
	"assignment_type" varchar(30) DEFAULT 'PERMANENT' NOT NULL,
	"movement_request_id" uuid,
	"reason" varchar(100) DEFAULT 'Initial Joining' NOT NULL,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid
);;

ALTER TABLE "employee_assignments" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "employee_assignments" ADD COLUMN IF NOT EXISTS "employee_id" uuid;
ALTER TABLE "employee_assignments" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "employee_assignments" ADD COLUMN IF NOT EXISTS "location_id" uuid;
ALTER TABLE "employee_assignments" ADD COLUMN IF NOT EXISTS "department_id" uuid;
ALTER TABLE "employee_assignments" ADD COLUMN IF NOT EXISTS "section_id" uuid;
ALTER TABLE "employee_assignments" ADD COLUMN IF NOT EXISTS "designation_id" uuid;
ALTER TABLE "employee_assignments" ADD COLUMN IF NOT EXISTS "position_id" uuid;
ALTER TABLE "employee_assignments" ADD COLUMN IF NOT EXISTS "grade_id" uuid;
ALTER TABLE "employee_assignments" ADD COLUMN IF NOT EXISTS "cost_centre_id" uuid;
ALTER TABLE "employee_assignments" ADD COLUMN IF NOT EXISTS "shift_id" uuid;
ALTER TABLE "employee_assignments" ADD COLUMN IF NOT EXISTS "reporting_to_employee_id" uuid;
ALTER TABLE "employee_assignments" ADD COLUMN IF NOT EXISTS "employment_type_id" uuid;
ALTER TABLE "employee_assignments" ADD COLUMN IF NOT EXISTS "employee_category_id" uuid;
ALTER TABLE "employee_assignments" ADD COLUMN IF NOT EXISTS "effective_from" date;
ALTER TABLE "employee_assignments" ADD COLUMN IF NOT EXISTS "effective_to" date;
ALTER TABLE "employee_assignments" ADD COLUMN IF NOT EXISTS "is_current" boolean DEFAULT true NOT NULL;
ALTER TABLE "employee_assignments" ADD COLUMN IF NOT EXISTS "assignment_type" varchar(30) DEFAULT 'PERMANENT' NOT NULL;
ALTER TABLE "employee_assignments" ADD COLUMN IF NOT EXISTS "movement_request_id" uuid;
ALTER TABLE "employee_assignments" ADD COLUMN IF NOT EXISTS "reason" varchar(100) DEFAULT 'Initial Joining' NOT NULL;
ALTER TABLE "employee_assignments" ADD COLUMN IF NOT EXISTS "notes" text;
ALTER TABLE "employee_assignments" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "employee_assignments" ADD COLUMN IF NOT EXISTS "created_by" uuid;

CREATE TABLE IF NOT EXISTS "employee_bank_accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"employee_id" uuid NOT NULL,
	"bank_name" varchar(150) NOT NULL,
	"branch_name" varchar(150),
	"branch_code" varchar(30),
	"account_title" varchar(200) NOT NULL,
	"account_number" varchar(50) NOT NULL,
	"iban" varchar(50),
	"account_type" varchar(40) DEFAULT 'Salary' NOT NULL,
	"is_primary" boolean DEFAULT true NOT NULL,
	"effective_from" date DEFAULT CURRENT_DATE NOT NULL,
	"effective_to" date,
	"verification_status" varchar(30) DEFAULT 'Unverified' NOT NULL,
	"verified_by" uuid,
	"verified_date" date,
	"status" varchar(20) DEFAULT 'ACTIVE' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "employee_bank_accounts" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "employee_bank_accounts" ADD COLUMN IF NOT EXISTS "employee_id" uuid;
ALTER TABLE "employee_bank_accounts" ADD COLUMN IF NOT EXISTS "bank_name" varchar(150);
ALTER TABLE "employee_bank_accounts" ADD COLUMN IF NOT EXISTS "branch_name" varchar(150);
ALTER TABLE "employee_bank_accounts" ADD COLUMN IF NOT EXISTS "branch_code" varchar(30);
ALTER TABLE "employee_bank_accounts" ADD COLUMN IF NOT EXISTS "account_title" varchar(200);
ALTER TABLE "employee_bank_accounts" ADD COLUMN IF NOT EXISTS "account_number" varchar(50);
ALTER TABLE "employee_bank_accounts" ADD COLUMN IF NOT EXISTS "iban" varchar(50);
ALTER TABLE "employee_bank_accounts" ADD COLUMN IF NOT EXISTS "account_type" varchar(40) DEFAULT 'Salary' NOT NULL;
ALTER TABLE "employee_bank_accounts" ADD COLUMN IF NOT EXISTS "is_primary" boolean DEFAULT true NOT NULL;
ALTER TABLE "employee_bank_accounts" ADD COLUMN IF NOT EXISTS "effective_from" date DEFAULT CURRENT_DATE NOT NULL;
ALTER TABLE "employee_bank_accounts" ADD COLUMN IF NOT EXISTS "effective_to" date;
ALTER TABLE "employee_bank_accounts" ADD COLUMN IF NOT EXISTS "verification_status" varchar(30) DEFAULT 'Unverified' NOT NULL;
ALTER TABLE "employee_bank_accounts" ADD COLUMN IF NOT EXISTS "verified_by" uuid;
ALTER TABLE "employee_bank_accounts" ADD COLUMN IF NOT EXISTS "verified_date" date;
ALTER TABLE "employee_bank_accounts" ADD COLUMN IF NOT EXISTS "status" varchar(20) DEFAULT 'ACTIVE' NOT NULL;
ALTER TABLE "employee_bank_accounts" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "employee_categories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"category_code" varchar(20) NOT NULL,
	"category_name" varchar(100) NOT NULL,
	"description" text,
	"status" varchar(20) DEFAULT 'ACTIVE' NOT NULL,
	"effective_from" date DEFAULT CURRENT_DATE NOT NULL,
	"effective_to" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_by" uuid
);;

ALTER TABLE "employee_categories" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "employee_categories" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "employee_categories" ADD COLUMN IF NOT EXISTS "category_code" varchar(20);
ALTER TABLE "employee_categories" ADD COLUMN IF NOT EXISTS "category_name" varchar(100);
ALTER TABLE "employee_categories" ADD COLUMN IF NOT EXISTS "description" text;
ALTER TABLE "employee_categories" ADD COLUMN IF NOT EXISTS "status" varchar(20) DEFAULT 'ACTIVE' NOT NULL;
ALTER TABLE "employee_categories" ADD COLUMN IF NOT EXISTS "effective_from" date DEFAULT CURRENT_DATE NOT NULL;
ALTER TABLE "employee_categories" ADD COLUMN IF NOT EXISTS "effective_to" date;
ALTER TABLE "employee_categories" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "employee_categories" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "employee_categories" ADD COLUMN IF NOT EXISTS "created_by" uuid;
ALTER TABLE "employee_categories" ADD COLUMN IF NOT EXISTS "updated_by" uuid;

CREATE TABLE IF NOT EXISTS "employee_compensation" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"employee_id" uuid NOT NULL,
	"company_id" uuid NOT NULL,
	"salary_structure_id" uuid,
	"basic_salary" numeric(15, 2) NOT NULL,
	"gross_salary" numeric(15, 2) NOT NULL,
	"currency" varchar(10) DEFAULT 'PKR' NOT NULL,
	"payment_frequency" varchar(20) DEFAULT 'MONTHLY' NOT NULL,
	"effective_from" date NOT NULL,
	"effective_to" date,
	"is_current" boolean DEFAULT true NOT NULL,
	"status" varchar(20) DEFAULT 'ACTIVE' NOT NULL,
	"remarks" text,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "employee_compensation" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "employee_compensation" ADD COLUMN IF NOT EXISTS "employee_id" uuid;
ALTER TABLE "employee_compensation" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "employee_compensation" ADD COLUMN IF NOT EXISTS "salary_structure_id" uuid;
ALTER TABLE "employee_compensation" ADD COLUMN IF NOT EXISTS "basic_salary" numeric(15, 2);
ALTER TABLE "employee_compensation" ADD COLUMN IF NOT EXISTS "gross_salary" numeric(15, 2);
ALTER TABLE "employee_compensation" ADD COLUMN IF NOT EXISTS "currency" varchar(10) DEFAULT 'PKR' NOT NULL;
ALTER TABLE "employee_compensation" ADD COLUMN IF NOT EXISTS "payment_frequency" varchar(20) DEFAULT 'MONTHLY' NOT NULL;
ALTER TABLE "employee_compensation" ADD COLUMN IF NOT EXISTS "effective_from" date;
ALTER TABLE "employee_compensation" ADD COLUMN IF NOT EXISTS "effective_to" date;
ALTER TABLE "employee_compensation" ADD COLUMN IF NOT EXISTS "is_current" boolean DEFAULT true NOT NULL;
ALTER TABLE "employee_compensation" ADD COLUMN IF NOT EXISTS "status" varchar(20) DEFAULT 'ACTIVE' NOT NULL;
ALTER TABLE "employee_compensation" ADD COLUMN IF NOT EXISTS "remarks" text;
ALTER TABLE "employee_compensation" ADD COLUMN IF NOT EXISTS "created_by" uuid;
ALTER TABLE "employee_compensation" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "employee_compensation" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "employee_contacts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"employee_id" uuid NOT NULL,
	"contact_type" varchar(40) NOT NULL,
	"mobile" varchar(50),
	"telephone" varchar(50),
	"email" varchar(150),
	"contact_name" varchar(150),
	"relationship" varchar(50),
	"is_primary" boolean DEFAULT false NOT NULL,
	"effective_from" date DEFAULT CURRENT_DATE NOT NULL,
	"effective_to" date,
	"status" varchar(20) DEFAULT 'ACTIVE' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "employee_contacts" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "employee_contacts" ADD COLUMN IF NOT EXISTS "employee_id" uuid;
ALTER TABLE "employee_contacts" ADD COLUMN IF NOT EXISTS "contact_type" varchar(40);
ALTER TABLE "employee_contacts" ADD COLUMN IF NOT EXISTS "mobile" varchar(50);
ALTER TABLE "employee_contacts" ADD COLUMN IF NOT EXISTS "telephone" varchar(50);
ALTER TABLE "employee_contacts" ADD COLUMN IF NOT EXISTS "email" varchar(150);
ALTER TABLE "employee_contacts" ADD COLUMN IF NOT EXISTS "contact_name" varchar(150);
ALTER TABLE "employee_contacts" ADD COLUMN IF NOT EXISTS "relationship" varchar(50);
ALTER TABLE "employee_contacts" ADD COLUMN IF NOT EXISTS "is_primary" boolean DEFAULT false NOT NULL;
ALTER TABLE "employee_contacts" ADD COLUMN IF NOT EXISTS "effective_from" date DEFAULT CURRENT_DATE NOT NULL;
ALTER TABLE "employee_contacts" ADD COLUMN IF NOT EXISTS "effective_to" date;
ALTER TABLE "employee_contacts" ADD COLUMN IF NOT EXISTS "status" varchar(20) DEFAULT 'ACTIVE' NOT NULL;
ALTER TABLE "employee_contacts" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "employee_documents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"employee_id" uuid NOT NULL,
	"document_type" varchar(60) NOT NULL,
	"document_title" varchar(150) NOT NULL,
	"document_number" varchar(100),
	"issue_date" date,
	"expiry_date" date,
	"file_url" text,
	"verification_status" varchar(30) DEFAULT 'Unverified' NOT NULL,
	"verified_by" uuid,
	"verified_date" date,
	"remarks" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "employee_documents" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "employee_documents" ADD COLUMN IF NOT EXISTS "employee_id" uuid;
ALTER TABLE "employee_documents" ADD COLUMN IF NOT EXISTS "document_type" varchar(60);
ALTER TABLE "employee_documents" ADD COLUMN IF NOT EXISTS "document_title" varchar(150);
ALTER TABLE "employee_documents" ADD COLUMN IF NOT EXISTS "document_number" varchar(100);
ALTER TABLE "employee_documents" ADD COLUMN IF NOT EXISTS "issue_date" date;
ALTER TABLE "employee_documents" ADD COLUMN IF NOT EXISTS "expiry_date" date;
ALTER TABLE "employee_documents" ADD COLUMN IF NOT EXISTS "file_url" text;
ALTER TABLE "employee_documents" ADD COLUMN IF NOT EXISTS "verification_status" varchar(30) DEFAULT 'Unverified' NOT NULL;
ALTER TABLE "employee_documents" ADD COLUMN IF NOT EXISTS "verified_by" uuid;
ALTER TABLE "employee_documents" ADD COLUMN IF NOT EXISTS "verified_date" date;
ALTER TABLE "employee_documents" ADD COLUMN IF NOT EXISTS "remarks" text;
ALTER TABLE "employee_documents" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "employee_education" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"employee_id" uuid NOT NULL,
	"degree_level" varchar(50) NOT NULL,
	"qualification_name" varchar(150) NOT NULL,
	"major_subject" varchar(150),
	"institution" varchar(200) NOT NULL,
	"board_university" varchar(200),
	"start_year" integer,
	"completion_year" integer NOT NULL,
	"grade_division" varchar(50),
	"percentage_cgpa" varchar(30),
	"verification_status" varchar(30) DEFAULT 'Unverified' NOT NULL,
	"document_reference" text,
	"remarks" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "employee_education" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "employee_education" ADD COLUMN IF NOT EXISTS "employee_id" uuid;
ALTER TABLE "employee_education" ADD COLUMN IF NOT EXISTS "degree_level" varchar(50);
ALTER TABLE "employee_education" ADD COLUMN IF NOT EXISTS "qualification_name" varchar(150);
ALTER TABLE "employee_education" ADD COLUMN IF NOT EXISTS "major_subject" varchar(150);
ALTER TABLE "employee_education" ADD COLUMN IF NOT EXISTS "institution" varchar(200);
ALTER TABLE "employee_education" ADD COLUMN IF NOT EXISTS "board_university" varchar(200);
ALTER TABLE "employee_education" ADD COLUMN IF NOT EXISTS "start_year" integer;
ALTER TABLE "employee_education" ADD COLUMN IF NOT EXISTS "completion_year" integer;
ALTER TABLE "employee_education" ADD COLUMN IF NOT EXISTS "grade_division" varchar(50);
ALTER TABLE "employee_education" ADD COLUMN IF NOT EXISTS "percentage_cgpa" varchar(30);
ALTER TABLE "employee_education" ADD COLUMN IF NOT EXISTS "verification_status" varchar(30) DEFAULT 'Unverified' NOT NULL;
ALTER TABLE "employee_education" ADD COLUMN IF NOT EXISTS "document_reference" text;
ALTER TABLE "employee_education" ADD COLUMN IF NOT EXISTS "remarks" text;
ALTER TABLE "employee_education" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "employee_emergency_contacts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"employee_id" uuid NOT NULL,
	"contact_name" varchar(150) NOT NULL,
	"relationship" varchar(50) NOT NULL,
	"mobile" varchar(50) NOT NULL,
	"alternate_mobile" varchar(50),
	"address" text,
	"priority" integer DEFAULT 1 NOT NULL,
	"is_primary" boolean DEFAULT true NOT NULL,
	"status" varchar(20) DEFAULT 'ACTIVE' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "employee_emergency_contacts" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "employee_emergency_contacts" ADD COLUMN IF NOT EXISTS "employee_id" uuid;
ALTER TABLE "employee_emergency_contacts" ADD COLUMN IF NOT EXISTS "contact_name" varchar(150);
ALTER TABLE "employee_emergency_contacts" ADD COLUMN IF NOT EXISTS "relationship" varchar(50);
ALTER TABLE "employee_emergency_contacts" ADD COLUMN IF NOT EXISTS "mobile" varchar(50);
ALTER TABLE "employee_emergency_contacts" ADD COLUMN IF NOT EXISTS "alternate_mobile" varchar(50);
ALTER TABLE "employee_emergency_contacts" ADD COLUMN IF NOT EXISTS "address" text;
ALTER TABLE "employee_emergency_contacts" ADD COLUMN IF NOT EXISTS "priority" integer DEFAULT 1 NOT NULL;
ALTER TABLE "employee_emergency_contacts" ADD COLUMN IF NOT EXISTS "is_primary" boolean DEFAULT true NOT NULL;
ALTER TABLE "employee_emergency_contacts" ADD COLUMN IF NOT EXISTS "status" varchar(20) DEFAULT 'ACTIVE' NOT NULL;
ALTER TABLE "employee_emergency_contacts" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "employee_eobi" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"employee_id" uuid NOT NULL,
	"eobi_registration_number" varchar(60) NOT NULL,
	"registration_date" date,
	"eobi_status" varchar(30) DEFAULT 'Registered' NOT NULL,
	"effective_from" date DEFAULT CURRENT_DATE NOT NULL,
	"effective_to" date,
	"remarks" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "employee_eobi" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "employee_eobi" ADD COLUMN IF NOT EXISTS "employee_id" uuid;
ALTER TABLE "employee_eobi" ADD COLUMN IF NOT EXISTS "eobi_registration_number" varchar(60);
ALTER TABLE "employee_eobi" ADD COLUMN IF NOT EXISTS "registration_date" date;
ALTER TABLE "employee_eobi" ADD COLUMN IF NOT EXISTS "eobi_status" varchar(30) DEFAULT 'Registered' NOT NULL;
ALTER TABLE "employee_eobi" ADD COLUMN IF NOT EXISTS "effective_from" date DEFAULT CURRENT_DATE NOT NULL;
ALTER TABLE "employee_eobi" ADD COLUMN IF NOT EXISTS "effective_to" date;
ALTER TABLE "employee_eobi" ADD COLUMN IF NOT EXISTS "remarks" text;
ALTER TABLE "employee_eobi" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "employee_family" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"employee_id" uuid NOT NULL,
	"name" varchar(150) NOT NULL,
	"relationship" varchar(50) NOT NULL,
	"gender" varchar(20) NOT NULL,
	"date_of_birth" date,
	"identity_number" varchar(50),
	"occupation" varchar(100),
	"dependent_status" varchar(30) DEFAULT 'Dependent' NOT NULL,
	"contact_number" varchar(50),
	"is_beneficiary" boolean DEFAULT false NOT NULL,
	"remarks" text,
	"status" varchar(20) DEFAULT 'ACTIVE' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "employee_family" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "employee_family" ADD COLUMN IF NOT EXISTS "employee_id" uuid;
ALTER TABLE "employee_family" ADD COLUMN IF NOT EXISTS "name" varchar(150);
ALTER TABLE "employee_family" ADD COLUMN IF NOT EXISTS "relationship" varchar(50);
ALTER TABLE "employee_family" ADD COLUMN IF NOT EXISTS "gender" varchar(20);
ALTER TABLE "employee_family" ADD COLUMN IF NOT EXISTS "date_of_birth" date;
ALTER TABLE "employee_family" ADD COLUMN IF NOT EXISTS "identity_number" varchar(50);
ALTER TABLE "employee_family" ADD COLUMN IF NOT EXISTS "occupation" varchar(100);
ALTER TABLE "employee_family" ADD COLUMN IF NOT EXISTS "dependent_status" varchar(30) DEFAULT 'Dependent' NOT NULL;
ALTER TABLE "employee_family" ADD COLUMN IF NOT EXISTS "contact_number" varchar(50);
ALTER TABLE "employee_family" ADD COLUMN IF NOT EXISTS "is_beneficiary" boolean DEFAULT false NOT NULL;
ALTER TABLE "employee_family" ADD COLUMN IF NOT EXISTS "remarks" text;
ALTER TABLE "employee_family" ADD COLUMN IF NOT EXISTS "status" varchar(20) DEFAULT 'ACTIVE' NOT NULL;
ALTER TABLE "employee_family" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "employee_id_cards" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"onboarding_id" uuid,
	"employee_id" uuid NOT NULL,
	"card_number" varchar(50) NOT NULL,
	"card_type" varchar(50) DEFAULT 'Standard RFID Smart Card' NOT NULL,
	"issue_date" date DEFAULT CURRENT_DATE NOT NULL,
	"issued_by_user_id" uuid,
	"card_status" varchar(30) DEFAULT 'ISSUED' NOT NULL,
	"replacement_date" date,
	"replacement_reason" text,
	"return_date" date,
	"remarks" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "employee_id_cards" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "employee_id_cards" ADD COLUMN IF NOT EXISTS "onboarding_id" uuid;
ALTER TABLE "employee_id_cards" ADD COLUMN IF NOT EXISTS "employee_id" uuid;
ALTER TABLE "employee_id_cards" ADD COLUMN IF NOT EXISTS "card_number" varchar(50);
ALTER TABLE "employee_id_cards" ADD COLUMN IF NOT EXISTS "card_type" varchar(50) DEFAULT 'Standard RFID Smart Card' NOT NULL;
ALTER TABLE "employee_id_cards" ADD COLUMN IF NOT EXISTS "issue_date" date DEFAULT CURRENT_DATE NOT NULL;
ALTER TABLE "employee_id_cards" ADD COLUMN IF NOT EXISTS "issued_by_user_id" uuid;
ALTER TABLE "employee_id_cards" ADD COLUMN IF NOT EXISTS "card_status" varchar(30) DEFAULT 'ISSUED' NOT NULL;
ALTER TABLE "employee_id_cards" ADD COLUMN IF NOT EXISTS "replacement_date" date;
ALTER TABLE "employee_id_cards" ADD COLUMN IF NOT EXISTS "replacement_reason" text;
ALTER TABLE "employee_id_cards" ADD COLUMN IF NOT EXISTS "return_date" date;
ALTER TABLE "employee_id_cards" ADD COLUMN IF NOT EXISTS "remarks" text;
ALTER TABLE "employee_id_cards" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "employee_id_cards" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "employee_identity_documents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"employee_id" uuid NOT NULL,
	"document_type" varchar(50) NOT NULL,
	"document_number" varchar(100) NOT NULL,
	"issue_date" date,
	"expiry_date" date,
	"issuing_authority" varchar(150),
	"document_file_url" text,
	"verification_status" varchar(30) DEFAULT 'Unverified' NOT NULL,
	"verified_by" uuid,
	"verification_date" date,
	"remarks" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "employee_identity_documents" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "employee_identity_documents" ADD COLUMN IF NOT EXISTS "employee_id" uuid;
ALTER TABLE "employee_identity_documents" ADD COLUMN IF NOT EXISTS "document_type" varchar(50);
ALTER TABLE "employee_identity_documents" ADD COLUMN IF NOT EXISTS "document_number" varchar(100);
ALTER TABLE "employee_identity_documents" ADD COLUMN IF NOT EXISTS "issue_date" date;
ALTER TABLE "employee_identity_documents" ADD COLUMN IF NOT EXISTS "expiry_date" date;
ALTER TABLE "employee_identity_documents" ADD COLUMN IF NOT EXISTS "issuing_authority" varchar(150);
ALTER TABLE "employee_identity_documents" ADD COLUMN IF NOT EXISTS "document_file_url" text;
ALTER TABLE "employee_identity_documents" ADD COLUMN IF NOT EXISTS "verification_status" varchar(30) DEFAULT 'Unverified' NOT NULL;
ALTER TABLE "employee_identity_documents" ADD COLUMN IF NOT EXISTS "verified_by" uuid;
ALTER TABLE "employee_identity_documents" ADD COLUMN IF NOT EXISTS "verification_date" date;
ALTER TABLE "employee_identity_documents" ADD COLUMN IF NOT EXISTS "remarks" text;
ALTER TABLE "employee_identity_documents" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "employee_loans" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"loan_number" varchar(50),
	"employee_id" uuid,
	"company_id" uuid,
	"loan_type_id" uuid,
	"principal_amount" numeric,
	"interest_amount" numeric,
	"total_payable" numeric,
	"total_paid" numeric DEFAULT '0',
	"balance_amount" numeric,
	"installment_amount" numeric,
	"total_installments" integer,
	"paid_installments" integer DEFAULT 0,
	"disbursement_date" date,
	"deduction_start_month" varchar(20),
	"loan_status" varchar(30) DEFAULT 'ACTIVE',
	"created_at" timestamp with time zone DEFAULT now()
);;

ALTER TABLE "employee_loans" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "employee_loans" ADD COLUMN IF NOT EXISTS "loan_number" varchar(50);
ALTER TABLE "employee_loans" ADD COLUMN IF NOT EXISTS "employee_id" uuid;
ALTER TABLE "employee_loans" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "employee_loans" ADD COLUMN IF NOT EXISTS "loan_type_id" uuid;
ALTER TABLE "employee_loans" ADD COLUMN IF NOT EXISTS "principal_amount" numeric;
ALTER TABLE "employee_loans" ADD COLUMN IF NOT EXISTS "interest_amount" numeric;
ALTER TABLE "employee_loans" ADD COLUMN IF NOT EXISTS "total_payable" numeric;
ALTER TABLE "employee_loans" ADD COLUMN IF NOT EXISTS "total_paid" numeric DEFAULT '0';
ALTER TABLE "employee_loans" ADD COLUMN IF NOT EXISTS "balance_amount" numeric;
ALTER TABLE "employee_loans" ADD COLUMN IF NOT EXISTS "installment_amount" numeric;
ALTER TABLE "employee_loans" ADD COLUMN IF NOT EXISTS "total_installments" integer;
ALTER TABLE "employee_loans" ADD COLUMN IF NOT EXISTS "paid_installments" integer DEFAULT 0;
ALTER TABLE "employee_loans" ADD COLUMN IF NOT EXISTS "disbursement_date" date;
ALTER TABLE "employee_loans" ADD COLUMN IF NOT EXISTS "deduction_start_month" varchar(20);
ALTER TABLE "employee_loans" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now();
ALTER TABLE "employee_loans" ADD COLUMN IF NOT EXISTS "approved_amount" numeric;
ALTER TABLE "employee_loans" ADD COLUMN IF NOT EXISTS "disbursed_amount" numeric DEFAULT '0.00';
ALTER TABLE "employee_loans" ADD COLUMN IF NOT EXISTS "total_principal" numeric;
ALTER TABLE "employee_loans" ADD COLUMN IF NOT EXISTS "remaining_principal" numeric;
ALTER TABLE "employee_loans" ADD COLUMN IF NOT EXISTS "outstanding_balance" numeric;
ALTER TABLE "employee_loans" ADD COLUMN IF NOT EXISTS "tenure_months" integer;
ALTER TABLE "employee_loans" ADD COLUMN IF NOT EXISTS "remaining_installments" integer;
ALTER TABLE "employee_loans" ADD COLUMN IF NOT EXISTS "disbursement_reference" varchar(100);
ALTER TABLE "employee_loans" ADD COLUMN IF NOT EXISTS "is_historical" boolean DEFAULT false;
ALTER TABLE "employee_loans" ADD COLUMN IF NOT EXISTS "historical_recoveries_before_go_live" numeric DEFAULT '0.00';
ALTER TABLE "employee_loans" ADD COLUMN IF NOT EXISTS "initial_opening_balance" numeric DEFAULT '0.00';
ALTER TABLE "employee_loans" ADD COLUMN IF NOT EXISTS "opening_fiscal_year_id" uuid;
ALTER TABLE "employee_loans" ADD COLUMN IF NOT EXISTS "approved_by" uuid;
ALTER TABLE "employee_loans" ADD COLUMN IF NOT EXISTS "approved_at" timestamp with time zone;
ALTER TABLE "employee_loans" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now();

CREATE TABLE IF NOT EXISTS "loan_fiscal_year_opening_balances" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"loan_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"fiscal_year_id" uuid NOT NULL,
	"previous_fiscal_year_id" uuid,
	"original_loan_amount" numeric NOT NULL,
	"original_loan_date" date,
	"original_disbursement_reference" varchar(100),
	"total_recovered_prior" numeric DEFAULT '0.00' NOT NULL,
	"opening_outstanding_balance" numeric NOT NULL,
	"opening_balance_date" date NOT NULL,
	"monthly_installment" numeric DEFAULT '0.00' NOT NULL,
	"remaining_installments" integer DEFAULT 0 NOT NULL,
	"current_fy_recovered" numeric DEFAULT '0.00' NOT NULL,
	"closing_outstanding_balance" numeric DEFAULT '0.00',
	"entry_type" varchar(50) DEFAULT 'GO_LIVE_MIGRATION' NOT NULL,
	"carry_forward_status" varchar(30) DEFAULT 'ACTIVE' NOT NULL,
	"status" varchar(30) DEFAULT 'APPROVED' NOT NULL,
	"is_verified" boolean DEFAULT true NOT NULL,
	"discrepancy_note" text,
	"remarks" text,
	"supporting_document_url" text,
	"entered_by" uuid,
	"entered_at" timestamp with time zone DEFAULT now(),
	"approved_by" uuid,
	"approved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE "loan_fiscal_year_opening_balances" ADD COLUMN IF NOT EXISTS "id" uuid DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "loan_fiscal_year_opening_balances" ADD COLUMN IF NOT EXISTS "company_id" uuid NOT NULL;
ALTER TABLE "loan_fiscal_year_opening_balances" ADD COLUMN IF NOT EXISTS "loan_id" uuid NOT NULL;
ALTER TABLE "loan_fiscal_year_opening_balances" ADD COLUMN IF NOT EXISTS "employee_id" uuid NOT NULL;
ALTER TABLE "loan_fiscal_year_opening_balances" ADD COLUMN IF NOT EXISTS "fiscal_year_id" uuid NOT NULL;
ALTER TABLE "loan_fiscal_year_opening_balances" ADD COLUMN IF NOT EXISTS "previous_fiscal_year_id" uuid;
ALTER TABLE "loan_fiscal_year_opening_balances" ADD COLUMN IF NOT EXISTS "original_loan_amount" numeric NOT NULL;
ALTER TABLE "loan_fiscal_year_opening_balances" ADD COLUMN IF NOT EXISTS "original_loan_date" date;
ALTER TABLE "loan_fiscal_year_opening_balances" ADD COLUMN IF NOT EXISTS "original_disbursement_reference" varchar(100);
ALTER TABLE "loan_fiscal_year_opening_balances" ADD COLUMN IF NOT EXISTS "total_recovered_prior" numeric DEFAULT '0.00' NOT NULL;
ALTER TABLE "loan_fiscal_year_opening_balances" ADD COLUMN IF NOT EXISTS "opening_outstanding_balance" numeric;
ALTER TABLE "loan_fiscal_year_opening_balances" ADD COLUMN IF NOT EXISTS "opening_balance" numeric(15, 2) DEFAULT '0.00';
ALTER TABLE "loan_fiscal_year_opening_balances" ADD COLUMN IF NOT EXISTS "opening_principal" numeric(15, 2) DEFAULT '0.00';
ALTER TABLE "loan_fiscal_year_opening_balances" ADD COLUMN IF NOT EXISTS "opening_interest" numeric(15, 2) DEFAULT '0.00';
ALTER TABLE "loan_fiscal_year_opening_balances" ADD COLUMN IF NOT EXISTS "opening_balance_date" date NOT NULL;
ALTER TABLE "loan_fiscal_year_opening_balances" ADD COLUMN IF NOT EXISTS "monthly_installment" numeric DEFAULT '0.00' NOT NULL;
ALTER TABLE "loan_fiscal_year_opening_balances" ADD COLUMN IF NOT EXISTS "remaining_installments" integer DEFAULT 0 NOT NULL;
ALTER TABLE "loan_fiscal_year_opening_balances" ADD COLUMN IF NOT EXISTS "current_fy_recovered" numeric DEFAULT '0.00' NOT NULL;
ALTER TABLE "loan_fiscal_year_opening_balances" ADD COLUMN IF NOT EXISTS "closing_outstanding_balance" numeric DEFAULT '0.00';
ALTER TABLE "loan_fiscal_year_opening_balances" ADD COLUMN IF NOT EXISTS "entry_type" varchar(50) DEFAULT 'GO_LIVE_MIGRATION' NOT NULL;
ALTER TABLE "loan_fiscal_year_opening_balances" ADD COLUMN IF NOT EXISTS "carry_forward_status" varchar(30) DEFAULT 'ACTIVE' NOT NULL;
ALTER TABLE "loan_fiscal_year_opening_balances" ADD COLUMN IF NOT EXISTS "status" varchar(30) DEFAULT 'APPROVED' NOT NULL;
ALTER TABLE "loan_fiscal_year_opening_balances" ADD COLUMN IF NOT EXISTS "is_verified" boolean DEFAULT true NOT NULL;
ALTER TABLE "loan_fiscal_year_opening_balances" ADD COLUMN IF NOT EXISTS "discrepancy_note" text;
ALTER TABLE "loan_fiscal_year_opening_balances" ADD COLUMN IF NOT EXISTS "remarks" text;
ALTER TABLE "loan_fiscal_year_opening_balances" ADD COLUMN IF NOT EXISTS "supporting_document_url" text;
ALTER TABLE "loan_fiscal_year_opening_balances" ADD COLUMN IF NOT EXISTS "entered_by" uuid;
ALTER TABLE "loan_fiscal_year_opening_balances" ADD COLUMN IF NOT EXISTS "entered_at" timestamp with time zone DEFAULT now();
ALTER TABLE "loan_fiscal_year_opening_balances" ADD COLUMN IF NOT EXISTS "approved_by" uuid;
ALTER TABLE "loan_fiscal_year_opening_balances" ADD COLUMN IF NOT EXISTS "approved_at" timestamp with time zone;
ALTER TABLE "loan_fiscal_year_opening_balances" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "loan_fiscal_year_opening_balances" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS "uq_loan_fiscal_year_opening" ON "loan_fiscal_year_opening_balances" ("loan_id", "fiscal_year_id");

CREATE TABLE IF NOT EXISTS "employee_movement_approvals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"movement_request_id" uuid NOT NULL,
	"level_order" integer NOT NULL,
	"level_name" varchar(100) NOT NULL,
	"approver_id" uuid,
	"approver_role" varchar(50) NOT NULL,
	"action" varchar(30) DEFAULT 'PENDING' NOT NULL,
	"comments" text,
	"action_date" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "employee_movement_approvals" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "employee_movement_approvals" ADD COLUMN IF NOT EXISTS "movement_request_id" uuid;
ALTER TABLE "employee_movement_approvals" ADD COLUMN IF NOT EXISTS "level_order" integer;
ALTER TABLE "employee_movement_approvals" ADD COLUMN IF NOT EXISTS "level_name" varchar(100);
ALTER TABLE "employee_movement_approvals" ADD COLUMN IF NOT EXISTS "approver_id" uuid;
ALTER TABLE "employee_movement_approvals" ADD COLUMN IF NOT EXISTS "approver_role" varchar(50);
ALTER TABLE "employee_movement_approvals" ADD COLUMN IF NOT EXISTS "action" varchar(30) DEFAULT 'PENDING' NOT NULL;
ALTER TABLE "employee_movement_approvals" ADD COLUMN IF NOT EXISTS "comments" text;
ALTER TABLE "employee_movement_approvals" ADD COLUMN IF NOT EXISTS "action_date" timestamp with time zone;
ALTER TABLE "employee_movement_approvals" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "employee_movement_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"request_number" varchar(50) NOT NULL,
	"employee_id" uuid NOT NULL,
	"movement_type" varchar(50) NOT NULL,
	"current_company_id" uuid,
	"current_location_id" uuid,
	"current_department_id" uuid,
	"current_section_id" uuid,
	"current_position_id" uuid,
	"current_designation_id" uuid,
	"current_grade_id" uuid,
	"current_cost_centre_id" uuid,
	"current_shift_id" uuid,
	"current_reporting_to_employee_id" uuid,
	"current_basic_salary" numeric(15, 2),
	"current_gross_salary" numeric(15, 2),
	"proposed_company_id" uuid,
	"proposed_location_id" uuid,
	"proposed_department_id" uuid,
	"proposed_section_id" uuid,
	"proposed_position_id" uuid,
	"proposed_designation_id" uuid,
	"proposed_grade_id" uuid,
	"proposed_cost_centre_id" uuid,
	"proposed_shift_id" uuid,
	"proposed_reporting_to_employee_id" uuid,
	"proposed_basic_salary" numeric(15, 2),
	"proposed_gross_salary" numeric(15, 2),
	"proposed_salary_structure_id" uuid,
	"is_temporary" boolean DEFAULT false NOT NULL,
	"temporary_start_date" date,
	"temporary_end_date" date,
	"temporary_purpose" text,
	"effective_date" date NOT NULL,
	"reason" varchar(200) NOT NULL,
	"justification" text,
	"supporting_document_url" text,
	"document_reference" varchar(100),
	"performance_score" numeric(5, 2),
	"performance_rating" varchar(50),
	"performance_review_id" uuid,
	"promotion_recommendation_id" uuid,
	"salary_revision_id" uuid,
	"employee_remarks" text,
	"manager_remarks" text,
	"hod_remarks" text,
	"hr_remarks" text,
	"status" varchar(30) DEFAULT 'SUBMITTED' NOT NULL,
	"current_approver_level" integer DEFAULT 1 NOT NULL,
	"approved_by" uuid,
	"approved_at" timestamp with time zone,
	"approval_comments" text,
	"implemented_at" timestamp with time zone,
	"implemented_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_by" uuid
);;

ALTER TABLE "employee_movement_requests" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "employee_movement_requests" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "employee_movement_requests" ADD COLUMN IF NOT EXISTS "request_number" varchar(50);
ALTER TABLE "employee_movement_requests" ADD COLUMN IF NOT EXISTS "employee_id" uuid;
ALTER TABLE "employee_movement_requests" ADD COLUMN IF NOT EXISTS "movement_type" varchar(50);
ALTER TABLE "employee_movement_requests" ADD COLUMN IF NOT EXISTS "current_company_id" uuid;
ALTER TABLE "employee_movement_requests" ADD COLUMN IF NOT EXISTS "current_location_id" uuid;
ALTER TABLE "employee_movement_requests" ADD COLUMN IF NOT EXISTS "current_department_id" uuid;
ALTER TABLE "employee_movement_requests" ADD COLUMN IF NOT EXISTS "current_section_id" uuid;
ALTER TABLE "employee_movement_requests" ADD COLUMN IF NOT EXISTS "current_position_id" uuid;
ALTER TABLE "employee_movement_requests" ADD COLUMN IF NOT EXISTS "current_designation_id" uuid;
ALTER TABLE "employee_movement_requests" ADD COLUMN IF NOT EXISTS "current_grade_id" uuid;
ALTER TABLE "employee_movement_requests" ADD COLUMN IF NOT EXISTS "current_cost_centre_id" uuid;
ALTER TABLE "employee_movement_requests" ADD COLUMN IF NOT EXISTS "current_shift_id" uuid;
ALTER TABLE "employee_movement_requests" ADD COLUMN IF NOT EXISTS "current_reporting_to_employee_id" uuid;
ALTER TABLE "employee_movement_requests" ADD COLUMN IF NOT EXISTS "current_basic_salary" numeric(15, 2);
ALTER TABLE "employee_movement_requests" ADD COLUMN IF NOT EXISTS "current_gross_salary" numeric(15, 2);
ALTER TABLE "employee_movement_requests" ADD COLUMN IF NOT EXISTS "proposed_company_id" uuid;
ALTER TABLE "employee_movement_requests" ADD COLUMN IF NOT EXISTS "proposed_location_id" uuid;
ALTER TABLE "employee_movement_requests" ADD COLUMN IF NOT EXISTS "proposed_department_id" uuid;
ALTER TABLE "employee_movement_requests" ADD COLUMN IF NOT EXISTS "proposed_section_id" uuid;
ALTER TABLE "employee_movement_requests" ADD COLUMN IF NOT EXISTS "proposed_position_id" uuid;
ALTER TABLE "employee_movement_requests" ADD COLUMN IF NOT EXISTS "proposed_designation_id" uuid;
ALTER TABLE "employee_movement_requests" ADD COLUMN IF NOT EXISTS "proposed_grade_id" uuid;
ALTER TABLE "employee_movement_requests" ADD COLUMN IF NOT EXISTS "proposed_cost_centre_id" uuid;
ALTER TABLE "employee_movement_requests" ADD COLUMN IF NOT EXISTS "proposed_shift_id" uuid;
ALTER TABLE "employee_movement_requests" ADD COLUMN IF NOT EXISTS "proposed_reporting_to_employee_id" uuid;
ALTER TABLE "employee_movement_requests" ADD COLUMN IF NOT EXISTS "proposed_basic_salary" numeric(15, 2);
ALTER TABLE "employee_movement_requests" ADD COLUMN IF NOT EXISTS "proposed_gross_salary" numeric(15, 2);
ALTER TABLE "employee_movement_requests" ADD COLUMN IF NOT EXISTS "proposed_salary_structure_id" uuid;
ALTER TABLE "employee_movement_requests" ADD COLUMN IF NOT EXISTS "is_temporary" boolean DEFAULT false NOT NULL;
ALTER TABLE "employee_movement_requests" ADD COLUMN IF NOT EXISTS "temporary_start_date" date;
ALTER TABLE "employee_movement_requests" ADD COLUMN IF NOT EXISTS "temporary_end_date" date;
ALTER TABLE "employee_movement_requests" ADD COLUMN IF NOT EXISTS "temporary_purpose" text;
ALTER TABLE "employee_movement_requests" ADD COLUMN IF NOT EXISTS "effective_date" date;
ALTER TABLE "employee_movement_requests" ADD COLUMN IF NOT EXISTS "reason" varchar(200);
ALTER TABLE "employee_movement_requests" ADD COLUMN IF NOT EXISTS "justification" text;
ALTER TABLE "employee_movement_requests" ADD COLUMN IF NOT EXISTS "supporting_document_url" text;
ALTER TABLE "employee_movement_requests" ADD COLUMN IF NOT EXISTS "document_reference" varchar(100);
ALTER TABLE "employee_movement_requests" ADD COLUMN IF NOT EXISTS "performance_score" numeric(5, 2);
ALTER TABLE "employee_movement_requests" ADD COLUMN IF NOT EXISTS "performance_rating" varchar(50);
ALTER TABLE "employee_movement_requests" ADD COLUMN IF NOT EXISTS "performance_review_id" uuid;
ALTER TABLE "employee_movement_requests" ADD COLUMN IF NOT EXISTS "promotion_recommendation_id" uuid;
ALTER TABLE "employee_movement_requests" ADD COLUMN IF NOT EXISTS "salary_revision_id" uuid;
ALTER TABLE "employee_movement_requests" ADD COLUMN IF NOT EXISTS "employee_remarks" text;
ALTER TABLE "employee_movement_requests" ADD COLUMN IF NOT EXISTS "manager_remarks" text;
ALTER TABLE "employee_movement_requests" ADD COLUMN IF NOT EXISTS "hod_remarks" text;
ALTER TABLE "employee_movement_requests" ADD COLUMN IF NOT EXISTS "hr_remarks" text;
ALTER TABLE "employee_movement_requests" ADD COLUMN IF NOT EXISTS "status" varchar(30) DEFAULT 'SUBMITTED' NOT NULL;
ALTER TABLE "employee_movement_requests" ADD COLUMN IF NOT EXISTS "current_approver_level" integer DEFAULT 1 NOT NULL;
ALTER TABLE "employee_movement_requests" ADD COLUMN IF NOT EXISTS "approved_by" uuid;
ALTER TABLE "employee_movement_requests" ADD COLUMN IF NOT EXISTS "approved_at" timestamp with time zone;
ALTER TABLE "employee_movement_requests" ADD COLUMN IF NOT EXISTS "approval_comments" text;
ALTER TABLE "employee_movement_requests" ADD COLUMN IF NOT EXISTS "implemented_at" timestamp with time zone;
ALTER TABLE "employee_movement_requests" ADD COLUMN IF NOT EXISTS "implemented_by" uuid;
ALTER TABLE "employee_movement_requests" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "employee_movement_requests" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "employee_movement_requests" ADD COLUMN IF NOT EXISTS "created_by" uuid;
ALTER TABLE "employee_movement_requests" ADD COLUMN IF NOT EXISTS "updated_by" uuid;

CREATE TABLE IF NOT EXISTS "employee_orientations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"onboarding_id" uuid NOT NULL,
	"employee_id" uuid,
	"orientation_date" date NOT NULL,
	"location_venue" varchar(150),
	"trainer_name" varchar(150),
	"topics_covered" text,
	"employee_attended" boolean DEFAULT false NOT NULL,
	"employee_acknowledged" boolean DEFAULT false NOT NULL,
	"acknowledgement_date" date,
	"status" varchar(30) DEFAULT 'SCHEDULED' NOT NULL,
	"remarks" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "employee_orientations" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "employee_orientations" ADD COLUMN IF NOT EXISTS "onboarding_id" uuid;
ALTER TABLE "employee_orientations" ADD COLUMN IF NOT EXISTS "employee_id" uuid;
ALTER TABLE "employee_orientations" ADD COLUMN IF NOT EXISTS "orientation_date" date;
ALTER TABLE "employee_orientations" ADD COLUMN IF NOT EXISTS "location_venue" varchar(150);
ALTER TABLE "employee_orientations" ADD COLUMN IF NOT EXISTS "trainer_name" varchar(150);
ALTER TABLE "employee_orientations" ADD COLUMN IF NOT EXISTS "topics_covered" text;
ALTER TABLE "employee_orientations" ADD COLUMN IF NOT EXISTS "employee_attended" boolean DEFAULT false NOT NULL;
ALTER TABLE "employee_orientations" ADD COLUMN IF NOT EXISTS "employee_acknowledged" boolean DEFAULT false NOT NULL;
ALTER TABLE "employee_orientations" ADD COLUMN IF NOT EXISTS "acknowledgement_date" date;
ALTER TABLE "employee_orientations" ADD COLUMN IF NOT EXISTS "status" varchar(30) DEFAULT 'SCHEDULED' NOT NULL;
ALTER TABLE "employee_orientations" ADD COLUMN IF NOT EXISTS "remarks" text;
ALTER TABLE "employee_orientations" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "employee_orientations" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "employee_performance_kras" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"employee_id" uuid NOT NULL,
	"performance_cycle_id" uuid NOT NULL,
	"kpi_id" uuid NOT NULL,
	"kra_category" varchar(100),
	"kpi_name" varchar(150),
	"weightage" numeric(5, 2) DEFAULT '0.00' NOT NULL,
	"target" numeric(15, 2) DEFAULT '0.00' NOT NULL,
	"unit" varchar(50) DEFAULT '%',
	"baseline" numeric(15, 2) DEFAULT '0.00',
	"actual_achievement" numeric(15, 2) DEFAULT '0.00',
	"achievement_percentage" numeric(6, 2) DEFAULT '0.00',
	"due_date" date,
	"data_source" varchar(100) DEFAULT 'MANUAL',
	"employee_remarks" text,
	"manager_remarks" text,
	"status" varchar(30) DEFAULT 'ASSIGNED' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid
);;

ALTER TABLE "employee_performance_kras" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "employee_performance_kras" ADD COLUMN IF NOT EXISTS "employee_id" uuid;
ALTER TABLE "employee_performance_kras" ADD COLUMN IF NOT EXISTS "performance_cycle_id" uuid;
ALTER TABLE "employee_performance_kras" ADD COLUMN IF NOT EXISTS "kpi_id" uuid;
ALTER TABLE "employee_performance_kras" ADD COLUMN IF NOT EXISTS "kra_category" varchar(100);
ALTER TABLE "employee_performance_kras" ADD COLUMN IF NOT EXISTS "kpi_name" varchar(150);
ALTER TABLE "employee_performance_kras" ADD COLUMN IF NOT EXISTS "weightage" numeric(5, 2) DEFAULT '0.00' NOT NULL;
ALTER TABLE "employee_performance_kras" ADD COLUMN IF NOT EXISTS "target" numeric(15, 2) DEFAULT '0.00' NOT NULL;
ALTER TABLE "employee_performance_kras" ADD COLUMN IF NOT EXISTS "unit" varchar(50) DEFAULT '%';
ALTER TABLE "employee_performance_kras" ADD COLUMN IF NOT EXISTS "baseline" numeric(15, 2) DEFAULT '0.00';
ALTER TABLE "employee_performance_kras" ADD COLUMN IF NOT EXISTS "actual_achievement" numeric(15, 2) DEFAULT '0.00';
ALTER TABLE "employee_performance_kras" ADD COLUMN IF NOT EXISTS "achievement_percentage" numeric(6, 2) DEFAULT '0.00';
ALTER TABLE "employee_performance_kras" ADD COLUMN IF NOT EXISTS "due_date" date;
ALTER TABLE "employee_performance_kras" ADD COLUMN IF NOT EXISTS "data_source" varchar(100) DEFAULT 'MANUAL';
ALTER TABLE "employee_performance_kras" ADD COLUMN IF NOT EXISTS "employee_remarks" text;
ALTER TABLE "employee_performance_kras" ADD COLUMN IF NOT EXISTS "manager_remarks" text;
ALTER TABLE "employee_performance_kras" ADD COLUMN IF NOT EXISTS "status" varchar(30) DEFAULT 'ASSIGNED' NOT NULL;
ALTER TABLE "employee_performance_kras" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "employee_performance_kras" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "employee_performance_kras" ADD COLUMN IF NOT EXISTS "created_by" uuid;

CREATE TABLE IF NOT EXISTS "employee_pessi" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"employee_id" uuid NOT NULL,
	"pessi_registration_number" varchar(60) NOT NULL,
	"social_security_number" varchar(60),
	"registration_date" date,
	"status" varchar(30) DEFAULT 'Active' NOT NULL,
	"effective_from" date DEFAULT CURRENT_DATE NOT NULL,
	"effective_to" date,
	"remarks" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "employee_pessi" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "employee_pessi" ADD COLUMN IF NOT EXISTS "employee_id" uuid;
ALTER TABLE "employee_pessi" ADD COLUMN IF NOT EXISTS "pessi_registration_number" varchar(60);
ALTER TABLE "employee_pessi" ADD COLUMN IF NOT EXISTS "social_security_number" varchar(60);
ALTER TABLE "employee_pessi" ADD COLUMN IF NOT EXISTS "registration_date" date;
ALTER TABLE "employee_pessi" ADD COLUMN IF NOT EXISTS "status" varchar(30) DEFAULT 'Active' NOT NULL;
ALTER TABLE "employee_pessi" ADD COLUMN IF NOT EXISTS "effective_from" date DEFAULT CURRENT_DATE NOT NULL;
ALTER TABLE "employee_pessi" ADD COLUMN IF NOT EXISTS "effective_to" date;
ALTER TABLE "employee_pessi" ADD COLUMN IF NOT EXISTS "remarks" text;
ALTER TABLE "employee_pessi" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "employee_policy_acknowledgements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"onboarding_id" uuid,
	"employee_id" uuid NOT NULL,
	"policy_id" uuid NOT NULL,
	"policy_code" varchar(50) NOT NULL,
	"policy_name" varchar(150) NOT NULL,
	"policy_version" varchar(20) NOT NULL,
	"acknowledgement_date" date,
	"acknowledgement_method" varchar(50) DEFAULT 'DIGITAL_SIGNATURE' NOT NULL,
	"status" varchar(30) DEFAULT 'PENDING' NOT NULL,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "employee_policy_acknowledgements" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "employee_policy_acknowledgements" ADD COLUMN IF NOT EXISTS "onboarding_id" uuid;
ALTER TABLE "employee_policy_acknowledgements" ADD COLUMN IF NOT EXISTS "employee_id" uuid;
ALTER TABLE "employee_policy_acknowledgements" ADD COLUMN IF NOT EXISTS "policy_id" uuid;
ALTER TABLE "employee_policy_acknowledgements" ADD COLUMN IF NOT EXISTS "policy_code" varchar(50);
ALTER TABLE "employee_policy_acknowledgements" ADD COLUMN IF NOT EXISTS "policy_name" varchar(150);
ALTER TABLE "employee_policy_acknowledgements" ADD COLUMN IF NOT EXISTS "policy_version" varchar(20);
ALTER TABLE "employee_policy_acknowledgements" ADD COLUMN IF NOT EXISTS "acknowledgement_date" date;
ALTER TABLE "employee_policy_acknowledgements" ADD COLUMN IF NOT EXISTS "acknowledgement_method" varchar(50) DEFAULT 'DIGITAL_SIGNATURE' NOT NULL;
ALTER TABLE "employee_policy_acknowledgements" ADD COLUMN IF NOT EXISTS "status" varchar(30) DEFAULT 'PENDING' NOT NULL;
ALTER TABLE "employee_policy_acknowledgements" ADD COLUMN IF NOT EXISTS "notes" text;
ALTER TABLE "employee_policy_acknowledgements" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "employee_previous_employment" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"employee_id" uuid NOT NULL,
	"employer_name" varchar(200) NOT NULL,
	"designation" varchar(150) NOT NULL,
	"department" varchar(150),
	"joining_date" date NOT NULL,
	"leaving_date" date NOT NULL,
	"last_salary" numeric(15, 2),
	"reason_for_leaving" text,
	"reference_contact_name" varchar(150),
	"reference_contact_phone" varchar(50),
	"experience_certificate_url" text,
	"remarks" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "employee_previous_employment" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "employee_previous_employment" ADD COLUMN IF NOT EXISTS "employee_id" uuid;
ALTER TABLE "employee_previous_employment" ADD COLUMN IF NOT EXISTS "employer_name" varchar(200);
ALTER TABLE "employee_previous_employment" ADD COLUMN IF NOT EXISTS "designation" varchar(150);
ALTER TABLE "employee_previous_employment" ADD COLUMN IF NOT EXISTS "department" varchar(150);
ALTER TABLE "employee_previous_employment" ADD COLUMN IF NOT EXISTS "joining_date" date;
ALTER TABLE "employee_previous_employment" ADD COLUMN IF NOT EXISTS "leaving_date" date;
ALTER TABLE "employee_previous_employment" ADD COLUMN IF NOT EXISTS "last_salary" numeric(15, 2);
ALTER TABLE "employee_previous_employment" ADD COLUMN IF NOT EXISTS "reason_for_leaving" text;
ALTER TABLE "employee_previous_employment" ADD COLUMN IF NOT EXISTS "reference_contact_name" varchar(150);
ALTER TABLE "employee_previous_employment" ADD COLUMN IF NOT EXISTS "reference_contact_phone" varchar(50);
ALTER TABLE "employee_previous_employment" ADD COLUMN IF NOT EXISTS "experience_certificate_url" text;
ALTER TABLE "employee_previous_employment" ADD COLUMN IF NOT EXISTS "remarks" text;
ALTER TABLE "employee_previous_employment" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "employee_probation_records" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"onboarding_id" uuid,
	"employee_id" uuid NOT NULL,
	"probation_required" boolean DEFAULT true NOT NULL,
	"probation_start_date" date NOT NULL,
	"probation_period_months" integer DEFAULT 3 NOT NULL,
	"probation_end_date" date NOT NULL,
	"confirmation_due_date" date NOT NULL,
	"reporting_manager_employee_id" uuid,
	"status" varchar(30) DEFAULT 'IN_PROGRESS' NOT NULL,
	"review_notes" text,
	"evaluation_date" date,
	"evaluated_by_user_id" uuid,
	"extended_until_date" date,
	"remarks" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "employee_probation_records" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "employee_probation_records" ADD COLUMN IF NOT EXISTS "onboarding_id" uuid;
ALTER TABLE "employee_probation_records" ADD COLUMN IF NOT EXISTS "employee_id" uuid;
ALTER TABLE "employee_probation_records" ADD COLUMN IF NOT EXISTS "probation_required" boolean DEFAULT true NOT NULL;
ALTER TABLE "employee_probation_records" ADD COLUMN IF NOT EXISTS "probation_start_date" date;
ALTER TABLE "employee_probation_records" ADD COLUMN IF NOT EXISTS "probation_period_months" integer DEFAULT 3 NOT NULL;
ALTER TABLE "employee_probation_records" ADD COLUMN IF NOT EXISTS "probation_end_date" date;
ALTER TABLE "employee_probation_records" ADD COLUMN IF NOT EXISTS "confirmation_due_date" date;
ALTER TABLE "employee_probation_records" ADD COLUMN IF NOT EXISTS "reporting_manager_employee_id" uuid;
ALTER TABLE "employee_probation_records" ADD COLUMN IF NOT EXISTS "status" varchar(30) DEFAULT 'IN_PROGRESS' NOT NULL;
ALTER TABLE "employee_probation_records" ADD COLUMN IF NOT EXISTS "review_notes" text;
ALTER TABLE "employee_probation_records" ADD COLUMN IF NOT EXISTS "evaluation_date" date;
ALTER TABLE "employee_probation_records" ADD COLUMN IF NOT EXISTS "evaluated_by_user_id" uuid;
ALTER TABLE "employee_probation_records" ADD COLUMN IF NOT EXISTS "extended_until_date" date;
ALTER TABLE "employee_probation_records" ADD COLUMN IF NOT EXISTS "remarks" text;
ALTER TABLE "employee_probation_records" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "employee_probation_records" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "employee_qualifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"employee_id" uuid NOT NULL,
	"qualification_title" varchar(150) NOT NULL,
	"certification_category" varchar(100),
	"issuing_organization" varchar(200) NOT NULL,
	"certificate_number" varchar(100),
	"issue_date" date,
	"expiry_date" date,
	"verification_status" varchar(30) DEFAULT 'Unverified' NOT NULL,
	"document_reference" text,
	"remarks" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "employee_qualifications" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "employee_qualifications" ADD COLUMN IF NOT EXISTS "employee_id" uuid;
ALTER TABLE "employee_qualifications" ADD COLUMN IF NOT EXISTS "qualification_title" varchar(150);
ALTER TABLE "employee_qualifications" ADD COLUMN IF NOT EXISTS "certification_category" varchar(100);
ALTER TABLE "employee_qualifications" ADD COLUMN IF NOT EXISTS "issuing_organization" varchar(200);
ALTER TABLE "employee_qualifications" ADD COLUMN IF NOT EXISTS "certificate_number" varchar(100);
ALTER TABLE "employee_qualifications" ADD COLUMN IF NOT EXISTS "issue_date" date;
ALTER TABLE "employee_qualifications" ADD COLUMN IF NOT EXISTS "expiry_date" date;
ALTER TABLE "employee_qualifications" ADD COLUMN IF NOT EXISTS "verification_status" varchar(30) DEFAULT 'Unverified' NOT NULL;
ALTER TABLE "employee_qualifications" ADD COLUMN IF NOT EXISTS "document_reference" text;
ALTER TABLE "employee_qualifications" ADD COLUMN IF NOT EXISTS "remarks" text;
ALTER TABLE "employee_qualifications" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "employee_referrals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"referring_employee_id" uuid NOT NULL,
	"candidate_id" uuid NOT NULL,
	"vacancy_id" uuid,
	"application_id" uuid,
	"referral_date" date DEFAULT CURRENT_DATE NOT NULL,
	"relationship" varchar(100),
	"referral_bonus_eligible" boolean DEFAULT false,
	"referral_status" varchar(30) DEFAULT 'SUBMITTED' NOT NULL,
	"remarks" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "employee_referrals" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "employee_referrals" ADD COLUMN IF NOT EXISTS "referring_employee_id" uuid;
ALTER TABLE "employee_referrals" ADD COLUMN IF NOT EXISTS "candidate_id" uuid;
ALTER TABLE "employee_referrals" ADD COLUMN IF NOT EXISTS "vacancy_id" uuid;
ALTER TABLE "employee_referrals" ADD COLUMN IF NOT EXISTS "application_id" uuid;
ALTER TABLE "employee_referrals" ADD COLUMN IF NOT EXISTS "referral_date" date DEFAULT CURRENT_DATE NOT NULL;
ALTER TABLE "employee_referrals" ADD COLUMN IF NOT EXISTS "relationship" varchar(100);
ALTER TABLE "employee_referrals" ADD COLUMN IF NOT EXISTS "referral_bonus_eligible" boolean DEFAULT false;
ALTER TABLE "employee_referrals" ADD COLUMN IF NOT EXISTS "referral_status" varchar(30) DEFAULT 'SUBMITTED' NOT NULL;
ALTER TABLE "employee_referrals" ADD COLUMN IF NOT EXISTS "remarks" text;
ALTER TABLE "employee_referrals" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "employee_salary_components" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"compensation_id" uuid NOT NULL,
	"component_id" uuid NOT NULL,
	"amount" numeric(15, 2) DEFAULT '0.00' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "employee_salary_components" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "employee_salary_components" ADD COLUMN IF NOT EXISTS "compensation_id" uuid;
ALTER TABLE "employee_salary_components" ADD COLUMN IF NOT EXISTS "component_id" uuid;
ALTER TABLE "employee_salary_components" ADD COLUMN IF NOT EXISTS "amount" numeric(15, 2) DEFAULT '0.00' NOT NULL;
ALTER TABLE "employee_salary_components" ADD COLUMN IF NOT EXISTS "is_active" boolean DEFAULT true NOT NULL;
ALTER TABLE "employee_salary_components" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "employee_salary_structures" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"employee_id" uuid,
	"basic_salary" numeric,
	"house_rent_allowance" numeric,
	"medical_allowance" numeric,
	"conveyance_allowance" numeric,
	"special_allowance" numeric,
	"gross_salary" numeric,
	"effective_from" date,
	"effective_to" date,
	"is_current" boolean DEFAULT true,
	"created_at" timestamp with time zone DEFAULT now()
);;

ALTER TABLE "employee_salary_structures" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "employee_salary_structures" ADD COLUMN IF NOT EXISTS "employee_id" uuid;
ALTER TABLE "employee_salary_structures" ADD COLUMN IF NOT EXISTS "basic_salary" numeric;
ALTER TABLE "employee_salary_structures" ADD COLUMN IF NOT EXISTS "house_rent_allowance" numeric;
ALTER TABLE "employee_salary_structures" ADD COLUMN IF NOT EXISTS "medical_allowance" numeric;
ALTER TABLE "employee_salary_structures" ADD COLUMN IF NOT EXISTS "conveyance_allowance" numeric;
ALTER TABLE "employee_salary_structures" ADD COLUMN IF NOT EXISTS "special_allowance" numeric;
ALTER TABLE "employee_salary_structures" ADD COLUMN IF NOT EXISTS "gross_salary" numeric;
ALTER TABLE "employee_salary_structures" ADD COLUMN IF NOT EXISTS "effective_from" date;
ALTER TABLE "employee_salary_structures" ADD COLUMN IF NOT EXISTS "effective_to" date;
ALTER TABLE "employee_salary_structures" ADD COLUMN IF NOT EXISTS "is_current" boolean DEFAULT true;
ALTER TABLE "employee_salary_structures" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now();

CREATE TABLE IF NOT EXISTS "employee_skill_assessments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"employee_id" uuid NOT NULL,
	"skill_id" uuid NOT NULL,
	"current_proficiency" integer DEFAULT 1 NOT NULL,
	"required_proficiency" integer DEFAULT 3 NOT NULL,
	"proficiency_gap" integer DEFAULT 2 NOT NULL,
	"last_assessed_date" date DEFAULT CURRENT_DATE NOT NULL,
	"assessed_by" uuid,
	"evidence_reference" text,
	"development_action" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "employee_skill_assessments" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "employee_skill_assessments" ADD COLUMN IF NOT EXISTS "employee_id" uuid;
ALTER TABLE "employee_skill_assessments" ADD COLUMN IF NOT EXISTS "skill_id" uuid;
ALTER TABLE "employee_skill_assessments" ADD COLUMN IF NOT EXISTS "current_proficiency" integer DEFAULT 1 NOT NULL;
ALTER TABLE "employee_skill_assessments" ADD COLUMN IF NOT EXISTS "required_proficiency" integer DEFAULT 3 NOT NULL;
ALTER TABLE "employee_skill_assessments" ADD COLUMN IF NOT EXISTS "proficiency_gap" integer DEFAULT 2 NOT NULL;
ALTER TABLE "employee_skill_assessments" ADD COLUMN IF NOT EXISTS "last_assessed_date" date DEFAULT CURRENT_DATE NOT NULL;
ALTER TABLE "employee_skill_assessments" ADD COLUMN IF NOT EXISTS "assessed_by" uuid;
ALTER TABLE "employee_skill_assessments" ADD COLUMN IF NOT EXISTS "evidence_reference" text;
ALTER TABLE "employee_skill_assessments" ADD COLUMN IF NOT EXISTS "development_action" text;
ALTER TABLE "employee_skill_assessments" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "employee_skill_assessments" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "employee_skills" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"employee_id" uuid NOT NULL,
	"skill_name" varchar(100) NOT NULL,
	"skill_category" varchar(100) NOT NULL,
	"skill_level" varchar(30) DEFAULT 'Intermediate' NOT NULL,
	"years_of_experience" integer DEFAULT 1,
	"is_verified" boolean DEFAULT false NOT NULL,
	"verification_date" date,
	"remarks" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "employee_skills" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "employee_skills" ADD COLUMN IF NOT EXISTS "employee_id" uuid;
ALTER TABLE "employee_skills" ADD COLUMN IF NOT EXISTS "skill_name" varchar(100);
ALTER TABLE "employee_skills" ADD COLUMN IF NOT EXISTS "skill_category" varchar(100);
ALTER TABLE "employee_skills" ADD COLUMN IF NOT EXISTS "skill_level" varchar(30) DEFAULT 'Intermediate' NOT NULL;
ALTER TABLE "employee_skills" ADD COLUMN IF NOT EXISTS "years_of_experience" integer DEFAULT 1;
ALTER TABLE "employee_skills" ADD COLUMN IF NOT EXISTS "is_verified" boolean DEFAULT false NOT NULL;
ALTER TABLE "employee_skills" ADD COLUMN IF NOT EXISTS "verification_date" date;
ALTER TABLE "employee_skills" ADD COLUMN IF NOT EXISTS "remarks" text;
ALTER TABLE "employee_skills" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "employee_status_history" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"employee_id" uuid NOT NULL,
	"previous_status" varchar(40),
	"new_status" varchar(40) NOT NULL,
	"change_reason" text NOT NULL,
	"effective_date" date DEFAULT CURRENT_DATE NOT NULL,
	"remarks" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid
);;

ALTER TABLE "employee_status_history" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "employee_status_history" ADD COLUMN IF NOT EXISTS "employee_id" uuid;
ALTER TABLE "employee_status_history" ADD COLUMN IF NOT EXISTS "previous_status" varchar(40);
ALTER TABLE "employee_status_history" ADD COLUMN IF NOT EXISTS "new_status" varchar(40);
ALTER TABLE "employee_status_history" ADD COLUMN IF NOT EXISTS "change_reason" text;
ALTER TABLE "employee_status_history" ADD COLUMN IF NOT EXISTS "effective_date" date DEFAULT CURRENT_DATE NOT NULL;
ALTER TABLE "employee_status_history" ADD COLUMN IF NOT EXISTS "remarks" text;
ALTER TABLE "employee_status_history" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "employee_status_history" ADD COLUMN IF NOT EXISTS "created_by" uuid;

CREATE TABLE IF NOT EXISTS "employee_tax_information" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"employee_id" uuid NOT NULL,
	"ntn" varchar(50) NOT NULL,
	"tax_status" varchar(30) DEFAULT 'Filer' NOT NULL,
	"tax_profile" varchar(50) DEFAULT 'Salaried Individual',
	"tax_year" integer,
	"tax_exemption_notes" text,
	"document_reference" text,
	"effective_from" date DEFAULT CURRENT_DATE NOT NULL,
	"effective_to" date,
	"remarks" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "employee_tax_information" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "employee_tax_information" ADD COLUMN IF NOT EXISTS "employee_id" uuid;
ALTER TABLE "employee_tax_information" ADD COLUMN IF NOT EXISTS "ntn" varchar(50);
ALTER TABLE "employee_tax_information" ADD COLUMN IF NOT EXISTS "tax_status" varchar(30) DEFAULT 'Filer' NOT NULL;
ALTER TABLE "employee_tax_information" ADD COLUMN IF NOT EXISTS "tax_profile" varchar(50) DEFAULT 'Salaried Individual';
ALTER TABLE "employee_tax_information" ADD COLUMN IF NOT EXISTS "tax_year" integer;
ALTER TABLE "employee_tax_information" ADD COLUMN IF NOT EXISTS "tax_exemption_notes" text;
ALTER TABLE "employee_tax_information" ADD COLUMN IF NOT EXISTS "document_reference" text;
ALTER TABLE "employee_tax_information" ADD COLUMN IF NOT EXISTS "effective_from" date DEFAULT CURRENT_DATE NOT NULL;
ALTER TABLE "employee_tax_information" ADD COLUMN IF NOT EXISTS "effective_to" date;
ALTER TABLE "employee_tax_information" ADD COLUMN IF NOT EXISTS "remarks" text;
ALTER TABLE "employee_tax_information" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "employees" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"employee_id" varchar(30) NOT NULL,
	"first_name" varchar(100) NOT NULL,
	"middle_name" varchar(100),
	"last_name" varchar(100) NOT NULL,
	"full_name" varchar(250) NOT NULL,
	"father_name" varchar(150) NOT NULL,
	"gender" varchar(20) NOT NULL,
	"date_of_birth" date NOT NULL,
	"marital_status" varchar(30) DEFAULT 'Single' NOT NULL,
	"nationality" varchar(100) DEFAULT 'Pakistani' NOT NULL,
	"blood_group" varchar(10),
	"religion" varchar(50),
	"personal_email" varchar(150),
	"official_email" varchar(150),
	"mobile_number" varchar(50) NOT NULL,
	"alternate_mobile_number" varchar(50),
	"profile_photo_url" text,
	"joining_date" date NOT NULL,
	"confirmation_date" date,
	"employment_type_id" uuid,
	"employee_category_id" uuid,
	"company_id" uuid NOT NULL,
	"location_id" uuid NOT NULL,
	"department_id" uuid NOT NULL,
	"section_id" uuid,
	"designation_id" uuid NOT NULL,
	"position_id" uuid,
	"grade_id" uuid,
	"cost_centre_id" uuid,
	"shift_id" uuid,
	"reporting_to_employee_id" uuid,
	"employment_status" varchar(40) DEFAULT 'PROBATION' NOT NULL,
	"status" varchar(20) DEFAULT 'ACTIVE' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	CONSTRAINT "employees_employee_id_unique" UNIQUE("employee_id")
);;

ALTER TABLE "employees" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "employees" ADD COLUMN IF NOT EXISTS "employee_id" varchar(30);
ALTER TABLE "employees" ADD COLUMN IF NOT EXISTS "first_name" varchar(100);
ALTER TABLE "employees" ADD COLUMN IF NOT EXISTS "middle_name" varchar(100);
ALTER TABLE "employees" ADD COLUMN IF NOT EXISTS "last_name" varchar(100);
ALTER TABLE "employees" ADD COLUMN IF NOT EXISTS "full_name" varchar(250);
ALTER TABLE "employees" ADD COLUMN IF NOT EXISTS "father_name" varchar(150);
ALTER TABLE "employees" ADD COLUMN IF NOT EXISTS "gender" varchar(20);
ALTER TABLE "employees" ADD COLUMN IF NOT EXISTS "date_of_birth" date;
ALTER TABLE "employees" ADD COLUMN IF NOT EXISTS "marital_status" varchar(30) DEFAULT 'Single' NOT NULL;
ALTER TABLE "employees" ADD COLUMN IF NOT EXISTS "nationality" varchar(100) DEFAULT 'Pakistani' NOT NULL;
ALTER TABLE "employees" ADD COLUMN IF NOT EXISTS "blood_group" varchar(10);
ALTER TABLE "employees" ADD COLUMN IF NOT EXISTS "religion" varchar(50);
ALTER TABLE "employees" ADD COLUMN IF NOT EXISTS "personal_email" varchar(150);
ALTER TABLE "employees" ADD COLUMN IF NOT EXISTS "official_email" varchar(150);
ALTER TABLE "employees" ADD COLUMN IF NOT EXISTS "mobile_number" varchar(50);
ALTER TABLE "employees" ADD COLUMN IF NOT EXISTS "alternate_mobile_number" varchar(50);
ALTER TABLE "employees" ADD COLUMN IF NOT EXISTS "profile_photo_url" text;
ALTER TABLE "employees" ADD COLUMN IF NOT EXISTS "joining_date" date;
ALTER TABLE "employees" ADD COLUMN IF NOT EXISTS "confirmation_date" date;
ALTER TABLE "employees" ADD COLUMN IF NOT EXISTS "confirmation_status" varchar(30) DEFAULT 'PROBATION';
ALTER TABLE "employees" ADD COLUMN IF NOT EXISTS "salary_payment_method" varchar(30) DEFAULT 'ONLINE_TRANSFER';
ALTER TABLE "employees" ADD COLUMN IF NOT EXISTS "employment_type_id" uuid;
ALTER TABLE "employees" ADD COLUMN IF NOT EXISTS "employee_category_id" uuid;
ALTER TABLE "employees" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "employees" ADD COLUMN IF NOT EXISTS "location_id" uuid;
ALTER TABLE "employees" ADD COLUMN IF NOT EXISTS "department_id" uuid;
ALTER TABLE "employees" ADD COLUMN IF NOT EXISTS "section_id" uuid;
ALTER TABLE "employees" ADD COLUMN IF NOT EXISTS "designation_id" uuid;
ALTER TABLE "employees" ADD COLUMN IF NOT EXISTS "position_id" uuid;
ALTER TABLE "employees" ADD COLUMN IF NOT EXISTS "grade_id" uuid;
ALTER TABLE "employees" ADD COLUMN IF NOT EXISTS "cost_centre_id" uuid;
ALTER TABLE "employees" ADD COLUMN IF NOT EXISTS "shift_id" uuid;
ALTER TABLE "employees" ADD COLUMN IF NOT EXISTS "reporting_to_employee_id" uuid;
ALTER TABLE "employees" ADD COLUMN IF NOT EXISTS "employment_status" varchar(40) DEFAULT 'PROBATION' NOT NULL;
ALTER TABLE "employees" ADD COLUMN IF NOT EXISTS "status" varchar(20) DEFAULT 'ACTIVE' NOT NULL;
ALTER TABLE "employees" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "employees" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "employees" ADD COLUMN IF NOT EXISTS "created_by" uuid;
ALTER TABLE "employees" ADD COLUMN IF NOT EXISTS "updated_by" uuid;

CREATE TABLE IF NOT EXISTS "employment_types" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid,
	"type_code" varchar(30) NOT NULL,
	"type_name" varchar(100) NOT NULL,
	"description" text,
	"status" varchar(20) DEFAULT 'ACTIVE' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "employment_types" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "employment_types" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "employment_types" ADD COLUMN IF NOT EXISTS "type_code" varchar(30);
ALTER TABLE "employment_types" ADD COLUMN IF NOT EXISTS "type_name" varchar(100);
ALTER TABLE "employment_types" ADD COLUMN IF NOT EXISTS "description" text;
ALTER TABLE "employment_types" ADD COLUMN IF NOT EXISTS "status" varchar(20) DEFAULT 'ACTIVE' NOT NULL;
ALTER TABLE "employment_types" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "eobi_employee_monthly_contributions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"employee_id" uuid NOT NULL,
	"payroll_period_id" uuid,
	"month" integer NOT NULL,
	"year" integer NOT NULL,
	"contribution_base" numeric(15, 2) NOT NULL,
	"applicable_rate" numeric(5, 2) NOT NULL,
	"contribution_amount" numeric(15, 2) NOT NULL,
	"payment_status" varchar(30) DEFAULT 'UNPAID' NOT NULL,
	"payment_date" date,
	"payment_reference" varchar(100),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "eobi_employee_monthly_contributions" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "eobi_employee_monthly_contributions" ADD COLUMN IF NOT EXISTS "employee_id" uuid;
ALTER TABLE "eobi_employee_monthly_contributions" ADD COLUMN IF NOT EXISTS "payroll_period_id" uuid;
ALTER TABLE "eobi_employee_monthly_contributions" ADD COLUMN IF NOT EXISTS "month" integer;
ALTER TABLE "eobi_employee_monthly_contributions" ADD COLUMN IF NOT EXISTS "year" integer;
ALTER TABLE "eobi_employee_monthly_contributions" ADD COLUMN IF NOT EXISTS "contribution_base" numeric(15, 2);
ALTER TABLE "eobi_employee_monthly_contributions" ADD COLUMN IF NOT EXISTS "applicable_rate" numeric(5, 2);
ALTER TABLE "eobi_employee_monthly_contributions" ADD COLUMN IF NOT EXISTS "contribution_amount" numeric(15, 2);
ALTER TABLE "eobi_employee_monthly_contributions" ADD COLUMN IF NOT EXISTS "payment_status" varchar(30) DEFAULT 'UNPAID' NOT NULL;
ALTER TABLE "eobi_employee_monthly_contributions" ADD COLUMN IF NOT EXISTS "payment_date" date;
ALTER TABLE "eobi_employee_monthly_contributions" ADD COLUMN IF NOT EXISTS "payment_reference" varchar(100);
ALTER TABLE "eobi_employee_monthly_contributions" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "eobi_employer_monthly_contributions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"payroll_period_id" uuid,
	"employee_id" uuid NOT NULL,
	"month" integer NOT NULL,
	"year" integer NOT NULL,
	"contribution_base" numeric(15, 2) NOT NULL,
	"applicable_rate" numeric(5, 2) NOT NULL,
	"contribution_amount" numeric(15, 2) NOT NULL,
	"payment_status" varchar(30) DEFAULT 'UNPAID' NOT NULL,
	"payment_date" date,
	"payment_reference" varchar(100),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "eobi_employer_monthly_contributions" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "eobi_employer_monthly_contributions" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "eobi_employer_monthly_contributions" ADD COLUMN IF NOT EXISTS "payroll_period_id" uuid;
ALTER TABLE "eobi_employer_monthly_contributions" ADD COLUMN IF NOT EXISTS "employee_id" uuid;
ALTER TABLE "eobi_employer_monthly_contributions" ADD COLUMN IF NOT EXISTS "month" integer;
ALTER TABLE "eobi_employer_monthly_contributions" ADD COLUMN IF NOT EXISTS "year" integer;
ALTER TABLE "eobi_employer_monthly_contributions" ADD COLUMN IF NOT EXISTS "contribution_base" numeric(15, 2);
ALTER TABLE "eobi_employer_monthly_contributions" ADD COLUMN IF NOT EXISTS "applicable_rate" numeric(5, 2);
ALTER TABLE "eobi_employer_monthly_contributions" ADD COLUMN IF NOT EXISTS "contribution_amount" numeric(15, 2);
ALTER TABLE "eobi_employer_monthly_contributions" ADD COLUMN IF NOT EXISTS "payment_status" varchar(30) DEFAULT 'UNPAID' NOT NULL;
ALTER TABLE "eobi_employer_monthly_contributions" ADD COLUMN IF NOT EXISTS "payment_date" date;
ALTER TABLE "eobi_employer_monthly_contributions" ADD COLUMN IF NOT EXISTS "payment_reference" varchar(100);
ALTER TABLE "eobi_employer_monthly_contributions" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "eobi_rules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"rule_name" varchar(100) NOT NULL,
	"effective_from" date NOT NULL,
	"effective_to" date,
	"employee_rate_pct" numeric(5, 2) DEFAULT '1.00' NOT NULL,
	"employer_rate_pct" numeric(5, 2) DEFAULT '5.00' NOT NULL,
	"min_wage_base" numeric(15, 2) DEFAULT '37000.00' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "eobi_rules" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "eobi_rules" ADD COLUMN IF NOT EXISTS "rule_name" varchar(100);
ALTER TABLE "eobi_rules" ADD COLUMN IF NOT EXISTS "effective_from" date;
ALTER TABLE "eobi_rules" ADD COLUMN IF NOT EXISTS "effective_to" date;
ALTER TABLE "eobi_rules" ADD COLUMN IF NOT EXISTS "employee_rate_pct" numeric(5, 2) DEFAULT '1.00' NOT NULL;
ALTER TABLE "eobi_rules" ADD COLUMN IF NOT EXISTS "employer_rate_pct" numeric(5, 2) DEFAULT '5.00' NOT NULL;
ALTER TABLE "eobi_rules" ADD COLUMN IF NOT EXISTS "min_wage_base" numeric(15, 2) DEFAULT '37000.00' NOT NULL;
ALTER TABLE "eobi_rules" ADD COLUMN IF NOT EXISTS "is_active" boolean DEFAULT true NOT NULL;
ALTER TABLE "eobi_rules" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "grades" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"grade_code" varchar(20) NOT NULL,
	"grade_name" varchar(100) NOT NULL,
	"level" integer NOT NULL,
	"minimum_salary" numeric(15, 2) DEFAULT '0.00' NOT NULL,
	"maximum_salary" numeric(15, 2) DEFAULT '0.00' NOT NULL,
	"status" varchar(20) DEFAULT 'ACTIVE' NOT NULL,
	"effective_from" date DEFAULT CURRENT_DATE NOT NULL,
	"effective_to" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_by" uuid
);;

ALTER TABLE "grades" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "grades" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "grades" ADD COLUMN IF NOT EXISTS "grade_code" varchar(20);
ALTER TABLE "grades" ADD COLUMN IF NOT EXISTS "grade_name" varchar(100);
ALTER TABLE "grades" ADD COLUMN IF NOT EXISTS "level" integer;
ALTER TABLE "grades" ADD COLUMN IF NOT EXISTS "minimum_salary" numeric(15, 2) DEFAULT '0.00' NOT NULL;
ALTER TABLE "grades" ADD COLUMN IF NOT EXISTS "maximum_salary" numeric(15, 2) DEFAULT '0.00' NOT NULL;
ALTER TABLE "grades" ADD COLUMN IF NOT EXISTS "status" varchar(20) DEFAULT 'ACTIVE' NOT NULL;
ALTER TABLE "grades" ADD COLUMN IF NOT EXISTS "effective_from" date DEFAULT CURRENT_DATE NOT NULL;
ALTER TABLE "grades" ADD COLUMN IF NOT EXISTS "effective_to" date;
ALTER TABLE "grades" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "grades" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "grades" ADD COLUMN IF NOT EXISTS "created_by" uuid;
ALTER TABLE "grades" ADD COLUMN IF NOT EXISTS "updated_by" uuid;

CREATE TABLE IF NOT EXISTS "holidays" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"calendar_id" uuid NOT NULL,
	"holiday_name" varchar(150) NOT NULL,
	"holiday_type" varchar(50) NOT NULL,
	"holiday_date" date NOT NULL,
	"is_optional" boolean DEFAULT false NOT NULL,
	"description" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid
);;

ALTER TABLE "holidays" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "holidays" ADD COLUMN IF NOT EXISTS "calendar_id" uuid;
ALTER TABLE "holidays" ADD COLUMN IF NOT EXISTS "holiday_name" varchar(150);
ALTER TABLE "holidays" ADD COLUMN IF NOT EXISTS "holiday_type" varchar(50);
ALTER TABLE "holidays" ADD COLUMN IF NOT EXISTS "holiday_date" date;
ALTER TABLE "holidays" ADD COLUMN IF NOT EXISTS "is_optional" boolean DEFAULT false NOT NULL;
ALTER TABLE "holidays" ADD COLUMN IF NOT EXISTS "description" text;
ALTER TABLE "holidays" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "holidays" ADD COLUMN IF NOT EXISTS "created_by" uuid;

CREATE TABLE IF NOT EXISTS "hr_policies" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"policy_code" varchar(30) NOT NULL,
	"policy_name" varchar(150) NOT NULL,
	"policy_category" varchar(50) NOT NULL,
	"description" text NOT NULL,
	"version" varchar(20) DEFAULT '1.0' NOT NULL,
	"document_reference" text,
	"status" varchar(20) DEFAULT 'ACTIVE' NOT NULL,
	"effective_from" date DEFAULT CURRENT_DATE NOT NULL,
	"effective_to" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_by" uuid
);;

ALTER TABLE "hr_policies" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "hr_policies" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "hr_policies" ADD COLUMN IF NOT EXISTS "policy_code" varchar(30);
ALTER TABLE "hr_policies" ADD COLUMN IF NOT EXISTS "policy_name" varchar(150);
ALTER TABLE "hr_policies" ADD COLUMN IF NOT EXISTS "policy_category" varchar(50);
ALTER TABLE "hr_policies" ADD COLUMN IF NOT EXISTS "description" text;
ALTER TABLE "hr_policies" ADD COLUMN IF NOT EXISTS "version" varchar(20) DEFAULT '1.0' NOT NULL;
ALTER TABLE "hr_policies" ADD COLUMN IF NOT EXISTS "document_reference" text;
ALTER TABLE "hr_policies" ADD COLUMN IF NOT EXISTS "status" varchar(20) DEFAULT 'ACTIVE' NOT NULL;
ALTER TABLE "hr_policies" ADD COLUMN IF NOT EXISTS "effective_from" date DEFAULT CURRENT_DATE NOT NULL;
ALTER TABLE "hr_policies" ADD COLUMN IF NOT EXISTS "effective_to" date;
ALTER TABLE "hr_policies" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "hr_policies" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "hr_policies" ADD COLUMN IF NOT EXISTS "created_by" uuid;
ALTER TABLE "hr_policies" ADD COLUMN IF NOT EXISTS "updated_by" uuid;

CREATE TABLE IF NOT EXISTS "idp_activities" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"idp_id" uuid NOT NULL,
	"activity_type" varchar(50) DEFAULT 'TRAINING' NOT NULL,
	"title" varchar(200) NOT NULL,
	"description" text,
	"program_id" uuid,
	"target_date" date,
	"progress_percentage" numeric(5, 2) DEFAULT '0.00' NOT NULL,
	"status" varchar(30) DEFAULT 'PENDING' NOT NULL,
	"outcome" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "idp_activities" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "idp_activities" ADD COLUMN IF NOT EXISTS "idp_id" uuid;
ALTER TABLE "idp_activities" ADD COLUMN IF NOT EXISTS "activity_type" varchar(50) DEFAULT 'TRAINING' NOT NULL;
ALTER TABLE "idp_activities" ADD COLUMN IF NOT EXISTS "title" varchar(200);
ALTER TABLE "idp_activities" ADD COLUMN IF NOT EXISTS "description" text;
ALTER TABLE "idp_activities" ADD COLUMN IF NOT EXISTS "program_id" uuid;
ALTER TABLE "idp_activities" ADD COLUMN IF NOT EXISTS "target_date" date;
ALTER TABLE "idp_activities" ADD COLUMN IF NOT EXISTS "progress_percentage" numeric(5, 2) DEFAULT '0.00' NOT NULL;
ALTER TABLE "idp_activities" ADD COLUMN IF NOT EXISTS "status" varchar(30) DEFAULT 'PENDING' NOT NULL;
ALTER TABLE "idp_activities" ADD COLUMN IF NOT EXISTS "outcome" text;
ALTER TABLE "idp_activities" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "idp_activities" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "increments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"increment_number" varchar(50) NOT NULL,
	"employee_id" uuid NOT NULL,
	"company_id" uuid NOT NULL,
	"current_salary" numeric(15, 2) NOT NULL,
	"increment_amount" numeric(15, 2) NOT NULL,
	"increment_percentage" numeric(6, 2) NOT NULL,
	"revised_salary" numeric(15, 2) NOT NULL,
	"effective_date" date NOT NULL,
	"reason" text NOT NULL,
	"recommended_by" uuid,
	"approved_by" uuid,
	"status" varchar(30) DEFAULT 'PENDING' NOT NULL,
	"remarks" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "increments" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "increments" ADD COLUMN IF NOT EXISTS "increment_number" varchar(50);
ALTER TABLE "increments" ADD COLUMN IF NOT EXISTS "employee_id" uuid;
ALTER TABLE "increments" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "increments" ADD COLUMN IF NOT EXISTS "current_salary" numeric(15, 2);
ALTER TABLE "increments" ADD COLUMN IF NOT EXISTS "increment_amount" numeric(15, 2);
ALTER TABLE "increments" ADD COLUMN IF NOT EXISTS "increment_percentage" numeric(6, 2);
ALTER TABLE "increments" ADD COLUMN IF NOT EXISTS "revised_salary" numeric(15, 2);
ALTER TABLE "increments" ADD COLUMN IF NOT EXISTS "effective_date" date;
ALTER TABLE "increments" ADD COLUMN IF NOT EXISTS "reason" text;
ALTER TABLE "increments" ADD COLUMN IF NOT EXISTS "recommended_by" uuid;
ALTER TABLE "increments" ADD COLUMN IF NOT EXISTS "approved_by" uuid;
ALTER TABLE "increments" ADD COLUMN IF NOT EXISTS "status" varchar(30) DEFAULT 'PENDING' NOT NULL;
ALTER TABLE "increments" ADD COLUMN IF NOT EXISTS "remarks" text;
ALTER TABLE "increments" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "increments" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "individual_development_plans" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"plan_title" varchar(200) NOT NULL,
	"development_objective" text NOT NULL,
	"competency_id" uuid,
	"target_date" date NOT NULL,
	"review_date" date,
	"mentor_employee_id" uuid,
	"progress_percentage" numeric(5, 2) DEFAULT '0.00' NOT NULL,
	"status" varchar(30) DEFAULT 'ACTIVE' NOT NULL,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid
);;

ALTER TABLE "individual_development_plans" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "individual_development_plans" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "individual_development_plans" ADD COLUMN IF NOT EXISTS "employee_id" uuid;
ALTER TABLE "individual_development_plans" ADD COLUMN IF NOT EXISTS "plan_title" varchar(200);
ALTER TABLE "individual_development_plans" ADD COLUMN IF NOT EXISTS "development_objective" text;
ALTER TABLE "individual_development_plans" ADD COLUMN IF NOT EXISTS "competency_id" uuid;
ALTER TABLE "individual_development_plans" ADD COLUMN IF NOT EXISTS "target_date" date;
ALTER TABLE "individual_development_plans" ADD COLUMN IF NOT EXISTS "review_date" date;
ALTER TABLE "individual_development_plans" ADD COLUMN IF NOT EXISTS "mentor_employee_id" uuid;
ALTER TABLE "individual_development_plans" ADD COLUMN IF NOT EXISTS "progress_percentage" numeric(5, 2) DEFAULT '0.00' NOT NULL;
ALTER TABLE "individual_development_plans" ADD COLUMN IF NOT EXISTS "status" varchar(30) DEFAULT 'ACTIVE' NOT NULL;
ALTER TABLE "individual_development_plans" ADD COLUMN IF NOT EXISTS "notes" text;
ALTER TABLE "individual_development_plans" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "individual_development_plans" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "individual_development_plans" ADD COLUMN IF NOT EXISTS "created_by" uuid;

CREATE TABLE IF NOT EXISTS "interview_evaluations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"interview_id" uuid NOT NULL,
	"evaluator_employee_id" uuid,
	"evaluator_user_id" uuid,
	"technical_rating" integer,
	"job_knowledge_rating" integer,
	"communication_rating" integer,
	"problem_solving_rating" integer,
	"leadership_rating" integer,
	"cultural_fit_rating" integer,
	"average_score" numeric(3, 2),
	"recommendation" varchar(30) NOT NULL,
	"strengths" text,
	"weaknesses" text,
	"detailed_comments" text,
	"evaluation_date" date DEFAULT CURRENT_DATE NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "interview_evaluations" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "interview_evaluations" ADD COLUMN IF NOT EXISTS "interview_id" uuid;
ALTER TABLE "interview_evaluations" ADD COLUMN IF NOT EXISTS "evaluator_employee_id" uuid;
ALTER TABLE "interview_evaluations" ADD COLUMN IF NOT EXISTS "evaluator_user_id" uuid;
ALTER TABLE "interview_evaluations" ADD COLUMN IF NOT EXISTS "technical_rating" integer;
ALTER TABLE "interview_evaluations" ADD COLUMN IF NOT EXISTS "job_knowledge_rating" integer;
ALTER TABLE "interview_evaluations" ADD COLUMN IF NOT EXISTS "communication_rating" integer;
ALTER TABLE "interview_evaluations" ADD COLUMN IF NOT EXISTS "problem_solving_rating" integer;
ALTER TABLE "interview_evaluations" ADD COLUMN IF NOT EXISTS "leadership_rating" integer;
ALTER TABLE "interview_evaluations" ADD COLUMN IF NOT EXISTS "cultural_fit_rating" integer;
ALTER TABLE "interview_evaluations" ADD COLUMN IF NOT EXISTS "average_score" numeric(3, 2);
ALTER TABLE "interview_evaluations" ADD COLUMN IF NOT EXISTS "recommendation" varchar(30);
ALTER TABLE "interview_evaluations" ADD COLUMN IF NOT EXISTS "strengths" text;
ALTER TABLE "interview_evaluations" ADD COLUMN IF NOT EXISTS "weaknesses" text;
ALTER TABLE "interview_evaluations" ADD COLUMN IF NOT EXISTS "detailed_comments" text;
ALTER TABLE "interview_evaluations" ADD COLUMN IF NOT EXISTS "evaluation_date" date DEFAULT CURRENT_DATE NOT NULL;
ALTER TABLE "interview_evaluations" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "interview_panel_members" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"interview_id" uuid NOT NULL,
	"employee_id" uuid,
	"external_interviewer_name" varchar(150),
	"role_in_interview" varchar(50) DEFAULT 'Panelist' NOT NULL,
	"sequence" integer DEFAULT 1
);;

ALTER TABLE "interview_panel_members" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "interview_panel_members" ADD COLUMN IF NOT EXISTS "interview_id" uuid;
ALTER TABLE "interview_panel_members" ADD COLUMN IF NOT EXISTS "employee_id" uuid;
ALTER TABLE "interview_panel_members" ADD COLUMN IF NOT EXISTS "external_interviewer_name" varchar(150);
ALTER TABLE "interview_panel_members" ADD COLUMN IF NOT EXISTS "role_in_interview" varchar(50) DEFAULT 'Panelist' NOT NULL;
ALTER TABLE "interview_panel_members" ADD COLUMN IF NOT EXISTS "sequence" integer DEFAULT 1;

CREATE TABLE IF NOT EXISTS "job_descriptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"position_id" uuid,
	"designation_id" uuid NOT NULL,
	"department_id" uuid NOT NULL,
	"jd_code" varchar(30) NOT NULL,
	"job_title" varchar(150) NOT NULL,
	"job_purpose" text NOT NULL,
	"key_responsibilities" text NOT NULL,
	"key_performance_indicators" text,
	"required_qualification" text NOT NULL,
	"required_experience" text NOT NULL,
	"required_skills" text NOT NULL,
	"behavioral_competencies" text,
	"working_conditions" text,
	"version" varchar(20) DEFAULT '1.0' NOT NULL,
	"is_current" boolean DEFAULT true NOT NULL,
	"status" varchar(20) DEFAULT 'ACTIVE' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid
);;

ALTER TABLE "job_descriptions" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "job_descriptions" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "job_descriptions" ADD COLUMN IF NOT EXISTS "position_id" uuid;
ALTER TABLE "job_descriptions" ADD COLUMN IF NOT EXISTS "designation_id" uuid;
ALTER TABLE "job_descriptions" ADD COLUMN IF NOT EXISTS "department_id" uuid;
ALTER TABLE "job_descriptions" ADD COLUMN IF NOT EXISTS "jd_code" varchar(30);
ALTER TABLE "job_descriptions" ADD COLUMN IF NOT EXISTS "job_title" varchar(150);
ALTER TABLE "job_descriptions" ADD COLUMN IF NOT EXISTS "job_purpose" text;
ALTER TABLE "job_descriptions" ADD COLUMN IF NOT EXISTS "key_responsibilities" text;
ALTER TABLE "job_descriptions" ADD COLUMN IF NOT EXISTS "key_performance_indicators" text;
ALTER TABLE "job_descriptions" ADD COLUMN IF NOT EXISTS "required_qualification" text;
ALTER TABLE "job_descriptions" ADD COLUMN IF NOT EXISTS "required_experience" text;
ALTER TABLE "job_descriptions" ADD COLUMN IF NOT EXISTS "required_skills" text;
ALTER TABLE "job_descriptions" ADD COLUMN IF NOT EXISTS "behavioral_competencies" text;
ALTER TABLE "job_descriptions" ADD COLUMN IF NOT EXISTS "working_conditions" text;
ALTER TABLE "job_descriptions" ADD COLUMN IF NOT EXISTS "version" varchar(20) DEFAULT '1.0' NOT NULL;
ALTER TABLE "job_descriptions" ADD COLUMN IF NOT EXISTS "is_current" boolean DEFAULT true NOT NULL;
ALTER TABLE "job_descriptions" ADD COLUMN IF NOT EXISTS "status" varchar(20) DEFAULT 'ACTIVE' NOT NULL;
ALTER TABLE "job_descriptions" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "job_descriptions" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "job_descriptions" ADD COLUMN IF NOT EXISTS "created_by" uuid;

CREATE TABLE IF NOT EXISTS "job_positions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"location_id" uuid NOT NULL,
	"department_id" uuid NOT NULL,
	"section_id" uuid,
	"designation_id" uuid NOT NULL,
	"grade_id" uuid,
	"position_code" varchar(30) NOT NULL,
	"position_title" varchar(150) NOT NULL,
	"reporting_position_id" uuid,
	"approved_headcount" integer DEFAULT 1 NOT NULL,
	"status" varchar(20) DEFAULT 'Vacant' NOT NULL,
	"effective_from" date DEFAULT CURRENT_DATE NOT NULL,
	"effective_to" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_by" uuid
);;

ALTER TABLE "job_positions" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "job_positions" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "job_positions" ADD COLUMN IF NOT EXISTS "location_id" uuid;
ALTER TABLE "job_positions" ADD COLUMN IF NOT EXISTS "department_id" uuid;
ALTER TABLE "job_positions" ADD COLUMN IF NOT EXISTS "section_id" uuid;
ALTER TABLE "job_positions" ADD COLUMN IF NOT EXISTS "designation_id" uuid;
ALTER TABLE "job_positions" ADD COLUMN IF NOT EXISTS "grade_id" uuid;
ALTER TABLE "job_positions" ADD COLUMN IF NOT EXISTS "position_code" varchar(30);
ALTER TABLE "job_positions" ADD COLUMN IF NOT EXISTS "position_title" varchar(150);
ALTER TABLE "job_positions" ADD COLUMN IF NOT EXISTS "reporting_position_id" uuid;
ALTER TABLE "job_positions" ADD COLUMN IF NOT EXISTS "approved_headcount" integer DEFAULT 1 NOT NULL;
ALTER TABLE "job_positions" ADD COLUMN IF NOT EXISTS "status" varchar(20) DEFAULT 'Vacant' NOT NULL;
ALTER TABLE "job_positions" ADD COLUMN IF NOT EXISTS "effective_from" date DEFAULT CURRENT_DATE NOT NULL;
ALTER TABLE "job_positions" ADD COLUMN IF NOT EXISTS "effective_to" date;
ALTER TABLE "job_positions" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "job_positions" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "job_positions" ADD COLUMN IF NOT EXISTS "created_by" uuid;
ALTER TABLE "job_positions" ADD COLUMN IF NOT EXISTS "updated_by" uuid;

CREATE TABLE IF NOT EXISTS "kpi_kra_library" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"code" varchar(50) NOT NULL,
	"kra_category" varchar(100) NOT NULL,
	"kpi_name" varchar(150) NOT NULL,
	"description" text,
	"measurement_method" varchar(50) DEFAULT 'NUMERIC' NOT NULL,
	"unit_of_measurement" varchar(50) DEFAULT '%',
	"formula_rule" text,
	"baseline" numeric(15, 2) DEFAULT '0.00',
	"target_type" varchar(50) DEFAULT 'NUMERIC',
	"direction" varchar(30) DEFAULT 'HIGHER_IS_BETTER' NOT NULL,
	"data_source" varchar(100) DEFAULT 'MANUAL_ENTRY',
	"department_id" uuid,
	"position_id" uuid,
	"grade_id" uuid,
	"employee_category_id" uuid,
	"is_active" boolean DEFAULT true NOT NULL,
	"effective_from" date,
	"effective_to" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid
);;

ALTER TABLE "kpi_kra_library" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "kpi_kra_library" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "kpi_kra_library" ADD COLUMN IF NOT EXISTS "code" varchar(50);
ALTER TABLE "kpi_kra_library" ADD COLUMN IF NOT EXISTS "kra_category" varchar(100);
ALTER TABLE "kpi_kra_library" ADD COLUMN IF NOT EXISTS "kpi_name" varchar(150);
ALTER TABLE "kpi_kra_library" ADD COLUMN IF NOT EXISTS "description" text;
ALTER TABLE "kpi_kra_library" ADD COLUMN IF NOT EXISTS "measurement_method" varchar(50) DEFAULT 'NUMERIC' NOT NULL;
ALTER TABLE "kpi_kra_library" ADD COLUMN IF NOT EXISTS "unit_of_measurement" varchar(50) DEFAULT '%';
ALTER TABLE "kpi_kra_library" ADD COLUMN IF NOT EXISTS "formula_rule" text;
ALTER TABLE "kpi_kra_library" ADD COLUMN IF NOT EXISTS "baseline" numeric(15, 2) DEFAULT '0.00';
ALTER TABLE "kpi_kra_library" ADD COLUMN IF NOT EXISTS "target_type" varchar(50) DEFAULT 'NUMERIC';
ALTER TABLE "kpi_kra_library" ADD COLUMN IF NOT EXISTS "direction" varchar(30) DEFAULT 'HIGHER_IS_BETTER' NOT NULL;
ALTER TABLE "kpi_kra_library" ADD COLUMN IF NOT EXISTS "data_source" varchar(100) DEFAULT 'MANUAL_ENTRY';
ALTER TABLE "kpi_kra_library" ADD COLUMN IF NOT EXISTS "department_id" uuid;
ALTER TABLE "kpi_kra_library" ADD COLUMN IF NOT EXISTS "position_id" uuid;
ALTER TABLE "kpi_kra_library" ADD COLUMN IF NOT EXISTS "grade_id" uuid;
ALTER TABLE "kpi_kra_library" ADD COLUMN IF NOT EXISTS "employee_category_id" uuid;
ALTER TABLE "kpi_kra_library" ADD COLUMN IF NOT EXISTS "is_active" boolean DEFAULT true NOT NULL;
ALTER TABLE "kpi_kra_library" ADD COLUMN IF NOT EXISTS "effective_from" date;
ALTER TABLE "kpi_kra_library" ADD COLUMN IF NOT EXISTS "effective_to" date;
ALTER TABLE "kpi_kra_library" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "kpi_kra_library" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "kpi_kra_library" ADD COLUMN IF NOT EXISTS "created_by" uuid;

CREATE TABLE IF NOT EXISTS "leave_accruals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"leave_year_id" uuid NOT NULL,
	"batch_number" varchar(50) NOT NULL,
	"period_month" integer NOT NULL,
	"period_year" integer NOT NULL,
	"total_employees" integer DEFAULT 0 NOT NULL,
	"total_accrued_days" numeric(8, 2) DEFAULT '0.00' NOT NULL,
	"run_type" varchar(30) DEFAULT 'MONTHLY',
	"status" varchar(30) DEFAULT 'COMPLETED',
	"remarks" text,
	"processed_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "leave_accruals" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "leave_accruals" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "leave_accruals" ADD COLUMN IF NOT EXISTS "leave_year_id" uuid;
ALTER TABLE "leave_accruals" ADD COLUMN IF NOT EXISTS "batch_number" varchar(50);
ALTER TABLE "leave_accruals" ADD COLUMN IF NOT EXISTS "period_month" integer;
ALTER TABLE "leave_accruals" ADD COLUMN IF NOT EXISTS "period_year" integer;
ALTER TABLE "leave_accruals" ADD COLUMN IF NOT EXISTS "total_employees" integer DEFAULT 0 NOT NULL;
ALTER TABLE "leave_accruals" ADD COLUMN IF NOT EXISTS "total_accrued_days" numeric(8, 2) DEFAULT '0.00' NOT NULL;
ALTER TABLE "leave_accruals" ADD COLUMN IF NOT EXISTS "run_type" varchar(30) DEFAULT 'MONTHLY';
ALTER TABLE "leave_accruals" ADD COLUMN IF NOT EXISTS "status" varchar(30) DEFAULT 'COMPLETED';
ALTER TABLE "leave_accruals" ADD COLUMN IF NOT EXISTS "remarks" text;
ALTER TABLE "leave_accruals" ADD COLUMN IF NOT EXISTS "processed_by" uuid;
ALTER TABLE "leave_accruals" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "leave_adjustments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"adjustment_number" varchar(50) NOT NULL,
	"employee_id" uuid NOT NULL,
	"leave_type_id" uuid NOT NULL,
	"leave_year_id" uuid NOT NULL,
	"adjustment_type" varchar(20) NOT NULL,
	"quantity" numeric(5, 2) NOT NULL,
	"reason" text NOT NULL,
	"supporting_document_url" text,
	"status" varchar(20) DEFAULT 'APPROVED' NOT NULL,
	"adjusted_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "leave_adjustments" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "leave_adjustments" ADD COLUMN IF NOT EXISTS "adjustment_number" varchar(50);
ALTER TABLE "leave_adjustments" ADD COLUMN IF NOT EXISTS "employee_id" uuid;
ALTER TABLE "leave_adjustments" ADD COLUMN IF NOT EXISTS "leave_type_id" uuid;
ALTER TABLE "leave_adjustments" ADD COLUMN IF NOT EXISTS "leave_year_id" uuid;
ALTER TABLE "leave_adjustments" ADD COLUMN IF NOT EXISTS "adjustment_type" varchar(20);
ALTER TABLE "leave_adjustments" ADD COLUMN IF NOT EXISTS "quantity" numeric(5, 2);
ALTER TABLE "leave_adjustments" ADD COLUMN IF NOT EXISTS "reason" text;
ALTER TABLE "leave_adjustments" ADD COLUMN IF NOT EXISTS "supporting_document_url" text;
ALTER TABLE "leave_adjustments" ADD COLUMN IF NOT EXISTS "status" varchar(20) DEFAULT 'APPROVED' NOT NULL;
ALTER TABLE "leave_adjustments" ADD COLUMN IF NOT EXISTS "adjusted_by" uuid;
ALTER TABLE "leave_adjustments" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "leave_application_days" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"application_id" uuid NOT NULL,
	"leave_date" date NOT NULL,
	"day_type" varchar(30) DEFAULT 'FULL_DAY' NOT NULL,
	"leave_units" numeric(4, 2) DEFAULT '1.00' NOT NULL,
	"hours" numeric(4, 2) DEFAULT '0.00',
	"is_counted" boolean DEFAULT true NOT NULL,
	"holiday_or_off_reason" varchar(150),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "leave_application_days" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "leave_application_days" ADD COLUMN IF NOT EXISTS "application_id" uuid;
ALTER TABLE "leave_application_days" ADD COLUMN IF NOT EXISTS "leave_date" date;
ALTER TABLE "leave_application_days" ADD COLUMN IF NOT EXISTS "day_type" varchar(30) DEFAULT 'FULL_DAY' NOT NULL;
ALTER TABLE "leave_application_days" ADD COLUMN IF NOT EXISTS "leave_units" numeric(4, 2) DEFAULT '1.00' NOT NULL;
ALTER TABLE "leave_application_days" ADD COLUMN IF NOT EXISTS "hours" numeric(4, 2) DEFAULT '0.00';
ALTER TABLE "leave_application_days" ADD COLUMN IF NOT EXISTS "is_counted" boolean DEFAULT true NOT NULL;
ALTER TABLE "leave_application_days" ADD COLUMN IF NOT EXISTS "holiday_or_off_reason" varchar(150);
ALTER TABLE "leave_application_days" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "leave_applications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"application_number" varchar(50) NOT NULL,
	"employee_id" uuid NOT NULL,
	"leave_type_id" uuid NOT NULL,
	"leave_year_id" uuid NOT NULL,
	"leave_policy_id" uuid,
	"from_date" date NOT NULL,
	"to_date" date NOT NULL,
	"total_calendar_days" integer DEFAULT 1 NOT NULL,
	"working_days_deducted" numeric(5, 2) DEFAULT '1.00' NOT NULL,
	"requested_hours" numeric(5, 2) DEFAULT '0.00',
	"is_half_day" boolean DEFAULT false NOT NULL,
	"half_day_type" varchar(20) DEFAULT 'NONE',
	"is_hourly" boolean DEFAULT false NOT NULL,
	"start_time" varchar(10),
	"end_time" varchar(10),
	"reason" text NOT NULL,
	"contact_during_leave" varchar(100),
	"address_during_leave" text,
	"supporting_document_url" text,
	"supporting_document_name" varchar(255),
	"status" varchar(30) DEFAULT 'PENDING_APPROVAL' NOT NULL,
	"approval_status" varchar(30) DEFAULT 'PENDING' NOT NULL,
	"current_level_order" integer DEFAULT 1,
	"total_approval_levels" integer DEFAULT 1,
	"cancellation_status" varchar(30) DEFAULT 'NONE',
	"cancellation_reason" text,
	"cancellation_date" timestamp with time zone,
	"cancellation_approved_by" uuid,
	"approved_by" uuid,
	"approved_at" timestamp with time zone,
	"approval_remarks" text,
	"rejected_by" uuid,
	"rejected_at" timestamp with time zone,
	"rejection_reason" text,
	"submitted_at" timestamp with time zone DEFAULT now(),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "leave_applications" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "leave_applications" ADD COLUMN IF NOT EXISTS "application_number" varchar(50);
ALTER TABLE "leave_applications" ADD COLUMN IF NOT EXISTS "employee_id" uuid;
ALTER TABLE "leave_applications" ADD COLUMN IF NOT EXISTS "leave_type_id" uuid;
ALTER TABLE "leave_applications" ADD COLUMN IF NOT EXISTS "leave_year_id" uuid;
ALTER TABLE "leave_applications" ADD COLUMN IF NOT EXISTS "leave_policy_id" uuid;
ALTER TABLE "leave_applications" ADD COLUMN IF NOT EXISTS "from_date" date;
ALTER TABLE "leave_applications" ADD COLUMN IF NOT EXISTS "to_date" date;
ALTER TABLE "leave_applications" ADD COLUMN IF NOT EXISTS "total_calendar_days" integer DEFAULT 1 NOT NULL;
ALTER TABLE "leave_applications" ADD COLUMN IF NOT EXISTS "working_days_deducted" numeric(5, 2) DEFAULT '1.00' NOT NULL;
ALTER TABLE "leave_applications" ADD COLUMN IF NOT EXISTS "requested_hours" numeric(5, 2) DEFAULT '0.00';
ALTER TABLE "leave_applications" ADD COLUMN IF NOT EXISTS "is_half_day" boolean DEFAULT false NOT NULL;
ALTER TABLE "leave_applications" ADD COLUMN IF NOT EXISTS "half_day_type" varchar(20) DEFAULT 'NONE';
ALTER TABLE "leave_applications" ADD COLUMN IF NOT EXISTS "is_hourly" boolean DEFAULT false NOT NULL;
ALTER TABLE "leave_applications" ADD COLUMN IF NOT EXISTS "start_time" varchar(10);
ALTER TABLE "leave_applications" ADD COLUMN IF NOT EXISTS "end_time" varchar(10);
ALTER TABLE "leave_applications" ADD COLUMN IF NOT EXISTS "reason" text;
ALTER TABLE "leave_applications" ADD COLUMN IF NOT EXISTS "contact_during_leave" varchar(100);
ALTER TABLE "leave_applications" ADD COLUMN IF NOT EXISTS "address_during_leave" text;
ALTER TABLE "leave_applications" ADD COLUMN IF NOT EXISTS "supporting_document_url" text;
ALTER TABLE "leave_applications" ADD COLUMN IF NOT EXISTS "supporting_document_name" varchar(255);
ALTER TABLE "leave_applications" ADD COLUMN IF NOT EXISTS "status" varchar(30) DEFAULT 'PENDING_APPROVAL' NOT NULL;
ALTER TABLE "leave_applications" ADD COLUMN IF NOT EXISTS "approval_status" varchar(30) DEFAULT 'PENDING' NOT NULL;
ALTER TABLE "leave_applications" ADD COLUMN IF NOT EXISTS "current_level_order" integer DEFAULT 1;
ALTER TABLE "leave_applications" ADD COLUMN IF NOT EXISTS "total_approval_levels" integer DEFAULT 1;
ALTER TABLE "leave_applications" ADD COLUMN IF NOT EXISTS "cancellation_status" varchar(30) DEFAULT 'NONE';
ALTER TABLE "leave_applications" ADD COLUMN IF NOT EXISTS "cancellation_reason" text;
ALTER TABLE "leave_applications" ADD COLUMN IF NOT EXISTS "cancellation_date" timestamp with time zone;
ALTER TABLE "leave_applications" ADD COLUMN IF NOT EXISTS "cancellation_approved_by" uuid;
ALTER TABLE "leave_applications" ADD COLUMN IF NOT EXISTS "approved_by" uuid;
ALTER TABLE "leave_applications" ADD COLUMN IF NOT EXISTS "approved_at" timestamp with time zone;
ALTER TABLE "leave_applications" ADD COLUMN IF NOT EXISTS "approval_remarks" text;
ALTER TABLE "leave_applications" ADD COLUMN IF NOT EXISTS "rejected_by" uuid;
ALTER TABLE "leave_applications" ADD COLUMN IF NOT EXISTS "rejected_at" timestamp with time zone;
ALTER TABLE "leave_applications" ADD COLUMN IF NOT EXISTS "rejection_reason" text;
ALTER TABLE "leave_applications" ADD COLUMN IF NOT EXISTS "submitted_at" timestamp with time zone DEFAULT now();
ALTER TABLE "leave_applications" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "leave_applications" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "leave_approval_history" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"application_id" uuid NOT NULL,
	"approver_id" uuid,
	"level_order" integer DEFAULT 1 NOT NULL,
	"level_name" varchar(100) DEFAULT 'Reporting Manager',
	"action" varchar(30) NOT NULL,
	"comments" text,
	"previous_status" varchar(30),
	"new_status" varchar(30),
	"action_date" timestamp with time zone DEFAULT now()
);;

ALTER TABLE "leave_approval_history" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "leave_approval_history" ADD COLUMN IF NOT EXISTS "application_id" uuid;
ALTER TABLE "leave_approval_history" ADD COLUMN IF NOT EXISTS "approver_id" uuid;
ALTER TABLE "leave_approval_history" ADD COLUMN IF NOT EXISTS "level_order" integer DEFAULT 1 NOT NULL;
ALTER TABLE "leave_approval_history" ADD COLUMN IF NOT EXISTS "level_name" varchar(100) DEFAULT 'Reporting Manager';
ALTER TABLE "leave_approval_history" ADD COLUMN IF NOT EXISTS "action" varchar(30);
ALTER TABLE "leave_approval_history" ADD COLUMN IF NOT EXISTS "comments" text;
ALTER TABLE "leave_approval_history" ADD COLUMN IF NOT EXISTS "previous_status" varchar(30);
ALTER TABLE "leave_approval_history" ADD COLUMN IF NOT EXISTS "new_status" varchar(30);
ALTER TABLE "leave_approval_history" ADD COLUMN IF NOT EXISTS "action_date" timestamp with time zone DEFAULT now();

CREATE TABLE IF NOT EXISTS "leave_encashments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"encashment_number" varchar(50) NOT NULL,
	"employee_id" uuid NOT NULL,
	"leave_type_id" uuid NOT NULL,
	"leave_year_id" uuid NOT NULL,
	"requested_days" numeric(5, 2) NOT NULL,
	"approved_days" numeric(5, 2) DEFAULT '0.00',
	"encashment_date" date NOT NULL,
	"status" varchar(30) DEFAULT 'PENDING' NOT NULL,
	"payroll_period_id" uuid,
	"remarks" text,
	"approved_by" uuid,
	"approved_at" timestamp with time zone,
	"rejection_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "leave_encashments" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "leave_encashments" ADD COLUMN IF NOT EXISTS "encashment_number" varchar(50);
ALTER TABLE "leave_encashments" ADD COLUMN IF NOT EXISTS "employee_id" uuid;
ALTER TABLE "leave_encashments" ADD COLUMN IF NOT EXISTS "leave_type_id" uuid;
ALTER TABLE "leave_encashments" ADD COLUMN IF NOT EXISTS "leave_year_id" uuid;
ALTER TABLE "leave_encashments" ADD COLUMN IF NOT EXISTS "requested_days" numeric(5, 2);
ALTER TABLE "leave_encashments" ADD COLUMN IF NOT EXISTS "approved_days" numeric(5, 2) DEFAULT '0.00';
ALTER TABLE "leave_encashments" ADD COLUMN IF NOT EXISTS "encashment_date" date;
ALTER TABLE "leave_encashments" ADD COLUMN IF NOT EXISTS "status" varchar(30) DEFAULT 'PENDING' NOT NULL;
ALTER TABLE "leave_encashments" ADD COLUMN IF NOT EXISTS "payroll_period_id" uuid;
ALTER TABLE "leave_encashments" ADD COLUMN IF NOT EXISTS "remarks" text;
ALTER TABLE "leave_encashments" ADD COLUMN IF NOT EXISTS "approved_by" uuid;
ALTER TABLE "leave_encashments" ADD COLUMN IF NOT EXISTS "approved_at" timestamp with time zone;
ALTER TABLE "leave_encashments" ADD COLUMN IF NOT EXISTS "rejection_reason" text;
ALTER TABLE "leave_encashments" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "leave_encashments" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "leave_entitlements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"employee_id" uuid NOT NULL,
	"leave_type_id" uuid NOT NULL,
	"leave_policy_id" uuid,
	"leave_year_id" uuid NOT NULL,
	"entitled_days" numeric(5, 2) DEFAULT '0.00' NOT NULL,
	"opening_balance" numeric(5, 2) DEFAULT '0.00' NOT NULL,
	"carried_forward" numeric(5, 2) DEFAULT '0.00' NOT NULL,
	"accrued" numeric(5, 2) DEFAULT '0.00' NOT NULL,
	"adjustment" numeric(5, 2) DEFAULT '0.00' NOT NULL,
	"consumed" numeric(5, 2) DEFAULT '0.00' NOT NULL,
	"pending_approval" numeric(5, 2) DEFAULT '0.00' NOT NULL,
	"encashed" numeric(5, 2) DEFAULT '0.00' NOT NULL,
	"expired" numeric(5, 2) DEFAULT '0.00' NOT NULL,
	"closing_balance" numeric(5, 2) DEFAULT '0.00' NOT NULL,
	"status" varchar(20) DEFAULT 'ACTIVE' NOT NULL,
	"effective_from" date,
	"effective_to" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "leave_entitlements" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "leave_entitlements" ADD COLUMN IF NOT EXISTS "employee_id" uuid;
ALTER TABLE "leave_entitlements" ADD COLUMN IF NOT EXISTS "leave_type_id" uuid;
ALTER TABLE "leave_entitlements" ADD COLUMN IF NOT EXISTS "leave_policy_id" uuid;
ALTER TABLE "leave_entitlements" ADD COLUMN IF NOT EXISTS "leave_year_id" uuid;
ALTER TABLE "leave_entitlements" ADD COLUMN IF NOT EXISTS "entitled_days" numeric(5, 2) DEFAULT '0.00' NOT NULL;
ALTER TABLE "leave_entitlements" ADD COLUMN IF NOT EXISTS "opening_balance" numeric(5, 2) DEFAULT '0.00' NOT NULL;
ALTER TABLE "leave_entitlements" ADD COLUMN IF NOT EXISTS "carried_forward" numeric(5, 2) DEFAULT '0.00' NOT NULL;
ALTER TABLE "leave_entitlements" ADD COLUMN IF NOT EXISTS "accrued" numeric(5, 2) DEFAULT '0.00' NOT NULL;
ALTER TABLE "leave_entitlements" ADD COLUMN IF NOT EXISTS "adjustment" numeric(5, 2) DEFAULT '0.00' NOT NULL;
ALTER TABLE "leave_entitlements" ADD COLUMN IF NOT EXISTS "consumed" numeric(5, 2) DEFAULT '0.00' NOT NULL;
ALTER TABLE "leave_entitlements" ADD COLUMN IF NOT EXISTS "pending_approval" numeric(5, 2) DEFAULT '0.00' NOT NULL;
ALTER TABLE "leave_entitlements" ADD COLUMN IF NOT EXISTS "encashed" numeric(5, 2) DEFAULT '0.00' NOT NULL;
ALTER TABLE "leave_entitlements" ADD COLUMN IF NOT EXISTS "expired" numeric(5, 2) DEFAULT '0.00' NOT NULL;
ALTER TABLE "leave_entitlements" ADD COLUMN IF NOT EXISTS "closing_balance" numeric(5, 2) DEFAULT '0.00' NOT NULL;
ALTER TABLE "leave_entitlements" ADD COLUMN IF NOT EXISTS "status" varchar(20) DEFAULT 'ACTIVE' NOT NULL;
ALTER TABLE "leave_entitlements" ADD COLUMN IF NOT EXISTS "effective_from" date;
ALTER TABLE "leave_entitlements" ADD COLUMN IF NOT EXISTS "effective_to" date;
ALTER TABLE "leave_entitlements" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "leave_entitlements" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "leave_policies" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"leave_type_id" uuid NOT NULL,
	"policy_code" varchar(50) NOT NULL,
	"policy_name" varchar(150) NOT NULL,
	"location_id" uuid,
	"employee_category_id" uuid,
	"employment_type_id" uuid,
	"department_id" uuid,
	"gender_applicability" varchar(20) DEFAULT 'ALL',
	"min_service_months" integer DEFAULT 0,
	"entitlement_amount" numeric(5, 2) DEFAULT '0.00' NOT NULL,
	"entitlement_frequency" varchar(30) DEFAULT 'ANNUAL',
	"accrual_frequency" varchar(30) DEFAULT 'MONTHLY',
	"accrual_start_rule" varchar(50) DEFAULT 'IMMEDIATE',
	"accrual_method" varchar(50) DEFAULT 'EQUAL_MONTHLY',
	"carry_forward_rule" varchar(50) DEFAULT 'NONE',
	"max_carry_forward_days" numeric(5, 2) DEFAULT '0.00',
	"encashment_rule" varchar(50) DEFAULT 'NOT_ALLOWED',
	"min_balance_for_encashment" numeric(5, 2) DEFAULT '0.00',
	"max_encashment_days" numeric(5, 2) DEFAULT '0.00',
	"maximum_balance" numeric(5, 2) DEFAULT '60.00',
	"minimum_notice_days" integer DEFAULT 0,
	"documentation_requirement" varchar(50) DEFAULT 'NONE',
	"documentation_min_days" integer DEFAULT 3,
	"approval_workflow_id" uuid,
	"active" boolean DEFAULT true NOT NULL,
	"effective_from" date,
	"effective_to" date,
	"remarks" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid
);;

ALTER TABLE "leave_policies" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "leave_policies" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "leave_policies" ADD COLUMN IF NOT EXISTS "leave_type_id" uuid;
ALTER TABLE "leave_policies" ADD COLUMN IF NOT EXISTS "policy_code" varchar(50);
ALTER TABLE "leave_policies" ADD COLUMN IF NOT EXISTS "policy_name" varchar(150);
ALTER TABLE "leave_policies" ADD COLUMN IF NOT EXISTS "location_id" uuid;
ALTER TABLE "leave_policies" ADD COLUMN IF NOT EXISTS "employee_category_id" uuid;
ALTER TABLE "leave_policies" ADD COLUMN IF NOT EXISTS "employment_type_id" uuid;
ALTER TABLE "leave_policies" ADD COLUMN IF NOT EXISTS "department_id" uuid;
ALTER TABLE "leave_policies" ADD COLUMN IF NOT EXISTS "gender_applicability" varchar(20) DEFAULT 'ALL';
ALTER TABLE "leave_policies" ADD COLUMN IF NOT EXISTS "min_service_months" integer DEFAULT 0;
ALTER TABLE "leave_policies" ADD COLUMN IF NOT EXISTS "entitlement_amount" numeric(5, 2) DEFAULT '0.00' NOT NULL;
ALTER TABLE "leave_policies" ADD COLUMN IF NOT EXISTS "entitlement_frequency" varchar(30) DEFAULT 'ANNUAL';
ALTER TABLE "leave_policies" ADD COLUMN IF NOT EXISTS "accrual_frequency" varchar(30) DEFAULT 'MONTHLY';
ALTER TABLE "leave_policies" ADD COLUMN IF NOT EXISTS "accrual_start_rule" varchar(50) DEFAULT 'IMMEDIATE';
ALTER TABLE "leave_policies" ADD COLUMN IF NOT EXISTS "accrual_method" varchar(50) DEFAULT 'EQUAL_MONTHLY';
ALTER TABLE "leave_policies" ADD COLUMN IF NOT EXISTS "carry_forward_rule" varchar(50) DEFAULT 'NONE';
ALTER TABLE "leave_policies" ADD COLUMN IF NOT EXISTS "max_carry_forward_days" numeric(5, 2) DEFAULT '0.00';
ALTER TABLE "leave_policies" ADD COLUMN IF NOT EXISTS "encashment_rule" varchar(50) DEFAULT 'NOT_ALLOWED';
ALTER TABLE "leave_policies" ADD COLUMN IF NOT EXISTS "min_balance_for_encashment" numeric(5, 2) DEFAULT '0.00';
ALTER TABLE "leave_policies" ADD COLUMN IF NOT EXISTS "max_encashment_days" numeric(5, 2) DEFAULT '0.00';
ALTER TABLE "leave_policies" ADD COLUMN IF NOT EXISTS "maximum_balance" numeric(5, 2) DEFAULT '60.00';
ALTER TABLE "leave_policies" ADD COLUMN IF NOT EXISTS "minimum_notice_days" integer DEFAULT 0;
ALTER TABLE "leave_policies" ADD COLUMN IF NOT EXISTS "documentation_requirement" varchar(50) DEFAULT 'NONE';
ALTER TABLE "leave_policies" ADD COLUMN IF NOT EXISTS "documentation_min_days" integer DEFAULT 3;
ALTER TABLE "leave_policies" ADD COLUMN IF NOT EXISTS "approval_workflow_id" uuid;
ALTER TABLE "leave_policies" ADD COLUMN IF NOT EXISTS "active" boolean DEFAULT true NOT NULL;
ALTER TABLE "leave_policies" ADD COLUMN IF NOT EXISTS "effective_from" date;
ALTER TABLE "leave_policies" ADD COLUMN IF NOT EXISTS "effective_to" date;
ALTER TABLE "leave_policies" ADD COLUMN IF NOT EXISTS "remarks" text;
ALTER TABLE "leave_policies" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "leave_policies" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "leave_policies" ADD COLUMN IF NOT EXISTS "created_by" uuid;

CREATE TABLE IF NOT EXISTS "leave_transactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"employee_id" uuid NOT NULL,
	"leave_type_id" uuid NOT NULL,
	"leave_year_id" uuid NOT NULL,
	"transaction_date" timestamp with time zone DEFAULT now() NOT NULL,
	"transaction_type" varchar(50) NOT NULL,
	"quantity" numeric(6, 2) NOT NULL,
	"balance_before" numeric(6, 2),
	"balance_after" numeric(6, 2),
	"reference_type" varchar(50),
	"reference_id" uuid,
	"remarks" text,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "leave_transactions" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "leave_transactions" ADD COLUMN IF NOT EXISTS "employee_id" uuid;
ALTER TABLE "leave_transactions" ADD COLUMN IF NOT EXISTS "leave_type_id" uuid;
ALTER TABLE "leave_transactions" ADD COLUMN IF NOT EXISTS "leave_year_id" uuid;
ALTER TABLE "leave_transactions" ADD COLUMN IF NOT EXISTS "transaction_date" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "leave_transactions" ADD COLUMN IF NOT EXISTS "transaction_type" varchar(50);
ALTER TABLE "leave_transactions" ADD COLUMN IF NOT EXISTS "quantity" numeric(6, 2);
ALTER TABLE "leave_transactions" ADD COLUMN IF NOT EXISTS "balance_before" numeric(6, 2);
ALTER TABLE "leave_transactions" ADD COLUMN IF NOT EXISTS "balance_after" numeric(6, 2);
ALTER TABLE "leave_transactions" ADD COLUMN IF NOT EXISTS "reference_type" varchar(50);
ALTER TABLE "leave_transactions" ADD COLUMN IF NOT EXISTS "reference_id" uuid;
ALTER TABLE "leave_transactions" ADD COLUMN IF NOT EXISTS "remarks" text;
ALTER TABLE "leave_transactions" ADD COLUMN IF NOT EXISTS "created_by" uuid;
ALTER TABLE "leave_transactions" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "leave_types" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"leave_code" varchar(30) NOT NULL,
	"leave_name" varchar(100) NOT NULL,
	"description" text,
	"paid_or_unpaid" varchar(20) DEFAULT 'PAID' NOT NULL,
	"unit_type" varchar(20) DEFAULT 'DAYS' NOT NULL,
	"annual_quota" numeric(5, 2) DEFAULT '0.00' NOT NULL,
	"half_day_allowed" boolean DEFAULT true NOT NULL,
	"hourly_leave_allowed" boolean DEFAULT false NOT NULL,
	"attachment_required" boolean DEFAULT false NOT NULL,
	"medical_document_required" boolean DEFAULT false NOT NULL,
	"approval_required" boolean DEFAULT true NOT NULL,
	"encashable" boolean DEFAULT false NOT NULL,
	"carry_forward_allowed" boolean DEFAULT false NOT NULL,
	"maximum_carry_forward" numeric(5, 2) DEFAULT '0.00',
	"minimum_notice_days" integer DEFAULT 0,
	"maximum_days_per_application" numeric(5, 2) DEFAULT '30.00',
	"applicable_gender" varchar(20) DEFAULT 'ALL',
	"applicable_employee_category_id" uuid,
	"applicable_employment_type_id" uuid,
	"applicable_location_id" uuid,
	"allow_negative_balance" boolean DEFAULT false NOT NULL,
	"negative_balance_limit" numeric(5, 2) DEFAULT '0.00',
	"color_code" varchar(20) DEFAULT '#3B82F6',
	"active" boolean DEFAULT true NOT NULL,
	"effective_from" date,
	"effective_to" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid
);;

ALTER TABLE "leave_types" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "leave_types" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "leave_types" ADD COLUMN IF NOT EXISTS "leave_code" varchar(30);
ALTER TABLE "leave_types" ADD COLUMN IF NOT EXISTS "leave_name" varchar(100);
ALTER TABLE "leave_types" ADD COLUMN IF NOT EXISTS "description" text;
ALTER TABLE "leave_types" ADD COLUMN IF NOT EXISTS "paid_or_unpaid" varchar(20) DEFAULT 'PAID' NOT NULL;
ALTER TABLE "leave_types" ADD COLUMN IF NOT EXISTS "unit_type" varchar(20) DEFAULT 'DAYS' NOT NULL;
ALTER TABLE "leave_types" ADD COLUMN IF NOT EXISTS "annual_quota" numeric(5, 2) DEFAULT '0.00' NOT NULL;
ALTER TABLE "leave_types" ADD COLUMN IF NOT EXISTS "half_day_allowed" boolean DEFAULT true NOT NULL;
ALTER TABLE "leave_types" ADD COLUMN IF NOT EXISTS "hourly_leave_allowed" boolean DEFAULT false NOT NULL;
ALTER TABLE "leave_types" ADD COLUMN IF NOT EXISTS "attachment_required" boolean DEFAULT false NOT NULL;
ALTER TABLE "leave_types" ADD COLUMN IF NOT EXISTS "medical_document_required" boolean DEFAULT false NOT NULL;
ALTER TABLE "leave_types" ADD COLUMN IF NOT EXISTS "approval_required" boolean DEFAULT true NOT NULL;
ALTER TABLE "leave_types" ADD COLUMN IF NOT EXISTS "encashable" boolean DEFAULT false NOT NULL;
ALTER TABLE "leave_types" ADD COLUMN IF NOT EXISTS "carry_forward_allowed" boolean DEFAULT false NOT NULL;
ALTER TABLE "leave_types" ADD COLUMN IF NOT EXISTS "maximum_carry_forward" numeric(5, 2) DEFAULT '0.00';
ALTER TABLE "leave_types" ADD COLUMN IF NOT EXISTS "minimum_notice_days" integer DEFAULT 0;
ALTER TABLE "leave_types" ADD COLUMN IF NOT EXISTS "maximum_days_per_application" numeric(5, 2) DEFAULT '30.00';
ALTER TABLE "leave_types" ADD COLUMN IF NOT EXISTS "applicable_gender" varchar(20) DEFAULT 'ALL';
ALTER TABLE "leave_types" ADD COLUMN IF NOT EXISTS "applicable_employee_category_id" uuid;
ALTER TABLE "leave_types" ADD COLUMN IF NOT EXISTS "applicable_employment_type_id" uuid;
ALTER TABLE "leave_types" ADD COLUMN IF NOT EXISTS "applicable_location_id" uuid;
ALTER TABLE "leave_types" ADD COLUMN IF NOT EXISTS "allow_negative_balance" boolean DEFAULT false NOT NULL;
ALTER TABLE "leave_types" ADD COLUMN IF NOT EXISTS "negative_balance_limit" numeric(5, 2) DEFAULT '0.00';
ALTER TABLE "leave_types" ADD COLUMN IF NOT EXISTS "color_code" varchar(20) DEFAULT '#3B82F6';
ALTER TABLE "leave_types" ADD COLUMN IF NOT EXISTS "active" boolean DEFAULT true NOT NULL;
ALTER TABLE "leave_types" ADD COLUMN IF NOT EXISTS "effective_from" date;
ALTER TABLE "leave_types" ADD COLUMN IF NOT EXISTS "effective_to" date;
ALTER TABLE "leave_types" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "leave_types" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "leave_types" ADD COLUMN IF NOT EXISTS "created_by" uuid;

CREATE TABLE IF NOT EXISTS "leave_years" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"location_id" uuid,
	"year_code" varchar(30) NOT NULL,
	"year_name" varchar(100) NOT NULL,
	"start_date" date NOT NULL,
	"end_date" date NOT NULL,
	"status" varchar(20) DEFAULT 'OPEN' NOT NULL,
	"is_current" boolean DEFAULT false NOT NULL,
	"closed_at" timestamp with time zone,
	"closed_by" uuid,
	"closing_remarks" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid
);;

ALTER TABLE "leave_years" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "leave_years" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "leave_years" ADD COLUMN IF NOT EXISTS "location_id" uuid;
ALTER TABLE "leave_years" ADD COLUMN IF NOT EXISTS "year_code" varchar(30);
ALTER TABLE "leave_years" ADD COLUMN IF NOT EXISTS "year_name" varchar(100);
ALTER TABLE "leave_years" ADD COLUMN IF NOT EXISTS "start_date" date;
ALTER TABLE "leave_years" ADD COLUMN IF NOT EXISTS "end_date" date;
ALTER TABLE "leave_years" ADD COLUMN IF NOT EXISTS "status" varchar(20) DEFAULT 'OPEN' NOT NULL;
ALTER TABLE "leave_years" ADD COLUMN IF NOT EXISTS "is_current" boolean DEFAULT false NOT NULL;
ALTER TABLE "leave_years" ADD COLUMN IF NOT EXISTS "closed_at" timestamp with time zone;
ALTER TABLE "leave_years" ADD COLUMN IF NOT EXISTS "closed_by" uuid;
ALTER TABLE "leave_years" ADD COLUMN IF NOT EXISTS "closing_remarks" text;
ALTER TABLE "leave_years" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "leave_years" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "leave_years" ADD COLUMN IF NOT EXISTS "created_by" uuid;

CREATE TABLE IF NOT EXISTS "loan_repayment_schedules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"loan_id" uuid,
	"installment_number" integer,
	"due_month" varchar(20),
	"installment_amount" numeric,
	"paid_amount" numeric,
	"status" varchar(30) DEFAULT 'PENDING',
	"payment_date" date,
	"payroll_period_id" uuid,
	"created_at" timestamp with time zone DEFAULT now()
);;

ALTER TABLE "loan_repayment_schedules" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "loan_repayment_schedules" ADD COLUMN IF NOT EXISTS "loan_id" uuid;
ALTER TABLE "loan_repayment_schedules" ADD COLUMN IF NOT EXISTS "installment_number" integer;
ALTER TABLE "loan_repayment_schedules" ADD COLUMN IF NOT EXISTS "due_month" varchar(20);
ALTER TABLE "loan_repayment_schedules" ADD COLUMN IF NOT EXISTS "installment_amount" numeric;
ALTER TABLE "loan_repayment_schedules" ADD COLUMN IF NOT EXISTS "paid_amount" numeric;
ALTER TABLE "loan_repayment_schedules" ADD COLUMN IF NOT EXISTS "status" varchar(30) DEFAULT 'PENDING';
ALTER TABLE "loan_repayment_schedules" ADD COLUMN IF NOT EXISTS "payment_date" date;
ALTER TABLE "loan_repayment_schedules" ADD COLUMN IF NOT EXISTS "payroll_period_id" uuid;
ALTER TABLE "loan_repayment_schedules" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now();

CREATE TABLE IF NOT EXISTS "loan_types" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid,
	"type_code" varchar(50),
	"type_name" varchar(100),
	"max_amount" numeric,
	"max_installments" integer,
	"interest_rate" numeric,
	"status" varchar(20) DEFAULT 'ACTIVE',
	"created_at" timestamp with time zone DEFAULT now()
);;

ALTER TABLE "loan_types" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "loan_types" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "loan_types" ADD COLUMN IF NOT EXISTS "type_code" varchar(50);
ALTER TABLE "loan_types" ADD COLUMN IF NOT EXISTS "type_name" varchar(100);
ALTER TABLE "loan_types" ADD COLUMN IF NOT EXISTS "max_amount" numeric;
ALTER TABLE "loan_types" ADD COLUMN IF NOT EXISTS "max_installments" integer;
ALTER TABLE "loan_types" ADD COLUMN IF NOT EXISTS "interest_rate" numeric;
ALTER TABLE "loan_types" ADD COLUMN IF NOT EXISTS "status" varchar(20) DEFAULT 'ACTIVE';
ALTER TABLE "loan_types" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now();

CREATE TABLE IF NOT EXISTS "locations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"location_code" varchar(20) NOT NULL,
	"location_name" varchar(150) NOT NULL,
	"location_type" varchar(50) NOT NULL,
	"address" text NOT NULL,
	"city" varchar(100) NOT NULL,
	"province" varchar(100) NOT NULL,
	"country" varchar(100) DEFAULT 'Pakistan' NOT NULL,
	"phone" varchar(50),
	"email" varchar(150),
	"status" varchar(20) DEFAULT 'ACTIVE' NOT NULL,
	"effective_from" date DEFAULT CURRENT_DATE NOT NULL,
	"effective_to" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_by" uuid
);;

ALTER TABLE "locations" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "locations" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "locations" ADD COLUMN IF NOT EXISTS "location_code" varchar(20);
ALTER TABLE "locations" ADD COLUMN IF NOT EXISTS "location_name" varchar(150);
ALTER TABLE "locations" ADD COLUMN IF NOT EXISTS "location_type" varchar(50);
ALTER TABLE "locations" ADD COLUMN IF NOT EXISTS "address" text;
ALTER TABLE "locations" ADD COLUMN IF NOT EXISTS "city" varchar(100);
ALTER TABLE "locations" ADD COLUMN IF NOT EXISTS "province" varchar(100);
ALTER TABLE "locations" ADD COLUMN IF NOT EXISTS "country" varchar(100) DEFAULT 'Pakistan' NOT NULL;
ALTER TABLE "locations" ADD COLUMN IF NOT EXISTS "phone" varchar(50);
ALTER TABLE "locations" ADD COLUMN IF NOT EXISTS "email" varchar(150);
ALTER TABLE "locations" ADD COLUMN IF NOT EXISTS "status" varchar(20) DEFAULT 'ACTIVE' NOT NULL;
ALTER TABLE "locations" ADD COLUMN IF NOT EXISTS "effective_from" date DEFAULT CURRENT_DATE NOT NULL;
ALTER TABLE "locations" ADD COLUMN IF NOT EXISTS "effective_to" date;
ALTER TABLE "locations" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "locations" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "locations" ADD COLUMN IF NOT EXISTS "created_by" uuid;
ALTER TABLE "locations" ADD COLUMN IF NOT EXISTS "updated_by" uuid;

CREATE TABLE IF NOT EXISTS "manpower_requisitions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"requisition_number" varchar(30) NOT NULL,
	"company_id" uuid NOT NULL,
	"location_id" uuid NOT NULL,
	"department_id" uuid NOT NULL,
	"section_id" uuid,
	"position_id" uuid NOT NULL,
	"designation_id" uuid NOT NULL,
	"grade_id" uuid,
	"employment_type_id" uuid,
	"employee_category_id" uuid,
	"requisition_type" varchar(30) DEFAULT 'New Position' NOT NULL,
	"replacement_for_employee_id" uuid,
	"required_headcount" integer DEFAULT 1 NOT NULL,
	"target_joining_date" date NOT NULL,
	"min_salary" numeric(15, 2),
	"max_salary" numeric(15, 2),
	"justification_reason" text NOT NULL,
	"required_qualification" text,
	"required_experience" text,
	"required_skills" text,
	"requested_by_user_id" uuid NOT NULL,
	"request_date" date DEFAULT CURRENT_DATE NOT NULL,
	"status" varchar(30) DEFAULT 'DRAFT' NOT NULL,
	"workflow_id" uuid,
	"remarks" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "manpower_requisitions_requisition_number_unique" UNIQUE("requisition_number")
);;

ALTER TABLE "manpower_requisitions" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "manpower_requisitions" ADD COLUMN IF NOT EXISTS "requisition_number" varchar(30);
ALTER TABLE "manpower_requisitions" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "manpower_requisitions" ADD COLUMN IF NOT EXISTS "location_id" uuid;
ALTER TABLE "manpower_requisitions" ADD COLUMN IF NOT EXISTS "department_id" uuid;
ALTER TABLE "manpower_requisitions" ADD COLUMN IF NOT EXISTS "section_id" uuid;
ALTER TABLE "manpower_requisitions" ADD COLUMN IF NOT EXISTS "position_id" uuid;
ALTER TABLE "manpower_requisitions" ADD COLUMN IF NOT EXISTS "designation_id" uuid;
ALTER TABLE "manpower_requisitions" ADD COLUMN IF NOT EXISTS "grade_id" uuid;
ALTER TABLE "manpower_requisitions" ADD COLUMN IF NOT EXISTS "employment_type_id" uuid;
ALTER TABLE "manpower_requisitions" ADD COLUMN IF NOT EXISTS "employee_category_id" uuid;
ALTER TABLE "manpower_requisitions" ADD COLUMN IF NOT EXISTS "requisition_type" varchar(30) DEFAULT 'New Position' NOT NULL;
ALTER TABLE "manpower_requisitions" ADD COLUMN IF NOT EXISTS "replacement_for_employee_id" uuid;
ALTER TABLE "manpower_requisitions" ADD COLUMN IF NOT EXISTS "required_headcount" integer DEFAULT 1 NOT NULL;
ALTER TABLE "manpower_requisitions" ADD COLUMN IF NOT EXISTS "target_joining_date" date;
ALTER TABLE "manpower_requisitions" ADD COLUMN IF NOT EXISTS "min_salary" numeric(15, 2);
ALTER TABLE "manpower_requisitions" ADD COLUMN IF NOT EXISTS "max_salary" numeric(15, 2);
ALTER TABLE "manpower_requisitions" ADD COLUMN IF NOT EXISTS "justification_reason" text;
ALTER TABLE "manpower_requisitions" ADD COLUMN IF NOT EXISTS "required_qualification" text;
ALTER TABLE "manpower_requisitions" ADD COLUMN IF NOT EXISTS "required_experience" text;
ALTER TABLE "manpower_requisitions" ADD COLUMN IF NOT EXISTS "required_skills" text;
ALTER TABLE "manpower_requisitions" ADD COLUMN IF NOT EXISTS "requested_by_user_id" uuid;
ALTER TABLE "manpower_requisitions" ADD COLUMN IF NOT EXISTS "request_date" date DEFAULT CURRENT_DATE NOT NULL;
ALTER TABLE "manpower_requisitions" ADD COLUMN IF NOT EXISTS "status" varchar(30) DEFAULT 'DRAFT' NOT NULL;
ALTER TABLE "manpower_requisitions" ADD COLUMN IF NOT EXISTS "workflow_id" uuid;
ALTER TABLE "manpower_requisitions" ADD COLUMN IF NOT EXISTS "remarks" text;
ALTER TABLE "manpower_requisitions" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "manpower_requisitions" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "movement_settings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"require_hod_approval" boolean DEFAULT true NOT NULL,
	"require_hr_approval" boolean DEFAULT true NOT NULL,
	"require_mgmt_approval_promotions" boolean DEFAULT true NOT NULL,
	"allow_self_request" boolean DEFAULT false NOT NULL,
	"max_temporary_assignment_months" integer DEFAULT 6 NOT NULL,
	"auto_expire_temp_assignments" boolean DEFAULT true NOT NULL,
	"default_handover_days" integer DEFAULT 14 NOT NULL,
	"notification_emails" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid
);;

ALTER TABLE "movement_settings" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "movement_settings" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "movement_settings" ADD COLUMN IF NOT EXISTS "require_hod_approval" boolean DEFAULT true NOT NULL;
ALTER TABLE "movement_settings" ADD COLUMN IF NOT EXISTS "require_hr_approval" boolean DEFAULT true NOT NULL;
ALTER TABLE "movement_settings" ADD COLUMN IF NOT EXISTS "require_mgmt_approval_promotions" boolean DEFAULT true NOT NULL;
ALTER TABLE "movement_settings" ADD COLUMN IF NOT EXISTS "allow_self_request" boolean DEFAULT false NOT NULL;
ALTER TABLE "movement_settings" ADD COLUMN IF NOT EXISTS "max_temporary_assignment_months" integer DEFAULT 6 NOT NULL;
ALTER TABLE "movement_settings" ADD COLUMN IF NOT EXISTS "auto_expire_temp_assignments" boolean DEFAULT true NOT NULL;
ALTER TABLE "movement_settings" ADD COLUMN IF NOT EXISTS "default_handover_days" integer DEFAULT 14 NOT NULL;
ALTER TABLE "movement_settings" ADD COLUMN IF NOT EXISTS "notification_emails" text;
ALTER TABLE "movement_settings" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "movement_settings" ADD COLUMN IF NOT EXISTS "updated_by" uuid;

CREATE TABLE IF NOT EXISTS "notifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid,
	"user_id" uuid,
	"employee_id" uuid,
	"title" varchar(200) NOT NULL,
	"message" text NOT NULL,
	"type" varchar(50) DEFAULT 'INFO' NOT NULL,
	"action_url" varchar(255),
	"is_read" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "notifications" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "notifications" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "notifications" ADD COLUMN IF NOT EXISTS "user_id" uuid;
ALTER TABLE "notifications" ADD COLUMN IF NOT EXISTS "employee_id" uuid;
ALTER TABLE "notifications" ADD COLUMN IF NOT EXISTS "title" varchar(200);
ALTER TABLE "notifications" ADD COLUMN IF NOT EXISTS "message" text;
ALTER TABLE "notifications" ADD COLUMN IF NOT EXISTS "type" varchar(50) DEFAULT 'INFO' NOT NULL;
ALTER TABLE "notifications" ADD COLUMN IF NOT EXISTS "action_url" varchar(255);
ALTER TABLE "notifications" ADD COLUMN IF NOT EXISTS "is_read" boolean DEFAULT false NOT NULL;
ALTER TABLE "notifications" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "onboarding_access_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"onboarding_id" uuid NOT NULL,
	"employee_id" uuid,
	"access_type" varchar(50) NOT NULL,
	"system_name" varchar(100) NOT NULL,
	"account_identifier" varchar(150),
	"requested_date" date DEFAULT CURRENT_DATE NOT NULL,
	"requested_by_user_id" uuid,
	"responsible_user_id" uuid,
	"status" varchar(30) DEFAULT 'REQUESTED' NOT NULL,
	"completed_date" date,
	"remarks" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "onboarding_access_requests" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "onboarding_access_requests" ADD COLUMN IF NOT EXISTS "onboarding_id" uuid;
ALTER TABLE "onboarding_access_requests" ADD COLUMN IF NOT EXISTS "employee_id" uuid;
ALTER TABLE "onboarding_access_requests" ADD COLUMN IF NOT EXISTS "access_type" varchar(50);
ALTER TABLE "onboarding_access_requests" ADD COLUMN IF NOT EXISTS "system_name" varchar(100);
ALTER TABLE "onboarding_access_requests" ADD COLUMN IF NOT EXISTS "account_identifier" varchar(150);
ALTER TABLE "onboarding_access_requests" ADD COLUMN IF NOT EXISTS "requested_date" date DEFAULT CURRENT_DATE NOT NULL;
ALTER TABLE "onboarding_access_requests" ADD COLUMN IF NOT EXISTS "requested_by_user_id" uuid;
ALTER TABLE "onboarding_access_requests" ADD COLUMN IF NOT EXISTS "responsible_user_id" uuid;
ALTER TABLE "onboarding_access_requests" ADD COLUMN IF NOT EXISTS "status" varchar(30) DEFAULT 'REQUESTED' NOT NULL;
ALTER TABLE "onboarding_access_requests" ADD COLUMN IF NOT EXISTS "completed_date" date;
ALTER TABLE "onboarding_access_requests" ADD COLUMN IF NOT EXISTS "remarks" text;
ALTER TABLE "onboarding_access_requests" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "onboarding_access_requests" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "onboarding_asset_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"onboarding_id" uuid NOT NULL,
	"employee_id" uuid,
	"asset_category" varchar(50) NOT NULL,
	"item_name" varchar(150) NOT NULL,
	"specifications" text,
	"serial_number" varchar(100),
	"asset_tag" varchar(100),
	"status" varchar(30) DEFAULT 'REQUESTED' NOT NULL,
	"requested_date" date DEFAULT CURRENT_DATE NOT NULL,
	"issued_date" date,
	"issued_by_user_id" uuid,
	"acknowledged_by_employee" boolean DEFAULT false NOT NULL,
	"acknowledgement_date" date,
	"remarks" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "onboarding_asset_requests" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "onboarding_asset_requests" ADD COLUMN IF NOT EXISTS "onboarding_id" uuid;
ALTER TABLE "onboarding_asset_requests" ADD COLUMN IF NOT EXISTS "employee_id" uuid;
ALTER TABLE "onboarding_asset_requests" ADD COLUMN IF NOT EXISTS "asset_category" varchar(50);
ALTER TABLE "onboarding_asset_requests" ADD COLUMN IF NOT EXISTS "item_name" varchar(150);
ALTER TABLE "onboarding_asset_requests" ADD COLUMN IF NOT EXISTS "specifications" text;
ALTER TABLE "onboarding_asset_requests" ADD COLUMN IF NOT EXISTS "serial_number" varchar(100);
ALTER TABLE "onboarding_asset_requests" ADD COLUMN IF NOT EXISTS "asset_tag" varchar(100);
ALTER TABLE "onboarding_asset_requests" ADD COLUMN IF NOT EXISTS "status" varchar(30) DEFAULT 'REQUESTED' NOT NULL;
ALTER TABLE "onboarding_asset_requests" ADD COLUMN IF NOT EXISTS "requested_date" date DEFAULT CURRENT_DATE NOT NULL;
ALTER TABLE "onboarding_asset_requests" ADD COLUMN IF NOT EXISTS "issued_date" date;
ALTER TABLE "onboarding_asset_requests" ADD COLUMN IF NOT EXISTS "issued_by_user_id" uuid;
ALTER TABLE "onboarding_asset_requests" ADD COLUMN IF NOT EXISTS "acknowledged_by_employee" boolean DEFAULT false NOT NULL;
ALTER TABLE "onboarding_asset_requests" ADD COLUMN IF NOT EXISTS "acknowledgement_date" date;
ALTER TABLE "onboarding_asset_requests" ADD COLUMN IF NOT EXISTS "remarks" text;
ALTER TABLE "onboarding_asset_requests" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "onboarding_asset_requests" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "onboarding_checklist_configs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid,
	"item_code" varchar(50) NOT NULL,
	"item_name" varchar(150) NOT NULL,
	"category" varchar(50) NOT NULL,
	"description" text,
	"responsible_department" varchar(100) DEFAULT 'HR' NOT NULL,
	"is_mandatory" boolean DEFAULT true NOT NULL,
	"default_due_days" integer DEFAULT 3 NOT NULL,
	"sort_order" integer DEFAULT 1 NOT NULL,
	"status" varchar(20) DEFAULT 'ACTIVE' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "onboarding_checklist_configs" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "onboarding_checklist_configs" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "onboarding_checklist_configs" ADD COLUMN IF NOT EXISTS "item_code" varchar(50);
ALTER TABLE "onboarding_checklist_configs" ADD COLUMN IF NOT EXISTS "item_name" varchar(150);
ALTER TABLE "onboarding_checklist_configs" ADD COLUMN IF NOT EXISTS "category" varchar(50);
ALTER TABLE "onboarding_checklist_configs" ADD COLUMN IF NOT EXISTS "description" text;
ALTER TABLE "onboarding_checklist_configs" ADD COLUMN IF NOT EXISTS "responsible_department" varchar(100) DEFAULT 'HR' NOT NULL;
ALTER TABLE "onboarding_checklist_configs" ADD COLUMN IF NOT EXISTS "is_mandatory" boolean DEFAULT true NOT NULL;
ALTER TABLE "onboarding_checklist_configs" ADD COLUMN IF NOT EXISTS "default_due_days" integer DEFAULT 3 NOT NULL;
ALTER TABLE "onboarding_checklist_configs" ADD COLUMN IF NOT EXISTS "sort_order" integer DEFAULT 1 NOT NULL;
ALTER TABLE "onboarding_checklist_configs" ADD COLUMN IF NOT EXISTS "status" varchar(20) DEFAULT 'ACTIVE' NOT NULL;
ALTER TABLE "onboarding_checklist_configs" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "onboarding_document_verifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"onboarding_id" uuid NOT NULL,
	"candidate_id" uuid,
	"employee_id" uuid,
	"document_type" varchar(60) NOT NULL,
	"document_title" varchar(150) NOT NULL,
	"document_reference" text,
	"file_url" text,
	"submitted_date" date,
	"status" varchar(30) DEFAULT 'REQUIRED' NOT NULL,
	"is_mandatory" boolean DEFAULT true NOT NULL,
	"verified_by_user_id" uuid,
	"verification_date" date,
	"rejection_reason" text,
	"remarks" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "onboarding_document_verifications" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "onboarding_document_verifications" ADD COLUMN IF NOT EXISTS "onboarding_id" uuid;
ALTER TABLE "onboarding_document_verifications" ADD COLUMN IF NOT EXISTS "candidate_id" uuid;
ALTER TABLE "onboarding_document_verifications" ADD COLUMN IF NOT EXISTS "employee_id" uuid;
ALTER TABLE "onboarding_document_verifications" ADD COLUMN IF NOT EXISTS "document_type" varchar(60);
ALTER TABLE "onboarding_document_verifications" ADD COLUMN IF NOT EXISTS "document_title" varchar(150);
ALTER TABLE "onboarding_document_verifications" ADD COLUMN IF NOT EXISTS "document_reference" text;
ALTER TABLE "onboarding_document_verifications" ADD COLUMN IF NOT EXISTS "file_url" text;
ALTER TABLE "onboarding_document_verifications" ADD COLUMN IF NOT EXISTS "submitted_date" date;
ALTER TABLE "onboarding_document_verifications" ADD COLUMN IF NOT EXISTS "status" varchar(30) DEFAULT 'REQUIRED' NOT NULL;
ALTER TABLE "onboarding_document_verifications" ADD COLUMN IF NOT EXISTS "is_mandatory" boolean DEFAULT true NOT NULL;
ALTER TABLE "onboarding_document_verifications" ADD COLUMN IF NOT EXISTS "verified_by_user_id" uuid;
ALTER TABLE "onboarding_document_verifications" ADD COLUMN IF NOT EXISTS "verification_date" date;
ALTER TABLE "onboarding_document_verifications" ADD COLUMN IF NOT EXISTS "rejection_reason" text;
ALTER TABLE "onboarding_document_verifications" ADD COLUMN IF NOT EXISTS "remarks" text;
ALTER TABLE "onboarding_document_verifications" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "onboarding_document_verifications" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "onboarding_records" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"onboarding_number" varchar(30) NOT NULL,
	"candidate_id" uuid NOT NULL,
	"application_id" uuid NOT NULL,
	"offer_id" uuid,
	"requisition_id" uuid,
	"vacancy_id" uuid,
	"employee_id" uuid,
	"company_id" uuid NOT NULL,
	"location_id" uuid NOT NULL,
	"department_id" uuid NOT NULL,
	"section_id" uuid,
	"position_id" uuid NOT NULL,
	"designation_id" uuid NOT NULL,
	"grade_id" uuid,
	"employment_type_id" uuid,
	"employee_category_id" uuid,
	"reporting_manager_employee_id" uuid,
	"shift_id" uuid,
	"expected_joining_date" date NOT NULL,
	"actual_joining_date" date,
	"onboarding_start_date" date DEFAULT CURRENT_DATE NOT NULL,
	"onboarding_completion_date" date,
	"status" varchar(40) DEFAULT 'INITIATED' NOT NULL,
	"joining_status" varchar(30) DEFAULT 'PENDING' NOT NULL,
	"remarks" text,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "onboarding_records" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "onboarding_records" ADD COLUMN IF NOT EXISTS "onboarding_number" varchar(30);
ALTER TABLE "onboarding_records" ADD COLUMN IF NOT EXISTS "candidate_id" uuid;
ALTER TABLE "onboarding_records" ADD COLUMN IF NOT EXISTS "application_id" uuid;
ALTER TABLE "onboarding_records" ADD COLUMN IF NOT EXISTS "offer_id" uuid;
ALTER TABLE "onboarding_records" ADD COLUMN IF NOT EXISTS "requisition_id" uuid;
ALTER TABLE "onboarding_records" ADD COLUMN IF NOT EXISTS "vacancy_id" uuid;
ALTER TABLE "onboarding_records" ADD COLUMN IF NOT EXISTS "employee_id" uuid;
ALTER TABLE "onboarding_records" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "onboarding_records" ADD COLUMN IF NOT EXISTS "location_id" uuid;
ALTER TABLE "onboarding_records" ADD COLUMN IF NOT EXISTS "department_id" uuid;
ALTER TABLE "onboarding_records" ADD COLUMN IF NOT EXISTS "section_id" uuid;
ALTER TABLE "onboarding_records" ADD COLUMN IF NOT EXISTS "position_id" uuid;
ALTER TABLE "onboarding_records" ADD COLUMN IF NOT EXISTS "designation_id" uuid;
ALTER TABLE "onboarding_records" ADD COLUMN IF NOT EXISTS "grade_id" uuid;
ALTER TABLE "onboarding_records" ADD COLUMN IF NOT EXISTS "employment_type_id" uuid;
ALTER TABLE "onboarding_records" ADD COLUMN IF NOT EXISTS "employee_category_id" uuid;
ALTER TABLE "onboarding_records" ADD COLUMN IF NOT EXISTS "reporting_manager_employee_id" uuid;
ALTER TABLE "onboarding_records" ADD COLUMN IF NOT EXISTS "shift_id" uuid;
ALTER TABLE "onboarding_records" ADD COLUMN IF NOT EXISTS "expected_joining_date" date;
ALTER TABLE "onboarding_records" ADD COLUMN IF NOT EXISTS "actual_joining_date" date;
ALTER TABLE "onboarding_records" ADD COLUMN IF NOT EXISTS "onboarding_start_date" date DEFAULT CURRENT_DATE NOT NULL;
ALTER TABLE "onboarding_records" ADD COLUMN IF NOT EXISTS "onboarding_completion_date" date;
ALTER TABLE "onboarding_records" ADD COLUMN IF NOT EXISTS "status" varchar(40) DEFAULT 'INITIATED' NOT NULL;
ALTER TABLE "onboarding_records" ADD COLUMN IF NOT EXISTS "joining_status" varchar(30) DEFAULT 'PENDING' NOT NULL;
ALTER TABLE "onboarding_records" ADD COLUMN IF NOT EXISTS "remarks" text;
ALTER TABLE "onboarding_records" ADD COLUMN IF NOT EXISTS "created_by" uuid;
ALTER TABLE "onboarding_records" ADD COLUMN IF NOT EXISTS "updated_by" uuid;
ALTER TABLE "onboarding_records" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "onboarding_records" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "onboarding_status_history" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"onboarding_id" uuid NOT NULL,
	"previous_status" varchar(40),
	"new_status" varchar(40) NOT NULL,
	"change_reason" text NOT NULL,
	"changed_by_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "onboarding_status_history" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "onboarding_status_history" ADD COLUMN IF NOT EXISTS "onboarding_id" uuid;
ALTER TABLE "onboarding_status_history" ADD COLUMN IF NOT EXISTS "previous_status" varchar(40);
ALTER TABLE "onboarding_status_history" ADD COLUMN IF NOT EXISTS "new_status" varchar(40);
ALTER TABLE "onboarding_status_history" ADD COLUMN IF NOT EXISTS "change_reason" text;
ALTER TABLE "onboarding_status_history" ADD COLUMN IF NOT EXISTS "changed_by_user_id" uuid;
ALTER TABLE "onboarding_status_history" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "onboarding_tasks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"onboarding_id" uuid NOT NULL,
	"task_type" varchar(50) NOT NULL,
	"task_name" varchar(150) NOT NULL,
	"description" text,
	"responsible_department" varchar(100) DEFAULT 'HR' NOT NULL,
	"responsible_user_id" uuid,
	"due_date" date,
	"completed_date" date,
	"status" varchar(30) DEFAULT 'PENDING' NOT NULL,
	"priority" varchar(20) DEFAULT 'MEDIUM' NOT NULL,
	"is_mandatory" boolean DEFAULT true NOT NULL,
	"is_waived" boolean DEFAULT false NOT NULL,
	"waiver_reason" text,
	"waived_by_user_id" uuid,
	"waived_at" timestamp with time zone,
	"completed_by_user_id" uuid,
	"remarks" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "onboarding_tasks" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "onboarding_tasks" ADD COLUMN IF NOT EXISTS "onboarding_id" uuid;
ALTER TABLE "onboarding_tasks" ADD COLUMN IF NOT EXISTS "task_type" varchar(50);
ALTER TABLE "onboarding_tasks" ADD COLUMN IF NOT EXISTS "task_name" varchar(150);
ALTER TABLE "onboarding_tasks" ADD COLUMN IF NOT EXISTS "description" text;
ALTER TABLE "onboarding_tasks" ADD COLUMN IF NOT EXISTS "responsible_department" varchar(100) DEFAULT 'HR' NOT NULL;
ALTER TABLE "onboarding_tasks" ADD COLUMN IF NOT EXISTS "responsible_user_id" uuid;
ALTER TABLE "onboarding_tasks" ADD COLUMN IF NOT EXISTS "due_date" date;
ALTER TABLE "onboarding_tasks" ADD COLUMN IF NOT EXISTS "completed_date" date;
ALTER TABLE "onboarding_tasks" ADD COLUMN IF NOT EXISTS "status" varchar(30) DEFAULT 'PENDING' NOT NULL;
ALTER TABLE "onboarding_tasks" ADD COLUMN IF NOT EXISTS "priority" varchar(20) DEFAULT 'MEDIUM' NOT NULL;
ALTER TABLE "onboarding_tasks" ADD COLUMN IF NOT EXISTS "is_mandatory" boolean DEFAULT true NOT NULL;
ALTER TABLE "onboarding_tasks" ADD COLUMN IF NOT EXISTS "is_waived" boolean DEFAULT false NOT NULL;
ALTER TABLE "onboarding_tasks" ADD COLUMN IF NOT EXISTS "waiver_reason" text;
ALTER TABLE "onboarding_tasks" ADD COLUMN IF NOT EXISTS "waived_by_user_id" uuid;
ALTER TABLE "onboarding_tasks" ADD COLUMN IF NOT EXISTS "waived_at" timestamp with time zone;
ALTER TABLE "onboarding_tasks" ADD COLUMN IF NOT EXISTS "completed_by_user_id" uuid;
ALTER TABLE "onboarding_tasks" ADD COLUMN IF NOT EXISTS "remarks" text;
ALTER TABLE "onboarding_tasks" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "onboarding_tasks" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "onboarding_uniform_ppe" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"onboarding_id" uuid NOT NULL,
	"employee_id" uuid,
	"item_type" varchar(50) NOT NULL,
	"item_name" varchar(150) NOT NULL,
	"size_spec" varchar(50),
	"quantity" integer DEFAULT 1 NOT NULL,
	"issue_date" date,
	"issued_by_user_id" uuid,
	"acknowledged_by_employee" boolean DEFAULT false NOT NULL,
	"status" varchar(30) DEFAULT 'PENDING' NOT NULL,
	"remarks" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "onboarding_uniform_ppe" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "onboarding_uniform_ppe" ADD COLUMN IF NOT EXISTS "onboarding_id" uuid;
ALTER TABLE "onboarding_uniform_ppe" ADD COLUMN IF NOT EXISTS "employee_id" uuid;
ALTER TABLE "onboarding_uniform_ppe" ADD COLUMN IF NOT EXISTS "item_type" varchar(50);
ALTER TABLE "onboarding_uniform_ppe" ADD COLUMN IF NOT EXISTS "item_name" varchar(150);
ALTER TABLE "onboarding_uniform_ppe" ADD COLUMN IF NOT EXISTS "size_spec" varchar(50);
ALTER TABLE "onboarding_uniform_ppe" ADD COLUMN IF NOT EXISTS "quantity" integer DEFAULT 1 NOT NULL;
ALTER TABLE "onboarding_uniform_ppe" ADD COLUMN IF NOT EXISTS "issue_date" date;
ALTER TABLE "onboarding_uniform_ppe" ADD COLUMN IF NOT EXISTS "issued_by_user_id" uuid;
ALTER TABLE "onboarding_uniform_ppe" ADD COLUMN IF NOT EXISTS "acknowledged_by_employee" boolean DEFAULT false NOT NULL;
ALTER TABLE "onboarding_uniform_ppe" ADD COLUMN IF NOT EXISTS "status" varchar(30) DEFAULT 'PENDING' NOT NULL;
ALTER TABLE "onboarding_uniform_ppe" ADD COLUMN IF NOT EXISTS "remarks" text;
ALTER TABLE "onboarding_uniform_ppe" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "onboarding_uniform_ppe" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "payroll_adjustments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"adjustment_number" varchar(50) NOT NULL,
	"employee_id" uuid NOT NULL,
	"company_id" uuid NOT NULL,
	"payroll_period_id" uuid NOT NULL,
	"component_id" uuid,
	"adjustment_type" varchar(30) NOT NULL,
	"amount" numeric(15, 2) NOT NULL,
	"reason" text NOT NULL,
	"requested_by" uuid,
	"approved_by" uuid,
	"status" varchar(30) DEFAULT 'PENDING' NOT NULL,
	"supporting_document_url" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "payroll_adjustments" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "payroll_adjustments" ADD COLUMN IF NOT EXISTS "adjustment_number" varchar(50);
ALTER TABLE "payroll_adjustments" ADD COLUMN IF NOT EXISTS "employee_id" uuid;
ALTER TABLE "payroll_adjustments" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "payroll_adjustments" ADD COLUMN IF NOT EXISTS "payroll_period_id" uuid;
ALTER TABLE "payroll_adjustments" ADD COLUMN IF NOT EXISTS "component_id" uuid;
ALTER TABLE "payroll_adjustments" ADD COLUMN IF NOT EXISTS "adjustment_type" varchar(30);
ALTER TABLE "payroll_adjustments" ADD COLUMN IF NOT EXISTS "amount" numeric(15, 2);
ALTER TABLE "payroll_adjustments" ADD COLUMN IF NOT EXISTS "reason" text;
ALTER TABLE "payroll_adjustments" ADD COLUMN IF NOT EXISTS "requested_by" uuid;
ALTER TABLE "payroll_adjustments" ADD COLUMN IF NOT EXISTS "approved_by" uuid;
ALTER TABLE "payroll_adjustments" ADD COLUMN IF NOT EXISTS "status" varchar(30) DEFAULT 'PENDING' NOT NULL;
ALTER TABLE "payroll_adjustments" ADD COLUMN IF NOT EXISTS "supporting_document_url" text;
ALTER TABLE "payroll_adjustments" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "payroll_adjustments" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "payroll_arrears" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"arrear_number" varchar(50) NOT NULL,
	"employee_id" uuid NOT NULL,
	"company_id" uuid NOT NULL,
	"payroll_period_id" uuid,
	"arrear_type" varchar(50) NOT NULL,
	"from_date" date NOT NULL,
	"to_date" date NOT NULL,
	"previous_amount" numeric(15, 2) NOT NULL,
	"revised_amount" numeric(15, 2) NOT NULL,
	"difference" numeric(15, 2) NOT NULL,
	"arrear_amount" numeric(15, 2) NOT NULL,
	"reason" text NOT NULL,
	"status" varchar(30) DEFAULT 'PENDING' NOT NULL,
	"approved_by" uuid,
	"remarks" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "payroll_arrears" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "payroll_arrears" ADD COLUMN IF NOT EXISTS "arrear_number" varchar(50);
ALTER TABLE "payroll_arrears" ADD COLUMN IF NOT EXISTS "employee_id" uuid;
ALTER TABLE "payroll_arrears" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "payroll_arrears" ADD COLUMN IF NOT EXISTS "payroll_period_id" uuid;
ALTER TABLE "payroll_arrears" ADD COLUMN IF NOT EXISTS "arrear_type" varchar(50);
ALTER TABLE "payroll_arrears" ADD COLUMN IF NOT EXISTS "from_date" date;
ALTER TABLE "payroll_arrears" ADD COLUMN IF NOT EXISTS "to_date" date;
ALTER TABLE "payroll_arrears" ADD COLUMN IF NOT EXISTS "previous_amount" numeric(15, 2);
ALTER TABLE "payroll_arrears" ADD COLUMN IF NOT EXISTS "revised_amount" numeric(15, 2);
ALTER TABLE "payroll_arrears" ADD COLUMN IF NOT EXISTS "difference" numeric(15, 2);
ALTER TABLE "payroll_arrears" ADD COLUMN IF NOT EXISTS "arrear_amount" numeric(15, 2);
ALTER TABLE "payroll_arrears" ADD COLUMN IF NOT EXISTS "reason" text;
ALTER TABLE "payroll_arrears" ADD COLUMN IF NOT EXISTS "status" varchar(30) DEFAULT 'PENDING' NOT NULL;
ALTER TABLE "payroll_arrears" ADD COLUMN IF NOT EXISTS "approved_by" uuid;
ALTER TABLE "payroll_arrears" ADD COLUMN IF NOT EXISTS "remarks" text;
ALTER TABLE "payroll_arrears" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "payroll_arrears" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "payroll_bonuses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"bonus_code" varchar(50) NOT NULL,
	"bonus_name" varchar(150) NOT NULL,
	"bonus_type" varchar(50) NOT NULL,
	"company_id" uuid NOT NULL,
	"employee_id" uuid,
	"calculation_basis" varchar(50) DEFAULT 'FIXED' NOT NULL,
	"percentage" numeric(6, 2) DEFAULT '0.00',
	"amount" numeric(15, 2) NOT NULL,
	"effective_period" varchar(20),
	"payroll_period_id" uuid,
	"reason" text,
	"status" varchar(30) DEFAULT 'PENDING' NOT NULL,
	"approved_by" uuid,
	"remarks" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "payroll_bonuses" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "payroll_bonuses" ADD COLUMN IF NOT EXISTS "bonus_code" varchar(50);
ALTER TABLE "payroll_bonuses" ADD COLUMN IF NOT EXISTS "bonus_name" varchar(150);
ALTER TABLE "payroll_bonuses" ADD COLUMN IF NOT EXISTS "bonus_type" varchar(50);
ALTER TABLE "payroll_bonuses" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "payroll_bonuses" ADD COLUMN IF NOT EXISTS "employee_id" uuid;
ALTER TABLE "payroll_bonuses" ADD COLUMN IF NOT EXISTS "calculation_basis" varchar(50) DEFAULT 'FIXED' NOT NULL;
ALTER TABLE "payroll_bonuses" ADD COLUMN IF NOT EXISTS "percentage" numeric(6, 2) DEFAULT '0.00';
ALTER TABLE "payroll_bonuses" ADD COLUMN IF NOT EXISTS "amount" numeric(15, 2);
ALTER TABLE "payroll_bonuses" ADD COLUMN IF NOT EXISTS "effective_period" varchar(20);
ALTER TABLE "payroll_bonuses" ADD COLUMN IF NOT EXISTS "payroll_period_id" uuid;
ALTER TABLE "payroll_bonuses" ADD COLUMN IF NOT EXISTS "reason" text;
ALTER TABLE "payroll_bonuses" ADD COLUMN IF NOT EXISTS "status" varchar(30) DEFAULT 'PENDING' NOT NULL;
ALTER TABLE "payroll_bonuses" ADD COLUMN IF NOT EXISTS "approved_by" uuid;
ALTER TABLE "payroll_bonuses" ADD COLUMN IF NOT EXISTS "remarks" text;
ALTER TABLE "payroll_bonuses" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "payroll_bonuses" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "payroll_commissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"commission_number" varchar(50) NOT NULL,
	"employee_id" uuid NOT NULL,
	"company_id" uuid NOT NULL,
	"commission_type" varchar(50) DEFAULT 'SALES' NOT NULL,
	"calculation_basis" varchar(50) DEFAULT 'PERCENTAGE_OF_SALES' NOT NULL,
	"sales_reference" varchar(100),
	"commission_rate" numeric(6, 2) DEFAULT '0.00',
	"commission_amount" numeric(15, 2) NOT NULL,
	"period" varchar(20),
	"payroll_period_id" uuid,
	"status" varchar(30) DEFAULT 'PENDING' NOT NULL,
	"approved_by" uuid,
	"remarks" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "payroll_commissions" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "payroll_commissions" ADD COLUMN IF NOT EXISTS "commission_number" varchar(50);
ALTER TABLE "payroll_commissions" ADD COLUMN IF NOT EXISTS "employee_id" uuid;
ALTER TABLE "payroll_commissions" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "payroll_commissions" ADD COLUMN IF NOT EXISTS "commission_type" varchar(50) DEFAULT 'SALES' NOT NULL;
ALTER TABLE "payroll_commissions" ADD COLUMN IF NOT EXISTS "calculation_basis" varchar(50) DEFAULT 'PERCENTAGE_OF_SALES' NOT NULL;
ALTER TABLE "payroll_commissions" ADD COLUMN IF NOT EXISTS "sales_reference" varchar(100);
ALTER TABLE "payroll_commissions" ADD COLUMN IF NOT EXISTS "commission_rate" numeric(6, 2) DEFAULT '0.00';
ALTER TABLE "payroll_commissions" ADD COLUMN IF NOT EXISTS "commission_amount" numeric(15, 2);
ALTER TABLE "payroll_commissions" ADD COLUMN IF NOT EXISTS "period" varchar(20);
ALTER TABLE "payroll_commissions" ADD COLUMN IF NOT EXISTS "payroll_period_id" uuid;
ALTER TABLE "payroll_commissions" ADD COLUMN IF NOT EXISTS "status" varchar(30) DEFAULT 'PENDING' NOT NULL;
ALTER TABLE "payroll_commissions" ADD COLUMN IF NOT EXISTS "approved_by" uuid;
ALTER TABLE "payroll_commissions" ADD COLUMN IF NOT EXISTS "remarks" text;
ALTER TABLE "payroll_commissions" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "payroll_commissions" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "payroll_component_results" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"payroll_employee_result_id" uuid NOT NULL,
	"payroll_period_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"component_id" uuid,
	"component_code" varchar(50) NOT NULL,
	"component_name" varchar(150) NOT NULL,
	"component_type" varchar(30) NOT NULL,
	"calculation_basis" varchar(50),
	"quantity" numeric(8, 2) DEFAULT '1.00' NOT NULL,
	"rate" numeric(15, 2) DEFAULT '0.00' NOT NULL,
	"amount" numeric(15, 2) NOT NULL,
	"source_module" varchar(50) NOT NULL,
	"source_record_id" uuid,
	"calculation_explanation" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "payroll_component_results" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "payroll_component_results" ADD COLUMN IF NOT EXISTS "payroll_employee_result_id" uuid;
ALTER TABLE "payroll_component_results" ADD COLUMN IF NOT EXISTS "payroll_period_id" uuid;
ALTER TABLE "payroll_component_results" ADD COLUMN IF NOT EXISTS "employee_id" uuid;
ALTER TABLE "payroll_component_results" ADD COLUMN IF NOT EXISTS "component_id" uuid;
ALTER TABLE "payroll_component_results" ADD COLUMN IF NOT EXISTS "component_code" varchar(50);
ALTER TABLE "payroll_component_results" ADD COLUMN IF NOT EXISTS "component_name" varchar(150);
ALTER TABLE "payroll_component_results" ADD COLUMN IF NOT EXISTS "component_type" varchar(30);
ALTER TABLE "payroll_component_results" ADD COLUMN IF NOT EXISTS "calculation_basis" varchar(50);
ALTER TABLE "payroll_component_results" ADD COLUMN IF NOT EXISTS "quantity" numeric(8, 2) DEFAULT '1.00' NOT NULL;
ALTER TABLE "payroll_component_results" ADD COLUMN IF NOT EXISTS "rate" numeric(15, 2) DEFAULT '0.00' NOT NULL;
ALTER TABLE "payroll_component_results" ADD COLUMN IF NOT EXISTS "amount" numeric(15, 2);
ALTER TABLE "payroll_component_results" ADD COLUMN IF NOT EXISTS "source_module" varchar(50);
ALTER TABLE "payroll_component_results" ADD COLUMN IF NOT EXISTS "source_record_id" uuid;
ALTER TABLE "payroll_component_results" ADD COLUMN IF NOT EXISTS "calculation_explanation" text;
ALTER TABLE "payroll_component_results" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "payroll_employee_results" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"payroll_period_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"company_id" uuid NOT NULL,
	"department_id" uuid,
	"designation_id" uuid,
	"total_days" integer DEFAULT 30 NOT NULL,
	"working_days" integer DEFAULT 26 NOT NULL,
	"worked_days" numeric(4, 1) DEFAULT '26.0' NOT NULL,
	"paid_leaves" numeric(4, 1) DEFAULT '0.0' NOT NULL,
	"lwp_days" numeric(4, 1) DEFAULT '0.0' NOT NULL,
	"absent_days" numeric(4, 1) DEFAULT '0.0' NOT NULL,
	"basic_salary" numeric(15, 2) NOT NULL,
	"allowances_total" numeric(15, 2) DEFAULT '0.00' NOT NULL,
	"gross_salary" numeric(15, 2) NOT NULL,
	"overtime_normal_hours" numeric(6, 2) DEFAULT '0.00' NOT NULL,
	"overtime_rest_hours" numeric(6, 2) DEFAULT '0.00' NOT NULL,
	"overtime_holiday_hours" numeric(6, 2) DEFAULT '0.00' NOT NULL,
	"overtime_amount" numeric(15, 2) DEFAULT '0.00' NOT NULL,
	"bonus_amount" numeric(15, 2) DEFAULT '0.00' NOT NULL,
	"incentive_amount" numeric(15, 2) DEFAULT '0.00' NOT NULL,
	"commission_amount" numeric(15, 2) DEFAULT '0.00' NOT NULL,
	"arrears_amount" numeric(15, 2) DEFAULT '0.00' NOT NULL,
	"other_earnings" numeric(15, 2) DEFAULT '0.00' NOT NULL,
	"total_earnings" numeric(15, 2) NOT NULL,
	"attendance_deduction" numeric(15, 2) DEFAULT '0.00' NOT NULL,
	"lwp_deduction" numeric(15, 2) DEFAULT '0.00' NOT NULL,
	"loan_deduction" numeric(15, 2) DEFAULT '0.00' NOT NULL,
	"tax_deduction" numeric(15, 2) DEFAULT '0.00' NOT NULL,
	"eobi_deduction" numeric(15, 2) DEFAULT '0.00' NOT NULL,
	"pessi_deduction" numeric(15, 2) DEFAULT '0.00' NOT NULL,
	"other_deductions" numeric(15, 2) DEFAULT '0.00' NOT NULL,
	"total_deductions" numeric(15, 2) DEFAULT '0.00' NOT NULL,
	"net_salary" numeric(15, 2) NOT NULL,
	"eobi_employer_amount" numeric(15, 2) DEFAULT '0.00' NOT NULL,
	"pessi_employer_amount" numeric(15, 2) DEFAULT '0.00' NOT NULL,
	"total_employer_cost" numeric(15, 2) NOT NULL,
	"calculation_status" varchar(30) DEFAULT 'CALCULATED' NOT NULL,
	"finalized_status" varchar(30) DEFAULT 'DRAFT' NOT NULL,
	"payment_status" varchar(30) DEFAULT 'UNPAID' NOT NULL,
	"is_negative_salary" boolean DEFAULT false NOT NULL,
	"exception_flags" text,
	"calculated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"remarks" text
);;

ALTER TABLE "payroll_employee_results" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "payroll_employee_results" ADD COLUMN IF NOT EXISTS "payroll_period_id" uuid;
ALTER TABLE "payroll_employee_results" ADD COLUMN IF NOT EXISTS "employee_id" uuid;
ALTER TABLE "payroll_employee_results" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "payroll_employee_results" ADD COLUMN IF NOT EXISTS "department_id" uuid;
ALTER TABLE "payroll_employee_results" ADD COLUMN IF NOT EXISTS "designation_id" uuid;
ALTER TABLE "payroll_employee_results" ADD COLUMN IF NOT EXISTS "total_days" integer DEFAULT 30 NOT NULL;
ALTER TABLE "payroll_employee_results" ADD COLUMN IF NOT EXISTS "working_days" integer DEFAULT 26 NOT NULL;
ALTER TABLE "payroll_employee_results" ADD COLUMN IF NOT EXISTS "worked_days" numeric(4, 1) DEFAULT '26.0' NOT NULL;
ALTER TABLE "payroll_employee_results" ADD COLUMN IF NOT EXISTS "paid_leaves" numeric(4, 1) DEFAULT '0.0' NOT NULL;
ALTER TABLE "payroll_employee_results" ADD COLUMN IF NOT EXISTS "lwp_days" numeric(4, 1) DEFAULT '0.0' NOT NULL;
ALTER TABLE "payroll_employee_results" ADD COLUMN IF NOT EXISTS "absent_days" numeric(4, 1) DEFAULT '0.0' NOT NULL;
ALTER TABLE "payroll_employee_results" ADD COLUMN IF NOT EXISTS "basic_salary" numeric(15, 2);
ALTER TABLE "payroll_employee_results" ADD COLUMN IF NOT EXISTS "allowances_total" numeric(15, 2) DEFAULT '0.00' NOT NULL;
ALTER TABLE "payroll_employee_results" ADD COLUMN IF NOT EXISTS "gross_salary" numeric(15, 2);
ALTER TABLE "payroll_employee_results" ADD COLUMN IF NOT EXISTS "overtime_normal_hours" numeric(6, 2) DEFAULT '0.00' NOT NULL;
ALTER TABLE "payroll_employee_results" ADD COLUMN IF NOT EXISTS "overtime_rest_hours" numeric(6, 2) DEFAULT '0.00' NOT NULL;
ALTER TABLE "payroll_employee_results" ADD COLUMN IF NOT EXISTS "overtime_holiday_hours" numeric(6, 2) DEFAULT '0.00' NOT NULL;
ALTER TABLE "payroll_employee_results" ADD COLUMN IF NOT EXISTS "overtime_amount" numeric(15, 2) DEFAULT '0.00' NOT NULL;
ALTER TABLE "payroll_employee_results" ADD COLUMN IF NOT EXISTS "bonus_amount" numeric(15, 2) DEFAULT '0.00' NOT NULL;
ALTER TABLE "payroll_employee_results" ADD COLUMN IF NOT EXISTS "incentive_amount" numeric(15, 2) DEFAULT '0.00' NOT NULL;
ALTER TABLE "payroll_employee_results" ADD COLUMN IF NOT EXISTS "commission_amount" numeric(15, 2) DEFAULT '0.00' NOT NULL;
ALTER TABLE "payroll_employee_results" ADD COLUMN IF NOT EXISTS "arrears_amount" numeric(15, 2) DEFAULT '0.00' NOT NULL;
ALTER TABLE "payroll_employee_results" ADD COLUMN IF NOT EXISTS "other_earnings" numeric(15, 2) DEFAULT '0.00' NOT NULL;
ALTER TABLE "payroll_employee_results" ADD COLUMN IF NOT EXISTS "total_earnings" numeric(15, 2);
ALTER TABLE "payroll_employee_results" ADD COLUMN IF NOT EXISTS "attendance_deduction" numeric(15, 2) DEFAULT '0.00' NOT NULL;
ALTER TABLE "payroll_employee_results" ADD COLUMN IF NOT EXISTS "lwp_deduction" numeric(15, 2) DEFAULT '0.00' NOT NULL;
ALTER TABLE "payroll_employee_results" ADD COLUMN IF NOT EXISTS "loan_deduction" numeric(15, 2) DEFAULT '0.00' NOT NULL;
ALTER TABLE "payroll_employee_results" ADD COLUMN IF NOT EXISTS "tax_deduction" numeric(15, 2) DEFAULT '0.00' NOT NULL;
ALTER TABLE "payroll_employee_results" ADD COLUMN IF NOT EXISTS "eobi_deduction" numeric(15, 2) DEFAULT '0.00' NOT NULL;
ALTER TABLE "payroll_employee_results" ADD COLUMN IF NOT EXISTS "pessi_deduction" numeric(15, 2) DEFAULT '0.00' NOT NULL;
ALTER TABLE "payroll_employee_results" ADD COLUMN IF NOT EXISTS "other_deductions" numeric(15, 2) DEFAULT '0.00' NOT NULL;
ALTER TABLE "payroll_employee_results" ADD COLUMN IF NOT EXISTS "total_deductions" numeric(15, 2) DEFAULT '0.00' NOT NULL;
ALTER TABLE "payroll_employee_results" ADD COLUMN IF NOT EXISTS "net_salary" numeric(15, 2);
ALTER TABLE "payroll_employee_results" ADD COLUMN IF NOT EXISTS "eobi_employer_amount" numeric(15, 2) DEFAULT '0.00' NOT NULL;
ALTER TABLE "payroll_employee_results" ADD COLUMN IF NOT EXISTS "pessi_employer_amount" numeric(15, 2) DEFAULT '0.00' NOT NULL;
ALTER TABLE "payroll_employee_results" ADD COLUMN IF NOT EXISTS "total_employer_cost" numeric(15, 2);
ALTER TABLE "payroll_employee_results" ADD COLUMN IF NOT EXISTS "calculation_status" varchar(30) DEFAULT 'CALCULATED' NOT NULL;
ALTER TABLE "payroll_employee_results" ADD COLUMN IF NOT EXISTS "finalized_status" varchar(30) DEFAULT 'DRAFT' NOT NULL;
ALTER TABLE "payroll_employee_results" ADD COLUMN IF NOT EXISTS "payment_status" varchar(30) DEFAULT 'UNPAID' NOT NULL;
ALTER TABLE "payroll_employee_results" ADD COLUMN IF NOT EXISTS "is_negative_salary" boolean DEFAULT false NOT NULL;
ALTER TABLE "payroll_employee_results" ADD COLUMN IF NOT EXISTS "exception_flags" text;
ALTER TABLE "payroll_employee_results" ADD COLUMN IF NOT EXISTS "calculated_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "payroll_employee_results" ADD COLUMN IF NOT EXISTS "remarks" text;

CREATE TABLE IF NOT EXISTS "payroll_incentives" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"incentive_number" varchar(50) NOT NULL,
	"employee_id" uuid NOT NULL,
	"company_id" uuid NOT NULL,
	"incentive_scheme" varchar(150) NOT NULL,
	"target_value" numeric(15, 2) DEFAULT '0.00',
	"achievement_value" numeric(15, 2) DEFAULT '0.00',
	"calculation_rule" text,
	"incentive_amount" numeric(15, 2) NOT NULL,
	"payroll_period_id" uuid,
	"status" varchar(30) DEFAULT 'PENDING' NOT NULL,
	"approved_by" uuid,
	"remarks" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "payroll_incentives" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "payroll_incentives" ADD COLUMN IF NOT EXISTS "incentive_number" varchar(50);
ALTER TABLE "payroll_incentives" ADD COLUMN IF NOT EXISTS "employee_id" uuid;
ALTER TABLE "payroll_incentives" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "payroll_incentives" ADD COLUMN IF NOT EXISTS "incentive_scheme" varchar(150);
ALTER TABLE "payroll_incentives" ADD COLUMN IF NOT EXISTS "target_value" numeric(15, 2) DEFAULT '0.00';
ALTER TABLE "payroll_incentives" ADD COLUMN IF NOT EXISTS "achievement_value" numeric(15, 2) DEFAULT '0.00';
ALTER TABLE "payroll_incentives" ADD COLUMN IF NOT EXISTS "calculation_rule" text;
ALTER TABLE "payroll_incentives" ADD COLUMN IF NOT EXISTS "incentive_amount" numeric(15, 2);
ALTER TABLE "payroll_incentives" ADD COLUMN IF NOT EXISTS "payroll_period_id" uuid;
ALTER TABLE "payroll_incentives" ADD COLUMN IF NOT EXISTS "status" varchar(30) DEFAULT 'PENDING' NOT NULL;
ALTER TABLE "payroll_incentives" ADD COLUMN IF NOT EXISTS "approved_by" uuid;
ALTER TABLE "payroll_incentives" ADD COLUMN IF NOT EXISTS "remarks" text;
ALTER TABLE "payroll_incentives" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "payroll_incentives" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "payroll_loan_deductions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"employee_id" uuid NOT NULL,
	"company_id" uuid NOT NULL,
	"payroll_period_id" uuid,
	"loan_reference" varchar(100) NOT NULL,
	"deduction_type" varchar(30) DEFAULT 'LOAN' NOT NULL,
	"installment_amount" numeric(15, 2) NOT NULL,
	"deduction_month" varchar(10) NOT NULL,
	"remaining_balance" numeric(15, 2) NOT NULL,
	"status" varchar(30) DEFAULT 'PENDING' NOT NULL,
	"remarks" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "payroll_loan_deductions" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "payroll_loan_deductions" ADD COLUMN IF NOT EXISTS "employee_id" uuid;
ALTER TABLE "payroll_loan_deductions" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "payroll_loan_deductions" ADD COLUMN IF NOT EXISTS "payroll_period_id" uuid;
ALTER TABLE "payroll_loan_deductions" ADD COLUMN IF NOT EXISTS "loan_reference" varchar(100);
ALTER TABLE "payroll_loan_deductions" ADD COLUMN IF NOT EXISTS "deduction_type" varchar(30) DEFAULT 'LOAN' NOT NULL;
ALTER TABLE "payroll_loan_deductions" ADD COLUMN IF NOT EXISTS "installment_amount" numeric(15, 2);
ALTER TABLE "payroll_loan_deductions" ADD COLUMN IF NOT EXISTS "deduction_month" varchar(10);
ALTER TABLE "payroll_loan_deductions" ADD COLUMN IF NOT EXISTS "remaining_balance" numeric(15, 2);
ALTER TABLE "payroll_loan_deductions" ADD COLUMN IF NOT EXISTS "status" varchar(30) DEFAULT 'PENDING' NOT NULL;
ALTER TABLE "payroll_loan_deductions" ADD COLUMN IF NOT EXISTS "remarks" text;
ALTER TABLE "payroll_loan_deductions" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "payroll_periods" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"period_name" varchar(100) NOT NULL,
	"salary_month" varchar(10) NOT NULL,
	"start_date" date NOT NULL,
	"end_date" date NOT NULL,
	"cutoff_date" date,
	"status" varchar(30) DEFAULT 'DRAFT' NOT NULL,
	"total_employees" integer DEFAULT 0,
	"gross_payroll" numeric(15, 2) DEFAULT '0.00',
	"total_deductions" numeric(15, 2) DEFAULT '0.00',
	"net_payroll" numeric(15, 2) DEFAULT '0.00',
	"processing_date" timestamp with time zone,
	"approved_date" timestamp with time zone,
	"finalized_date" timestamp with time zone,
	"paid_date" timestamp with time zone,
	"closed_date" timestamp with time zone,
	"reopened_date" timestamp with time zone,
	"reopened_by" uuid,
	"reopen_reason" text,
	"processed_by" uuid,
	"approved_by" uuid,
	"finalized_by" uuid,
	"remarks" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "payroll_periods" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "payroll_periods" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "payroll_periods" ADD COLUMN IF NOT EXISTS "period_name" varchar(100);
ALTER TABLE "payroll_periods" ADD COLUMN IF NOT EXISTS "salary_month" varchar(10);
ALTER TABLE "payroll_periods" ADD COLUMN IF NOT EXISTS "start_date" date;
ALTER TABLE "payroll_periods" ADD COLUMN IF NOT EXISTS "end_date" date;
ALTER TABLE "payroll_periods" ADD COLUMN IF NOT EXISTS "cutoff_date" date;
ALTER TABLE "payroll_periods" ADD COLUMN IF NOT EXISTS "status" varchar(30) DEFAULT 'DRAFT' NOT NULL;
ALTER TABLE "payroll_periods" ADD COLUMN IF NOT EXISTS "total_employees" integer DEFAULT 0;
ALTER TABLE "payroll_periods" ADD COLUMN IF NOT EXISTS "gross_payroll" numeric(15, 2) DEFAULT '0.00';
ALTER TABLE "payroll_periods" ADD COLUMN IF NOT EXISTS "total_deductions" numeric(15, 2) DEFAULT '0.00';
ALTER TABLE "payroll_periods" ADD COLUMN IF NOT EXISTS "net_payroll" numeric(15, 2) DEFAULT '0.00';
ALTER TABLE "payroll_periods" ADD COLUMN IF NOT EXISTS "processing_date" timestamp with time zone;
ALTER TABLE "payroll_periods" ADD COLUMN IF NOT EXISTS "approved_date" timestamp with time zone;
ALTER TABLE "payroll_periods" ADD COLUMN IF NOT EXISTS "finalized_date" timestamp with time zone;
ALTER TABLE "payroll_periods" ADD COLUMN IF NOT EXISTS "paid_date" timestamp with time zone;
ALTER TABLE "payroll_periods" ADD COLUMN IF NOT EXISTS "closed_date" timestamp with time zone;
ALTER TABLE "payroll_periods" ADD COLUMN IF NOT EXISTS "reopened_date" timestamp with time zone;
ALTER TABLE "payroll_periods" ADD COLUMN IF NOT EXISTS "reopened_by" uuid;
ALTER TABLE "payroll_periods" ADD COLUMN IF NOT EXISTS "reopen_reason" text;
ALTER TABLE "payroll_periods" ADD COLUMN IF NOT EXISTS "processed_by" uuid;
ALTER TABLE "payroll_periods" ADD COLUMN IF NOT EXISTS "approved_by" uuid;
ALTER TABLE "payroll_periods" ADD COLUMN IF NOT EXISTS "finalized_by" uuid;
ALTER TABLE "payroll_periods" ADD COLUMN IF NOT EXISTS "remarks" text;
ALTER TABLE "payroll_periods" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "payroll_periods" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "payroll_processing_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"payroll_period_id" uuid NOT NULL,
	"action" varchar(50) NOT NULL,
	"performed_by" uuid,
	"details" text,
	"total_employees_processed" integer DEFAULT 0 NOT NULL,
	"exceptions_count" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "payroll_processing_logs" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "payroll_processing_logs" ADD COLUMN IF NOT EXISTS "payroll_period_id" uuid;
ALTER TABLE "payroll_processing_logs" ADD COLUMN IF NOT EXISTS "action" varchar(50);
ALTER TABLE "payroll_processing_logs" ADD COLUMN IF NOT EXISTS "performed_by" uuid;
ALTER TABLE "payroll_processing_logs" ADD COLUMN IF NOT EXISTS "details" text;
ALTER TABLE "payroll_processing_logs" ADD COLUMN IF NOT EXISTS "total_employees_processed" integer DEFAULT 0 NOT NULL;
ALTER TABLE "payroll_processing_logs" ADD COLUMN IF NOT EXISTS "exceptions_count" integer DEFAULT 0 NOT NULL;
ALTER TABLE "payroll_processing_logs" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "payroll_settings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"lwp_deduction_formula" varchar(50) DEFAULT 'CALENDAR_DAYS' NOT NULL,
	"overtime_normal_multiplier" numeric(4, 2) DEFAULT '1.50' NOT NULL,
	"overtime_rest_day_multiplier" numeric(4, 2) DEFAULT '2.00' NOT NULL,
	"overtime_holiday_multiplier" numeric(4, 2) DEFAULT '2.50' NOT NULL,
	"overtime_base_component" varchar(50) DEFAULT 'GROSS_SALARY' NOT NULL,
	"late_deduction_grace_count" integer DEFAULT 3 NOT NULL,
	"late_deduction_fraction_of_day" numeric(4, 2) DEFAULT '0.50' NOT NULL,
	"currency_symbol" varchar(10) DEFAULT 'Rs.' NOT NULL,
	"currency_code" varchar(10) DEFAULT 'PKR' NOT NULL,
	"enable_eobi" boolean DEFAULT true NOT NULL,
	"enable_pessi" boolean DEFAULT true NOT NULL,
	"enable_income_tax" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "payroll_settings" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "payroll_settings" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "payroll_settings" ADD COLUMN IF NOT EXISTS "lwp_deduction_formula" varchar(50) DEFAULT 'CALENDAR_DAYS' NOT NULL;
ALTER TABLE "payroll_settings" ADD COLUMN IF NOT EXISTS "overtime_normal_multiplier" numeric(4, 2) DEFAULT '1.50' NOT NULL;
ALTER TABLE "payroll_settings" ADD COLUMN IF NOT EXISTS "overtime_rest_day_multiplier" numeric(4, 2) DEFAULT '2.00' NOT NULL;
ALTER TABLE "payroll_settings" ADD COLUMN IF NOT EXISTS "overtime_holiday_multiplier" numeric(4, 2) DEFAULT '2.50' NOT NULL;
ALTER TABLE "payroll_settings" ADD COLUMN IF NOT EXISTS "overtime_base_component" varchar(50) DEFAULT 'GROSS_SALARY' NOT NULL;
ALTER TABLE "payroll_settings" ADD COLUMN IF NOT EXISTS "late_deduction_grace_count" integer DEFAULT 3 NOT NULL;
ALTER TABLE "payroll_settings" ADD COLUMN IF NOT EXISTS "late_deduction_fraction_of_day" numeric(4, 2) DEFAULT '0.50' NOT NULL;
ALTER TABLE "payroll_settings" ADD COLUMN IF NOT EXISTS "currency_symbol" varchar(10) DEFAULT 'Rs.' NOT NULL;
ALTER TABLE "payroll_settings" ADD COLUMN IF NOT EXISTS "currency_code" varchar(10) DEFAULT 'PKR' NOT NULL;
ALTER TABLE "payroll_settings" ADD COLUMN IF NOT EXISTS "enable_eobi" boolean DEFAULT true NOT NULL;
ALTER TABLE "payroll_settings" ADD COLUMN IF NOT EXISTS "enable_pessi" boolean DEFAULT true NOT NULL;
ALTER TABLE "payroll_settings" ADD COLUMN IF NOT EXISTS "enable_income_tax" boolean DEFAULT true NOT NULL;
ALTER TABLE "payroll_settings" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "payroll_settings" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "payroll_tax_rules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tax_year_code" varchar(50) NOT NULL,
	"description" varchar(200),
	"start_date" date NOT NULL,
	"end_date" date NOT NULL,
	"effective_from" date NOT NULL,
	"effective_to" date,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "payroll_tax_rules" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "payroll_tax_rules" ADD COLUMN IF NOT EXISTS "tax_year_code" varchar(50);
ALTER TABLE "payroll_tax_rules" ADD COLUMN IF NOT EXISTS "description" varchar(200);
ALTER TABLE "payroll_tax_rules" ADD COLUMN IF NOT EXISTS "start_date" date;
ALTER TABLE "payroll_tax_rules" ADD COLUMN IF NOT EXISTS "end_date" date;
ALTER TABLE "payroll_tax_rules" ADD COLUMN IF NOT EXISTS "effective_from" date;
ALTER TABLE "payroll_tax_rules" ADD COLUMN IF NOT EXISTS "effective_to" date;
ALTER TABLE "payroll_tax_rules" ADD COLUMN IF NOT EXISTS "is_active" boolean DEFAULT true NOT NULL;
ALTER TABLE "payroll_tax_rules" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "payroll_tax_rules" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "payroll_tax_slabs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tax_rule_id" uuid NOT NULL,
	"slab_order" integer NOT NULL,
	"min_taxable_income" numeric(15, 2) NOT NULL,
	"max_taxable_income" numeric(15, 2),
	"fixed_tax_amount" numeric(15, 2) DEFAULT '0.00' NOT NULL,
	"tax_rate_percent" numeric(6, 2) DEFAULT '0.00' NOT NULL,
	"description" varchar(200)
);;

ALTER TABLE "payroll_tax_slabs" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "payroll_tax_slabs" ADD COLUMN IF NOT EXISTS "tax_rule_id" uuid;
ALTER TABLE "payroll_tax_slabs" ADD COLUMN IF NOT EXISTS "slab_order" integer;
ALTER TABLE "payroll_tax_slabs" ADD COLUMN IF NOT EXISTS "min_taxable_income" numeric(15, 2);
ALTER TABLE "payroll_tax_slabs" ADD COLUMN IF NOT EXISTS "max_taxable_income" numeric(15, 2);
ALTER TABLE "payroll_tax_slabs" ADD COLUMN IF NOT EXISTS "fixed_tax_amount" numeric(15, 2) DEFAULT '0.00' NOT NULL;
ALTER TABLE "payroll_tax_slabs" ADD COLUMN IF NOT EXISTS "tax_rate_percent" numeric(6, 2) DEFAULT '0.00' NOT NULL;
ALTER TABLE "payroll_tax_slabs" ADD COLUMN IF NOT EXISTS "description" varchar(200);

CREATE TABLE IF NOT EXISTS "payslips" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"payroll_period_id" uuid,
	"employee_id" uuid,
	"company_id" uuid,
	"department_id" uuid,
	"designation_id" uuid,
	"bank_account_number" varchar(50),
	"total_days" integer,
	"worked_days" numeric,
	"paid_leaves" numeric,
	"unpaid_absent_days" numeric,
	"basic_salary" numeric,
	"gross_earnings" numeric,
	"income_tax_deduction" numeric,
	"eobi_deduction" numeric,
	"pessi_deduction" numeric,
	"loan_deduction" numeric,
	"advance_deduction" numeric,
	"other_deductions" numeric,
	"total_deductions" numeric,
	"net_salary" numeric,
	"payment_status" varchar(30) DEFAULT 'PENDING',
	"created_at" timestamp with time zone DEFAULT now()
);;

ALTER TABLE "payslips" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "payslips" ADD COLUMN IF NOT EXISTS "payroll_period_id" uuid;
ALTER TABLE "payslips" ADD COLUMN IF NOT EXISTS "employee_id" uuid;
ALTER TABLE "payslips" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "payslips" ADD COLUMN IF NOT EXISTS "department_id" uuid;
ALTER TABLE "payslips" ADD COLUMN IF NOT EXISTS "designation_id" uuid;
ALTER TABLE "payslips" ADD COLUMN IF NOT EXISTS "bank_account_number" varchar(50);
ALTER TABLE "payslips" ADD COLUMN IF NOT EXISTS "total_days" integer;
ALTER TABLE "payslips" ADD COLUMN IF NOT EXISTS "worked_days" numeric;
ALTER TABLE "payslips" ADD COLUMN IF NOT EXISTS "paid_leaves" numeric;
ALTER TABLE "payslips" ADD COLUMN IF NOT EXISTS "unpaid_absent_days" numeric;
ALTER TABLE "payslips" ADD COLUMN IF NOT EXISTS "basic_salary" numeric;
ALTER TABLE "payslips" ADD COLUMN IF NOT EXISTS "gross_earnings" numeric;
ALTER TABLE "payslips" ADD COLUMN IF NOT EXISTS "income_tax_deduction" numeric;
ALTER TABLE "payslips" ADD COLUMN IF NOT EXISTS "eobi_deduction" numeric;
ALTER TABLE "payslips" ADD COLUMN IF NOT EXISTS "pessi_deduction" numeric;
ALTER TABLE "payslips" ADD COLUMN IF NOT EXISTS "loan_deduction" numeric;
ALTER TABLE "payslips" ADD COLUMN IF NOT EXISTS "advance_deduction" numeric;
ALTER TABLE "payslips" ADD COLUMN IF NOT EXISTS "other_deductions" numeric;
ALTER TABLE "payslips" ADD COLUMN IF NOT EXISTS "total_deductions" numeric;
ALTER TABLE "payslips" ADD COLUMN IF NOT EXISTS "net_salary" numeric;
ALTER TABLE "payslips" ADD COLUMN IF NOT EXISTS "payment_status" varchar(30) DEFAULT 'PENDING';
ALTER TABLE "payslips" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now();

CREATE TABLE IF NOT EXISTS "performance_calibrations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"performance_cycle_id" uuid NOT NULL,
	"review_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"original_score" numeric(5, 2) NOT NULL,
	"original_rating" varchar(50) NOT NULL,
	"calibrated_score" numeric(5, 2) NOT NULL,
	"calibrated_rating" varchar(50) NOT NULL,
	"calibration_reason" text NOT NULL,
	"calibrated_by" uuid NOT NULL,
	"calibrated_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "performance_calibrations" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "performance_calibrations" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "performance_calibrations" ADD COLUMN IF NOT EXISTS "performance_cycle_id" uuid;
ALTER TABLE "performance_calibrations" ADD COLUMN IF NOT EXISTS "review_id" uuid;
ALTER TABLE "performance_calibrations" ADD COLUMN IF NOT EXISTS "employee_id" uuid;
ALTER TABLE "performance_calibrations" ADD COLUMN IF NOT EXISTS "original_score" numeric(5, 2);
ALTER TABLE "performance_calibrations" ADD COLUMN IF NOT EXISTS "original_rating" varchar(50);
ALTER TABLE "performance_calibrations" ADD COLUMN IF NOT EXISTS "calibrated_score" numeric(5, 2);
ALTER TABLE "performance_calibrations" ADD COLUMN IF NOT EXISTS "calibrated_rating" varchar(50);
ALTER TABLE "performance_calibrations" ADD COLUMN IF NOT EXISTS "calibration_reason" text;
ALTER TABLE "performance_calibrations" ADD COLUMN IF NOT EXISTS "calibrated_by" uuid;
ALTER TABLE "performance_calibrations" ADD COLUMN IF NOT EXISTS "calibrated_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "performance_cycles" (
	"150" varchar(150) NOT NULL,
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"cycle_code" varchar(50) NOT NULL,
	"cycle_type" varchar(50) DEFAULT 'ANNUAL' NOT NULL,
	"location_id" uuid,
	"department_id" uuid,
	"employee_category_id" uuid,
	"grade_id" uuid,
	"start_date" date NOT NULL,
	"end_date" date NOT NULL,
	"goal_setting_start" date,
	"goal_setting_end" date,
	"self_appraisal_start" date,
	"self_appraisal_end" date,
	"supervisor_appraisal_start" date,
	"supervisor_appraisal_end" date,
	"hod_review_start" date,
	"hod_review_end" date,
	"final_review_date" date,
	"status" varchar(50) DEFAULT 'DRAFT' NOT NULL,
	"description" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"approved_by" uuid
);;

ALTER TABLE "performance_cycles" ADD COLUMN IF NOT EXISTS "150" varchar(150);
ALTER TABLE "performance_cycles" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "performance_cycles" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "performance_cycles" ADD COLUMN IF NOT EXISTS "cycle_code" varchar(50);
ALTER TABLE "performance_cycles" ADD COLUMN IF NOT EXISTS "cycle_type" varchar(50) DEFAULT 'ANNUAL' NOT NULL;
ALTER TABLE "performance_cycles" ADD COLUMN IF NOT EXISTS "location_id" uuid;
ALTER TABLE "performance_cycles" ADD COLUMN IF NOT EXISTS "department_id" uuid;
ALTER TABLE "performance_cycles" ADD COLUMN IF NOT EXISTS "employee_category_id" uuid;
ALTER TABLE "performance_cycles" ADD COLUMN IF NOT EXISTS "grade_id" uuid;
ALTER TABLE "performance_cycles" ADD COLUMN IF NOT EXISTS "start_date" date;
ALTER TABLE "performance_cycles" ADD COLUMN IF NOT EXISTS "end_date" date;
ALTER TABLE "performance_cycles" ADD COLUMN IF NOT EXISTS "goal_setting_start" date;
ALTER TABLE "performance_cycles" ADD COLUMN IF NOT EXISTS "goal_setting_end" date;
ALTER TABLE "performance_cycles" ADD COLUMN IF NOT EXISTS "self_appraisal_start" date;
ALTER TABLE "performance_cycles" ADD COLUMN IF NOT EXISTS "self_appraisal_end" date;
ALTER TABLE "performance_cycles" ADD COLUMN IF NOT EXISTS "supervisor_appraisal_start" date;
ALTER TABLE "performance_cycles" ADD COLUMN IF NOT EXISTS "supervisor_appraisal_end" date;
ALTER TABLE "performance_cycles" ADD COLUMN IF NOT EXISTS "hod_review_start" date;
ALTER TABLE "performance_cycles" ADD COLUMN IF NOT EXISTS "hod_review_end" date;
ALTER TABLE "performance_cycles" ADD COLUMN IF NOT EXISTS "final_review_date" date;
ALTER TABLE "performance_cycles" ADD COLUMN IF NOT EXISTS "status" varchar(50) DEFAULT 'DRAFT' NOT NULL;
ALTER TABLE "performance_cycles" ADD COLUMN IF NOT EXISTS "description" text;
ALTER TABLE "performance_cycles" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "performance_cycles" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "performance_cycles" ADD COLUMN IF NOT EXISTS "created_by" uuid;
ALTER TABLE "performance_cycles" ADD COLUMN IF NOT EXISTS "approved_by" uuid;

CREATE TABLE IF NOT EXISTS "performance_goals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"employee_id" uuid NOT NULL,
	"performance_cycle_id" uuid NOT NULL,
	"goal_category" varchar(100) NOT NULL,
	"goal_title" varchar(200) NOT NULL,
	"objective" text,
	"target_metric" varchar(100),
	"weight" numeric(5, 2) DEFAULT '0.00',
	"start_date" date,
	"due_date" date,
	"priority" varchar(20) DEFAULT 'MEDIUM' NOT NULL,
	"status" varchar(30) DEFAULT 'DRAFT' NOT NULL,
	"achievement_percentage" numeric(5, 2) DEFAULT '0.00',
	"evidence_url" text,
	"employee_comments" text,
	"manager_comments" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid
);;

ALTER TABLE "performance_goals" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "performance_goals" ADD COLUMN IF NOT EXISTS "employee_id" uuid;
ALTER TABLE "performance_goals" ADD COLUMN IF NOT EXISTS "performance_cycle_id" uuid;
ALTER TABLE "performance_goals" ADD COLUMN IF NOT EXISTS "goal_category" varchar(100);
ALTER TABLE "performance_goals" ADD COLUMN IF NOT EXISTS "goal_title" varchar(200);
ALTER TABLE "performance_goals" ADD COLUMN IF NOT EXISTS "objective" text;
ALTER TABLE "performance_goals" ADD COLUMN IF NOT EXISTS "target_metric" varchar(100);
ALTER TABLE "performance_goals" ADD COLUMN IF NOT EXISTS "weight" numeric(5, 2) DEFAULT '0.00';
ALTER TABLE "performance_goals" ADD COLUMN IF NOT EXISTS "start_date" date;
ALTER TABLE "performance_goals" ADD COLUMN IF NOT EXISTS "due_date" date;
ALTER TABLE "performance_goals" ADD COLUMN IF NOT EXISTS "priority" varchar(20) DEFAULT 'MEDIUM' NOT NULL;
ALTER TABLE "performance_goals" ADD COLUMN IF NOT EXISTS "status" varchar(30) DEFAULT 'DRAFT' NOT NULL;
ALTER TABLE "performance_goals" ADD COLUMN IF NOT EXISTS "achievement_percentage" numeric(5, 2) DEFAULT '0.00';
ALTER TABLE "performance_goals" ADD COLUMN IF NOT EXISTS "evidence_url" text;
ALTER TABLE "performance_goals" ADD COLUMN IF NOT EXISTS "employee_comments" text;
ALTER TABLE "performance_goals" ADD COLUMN IF NOT EXISTS "manager_comments" text;
ALTER TABLE "performance_goals" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "performance_goals" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "performance_goals" ADD COLUMN IF NOT EXISTS "created_by" uuid;

CREATE TABLE IF NOT EXISTS "performance_improvement_plans" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"pip_number" varchar(50) NOT NULL,
	"company_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"performance_cycle_id" uuid,
	"reason" text NOT NULL,
	"performance_issue" text NOT NULL,
	"expected_standard" text NOT NULL,
	"improvement_objective" text NOT NULL,
	"action_plan" text NOT NULL,
	"support_required" text,
	"duration_weeks" integer DEFAULT 8 NOT NULL,
	"start_date" date NOT NULL,
	"review_date" date NOT NULL,
	"supervisor_employee_id" uuid,
	"hr_responsible_user_id" uuid,
	"status" varchar(30) DEFAULT 'DRAFT' NOT NULL,
	"outcome" text,
	"employee_comments" text,
	"manager_comments" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	CONSTRAINT "performance_improvement_plans_pip_number_unique" UNIQUE("pip_number")
);;

ALTER TABLE "performance_improvement_plans" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "performance_improvement_plans" ADD COLUMN IF NOT EXISTS "pip_number" varchar(50);
ALTER TABLE "performance_improvement_plans" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "performance_improvement_plans" ADD COLUMN IF NOT EXISTS "employee_id" uuid;
ALTER TABLE "performance_improvement_plans" ADD COLUMN IF NOT EXISTS "performance_cycle_id" uuid;
ALTER TABLE "performance_improvement_plans" ADD COLUMN IF NOT EXISTS "reason" text;
ALTER TABLE "performance_improvement_plans" ADD COLUMN IF NOT EXISTS "performance_issue" text;
ALTER TABLE "performance_improvement_plans" ADD COLUMN IF NOT EXISTS "expected_standard" text;
ALTER TABLE "performance_improvement_plans" ADD COLUMN IF NOT EXISTS "improvement_objective" text;
ALTER TABLE "performance_improvement_plans" ADD COLUMN IF NOT EXISTS "action_plan" text;
ALTER TABLE "performance_improvement_plans" ADD COLUMN IF NOT EXISTS "support_required" text;
ALTER TABLE "performance_improvement_plans" ADD COLUMN IF NOT EXISTS "duration_weeks" integer DEFAULT 8 NOT NULL;
ALTER TABLE "performance_improvement_plans" ADD COLUMN IF NOT EXISTS "start_date" date;
ALTER TABLE "performance_improvement_plans" ADD COLUMN IF NOT EXISTS "review_date" date;
ALTER TABLE "performance_improvement_plans" ADD COLUMN IF NOT EXISTS "supervisor_employee_id" uuid;
ALTER TABLE "performance_improvement_plans" ADD COLUMN IF NOT EXISTS "hr_responsible_user_id" uuid;
ALTER TABLE "performance_improvement_plans" ADD COLUMN IF NOT EXISTS "status" varchar(30) DEFAULT 'DRAFT' NOT NULL;
ALTER TABLE "performance_improvement_plans" ADD COLUMN IF NOT EXISTS "outcome" text;
ALTER TABLE "performance_improvement_plans" ADD COLUMN IF NOT EXISTS "employee_comments" text;
ALTER TABLE "performance_improvement_plans" ADD COLUMN IF NOT EXISTS "manager_comments" text;
ALTER TABLE "performance_improvement_plans" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "performance_improvement_plans" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "performance_improvement_plans" ADD COLUMN IF NOT EXISTS "created_by" uuid;

CREATE TABLE IF NOT EXISTS "performance_increment_recommendations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"recommendation_number" varchar(50) NOT NULL,
	"company_id" uuid NOT NULL,
	"performance_cycle_id" uuid NOT NULL,
	"review_id" uuid,
	"employee_id" uuid NOT NULL,
	"current_salary" numeric(15, 2) NOT NULL,
	"current_grade_id" uuid,
	"current_designation_id" uuid,
	"final_score" numeric(5, 2) NOT NULL,
	"final_rating" varchar(50) NOT NULL,
	"recommended_increment_pct" numeric(5, 2) NOT NULL,
	"recommended_increment_amount" numeric(15, 2) NOT NULL,
	"recommended_effective_date" date NOT NULL,
	"reason" text NOT NULL,
	"manager_recommendation" text,
	"hod_recommendation" text,
	"hr_review_remarks" text,
	"status" varchar(30) DEFAULT 'PENDING' NOT NULL,
	"approved_by" uuid,
	"approved_at" timestamp with time zone,
	"payroll_revision_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	CONSTRAINT "performance_increment_recommendations_recommendation_number_unique" UNIQUE("recommendation_number")
);;

ALTER TABLE "performance_increment_recommendations" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "performance_increment_recommendations" ADD COLUMN IF NOT EXISTS "recommendation_number" varchar(50);
ALTER TABLE "performance_increment_recommendations" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "performance_increment_recommendations" ADD COLUMN IF NOT EXISTS "performance_cycle_id" uuid;
ALTER TABLE "performance_increment_recommendations" ADD COLUMN IF NOT EXISTS "review_id" uuid;
ALTER TABLE "performance_increment_recommendations" ADD COLUMN IF NOT EXISTS "employee_id" uuid;
ALTER TABLE "performance_increment_recommendations" ADD COLUMN IF NOT EXISTS "current_salary" numeric(15, 2);
ALTER TABLE "performance_increment_recommendations" ADD COLUMN IF NOT EXISTS "current_grade_id" uuid;
ALTER TABLE "performance_increment_recommendations" ADD COLUMN IF NOT EXISTS "current_designation_id" uuid;
ALTER TABLE "performance_increment_recommendations" ADD COLUMN IF NOT EXISTS "final_score" numeric(5, 2);
ALTER TABLE "performance_increment_recommendations" ADD COLUMN IF NOT EXISTS "final_rating" varchar(50);
ALTER TABLE "performance_increment_recommendations" ADD COLUMN IF NOT EXISTS "recommended_increment_pct" numeric(5, 2);
ALTER TABLE "performance_increment_recommendations" ADD COLUMN IF NOT EXISTS "recommended_increment_amount" numeric(15, 2);
ALTER TABLE "performance_increment_recommendations" ADD COLUMN IF NOT EXISTS "recommended_effective_date" date;
ALTER TABLE "performance_increment_recommendations" ADD COLUMN IF NOT EXISTS "reason" text;
ALTER TABLE "performance_increment_recommendations" ADD COLUMN IF NOT EXISTS "manager_recommendation" text;
ALTER TABLE "performance_increment_recommendations" ADD COLUMN IF NOT EXISTS "hod_recommendation" text;
ALTER TABLE "performance_increment_recommendations" ADD COLUMN IF NOT EXISTS "hr_review_remarks" text;
ALTER TABLE "performance_increment_recommendations" ADD COLUMN IF NOT EXISTS "status" varchar(30) DEFAULT 'PENDING' NOT NULL;
ALTER TABLE "performance_increment_recommendations" ADD COLUMN IF NOT EXISTS "approved_by" uuid;
ALTER TABLE "performance_increment_recommendations" ADD COLUMN IF NOT EXISTS "approved_at" timestamp with time zone;
ALTER TABLE "performance_increment_recommendations" ADD COLUMN IF NOT EXISTS "payroll_revision_id" uuid;
ALTER TABLE "performance_increment_recommendations" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "performance_increment_recommendations" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "performance_increment_recommendations" ADD COLUMN IF NOT EXISTS "created_by" uuid;

CREATE TABLE IF NOT EXISTS "performance_promotion_recommendations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"recommendation_number" varchar(50) NOT NULL,
	"company_id" uuid NOT NULL,
	"performance_cycle_id" uuid NOT NULL,
	"review_id" uuid,
	"employee_id" uuid NOT NULL,
	"current_position_id" uuid,
	"current_designation_id" uuid,
	"current_grade_id" uuid,
	"proposed_position_id" uuid,
	"proposed_designation_id" uuid,
	"proposed_grade_id" uuid,
	"final_score" numeric(5, 2) NOT NULL,
	"final_rating" varchar(50) NOT NULL,
	"recommendation_reason" text NOT NULL,
	"manager_recommendation" text,
	"hod_recommendation" text,
	"hr_review_remarks" text,
	"status" varchar(30) DEFAULT 'PENDING' NOT NULL,
	"effective_date" date NOT NULL,
	"approved_by" uuid,
	"approved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	CONSTRAINT "performance_promotion_recommendations_recommendation_number_unique" UNIQUE("recommendation_number")
);;

ALTER TABLE "performance_promotion_recommendations" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "performance_promotion_recommendations" ADD COLUMN IF NOT EXISTS "recommendation_number" varchar(50);
ALTER TABLE "performance_promotion_recommendations" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "performance_promotion_recommendations" ADD COLUMN IF NOT EXISTS "performance_cycle_id" uuid;
ALTER TABLE "performance_promotion_recommendations" ADD COLUMN IF NOT EXISTS "review_id" uuid;
ALTER TABLE "performance_promotion_recommendations" ADD COLUMN IF NOT EXISTS "employee_id" uuid;
ALTER TABLE "performance_promotion_recommendations" ADD COLUMN IF NOT EXISTS "current_position_id" uuid;
ALTER TABLE "performance_promotion_recommendations" ADD COLUMN IF NOT EXISTS "current_designation_id" uuid;
ALTER TABLE "performance_promotion_recommendations" ADD COLUMN IF NOT EXISTS "current_grade_id" uuid;
ALTER TABLE "performance_promotion_recommendations" ADD COLUMN IF NOT EXISTS "proposed_position_id" uuid;
ALTER TABLE "performance_promotion_recommendations" ADD COLUMN IF NOT EXISTS "proposed_designation_id" uuid;
ALTER TABLE "performance_promotion_recommendations" ADD COLUMN IF NOT EXISTS "proposed_grade_id" uuid;
ALTER TABLE "performance_promotion_recommendations" ADD COLUMN IF NOT EXISTS "final_score" numeric(5, 2);
ALTER TABLE "performance_promotion_recommendations" ADD COLUMN IF NOT EXISTS "final_rating" varchar(50);
ALTER TABLE "performance_promotion_recommendations" ADD COLUMN IF NOT EXISTS "recommendation_reason" text;
ALTER TABLE "performance_promotion_recommendations" ADD COLUMN IF NOT EXISTS "manager_recommendation" text;
ALTER TABLE "performance_promotion_recommendations" ADD COLUMN IF NOT EXISTS "hod_recommendation" text;
ALTER TABLE "performance_promotion_recommendations" ADD COLUMN IF NOT EXISTS "hr_review_remarks" text;
ALTER TABLE "performance_promotion_recommendations" ADD COLUMN IF NOT EXISTS "status" varchar(30) DEFAULT 'PENDING' NOT NULL;
ALTER TABLE "performance_promotion_recommendations" ADD COLUMN IF NOT EXISTS "effective_date" date;
ALTER TABLE "performance_promotion_recommendations" ADD COLUMN IF NOT EXISTS "approved_by" uuid;
ALTER TABLE "performance_promotion_recommendations" ADD COLUMN IF NOT EXISTS "approved_at" timestamp with time zone;
ALTER TABLE "performance_promotion_recommendations" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "performance_promotion_recommendations" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "performance_promotion_recommendations" ADD COLUMN IF NOT EXISTS "created_by" uuid;

CREATE TABLE IF NOT EXISTS "performance_review_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"review_id" uuid NOT NULL,
	"item_type" varchar(30) NOT NULL,
	"reference_id" uuid,
	"title" varchar(200) NOT NULL,
	"weight" numeric(5, 2) DEFAULT '0.00' NOT NULL,
	"target_value" varchar(100),
	"actual_value" varchar(100),
	"self_rating" numeric(4, 2),
	"supervisor_rating" numeric(4, 2),
	"hod_rating" numeric(4, 2),
	"weighted_score" numeric(6, 2) DEFAULT '0.00' NOT NULL,
	"comments" text
);;

ALTER TABLE "performance_review_items" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "performance_review_items" ADD COLUMN IF NOT EXISTS "review_id" uuid;
ALTER TABLE "performance_review_items" ADD COLUMN IF NOT EXISTS "item_type" varchar(30);
ALTER TABLE "performance_review_items" ADD COLUMN IF NOT EXISTS "reference_id" uuid;
ALTER TABLE "performance_review_items" ADD COLUMN IF NOT EXISTS "title" varchar(200);
ALTER TABLE "performance_review_items" ADD COLUMN IF NOT EXISTS "weight" numeric(5, 2) DEFAULT '0.00' NOT NULL;
ALTER TABLE "performance_review_items" ADD COLUMN IF NOT EXISTS "target_value" varchar(100);
ALTER TABLE "performance_review_items" ADD COLUMN IF NOT EXISTS "actual_value" varchar(100);
ALTER TABLE "performance_review_items" ADD COLUMN IF NOT EXISTS "self_rating" numeric(4, 2);
ALTER TABLE "performance_review_items" ADD COLUMN IF NOT EXISTS "supervisor_rating" numeric(4, 2);
ALTER TABLE "performance_review_items" ADD COLUMN IF NOT EXISTS "hod_rating" numeric(4, 2);
ALTER TABLE "performance_review_items" ADD COLUMN IF NOT EXISTS "weighted_score" numeric(6, 2) DEFAULT '0.00' NOT NULL;
ALTER TABLE "performance_review_items" ADD COLUMN IF NOT EXISTS "comments" text;

CREATE TABLE IF NOT EXISTS "performance_reviews" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"performance_cycle_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"template_id" uuid,
	"supervisor_employee_id" uuid,
	"hod_employee_id" uuid,
	"self_score" numeric(5, 2),
	"self_submitted_at" timestamp with time zone,
	"supervisor_score" numeric(5, 2),
	"supervisor_submitted_at" timestamp with time zone,
	"hod_score" numeric(5, 2),
	"hod_reviewed_at" timestamp with time zone,
	"calculated_final_score" numeric(5, 2) DEFAULT '0.00' NOT NULL,
	"calibrated_final_score" numeric(5, 2),
	"final_rating" varchar(50),
	"strengths" text,
	"areas_for_improvement" text,
	"development_needs" text,
	"employee_comments" text,
	"supervisor_comments" text,
	"hod_comments" text,
	"final_reviewer_comments" text,
	"status" varchar(50) DEFAULT 'DRAFT' NOT NULL,
	"finalized_at" timestamp with time zone,
	"finalized_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid
);;

ALTER TABLE "performance_reviews" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "performance_reviews" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "performance_reviews" ADD COLUMN IF NOT EXISTS "performance_cycle_id" uuid;
ALTER TABLE "performance_reviews" ADD COLUMN IF NOT EXISTS "employee_id" uuid;
ALTER TABLE "performance_reviews" ADD COLUMN IF NOT EXISTS "template_id" uuid;
ALTER TABLE "performance_reviews" ADD COLUMN IF NOT EXISTS "supervisor_employee_id" uuid;
ALTER TABLE "performance_reviews" ADD COLUMN IF NOT EXISTS "hod_employee_id" uuid;
ALTER TABLE "performance_reviews" ADD COLUMN IF NOT EXISTS "self_score" numeric(5, 2);
ALTER TABLE "performance_reviews" ADD COLUMN IF NOT EXISTS "self_submitted_at" timestamp with time zone;
ALTER TABLE "performance_reviews" ADD COLUMN IF NOT EXISTS "supervisor_score" numeric(5, 2);
ALTER TABLE "performance_reviews" ADD COLUMN IF NOT EXISTS "supervisor_submitted_at" timestamp with time zone;
ALTER TABLE "performance_reviews" ADD COLUMN IF NOT EXISTS "hod_score" numeric(5, 2);
ALTER TABLE "performance_reviews" ADD COLUMN IF NOT EXISTS "hod_reviewed_at" timestamp with time zone;
ALTER TABLE "performance_reviews" ADD COLUMN IF NOT EXISTS "calculated_final_score" numeric(5, 2) DEFAULT '0.00' NOT NULL;
ALTER TABLE "performance_reviews" ADD COLUMN IF NOT EXISTS "calibrated_final_score" numeric(5, 2);
ALTER TABLE "performance_reviews" ADD COLUMN IF NOT EXISTS "final_rating" varchar(50);
ALTER TABLE "performance_reviews" ADD COLUMN IF NOT EXISTS "strengths" text;
ALTER TABLE "performance_reviews" ADD COLUMN IF NOT EXISTS "areas_for_improvement" text;
ALTER TABLE "performance_reviews" ADD COLUMN IF NOT EXISTS "development_needs" text;
ALTER TABLE "performance_reviews" ADD COLUMN IF NOT EXISTS "employee_comments" text;
ALTER TABLE "performance_reviews" ADD COLUMN IF NOT EXISTS "supervisor_comments" text;
ALTER TABLE "performance_reviews" ADD COLUMN IF NOT EXISTS "hod_comments" text;
ALTER TABLE "performance_reviews" ADD COLUMN IF NOT EXISTS "final_reviewer_comments" text;
ALTER TABLE "performance_reviews" ADD COLUMN IF NOT EXISTS "status" varchar(50) DEFAULT 'DRAFT' NOT NULL;
ALTER TABLE "performance_reviews" ADD COLUMN IF NOT EXISTS "finalized_at" timestamp with time zone;
ALTER TABLE "performance_reviews" ADD COLUMN IF NOT EXISTS "finalized_by" uuid;
ALTER TABLE "performance_reviews" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "performance_reviews" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "performance_reviews" ADD COLUMN IF NOT EXISTS "created_by" uuid;

CREATE TABLE IF NOT EXISTS "performance_settings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"default_cycle_type" varchar(50) DEFAULT 'ANNUAL' NOT NULL,
	"allow_self_appraisal" boolean DEFAULT true NOT NULL,
	"require_hod_review" boolean DEFAULT true NOT NULL,
	"allow_goal_cascading" boolean DEFAULT true NOT NULL,
	"default_rating_scale_id" uuid,
	"enforce_100_percent_weight" boolean DEFAULT true NOT NULL,
	"min_passing_score" numeric(5, 2) DEFAULT '60.00',
	"pip_trigger_score" numeric(5, 2) DEFAULT '50.00',
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "performance_settings" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "performance_settings" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "performance_settings" ADD COLUMN IF NOT EXISTS "default_cycle_type" varchar(50) DEFAULT 'ANNUAL' NOT NULL;
ALTER TABLE "performance_settings" ADD COLUMN IF NOT EXISTS "allow_self_appraisal" boolean DEFAULT true NOT NULL;
ALTER TABLE "performance_settings" ADD COLUMN IF NOT EXISTS "require_hod_review" boolean DEFAULT true NOT NULL;
ALTER TABLE "performance_settings" ADD COLUMN IF NOT EXISTS "allow_goal_cascading" boolean DEFAULT true NOT NULL;
ALTER TABLE "performance_settings" ADD COLUMN IF NOT EXISTS "default_rating_scale_id" uuid;
ALTER TABLE "performance_settings" ADD COLUMN IF NOT EXISTS "enforce_100_percent_weight" boolean DEFAULT true NOT NULL;
ALTER TABLE "performance_settings" ADD COLUMN IF NOT EXISTS "min_passing_score" numeric(5, 2) DEFAULT '60.00';
ALTER TABLE "performance_settings" ADD COLUMN IF NOT EXISTS "pip_trigger_score" numeric(5, 2) DEFAULT '50.00';
ALTER TABLE "performance_settings" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "performance_settings" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "performance_template_sections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"template_id" uuid NOT NULL,
	"section_key" varchar(50) NOT NULL,
	"section_title" varchar(100) NOT NULL,
	"weight" numeric(5, 2) DEFAULT '25.00' NOT NULL,
	"sort_order" integer DEFAULT 1 NOT NULL,
	"description" text
);;

ALTER TABLE "performance_template_sections" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "performance_template_sections" ADD COLUMN IF NOT EXISTS "template_id" uuid;
ALTER TABLE "performance_template_sections" ADD COLUMN IF NOT EXISTS "section_key" varchar(50);
ALTER TABLE "performance_template_sections" ADD COLUMN IF NOT EXISTS "section_title" varchar(100);
ALTER TABLE "performance_template_sections" ADD COLUMN IF NOT EXISTS "weight" numeric(5, 2) DEFAULT '25.00' NOT NULL;
ALTER TABLE "performance_template_sections" ADD COLUMN IF NOT EXISTS "sort_order" integer DEFAULT 1 NOT NULL;
ALTER TABLE "performance_template_sections" ADD COLUMN IF NOT EXISTS "description" text;

CREATE TABLE IF NOT EXISTS "performance_templates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"template_code" varchar(50) NOT NULL,
	"template_name" varchar(150) NOT NULL,
	"description" text,
	"grade_id" uuid,
	"employee_category_id" uuid,
	"department_id" uuid,
	"rating_scale_id" uuid,
	"kra_weight" numeric(5, 2) DEFAULT '60.00' NOT NULL,
	"goals_weight" numeric(5, 2) DEFAULT '20.00' NOT NULL,
	"competencies_weight" numeric(5, 2) DEFAULT '20.00' NOT NULL,
	"attendance_weight" numeric(5, 2) DEFAULT '0.00',
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid
);;

ALTER TABLE "performance_templates" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "performance_templates" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "performance_templates" ADD COLUMN IF NOT EXISTS "template_code" varchar(50);
ALTER TABLE "performance_templates" ADD COLUMN IF NOT EXISTS "template_name" varchar(150);
ALTER TABLE "performance_templates" ADD COLUMN IF NOT EXISTS "description" text;
ALTER TABLE "performance_templates" ADD COLUMN IF NOT EXISTS "grade_id" uuid;
ALTER TABLE "performance_templates" ADD COLUMN IF NOT EXISTS "employee_category_id" uuid;
ALTER TABLE "performance_templates" ADD COLUMN IF NOT EXISTS "department_id" uuid;
ALTER TABLE "performance_templates" ADD COLUMN IF NOT EXISTS "rating_scale_id" uuid;
ALTER TABLE "performance_templates" ADD COLUMN IF NOT EXISTS "kra_weight" numeric(5, 2) DEFAULT '60.00' NOT NULL;
ALTER TABLE "performance_templates" ADD COLUMN IF NOT EXISTS "goals_weight" numeric(5, 2) DEFAULT '20.00' NOT NULL;
ALTER TABLE "performance_templates" ADD COLUMN IF NOT EXISTS "competencies_weight" numeric(5, 2) DEFAULT '20.00' NOT NULL;
ALTER TABLE "performance_templates" ADD COLUMN IF NOT EXISTS "attendance_weight" numeric(5, 2) DEFAULT '0.00';
ALTER TABLE "performance_templates" ADD COLUMN IF NOT EXISTS "is_active" boolean DEFAULT true NOT NULL;
ALTER TABLE "performance_templates" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "performance_templates" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "performance_templates" ADD COLUMN IF NOT EXISTS "created_by" uuid;

CREATE TABLE IF NOT EXISTS "permissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"module" varchar(50) NOT NULL,
	"permission_code" varchar(100) NOT NULL,
	"permission_name" varchar(150) NOT NULL,
	"description" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "permissions_permission_code_unique" UNIQUE("permission_code")
);;

ALTER TABLE "permissions" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "permissions" ADD COLUMN IF NOT EXISTS "module" varchar(50);
ALTER TABLE "permissions" ADD COLUMN IF NOT EXISTS "permission_code" varchar(100);
ALTER TABLE "permissions" ADD COLUMN IF NOT EXISTS "permission_name" varchar(150);
ALTER TABLE "permissions" ADD COLUMN IF NOT EXISTS "description" text;
ALTER TABLE "permissions" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "pessi_employee_monthly_contributions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"employee_id" uuid NOT NULL,
	"payroll_period_id" uuid,
	"month" integer NOT NULL,
	"year" integer NOT NULL,
	"contribution_base" numeric(15, 2) NOT NULL,
	"applicable_rate" numeric(5, 2) DEFAULT '0.00' NOT NULL,
	"contribution_amount" numeric(15, 2) DEFAULT '0.00' NOT NULL,
	"payment_status" varchar(30) DEFAULT 'UNPAID' NOT NULL,
	"payment_date" date,
	"payment_reference" varchar(100),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "pessi_employee_monthly_contributions" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "pessi_employee_monthly_contributions" ADD COLUMN IF NOT EXISTS "employee_id" uuid;
ALTER TABLE "pessi_employee_monthly_contributions" ADD COLUMN IF NOT EXISTS "payroll_period_id" uuid;
ALTER TABLE "pessi_employee_monthly_contributions" ADD COLUMN IF NOT EXISTS "month" integer;
ALTER TABLE "pessi_employee_monthly_contributions" ADD COLUMN IF NOT EXISTS "year" integer;
ALTER TABLE "pessi_employee_monthly_contributions" ADD COLUMN IF NOT EXISTS "contribution_base" numeric(15, 2);
ALTER TABLE "pessi_employee_monthly_contributions" ADD COLUMN IF NOT EXISTS "applicable_rate" numeric(5, 2) DEFAULT '0.00' NOT NULL;
ALTER TABLE "pessi_employee_monthly_contributions" ADD COLUMN IF NOT EXISTS "contribution_amount" numeric(15, 2) DEFAULT '0.00' NOT NULL;
ALTER TABLE "pessi_employee_monthly_contributions" ADD COLUMN IF NOT EXISTS "payment_status" varchar(30) DEFAULT 'UNPAID' NOT NULL;
ALTER TABLE "pessi_employee_monthly_contributions" ADD COLUMN IF NOT EXISTS "payment_date" date;
ALTER TABLE "pessi_employee_monthly_contributions" ADD COLUMN IF NOT EXISTS "payment_reference" varchar(100);
ALTER TABLE "pessi_employee_monthly_contributions" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "pessi_employer_monthly_contributions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"payroll_period_id" uuid,
	"employee_id" uuid NOT NULL,
	"month" integer NOT NULL,
	"year" integer NOT NULL,
	"contribution_base" numeric(15, 2) NOT NULL,
	"applicable_rate" numeric(5, 2) NOT NULL,
	"contribution_amount" numeric(15, 2) NOT NULL,
	"payment_status" varchar(30) DEFAULT 'UNPAID' NOT NULL,
	"payment_date" date,
	"payment_reference" varchar(100),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "pessi_employer_monthly_contributions" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "pessi_employer_monthly_contributions" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "pessi_employer_monthly_contributions" ADD COLUMN IF NOT EXISTS "payroll_period_id" uuid;
ALTER TABLE "pessi_employer_monthly_contributions" ADD COLUMN IF NOT EXISTS "employee_id" uuid;
ALTER TABLE "pessi_employer_monthly_contributions" ADD COLUMN IF NOT EXISTS "month" integer;
ALTER TABLE "pessi_employer_monthly_contributions" ADD COLUMN IF NOT EXISTS "year" integer;
ALTER TABLE "pessi_employer_monthly_contributions" ADD COLUMN IF NOT EXISTS "contribution_base" numeric(15, 2);
ALTER TABLE "pessi_employer_monthly_contributions" ADD COLUMN IF NOT EXISTS "applicable_rate" numeric(5, 2);
ALTER TABLE "pessi_employer_monthly_contributions" ADD COLUMN IF NOT EXISTS "contribution_amount" numeric(15, 2);
ALTER TABLE "pessi_employer_monthly_contributions" ADD COLUMN IF NOT EXISTS "payment_status" varchar(30) DEFAULT 'UNPAID' NOT NULL;
ALTER TABLE "pessi_employer_monthly_contributions" ADD COLUMN IF NOT EXISTS "payment_date" date;
ALTER TABLE "pessi_employer_monthly_contributions" ADD COLUMN IF NOT EXISTS "payment_reference" varchar(100);
ALTER TABLE "pessi_employer_monthly_contributions" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "pessi_rules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"rule_name" varchar(100) NOT NULL,
	"effective_from" date NOT NULL,
	"effective_to" date,
	"employer_rate_pct" numeric(5, 2) DEFAULT '6.00' NOT NULL,
	"wage_ceiling_amount" numeric(15, 2) DEFAULT '37000.00' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "pessi_rules" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "pessi_rules" ADD COLUMN IF NOT EXISTS "rule_name" varchar(100);
ALTER TABLE "pessi_rules" ADD COLUMN IF NOT EXISTS "effective_from" date;
ALTER TABLE "pessi_rules" ADD COLUMN IF NOT EXISTS "effective_to" date;
ALTER TABLE "pessi_rules" ADD COLUMN IF NOT EXISTS "employer_rate_pct" numeric(5, 2) DEFAULT '6.00' NOT NULL;
ALTER TABLE "pessi_rules" ADD COLUMN IF NOT EXISTS "wage_ceiling_amount" numeric(15, 2) DEFAULT '37000.00' NOT NULL;
ALTER TABLE "pessi_rules" ADD COLUMN IF NOT EXISTS "is_active" boolean DEFAULT true NOT NULL;
ALTER TABLE "pessi_rules" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "pip_milestones" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"pip_id" uuid NOT NULL,
	"milestone_title" varchar(200) NOT NULL,
	"due_date" date NOT NULL,
	"expected_outcome" text,
	"actual_outcome" text,
	"status" varchar(30) DEFAULT 'PENDING' NOT NULL,
	"review_remarks" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "pip_milestones" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "pip_milestones" ADD COLUMN IF NOT EXISTS "pip_id" uuid;
ALTER TABLE "pip_milestones" ADD COLUMN IF NOT EXISTS "milestone_title" varchar(200);
ALTER TABLE "pip_milestones" ADD COLUMN IF NOT EXISTS "due_date" date;
ALTER TABLE "pip_milestones" ADD COLUMN IF NOT EXISTS "expected_outcome" text;
ALTER TABLE "pip_milestones" ADD COLUMN IF NOT EXISTS "actual_outcome" text;
ALTER TABLE "pip_milestones" ADD COLUMN IF NOT EXISTS "status" varchar(30) DEFAULT 'PENDING' NOT NULL;
ALTER TABLE "pip_milestones" ADD COLUMN IF NOT EXISTS "review_remarks" text;
ALTER TABLE "pip_milestones" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "pip_milestones" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "pre_employment_checklists" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"application_id" uuid NOT NULL,
	"candidate_id" uuid NOT NULL,
	"check_type" varchar(50) NOT NULL,
	"item_name" varchar(150) NOT NULL,
	"is_mandatory" boolean DEFAULT true NOT NULL,
	"is_submitted" boolean DEFAULT false NOT NULL,
	"document_reference_url" text,
	"verification_status" varchar(30) DEFAULT 'PENDING' NOT NULL,
	"verified_by_user_id" uuid,
	"verified_date" date,
	"override_reason" text,
	"override_by_user_id" uuid,
	"remarks" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "pre_employment_checklists" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "pre_employment_checklists" ADD COLUMN IF NOT EXISTS "application_id" uuid;
ALTER TABLE "pre_employment_checklists" ADD COLUMN IF NOT EXISTS "candidate_id" uuid;
ALTER TABLE "pre_employment_checklists" ADD COLUMN IF NOT EXISTS "check_type" varchar(50);
ALTER TABLE "pre_employment_checklists" ADD COLUMN IF NOT EXISTS "item_name" varchar(150);
ALTER TABLE "pre_employment_checklists" ADD COLUMN IF NOT EXISTS "is_mandatory" boolean DEFAULT true NOT NULL;
ALTER TABLE "pre_employment_checklists" ADD COLUMN IF NOT EXISTS "is_submitted" boolean DEFAULT false NOT NULL;
ALTER TABLE "pre_employment_checklists" ADD COLUMN IF NOT EXISTS "document_reference_url" text;
ALTER TABLE "pre_employment_checklists" ADD COLUMN IF NOT EXISTS "verification_status" varchar(30) DEFAULT 'PENDING' NOT NULL;
ALTER TABLE "pre_employment_checklists" ADD COLUMN IF NOT EXISTS "verified_by_user_id" uuid;
ALTER TABLE "pre_employment_checklists" ADD COLUMN IF NOT EXISTS "verified_date" date;
ALTER TABLE "pre_employment_checklists" ADD COLUMN IF NOT EXISTS "override_reason" text;
ALTER TABLE "pre_employment_checklists" ADD COLUMN IF NOT EXISTS "override_by_user_id" uuid;
ALTER TABLE "pre_employment_checklists" ADD COLUMN IF NOT EXISTS "remarks" text;
ALTER TABLE "pre_employment_checklists" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "rating_scale_bands" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"rating_scale_id" uuid NOT NULL,
	"rating_level" numeric(4, 2) NOT NULL,
	"rating_label" varchar(100) NOT NULL,
	"min_score" numeric(5, 2) NOT NULL,
	"max_score" numeric(5, 2) NOT NULL,
	"description" text,
	"color_code" varchar(30) DEFAULT '#10B981',
	"sort_order" integer DEFAULT 1
);;

ALTER TABLE "rating_scale_bands" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "rating_scale_bands" ADD COLUMN IF NOT EXISTS "rating_scale_id" uuid;
ALTER TABLE "rating_scale_bands" ADD COLUMN IF NOT EXISTS "rating_level" numeric(4, 2);
ALTER TABLE "rating_scale_bands" ADD COLUMN IF NOT EXISTS "rating_label" varchar(100);
ALTER TABLE "rating_scale_bands" ADD COLUMN IF NOT EXISTS "min_score" numeric(5, 2);
ALTER TABLE "rating_scale_bands" ADD COLUMN IF NOT EXISTS "max_score" numeric(5, 2);
ALTER TABLE "rating_scale_bands" ADD COLUMN IF NOT EXISTS "description" text;
ALTER TABLE "rating_scale_bands" ADD COLUMN IF NOT EXISTS "color_code" varchar(30) DEFAULT '#10B981';
ALTER TABLE "rating_scale_bands" ADD COLUMN IF NOT EXISTS "sort_order" integer DEFAULT 1;

CREATE TABLE IF NOT EXISTS "rating_scales" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"scale_code" varchar(50) NOT NULL,
	"scale_name" varchar(100) NOT NULL,
	"scale_type" varchar(30) DEFAULT '5_POINT' NOT NULL,
	"description" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid
);;

ALTER TABLE "rating_scales" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "rating_scales" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "rating_scales" ADD COLUMN IF NOT EXISTS "scale_code" varchar(50);
ALTER TABLE "rating_scales" ADD COLUMN IF NOT EXISTS "scale_name" varchar(100);
ALTER TABLE "rating_scales" ADD COLUMN IF NOT EXISTS "scale_type" varchar(30) DEFAULT '5_POINT' NOT NULL;
ALTER TABLE "rating_scales" ADD COLUMN IF NOT EXISTS "description" text;
ALTER TABLE "rating_scales" ADD COLUMN IF NOT EXISTS "is_active" boolean DEFAULT true NOT NULL;
ALTER TABLE "rating_scales" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "rating_scales" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "rating_scales" ADD COLUMN IF NOT EXISTS "created_by" uuid;

CREATE TABLE IF NOT EXISTS "recruitment_agencies" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid,
	"agency_name" varchar(150) NOT NULL,
	"contact_person" varchar(100) NOT NULL,
	"phone" varchar(50) NOT NULL,
	"email" varchar(150) NOT NULL,
	"address" text,
	"commission_terms" text,
	"agreement_reference" varchar(100),
	"status" varchar(20) DEFAULT 'ACTIVE' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "recruitment_agencies" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "recruitment_agencies" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "recruitment_agencies" ADD COLUMN IF NOT EXISTS "agency_name" varchar(150);
ALTER TABLE "recruitment_agencies" ADD COLUMN IF NOT EXISTS "contact_person" varchar(100);
ALTER TABLE "recruitment_agencies" ADD COLUMN IF NOT EXISTS "phone" varchar(50);
ALTER TABLE "recruitment_agencies" ADD COLUMN IF NOT EXISTS "email" varchar(150);
ALTER TABLE "recruitment_agencies" ADD COLUMN IF NOT EXISTS "address" text;
ALTER TABLE "recruitment_agencies" ADD COLUMN IF NOT EXISTS "commission_terms" text;
ALTER TABLE "recruitment_agencies" ADD COLUMN IF NOT EXISTS "agreement_reference" varchar(100);
ALTER TABLE "recruitment_agencies" ADD COLUMN IF NOT EXISTS "status" varchar(20) DEFAULT 'ACTIVE' NOT NULL;
ALTER TABLE "recruitment_agencies" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "recruitment_agencies" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "reporting_hierarchies" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"reports_to_employee_id" uuid NOT NULL,
	"reporting_type" varchar(30) DEFAULT 'Direct' NOT NULL,
	"effective_from" date DEFAULT CURRENT_DATE NOT NULL,
	"effective_to" date,
	"status" varchar(20) DEFAULT 'ACTIVE' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_by" uuid
);;

ALTER TABLE "reporting_hierarchies" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "reporting_hierarchies" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "reporting_hierarchies" ADD COLUMN IF NOT EXISTS "employee_id" uuid;
ALTER TABLE "reporting_hierarchies" ADD COLUMN IF NOT EXISTS "reports_to_employee_id" uuid;
ALTER TABLE "reporting_hierarchies" ADD COLUMN IF NOT EXISTS "reporting_type" varchar(30) DEFAULT 'Direct' NOT NULL;
ALTER TABLE "reporting_hierarchies" ADD COLUMN IF NOT EXISTS "effective_from" date DEFAULT CURRENT_DATE NOT NULL;
ALTER TABLE "reporting_hierarchies" ADD COLUMN IF NOT EXISTS "effective_to" date;
ALTER TABLE "reporting_hierarchies" ADD COLUMN IF NOT EXISTS "status" varchar(20) DEFAULT 'ACTIVE' NOT NULL;
ALTER TABLE "reporting_hierarchies" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "reporting_hierarchies" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "reporting_hierarchies" ADD COLUMN IF NOT EXISTS "created_by" uuid;
ALTER TABLE "reporting_hierarchies" ADD COLUMN IF NOT EXISTS "updated_by" uuid;

CREATE TABLE IF NOT EXISTS "requisition_approvals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"requisition_id" uuid NOT NULL,
	"level_order" integer NOT NULL,
	"level_name" varchar(100) NOT NULL,
	"approver_user_id" uuid NOT NULL,
	"action" varchar(30) NOT NULL,
	"comments" text,
	"action_date" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "requisition_approvals" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "requisition_approvals" ADD COLUMN IF NOT EXISTS "requisition_id" uuid;
ALTER TABLE "requisition_approvals" ADD COLUMN IF NOT EXISTS "level_order" integer;
ALTER TABLE "requisition_approvals" ADD COLUMN IF NOT EXISTS "level_name" varchar(100);
ALTER TABLE "requisition_approvals" ADD COLUMN IF NOT EXISTS "approver_user_id" uuid;
ALTER TABLE "requisition_approvals" ADD COLUMN IF NOT EXISTS "action" varchar(30);
ALTER TABLE "requisition_approvals" ADD COLUMN IF NOT EXISTS "comments" text;
ALTER TABLE "requisition_approvals" ADD COLUMN IF NOT EXISTS "action_date" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "role_permissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"role_id" uuid NOT NULL,
	"permission_id" uuid NOT NULL,
	"assigned_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "role_permissions" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "role_permissions" ADD COLUMN IF NOT EXISTS "role_id" uuid;
ALTER TABLE "role_permissions" ADD COLUMN IF NOT EXISTS "permission_id" uuid;
ALTER TABLE "role_permissions" ADD COLUMN IF NOT EXISTS "assigned_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "roles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"role_code" varchar(50) NOT NULL,
	"role_name" varchar(100) NOT NULL,
	"description" text,
	"is_system_role" boolean DEFAULT false NOT NULL,
	"status" varchar(20) DEFAULT 'ACTIVE' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	CONSTRAINT "roles_role_code_unique" UNIQUE("role_code")
);;

ALTER TABLE "roles" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "roles" ADD COLUMN IF NOT EXISTS "role_code" varchar(50);
ALTER TABLE "roles" ADD COLUMN IF NOT EXISTS "role_name" varchar(100);
ALTER TABLE "roles" ADD COLUMN IF NOT EXISTS "description" text;
ALTER TABLE "roles" ADD COLUMN IF NOT EXISTS "is_system_role" boolean DEFAULT false NOT NULL;
ALTER TABLE "roles" ADD COLUMN IF NOT EXISTS "status" varchar(20) DEFAULT 'ACTIVE' NOT NULL;
ALTER TABLE "roles" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "roles" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "roles" ADD COLUMN IF NOT EXISTS "created_by" uuid;
ALTER TABLE "roles" ADD COLUMN IF NOT EXISTS "updated_by" uuid;

CREATE TABLE IF NOT EXISTS "salary_advances" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"advance_number" varchar(50),
	"employee_id" uuid,
	"company_id" uuid,
	"advance_amount" numeric,
	"recovery_month" varchar(20),
	"reason" text,
	"status" varchar(30) DEFAULT 'PENDING',
	"approved_by" uuid,
	"created_at" timestamp with time zone DEFAULT now()
);;

ALTER TABLE "salary_advances" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "salary_advances" ADD COLUMN IF NOT EXISTS "advance_number" varchar(50);
ALTER TABLE "salary_advances" ADD COLUMN IF NOT EXISTS "employee_id" uuid;
ALTER TABLE "salary_advances" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "salary_advances" ADD COLUMN IF NOT EXISTS "advance_amount" numeric;
ALTER TABLE "salary_advances" ADD COLUMN IF NOT EXISTS "recovery_month" varchar(20);
ALTER TABLE "salary_advances" ADD COLUMN IF NOT EXISTS "reason" text;
ALTER TABLE "salary_advances" ADD COLUMN IF NOT EXISTS "status" varchar(30) DEFAULT 'PENDING';
ALTER TABLE "salary_advances" ADD COLUMN IF NOT EXISTS "approved_by" uuid;
ALTER TABLE "salary_advances" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now();

CREATE TABLE IF NOT EXISTS "salary_components" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"component_code" varchar(50) NOT NULL,
	"component_name" varchar(150) NOT NULL,
	"component_type" varchar(30) NOT NULL,
	"calculation_method" varchar(30) DEFAULT 'FIXED' NOT NULL,
	"percentage_based_on" varchar(50) DEFAULT 'BASIC',
	"default_amount" numeric(15, 2) DEFAULT '0.00',
	"default_percentage" numeric(6, 2) DEFAULT '0.00',
	"formula_rule" text,
	"is_taxable" boolean DEFAULT true NOT NULL,
	"in_gross_salary" boolean DEFAULT true NOT NULL,
	"in_net_salary" boolean DEFAULT true NOT NULL,
	"in_ot_base" boolean DEFAULT false NOT NULL,
	"in_eobi_base" boolean DEFAULT false NOT NULL,
	"in_pessi_base" boolean DEFAULT false NOT NULL,
	"is_proratable" boolean DEFAULT true NOT NULL,
	"effective_from" date,
	"effective_to" date,
	"status" varchar(20) DEFAULT 'ACTIVE' NOT NULL,
	"remarks" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "salary_components" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "salary_components" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "salary_components" ADD COLUMN IF NOT EXISTS "component_code" varchar(50);
ALTER TABLE "salary_components" ADD COLUMN IF NOT EXISTS "component_name" varchar(150);
ALTER TABLE "salary_components" ADD COLUMN IF NOT EXISTS "component_type" varchar(30);
ALTER TABLE "salary_components" ADD COLUMN IF NOT EXISTS "calculation_method" varchar(30) DEFAULT 'FIXED' NOT NULL;
ALTER TABLE "salary_components" ADD COLUMN IF NOT EXISTS "percentage_based_on" varchar(50) DEFAULT 'BASIC';
ALTER TABLE "salary_components" ADD COLUMN IF NOT EXISTS "default_amount" numeric(15, 2) DEFAULT '0.00';
ALTER TABLE "salary_components" ADD COLUMN IF NOT EXISTS "default_percentage" numeric(6, 2) DEFAULT '0.00';
ALTER TABLE "salary_components" ADD COLUMN IF NOT EXISTS "formula_rule" text;
ALTER TABLE "salary_components" ADD COLUMN IF NOT EXISTS "is_taxable" boolean DEFAULT true NOT NULL;
ALTER TABLE "salary_components" ADD COLUMN IF NOT EXISTS "in_gross_salary" boolean DEFAULT true NOT NULL;
ALTER TABLE "salary_components" ADD COLUMN IF NOT EXISTS "in_net_salary" boolean DEFAULT true NOT NULL;
ALTER TABLE "salary_components" ADD COLUMN IF NOT EXISTS "in_ot_base" boolean DEFAULT false NOT NULL;
ALTER TABLE "salary_components" ADD COLUMN IF NOT EXISTS "in_eobi_base" boolean DEFAULT false NOT NULL;
ALTER TABLE "salary_components" ADD COLUMN IF NOT EXISTS "in_pessi_base" boolean DEFAULT false NOT NULL;
ALTER TABLE "salary_components" ADD COLUMN IF NOT EXISTS "is_proratable" boolean DEFAULT true NOT NULL;
ALTER TABLE "salary_components" ADD COLUMN IF NOT EXISTS "effective_from" date;
ALTER TABLE "salary_components" ADD COLUMN IF NOT EXISTS "effective_to" date;
ALTER TABLE "salary_components" ADD COLUMN IF NOT EXISTS "status" varchar(20) DEFAULT 'ACTIVE' NOT NULL;
ALTER TABLE "salary_components" ADD COLUMN IF NOT EXISTS "remarks" text;
ALTER TABLE "salary_components" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "salary_components" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "salary_revisions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"revision_number" varchar(50) NOT NULL,
	"employee_id" uuid NOT NULL,
	"company_id" uuid NOT NULL,
	"previous_basic" numeric(15, 2) NOT NULL,
	"new_basic" numeric(15, 2) NOT NULL,
	"previous_gross" numeric(15, 2) NOT NULL,
	"new_gross" numeric(15, 2) NOT NULL,
	"previous_structure_id" uuid,
	"new_structure_id" uuid,
	"effective_date" date NOT NULL,
	"revision_type" varchar(50) NOT NULL,
	"reason" text NOT NULL,
	"recommended_by" uuid,
	"approved_by" uuid,
	"approval_date" timestamp with time zone,
	"status" varchar(30) DEFAULT 'PENDING' NOT NULL,
	"supporting_document_url" text,
	"remarks" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "salary_revisions" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "salary_revisions" ADD COLUMN IF NOT EXISTS "revision_number" varchar(50);
ALTER TABLE "salary_revisions" ADD COLUMN IF NOT EXISTS "employee_id" uuid;
ALTER TABLE "salary_revisions" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "salary_revisions" ADD COLUMN IF NOT EXISTS "previous_basic" numeric(15, 2);
ALTER TABLE "salary_revisions" ADD COLUMN IF NOT EXISTS "new_basic" numeric(15, 2);
ALTER TABLE "salary_revisions" ADD COLUMN IF NOT EXISTS "previous_gross" numeric(15, 2);
ALTER TABLE "salary_revisions" ADD COLUMN IF NOT EXISTS "new_gross" numeric(15, 2);
ALTER TABLE "salary_revisions" ADD COLUMN IF NOT EXISTS "previous_structure_id" uuid;
ALTER TABLE "salary_revisions" ADD COLUMN IF NOT EXISTS "new_structure_id" uuid;
ALTER TABLE "salary_revisions" ADD COLUMN IF NOT EXISTS "effective_date" date;
ALTER TABLE "salary_revisions" ADD COLUMN IF NOT EXISTS "revision_type" varchar(50);
ALTER TABLE "salary_revisions" ADD COLUMN IF NOT EXISTS "reason" text;
ALTER TABLE "salary_revisions" ADD COLUMN IF NOT EXISTS "recommended_by" uuid;
ALTER TABLE "salary_revisions" ADD COLUMN IF NOT EXISTS "approved_by" uuid;
ALTER TABLE "salary_revisions" ADD COLUMN IF NOT EXISTS "approval_date" timestamp with time zone;
ALTER TABLE "salary_revisions" ADD COLUMN IF NOT EXISTS "status" varchar(30) DEFAULT 'PENDING' NOT NULL;
ALTER TABLE "salary_revisions" ADD COLUMN IF NOT EXISTS "supporting_document_url" text;
ALTER TABLE "salary_revisions" ADD COLUMN IF NOT EXISTS "remarks" text;
ALTER TABLE "salary_revisions" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "salary_revisions" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "salary_slips" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slip_number" varchar(50) NOT NULL,
	"payroll_period_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"company_id" uuid NOT NULL,
	"issue_date" date NOT NULL,
	"gross_earnings" numeric(15, 2) NOT NULL,
	"total_deductions" numeric(15, 2) NOT NULL,
	"net_salary" numeric(15, 2) NOT NULL,
	"is_published" boolean DEFAULT false NOT NULL,
	"published_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "salary_slips" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "salary_slips" ADD COLUMN IF NOT EXISTS "slip_number" varchar(50);
ALTER TABLE "salary_slips" ADD COLUMN IF NOT EXISTS "payroll_period_id" uuid;
ALTER TABLE "salary_slips" ADD COLUMN IF NOT EXISTS "employee_id" uuid;
ALTER TABLE "salary_slips" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "salary_slips" ADD COLUMN IF NOT EXISTS "issue_date" date;
ALTER TABLE "salary_slips" ADD COLUMN IF NOT EXISTS "gross_earnings" numeric(15, 2);
ALTER TABLE "salary_slips" ADD COLUMN IF NOT EXISTS "total_deductions" numeric(15, 2);
ALTER TABLE "salary_slips" ADD COLUMN IF NOT EXISTS "net_salary" numeric(15, 2);
ALTER TABLE "salary_slips" ADD COLUMN IF NOT EXISTS "is_published" boolean DEFAULT false NOT NULL;
ALTER TABLE "salary_slips" ADD COLUMN IF NOT EXISTS "published_at" timestamp with time zone;
ALTER TABLE "salary_slips" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "salary_structure_components" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"salary_structure_id" uuid NOT NULL,
	"component_id" uuid NOT NULL,
	"calculation_type" varchar(30) DEFAULT 'FIXED' NOT NULL,
	"default_value" numeric(15, 2) DEFAULT '0.00' NOT NULL,
	"is_mandatory" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "salary_structure_components" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "salary_structure_components" ADD COLUMN IF NOT EXISTS "salary_structure_id" uuid;
ALTER TABLE "salary_structure_components" ADD COLUMN IF NOT EXISTS "component_id" uuid;
ALTER TABLE "salary_structure_components" ADD COLUMN IF NOT EXISTS "calculation_type" varchar(30) DEFAULT 'FIXED' NOT NULL;
ALTER TABLE "salary_structure_components" ADD COLUMN IF NOT EXISTS "default_value" numeric(15, 2) DEFAULT '0.00' NOT NULL;
ALTER TABLE "salary_structure_components" ADD COLUMN IF NOT EXISTS "is_mandatory" boolean DEFAULT true NOT NULL;
ALTER TABLE "salary_structure_components" ADD COLUMN IF NOT EXISTS "sort_order" integer DEFAULT 1 NOT NULL;
ALTER TABLE "salary_structure_components" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "salary_structures" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"structure_code" varchar(50) NOT NULL,
	"structure_name" varchar(150) NOT NULL,
	"description" text,
	"grade_id" uuid,
	"status" varchar(20) DEFAULT 'ACTIVE' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "salary_structures" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "salary_structures" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "salary_structures" ADD COLUMN IF NOT EXISTS "structure_code" varchar(50);
ALTER TABLE "salary_structures" ADD COLUMN IF NOT EXISTS "structure_name" varchar(150);
ALTER TABLE "salary_structures" ADD COLUMN IF NOT EXISTS "description" text;
ALTER TABLE "salary_structures" ADD COLUMN IF NOT EXISTS "grade_id" uuid;
ALTER TABLE "salary_structures" ADD COLUMN IF NOT EXISTS "status" varchar(20) DEFAULT 'ACTIVE' NOT NULL;
ALTER TABLE "salary_structures" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "salary_structures" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "sections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"department_id" uuid NOT NULL,
	"location_id" uuid,
	"section_code" varchar(20) NOT NULL,
	"section_name" varchar(150) NOT NULL,
	"section_head_employee_id" uuid,
	"status" varchar(20) DEFAULT 'ACTIVE' NOT NULL,
	"effective_from" date DEFAULT CURRENT_DATE NOT NULL,
	"effective_to" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_by" uuid
);;

ALTER TABLE "sections" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "sections" ADD COLUMN IF NOT EXISTS "department_id" uuid;
ALTER TABLE "sections" ADD COLUMN IF NOT EXISTS "location_id" uuid;
ALTER TABLE "sections" ADD COLUMN IF NOT EXISTS "section_code" varchar(20);
ALTER TABLE "sections" ADD COLUMN IF NOT EXISTS "section_name" varchar(150);
ALTER TABLE "sections" ADD COLUMN IF NOT EXISTS "section_head_employee_id" uuid;
ALTER TABLE "sections" ADD COLUMN IF NOT EXISTS "status" varchar(20) DEFAULT 'ACTIVE' NOT NULL;
ALTER TABLE "sections" ADD COLUMN IF NOT EXISTS "effective_from" date DEFAULT CURRENT_DATE NOT NULL;
ALTER TABLE "sections" ADD COLUMN IF NOT EXISTS "effective_to" date;
ALTER TABLE "sections" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "sections" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "sections" ADD COLUMN IF NOT EXISTS "created_by" uuid;
ALTER TABLE "sections" ADD COLUMN IF NOT EXISTS "updated_by" uuid;

CREATE TABLE IF NOT EXISTS "shift_rosters" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"roster_date" date NOT NULL,
	"shift_id" uuid,
	"is_weekly_off" boolean DEFAULT false NOT NULL,
	"is_holiday" boolean DEFAULT false NOT NULL,
	"status" varchar(20) DEFAULT 'APPROVED' NOT NULL,
	"remarks" text,
	"created_by" uuid,
	"approved_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "shift_rosters" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "shift_rosters" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "shift_rosters" ADD COLUMN IF NOT EXISTS "employee_id" uuid;
ALTER TABLE "shift_rosters" ADD COLUMN IF NOT EXISTS "roster_date" date;
ALTER TABLE "shift_rosters" ADD COLUMN IF NOT EXISTS "shift_id" uuid;
ALTER TABLE "shift_rosters" ADD COLUMN IF NOT EXISTS "is_weekly_off" boolean DEFAULT false NOT NULL;
ALTER TABLE "shift_rosters" ADD COLUMN IF NOT EXISTS "is_holiday" boolean DEFAULT false NOT NULL;
ALTER TABLE "shift_rosters" ADD COLUMN IF NOT EXISTS "status" varchar(20) DEFAULT 'APPROVED' NOT NULL;
ALTER TABLE "shift_rosters" ADD COLUMN IF NOT EXISTS "remarks" text;
ALTER TABLE "shift_rosters" ADD COLUMN IF NOT EXISTS "created_by" uuid;
ALTER TABLE "shift_rosters" ADD COLUMN IF NOT EXISTS "approved_by" uuid;
ALTER TABLE "shift_rosters" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "shift_rosters" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "shifts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"location_id" uuid,
	"shift_code" varchar(20) NOT NULL,
	"shift_name" varchar(100) NOT NULL,
	"start_time" varchar(10) NOT NULL,
	"end_time" varchar(10) NOT NULL,
	"break_minutes" integer DEFAULT 60 NOT NULL,
	"working_minutes" integer DEFAULT 480 NOT NULL,
	"grace_minutes" integer DEFAULT 15 NOT NULL,
	"is_overnight" boolean DEFAULT false NOT NULL,
	"late_rule" text DEFAULT '{"threshold_minutes": 15, "deduction_type": "None"}' NOT NULL,
	"early_departure_rule" text DEFAULT '{"threshold_minutes": 15, "deduction_type": "None"}' NOT NULL,
	"overtime_rule" text DEFAULT '{"min_minutes": 60, "rate_multiplier": 1.5}' NOT NULL,
	"status" varchar(20) DEFAULT 'ACTIVE' NOT NULL,
	"effective_from" date DEFAULT CURRENT_DATE NOT NULL,
	"effective_to" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_by" uuid
);;

ALTER TABLE "shifts" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "shifts" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "shifts" ADD COLUMN IF NOT EXISTS "location_id" uuid;
ALTER TABLE "shifts" ADD COLUMN IF NOT EXISTS "shift_code" varchar(20);
ALTER TABLE "shifts" ADD COLUMN IF NOT EXISTS "shift_name" varchar(100);
ALTER TABLE "shifts" ADD COLUMN IF NOT EXISTS "start_time" varchar(10);
ALTER TABLE "shifts" ADD COLUMN IF NOT EXISTS "end_time" varchar(10);
ALTER TABLE "shifts" ADD COLUMN IF NOT EXISTS "break_minutes" integer DEFAULT 60 NOT NULL;
ALTER TABLE "shifts" ADD COLUMN IF NOT EXISTS "working_minutes" integer DEFAULT 480 NOT NULL;
ALTER TABLE "shifts" ADD COLUMN IF NOT EXISTS "grace_minutes" integer DEFAULT 15 NOT NULL;
ALTER TABLE "shifts" ADD COLUMN IF NOT EXISTS "is_overnight" boolean DEFAULT false NOT NULL;
ALTER TABLE "shifts" ADD COLUMN IF NOT EXISTS "late_rule" text DEFAULT '{"threshold_minutes": 15, "deduction_type": "None"}' NOT NULL;
ALTER TABLE "shifts" ADD COLUMN IF NOT EXISTS "early_departure_rule" text DEFAULT '{"threshold_minutes": 15, "deduction_type": "None"}' NOT NULL;
ALTER TABLE "shifts" ADD COLUMN IF NOT EXISTS "overtime_rule" text DEFAULT '{"min_minutes": 60, "rate_multiplier": 1.5}' NOT NULL;
ALTER TABLE "shifts" ADD COLUMN IF NOT EXISTS "status" varchar(20) DEFAULT 'ACTIVE' NOT NULL;
ALTER TABLE "shifts" ADD COLUMN IF NOT EXISTS "effective_from" date DEFAULT CURRENT_DATE NOT NULL;
ALTER TABLE "shifts" ADD COLUMN IF NOT EXISTS "effective_to" date;
ALTER TABLE "shifts" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "shifts" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "shifts" ADD COLUMN IF NOT EXISTS "created_by" uuid;
ALTER TABLE "shifts" ADD COLUMN IF NOT EXISTS "updated_by" uuid;
ALTER TABLE "shifts" ADD COLUMN IF NOT EXISTS "saturday_pattern" varchar(20) DEFAULT 'NONE';

CREATE TABLE IF NOT EXISTS "skills_master" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"skill_code" varchar(50) NOT NULL,
	"skill_name" varchar(150) NOT NULL,
	"category" varchar(50) DEFAULT 'TECHNICAL' NOT NULL,
	"description" text,
	"status" varchar(20) DEFAULT 'ACTIVE' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid
);;

ALTER TABLE "skills_master" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "skills_master" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "skills_master" ADD COLUMN IF NOT EXISTS "skill_code" varchar(50);
ALTER TABLE "skills_master" ADD COLUMN IF NOT EXISTS "skill_name" varchar(150);
ALTER TABLE "skills_master" ADD COLUMN IF NOT EXISTS "category" varchar(50) DEFAULT 'TECHNICAL' NOT NULL;
ALTER TABLE "skills_master" ADD COLUMN IF NOT EXISTS "description" text;
ALTER TABLE "skills_master" ADD COLUMN IF NOT EXISTS "status" varchar(20) DEFAULT 'ACTIVE' NOT NULL;
ALTER TABLE "skills_master" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "skills_master" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "skills_master" ADD COLUMN IF NOT EXISTS "created_by" uuid;

CREATE TABLE IF NOT EXISTS "succession_candidates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"critical_position_id" uuid NOT NULL,
	"candidate_employee_id" uuid NOT NULL,
	"readiness_level" varchar(50) DEFAULT 'READY_1_YEAR' NOT NULL,
	"readiness_target_date" date,
	"strengths" text,
	"competency_gaps" text,
	"development_plan" text,
	"idp_id" uuid,
	"risk_level" varchar(20) DEFAULT 'LOW' NOT NULL,
	"emergency_successor" boolean DEFAULT false NOT NULL,
	"status" varchar(20) DEFAULT 'ACTIVE' NOT NULL,
	"hr_remarks" text,
	"assessed_by" uuid,
	"assessed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "succession_candidates" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "succession_candidates" ADD COLUMN IF NOT EXISTS "critical_position_id" uuid;
ALTER TABLE "succession_candidates" ADD COLUMN IF NOT EXISTS "candidate_employee_id" uuid;
ALTER TABLE "succession_candidates" ADD COLUMN IF NOT EXISTS "readiness_level" varchar(50) DEFAULT 'READY_1_YEAR' NOT NULL;
ALTER TABLE "succession_candidates" ADD COLUMN IF NOT EXISTS "readiness_target_date" date;
ALTER TABLE "succession_candidates" ADD COLUMN IF NOT EXISTS "strengths" text;
ALTER TABLE "succession_candidates" ADD COLUMN IF NOT EXISTS "competency_gaps" text;
ALTER TABLE "succession_candidates" ADD COLUMN IF NOT EXISTS "development_plan" text;
ALTER TABLE "succession_candidates" ADD COLUMN IF NOT EXISTS "idp_id" uuid;
ALTER TABLE "succession_candidates" ADD COLUMN IF NOT EXISTS "risk_level" varchar(20) DEFAULT 'LOW' NOT NULL;
ALTER TABLE "succession_candidates" ADD COLUMN IF NOT EXISTS "emergency_successor" boolean DEFAULT false NOT NULL;
ALTER TABLE "succession_candidates" ADD COLUMN IF NOT EXISTS "status" varchar(20) DEFAULT 'ACTIVE' NOT NULL;
ALTER TABLE "succession_candidates" ADD COLUMN IF NOT EXISTS "hr_remarks" text;
ALTER TABLE "succession_candidates" ADD COLUMN IF NOT EXISTS "assessed_by" uuid;
ALTER TABLE "succession_candidates" ADD COLUMN IF NOT EXISTS "assessed_at" timestamp with time zone;
ALTER TABLE "succession_candidates" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "succession_candidates" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "succession_critical_positions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"position_id" uuid NOT NULL,
	"location_id" uuid,
	"department_id" uuid,
	"criticality_level" varchar(30) DEFAULT 'HIGH' NOT NULL,
	"business_impact" varchar(30) DEFAULT 'SEVERE' NOT NULL,
	"vacancy_risk" varchar(30) DEFAULT 'MEDIUM' NOT NULL,
	"replacement_difficulty" varchar(30) DEFAULT 'DIFFICULT' NOT NULL,
	"required_experience_years" integer DEFAULT 5,
	"key_competencies" text,
	"impact_description" text,
	"status" varchar(20) DEFAULT 'ACTIVE' NOT NULL,
	"review_date" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid
);;

ALTER TABLE "succession_critical_positions" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "succession_critical_positions" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "succession_critical_positions" ADD COLUMN IF NOT EXISTS "position_id" uuid;
ALTER TABLE "succession_critical_positions" ADD COLUMN IF NOT EXISTS "location_id" uuid;
ALTER TABLE "succession_critical_positions" ADD COLUMN IF NOT EXISTS "department_id" uuid;
ALTER TABLE "succession_critical_positions" ADD COLUMN IF NOT EXISTS "criticality_level" varchar(30) DEFAULT 'HIGH' NOT NULL;
ALTER TABLE "succession_critical_positions" ADD COLUMN IF NOT EXISTS "business_impact" varchar(30) DEFAULT 'SEVERE' NOT NULL;
ALTER TABLE "succession_critical_positions" ADD COLUMN IF NOT EXISTS "vacancy_risk" varchar(30) DEFAULT 'MEDIUM' NOT NULL;
ALTER TABLE "succession_critical_positions" ADD COLUMN IF NOT EXISTS "replacement_difficulty" varchar(30) DEFAULT 'DIFFICULT' NOT NULL;
ALTER TABLE "succession_critical_positions" ADD COLUMN IF NOT EXISTS "required_experience_years" integer DEFAULT 5;
ALTER TABLE "succession_critical_positions" ADD COLUMN IF NOT EXISTS "key_competencies" text;
ALTER TABLE "succession_critical_positions" ADD COLUMN IF NOT EXISTS "impact_description" text;
ALTER TABLE "succession_critical_positions" ADD COLUMN IF NOT EXISTS "status" varchar(20) DEFAULT 'ACTIVE' NOT NULL;
ALTER TABLE "succession_critical_positions" ADD COLUMN IF NOT EXISTS "review_date" date;
ALTER TABLE "succession_critical_positions" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "succession_critical_positions" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "succession_critical_positions" ADD COLUMN IF NOT EXISTS "created_by" uuid;

CREATE TABLE IF NOT EXISTS "system_settings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid,
	"setting_category" varchar(50) NOT NULL,
	"setting_key" varchar(100) NOT NULL,
	"setting_value" text NOT NULL,
	"data_type" varchar(20) DEFAULT 'STRING' NOT NULL,
	"description" text,
	"is_read_only" boolean DEFAULT false NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid
);;

ALTER TABLE "system_settings" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "system_settings" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "system_settings" ADD COLUMN IF NOT EXISTS "setting_category" varchar(50);
ALTER TABLE "system_settings" ADD COLUMN IF NOT EXISTS "setting_key" varchar(100);
ALTER TABLE "system_settings" ADD COLUMN IF NOT EXISTS "setting_value" text;
ALTER TABLE "system_settings" ADD COLUMN IF NOT EXISTS "data_type" varchar(20) DEFAULT 'STRING' NOT NULL;
ALTER TABLE "system_settings" ADD COLUMN IF NOT EXISTS "description" text;
ALTER TABLE "system_settings" ADD COLUMN IF NOT EXISTS "is_read_only" boolean DEFAULT false NOT NULL;
ALTER TABLE "system_settings" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "system_settings" ADD COLUMN IF NOT EXISTS "updated_by" uuid;

CREATE TABLE IF NOT EXISTS "training_attendance" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"attendance_date" date NOT NULL,
	"check_in_time" varchar(10),
	"check_out_time" varchar(10),
	"attendance_status" varchar(30) DEFAULT 'PRESENT' NOT NULL,
	"attendance_percentage" numeric(5, 2) DEFAULT '100.00' NOT NULL,
	"remarks" text,
	"verified_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "training_attendance" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "training_attendance" ADD COLUMN IF NOT EXISTS "session_id" uuid;
ALTER TABLE "training_attendance" ADD COLUMN IF NOT EXISTS "employee_id" uuid;
ALTER TABLE "training_attendance" ADD COLUMN IF NOT EXISTS "attendance_date" date;
ALTER TABLE "training_attendance" ADD COLUMN IF NOT EXISTS "check_in_time" varchar(10);
ALTER TABLE "training_attendance" ADD COLUMN IF NOT EXISTS "check_out_time" varchar(10);
ALTER TABLE "training_attendance" ADD COLUMN IF NOT EXISTS "attendance_status" varchar(30) DEFAULT 'PRESENT' NOT NULL;
ALTER TABLE "training_attendance" ADD COLUMN IF NOT EXISTS "attendance_percentage" numeric(5, 2) DEFAULT '100.00' NOT NULL;
ALTER TABLE "training_attendance" ADD COLUMN IF NOT EXISTS "remarks" text;
ALTER TABLE "training_attendance" ADD COLUMN IF NOT EXISTS "verified_by" uuid;
ALTER TABLE "training_attendance" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "training_certifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"program_id" uuid,
	"session_id" uuid,
	"certificate_number" varchar(100) NOT NULL,
	"certificate_name" varchar(200) NOT NULL,
	"issuing_organization" varchar(150) NOT NULL,
	"issue_date" date NOT NULL,
	"expiry_date" date,
	"document_url" text,
	"status" varchar(20) DEFAULT 'ACTIVE' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid
);;

ALTER TABLE "training_certifications" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "training_certifications" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "training_certifications" ADD COLUMN IF NOT EXISTS "employee_id" uuid;
ALTER TABLE "training_certifications" ADD COLUMN IF NOT EXISTS "program_id" uuid;
ALTER TABLE "training_certifications" ADD COLUMN IF NOT EXISTS "session_id" uuid;
ALTER TABLE "training_certifications" ADD COLUMN IF NOT EXISTS "certificate_number" varchar(100);
ALTER TABLE "training_certifications" ADD COLUMN IF NOT EXISTS "certificate_name" varchar(200);
ALTER TABLE "training_certifications" ADD COLUMN IF NOT EXISTS "issuing_organization" varchar(150);
ALTER TABLE "training_certifications" ADD COLUMN IF NOT EXISTS "issue_date" date;
ALTER TABLE "training_certifications" ADD COLUMN IF NOT EXISTS "expiry_date" date;
ALTER TABLE "training_certifications" ADD COLUMN IF NOT EXISTS "document_url" text;
ALTER TABLE "training_certifications" ADD COLUMN IF NOT EXISTS "status" varchar(20) DEFAULT 'ACTIVE' NOT NULL;
ALTER TABLE "training_certifications" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "training_certifications" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "training_certifications" ADD COLUMN IF NOT EXISTS "created_by" uuid;

CREATE TABLE IF NOT EXISTS "training_costs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"cost_category" varchar(50) NOT NULL,
	"amount" numeric(14, 2) NOT NULL,
	"currency" varchar(10) DEFAULT 'PKR' NOT NULL,
	"vendor" varchar(150),
	"invoice_reference" varchar(100),
	"expense_date" date DEFAULT CURRENT_DATE NOT NULL,
	"approved_amount" numeric(14, 2),
	"actual_amount" numeric(14, 2),
	"remarks" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid
);;

ALTER TABLE "training_costs" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "training_costs" ADD COLUMN IF NOT EXISTS "session_id" uuid;
ALTER TABLE "training_costs" ADD COLUMN IF NOT EXISTS "cost_category" varchar(50);
ALTER TABLE "training_costs" ADD COLUMN IF NOT EXISTS "amount" numeric(14, 2);
ALTER TABLE "training_costs" ADD COLUMN IF NOT EXISTS "currency" varchar(10) DEFAULT 'PKR' NOT NULL;
ALTER TABLE "training_costs" ADD COLUMN IF NOT EXISTS "vendor" varchar(150);
ALTER TABLE "training_costs" ADD COLUMN IF NOT EXISTS "invoice_reference" varchar(100);
ALTER TABLE "training_costs" ADD COLUMN IF NOT EXISTS "expense_date" date DEFAULT CURRENT_DATE NOT NULL;
ALTER TABLE "training_costs" ADD COLUMN IF NOT EXISTS "approved_amount" numeric(14, 2);
ALTER TABLE "training_costs" ADD COLUMN IF NOT EXISTS "actual_amount" numeric(14, 2);
ALTER TABLE "training_costs" ADD COLUMN IF NOT EXISTS "remarks" text;
ALTER TABLE "training_costs" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "training_costs" ADD COLUMN IF NOT EXISTS "created_by" uuid;

CREATE TABLE IF NOT EXISTS "training_evaluations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"evaluator_type" varchar(30) DEFAULT 'PARTICIPANT' NOT NULL,
	"content_rating" numeric(3, 1) DEFAULT '4.0' NOT NULL,
	"trainer_rating" numeric(3, 1) DEFAULT '4.0' NOT NULL,
	"logistics_rating" numeric(3, 1) DEFAULT '4.0' NOT NULL,
	"overall_satisfaction" numeric(3, 1) DEFAULT '4.0' NOT NULL,
	"learning_gained_score" numeric(3, 1) DEFAULT '4.0' NOT NULL,
	"recommendation_score" numeric(3, 1) DEFAULT '4.0' NOT NULL,
	"key_takeaways" text,
	"comments" text,
	"feedback_date" date DEFAULT CURRENT_DATE NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "training_evaluations" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "training_evaluations" ADD COLUMN IF NOT EXISTS "session_id" uuid;
ALTER TABLE "training_evaluations" ADD COLUMN IF NOT EXISTS "employee_id" uuid;
ALTER TABLE "training_evaluations" ADD COLUMN IF NOT EXISTS "evaluator_type" varchar(30) DEFAULT 'PARTICIPANT' NOT NULL;
ALTER TABLE "training_evaluations" ADD COLUMN IF NOT EXISTS "content_rating" numeric(3, 1) DEFAULT '4.0' NOT NULL;
ALTER TABLE "training_evaluations" ADD COLUMN IF NOT EXISTS "trainer_rating" numeric(3, 1) DEFAULT '4.0' NOT NULL;
ALTER TABLE "training_evaluations" ADD COLUMN IF NOT EXISTS "logistics_rating" numeric(3, 1) DEFAULT '4.0' NOT NULL;
ALTER TABLE "training_evaluations" ADD COLUMN IF NOT EXISTS "overall_satisfaction" numeric(3, 1) DEFAULT '4.0' NOT NULL;
ALTER TABLE "training_evaluations" ADD COLUMN IF NOT EXISTS "learning_gained_score" numeric(3, 1) DEFAULT '4.0' NOT NULL;
ALTER TABLE "training_evaluations" ADD COLUMN IF NOT EXISTS "recommendation_score" numeric(3, 1) DEFAULT '4.0' NOT NULL;
ALTER TABLE "training_evaluations" ADD COLUMN IF NOT EXISTS "key_takeaways" text;
ALTER TABLE "training_evaluations" ADD COLUMN IF NOT EXISTS "comments" text;
ALTER TABLE "training_evaluations" ADD COLUMN IF NOT EXISTS "feedback_date" date DEFAULT CURRENT_DATE NOT NULL;
ALTER TABLE "training_evaluations" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "training_needs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"department_id" uuid,
	"position_id" uuid,
	"grade_id" uuid,
	"competency_id" uuid,
	"skill_name" varchar(150) NOT NULL,
	"current_proficiency" integer DEFAULT 1 NOT NULL,
	"required_proficiency" integer DEFAULT 3 NOT NULL,
	"gap_identified" integer DEFAULT 2 NOT NULL,
	"training_objective" text,
	"source" varchar(50) DEFAULT 'SUPERVISOR_RECOMMENDATION' NOT NULL,
	"priority" varchar(20) DEFAULT 'MEDIUM' NOT NULL,
	"recommended_program_id" uuid,
	"proposed_date" date,
	"recommended_by" uuid,
	"status" varchar(30) DEFAULT 'IDENTIFIED' NOT NULL,
	"remarks" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid
);;

ALTER TABLE "training_needs" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "training_needs" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "training_needs" ADD COLUMN IF NOT EXISTS "employee_id" uuid;
ALTER TABLE "training_needs" ADD COLUMN IF NOT EXISTS "department_id" uuid;
ALTER TABLE "training_needs" ADD COLUMN IF NOT EXISTS "position_id" uuid;
ALTER TABLE "training_needs" ADD COLUMN IF NOT EXISTS "grade_id" uuid;
ALTER TABLE "training_needs" ADD COLUMN IF NOT EXISTS "competency_id" uuid;
ALTER TABLE "training_needs" ADD COLUMN IF NOT EXISTS "skill_name" varchar(150);
ALTER TABLE "training_needs" ADD COLUMN IF NOT EXISTS "current_proficiency" integer DEFAULT 1 NOT NULL;
ALTER TABLE "training_needs" ADD COLUMN IF NOT EXISTS "required_proficiency" integer DEFAULT 3 NOT NULL;
ALTER TABLE "training_needs" ADD COLUMN IF NOT EXISTS "gap_identified" integer DEFAULT 2 NOT NULL;
ALTER TABLE "training_needs" ADD COLUMN IF NOT EXISTS "training_objective" text;
ALTER TABLE "training_needs" ADD COLUMN IF NOT EXISTS "source" varchar(50) DEFAULT 'SUPERVISOR_RECOMMENDATION' NOT NULL;
ALTER TABLE "training_needs" ADD COLUMN IF NOT EXISTS "priority" varchar(20) DEFAULT 'MEDIUM' NOT NULL;
ALTER TABLE "training_needs" ADD COLUMN IF NOT EXISTS "recommended_program_id" uuid;
ALTER TABLE "training_needs" ADD COLUMN IF NOT EXISTS "proposed_date" date;
ALTER TABLE "training_needs" ADD COLUMN IF NOT EXISTS "recommended_by" uuid;
ALTER TABLE "training_needs" ADD COLUMN IF NOT EXISTS "status" varchar(30) DEFAULT 'IDENTIFIED' NOT NULL;
ALTER TABLE "training_needs" ADD COLUMN IF NOT EXISTS "remarks" text;
ALTER TABLE "training_needs" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "training_needs" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "training_needs" ADD COLUMN IF NOT EXISTS "created_by" uuid;

CREATE TABLE IF NOT EXISTS "training_participants" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"nomination_source" varchar(50) DEFAULT 'HR_NOMINATION' NOT NULL,
	"nominated_by" uuid,
	"approval_status" varchar(30) DEFAULT 'APPROVED' NOT NULL,
	"attendance_status" varchar(30) DEFAULT 'CONFIRMED' NOT NULL,
	"completion_status" varchar(30) DEFAULT 'PENDING' NOT NULL,
	"pre_test_score" numeric(5, 2),
	"post_test_score" numeric(5, 2),
	"result_status" varchar(20) DEFAULT 'PENDING' NOT NULL,
	"is_certified" boolean DEFAULT false NOT NULL,
	"remarks" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "training_participants" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "training_participants" ADD COLUMN IF NOT EXISTS "session_id" uuid;
ALTER TABLE "training_participants" ADD COLUMN IF NOT EXISTS "employee_id" uuid;
ALTER TABLE "training_participants" ADD COLUMN IF NOT EXISTS "nomination_source" varchar(50) DEFAULT 'HR_NOMINATION' NOT NULL;
ALTER TABLE "training_participants" ADD COLUMN IF NOT EXISTS "nominated_by" uuid;
ALTER TABLE "training_participants" ADD COLUMN IF NOT EXISTS "approval_status" varchar(30) DEFAULT 'APPROVED' NOT NULL;
ALTER TABLE "training_participants" ADD COLUMN IF NOT EXISTS "attendance_status" varchar(30) DEFAULT 'CONFIRMED' NOT NULL;
ALTER TABLE "training_participants" ADD COLUMN IF NOT EXISTS "completion_status" varchar(30) DEFAULT 'PENDING' NOT NULL;
ALTER TABLE "training_participants" ADD COLUMN IF NOT EXISTS "pre_test_score" numeric(5, 2);
ALTER TABLE "training_participants" ADD COLUMN IF NOT EXISTS "post_test_score" numeric(5, 2);
ALTER TABLE "training_participants" ADD COLUMN IF NOT EXISTS "result_status" varchar(20) DEFAULT 'PENDING' NOT NULL;
ALTER TABLE "training_participants" ADD COLUMN IF NOT EXISTS "is_certified" boolean DEFAULT false NOT NULL;
ALTER TABLE "training_participants" ADD COLUMN IF NOT EXISTS "remarks" text;
ALTER TABLE "training_participants" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "training_participants" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "training_programs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"program_code" varchar(50) NOT NULL,
	"program_name" varchar(200) NOT NULL,
	"category" varchar(100) DEFAULT 'TECHNICAL' NOT NULL,
	"training_type" varchar(50) DEFAULT 'INTERNAL' NOT NULL,
	"delivery_method" varchar(50) DEFAULT 'CLASSROOM' NOT NULL,
	"duration_hours" numeric(6, 2) DEFAULT '8.00' NOT NULL,
	"description" text,
	"objectives" text,
	"learning_outcomes" text,
	"target_audience" text,
	"applicable_grade_id" uuid,
	"applicable_department_id" uuid,
	"applicable_category_id" uuid,
	"competency_id" uuid,
	"is_certification_applicable" boolean DEFAULT false NOT NULL,
	"validity_months" integer DEFAULT 12,
	"is_active" boolean DEFAULT true NOT NULL,
	"status" varchar(20) DEFAULT 'ACTIVE' NOT NULL,
	"remarks" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid
);;

ALTER TABLE "training_programs" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "training_programs" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "training_programs" ADD COLUMN IF NOT EXISTS "program_code" varchar(50);
ALTER TABLE "training_programs" ADD COLUMN IF NOT EXISTS "program_name" varchar(200);
ALTER TABLE "training_programs" ADD COLUMN IF NOT EXISTS "category" varchar(100) DEFAULT 'TECHNICAL' NOT NULL;
ALTER TABLE "training_programs" ADD COLUMN IF NOT EXISTS "training_type" varchar(50) DEFAULT 'INTERNAL' NOT NULL;
ALTER TABLE "training_programs" ADD COLUMN IF NOT EXISTS "delivery_method" varchar(50) DEFAULT 'CLASSROOM' NOT NULL;
ALTER TABLE "training_programs" ADD COLUMN IF NOT EXISTS "duration_hours" numeric(6, 2) DEFAULT '8.00' NOT NULL;
ALTER TABLE "training_programs" ADD COLUMN IF NOT EXISTS "description" text;
ALTER TABLE "training_programs" ADD COLUMN IF NOT EXISTS "objectives" text;
ALTER TABLE "training_programs" ADD COLUMN IF NOT EXISTS "learning_outcomes" text;
ALTER TABLE "training_programs" ADD COLUMN IF NOT EXISTS "target_audience" text;
ALTER TABLE "training_programs" ADD COLUMN IF NOT EXISTS "applicable_grade_id" uuid;
ALTER TABLE "training_programs" ADD COLUMN IF NOT EXISTS "applicable_department_id" uuid;
ALTER TABLE "training_programs" ADD COLUMN IF NOT EXISTS "applicable_category_id" uuid;
ALTER TABLE "training_programs" ADD COLUMN IF NOT EXISTS "competency_id" uuid;
ALTER TABLE "training_programs" ADD COLUMN IF NOT EXISTS "is_certification_applicable" boolean DEFAULT false NOT NULL;
ALTER TABLE "training_programs" ADD COLUMN IF NOT EXISTS "validity_months" integer DEFAULT 12;
ALTER TABLE "training_programs" ADD COLUMN IF NOT EXISTS "is_active" boolean DEFAULT true NOT NULL;
ALTER TABLE "training_programs" ADD COLUMN IF NOT EXISTS "status" varchar(20) DEFAULT 'ACTIVE' NOT NULL;
ALTER TABLE "training_programs" ADD COLUMN IF NOT EXISTS "remarks" text;
ALTER TABLE "training_programs" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "training_programs" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "training_programs" ADD COLUMN IF NOT EXISTS "created_by" uuid;

CREATE TABLE IF NOT EXISTS "training_providers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"provider_code" varchar(50) NOT NULL,
	"provider_name" varchar(200) NOT NULL,
	"provider_type" varchar(50) DEFAULT 'INSTITUTE' NOT NULL,
	"contact_person" varchar(150),
	"email" varchar(150),
	"phone" varchar(50),
	"address" text,
	"city" varchar(100),
	"rating" numeric(3, 2) DEFAULT '5.00',
	"status" varchar(20) DEFAULT 'ACTIVE' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid
);;

ALTER TABLE "training_providers" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "training_providers" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "training_providers" ADD COLUMN IF NOT EXISTS "provider_code" varchar(50);
ALTER TABLE "training_providers" ADD COLUMN IF NOT EXISTS "provider_name" varchar(200);
ALTER TABLE "training_providers" ADD COLUMN IF NOT EXISTS "provider_type" varchar(50) DEFAULT 'INSTITUTE' NOT NULL;
ALTER TABLE "training_providers" ADD COLUMN IF NOT EXISTS "contact_person" varchar(150);
ALTER TABLE "training_providers" ADD COLUMN IF NOT EXISTS "email" varchar(150);
ALTER TABLE "training_providers" ADD COLUMN IF NOT EXISTS "phone" varchar(50);
ALTER TABLE "training_providers" ADD COLUMN IF NOT EXISTS "address" text;
ALTER TABLE "training_providers" ADD COLUMN IF NOT EXISTS "city" varchar(100);
ALTER TABLE "training_providers" ADD COLUMN IF NOT EXISTS "rating" numeric(3, 2) DEFAULT '5.00';
ALTER TABLE "training_providers" ADD COLUMN IF NOT EXISTS "status" varchar(20) DEFAULT 'ACTIVE' NOT NULL;
ALTER TABLE "training_providers" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "training_providers" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "training_providers" ADD COLUMN IF NOT EXISTS "created_by" uuid;

CREATE TABLE IF NOT EXISTS "training_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"request_code" varchar(50) NOT NULL,
	"employee_id" uuid NOT NULL,
	"need_id" uuid,
	"program_id" uuid,
	"training_type" varchar(30) DEFAULT 'INTERNAL' NOT NULL,
	"proposed_date" date,
	"estimated_duration_hours" numeric(6, 2) DEFAULT '8.00',
	"estimated_cost" numeric(12, 2) DEFAULT '0',
	"justification" text NOT NULL,
	"approval_status" varchar(30) DEFAULT 'SUBMITTED' NOT NULL,
	"current_approver_level" integer DEFAULT 1 NOT NULL,
	"approved_by" uuid,
	"approved_at" timestamp with time zone,
	"approval_comments" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid
);;

ALTER TABLE "training_requests" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "training_requests" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "training_requests" ADD COLUMN IF NOT EXISTS "request_code" varchar(50);
ALTER TABLE "training_requests" ADD COLUMN IF NOT EXISTS "employee_id" uuid;
ALTER TABLE "training_requests" ADD COLUMN IF NOT EXISTS "need_id" uuid;
ALTER TABLE "training_requests" ADD COLUMN IF NOT EXISTS "program_id" uuid;
ALTER TABLE "training_requests" ADD COLUMN IF NOT EXISTS "training_type" varchar(30) DEFAULT 'INTERNAL' NOT NULL;
ALTER TABLE "training_requests" ADD COLUMN IF NOT EXISTS "proposed_date" date;
ALTER TABLE "training_requests" ADD COLUMN IF NOT EXISTS "estimated_duration_hours" numeric(6, 2) DEFAULT '8.00';
ALTER TABLE "training_requests" ADD COLUMN IF NOT EXISTS "estimated_cost" numeric(12, 2) DEFAULT '0';
ALTER TABLE "training_requests" ADD COLUMN IF NOT EXISTS "justification" text;
ALTER TABLE "training_requests" ADD COLUMN IF NOT EXISTS "approval_status" varchar(30) DEFAULT 'SUBMITTED' NOT NULL;
ALTER TABLE "training_requests" ADD COLUMN IF NOT EXISTS "current_approver_level" integer DEFAULT 1 NOT NULL;
ALTER TABLE "training_requests" ADD COLUMN IF NOT EXISTS "approved_by" uuid;
ALTER TABLE "training_requests" ADD COLUMN IF NOT EXISTS "approved_at" timestamp with time zone;
ALTER TABLE "training_requests" ADD COLUMN IF NOT EXISTS "approval_comments" text;
ALTER TABLE "training_requests" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "training_requests" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "training_requests" ADD COLUMN IF NOT EXISTS "created_by" uuid;

CREATE TABLE IF NOT EXISTS "training_sessions" (
	"150" varchar(150),
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"session_code" varchar(50) NOT NULL,
	"program_id" uuid NOT NULL,
	"session_type" varchar(30) DEFAULT 'INTERNAL' NOT NULL,
	"trainer_id" uuid,
	"provider_id" uuid,
	"session_title" varchar(200) NOT NULL,
	"start_date" date NOT NULL,
	"end_date" date NOT NULL,
	"start_time" varchar(10) DEFAULT '09:00' NOT NULL,
	"end_time" varchar(10) DEFAULT '17:00' NOT NULL,
	"location_id" uuid,
	"venue" varchar(200),
	"capacity" integer DEFAULT 25 NOT NULL,
	"total_duration_hours" numeric(6, 2) DEFAULT '8.00' NOT NULL,
	"budgeted_cost" numeric(14, 2) DEFAULT '0' NOT NULL,
	"actual_cost" numeric(14, 2) DEFAULT '0' NOT NULL,
	"status" varchar(30) DEFAULT 'SCHEDULED' NOT NULL,
	"remarks" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid
);;

ALTER TABLE "training_sessions" ADD COLUMN IF NOT EXISTS "150" varchar(150);
ALTER TABLE "training_sessions" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "training_sessions" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "training_sessions" ADD COLUMN IF NOT EXISTS "session_code" varchar(50);
ALTER TABLE "training_sessions" ADD COLUMN IF NOT EXISTS "program_id" uuid;
ALTER TABLE "training_sessions" ADD COLUMN IF NOT EXISTS "session_type" varchar(30) DEFAULT 'INTERNAL' NOT NULL;
ALTER TABLE "training_sessions" ADD COLUMN IF NOT EXISTS "trainer_id" uuid;
ALTER TABLE "training_sessions" ADD COLUMN IF NOT EXISTS "provider_id" uuid;
ALTER TABLE "training_sessions" ADD COLUMN IF NOT EXISTS "session_title" varchar(200);
ALTER TABLE "training_sessions" ADD COLUMN IF NOT EXISTS "start_date" date;
ALTER TABLE "training_sessions" ADD COLUMN IF NOT EXISTS "end_date" date;
ALTER TABLE "training_sessions" ADD COLUMN IF NOT EXISTS "start_time" varchar(10) DEFAULT '09:00' NOT NULL;
ALTER TABLE "training_sessions" ADD COLUMN IF NOT EXISTS "end_time" varchar(10) DEFAULT '17:00' NOT NULL;
ALTER TABLE "training_sessions" ADD COLUMN IF NOT EXISTS "location_id" uuid;
ALTER TABLE "training_sessions" ADD COLUMN IF NOT EXISTS "venue" varchar(200);
ALTER TABLE "training_sessions" ADD COLUMN IF NOT EXISTS "capacity" integer DEFAULT 25 NOT NULL;
ALTER TABLE "training_sessions" ADD COLUMN IF NOT EXISTS "total_duration_hours" numeric(6, 2) DEFAULT '8.00' NOT NULL;
ALTER TABLE "training_sessions" ADD COLUMN IF NOT EXISTS "budgeted_cost" numeric(14, 2) DEFAULT '0' NOT NULL;
ALTER TABLE "training_sessions" ADD COLUMN IF NOT EXISTS "actual_cost" numeric(14, 2) DEFAULT '0' NOT NULL;
ALTER TABLE "training_sessions" ADD COLUMN IF NOT EXISTS "status" varchar(30) DEFAULT 'SCHEDULED' NOT NULL;
ALTER TABLE "training_sessions" ADD COLUMN IF NOT EXISTS "remarks" text;
ALTER TABLE "training_sessions" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "training_sessions" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "training_sessions" ADD COLUMN IF NOT EXISTS "created_by" uuid;

CREATE TABLE IF NOT EXISTS "training_settings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"passing_score_percentage" numeric(5, 2) DEFAULT '70.00' NOT NULL,
	"annual_training_hours_target" integer DEFAULT 40 NOT NULL,
	"cert_expiry_warning_days" integer DEFAULT 30 NOT NULL,
	"allow_self_nomination" boolean DEFAULT true NOT NULL,
	"require_manager_approval" boolean DEFAULT true NOT NULL,
	"default_evaluation_scale" varchar(20) DEFAULT '5_POINT' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid
);;

ALTER TABLE "training_settings" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "training_settings" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "training_settings" ADD COLUMN IF NOT EXISTS "passing_score_percentage" numeric(5, 2) DEFAULT '70.00' NOT NULL;
ALTER TABLE "training_settings" ADD COLUMN IF NOT EXISTS "annual_training_hours_target" integer DEFAULT 40 NOT NULL;
ALTER TABLE "training_settings" ADD COLUMN IF NOT EXISTS "cert_expiry_warning_days" integer DEFAULT 30 NOT NULL;
ALTER TABLE "training_settings" ADD COLUMN IF NOT EXISTS "allow_self_nomination" boolean DEFAULT true NOT NULL;
ALTER TABLE "training_settings" ADD COLUMN IF NOT EXISTS "require_manager_approval" boolean DEFAULT true NOT NULL;
ALTER TABLE "training_settings" ADD COLUMN IF NOT EXISTS "default_evaluation_scale" varchar(20) DEFAULT '5_POINT' NOT NULL;
ALTER TABLE "training_settings" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "training_settings" ADD COLUMN IF NOT EXISTS "updated_by" uuid;

CREATE TABLE IF NOT EXISTS "training_trainers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"trainer_type" varchar(30) DEFAULT 'INTERNAL' NOT NULL,
	"employee_id" uuid,
	"trainer_name" varchar(150) NOT NULL,
	"organization" varchar(150),
	"email" varchar(150),
	"phone" varchar(50),
	"expertise" text,
	"certifications" text,
	"experience_years" integer DEFAULT 0,
	"fee_per_day" numeric(12, 2) DEFAULT '0',
	"fee_per_hour" numeric(12, 2) DEFAULT '0',
	"currency" varchar(10) DEFAULT 'PKR' NOT NULL,
	"rating" numeric(3, 2) DEFAULT '5.00',
	"status" varchar(20) DEFAULT 'ACTIVE' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid
);;

ALTER TABLE "training_trainers" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "training_trainers" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "training_trainers" ADD COLUMN IF NOT EXISTS "trainer_type" varchar(30) DEFAULT 'INTERNAL' NOT NULL;
ALTER TABLE "training_trainers" ADD COLUMN IF NOT EXISTS "employee_id" uuid;
ALTER TABLE "training_trainers" ADD COLUMN IF NOT EXISTS "trainer_name" varchar(150);
ALTER TABLE "training_trainers" ADD COLUMN IF NOT EXISTS "organization" varchar(150);
ALTER TABLE "training_trainers" ADD COLUMN IF NOT EXISTS "email" varchar(150);
ALTER TABLE "training_trainers" ADD COLUMN IF NOT EXISTS "phone" varchar(50);
ALTER TABLE "training_trainers" ADD COLUMN IF NOT EXISTS "expertise" text;
ALTER TABLE "training_trainers" ADD COLUMN IF NOT EXISTS "certifications" text;
ALTER TABLE "training_trainers" ADD COLUMN IF NOT EXISTS "experience_years" integer DEFAULT 0;
ALTER TABLE "training_trainers" ADD COLUMN IF NOT EXISTS "fee_per_day" numeric(12, 2) DEFAULT '0';
ALTER TABLE "training_trainers" ADD COLUMN IF NOT EXISTS "fee_per_hour" numeric(12, 2) DEFAULT '0';
ALTER TABLE "training_trainers" ADD COLUMN IF NOT EXISTS "currency" varchar(10) DEFAULT 'PKR' NOT NULL;
ALTER TABLE "training_trainers" ADD COLUMN IF NOT EXISTS "rating" numeric(3, 2) DEFAULT '5.00';
ALTER TABLE "training_trainers" ADD COLUMN IF NOT EXISTS "status" varchar(20) DEFAULT 'ACTIVE' NOT NULL;
ALTER TABLE "training_trainers" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "training_trainers" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "training_trainers" ADD COLUMN IF NOT EXISTS "created_by" uuid;

CREATE TABLE IF NOT EXISTS "user_roles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"role_id" uuid NOT NULL,
	"company_id" uuid,
	"assigned_at" timestamp with time zone DEFAULT now() NOT NULL,
	"assigned_by" uuid
);;

ALTER TABLE "user_roles" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "user_roles" ADD COLUMN IF NOT EXISTS "user_id" uuid;
ALTER TABLE "user_roles" ADD COLUMN IF NOT EXISTS "role_id" uuid;
ALTER TABLE "user_roles" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "user_roles" ADD COLUMN IF NOT EXISTS "assigned_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "user_roles" ADD COLUMN IF NOT EXISTS "assigned_by" uuid;

CREATE TABLE IF NOT EXISTS "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"uid" varchar(128) NOT NULL,
	"email" varchar(255) NOT NULL,
	"first_name" varchar(100) NOT NULL,
	"last_name" varchar(100) NOT NULL,
	"phone" varchar(50),
	"status" varchar(20) DEFAULT 'ACTIVE' NOT NULL,
	"is_super_admin" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	CONSTRAINT "users_uid_unique" UNIQUE("uid"),
	CONSTRAINT "users_email_unique" UNIQUE("email")
);;

ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "uid" varchar(128);
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "email" varchar(255);
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "first_name" varchar(100);
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "last_name" varchar(100);
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "phone" varchar(50);
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "status" varchar(20) DEFAULT 'ACTIVE' NOT NULL;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "is_super_admin" boolean DEFAULT false NOT NULL;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "created_by" uuid;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "updated_by" uuid;

CREATE TABLE IF NOT EXISTS "vacancies" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"vacancy_code" varchar(30) NOT NULL,
	"requisition_id" uuid,
	"company_id" uuid NOT NULL,
	"location_id" uuid NOT NULL,
	"department_id" uuid NOT NULL,
	"section_id" uuid,
	"position_id" uuid NOT NULL,
	"designation_id" uuid NOT NULL,
	"grade_id" uuid,
	"jd_id" uuid,
	"vacancy_title" varchar(150) NOT NULL,
	"approved_headcount" integer DEFAULT 1 NOT NULL,
	"published_date" date DEFAULT CURRENT_DATE NOT NULL,
	"target_closure_date" date,
	"recruiter_user_id" uuid,
	"posting_channels" text,
	"status" varchar(30) DEFAULT 'OPEN' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "vacancies_vacancy_code_unique" UNIQUE("vacancy_code")
);;

ALTER TABLE "vacancies" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "vacancies" ADD COLUMN IF NOT EXISTS "vacancy_code" varchar(30);
ALTER TABLE "vacancies" ADD COLUMN IF NOT EXISTS "requisition_id" uuid;
ALTER TABLE "vacancies" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "vacancies" ADD COLUMN IF NOT EXISTS "location_id" uuid;
ALTER TABLE "vacancies" ADD COLUMN IF NOT EXISTS "department_id" uuid;
ALTER TABLE "vacancies" ADD COLUMN IF NOT EXISTS "section_id" uuid;
ALTER TABLE "vacancies" ADD COLUMN IF NOT EXISTS "position_id" uuid;
ALTER TABLE "vacancies" ADD COLUMN IF NOT EXISTS "designation_id" uuid;
ALTER TABLE "vacancies" ADD COLUMN IF NOT EXISTS "grade_id" uuid;
ALTER TABLE "vacancies" ADD COLUMN IF NOT EXISTS "jd_id" uuid;
ALTER TABLE "vacancies" ADD COLUMN IF NOT EXISTS "vacancy_title" varchar(150);
ALTER TABLE "vacancies" ADD COLUMN IF NOT EXISTS "approved_headcount" integer DEFAULT 1 NOT NULL;
ALTER TABLE "vacancies" ADD COLUMN IF NOT EXISTS "published_date" date DEFAULT CURRENT_DATE NOT NULL;
ALTER TABLE "vacancies" ADD COLUMN IF NOT EXISTS "target_closure_date" date;
ALTER TABLE "vacancies" ADD COLUMN IF NOT EXISTS "recruiter_user_id" uuid;
ALTER TABLE "vacancies" ADD COLUMN IF NOT EXISTS "posting_channels" text;
ALTER TABLE "vacancies" ADD COLUMN IF NOT EXISTS "status" varchar(30) DEFAULT 'OPEN' NOT NULL;
ALTER TABLE "vacancies" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "vacancies" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "weekly_off_rules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"calendar_id" uuid NOT NULL,
	"day_of_week" integer NOT NULL,
	"is_half_day" boolean DEFAULT false NOT NULL,
	"half_day_hours" numeric(4, 2) DEFAULT '0.00',
	"week_numbers" text DEFAULT '[1,2,3,4,5]' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);;

ALTER TABLE "weekly_off_rules" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "weekly_off_rules" ADD COLUMN IF NOT EXISTS "calendar_id" uuid;
ALTER TABLE "weekly_off_rules" ADD COLUMN IF NOT EXISTS "day_of_week" integer;
ALTER TABLE "weekly_off_rules" ADD COLUMN IF NOT EXISTS "is_half_day" boolean DEFAULT false NOT NULL;
ALTER TABLE "weekly_off_rules" ADD COLUMN IF NOT EXISTS "half_day_hours" numeric(4, 2) DEFAULT '0.00';
ALTER TABLE "weekly_off_rules" ADD COLUMN IF NOT EXISTS "week_numbers" text DEFAULT '[1,2,3,4,5]' NOT NULL;
ALTER TABLE "weekly_off_rules" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS "work_calendars" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"location_id" uuid,
	"calendar_code" varchar(30) NOT NULL,
	"calendar_name" varchar(100) NOT NULL,
	"calendar_year" integer NOT NULL,
	"status" varchar(20) DEFAULT 'ACTIVE' NOT NULL,
	"effective_from" date NOT NULL,
	"effective_to" date NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_by" uuid
);;

ALTER TABLE "work_calendars" ADD COLUMN IF NOT EXISTS "id" uuid  DEFAULT gen_random_uuid() NOT NULL;
ALTER TABLE "work_calendars" ADD COLUMN IF NOT EXISTS "company_id" uuid;
ALTER TABLE "work_calendars" ADD COLUMN IF NOT EXISTS "location_id" uuid;
ALTER TABLE "work_calendars" ADD COLUMN IF NOT EXISTS "calendar_code" varchar(30);
ALTER TABLE "work_calendars" ADD COLUMN IF NOT EXISTS "calendar_name" varchar(100);
ALTER TABLE "work_calendars" ADD COLUMN IF NOT EXISTS "calendar_year" integer;
ALTER TABLE "work_calendars" ADD COLUMN IF NOT EXISTS "status" varchar(20) DEFAULT 'ACTIVE' NOT NULL;
ALTER TABLE "work_calendars" ADD COLUMN IF NOT EXISTS "effective_from" date;
ALTER TABLE "work_calendars" ADD COLUMN IF NOT EXISTS "effective_to" date;
ALTER TABLE "work_calendars" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "work_calendars" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "work_calendars" ADD COLUMN IF NOT EXISTS "created_by" uuid;
ALTER TABLE "work_calendars" ADD COLUMN IF NOT EXISTS "updated_by" uuid;

DO $$ BEGIN
  ALTER TABLE "approval_levels" ADD CONSTRAINT "approval_levels_workflow_id_approval_workflows_id_fk" FOREIGN KEY ("workflow_id") REFERENCES "public"."approval_workflows"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "approval_levels" ADD CONSTRAINT "approval_levels_position_id_job_positions_id_fk" FOREIGN KEY ("position_id") REFERENCES "public"."job_positions"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "approval_levels" ADD CONSTRAINT "approval_levels_role_id_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "public"."roles"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "approval_levels" ADD CONSTRAINT "approval_levels_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "approval_workflows" ADD CONSTRAINT "approval_workflows_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "approval_workflows" ADD CONSTRAINT "approval_workflows_location_id_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."locations"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "approval_workflows" ADD CONSTRAINT "approval_workflows_department_id_departments_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."departments"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "approval_workflows" ADD CONSTRAINT "approval_workflows_employee_category_id_employee_categories_id_fk" FOREIGN KEY ("employee_category_id") REFERENCES "public"."employee_categories"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "approval_workflows" ADD CONSTRAINT "approval_workflows_grade_id_grades_id_fk" FOREIGN KEY ("grade_id") REFERENCES "public"."grades"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "approval_workflows" ADD CONSTRAINT "approval_workflows_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "approval_workflows" ADD CONSTRAINT "approval_workflows_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "attendance_adjustments" ADD CONSTRAINT "attendance_adjustments_daily_attendance_id_daily_attendance_id_fk" FOREIGN KEY ("daily_attendance_id") REFERENCES "public"."daily_attendance"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "attendance_adjustments" ADD CONSTRAINT "attendance_adjustments_regularization_id_attendance_regularizations_id_fk" FOREIGN KEY ("regularization_id") REFERENCES "public"."attendance_regularizations"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "attendance_adjustments" ADD CONSTRAINT "attendance_adjustments_adjusted_by_users_id_fk" FOREIGN KEY ("adjusted_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "attendance_devices" ADD CONSTRAINT "attendance_devices_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "attendance_devices" ADD CONSTRAINT "attendance_devices_location_id_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."locations"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "attendance_locations" ADD CONSTRAINT "attendance_locations_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "attendance_locations" ADD CONSTRAINT "attendance_locations_location_id_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."locations"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "attendance_overtime_records" ADD CONSTRAINT "attendance_overtime_records_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "attendance_overtime_records" ADD CONSTRAINT "attendance_overtime_records_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "attendance_overtime_records" ADD CONSTRAINT "attendance_overtime_records_daily_attendance_id_daily_attendance_id_fk" FOREIGN KEY ("daily_attendance_id") REFERENCES "public"."daily_attendance"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "attendance_overtime_records" ADD CONSTRAINT "attendance_overtime_records_approved_by_users_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "attendance_periods" ADD CONSTRAINT "attendance_periods_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "attendance_periods" ADD CONSTRAINT "attendance_periods_closed_by_users_id_fk" FOREIGN KEY ("closed_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "attendance_processing_batches" ADD CONSTRAINT "attendance_processing_batches_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "attendance_processing_batches" ADD CONSTRAINT "attendance_processing_batches_location_id_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."locations"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "attendance_processing_batches" ADD CONSTRAINT "attendance_processing_batches_department_id_departments_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."departments"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "attendance_processing_batches" ADD CONSTRAINT "attendance_processing_batches_processed_by_users_id_fk" FOREIGN KEY ("processed_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "attendance_punches" ADD CONSTRAINT "attendance_punches_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "attendance_punches" ADD CONSTRAINT "attendance_punches_device_id_attendance_devices_id_fk" FOREIGN KEY ("device_id") REFERENCES "public"."attendance_devices"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "attendance_punches" ADD CONSTRAINT "attendance_punches_verified_by_users_id_fk" FOREIGN KEY ("verified_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "attendance_regularizations" ADD CONSTRAINT "attendance_regularizations_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "attendance_regularizations" ADD CONSTRAINT "attendance_regularizations_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "attendance_regularizations" ADD CONSTRAINT "attendance_regularizations_daily_attendance_id_daily_attendance_id_fk" FOREIGN KEY ("daily_attendance_id") REFERENCES "public"."daily_attendance"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "attendance_regularizations" ADD CONSTRAINT "attendance_regularizations_requested_by_users_id_fk" FOREIGN KEY ("requested_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "attendance_regularizations" ADD CONSTRAINT "attendance_regularizations_approved_by_users_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "bank_salary_batches" ADD CONSTRAINT "bank_salary_batches_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "bank_salary_batches" ADD CONSTRAINT "bank_salary_batches_payroll_period_id_payroll_periods_id_fk" FOREIGN KEY ("payroll_period_id") REFERENCES "public"."payroll_periods"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "bank_salary_batches" ADD CONSTRAINT "bank_salary_batches_generated_by_users_id_fk" FOREIGN KEY ("generated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "bank_salary_items" ADD CONSTRAINT "bank_salary_items_batch_id_bank_salary_batches_id_fk" FOREIGN KEY ("batch_id") REFERENCES "public"."bank_salary_batches"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "bank_salary_items" ADD CONSTRAINT "bank_salary_items_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "candidate_applications" ADD CONSTRAINT "candidate_applications_candidate_id_candidates_id_fk" FOREIGN KEY ("candidate_id") REFERENCES "public"."candidates"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "candidate_applications" ADD CONSTRAINT "candidate_applications_vacancy_id_vacancies_id_fk" FOREIGN KEY ("vacancy_id") REFERENCES "public"."vacancies"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "candidate_applications" ADD CONSTRAINT "candidate_applications_source_id_candidate_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."candidate_sources"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "candidate_applications" ADD CONSTRAINT "candidate_applications_agency_id_recruitment_agencies_id_fk" FOREIGN KEY ("agency_id") REFERENCES "public"."recruitment_agencies"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "candidate_applications" ADD CONSTRAINT "candidate_applications_recruiter_user_id_users_id_fk" FOREIGN KEY ("recruiter_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "candidate_assessments" ADD CONSTRAINT "candidate_assessments_application_id_candidate_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."candidate_applications"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "candidate_assessments" ADD CONSTRAINT "candidate_assessments_candidate_id_candidates_id_fk" FOREIGN KEY ("candidate_id") REFERENCES "public"."candidates"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "candidate_assessments" ADD CONSTRAINT "candidate_assessments_evaluator_user_id_users_id_fk" FOREIGN KEY ("evaluator_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "candidate_interviews" ADD CONSTRAINT "candidate_interviews_application_id_candidate_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."candidate_applications"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "candidate_interviews" ADD CONSTRAINT "candidate_interviews_candidate_id_candidates_id_fk" FOREIGN KEY ("candidate_id") REFERENCES "public"."candidates"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "candidate_interviews" ADD CONSTRAINT "candidate_interviews_vacancy_id_vacancies_id_fk" FOREIGN KEY ("vacancy_id") REFERENCES "public"."vacancies"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "candidate_offers" ADD CONSTRAINT "candidate_offers_application_id_candidate_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."candidate_applications"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "candidate_offers" ADD CONSTRAINT "candidate_offers_candidate_id_candidates_id_fk" FOREIGN KEY ("candidate_id") REFERENCES "public"."candidates"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "candidate_offers" ADD CONSTRAINT "candidate_offers_position_id_job_positions_id_fk" FOREIGN KEY ("position_id") REFERENCES "public"."job_positions"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "candidate_offers" ADD CONSTRAINT "candidate_offers_designation_id_designations_id_fk" FOREIGN KEY ("designation_id") REFERENCES "public"."designations"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "candidate_offers" ADD CONSTRAINT "candidate_offers_grade_id_grades_id_fk" FOREIGN KEY ("grade_id") REFERENCES "public"."grades"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "candidate_offers" ADD CONSTRAINT "candidate_offers_template_id_document_templates_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."document_templates"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "candidate_resumes" ADD CONSTRAINT "candidate_resumes_candidate_id_candidates_id_fk" FOREIGN KEY ("candidate_id") REFERENCES "public"."candidates"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "candidate_resumes" ADD CONSTRAINT "candidate_resumes_application_id_candidate_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."candidate_applications"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "candidate_screenings" ADD CONSTRAINT "candidate_screenings_application_id_candidate_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."candidate_applications"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "candidate_screenings" ADD CONSTRAINT "candidate_screenings_screened_by_user_id_users_id_fk" FOREIGN KEY ("screened_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "candidate_selections" ADD CONSTRAINT "candidate_selections_application_id_candidate_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."candidate_applications"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "candidate_selections" ADD CONSTRAINT "candidate_selections_candidate_id_candidates_id_fk" FOREIGN KEY ("candidate_id") REFERENCES "public"."candidates"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "candidate_selections" ADD CONSTRAINT "candidate_selections_vacancy_id_vacancies_id_fk" FOREIGN KEY ("vacancy_id") REFERENCES "public"."vacancies"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "candidate_selections" ADD CONSTRAINT "candidate_selections_recommended_designation_id_designations_id_fk" FOREIGN KEY ("recommended_designation_id") REFERENCES "public"."designations"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "candidate_selections" ADD CONSTRAINT "candidate_selections_recommended_grade_id_grades_id_fk" FOREIGN KEY ("recommended_grade_id") REFERENCES "public"."grades"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "candidate_selections" ADD CONSTRAINT "candidate_selections_employment_type_id_employment_types_id_fk" FOREIGN KEY ("employment_type_id") REFERENCES "public"."employment_types"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "candidate_selections" ADD CONSTRAINT "candidate_selections_employee_category_id_employee_categories_id_fk" FOREIGN KEY ("employee_category_id") REFERENCES "public"."employee_categories"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "candidate_selections" ADD CONSTRAINT "candidate_selections_reporting_manager_employee_id_employees_id_fk" FOREIGN KEY ("reporting_manager_employee_id") REFERENCES "public"."employees"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "candidate_selections" ADD CONSTRAINT "candidate_selections_cost_centre_id_cost_centres_id_fk" FOREIGN KEY ("cost_centre_id") REFERENCES "public"."cost_centres"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "candidate_selections" ADD CONSTRAINT "candidate_selections_approved_by_user_id_users_id_fk" FOREIGN KEY ("approved_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "candidates" ADD CONSTRAINT "candidates_source_id_candidate_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."candidate_sources"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "candidates" ADD CONSTRAINT "candidates_converted_employee_id_employees_id_fk" FOREIGN KEY ("converted_employee_id") REFERENCES "public"."employees"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "companies" ADD CONSTRAINT "companies_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "companies" ADD CONSTRAINT "companies_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "competency_library" ADD CONSTRAINT "competency_library_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "competency_library" ADD CONSTRAINT "competency_library_applicable_grade_id_grades_id_fk" FOREIGN KEY ("applicable_grade_id") REFERENCES "public"."grades"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "competency_library" ADD CONSTRAINT "competency_library_applicable_category_id_employee_categories_id_fk" FOREIGN KEY ("applicable_category_id") REFERENCES "public"."employee_categories"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "competency_library" ADD CONSTRAINT "competency_library_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "cost_centres" ADD CONSTRAINT "cost_centres_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "cost_centres" ADD CONSTRAINT "cost_centres_location_id_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."locations"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "cost_centres" ADD CONSTRAINT "cost_centres_department_id_departments_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."departments"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "cost_centres" ADD CONSTRAINT "cost_centres_parent_cost_centre_id_cost_centres_id_fk" FOREIGN KEY ("parent_cost_centre_id") REFERENCES "public"."cost_centres"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "cost_centres" ADD CONSTRAINT "cost_centres_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "cost_centres" ADD CONSTRAINT "cost_centres_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "daily_attendance" ADD CONSTRAINT "daily_attendance_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "daily_attendance" ADD CONSTRAINT "daily_attendance_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "daily_attendance" ADD CONSTRAINT "daily_attendance_location_id_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."locations"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "daily_attendance" ADD CONSTRAINT "daily_attendance_department_id_departments_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."departments"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "daily_attendance" ADD CONSTRAINT "daily_attendance_section_id_sections_id_fk" FOREIGN KEY ("section_id") REFERENCES "public"."sections"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "daily_attendance" ADD CONSTRAINT "daily_attendance_shift_id_shifts_id_fk" FOREIGN KEY ("shift_id") REFERENCES "public"."shifts"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "daily_attendance" ADD CONSTRAINT "daily_attendance_regularized_by_users_id_fk" FOREIGN KEY ("regularized_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "daily_attendance" ADD CONSTRAINT "daily_attendance_processed_by_users_id_fk" FOREIGN KEY ("processed_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "departments" ADD CONSTRAINT "departments_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "departments" ADD CONSTRAINT "departments_location_id_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."locations"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "departments" ADD CONSTRAINT "departments_parent_department_id_departments_id_fk" FOREIGN KEY ("parent_department_id") REFERENCES "public"."departments"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "departments" ADD CONSTRAINT "departments_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "departments" ADD CONSTRAINT "departments_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "designations" ADD CONSTRAINT "designations_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "designations" ADD CONSTRAINT "designations_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "designations" ADD CONSTRAINT "designations_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "document_templates" ADD CONSTRAINT "document_templates_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "document_templates" ADD CONSTRAINT "document_templates_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "document_templates" ADD CONSTRAINT "document_templates_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_addresses" ADD CONSTRAINT "employee_addresses_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_assignments" ADD CONSTRAINT "employee_assignments_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_assignments" ADD CONSTRAINT "employee_assignments_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_assignments" ADD CONSTRAINT "employee_assignments_location_id_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."locations"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_assignments" ADD CONSTRAINT "employee_assignments_department_id_departments_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."departments"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_assignments" ADD CONSTRAINT "employee_assignments_section_id_sections_id_fk" FOREIGN KEY ("section_id") REFERENCES "public"."sections"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_assignments" ADD CONSTRAINT "employee_assignments_designation_id_designations_id_fk" FOREIGN KEY ("designation_id") REFERENCES "public"."designations"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_assignments" ADD CONSTRAINT "employee_assignments_position_id_job_positions_id_fk" FOREIGN KEY ("position_id") REFERENCES "public"."job_positions"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_assignments" ADD CONSTRAINT "employee_assignments_grade_id_grades_id_fk" FOREIGN KEY ("grade_id") REFERENCES "public"."grades"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_assignments" ADD CONSTRAINT "employee_assignments_cost_centre_id_cost_centres_id_fk" FOREIGN KEY ("cost_centre_id") REFERENCES "public"."cost_centres"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_assignments" ADD CONSTRAINT "employee_assignments_shift_id_shifts_id_fk" FOREIGN KEY ("shift_id") REFERENCES "public"."shifts"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_assignments" ADD CONSTRAINT "employee_assignments_reporting_to_employee_id_employees_id_fk" FOREIGN KEY ("reporting_to_employee_id") REFERENCES "public"."employees"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_assignments" ADD CONSTRAINT "employee_assignments_employment_type_id_employment_types_id_fk" FOREIGN KEY ("employment_type_id") REFERENCES "public"."employment_types"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_assignments" ADD CONSTRAINT "employee_assignments_employee_category_id_employee_categories_id_fk" FOREIGN KEY ("employee_category_id") REFERENCES "public"."employee_categories"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_assignments" ADD CONSTRAINT "employee_assignments_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_bank_accounts" ADD CONSTRAINT "employee_bank_accounts_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_bank_accounts" ADD CONSTRAINT "employee_bank_accounts_verified_by_users_id_fk" FOREIGN KEY ("verified_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_categories" ADD CONSTRAINT "employee_categories_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_categories" ADD CONSTRAINT "employee_categories_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_categories" ADD CONSTRAINT "employee_categories_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_compensation" ADD CONSTRAINT "employee_compensation_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_compensation" ADD CONSTRAINT "employee_compensation_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_compensation" ADD CONSTRAINT "employee_compensation_salary_structure_id_salary_structures_id_fk" FOREIGN KEY ("salary_structure_id") REFERENCES "public"."salary_structures"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_compensation" ADD CONSTRAINT "employee_compensation_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_contacts" ADD CONSTRAINT "employee_contacts_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_documents" ADD CONSTRAINT "employee_documents_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_documents" ADD CONSTRAINT "employee_documents_verified_by_users_id_fk" FOREIGN KEY ("verified_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_education" ADD CONSTRAINT "employee_education_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_emergency_contacts" ADD CONSTRAINT "employee_emergency_contacts_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_eobi" ADD CONSTRAINT "employee_eobi_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_family" ADD CONSTRAINT "employee_family_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_id_cards" ADD CONSTRAINT "employee_id_cards_onboarding_id_onboarding_records_id_fk" FOREIGN KEY ("onboarding_id") REFERENCES "public"."onboarding_records"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_id_cards" ADD CONSTRAINT "employee_id_cards_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_id_cards" ADD CONSTRAINT "employee_id_cards_issued_by_user_id_users_id_fk" FOREIGN KEY ("issued_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_identity_documents" ADD CONSTRAINT "employee_identity_documents_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_identity_documents" ADD CONSTRAINT "employee_identity_documents_verified_by_users_id_fk" FOREIGN KEY ("verified_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_loans" ADD CONSTRAINT "employee_loans_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_loans" ADD CONSTRAINT "employee_loans_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_loans" ADD CONSTRAINT "employee_loans_loan_type_id_loan_types_id_fk" FOREIGN KEY ("loan_type_id") REFERENCES "public"."loan_types"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_movement_approvals" ADD CONSTRAINT "employee_movement_approvals_movement_request_id_employee_movement_requests_id_fk" FOREIGN KEY ("movement_request_id") REFERENCES "public"."employee_movement_requests"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_movement_approvals" ADD CONSTRAINT "employee_movement_approvals_approver_id_users_id_fk" FOREIGN KEY ("approver_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_movement_requests" ADD CONSTRAINT "employee_movement_requests_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_movement_requests" ADD CONSTRAINT "employee_movement_requests_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_movement_requests" ADD CONSTRAINT "employee_movement_requests_current_company_id_companies_id_fk" FOREIGN KEY ("current_company_id") REFERENCES "public"."companies"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_movement_requests" ADD CONSTRAINT "employee_movement_requests_current_location_id_locations_id_fk" FOREIGN KEY ("current_location_id") REFERENCES "public"."locations"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_movement_requests" ADD CONSTRAINT "employee_movement_requests_current_department_id_departments_id_fk" FOREIGN KEY ("current_department_id") REFERENCES "public"."departments"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_movement_requests" ADD CONSTRAINT "employee_movement_requests_current_section_id_sections_id_fk" FOREIGN KEY ("current_section_id") REFERENCES "public"."sections"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_movement_requests" ADD CONSTRAINT "employee_movement_requests_current_position_id_job_positions_id_fk" FOREIGN KEY ("current_position_id") REFERENCES "public"."job_positions"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_movement_requests" ADD CONSTRAINT "employee_movement_requests_current_designation_id_designations_id_fk" FOREIGN KEY ("current_designation_id") REFERENCES "public"."designations"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_movement_requests" ADD CONSTRAINT "employee_movement_requests_current_grade_id_grades_id_fk" FOREIGN KEY ("current_grade_id") REFERENCES "public"."grades"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_movement_requests" ADD CONSTRAINT "employee_movement_requests_current_cost_centre_id_cost_centres_id_fk" FOREIGN KEY ("current_cost_centre_id") REFERENCES "public"."cost_centres"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_movement_requests" ADD CONSTRAINT "employee_movement_requests_current_shift_id_shifts_id_fk" FOREIGN KEY ("current_shift_id") REFERENCES "public"."shifts"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_movement_requests" ADD CONSTRAINT "employee_movement_requests_current_reporting_to_employee_id_employees_id_fk" FOREIGN KEY ("current_reporting_to_employee_id") REFERENCES "public"."employees"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_movement_requests" ADD CONSTRAINT "employee_movement_requests_proposed_company_id_companies_id_fk" FOREIGN KEY ("proposed_company_id") REFERENCES "public"."companies"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_movement_requests" ADD CONSTRAINT "employee_movement_requests_proposed_location_id_locations_id_fk" FOREIGN KEY ("proposed_location_id") REFERENCES "public"."locations"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_movement_requests" ADD CONSTRAINT "employee_movement_requests_proposed_department_id_departments_id_fk" FOREIGN KEY ("proposed_department_id") REFERENCES "public"."departments"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_movement_requests" ADD CONSTRAINT "employee_movement_requests_proposed_section_id_sections_id_fk" FOREIGN KEY ("proposed_section_id") REFERENCES "public"."sections"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_movement_requests" ADD CONSTRAINT "employee_movement_requests_proposed_position_id_job_positions_id_fk" FOREIGN KEY ("proposed_position_id") REFERENCES "public"."job_positions"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_movement_requests" ADD CONSTRAINT "employee_movement_requests_proposed_designation_id_designations_id_fk" FOREIGN KEY ("proposed_designation_id") REFERENCES "public"."designations"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_movement_requests" ADD CONSTRAINT "employee_movement_requests_proposed_grade_id_grades_id_fk" FOREIGN KEY ("proposed_grade_id") REFERENCES "public"."grades"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_movement_requests" ADD CONSTRAINT "employee_movement_requests_proposed_cost_centre_id_cost_centres_id_fk" FOREIGN KEY ("proposed_cost_centre_id") REFERENCES "public"."cost_centres"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_movement_requests" ADD CONSTRAINT "employee_movement_requests_proposed_shift_id_shifts_id_fk" FOREIGN KEY ("proposed_shift_id") REFERENCES "public"."shifts"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_movement_requests" ADD CONSTRAINT "employee_movement_requests_proposed_reporting_to_employee_id_employees_id_fk" FOREIGN KEY ("proposed_reporting_to_employee_id") REFERENCES "public"."employees"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_movement_requests" ADD CONSTRAINT "employee_movement_requests_proposed_salary_structure_id_salary_structures_id_fk" FOREIGN KEY ("proposed_salary_structure_id") REFERENCES "public"."salary_structures"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_movement_requests" ADD CONSTRAINT "employee_movement_requests_performance_review_id_performance_reviews_id_fk" FOREIGN KEY ("performance_review_id") REFERENCES "public"."performance_reviews"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_movement_requests" ADD CONSTRAINT "employee_movement_requests_promotion_recommendation_id_performance_promotion_recommendations_id_fk" FOREIGN KEY ("promotion_recommendation_id") REFERENCES "public"."performance_promotion_recommendations"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_movement_requests" ADD CONSTRAINT "employee_movement_requests_salary_revision_id_salary_revisions_id_fk" FOREIGN KEY ("salary_revision_id") REFERENCES "public"."salary_revisions"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_movement_requests" ADD CONSTRAINT "employee_movement_requests_approved_by_users_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_movement_requests" ADD CONSTRAINT "employee_movement_requests_implemented_by_users_id_fk" FOREIGN KEY ("implemented_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_movement_requests" ADD CONSTRAINT "employee_movement_requests_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_movement_requests" ADD CONSTRAINT "employee_movement_requests_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_orientations" ADD CONSTRAINT "employee_orientations_onboarding_id_onboarding_records_id_fk" FOREIGN KEY ("onboarding_id") REFERENCES "public"."onboarding_records"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_orientations" ADD CONSTRAINT "employee_orientations_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_performance_kras" ADD CONSTRAINT "employee_performance_kras_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_performance_kras" ADD CONSTRAINT "employee_performance_kras_performance_cycle_id_performance_cycles_id_fk" FOREIGN KEY ("performance_cycle_id") REFERENCES "public"."performance_cycles"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_performance_kras" ADD CONSTRAINT "employee_performance_kras_kpi_id_kpi_kra_library_id_fk" FOREIGN KEY ("kpi_id") REFERENCES "public"."kpi_kra_library"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_performance_kras" ADD CONSTRAINT "employee_performance_kras_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_pessi" ADD CONSTRAINT "employee_pessi_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_policy_acknowledgements" ADD CONSTRAINT "employee_policy_acknowledgements_onboarding_id_onboarding_records_id_fk" FOREIGN KEY ("onboarding_id") REFERENCES "public"."onboarding_records"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_policy_acknowledgements" ADD CONSTRAINT "employee_policy_acknowledgements_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_policy_acknowledgements" ADD CONSTRAINT "employee_policy_acknowledgements_policy_id_hr_policies_id_fk" FOREIGN KEY ("policy_id") REFERENCES "public"."hr_policies"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_previous_employment" ADD CONSTRAINT "employee_previous_employment_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_probation_records" ADD CONSTRAINT "employee_probation_records_onboarding_id_onboarding_records_id_fk" FOREIGN KEY ("onboarding_id") REFERENCES "public"."onboarding_records"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_probation_records" ADD CONSTRAINT "employee_probation_records_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_probation_records" ADD CONSTRAINT "employee_probation_records_reporting_manager_employee_id_employees_id_fk" FOREIGN KEY ("reporting_manager_employee_id") REFERENCES "public"."employees"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_probation_records" ADD CONSTRAINT "employee_probation_records_evaluated_by_user_id_users_id_fk" FOREIGN KEY ("evaluated_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_qualifications" ADD CONSTRAINT "employee_qualifications_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_referrals" ADD CONSTRAINT "employee_referrals_referring_employee_id_employees_id_fk" FOREIGN KEY ("referring_employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_referrals" ADD CONSTRAINT "employee_referrals_candidate_id_candidates_id_fk" FOREIGN KEY ("candidate_id") REFERENCES "public"."candidates"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_referrals" ADD CONSTRAINT "employee_referrals_vacancy_id_vacancies_id_fk" FOREIGN KEY ("vacancy_id") REFERENCES "public"."vacancies"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_referrals" ADD CONSTRAINT "employee_referrals_application_id_candidate_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."candidate_applications"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_salary_components" ADD CONSTRAINT "employee_salary_components_compensation_id_employee_compensation_id_fk" FOREIGN KEY ("compensation_id") REFERENCES "public"."employee_compensation"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_salary_components" ADD CONSTRAINT "employee_salary_components_component_id_salary_components_id_fk" FOREIGN KEY ("component_id") REFERENCES "public"."salary_components"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_salary_structures" ADD CONSTRAINT "employee_salary_structures_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_skill_assessments" ADD CONSTRAINT "employee_skill_assessments_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_skill_assessments" ADD CONSTRAINT "employee_skill_assessments_skill_id_skills_master_id_fk" FOREIGN KEY ("skill_id") REFERENCES "public"."skills_master"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_skill_assessments" ADD CONSTRAINT "employee_skill_assessments_assessed_by_employees_id_fk" FOREIGN KEY ("assessed_by") REFERENCES "public"."employees"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_skills" ADD CONSTRAINT "employee_skills_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_status_history" ADD CONSTRAINT "employee_status_history_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_status_history" ADD CONSTRAINT "employee_status_history_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employee_tax_information" ADD CONSTRAINT "employee_tax_information_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employees" ADD CONSTRAINT "employees_employment_type_id_employment_types_id_fk" FOREIGN KEY ("employment_type_id") REFERENCES "public"."employment_types"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employees" ADD CONSTRAINT "employees_employee_category_id_employee_categories_id_fk" FOREIGN KEY ("employee_category_id") REFERENCES "public"."employee_categories"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employees" ADD CONSTRAINT "employees_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employees" ADD CONSTRAINT "employees_location_id_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."locations"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employees" ADD CONSTRAINT "employees_department_id_departments_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."departments"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employees" ADD CONSTRAINT "employees_section_id_sections_id_fk" FOREIGN KEY ("section_id") REFERENCES "public"."sections"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employees" ADD CONSTRAINT "employees_designation_id_designations_id_fk" FOREIGN KEY ("designation_id") REFERENCES "public"."designations"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employees" ADD CONSTRAINT "employees_position_id_job_positions_id_fk" FOREIGN KEY ("position_id") REFERENCES "public"."job_positions"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employees" ADD CONSTRAINT "employees_grade_id_grades_id_fk" FOREIGN KEY ("grade_id") REFERENCES "public"."grades"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employees" ADD CONSTRAINT "employees_cost_centre_id_cost_centres_id_fk" FOREIGN KEY ("cost_centre_id") REFERENCES "public"."cost_centres"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employees" ADD CONSTRAINT "employees_shift_id_shifts_id_fk" FOREIGN KEY ("shift_id") REFERENCES "public"."shifts"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employees" ADD CONSTRAINT "employees_reporting_to_employee_id_employees_id_fk" FOREIGN KEY ("reporting_to_employee_id") REFERENCES "public"."employees"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employees" ADD CONSTRAINT "employees_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employees" ADD CONSTRAINT "employees_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employment_types" ADD CONSTRAINT "employment_types_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "eobi_employee_monthly_contributions" ADD CONSTRAINT "eobi_employee_monthly_contributions_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "eobi_employer_monthly_contributions" ADD CONSTRAINT "eobi_employer_monthly_contributions_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "eobi_employer_monthly_contributions" ADD CONSTRAINT "eobi_employer_monthly_contributions_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "grades" ADD CONSTRAINT "grades_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "grades" ADD CONSTRAINT "grades_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "grades" ADD CONSTRAINT "grades_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "holidays" ADD CONSTRAINT "holidays_calendar_id_work_calendars_id_fk" FOREIGN KEY ("calendar_id") REFERENCES "public"."work_calendars"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "holidays" ADD CONSTRAINT "holidays_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "hr_policies" ADD CONSTRAINT "hr_policies_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "hr_policies" ADD CONSTRAINT "hr_policies_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "hr_policies" ADD CONSTRAINT "hr_policies_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "idp_activities" ADD CONSTRAINT "idp_activities_idp_id_individual_development_plans_id_fk" FOREIGN KEY ("idp_id") REFERENCES "public"."individual_development_plans"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "idp_activities" ADD CONSTRAINT "idp_activities_program_id_training_programs_id_fk" FOREIGN KEY ("program_id") REFERENCES "public"."training_programs"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "increments" ADD CONSTRAINT "increments_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "increments" ADD CONSTRAINT "increments_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "increments" ADD CONSTRAINT "increments_recommended_by_users_id_fk" FOREIGN KEY ("recommended_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "increments" ADD CONSTRAINT "increments_approved_by_users_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "individual_development_plans" ADD CONSTRAINT "individual_development_plans_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "individual_development_plans" ADD CONSTRAINT "individual_development_plans_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "individual_development_plans" ADD CONSTRAINT "individual_development_plans_competency_id_competency_library_id_fk" FOREIGN KEY ("competency_id") REFERENCES "public"."competency_library"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "individual_development_plans" ADD CONSTRAINT "individual_development_plans_mentor_employee_id_employees_id_fk" FOREIGN KEY ("mentor_employee_id") REFERENCES "public"."employees"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "individual_development_plans" ADD CONSTRAINT "individual_development_plans_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "interview_evaluations" ADD CONSTRAINT "interview_evaluations_interview_id_candidate_interviews_id_fk" FOREIGN KEY ("interview_id") REFERENCES "public"."candidate_interviews"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "interview_evaluations" ADD CONSTRAINT "interview_evaluations_evaluator_employee_id_employees_id_fk" FOREIGN KEY ("evaluator_employee_id") REFERENCES "public"."employees"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "interview_evaluations" ADD CONSTRAINT "interview_evaluations_evaluator_user_id_users_id_fk" FOREIGN KEY ("evaluator_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "interview_panel_members" ADD CONSTRAINT "interview_panel_members_interview_id_candidate_interviews_id_fk" FOREIGN KEY ("interview_id") REFERENCES "public"."candidate_interviews"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "interview_panel_members" ADD CONSTRAINT "interview_panel_members_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "job_descriptions" ADD CONSTRAINT "job_descriptions_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "job_descriptions" ADD CONSTRAINT "job_descriptions_position_id_job_positions_id_fk" FOREIGN KEY ("position_id") REFERENCES "public"."job_positions"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "job_descriptions" ADD CONSTRAINT "job_descriptions_designation_id_designations_id_fk" FOREIGN KEY ("designation_id") REFERENCES "public"."designations"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "job_descriptions" ADD CONSTRAINT "job_descriptions_department_id_departments_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."departments"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "job_descriptions" ADD CONSTRAINT "job_descriptions_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "job_positions" ADD CONSTRAINT "job_positions_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "job_positions" ADD CONSTRAINT "job_positions_location_id_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."locations"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "job_positions" ADD CONSTRAINT "job_positions_department_id_departments_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."departments"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "job_positions" ADD CONSTRAINT "job_positions_section_id_sections_id_fk" FOREIGN KEY ("section_id") REFERENCES "public"."sections"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "job_positions" ADD CONSTRAINT "job_positions_designation_id_designations_id_fk" FOREIGN KEY ("designation_id") REFERENCES "public"."designations"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "job_positions" ADD CONSTRAINT "job_positions_grade_id_grades_id_fk" FOREIGN KEY ("grade_id") REFERENCES "public"."grades"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "job_positions" ADD CONSTRAINT "job_positions_reporting_position_id_job_positions_id_fk" FOREIGN KEY ("reporting_position_id") REFERENCES "public"."job_positions"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "job_positions" ADD CONSTRAINT "job_positions_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "job_positions" ADD CONSTRAINT "job_positions_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "kpi_kra_library" ADD CONSTRAINT "kpi_kra_library_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "kpi_kra_library" ADD CONSTRAINT "kpi_kra_library_department_id_departments_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."departments"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "kpi_kra_library" ADD CONSTRAINT "kpi_kra_library_position_id_job_positions_id_fk" FOREIGN KEY ("position_id") REFERENCES "public"."job_positions"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "kpi_kra_library" ADD CONSTRAINT "kpi_kra_library_grade_id_grades_id_fk" FOREIGN KEY ("grade_id") REFERENCES "public"."grades"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "kpi_kra_library" ADD CONSTRAINT "kpi_kra_library_employee_category_id_employee_categories_id_fk" FOREIGN KEY ("employee_category_id") REFERENCES "public"."employee_categories"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "kpi_kra_library" ADD CONSTRAINT "kpi_kra_library_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "leave_accruals" ADD CONSTRAINT "leave_accruals_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "leave_accruals" ADD CONSTRAINT "leave_accruals_leave_year_id_leave_years_id_fk" FOREIGN KEY ("leave_year_id") REFERENCES "public"."leave_years"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "leave_accruals" ADD CONSTRAINT "leave_accruals_processed_by_users_id_fk" FOREIGN KEY ("processed_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "leave_adjustments" ADD CONSTRAINT "leave_adjustments_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "leave_adjustments" ADD CONSTRAINT "leave_adjustments_leave_type_id_leave_types_id_fk" FOREIGN KEY ("leave_type_id") REFERENCES "public"."leave_types"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "leave_adjustments" ADD CONSTRAINT "leave_adjustments_leave_year_id_leave_years_id_fk" FOREIGN KEY ("leave_year_id") REFERENCES "public"."leave_years"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "leave_adjustments" ADD CONSTRAINT "leave_adjustments_adjusted_by_users_id_fk" FOREIGN KEY ("adjusted_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "leave_application_days" ADD CONSTRAINT "leave_application_days_application_id_leave_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."leave_applications"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "leave_applications" ADD CONSTRAINT "leave_applications_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "leave_applications" ADD CONSTRAINT "leave_applications_leave_type_id_leave_types_id_fk" FOREIGN KEY ("leave_type_id") REFERENCES "public"."leave_types"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "leave_applications" ADD CONSTRAINT "leave_applications_leave_year_id_leave_years_id_fk" FOREIGN KEY ("leave_year_id") REFERENCES "public"."leave_years"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "leave_applications" ADD CONSTRAINT "leave_applications_leave_policy_id_leave_policies_id_fk" FOREIGN KEY ("leave_policy_id") REFERENCES "public"."leave_policies"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "leave_applications" ADD CONSTRAINT "leave_applications_cancellation_approved_by_users_id_fk" FOREIGN KEY ("cancellation_approved_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "leave_applications" ADD CONSTRAINT "leave_applications_approved_by_users_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "leave_applications" ADD CONSTRAINT "leave_applications_rejected_by_users_id_fk" FOREIGN KEY ("rejected_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "leave_approval_history" ADD CONSTRAINT "leave_approval_history_application_id_leave_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."leave_applications"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "leave_approval_history" ADD CONSTRAINT "leave_approval_history_approver_id_users_id_fk" FOREIGN KEY ("approver_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "leave_encashments" ADD CONSTRAINT "leave_encashments_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "leave_encashments" ADD CONSTRAINT "leave_encashments_leave_type_id_leave_types_id_fk" FOREIGN KEY ("leave_type_id") REFERENCES "public"."leave_types"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "leave_encashments" ADD CONSTRAINT "leave_encashments_leave_year_id_leave_years_id_fk" FOREIGN KEY ("leave_year_id") REFERENCES "public"."leave_years"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "leave_encashments" ADD CONSTRAINT "leave_encashments_approved_by_users_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "leave_entitlements" ADD CONSTRAINT "leave_entitlements_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "leave_entitlements" ADD CONSTRAINT "leave_entitlements_leave_type_id_leave_types_id_fk" FOREIGN KEY ("leave_type_id") REFERENCES "public"."leave_types"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "leave_entitlements" ADD CONSTRAINT "leave_entitlements_leave_policy_id_leave_policies_id_fk" FOREIGN KEY ("leave_policy_id") REFERENCES "public"."leave_policies"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "leave_entitlements" ADD CONSTRAINT "leave_entitlements_leave_year_id_leave_years_id_fk" FOREIGN KEY ("leave_year_id") REFERENCES "public"."leave_years"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "leave_policies" ADD CONSTRAINT "leave_policies_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "leave_policies" ADD CONSTRAINT "leave_policies_leave_type_id_leave_types_id_fk" FOREIGN KEY ("leave_type_id") REFERENCES "public"."leave_types"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "leave_policies" ADD CONSTRAINT "leave_policies_location_id_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."locations"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "leave_policies" ADD CONSTRAINT "leave_policies_employee_category_id_employee_categories_id_fk" FOREIGN KEY ("employee_category_id") REFERENCES "public"."employee_categories"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "leave_policies" ADD CONSTRAINT "leave_policies_employment_type_id_employment_types_id_fk" FOREIGN KEY ("employment_type_id") REFERENCES "public"."employment_types"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "leave_policies" ADD CONSTRAINT "leave_policies_department_id_departments_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."departments"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "leave_policies" ADD CONSTRAINT "leave_policies_approval_workflow_id_approval_workflows_id_fk" FOREIGN KEY ("approval_workflow_id") REFERENCES "public"."approval_workflows"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "leave_policies" ADD CONSTRAINT "leave_policies_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "leave_transactions" ADD CONSTRAINT "leave_transactions_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "leave_transactions" ADD CONSTRAINT "leave_transactions_leave_type_id_leave_types_id_fk" FOREIGN KEY ("leave_type_id") REFERENCES "public"."leave_types"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "leave_transactions" ADD CONSTRAINT "leave_transactions_leave_year_id_leave_years_id_fk" FOREIGN KEY ("leave_year_id") REFERENCES "public"."leave_years"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "leave_transactions" ADD CONSTRAINT "leave_transactions_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "leave_types" ADD CONSTRAINT "leave_types_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "leave_types" ADD CONSTRAINT "leave_types_applicable_employee_category_id_employee_categories_id_fk" FOREIGN KEY ("applicable_employee_category_id") REFERENCES "public"."employee_categories"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "leave_types" ADD CONSTRAINT "leave_types_applicable_employment_type_id_employment_types_id_fk" FOREIGN KEY ("applicable_employment_type_id") REFERENCES "public"."employment_types"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "leave_types" ADD CONSTRAINT "leave_types_applicable_location_id_locations_id_fk" FOREIGN KEY ("applicable_location_id") REFERENCES "public"."locations"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "leave_types" ADD CONSTRAINT "leave_types_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "leave_years" ADD CONSTRAINT "leave_years_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "leave_years" ADD CONSTRAINT "leave_years_location_id_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."locations"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "leave_years" ADD CONSTRAINT "leave_years_closed_by_users_id_fk" FOREIGN KEY ("closed_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "leave_years" ADD CONSTRAINT "leave_years_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "loan_repayment_schedules" ADD CONSTRAINT "loan_repayment_schedules_loan_id_employee_loans_id_fk" FOREIGN KEY ("loan_id") REFERENCES "public"."employee_loans"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "loan_repayment_schedules" ADD CONSTRAINT "loan_repayment_schedules_payroll_period_id_payroll_periods_id_fk" FOREIGN KEY ("payroll_period_id") REFERENCES "public"."payroll_periods"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "loan_types" ADD CONSTRAINT "loan_types_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "locations" ADD CONSTRAINT "locations_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "locations" ADD CONSTRAINT "locations_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "locations" ADD CONSTRAINT "locations_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "manpower_requisitions" ADD CONSTRAINT "manpower_requisitions_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "manpower_requisitions" ADD CONSTRAINT "manpower_requisitions_location_id_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."locations"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "manpower_requisitions" ADD CONSTRAINT "manpower_requisitions_department_id_departments_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."departments"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "manpower_requisitions" ADD CONSTRAINT "manpower_requisitions_section_id_sections_id_fk" FOREIGN KEY ("section_id") REFERENCES "public"."sections"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "manpower_requisitions" ADD CONSTRAINT "manpower_requisitions_position_id_job_positions_id_fk" FOREIGN KEY ("position_id") REFERENCES "public"."job_positions"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "manpower_requisitions" ADD CONSTRAINT "manpower_requisitions_designation_id_designations_id_fk" FOREIGN KEY ("designation_id") REFERENCES "public"."designations"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "manpower_requisitions" ADD CONSTRAINT "manpower_requisitions_grade_id_grades_id_fk" FOREIGN KEY ("grade_id") REFERENCES "public"."grades"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "manpower_requisitions" ADD CONSTRAINT "manpower_requisitions_employment_type_id_employment_types_id_fk" FOREIGN KEY ("employment_type_id") REFERENCES "public"."employment_types"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "manpower_requisitions" ADD CONSTRAINT "manpower_requisitions_employee_category_id_employee_categories_id_fk" FOREIGN KEY ("employee_category_id") REFERENCES "public"."employee_categories"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "manpower_requisitions" ADD CONSTRAINT "manpower_requisitions_replacement_for_employee_id_employees_id_fk" FOREIGN KEY ("replacement_for_employee_id") REFERENCES "public"."employees"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "manpower_requisitions" ADD CONSTRAINT "manpower_requisitions_requested_by_user_id_users_id_fk" FOREIGN KEY ("requested_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "manpower_requisitions" ADD CONSTRAINT "manpower_requisitions_workflow_id_approval_workflows_id_fk" FOREIGN KEY ("workflow_id") REFERENCES "public"."approval_workflows"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "movement_settings" ADD CONSTRAINT "movement_settings_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "movement_settings" ADD CONSTRAINT "movement_settings_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "notifications" ADD CONSTRAINT "notifications_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "notifications" ADD CONSTRAINT "notifications_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "onboarding_access_requests" ADD CONSTRAINT "onboarding_access_requests_onboarding_id_onboarding_records_id_fk" FOREIGN KEY ("onboarding_id") REFERENCES "public"."onboarding_records"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "onboarding_access_requests" ADD CONSTRAINT "onboarding_access_requests_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "onboarding_access_requests" ADD CONSTRAINT "onboarding_access_requests_requested_by_user_id_users_id_fk" FOREIGN KEY ("requested_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "onboarding_access_requests" ADD CONSTRAINT "onboarding_access_requests_responsible_user_id_users_id_fk" FOREIGN KEY ("responsible_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "onboarding_asset_requests" ADD CONSTRAINT "onboarding_asset_requests_onboarding_id_onboarding_records_id_fk" FOREIGN KEY ("onboarding_id") REFERENCES "public"."onboarding_records"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "onboarding_asset_requests" ADD CONSTRAINT "onboarding_asset_requests_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "onboarding_asset_requests" ADD CONSTRAINT "onboarding_asset_requests_issued_by_user_id_users_id_fk" FOREIGN KEY ("issued_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "onboarding_checklist_configs" ADD CONSTRAINT "onboarding_checklist_configs_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "onboarding_document_verifications" ADD CONSTRAINT "onboarding_document_verifications_onboarding_id_onboarding_records_id_fk" FOREIGN KEY ("onboarding_id") REFERENCES "public"."onboarding_records"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "onboarding_document_verifications" ADD CONSTRAINT "onboarding_document_verifications_candidate_id_candidates_id_fk" FOREIGN KEY ("candidate_id") REFERENCES "public"."candidates"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "onboarding_document_verifications" ADD CONSTRAINT "onboarding_document_verifications_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "onboarding_document_verifications" ADD CONSTRAINT "onboarding_document_verifications_verified_by_user_id_users_id_fk" FOREIGN KEY ("verified_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "onboarding_records" ADD CONSTRAINT "onboarding_records_candidate_id_candidates_id_fk" FOREIGN KEY ("candidate_id") REFERENCES "public"."candidates"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "onboarding_records" ADD CONSTRAINT "onboarding_records_application_id_candidate_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."candidate_applications"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "onboarding_records" ADD CONSTRAINT "onboarding_records_offer_id_candidate_offers_id_fk" FOREIGN KEY ("offer_id") REFERENCES "public"."candidate_offers"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "onboarding_records" ADD CONSTRAINT "onboarding_records_requisition_id_manpower_requisitions_id_fk" FOREIGN KEY ("requisition_id") REFERENCES "public"."manpower_requisitions"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "onboarding_records" ADD CONSTRAINT "onboarding_records_vacancy_id_vacancies_id_fk" FOREIGN KEY ("vacancy_id") REFERENCES "public"."vacancies"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "onboarding_records" ADD CONSTRAINT "onboarding_records_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "onboarding_records" ADD CONSTRAINT "onboarding_records_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "onboarding_records" ADD CONSTRAINT "onboarding_records_location_id_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."locations"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "onboarding_records" ADD CONSTRAINT "onboarding_records_department_id_departments_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."departments"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "onboarding_records" ADD CONSTRAINT "onboarding_records_section_id_sections_id_fk" FOREIGN KEY ("section_id") REFERENCES "public"."sections"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "onboarding_records" ADD CONSTRAINT "onboarding_records_position_id_job_positions_id_fk" FOREIGN KEY ("position_id") REFERENCES "public"."job_positions"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "onboarding_records" ADD CONSTRAINT "onboarding_records_designation_id_designations_id_fk" FOREIGN KEY ("designation_id") REFERENCES "public"."designations"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "onboarding_records" ADD CONSTRAINT "onboarding_records_grade_id_grades_id_fk" FOREIGN KEY ("grade_id") REFERENCES "public"."grades"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "onboarding_records" ADD CONSTRAINT "onboarding_records_employment_type_id_employment_types_id_fk" FOREIGN KEY ("employment_type_id") REFERENCES "public"."employment_types"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "onboarding_records" ADD CONSTRAINT "onboarding_records_employee_category_id_employee_categories_id_fk" FOREIGN KEY ("employee_category_id") REFERENCES "public"."employee_categories"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "onboarding_records" ADD CONSTRAINT "onboarding_records_reporting_manager_employee_id_employees_id_fk" FOREIGN KEY ("reporting_manager_employee_id") REFERENCES "public"."employees"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "onboarding_records" ADD CONSTRAINT "onboarding_records_shift_id_shifts_id_fk" FOREIGN KEY ("shift_id") REFERENCES "public"."shifts"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "onboarding_records" ADD CONSTRAINT "onboarding_records_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "onboarding_records" ADD CONSTRAINT "onboarding_records_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "onboarding_status_history" ADD CONSTRAINT "onboarding_status_history_onboarding_id_onboarding_records_id_fk" FOREIGN KEY ("onboarding_id") REFERENCES "public"."onboarding_records"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "onboarding_status_history" ADD CONSTRAINT "onboarding_status_history_changed_by_user_id_users_id_fk" FOREIGN KEY ("changed_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "onboarding_tasks" ADD CONSTRAINT "onboarding_tasks_onboarding_id_onboarding_records_id_fk" FOREIGN KEY ("onboarding_id") REFERENCES "public"."onboarding_records"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "onboarding_tasks" ADD CONSTRAINT "onboarding_tasks_responsible_user_id_users_id_fk" FOREIGN KEY ("responsible_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "onboarding_tasks" ADD CONSTRAINT "onboarding_tasks_waived_by_user_id_users_id_fk" FOREIGN KEY ("waived_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "onboarding_tasks" ADD CONSTRAINT "onboarding_tasks_completed_by_user_id_users_id_fk" FOREIGN KEY ("completed_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "onboarding_uniform_ppe" ADD CONSTRAINT "onboarding_uniform_ppe_onboarding_id_onboarding_records_id_fk" FOREIGN KEY ("onboarding_id") REFERENCES "public"."onboarding_records"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "onboarding_uniform_ppe" ADD CONSTRAINT "onboarding_uniform_ppe_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "onboarding_uniform_ppe" ADD CONSTRAINT "onboarding_uniform_ppe_issued_by_user_id_users_id_fk" FOREIGN KEY ("issued_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "payroll_adjustments" ADD CONSTRAINT "payroll_adjustments_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "payroll_adjustments" ADD CONSTRAINT "payroll_adjustments_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "payroll_adjustments" ADD CONSTRAINT "payroll_adjustments_payroll_period_id_payroll_periods_id_fk" FOREIGN KEY ("payroll_period_id") REFERENCES "public"."payroll_periods"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "payroll_adjustments" ADD CONSTRAINT "payroll_adjustments_component_id_salary_components_id_fk" FOREIGN KEY ("component_id") REFERENCES "public"."salary_components"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "payroll_adjustments" ADD CONSTRAINT "payroll_adjustments_requested_by_users_id_fk" FOREIGN KEY ("requested_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "payroll_adjustments" ADD CONSTRAINT "payroll_adjustments_approved_by_users_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "payroll_arrears" ADD CONSTRAINT "payroll_arrears_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "payroll_arrears" ADD CONSTRAINT "payroll_arrears_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "payroll_arrears" ADD CONSTRAINT "payroll_arrears_approved_by_users_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "payroll_bonuses" ADD CONSTRAINT "payroll_bonuses_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "payroll_bonuses" ADD CONSTRAINT "payroll_bonuses_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "payroll_bonuses" ADD CONSTRAINT "payroll_bonuses_approved_by_users_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "payroll_commissions" ADD CONSTRAINT "payroll_commissions_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "payroll_commissions" ADD CONSTRAINT "payroll_commissions_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "payroll_commissions" ADD CONSTRAINT "payroll_commissions_approved_by_users_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "payroll_component_results" ADD CONSTRAINT "payroll_component_results_payroll_employee_result_id_payroll_employee_results_id_fk" FOREIGN KEY ("payroll_employee_result_id") REFERENCES "public"."payroll_employee_results"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "payroll_component_results" ADD CONSTRAINT "payroll_component_results_payroll_period_id_payroll_periods_id_fk" FOREIGN KEY ("payroll_period_id") REFERENCES "public"."payroll_periods"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "payroll_component_results" ADD CONSTRAINT "payroll_component_results_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "payroll_component_results" ADD CONSTRAINT "payroll_component_results_component_id_salary_components_id_fk" FOREIGN KEY ("component_id") REFERENCES "public"."salary_components"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "payroll_employee_results" ADD CONSTRAINT "payroll_employee_results_payroll_period_id_payroll_periods_id_fk" FOREIGN KEY ("payroll_period_id") REFERENCES "public"."payroll_periods"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "payroll_employee_results" ADD CONSTRAINT "payroll_employee_results_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "payroll_employee_results" ADD CONSTRAINT "payroll_employee_results_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "payroll_employee_results" ADD CONSTRAINT "payroll_employee_results_department_id_departments_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."departments"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "payroll_employee_results" ADD CONSTRAINT "payroll_employee_results_designation_id_designations_id_fk" FOREIGN KEY ("designation_id") REFERENCES "public"."designations"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "payroll_incentives" ADD CONSTRAINT "payroll_incentives_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "payroll_incentives" ADD CONSTRAINT "payroll_incentives_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "payroll_incentives" ADD CONSTRAINT "payroll_incentives_approved_by_users_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "payroll_loan_deductions" ADD CONSTRAINT "payroll_loan_deductions_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "payroll_loan_deductions" ADD CONSTRAINT "payroll_loan_deductions_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "payroll_periods" ADD CONSTRAINT "payroll_periods_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "payroll_periods" ADD CONSTRAINT "payroll_periods_reopened_by_users_id_fk" FOREIGN KEY ("reopened_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "payroll_periods" ADD CONSTRAINT "payroll_periods_processed_by_users_id_fk" FOREIGN KEY ("processed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "payroll_periods" ADD CONSTRAINT "payroll_periods_approved_by_users_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "payroll_periods" ADD CONSTRAINT "payroll_periods_finalized_by_users_id_fk" FOREIGN KEY ("finalized_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "payroll_processing_logs" ADD CONSTRAINT "payroll_processing_logs_payroll_period_id_payroll_periods_id_fk" FOREIGN KEY ("payroll_period_id") REFERENCES "public"."payroll_periods"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "payroll_processing_logs" ADD CONSTRAINT "payroll_processing_logs_performed_by_users_id_fk" FOREIGN KEY ("performed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "payroll_settings" ADD CONSTRAINT "payroll_settings_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "payroll_tax_slabs" ADD CONSTRAINT "payroll_tax_slabs_tax_rule_id_payroll_tax_rules_id_fk" FOREIGN KEY ("tax_rule_id") REFERENCES "public"."payroll_tax_rules"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "payslips" ADD CONSTRAINT "payslips_payroll_period_id_payroll_periods_id_fk" FOREIGN KEY ("payroll_period_id") REFERENCES "public"."payroll_periods"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "payslips" ADD CONSTRAINT "payslips_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "payslips" ADD CONSTRAINT "payslips_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "payslips" ADD CONSTRAINT "payslips_department_id_departments_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."departments"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "payslips" ADD CONSTRAINT "payslips_designation_id_designations_id_fk" FOREIGN KEY ("designation_id") REFERENCES "public"."designations"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "performance_calibrations" ADD CONSTRAINT "performance_calibrations_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "performance_calibrations" ADD CONSTRAINT "performance_calibrations_performance_cycle_id_performance_cycles_id_fk" FOREIGN KEY ("performance_cycle_id") REFERENCES "public"."performance_cycles"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "performance_calibrations" ADD CONSTRAINT "performance_calibrations_review_id_performance_reviews_id_fk" FOREIGN KEY ("review_id") REFERENCES "public"."performance_reviews"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "performance_calibrations" ADD CONSTRAINT "performance_calibrations_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "performance_calibrations" ADD CONSTRAINT "performance_calibrations_calibrated_by_users_id_fk" FOREIGN KEY ("calibrated_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "performance_cycles" ADD CONSTRAINT "performance_cycles_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "performance_cycles" ADD CONSTRAINT "performance_cycles_location_id_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."locations"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "performance_cycles" ADD CONSTRAINT "performance_cycles_department_id_departments_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."departments"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "performance_cycles" ADD CONSTRAINT "performance_cycles_employee_category_id_employee_categories_id_fk" FOREIGN KEY ("employee_category_id") REFERENCES "public"."employee_categories"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "performance_cycles" ADD CONSTRAINT "performance_cycles_grade_id_grades_id_fk" FOREIGN KEY ("grade_id") REFERENCES "public"."grades"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "performance_cycles" ADD CONSTRAINT "performance_cycles_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "performance_cycles" ADD CONSTRAINT "performance_cycles_approved_by_users_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "performance_goals" ADD CONSTRAINT "performance_goals_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "performance_goals" ADD CONSTRAINT "performance_goals_performance_cycle_id_performance_cycles_id_fk" FOREIGN KEY ("performance_cycle_id") REFERENCES "public"."performance_cycles"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "performance_goals" ADD CONSTRAINT "performance_goals_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "performance_improvement_plans" ADD CONSTRAINT "performance_improvement_plans_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "performance_improvement_plans" ADD CONSTRAINT "performance_improvement_plans_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "performance_improvement_plans" ADD CONSTRAINT "performance_improvement_plans_performance_cycle_id_performance_cycles_id_fk" FOREIGN KEY ("performance_cycle_id") REFERENCES "public"."performance_cycles"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "performance_improvement_plans" ADD CONSTRAINT "performance_improvement_plans_supervisor_employee_id_employees_id_fk" FOREIGN KEY ("supervisor_employee_id") REFERENCES "public"."employees"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "performance_improvement_plans" ADD CONSTRAINT "performance_improvement_plans_hr_responsible_user_id_users_id_fk" FOREIGN KEY ("hr_responsible_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "performance_improvement_plans" ADD CONSTRAINT "performance_improvement_plans_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "performance_increment_recommendations" ADD CONSTRAINT "performance_increment_recommendations_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "performance_increment_recommendations" ADD CONSTRAINT "performance_increment_recommendations_performance_cycle_id_performance_cycles_id_fk" FOREIGN KEY ("performance_cycle_id") REFERENCES "public"."performance_cycles"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "performance_increment_recommendations" ADD CONSTRAINT "performance_increment_recommendations_review_id_performance_reviews_id_fk" FOREIGN KEY ("review_id") REFERENCES "public"."performance_reviews"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "performance_increment_recommendations" ADD CONSTRAINT "performance_increment_recommendations_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "performance_increment_recommendations" ADD CONSTRAINT "performance_increment_recommendations_current_grade_id_grades_id_fk" FOREIGN KEY ("current_grade_id") REFERENCES "public"."grades"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "performance_increment_recommendations" ADD CONSTRAINT "performance_increment_recommendations_current_designation_id_designations_id_fk" FOREIGN KEY ("current_designation_id") REFERENCES "public"."designations"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "performance_increment_recommendations" ADD CONSTRAINT "performance_increment_recommendations_approved_by_users_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "performance_increment_recommendations" ADD CONSTRAINT "performance_increment_recommendations_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "performance_promotion_recommendations" ADD CONSTRAINT "performance_promotion_recommendations_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "performance_promotion_recommendations" ADD CONSTRAINT "performance_promotion_recommendations_performance_cycle_id_performance_cycles_id_fk" FOREIGN KEY ("performance_cycle_id") REFERENCES "public"."performance_cycles"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "performance_promotion_recommendations" ADD CONSTRAINT "performance_promotion_recommendations_review_id_performance_reviews_id_fk" FOREIGN KEY ("review_id") REFERENCES "public"."performance_reviews"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "performance_promotion_recommendations" ADD CONSTRAINT "performance_promotion_recommendations_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "performance_promotion_recommendations" ADD CONSTRAINT "performance_promotion_recommendations_current_position_id_job_positions_id_fk" FOREIGN KEY ("current_position_id") REFERENCES "public"."job_positions"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "performance_promotion_recommendations" ADD CONSTRAINT "performance_promotion_recommendations_current_designation_id_designations_id_fk" FOREIGN KEY ("current_designation_id") REFERENCES "public"."designations"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "performance_promotion_recommendations" ADD CONSTRAINT "performance_promotion_recommendations_current_grade_id_grades_id_fk" FOREIGN KEY ("current_grade_id") REFERENCES "public"."grades"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "performance_promotion_recommendations" ADD CONSTRAINT "performance_promotion_recommendations_proposed_position_id_job_positions_id_fk" FOREIGN KEY ("proposed_position_id") REFERENCES "public"."job_positions"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "performance_promotion_recommendations" ADD CONSTRAINT "performance_promotion_recommendations_proposed_designation_id_designations_id_fk" FOREIGN KEY ("proposed_designation_id") REFERENCES "public"."designations"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "performance_promotion_recommendations" ADD CONSTRAINT "performance_promotion_recommendations_proposed_grade_id_grades_id_fk" FOREIGN KEY ("proposed_grade_id") REFERENCES "public"."grades"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "performance_promotion_recommendations" ADD CONSTRAINT "performance_promotion_recommendations_approved_by_users_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "performance_promotion_recommendations" ADD CONSTRAINT "performance_promotion_recommendations_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "performance_review_items" ADD CONSTRAINT "performance_review_items_review_id_performance_reviews_id_fk" FOREIGN KEY ("review_id") REFERENCES "public"."performance_reviews"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "performance_reviews" ADD CONSTRAINT "performance_reviews_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "performance_reviews" ADD CONSTRAINT "performance_reviews_performance_cycle_id_performance_cycles_id_fk" FOREIGN KEY ("performance_cycle_id") REFERENCES "public"."performance_cycles"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "performance_reviews" ADD CONSTRAINT "performance_reviews_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "performance_reviews" ADD CONSTRAINT "performance_reviews_template_id_performance_templates_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."performance_templates"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "performance_reviews" ADD CONSTRAINT "performance_reviews_supervisor_employee_id_employees_id_fk" FOREIGN KEY ("supervisor_employee_id") REFERENCES "public"."employees"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "performance_reviews" ADD CONSTRAINT "performance_reviews_hod_employee_id_employees_id_fk" FOREIGN KEY ("hod_employee_id") REFERENCES "public"."employees"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "performance_reviews" ADD CONSTRAINT "performance_reviews_finalized_by_users_id_fk" FOREIGN KEY ("finalized_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "performance_reviews" ADD CONSTRAINT "performance_reviews_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "performance_settings" ADD CONSTRAINT "performance_settings_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "performance_settings" ADD CONSTRAINT "performance_settings_default_rating_scale_id_rating_scales_id_fk" FOREIGN KEY ("default_rating_scale_id") REFERENCES "public"."rating_scales"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "performance_template_sections" ADD CONSTRAINT "performance_template_sections_template_id_performance_templates_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."performance_templates"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "performance_templates" ADD CONSTRAINT "performance_templates_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "performance_templates" ADD CONSTRAINT "performance_templates_grade_id_grades_id_fk" FOREIGN KEY ("grade_id") REFERENCES "public"."grades"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "performance_templates" ADD CONSTRAINT "performance_templates_employee_category_id_employee_categories_id_fk" FOREIGN KEY ("employee_category_id") REFERENCES "public"."employee_categories"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "performance_templates" ADD CONSTRAINT "performance_templates_department_id_departments_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."departments"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "performance_templates" ADD CONSTRAINT "performance_templates_rating_scale_id_rating_scales_id_fk" FOREIGN KEY ("rating_scale_id") REFERENCES "public"."rating_scales"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "performance_templates" ADD CONSTRAINT "performance_templates_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "pessi_employee_monthly_contributions" ADD CONSTRAINT "pessi_employee_monthly_contributions_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "pessi_employer_monthly_contributions" ADD CONSTRAINT "pessi_employer_monthly_contributions_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "pessi_employer_monthly_contributions" ADD CONSTRAINT "pessi_employer_monthly_contributions_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "pip_milestones" ADD CONSTRAINT "pip_milestones_pip_id_performance_improvement_plans_id_fk" FOREIGN KEY ("pip_id") REFERENCES "public"."performance_improvement_plans"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "pre_employment_checklists" ADD CONSTRAINT "pre_employment_checklists_application_id_candidate_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."candidate_applications"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "pre_employment_checklists" ADD CONSTRAINT "pre_employment_checklists_candidate_id_candidates_id_fk" FOREIGN KEY ("candidate_id") REFERENCES "public"."candidates"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "pre_employment_checklists" ADD CONSTRAINT "pre_employment_checklists_verified_by_user_id_users_id_fk" FOREIGN KEY ("verified_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "pre_employment_checklists" ADD CONSTRAINT "pre_employment_checklists_override_by_user_id_users_id_fk" FOREIGN KEY ("override_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "rating_scale_bands" ADD CONSTRAINT "rating_scale_bands_rating_scale_id_rating_scales_id_fk" FOREIGN KEY ("rating_scale_id") REFERENCES "public"."rating_scales"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "rating_scales" ADD CONSTRAINT "rating_scales_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "rating_scales" ADD CONSTRAINT "rating_scales_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "recruitment_agencies" ADD CONSTRAINT "recruitment_agencies_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "reporting_hierarchies" ADD CONSTRAINT "reporting_hierarchies_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "reporting_hierarchies" ADD CONSTRAINT "reporting_hierarchies_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "reporting_hierarchies" ADD CONSTRAINT "reporting_hierarchies_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "requisition_approvals" ADD CONSTRAINT "requisition_approvals_requisition_id_manpower_requisitions_id_fk" FOREIGN KEY ("requisition_id") REFERENCES "public"."manpower_requisitions"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "requisition_approvals" ADD CONSTRAINT "requisition_approvals_approver_user_id_users_id_fk" FOREIGN KEY ("approver_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_role_id_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "public"."roles"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_permission_id_permissions_id_fk" FOREIGN KEY ("permission_id") REFERENCES "public"."permissions"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "roles" ADD CONSTRAINT "roles_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "roles" ADD CONSTRAINT "roles_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "salary_advances" ADD CONSTRAINT "salary_advances_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "salary_advances" ADD CONSTRAINT "salary_advances_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "salary_advances" ADD CONSTRAINT "salary_advances_approved_by_users_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "salary_components" ADD CONSTRAINT "salary_components_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "salary_revisions" ADD CONSTRAINT "salary_revisions_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "salary_revisions" ADD CONSTRAINT "salary_revisions_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "salary_revisions" ADD CONSTRAINT "salary_revisions_previous_structure_id_salary_structures_id_fk" FOREIGN KEY ("previous_structure_id") REFERENCES "public"."salary_structures"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "salary_revisions" ADD CONSTRAINT "salary_revisions_new_structure_id_salary_structures_id_fk" FOREIGN KEY ("new_structure_id") REFERENCES "public"."salary_structures"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "salary_revisions" ADD CONSTRAINT "salary_revisions_recommended_by_users_id_fk" FOREIGN KEY ("recommended_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "salary_revisions" ADD CONSTRAINT "salary_revisions_approved_by_users_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "salary_slips" ADD CONSTRAINT "salary_slips_payroll_period_id_payroll_periods_id_fk" FOREIGN KEY ("payroll_period_id") REFERENCES "public"."payroll_periods"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "salary_slips" ADD CONSTRAINT "salary_slips_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "salary_slips" ADD CONSTRAINT "salary_slips_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "salary_structure_components" ADD CONSTRAINT "salary_structure_components_salary_structure_id_salary_structures_id_fk" FOREIGN KEY ("salary_structure_id") REFERENCES "public"."salary_structures"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "salary_structure_components" ADD CONSTRAINT "salary_structure_components_component_id_salary_components_id_fk" FOREIGN KEY ("component_id") REFERENCES "public"."salary_components"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "salary_structures" ADD CONSTRAINT "salary_structures_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "salary_structures" ADD CONSTRAINT "salary_structures_grade_id_grades_id_fk" FOREIGN KEY ("grade_id") REFERENCES "public"."grades"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "sections" ADD CONSTRAINT "sections_department_id_departments_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."departments"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "sections" ADD CONSTRAINT "sections_location_id_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."locations"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "sections" ADD CONSTRAINT "sections_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "sections" ADD CONSTRAINT "sections_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "shift_rosters" ADD CONSTRAINT "shift_rosters_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "shift_rosters" ADD CONSTRAINT "shift_rosters_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "shift_rosters" ADD CONSTRAINT "shift_rosters_shift_id_shifts_id_fk" FOREIGN KEY ("shift_id") REFERENCES "public"."shifts"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "shift_rosters" ADD CONSTRAINT "shift_rosters_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "shift_rosters" ADD CONSTRAINT "shift_rosters_approved_by_users_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "shifts" ADD CONSTRAINT "shifts_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "shifts" ADD CONSTRAINT "shifts_location_id_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."locations"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "shifts" ADD CONSTRAINT "shifts_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "shifts" ADD CONSTRAINT "shifts_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "skills_master" ADD CONSTRAINT "skills_master_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "skills_master" ADD CONSTRAINT "skills_master_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "succession_candidates" ADD CONSTRAINT "succession_candidates_critical_position_id_succession_critical_positions_id_fk" FOREIGN KEY ("critical_position_id") REFERENCES "public"."succession_critical_positions"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "succession_candidates" ADD CONSTRAINT "succession_candidates_candidate_employee_id_employees_id_fk" FOREIGN KEY ("candidate_employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "succession_candidates" ADD CONSTRAINT "succession_candidates_idp_id_individual_development_plans_id_fk" FOREIGN KEY ("idp_id") REFERENCES "public"."individual_development_plans"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "succession_candidates" ADD CONSTRAINT "succession_candidates_assessed_by_users_id_fk" FOREIGN KEY ("assessed_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "succession_critical_positions" ADD CONSTRAINT "succession_critical_positions_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "succession_critical_positions" ADD CONSTRAINT "succession_critical_positions_position_id_job_positions_id_fk" FOREIGN KEY ("position_id") REFERENCES "public"."job_positions"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "succession_critical_positions" ADD CONSTRAINT "succession_critical_positions_location_id_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."locations"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "succession_critical_positions" ADD CONSTRAINT "succession_critical_positions_department_id_departments_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."departments"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "succession_critical_positions" ADD CONSTRAINT "succession_critical_positions_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "system_settings" ADD CONSTRAINT "system_settings_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "training_attendance" ADD CONSTRAINT "training_attendance_session_id_training_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."training_sessions"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "training_attendance" ADD CONSTRAINT "training_attendance_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "training_attendance" ADD CONSTRAINT "training_attendance_verified_by_users_id_fk" FOREIGN KEY ("verified_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "training_certifications" ADD CONSTRAINT "training_certifications_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "training_certifications" ADD CONSTRAINT "training_certifications_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "training_certifications" ADD CONSTRAINT "training_certifications_program_id_training_programs_id_fk" FOREIGN KEY ("program_id") REFERENCES "public"."training_programs"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "training_certifications" ADD CONSTRAINT "training_certifications_session_id_training_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."training_sessions"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "training_certifications" ADD CONSTRAINT "training_certifications_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "training_costs" ADD CONSTRAINT "training_costs_session_id_training_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."training_sessions"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "training_costs" ADD CONSTRAINT "training_costs_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "training_evaluations" ADD CONSTRAINT "training_evaluations_session_id_training_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."training_sessions"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "training_evaluations" ADD CONSTRAINT "training_evaluations_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "training_needs" ADD CONSTRAINT "training_needs_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "training_needs" ADD CONSTRAINT "training_needs_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "training_needs" ADD CONSTRAINT "training_needs_department_id_departments_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."departments"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "training_needs" ADD CONSTRAINT "training_needs_position_id_job_positions_id_fk" FOREIGN KEY ("position_id") REFERENCES "public"."job_positions"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "training_needs" ADD CONSTRAINT "training_needs_grade_id_grades_id_fk" FOREIGN KEY ("grade_id") REFERENCES "public"."grades"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "training_needs" ADD CONSTRAINT "training_needs_competency_id_competency_library_id_fk" FOREIGN KEY ("competency_id") REFERENCES "public"."competency_library"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "training_needs" ADD CONSTRAINT "training_needs_recommended_program_id_training_programs_id_fk" FOREIGN KEY ("recommended_program_id") REFERENCES "public"."training_programs"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "training_needs" ADD CONSTRAINT "training_needs_recommended_by_employees_id_fk" FOREIGN KEY ("recommended_by") REFERENCES "public"."employees"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "training_needs" ADD CONSTRAINT "training_needs_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "training_participants" ADD CONSTRAINT "training_participants_session_id_training_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."training_sessions"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "training_participants" ADD CONSTRAINT "training_participants_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "training_participants" ADD CONSTRAINT "training_participants_nominated_by_users_id_fk" FOREIGN KEY ("nominated_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "training_programs" ADD CONSTRAINT "training_programs_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "training_programs" ADD CONSTRAINT "training_programs_applicable_grade_id_grades_id_fk" FOREIGN KEY ("applicable_grade_id") REFERENCES "public"."grades"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "training_programs" ADD CONSTRAINT "training_programs_applicable_department_id_departments_id_fk" FOREIGN KEY ("applicable_department_id") REFERENCES "public"."departments"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "training_programs" ADD CONSTRAINT "training_programs_applicable_category_id_employee_categories_id_fk" FOREIGN KEY ("applicable_category_id") REFERENCES "public"."employee_categories"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "training_programs" ADD CONSTRAINT "training_programs_competency_id_competency_library_id_fk" FOREIGN KEY ("competency_id") REFERENCES "public"."competency_library"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "training_programs" ADD CONSTRAINT "training_programs_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "training_providers" ADD CONSTRAINT "training_providers_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "training_providers" ADD CONSTRAINT "training_providers_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "training_requests" ADD CONSTRAINT "training_requests_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "training_requests" ADD CONSTRAINT "training_requests_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "training_requests" ADD CONSTRAINT "training_requests_need_id_training_needs_id_fk" FOREIGN KEY ("need_id") REFERENCES "public"."training_needs"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "training_requests" ADD CONSTRAINT "training_requests_program_id_training_programs_id_fk" FOREIGN KEY ("program_id") REFERENCES "public"."training_programs"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "training_requests" ADD CONSTRAINT "training_requests_approved_by_users_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "training_requests" ADD CONSTRAINT "training_requests_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "training_sessions" ADD CONSTRAINT "training_sessions_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "training_sessions" ADD CONSTRAINT "training_sessions_program_id_training_programs_id_fk" FOREIGN KEY ("program_id") REFERENCES "public"."training_programs"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "training_sessions" ADD CONSTRAINT "training_sessions_trainer_id_training_trainers_id_fk" FOREIGN KEY ("trainer_id") REFERENCES "public"."training_trainers"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "training_sessions" ADD CONSTRAINT "training_sessions_provider_id_training_providers_id_fk" FOREIGN KEY ("provider_id") REFERENCES "public"."training_providers"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "training_sessions" ADD CONSTRAINT "training_sessions_location_id_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."locations"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "training_sessions" ADD CONSTRAINT "training_sessions_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "training_settings" ADD CONSTRAINT "training_settings_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "training_settings" ADD CONSTRAINT "training_settings_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "training_trainers" ADD CONSTRAINT "training_trainers_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "training_trainers" ADD CONSTRAINT "training_trainers_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "training_trainers" ADD CONSTRAINT "training_trainers_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_role_id_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "public"."roles"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_assigned_by_users_id_fk" FOREIGN KEY ("assigned_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "vacancies" ADD CONSTRAINT "vacancies_requisition_id_manpower_requisitions_id_fk" FOREIGN KEY ("requisition_id") REFERENCES "public"."manpower_requisitions"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "vacancies" ADD CONSTRAINT "vacancies_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "vacancies" ADD CONSTRAINT "vacancies_location_id_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."locations"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "vacancies" ADD CONSTRAINT "vacancies_department_id_departments_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."departments"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "vacancies" ADD CONSTRAINT "vacancies_section_id_sections_id_fk" FOREIGN KEY ("section_id") REFERENCES "public"."sections"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "vacancies" ADD CONSTRAINT "vacancies_position_id_job_positions_id_fk" FOREIGN KEY ("position_id") REFERENCES "public"."job_positions"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "vacancies" ADD CONSTRAINT "vacancies_designation_id_designations_id_fk" FOREIGN KEY ("designation_id") REFERENCES "public"."designations"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "vacancies" ADD CONSTRAINT "vacancies_grade_id_grades_id_fk" FOREIGN KEY ("grade_id") REFERENCES "public"."grades"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "vacancies" ADD CONSTRAINT "vacancies_jd_id_job_descriptions_id_fk" FOREIGN KEY ("jd_id") REFERENCES "public"."job_descriptions"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "vacancies" ADD CONSTRAINT "vacancies_recruiter_user_id_users_id_fk" FOREIGN KEY ("recruiter_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "weekly_off_rules" ADD CONSTRAINT "weekly_off_rules_calendar_id_work_calendars_id_fk" FOREIGN KEY ("calendar_id") REFERENCES "public"."work_calendars"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "work_calendars" ADD CONSTRAINT "work_calendars_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "work_calendars" ADD CONSTRAINT "work_calendars_location_id_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."locations"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "work_calendars" ADD CONSTRAINT "work_calendars_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "work_calendars" ADD CONSTRAINT "work_calendars_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN invalid_foreign_key THEN null;
  WHEN undefined_table THEN null;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS "uq_workflow_level_order" ON "approval_levels" USING btree ("workflow_id","level_order");

CREATE UNIQUE INDEX IF NOT EXISTS "uq_company_period_code" ON "attendance_periods" USING btree ("company_id","period_code");

CREATE UNIQUE INDEX IF NOT EXISTS "uq_company_competency_code" ON "competency_library" USING btree ("company_id","competency_code");

CREATE UNIQUE INDEX IF NOT EXISTS "uq_company_cost_centre_code" ON "cost_centres" USING btree ("company_id","cost_centre_code");

CREATE UNIQUE INDEX IF NOT EXISTS "uq_emp_attendance_date" ON "daily_attendance" USING btree ("employee_id","attendance_date");

CREATE UNIQUE INDEX IF NOT EXISTS "uq_company_department_code" ON "departments" USING btree ("company_id","department_code");

CREATE UNIQUE INDEX IF NOT EXISTS "uq_company_designation_code" ON "designations" USING btree ("company_id","designation_code");

CREATE UNIQUE INDEX IF NOT EXISTS "uq_company_template_version" ON "document_templates" USING btree ("company_id","template_code","version");

CREATE UNIQUE INDEX IF NOT EXISTS "uq_company_category_code" ON "employee_categories" USING btree ("company_id","category_code");

CREATE UNIQUE INDEX IF NOT EXISTS "uq_company_movement_request_number" ON "employee_movement_requests" USING btree ("company_id","request_number");

CREATE UNIQUE INDEX IF NOT EXISTS "uq_emp_policy_version" ON "employee_policy_acknowledgements" USING btree ("employee_id","policy_id","policy_version");

CREATE UNIQUE INDEX IF NOT EXISTS "uq_emp_skill_item" ON "employee_skill_assessments" USING btree ("employee_id","skill_id");

CREATE UNIQUE INDEX IF NOT EXISTS "uq_company_employment_type_code" ON "employment_types" USING btree ("company_id","type_code");

CREATE UNIQUE INDEX IF NOT EXISTS "uq_company_grade_code" ON "grades" USING btree ("company_id","grade_code");

CREATE UNIQUE INDEX IF NOT EXISTS "uq_company_policy_version" ON "hr_policies" USING btree ("company_id","policy_code","version");

CREATE UNIQUE INDEX IF NOT EXISTS "uq_company_jd_version" ON "job_descriptions" USING btree ("company_id","jd_code","version");

CREATE UNIQUE INDEX IF NOT EXISTS "uq_company_position_code" ON "job_positions" USING btree ("company_id","position_code");

CREATE UNIQUE INDEX IF NOT EXISTS "uq_company_kpi_code" ON "kpi_kra_library" USING btree ("company_id","code");

CREATE UNIQUE INDEX IF NOT EXISTS "uq_emp_type_year_entitlement" ON "leave_entitlements" USING btree ("employee_id","leave_type_id","leave_year_id");

CREATE UNIQUE INDEX IF NOT EXISTS "uq_company_policy_code" ON "leave_policies" USING btree ("company_id","policy_code");

CREATE UNIQUE INDEX IF NOT EXISTS "uq_company_leave_code" ON "leave_types" USING btree ("company_id","leave_code");

CREATE UNIQUE INDEX IF NOT EXISTS "uq_company_leave_year_code" ON "leave_years" USING btree ("company_id","year_code");

CREATE UNIQUE INDEX IF NOT EXISTS "uq_company_location_code" ON "locations" USING btree ("company_id","location_code");

CREATE UNIQUE INDEX IF NOT EXISTS "uq_movement_settings_company" ON "movement_settings" USING btree ("company_id");

CREATE UNIQUE INDEX IF NOT EXISTS "uq_company_cycle_code" ON "performance_cycles" USING btree ("company_id","cycle_code");

CREATE UNIQUE INDEX IF NOT EXISTS "uq_emp_perf_cycle_review" ON "performance_reviews" USING btree ("employee_id","performance_cycle_id");

CREATE UNIQUE INDEX IF NOT EXISTS "uq_company_perf_template_code" ON "performance_templates" USING btree ("company_id","template_code");

CREATE UNIQUE INDEX IF NOT EXISTS "uq_company_rating_scale_code" ON "rating_scales" USING btree ("company_id","scale_code");

CREATE UNIQUE INDEX IF NOT EXISTS "uq_role_permission" ON "role_permissions" USING btree ("role_id","permission_id");

CREATE UNIQUE INDEX IF NOT EXISTS "uq_dept_section_code" ON "sections" USING btree ("department_id","section_code");

CREATE UNIQUE INDEX IF NOT EXISTS "uq_emp_roster_date_drizzle" ON "shift_rosters" USING btree ("employee_id","roster_date");

CREATE UNIQUE INDEX IF NOT EXISTS "uq_company_shift_code" ON "shifts" USING btree ("company_id","shift_code");

CREATE UNIQUE INDEX IF NOT EXISTS "uq_company_skill_code" ON "skills_master" USING btree ("company_id","skill_code");

CREATE UNIQUE INDEX IF NOT EXISTS "uq_crit_pos_candidate" ON "succession_candidates" USING btree ("critical_position_id","candidate_employee_id");

CREATE UNIQUE INDEX IF NOT EXISTS "uq_company_critical_position" ON "succession_critical_positions" USING btree ("company_id","position_id");

CREATE UNIQUE INDEX IF NOT EXISTS "uq_company_setting_key" ON "system_settings" USING btree ("company_id","setting_key");

CREATE UNIQUE INDEX IF NOT EXISTS "uq_session_emp_attendance_date" ON "training_attendance" USING btree ("session_id","employee_id","attendance_date");

CREATE UNIQUE INDEX IF NOT EXISTS "uq_company_cert_number" ON "training_certifications" USING btree ("company_id","certificate_number");

CREATE UNIQUE INDEX IF NOT EXISTS "uq_session_emp_eval_type" ON "training_evaluations" USING btree ("session_id","employee_id","evaluator_type");

CREATE UNIQUE INDEX IF NOT EXISTS "uq_session_employee_participant" ON "training_participants" USING btree ("session_id","employee_id");

CREATE UNIQUE INDEX IF NOT EXISTS "uq_company_training_program_code" ON "training_programs" USING btree ("company_id","program_code");

CREATE UNIQUE INDEX IF NOT EXISTS "uq_company_provider_code" ON "training_providers" USING btree ("company_id","provider_code");

CREATE UNIQUE INDEX IF NOT EXISTS "uq_company_training_request_code" ON "training_requests" USING btree ("company_id","request_code");

CREATE UNIQUE INDEX IF NOT EXISTS "uq_company_session_code" ON "training_sessions" USING btree ("company_id","session_code");

CREATE UNIQUE INDEX IF NOT EXISTS "uq_training_settings_company" ON "training_settings" USING btree ("company_id");

CREATE UNIQUE INDEX IF NOT EXISTS "uq_user_role_company" ON "user_roles" USING btree ("user_id","role_id","company_id");

CREATE UNIQUE INDEX IF NOT EXISTS "uq_company_calendar_year" ON "work_calendars" USING btree ("company_id","calendar_code","calendar_year");

