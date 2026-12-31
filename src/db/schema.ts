import { relations, sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  time,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

// ==========================================
// 1. SYSTEM FOUNDATION: USERS & AUTH
// ==========================================

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  uid: varchar('uid', { length: 128 }).notNull().unique(), // Firebase Auth UID
  email: varchar('email', { length: 255 }).notNull().unique(),
  firstName: varchar('first_name', { length: 100 }).notNull(),
  lastName: varchar('last_name', { length: 100 }).notNull(),
  phone: varchar('phone', { length: 50 }),
  status: varchar('status', { length: 20 }).notNull().default('ACTIVE'), // ACTIVE, INACTIVE, SUSPENDED, LOCKED
  isSuperAdmin: boolean('is_super_admin').notNull().default(false),
  employeeId: uuid('employee_id'),
  companyId: uuid('company_id'),
  locationId: uuid('location_id'),
  departmentId: uuid('department_id'),
  dataScope: varchar('data_scope', { length: 30 }).notNull().default('COMPANY'), // OWN, DIRECT_REPORTS, DEPARTMENT, LOCATION, COMPANY, ALL
  lastLoginAt: timestamp('last_login_at', { withTimezone: true }),
  passwordHash: varchar('password_hash', { length: 255 }),
  lastPasswordChangeAt: timestamp('last_password_change_at', { withTimezone: true }),
  failedLoginAttempts: integer('failed_login_attempts').notNull().default(0),
  lockedUntil: timestamp('locked_until', { withTimezone: true }),
  forcePasswordChange: boolean('force_password_change').notNull().default(false),
  notes: text('notes'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  createdBy: uuid('created_by'),
  updatedBy: uuid('updated_by'),
});

// ==========================================
// 1. SYSTEM FOUNDATION: ROLES & PERMISSIONS
// ==========================================

export const roles = pgTable('roles', {
  id: uuid('id').primaryKey().defaultRandom(),
  roleCode: varchar('role_code', { length: 50 }).notNull().unique(),
  roleName: varchar('role_name', { length: 100 }).notNull(),
  description: text('description'),
  isSystemRole: boolean('is_system_role').notNull().default(false),
  status: varchar('status', { length: 20 }).notNull().default('ACTIVE'), // ACTIVE, INACTIVE
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  createdBy: uuid('created_by').references(() => users.id),
  updatedBy: uuid('updated_by').references(() => users.id),
});

export const permissions = pgTable('permissions', {
  id: uuid('id').primaryKey().defaultRandom(),
  module: varchar('module', { length: 50 }).notNull(), // org, security, etc.
  permissionCode: varchar('permission_code', { length: 100 }).notNull().unique(),
  permissionName: varchar('permission_name', { length: 150 }).notNull(),
  description: text('description'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const userRoles = pgTable('user_roles', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  roleId: uuid('role_id').notNull().references(() => roles.id, { onDelete: 'restrict' }),
  companyId: uuid('company_id'),
  assignedAt: timestamp('assigned_at', { withTimezone: true }).notNull().defaultNow(),
  assignedBy: uuid('assigned_by').references(() => users.id),
}, (t) => [
  uniqueIndex('uq_user_role_company').on(t.userId, t.roleId, t.companyId),
]);

export const rolePermissions = pgTable('role_permissions', {
  id: uuid('id').primaryKey().defaultRandom(),
  roleId: uuid('role_id').notNull().references(() => roles.id, { onDelete: 'cascade' }),
  permissionId: uuid('permission_id').notNull().references(() => permissions.id, { onDelete: 'restrict' }),
  assignedAt: timestamp('assigned_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('uq_role_permission').on(t.roleId, t.permissionId),
]);

// ==========================================
// 1. SYSTEM FOUNDATION: SETTINGS & AUDIT LOGS
// ==========================================

export const systemSettings = pgTable('system_settings', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id'),
  settingCategory: varchar('setting_category', { length: 50 }).notNull(),
  settingKey: varchar('setting_key', { length: 100 }).notNull(),
  settingValue: text('setting_value').notNull(),
  dataType: varchar('data_type', { length: 20 }).notNull().default('STRING'), // STRING, NUMBER, BOOLEAN, JSON
  description: text('description'),
  isReadOnly: boolean('is_read_only').notNull().default(false),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  updatedBy: uuid('updated_by').references(() => users.id),
}, (t) => [
  uniqueIndex('uq_company_setting_key').on(t.companyId, t.settingKey),
]);

export const auditLogs = pgTable('audit_logs', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').references(() => users.id),
  action: varchar('action', { length: 50 }).notNull(), // CREATE, UPDATE, DELETE, ACTIVATE, DEACTIVATE, LOGIN
  module: varchar('module', { length: 50 }).notNull(),
  tableName: varchar('table_name', { length: 50 }).notNull(),
  recordId: varchar('record_id', { length: 64 }).notNull(),
  previousState: jsonb('previous_state'),
  newState: jsonb('new_state'),
  ipAddress: varchar('ip_address', { length: 45 }),
  userAgent: text('user_agent'),
  performedAt: timestamp('performed_at', { withTimezone: true }).notNull().defaultNow(),
});

// ==========================================
// 2. COMPANY / LEGAL ENTITY
// ==========================================

export const companies = pgTable('companies', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyCode: varchar('company_code', { length: 20 }).notNull().unique(),
  companyName: varchar('company_name', { length: 150 }).notNull(),
  legalName: varchar('legal_name', { length: 200 }).notNull(),
  registrationNumber: varchar('registration_number', { length: 100 }),
  ntn: varchar('ntn', { length: 50 }),
  strn: varchar('strn', { length: 50 }),
  address: text('address').notNull(),
  city: varchar('city', { length: 100 }).notNull(),
  province: varchar('province', { length: 100 }).notNull(),
  country: varchar('country', { length: 100 }).notNull().default('Pakistan'),
  phone: varchar('phone', { length: 50 }),
  email: varchar('email', { length: 150 }),
  status: varchar('status', { length: 20 }).notNull().default('ACTIVE'), // ACTIVE, INACTIVE
  effectiveFrom: date('effective_from').notNull().default(sql`CURRENT_DATE`),
  effectiveTo: date('effective_to'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  createdBy: uuid('created_by').references(() => users.id),
  updatedBy: uuid('updated_by').references(() => users.id),
});

// ==========================================
// 3. PLANTS / BRANCHES / LOCATIONS
// ==========================================

export const locations = pgTable('locations', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').references(() => companies.id, { onDelete: 'set null' }),
  locationCode: varchar('location_code', { length: 100 }).notNull(),
  locationName: varchar('location_name', { length: 150 }).notNull(),
  locationType: varchar('location_type', { length: 50 }).notNull(), // 'Head Office', 'Plant', 'Branch', 'Warehouse', 'Other'
  address: text('address').notNull(),
  city: varchar('city', { length: 100 }).notNull(),
  province: varchar('province', { length: 100 }).notNull(),
  country: varchar('country', { length: 100 }).notNull().default('Pakistan'),
  phone: varchar('phone', { length: 50 }),
  email: varchar('email', { length: 150 }),
  status: varchar('status', { length: 20 }).notNull().default('ACTIVE'),
  latitude: numeric('latitude', { precision: 10, scale: 7 }),
  longitude: numeric('longitude', { precision: 10, scale: 7 }),
  geofenceRadiusMeters: integer('geofence_radius_meters').default(500),
  effectiveFrom: date('effective_from').notNull().default(sql`CURRENT_DATE`),
  effectiveTo: date('effective_to'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  createdBy: uuid('created_by').references(() => users.id),
  updatedBy: uuid('updated_by').references(() => users.id),
}, (t) => [
  uniqueIndex('uq_company_location_code').on(t.companyId, t.locationCode),
]);

// ==========================================
// 4. DEPARTMENTS
// ==========================================

export const departments = pgTable('departments', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').references(() => companies.id, { onDelete: 'cascade' }),
  locationId: uuid('location_id').references(() => locations.id, { onDelete: 'set null' }),
  departmentCode: varchar('department_code', { length: 100 }).notNull(),
  departmentName: varchar('department_name', { length: 150 }).notNull(),
  parentDepartmentId: uuid('parent_department_id').references((): any => departments.id, { onDelete: 'restrict' }),
  departmentHeadEmployeeId: uuid('department_head_employee_id'),
  costCenterId: uuid('cost_center_id'),
  status: varchar('status', { length: 20 }).notNull().default('ACTIVE'),
  effectiveFrom: date('effective_from').notNull().default(sql`CURRENT_DATE`),
  effectiveTo: date('effective_to'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  createdBy: uuid('created_by').references(() => users.id),
  updatedBy: uuid('updated_by').references(() => users.id),
}, (t) => [
  uniqueIndex('uq_company_department_code').on(t.companyId, t.departmentCode),
]);

// ==========================================
// 5. SECTIONS / SUB-DEPARTMENTS
// ==========================================

export const sections = pgTable('sections', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').references(() => companies.id, { onDelete: 'cascade' }),
  departmentId: uuid('department_id').notNull().references(() => departments.id, { onDelete: 'restrict' }),
  locationId: uuid('location_id').references(() => locations.id, { onDelete: 'set null' }),
  sectionCode: varchar('section_code', { length: 100 }).notNull(),
  sectionName: varchar('section_name', { length: 150 }).notNull(),
  sectionHeadEmployeeId: uuid('section_head_employee_id'),
  status: varchar('status', { length: 20 }).notNull().default('ACTIVE'),
  effectiveFrom: date('effective_from').notNull().default(sql`CURRENT_DATE`),
  effectiveTo: date('effective_to'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  createdBy: uuid('created_by').references(() => users.id),
  updatedBy: uuid('updated_by').references(() => users.id),
}, (t) => [
  uniqueIndex('uq_dept_section_code').on(t.departmentId, t.sectionCode),
]);

// ==========================================
// 6. DESIGNATIONS
// ==========================================

export const designations = pgTable('designations', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').references(() => companies.id, { onDelete: 'cascade' }),
  designationCode: varchar('designation_code', { length: 100 }).notNull(),
  designationName: varchar('designation_name', { length: 150 }).notNull(),
  description: text('description'),
  status: varchar('status', { length: 20 }).notNull().default('ACTIVE'),
  effectiveFrom: date('effective_from').notNull().default(sql`CURRENT_DATE`),
  effectiveTo: date('effective_to'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  createdBy: uuid('created_by').references(() => users.id),
  updatedBy: uuid('updated_by').references(() => users.id),
}, (t) => [
  uniqueIndex('uq_company_designation_code').on(t.companyId, t.designationCode),
]);

// ==========================================
// 8. GRADES / LEVELS
// ==========================================

export const grades = pgTable('grades', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').references(() => companies.id, { onDelete: 'cascade' }),
  gradeCode: varchar('grade_code', { length: 100 }).notNull(),
  gradeName: varchar('grade_name', { length: 100 }).notNull(),
  level: integer('level').notNull(),
  minimumSalary: numeric('minimum_salary', { precision: 15, scale: 2 }).notNull().default('0.00'),
  maximumSalary: numeric('maximum_salary', { precision: 15, scale: 2 }).notNull().default('0.00'),
  status: varchar('status', { length: 20 }).notNull().default('ACTIVE'),
  effectiveFrom: date('effective_from').notNull().default(sql`CURRENT_DATE`),
  effectiveTo: date('effective_to'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  createdBy: uuid('created_by').references(() => users.id),
  updatedBy: uuid('updated_by').references(() => users.id),
}, (t) => [
  uniqueIndex('uq_company_grade_code').on(t.companyId, t.gradeCode),
]);

// ==========================================
// 7. JOB POSITIONS
// ==========================================

export const jobPositions = pgTable('job_positions', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').references(() => companies.id, { onDelete: 'cascade' }),
  locationId: uuid('location_id').references(() => locations.id, { onDelete: 'set null' }),
  departmentId: uuid('department_id').notNull().references(() => departments.id, { onDelete: 'restrict' }),
  sectionId: uuid('section_id').references(() => sections.id, { onDelete: 'restrict' }),
  designationId: uuid('designation_id').notNull().references(() => designations.id, { onDelete: 'restrict' }),
  gradeId: uuid('grade_id').references(() => grades.id, { onDelete: 'restrict' }),
  positionCode: varchar('position_code', { length: 100 }).notNull(),
  positionTitle: varchar('position_title', { length: 150 }).notNull(),
  reportingPositionId: uuid('reporting_position_id').references((): any => jobPositions.id, { onDelete: 'restrict' }),
  approvedHeadcount: integer('approved_headcount').notNull().default(1),
  status: varchar('status', { length: 20 }).notNull().default('Vacant'), // Vacant, Filled, Frozen, Abolished
  effectiveFrom: date('effective_from').notNull().default(sql`CURRENT_DATE`),
  effectiveTo: date('effective_to'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  createdBy: uuid('created_by').references(() => users.id),
  updatedBy: uuid('updated_by').references(() => users.id),
}, (t) => [
  uniqueIndex('uq_company_position_code').on(t.companyId, t.positionCode),
]);

// ==========================================
// 9. REPORTING HIERARCHY
// ==========================================

export const reportingHierarchies = pgTable('reporting_hierarchies', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  employeeId: uuid('employee_id').notNull(), // Target Employee UUID
  reportsToEmployeeId: uuid('reports_to_employee_id').notNull(), // Manager Employee UUID
  reportingType: varchar('reporting_type', { length: 30 }).notNull().default('Direct'), // Direct, Dotted, Functional, Administrative
  effectiveFrom: date('effective_from').notNull().default(sql`CURRENT_DATE`),
  effectiveTo: date('effective_to'),
  status: varchar('status', { length: 20 }).notNull().default('ACTIVE'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  createdBy: uuid('created_by').references(() => users.id),
  updatedBy: uuid('updated_by').references(() => users.id),
});

// ==========================================
// 10. COST CENTRES
// ==========================================

export const costCentres = pgTable('cost_centres', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').references(() => companies.id, { onDelete: 'cascade' }),
  locationId: uuid('location_id').references(() => locations.id, { onDelete: 'set null' }),
  departmentId: uuid('department_id').references(() => departments.id, { onDelete: 'set null' }),
  costCentreCode: varchar('cost_centre_code', { length: 100 }).notNull(),
  costCentreName: varchar('cost_centre_name', { length: 150 }).notNull(),
  parentCostCentreId: uuid('parent_cost_centre_id').references((): any => costCentres.id, { onDelete: 'restrict' }),
  description: text('description'),
  status: varchar('status', { length: 20 }).notNull().default('ACTIVE'),
  effectiveFrom: date('effective_from').notNull().default(sql`CURRENT_DATE`),
  effectiveTo: date('effective_to'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  createdBy: uuid('created_by').references(() => users.id),
  updatedBy: uuid('updated_by').references(() => users.id),
}, (t) => [
  uniqueIndex('uq_company_cost_centre_code').on(t.companyId, t.costCentreCode),
]);

// ==========================================
// 11. EMPLOYEE CATEGORIES
// ==========================================

export const employeeCategories = pgTable('employee_categories', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').references(() => companies.id, { onDelete: 'cascade' }),
  categoryCode: varchar('category_code', { length: 100 }).notNull(),
  categoryName: varchar('category_name', { length: 100 }).notNull(),
  description: text('description'),
  status: varchar('status', { length: 20 }).notNull().default('ACTIVE'),
  effectiveFrom: date('effective_from').notNull().default(sql`CURRENT_DATE`),
  effectiveTo: date('effective_to'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  createdBy: uuid('created_by').references(() => users.id),
  updatedBy: uuid('updated_by').references(() => users.id),
}, (t) => [
  uniqueIndex('uq_company_category_code').on(t.companyId, t.categoryCode),
]);

// ==========================================
// 12. SHIFT DEFINITIONS
// ==========================================

export const shifts = pgTable('shifts', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').references(() => companies.id, { onDelete: 'cascade' }),
  locationId: uuid('location_id').references(() => locations.id, { onDelete: 'set null' }),
  shiftCode: varchar('shift_code', { length: 100 }).notNull(),
  shiftName: varchar('shift_name', { length: 100 }).notNull(),
  startTime: varchar('start_time', { length: 10 }).notNull(), // e.g. "09:00"
  endTime: varchar('end_time', { length: 10 }).notNull(), // e.g. "18:00"
  breakMinutes: integer('break_minutes').notNull().default(60),
  workingMinutes: integer('working_minutes').notNull().default(480),
  graceMinutes: integer('grace_minutes').notNull().default(15),
  isOvernight: boolean('is_overnight').notNull().default(false),
  lateRule: text('late_rule').notNull().default('{"threshold_minutes": 15, "deduction_type": "None"}'),
  earlyDepartureRule: text('early_departure_rule').notNull().default('{"threshold_minutes": 15, "deduction_type": "None"}'),
  overtimeRule: text('overtime_rule').notNull().default('{"min_minutes": 60, "rate_multiplier": 1.5}'),
  weeklyOffDays: text('weekly_off_days').notNull().default('["Sunday"]'),
  isVariableWeeklyOff: boolean('is_variable_weekly_off').notNull().default(false),
  status: varchar('status', { length: 20 }).notNull().default('ACTIVE'),
  effectiveFrom: date('effective_from').notNull().default(sql`CURRENT_DATE`),
  effectiveTo: date('effective_to'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  createdBy: uuid('created_by').references(() => users.id),
  updatedBy: uuid('updated_by').references(() => users.id),
}, (t) => [
  uniqueIndex('uq_company_shift_code').on(t.companyId, t.shiftCode),
]);

export const employeeWeeklyOffRules = pgTable('employee_weekly_off_rules', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  weeklyOffDays: text('weekly_off_days').notNull().default('["Sunday"]'),
  isRotating: boolean('is_rotating').notNull().default(false),
  effectiveFrom: date('effective_from').notNull().default(sql`CURRENT_DATE`),
  effectiveTo: date('effective_to'),
  remarks: text('remarks'),
  status: varchar('status', { length: 20 }).notNull().default('ACTIVE'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  createdBy: uuid('created_by').references(() => users.id),
  updatedBy: uuid('updated_by').references(() => users.id),
});

export const weeklyOffSwaps = pgTable('weekly_off_swaps', {
  id: uuid('id').primaryKey().defaultRandom(),
  batchId: uuid('batch_id').notNull(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  originalOffDate: date('original_off_date').notNull(),
  substituteOffDate: date('substitute_off_date').notNull(),
  shiftId: uuid('shift_id').references(() => shifts.id, { onDelete: 'set null' }),
  reasonType: varchar('reason_type', { length: 40 }).notNull().default('OTHER'), // POWER_CUT, MATERIAL_SHORTAGE, URGENT_ORDER, MAINTENANCE, OTHER
  reason: text('reason'),
  status: varchar('status', { length: 20 }).notNull().default('ACTIVE'), // ACTIVE, CANCELLED
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  createdBy: uuid('created_by').references(() => users.id),
  cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
  cancelledBy: uuid('cancelled_by').references(() => users.id),
  cancelReason: text('cancel_reason'),
});

// ==========================================
// 13. HR POLICIES
// ==========================================

export const hrPolicies = pgTable('hr_policies', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  policyCode: varchar('policy_code', { length: 30 }).notNull(),
  policyName: varchar('policy_name', { length: 150 }).notNull(),
  policyCategory: varchar('policy_category', { length: 50 }).notNull(), // Attendance, Leave, Payroll, etc.
  description: text('description').notNull(),
  version: varchar('version', { length: 20 }).notNull().default('1.0'),
  documentReference: text('document_reference'),
  status: varchar('status', { length: 20 }).notNull().default('ACTIVE'),
  effectiveFrom: date('effective_from').notNull().default(sql`CURRENT_DATE`),
  effectiveTo: date('effective_to'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  createdBy: uuid('created_by').references(() => users.id),
  updatedBy: uuid('updated_by').references(() => users.id),
}, (t) => [
  uniqueIndex('uq_company_policy_version').on(t.companyId, t.policyCode, t.version),
]);

// ==========================================
// 14. HR DOCUMENT TEMPLATES
// ==========================================

export const documentTemplates = pgTable('document_templates', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  templateCode: varchar('template_code', { length: 30 }).notNull(),
  templateName: varchar('template_name', { length: 150 }).notNull(),
  documentType: varchar('document_type', { length: 50 }).notNull(), // Offer Letter, Appointment Letter, Experience Certificate, etc.
  templateContent: text('template_content').notNull(),
  version: varchar('version', { length: 20 }).notNull().default('1.0'),
  status: varchar('status', { length: 20 }).notNull().default('ACTIVE'),
  effectiveFrom: date('effective_from').notNull().default(sql`CURRENT_DATE`),
  effectiveTo: date('effective_to'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  createdBy: uuid('created_by').references(() => users.id),
  updatedBy: uuid('updated_by').references(() => users.id),
}, (t) => [
  uniqueIndex('uq_company_template_version').on(t.companyId, t.templateCode, t.version),
]);

// ==========================================
// 15. HR CALENDAR / WORKING DAYS
// ==========================================

export const workCalendars = pgTable('work_calendars', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').references(() => companies.id, { onDelete: 'set null' }),
  locationId: uuid('location_id').references(() => locations.id, { onDelete: 'set null' }),
  calendarCode: varchar('calendar_code', { length: 100 }).notNull(),
  calendarName: varchar('calendar_name', { length: 100 }).notNull(),
  calendarYear: integer('calendar_year').notNull(),
  status: varchar('status', { length: 20 }).notNull().default('ACTIVE'),
  effectiveFrom: date('effective_from').notNull(),
  effectiveTo: date('effective_to').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  createdBy: uuid('created_by').references(() => users.id),
  updatedBy: uuid('updated_by').references(() => users.id),
}, (t) => [
  uniqueIndex('uq_company_calendar_year').on(t.companyId, t.calendarCode, t.calendarYear),
]);

export const weeklyOffRules = pgTable('weekly_off_rules', {
  id: uuid('id').primaryKey().defaultRandom(),
  calendarId: uuid('calendar_id').notNull().references(() => workCalendars.id, { onDelete: 'cascade' }),
  dayOfWeek: integer('day_of_week').notNull(), // 0 = Sunday, 6 = Saturday
  isHalfDay: boolean('is_half_day').notNull().default(false),
  halfDayHours: numeric('half_day_hours', { precision: 4, scale: 2 }).default('0.00'),
  weekNumbers: text('week_numbers').notNull().default('[1,2,3,4,5]'), // json array of weeks
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const holidays = pgTable('holidays', {
  id: uuid('id').primaryKey().defaultRandom(),
  calendarId: uuid('calendar_id').notNull().references(() => workCalendars.id, { onDelete: 'cascade' }),
  holidayName: varchar('holiday_name', { length: 150 }).notNull(),
  holidayType: varchar('holiday_type', { length: 50 }).notNull(), // 'Public', 'Company', 'Plant', 'Special Working Day', 'Special Holiday'
  holidayDate: date('holiday_date').notNull(),
  isOptional: boolean('is_optional').notNull().default(false),
  description: text('description'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  createdBy: uuid('created_by').references(() => users.id),
});

// ==========================================
// 16. APPROVAL HIERARCHY
// ==========================================

export const approvalWorkflows = pgTable('approval_workflows', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  locationId: uuid('location_id').references(() => locations.id, { onDelete: 'set null' }),
  departmentId: uuid('department_id').references(() => departments.id, { onDelete: 'set null' }),
  employeeCategoryId: uuid('employee_category_id').references(() => employeeCategories.id, { onDelete: 'set null' }),
  gradeId: uuid('grade_id').references(() => grades.id, { onDelete: 'set null' }),
  requestType: varchar('request_type', { length: 50 }).notNull(), // Leave, Recruitment, Payroll, Loans, Transfers, Promotions, Separation, General
  module: varchar('module', { length: 50 }), // LEAVE, LOANS, ATTENDANCE, RECRUITMENT, PAYROLL, MOVEMENT, SEPARATION, GENERAL
  subRequestType: varchar('sub_request_type', { length: 100 }),
  minAmount: numeric('min_amount', { precision: 14, scale: 2 }),
  maxAmount: numeric('max_amount', { precision: 14, scale: 2 }),
  isDefault: boolean('is_default').notNull().default(false),
  priority: integer('priority').notNull().default(100),
  version: integer('version').notNull().default(1),
  workflowName: varchar('workflow_name', { length: 150 }).notNull(),
  description: text('description'),
  status: varchar('status', { length: 20 }).notNull().default('ACTIVE'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  createdBy: uuid('created_by').references(() => users.id),
  updatedBy: uuid('updated_by').references(() => users.id),
});

export const approvalLevels = pgTable('approval_levels', {
  id: uuid('id').primaryKey().defaultRandom(),
  workflowId: uuid('workflow_id').notNull().references(() => approvalWorkflows.id, { onDelete: 'cascade' }),
  levelOrder: integer('level_order').notNull(),
  levelName: varchar('level_name', { length: 100 }).notNull(),
  approverType: varchar('approver_type', { length: 50 }).notNull(), // 'Direct Supervisor', 'Department Head', 'Specific Position', 'Specific Role', 'Specific User', 'Location Head', 'HR Authority', 'Finance Authority'
  positionId: uuid('position_id').references(() => jobPositions.id, { onDelete: 'restrict' }),
  roleId: uuid('role_id').references(() => roles.id, { onDelete: 'restrict' }),
  userId: uuid('user_id').references(() => users.id, { onDelete: 'restrict' }),
  slaHours: integer('sla_hours').notNull().default(48),
  autoEscalate: boolean('auto_escalate').notNull().default(false),
  approvalMode: varchar('approval_mode', { length: 20 }).notNull().default('SEQUENTIAL'), // SEQUENTIAL, PARALLEL
  completionRule: varchar('completion_rule', { length: 20 }).notNull().default('ALL'), // ALL, ANY
  escalateToType: varchar('escalate_to_type', { length: 50 }), // Next Level, Department Head, Specific Role, Specific User
  escalateToUserId: uuid('escalate_to_user_id').references(() => users.id, { onDelete: 'set null' }),
  escalateToRoleId: uuid('escalate_to_role_id').references(() => roles.id, { onDelete: 'set null' }),
  escalateAfterHours: integer('escalate_after_hours').default(24),
  reminderHours: integer('reminder_hours').default(12),
  canReturnForCorrection: boolean('can_return_for_correction').notNull().default(true),
  canReassign: boolean('can_reassign').notNull().default(true),
  preventSelfApproval: boolean('prevent_self_approval').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('uq_workflow_level_order').on(t.workflowId, t.levelOrder),
]);

// ==========================================
// PHASE 2: EMPLOYEE MASTER / PERSONNEL MANAGEMENT
// ==========================================

export const employmentTypes = pgTable('employment_types', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').references(() => companies.id, { onDelete: 'cascade' }),
  typeCode: varchar('type_code', { length: 30 }).notNull(),
  typeName: varchar('type_name', { length: 100 }).notNull(),
  description: text('description'),
  status: varchar('status', { length: 20 }).notNull().default('ACTIVE'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('uq_company_employment_type_code').on(t.companyId, t.typeCode),
]);

export const employees = pgTable('employees', {
  id: uuid('id').primaryKey().defaultRandom(),
  employeeId: varchar('employee_id', { length: 30 }).notNull().unique(), // EMP-0001
  firstName: varchar('first_name', { length: 100 }).notNull(),
  middleName: varchar('middle_name', { length: 100 }),
  lastName: varchar('last_name', { length: 100 }).notNull().default(' '),
  fullName: varchar('full_name', { length: 250 }).notNull(),
  fatherName: varchar('father_name', { length: 150 }).notNull(),
  gender: varchar('gender', { length: 20 }).notNull(), // Male, Female, Other
  dateOfBirth: date('date_of_birth').notNull(),
  maritalStatus: varchar('marital_status', { length: 30 }).notNull().default('Single'), // Single, Married, Divorced, Widowed
  nationality: varchar('nationality', { length: 100 }).notNull().default('Pakistani'),
  bloodGroup: varchar('blood_group', { length: 10 }), // A+, A-, B+, B-, AB+, AB-, O+, O-
  religion: varchar('religion', { length: 50 }),
  personalEmail: varchar('personal_email', { length: 150 }),
  officialEmail: varchar('official_email', { length: 150 }),
  mobileNumber: varchar('mobile_number', { length: 50 }).notNull(),
  alternateMobileNumber: varchar('alternate_mobile_number', { length: 50 }),
  profilePhotoUrl: text('profile_photo_url'),
  joiningDate: date('joining_date').notNull(),
  confirmationDate: date('confirmation_date'),
  lastWorkingDate: date('last_working_date'),
  confirmationStatus: varchar('confirmation_status', { length: 30 }).default('PROBATION'), // PROBATION, CONFIRMED, EXTENDED, NOT_APPLICABLE
  salaryPaymentMethod: varchar('salary_payment_method', { length: 30 }).default('ONLINE_TRANSFER'), // ONLINE_TRANSFER, CASH, CROSS_CHEQUE
  
  // Current Assignment References
  employmentTypeId: uuid('employment_type_id').references(() => employmentTypes.id, { onDelete: 'restrict' }),
  employeeCategoryId: uuid('employee_category_id').references(() => employeeCategories.id, { onDelete: 'restrict' }),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  locationId: uuid('location_id').notNull().references(() => locations.id, { onDelete: 'restrict' }),
  departmentId: uuid('department_id').notNull().references(() => departments.id, { onDelete: 'restrict' }),
  sectionId: uuid('section_id').references(() => sections.id, { onDelete: 'restrict' }),
  designationId: uuid('designation_id').notNull().references(() => designations.id, { onDelete: 'restrict' }),
  positionId: uuid('position_id').references(() => jobPositions.id, { onDelete: 'restrict' }),
  gradeId: uuid('grade_id').references(() => grades.id, { onDelete: 'restrict' }),
  costCentreId: uuid('cost_centre_id').references(() => costCentres.id, { onDelete: 'set null' }),
  shiftId: uuid('shift_id').references(() => shifts.id, { onDelete: 'set null' }),
  reportingToEmployeeId: uuid('reporting_to_employee_id').references((): any => employees.id, { onDelete: 'set null' }),
  userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),

  employmentStatus: varchar('employment_status', { length: 40 }).notNull().default('PROBATION'), // ACTIVE, PROBATION, CONFIRMED, NOTICE_PERIOD, SUSPENDED, ON_LEAVE, INACTIVE, RETIRED, TERMINATED, RESIGNED, CONTRACT_EXPIRED, DECEASED, FORMER_EMPLOYEE
  status: varchar('status', { length: 20 }).notNull().default('ACTIVE'), // DRAFT, ACTIVE, INACTIVE
  isOvertimeEligible: boolean('is_overtime_eligible').notNull().default(false),

  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  createdBy: uuid('created_by').references(() => users.id),
  updatedBy: uuid('updated_by').references(() => users.id),
});

export const employeeAssignments = pgTable('employee_assignments', {
  id: uuid('id').primaryKey().defaultRandom(),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  locationId: uuid('location_id').notNull().references(() => locations.id, { onDelete: 'restrict' }),
  departmentId: uuid('department_id').notNull().references(() => departments.id, { onDelete: 'restrict' }),
  sectionId: uuid('section_id').references(() => sections.id, { onDelete: 'restrict' }),
  designationId: uuid('designation_id').notNull().references(() => designations.id, { onDelete: 'restrict' }),
  positionId: uuid('position_id').references(() => jobPositions.id, { onDelete: 'restrict' }),
  gradeId: uuid('grade_id').references(() => grades.id, { onDelete: 'restrict' }),
  costCentreId: uuid('cost_centre_id').references(() => costCentres.id, { onDelete: 'set null' }),
  shiftId: uuid('shift_id').references(() => shifts.id, { onDelete: 'set null' }),
  reportingToEmployeeId: uuid('reporting_to_employee_id').references(() => employees.id, { onDelete: 'set null' }),
  employmentTypeId: uuid('employment_type_id').references(() => employmentTypes.id, { onDelete: 'restrict' }),
  employeeCategoryId: uuid('employee_category_id').references(() => employeeCategories.id, { onDelete: 'restrict' }),
  effectiveFrom: date('effective_from').notNull(),
  effectiveTo: date('effective_to'),
  isCurrent: boolean('is_current').notNull().default(true),
  assignmentType: varchar('assignment_type', { length: 30 }).notNull().default('PERMANENT'), // PERMANENT, TEMPORARY, ACTING, PROJECT
  movementRequestId: uuid('movement_request_id'),
  reason: varchar('reason', { length: 100 }).notNull().default('Initial Joining'), // Initial Joining, Promotion, Transfer, Department Change, Confirmation, Re-designation, Salary Revision
  notes: text('notes'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  createdBy: uuid('created_by').references(() => users.id),
});

export const employeeContacts = pgTable('employee_contacts', {
  id: uuid('id').primaryKey().defaultRandom(),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  contactType: varchar('contact_type', { length: 40 }).notNull(), // Personal, Official, Alternate, Landline
  mobile: varchar('mobile', { length: 50 }),
  telephone: varchar('telephone', { length: 50 }),
  email: varchar('email', { length: 150 }),
  contactName: varchar('contact_name', { length: 150 }),
  relationship: varchar('relationship', { length: 50 }),
  isPrimary: boolean('is_primary').notNull().default(false),
  effectiveFrom: date('effective_from').notNull().default(sql`CURRENT_DATE`),
  effectiveTo: date('effective_to'),
  status: varchar('status', { length: 20 }).notNull().default('ACTIVE'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const employeeFamily = pgTable('employee_family', {
  id: uuid('id').primaryKey().defaultRandom(),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  name: varchar('name', { length: 150 }).notNull(),
  relationship: varchar('relationship', { length: 50 }).notNull(), // Spouse, Child, Father, Mother, Sibling
  gender: varchar('gender', { length: 20 }).notNull(),
  dateOfBirth: date('date_of_birth'),
  identityNumber: varchar('identity_number', { length: 50 }), // CNIC / B-Form
  occupation: varchar('occupation', { length: 100 }),
  dependentStatus: varchar('dependent_status', { length: 30 }).notNull().default('Dependent'), // Dependent, Non-Dependent
  contactNumber: varchar('contact_number', { length: 50 }),
  isBeneficiary: boolean('is_beneficiary').notNull().default(false),
  remarks: text('remarks'),
  status: varchar('status', { length: 20 }).notNull().default('ACTIVE'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const employeeEmergencyContacts = pgTable('employee_emergency_contacts', {
  id: uuid('id').primaryKey().defaultRandom(),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  contactName: varchar('contact_name', { length: 150 }).notNull(),
  relationship: varchar('relationship', { length: 50 }).notNull(),
  mobile: varchar('mobile', { length: 50 }).notNull(),
  alternateMobile: varchar('alternate_mobile', { length: 50 }),
  address: text('address'),
  priority: integer('priority').notNull().default(1),
  isPrimary: boolean('is_primary').notNull().default(true),
  status: varchar('status', { length: 20 }).notNull().default('ACTIVE'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const employeeIdentityDocuments = pgTable('employee_identity_documents', {
  id: uuid('id').primaryKey().defaultRandom(),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  documentType: varchar('document_type', { length: 50 }).notNull(), // CNIC, Passport, Driving License, Smart Card
  documentNumber: varchar('document_number', { length: 100 }).notNull(),
  issueDate: date('issue_date'),
  expiryDate: date('expiry_date'),
  issuingAuthority: varchar('issuing_authority', { length: 150 }),
  documentFileUrl: text('document_file_url'),
  verificationStatus: varchar('verification_status', { length: 30 }).notNull().default('Unverified'), // Unverified, Verified, Rejected
  verifiedBy: uuid('verified_by').references(() => users.id),
  verificationDate: date('verification_date'),
  remarks: text('remarks'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const employeeAddresses = pgTable('employee_addresses', {
  id: uuid('id').primaryKey().defaultRandom(),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  addressType: varchar('address_type', { length: 40 }).notNull(), // Current, Permanent, Temporary, Native
  addressLine1: text('address_line_1').notNull(),
  addressLine2: text('address_line_2'),
  city: varchar('city', { length: 100 }).notNull(),
  district: varchar('district', { length: 100 }),
  province: varchar('province', { length: 100 }).notNull(),
  country: varchar('country', { length: 100 }).notNull().default('Pakistan'),
  postalCode: varchar('postal_code', { length: 20 }),
  effectiveFrom: date('effective_from').notNull().default(sql`CURRENT_DATE`),
  effectiveTo: date('effective_to'),
  isCurrent: boolean('is_current').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const employeeEducation = pgTable('employee_education', {
  id: uuid('id').primaryKey().defaultRandom(),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  degreeLevel: varchar('degree_level', { length: 50 }).notNull(), // Matric, Intermediate, DAE, Bachelor, Master, PhD, Diploma
  qualificationName: varchar('qualification_name', { length: 150 }).notNull(),
  majorSubject: varchar('major_subject', { length: 150 }),
  institution: varchar('institution', { length: 200 }).notNull(),
  boardUniversity: varchar('board_university', { length: 200 }),
  startYear: integer('start_year'),
  completionYear: integer('completion_year').notNull(),
  gradeDivision: varchar('grade_division', { length: 50 }),
  percentageCgpa: varchar('percentage_cgpa', { length: 30 }),
  verificationStatus: varchar('verification_status', { length: 30 }).notNull().default('Unverified'),
  documentReference: text('document_reference'),
  remarks: text('remarks'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const employeeQualifications = pgTable('employee_qualifications', {
  id: uuid('id').primaryKey().defaultRandom(),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  qualificationTitle: varchar('qualification_title', { length: 150 }).notNull(),
  certificationCategory: varchar('certification_category', { length: 100 }), // Professional, Technical, Safety, IT, Management
  issuingOrganization: varchar('issuing_organization', { length: 200 }).notNull(),
  certificateNumber: varchar('certificate_number', { length: 100 }),
  issueDate: date('issue_date'),
  expiryDate: date('expiry_date'),
  verificationStatus: varchar('verification_status', { length: 30 }).notNull().default('Unverified'),
  documentReference: text('document_reference'),
  remarks: text('remarks'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const employeeSkills = pgTable('employee_skills', {
  id: uuid('id').primaryKey().defaultRandom(),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  skillName: varchar('skill_name', { length: 100 }).notNull(),
  skillCategory: varchar('skill_category', { length: 100 }).notNull(), // Technical, Functional, Soft Skill, Language
  skillLevel: varchar('skill_level', { length: 30 }).notNull().default('Intermediate'), // Beginner, Intermediate, Advanced, Expert
  yearsOfExperience: integer('years_of_experience').default(1),
  isVerified: boolean('is_verified').notNull().default(false),
  verificationDate: date('verification_date'),
  remarks: text('remarks'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const employeePreviousEmployment = pgTable('employee_previous_employment', {
  id: uuid('id').primaryKey().defaultRandom(),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  employerName: varchar('employer_name', { length: 200 }).notNull(),
  designation: varchar('designation', { length: 150 }).notNull(),
  department: varchar('department', { length: 150 }),
  joiningDate: date('joining_date').notNull(),
  leavingDate: date('leaving_date').notNull(),
  lastSalary: numeric('last_salary', { precision: 15, scale: 2 }),
  reasonForLeaving: text('reason_for_leaving'),
  referenceContactName: varchar('reference_contact_name', { length: 150 }),
  referenceContactPhone: varchar('reference_contact_phone', { length: 50 }),
  experienceCertificateUrl: text('experience_certificate_url'),
  remarks: text('remarks'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const bankMasters = pgTable('bank_masters', {
  id: uuid('id').primaryKey().defaultRandom(),
  bankName: varchar('bank_name', { length: 150 }).notNull().unique(),
  bankCode: varchar('bank_code', { length: 50 }).notNull(),
  shortName: varchar('short_name', { length: 100 }),
  clearingCode: varchar('clearing_code', { length: 50 }),
  swiftCode: varchar('swift_code', { length: 50 }),
  isActive: boolean('is_active').notNull().default(true),
  isPrimarySalaryBank: boolean('is_primary_salary_bank').notNull().default(false),
  remarks: text('remarks'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const religionMasters = pgTable('religion_masters', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: varchar('name', { length: 100 }).notNull().unique(),
  code: varchar('code', { length: 50 }),
  isActive: boolean('is_active').notNull().default(true),
  isDefault: boolean('is_default').notNull().default(false),
  displayOrder: integer('display_order').notNull().default(0),
  remarks: text('remarks'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const nationalityMasters = pgTable('nationality_masters', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: varchar('name', { length: 100 }).notNull().unique(),
  code: varchar('code', { length: 10 }),
  country: varchar('country', { length: 100 }).notNull().default('Pakistan'),
  isActive: boolean('is_active').notNull().default(true),
  isDefault: boolean('is_default').notNull().default(false),
  displayOrder: integer('display_order').notNull().default(0),
  remarks: text('remarks'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const provinceMasters = pgTable('province_masters', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: varchar('name', { length: 100 }).notNull().unique(),
  code: varchar('code', { length: 20 }),
  country: varchar('country', { length: 100 }).notNull().default('Pakistan'),
  isActive: boolean('is_active').notNull().default(true),
  isDefault: boolean('is_default').notNull().default(false),
  displayOrder: integer('display_order').notNull().default(0),
  remarks: text('remarks'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const cityMasters = pgTable('city_masters', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: varchar('name', { length: 100 }).notNull(),
  code: varchar('code', { length: 20 }),
  provinceId: uuid('province_id').references(() => provinceMasters.id, { onDelete: 'set null' }),
  provinceName: varchar('province_name', { length: 100 }),
  country: varchar('country', { length: 100 }).notNull().default('Pakistan'),
  isActive: boolean('is_active').notNull().default(true),
  isDefault: boolean('is_default').notNull().default(false),
  displayOrder: integer('display_order').notNull().default(0),
  remarks: text('remarks'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const employeeBankAccounts = pgTable('employee_bank_accounts', {
  id: uuid('id').primaryKey().defaultRandom(),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  bankName: varchar('bank_name', { length: 150 }).notNull(),
  branchName: varchar('branch_name', { length: 150 }),
  branchCode: varchar('branch_code', { length: 30 }),
  accountTitle: varchar('account_title', { length: 200 }).notNull(),
  accountNumber: varchar('account_number', { length: 50 }).notNull(),
  iban: varchar('iban', { length: 50 }),
  paymentMethod: varchar('payment_method', { length: 30 }).notNull().default('ONLINE_TRANSFER'), // ONLINE_TRANSFER, CASH, CROSS_CHEQUE
  accountType: varchar('account_type', { length: 40 }).notNull().default('Salary'), // Salary, Savings, Current
  isPrimary: boolean('is_primary').notNull().default(true),
  effectiveFrom: date('effective_from').notNull().default(sql`CURRENT_DATE`),
  effectiveTo: date('effective_to'),
  verificationStatus: varchar('verification_status', { length: 30 }).notNull().default('Unverified'),
  verifiedBy: uuid('verified_by').references(() => users.id),
  verifiedDate: date('verified_date'),
  status: varchar('status', { length: 20 }).notNull().default('ACTIVE'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const employeeTaxInformation = pgTable('employee_tax_information', {
  id: uuid('id').primaryKey().defaultRandom(),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  ntn: varchar('ntn', { length: 50 }).notNull(),
  taxStatus: varchar('tax_status', { length: 30 }).notNull().default('Filer'), // Filer, Non-Filer, Exempt
  taxProfile: varchar('tax_profile', { length: 50 }).default('Salaried Individual'),
  taxYear: integer('tax_year'),
  taxExemptionNotes: text('tax_exemption_notes'),
  documentReference: text('document_reference'),
  effectiveFrom: date('effective_from').notNull().default(sql`CURRENT_DATE`),
  effectiveTo: date('effective_to'),
  remarks: text('remarks'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const employeeEobi = pgTable('employee_eobi', {
  id: uuid('id').primaryKey().defaultRandom(),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  eobiRegistrationNumber: varchar('eobi_registration_number', { length: 60 }).notNull(),
  registrationDate: date('registration_date'),
  eobiStatus: varchar('eobi_status', { length: 30 }).notNull().default('Registered'), // Registered, Exempt, Inactive
  effectiveFrom: date('effective_from').notNull().default(sql`CURRENT_DATE`),
  effectiveTo: date('effective_to'),
  remarks: text('remarks'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const employeePessi = pgTable('employee_pessi', {
  id: uuid('id').primaryKey().defaultRandom(),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  pessiRegistrationNumber: varchar('pessi_registration_number', { length: 60 }).notNull(),
  socialSecurityNumber: varchar('social_security_number', { length: 60 }),
  registrationDate: date('registration_date'),
  status: varchar('status', { length: 30 }).notNull().default('Active'), // Active, Exempt, Inactive
  effectiveFrom: date('effective_from').notNull().default(sql`CURRENT_DATE`),
  effectiveTo: date('effective_to'),
  remarks: text('remarks'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const documentCategories = pgTable('document_categories', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').references(() => companies.id),
  categoryCode: varchar('category_code', { length: 50 }).notNull(),
  categoryName: varchar('category_name', { length: 100 }).notNull(),
  description: text('description'),
  groupName: varchar('group_name', { length: 100 }).notNull().default('General Documents'),
  isMandatory: boolean('is_mandatory').notNull().default(false),
  requiresExpiry: boolean('requires_expiry').notNull().default(false),
  defaultAlertDays: integer('default_alert_days').notNull().default(30),
  confidentialityDefault: varchar('confidentiality_default', { length: 30 }).notNull().default('NORMAL'),
  allowedMimeTypes: text('allowed_mime_types').default('application/pdf,image/jpeg,image/png'),
  maxFileSizeMb: integer('max_file_size_mb').notNull().default(10),
  requiresVerification: boolean('requires_verification').notNull().default(true),
  allowEmployeeUpload: boolean('allow_employee_upload').notNull().default(true),
  status: varchar('status', { length: 20 }).notNull().default('ACTIVE'),
  displayOrder: integer('display_order').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const employeeDocuments = pgTable('employee_documents', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').references(() => companies.id),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  documentReference: varchar('document_reference', { length: 80 }),
  categoryId: uuid('category_id').references(() => documentCategories.id),
  categoryCode: varchar('category_code', { length: 50 }),
  documentType: varchar('document_type', { length: 80 }).notNull(),
  documentTitle: varchar('document_title', { length: 200 }).notNull(),
  documentNumber: varchar('document_number', { length: 100 }),
  description: text('description'),
  issuingAuthority: varchar('issuing_authority', { length: 150 }),
  issueDate: date('issue_date'),
  effectiveDate: date('effective_date'),
  expiryDate: date('expiry_date'),
  hasExpiry: boolean('has_expiry').notNull().default(false),
  fileUrl: text('file_url'),
  fileName: varchar('file_name', { length: 255 }),
  fileSizeBytes: integer('file_size_bytes'),
  fileMimeType: varchar('file_mime_type', { length: 100 }),
  verificationStatus: varchar('verification_status', { length: 30 }).notNull().default('PENDING'),
  verifiedBy: uuid('verified_by').references(() => users.id),
  verifiedDate: timestamp('verified_date', { withTimezone: true }),
  verificationRemarks: text('verification_remarks'),
  rejectionReason: text('rejection_reason'),
  confidentialityLevel: varchar('confidentiality_level', { length: 30 }).notNull().default('NORMAL'),
  currentVersionNumber: integer('current_version_number').notNull().default(1),
  relatedModule: varchar('related_module', { length: 50 }),
  relatedRecordId: uuid('related_record_id'),
  relatedRecordReference: varchar('related_record_reference', { length: 100 }),
  isArchived: boolean('is_archived').notNull().default(false),
  isOriginalVerified: boolean('is_original_verified').notNull().default(false),
  uploadedByUserId: uuid('uploaded_by_user_id').references(() => users.id),
  uploadedByRole: varchar('uploaded_by_role', { length: 50 }).notNull().default('HR_STAFF'),
  retentionDate: date('retention_date'),
  remarks: text('remarks'),
  status: varchar('status', { length: 20 }).notNull().default('ACTIVE'),
  metadataJson: jsonb('metadata_json'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const documentVersions = pgTable('document_versions', {
  id: uuid('id').primaryKey().defaultRandom(),
  documentId: uuid('document_id').notNull().references(() => employeeDocuments.id, { onDelete: 'cascade' }),
  versionNumber: integer('version_number').notNull(),
  fileUrl: text('file_url').notNull(),
  fileName: varchar('file_name', { length: 255 }),
  fileSizeBytes: integer('file_size_bytes'),
  fileMimeType: varchar('file_mime_type', { length: 100 }),
  changeReason: text('change_reason'),
  uploadedByUserId: uuid('uploaded_by_user_id').references(() => users.id),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const documentExpiryAlerts = pgTable('document_expiry_alerts', {
  id: uuid('id').primaryKey().defaultRandom(),
  documentId: uuid('document_id').notNull().references(() => employeeDocuments.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  alertDaysThreshold: integer('alert_days_threshold').notNull(),
  alertDate: date('alert_date').notNull(),
  expiryDate: date('expiry_date').notNull(),
  alertStatus: varchar('alert_status', { length: 30 }).notNull().default('PENDING'),
  notifiedAt: timestamp('notified_at', { withTimezone: true }),
  notifiedToUserIds: text('notified_to_user_ids'),
  actionTaken: text('action_taken'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const documentAccessLogs = pgTable('document_access_logs', {
  id: uuid('id').primaryKey().defaultRandom(),
  documentId: uuid('document_id').notNull().references(() => employeeDocuments.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').references(() => employees.id, { onDelete: 'set null' }),
  userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
  accessType: varchar('access_type', { length: 30 }).notNull(),
  ipAddress: varchar('ip_address', { length: 45 }),
  userAgent: text('user_agent'),
  confidentialityLevel: varchar('confidentiality_level', { length: 30 }),
  justificationReason: text('justification_reason'),
  accessedAt: timestamp('accessed_at', { withTimezone: true }).notNull().defaultNow(),
});

export const documentRetentionPolicies = pgTable('document_retention_policies', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').references(() => companies.id),
  policyName: varchar('policy_name', { length: 100 }).notNull(),
  categoryCode: varchar('category_code', { length: 50 }).notNull(),
  retentionYears: integer('retention_years').notNull().default(5),
  retentionTrigger: varchar('retention_trigger', { length: 50 }).notNull().default('SEPARATION_DATE'),
  actionOnExpiry: varchar('action_on_expiry', { length: 50 }).notNull().default('ARCHIVE'),
  description: text('description'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const employeeStatusHistory = pgTable('employee_status_history', {
  id: uuid('id').primaryKey().defaultRandom(),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  previousStatus: varchar('previous_status', { length: 40 }),
  newStatus: varchar('new_status', { length: 40 }).notNull(),
  changeReason: text('change_reason').notNull(),
  effectiveDate: date('effective_date').notNull().default(sql`CURRENT_DATE`),
  remarks: text('remarks'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  createdBy: uuid('created_by').references(() => users.id),
});

export const employeeAttendanceSettings = pgTable('employee_attendance_settings', {
  id: uuid('id').primaryKey().defaultRandom(),
  employeeId: uuid('employee_id').notNull().unique().references(() => employees.id, { onDelete: 'cascade' }),
  attendanceMachineId: varchar('attendance_machine_id', { length: 50 }),
  webInAllowed: boolean('web_in_allowed').notNull().default(true),
  webOutAllowed: boolean('web_out_allowed').notNull().default(true),
  mobileInAllowed: boolean('mobile_in_allowed').notNull().default(false),
  mobileOutAllowed: boolean('mobile_out_allowed').notNull().default(false),
  isOvertimeEligible: boolean('is_overtime_eligible').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// ==========================================
// DRIZZLE RELATIONS (EXISTING & PHASE 2)
// ==========================================

export const companiesRelations = relations(companies, ({ many }) => ({
  locations: many(locations),
  departments: many(departments),
  designations: many(designations),
  grades: many(grades),
  jobPositions: many(jobPositions),
  costCentres: many(costCentres),
  employeeCategories: many(employeeCategories),
  shifts: many(shifts),
  hrPolicies: many(hrPolicies),
  documentTemplates: many(documentTemplates),
  workCalendars: many(workCalendars),
  approvalWorkflows: many(approvalWorkflows),
  employees: many(employees),
}));

export const employeesRelations = relations(employees, ({ one, many }) => ({
  company: one(companies, { fields: [employees.companyId], references: [companies.id] }),
  location: one(locations, { fields: [employees.locationId], references: [locations.id] }),
  department: one(departments, { fields: [employees.departmentId], references: [departments.id] }),
  section: one(sections, { fields: [employees.sectionId], references: [sections.id] }),
  designation: one(designations, { fields: [employees.designationId], references: [designations.id] }),
  position: one(jobPositions, { fields: [employees.positionId], references: [jobPositions.id] }),
  grade: one(grades, { fields: [employees.gradeId], references: [grades.id] }),
  costCentre: one(costCentres, { fields: [employees.costCentreId], references: [costCentres.id] }),
  shift: one(shifts, { fields: [employees.shiftId], references: [shifts.id] }),
  employmentType: one(employmentTypes, { fields: [employees.employmentTypeId], references: [employmentTypes.id] }),
  employeeCategory: one(employeeCategories, { fields: [employees.employeeCategoryId], references: [employeeCategories.id] }),
  reportingManager: one(employees, { fields: [employees.reportingToEmployeeId], references: [employees.id], relationName: 'reportingChain' }),
  subordinates: many(employees, { relationName: 'reportingChain' }),
  assignments: many(employeeAssignments),
  contacts: many(employeeContacts),
  family: many(employeeFamily),
  emergencyContacts: many(employeeEmergencyContacts),
  identityDocuments: many(employeeIdentityDocuments),
  addresses: many(employeeAddresses),
  education: many(employeeEducation),
  qualifications: many(employeeQualifications),
  skills: many(employeeSkills),
  previousEmployment: many(employeePreviousEmployment),
  bankAccounts: many(employeeBankAccounts),
  taxInformation: many(employeeTaxInformation),
  eobi: many(employeeEobi),
  pessi: many(employeePessi),
  documents: many(employeeDocuments),
  statusHistory: many(employeeStatusHistory),
  attendanceSettings: one(employeeAttendanceSettings),
}));

export const employeeAttendanceSettingsRelations = relations(employeeAttendanceSettings, ({ one }) => ({
  employee: one(employees, { fields: [employeeAttendanceSettings.employeeId], references: [employees.id] }),
}));

export const employeeAssignmentsRelations = relations(employeeAssignments, ({ one }) => ({
  employee: one(employees, { fields: [employeeAssignments.employeeId], references: [employees.id] }),
  company: one(companies, { fields: [employeeAssignments.companyId], references: [companies.id] }),
  location: one(locations, { fields: [employeeAssignments.locationId], references: [locations.id] }),
  department: one(departments, { fields: [employeeAssignments.departmentId], references: [departments.id] }),
  section: one(sections, { fields: [employeeAssignments.sectionId], references: [sections.id] }),
  designation: one(designations, { fields: [employeeAssignments.designationId], references: [designations.id] }),
  position: one(jobPositions, { fields: [employeeAssignments.positionId], references: [jobPositions.id] }),
  grade: one(grades, { fields: [employeeAssignments.gradeId], references: [grades.id] }),
  costCentre: one(costCentres, { fields: [employeeAssignments.costCentreId], references: [costCentres.id] }),
  shift: one(shifts, { fields: [employeeAssignments.shiftId], references: [shifts.id] }),
  reportingManager: one(employees, { fields: [employeeAssignments.reportingToEmployeeId], references: [employees.id] }),
}));

export const locationsRelations = relations(locations, ({ one, many }) => ({
  company: one(companies, { fields: [locations.companyId], references: [companies.id] }),
  departments: many(departments),
  jobPositions: many(jobPositions),
}));

export const departmentsRelations = relations(departments, ({ one, many }) => ({
  company: one(companies, { fields: [departments.companyId], references: [companies.id] }),
  location: one(locations, { fields: [departments.locationId], references: [locations.id] }),
  parentDepartment: one(departments, { fields: [departments.parentDepartmentId], references: [departments.id], relationName: 'parentChild' }),
  subDepartments: many(departments, { relationName: 'parentChild' }),
  sections: many(sections),
  jobPositions: many(jobPositions),
}));

export const sectionsRelations = relations(sections, ({ one, many }) => ({
  department: one(departments, { fields: [sections.departmentId], references: [departments.id] }),
  location: one(locations, { fields: [sections.locationId], references: [locations.id] }),
  jobPositions: many(jobPositions),
}));

export const jobPositionsRelations = relations(jobPositions, ({ one, many }) => ({
  company: one(companies, { fields: [jobPositions.companyId], references: [companies.id] }),
  location: one(locations, { fields: [jobPositions.locationId], references: [locations.id] }),
  department: one(departments, { fields: [jobPositions.departmentId], references: [departments.id] }),
  section: one(sections, { fields: [jobPositions.sectionId], references: [sections.id] }),
  designation: one(designations, { fields: [jobPositions.designationId], references: [designations.id] }),
  grade: one(grades, { fields: [jobPositions.gradeId], references: [grades.id] }),
  reportingPosition: one(jobPositions, { fields: [jobPositions.reportingPositionId], references: [jobPositions.id], relationName: 'positionHierarchy' }),
  subordinatePositions: many(jobPositions, { relationName: 'positionHierarchy' }),
}));

export const approvalWorkflowsRelations = relations(approvalWorkflows, ({ one, many }) => ({
  company: one(companies, { fields: [approvalWorkflows.companyId], references: [companies.id] }),
  levels: many(approvalLevels),
}));

export const approvalLevelsRelations = relations(approvalLevels, ({ one, many }) => ({
  workflow: one(approvalWorkflows, { fields: [approvalLevels.workflowId], references: [approvalWorkflows.id] }),
}));

export const workCalendarsRelations = relations(workCalendars, ({ one, many }) => ({
  company: one(companies, { fields: [workCalendars.companyId], references: [companies.id] }),
  weeklyOffRules: many(weeklyOffRules),
  holidays: many(holidays),
}));

// ==========================================
// PHASE 3: RECRUITMENT & HIRING SCHEMA
// ==========================================

export const candidateSources = pgTable('candidate_sources', {
  id: uuid('id').primaryKey().defaultRandom(),
  sourceCode: varchar('source_code', { length: 30 }).notNull().unique(),
  sourceName: varchar('source_name', { length: 100 }).notNull(),
  sourceType: varchar('source_type', { length: 50 }).notNull(), // Job Portal, Referral, Agency, Social Media, Direct, Walk-in
  description: text('description'),
  status: varchar('status', { length: 20 }).notNull().default('ACTIVE'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const recruitmentAgencies = pgTable('recruitment_agencies', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').references(() => companies.id, { onDelete: 'cascade' }),
  agencyName: varchar('agency_name', { length: 150 }).notNull(),
  contactPerson: varchar('contact_person', { length: 100 }).notNull(),
  phone: varchar('phone', { length: 50 }).notNull(),
  email: varchar('email', { length: 150 }).notNull(),
  address: text('address'),
  commissionTerms: text('commission_terms'),
  agreementReference: varchar('agreement_reference', { length: 100 }),
  status: varchar('status', { length: 20 }).notNull().default('ACTIVE'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const jobDescriptions = pgTable('job_descriptions', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  positionId: uuid('position_id').references(() => jobPositions.id, { onDelete: 'set null' }),
  designationId: uuid('designation_id').notNull().references(() => designations.id, { onDelete: 'restrict' }),
  departmentId: uuid('department_id').notNull().references(() => departments.id, { onDelete: 'restrict' }),
  jdCode: varchar('jd_code', { length: 30 }).notNull(),
  jobTitle: varchar('job_title', { length: 150 }).notNull(),
  jobPurpose: text('job_purpose').notNull(),
  keyResponsibilities: text('key_responsibilities').notNull(),
  keyPerformanceIndicators: text('key_performance_indicators'),
  requiredQualification: text('required_qualification').notNull(),
  requiredExperience: text('required_experience').notNull(),
  requiredSkills: text('required_skills').notNull(),
  behavioralCompetencies: text('behavioral_competencies'),
  workingConditions: text('working_conditions'),
  version: varchar('version', { length: 20 }).notNull().default('1.0'),
  isCurrent: boolean('is_current').notNull().default(true),
  status: varchar('status', { length: 20 }).notNull().default('ACTIVE'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  createdBy: uuid('created_by').references(() => users.id),
}, (t) => [
  uniqueIndex('uq_company_jd_version').on(t.companyId, t.jdCode, t.version),
]);

export const manpowerRequisitions = pgTable('manpower_requisitions', {
  id: uuid('id').primaryKey().defaultRandom(),
  requisitionNumber: varchar('requisition_number', { length: 30 }).notNull().unique(), // e.g. MR-2026-0001
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  locationId: uuid('location_id').notNull().references(() => locations.id, { onDelete: 'restrict' }),
  departmentId: uuid('department_id').notNull().references(() => departments.id, { onDelete: 'restrict' }),
  sectionId: uuid('section_id').references(() => sections.id, { onDelete: 'set null' }),
  positionId: uuid('position_id').notNull().references(() => jobPositions.id, { onDelete: 'restrict' }),
  designationId: uuid('designation_id').notNull().references(() => designations.id, { onDelete: 'restrict' }),
  gradeId: uuid('grade_id').references(() => grades.id, { onDelete: 'set null' }),
  employmentTypeId: uuid('employment_type_id').references(() => employmentTypes.id, { onDelete: 'set null' }),
  employeeCategoryId: uuid('employee_category_id').references(() => employeeCategories.id, { onDelete: 'set null' }),
  requisitionType: varchar('requisition_type', { length: 30 }).notNull().default('New Position'), // New Position, Replacement
  replacementForEmployeeId: uuid('replacement_for_employee_id').references(() => employees.id, { onDelete: 'set null' }),
  requiredHeadcount: integer('required_headcount').notNull().default(1),
  targetJoiningDate: date('target_joining_date').notNull(),
  minSalary: numeric('min_salary', { precision: 15, scale: 2 }),
  maxSalary: numeric('max_salary', { precision: 15, scale: 2 }),
  justificationReason: text('justification_reason').notNull(),
  requiredQualification: text('required_qualification'),
  requiredExperience: text('required_experience'),
  requiredSkills: text('required_skills'),
  requestedByUserId: uuid('requested_by_user_id').notNull().references(() => users.id),
  requestDate: date('request_date').notNull().default(sql`CURRENT_DATE`),
  status: varchar('status', { length: 30 }).notNull().default('DRAFT'), // DRAFT, SUBMITTED, UNDER_REVIEW, APPROVAL_PENDING, APPROVED, REJECTED, CANCELLED, CLOSED
  workflowId: uuid('workflow_id').references(() => approvalWorkflows.id),
  remarks: text('remarks'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const requisitionApprovals = pgTable('requisition_approvals', {
  id: uuid('id').primaryKey().defaultRandom(),
  requisitionId: uuid('requisition_id').notNull().references(() => manpowerRequisitions.id, { onDelete: 'cascade' }),
  levelOrder: integer('level_order').notNull(),
  levelName: varchar('level_name', { length: 100 }).notNull(),
  approverUserId: uuid('approver_user_id').notNull().references(() => users.id),
  action: varchar('action', { length: 30 }).notNull(), // APPROVED, REJECTED, RETURNED, DELEGATED
  comments: text('comments'),
  actionDate: timestamp('action_date', { withTimezone: true }).notNull().defaultNow(),
});

export const vacancies = pgTable('vacancies', {
  id: uuid('id').primaryKey().defaultRandom(),
  vacancyCode: varchar('vacancy_code', { length: 30 }).notNull().unique(), // e.g. VAC-2026-0001
  requisitionId: uuid('requisition_id').references(() => manpowerRequisitions.id, { onDelete: 'set null' }),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  locationId: uuid('location_id').notNull().references(() => locations.id, { onDelete: 'restrict' }),
  departmentId: uuid('department_id').notNull().references(() => departments.id, { onDelete: 'restrict' }),
  sectionId: uuid('section_id').references(() => sections.id, { onDelete: 'set null' }),
  positionId: uuid('position_id').notNull().references(() => jobPositions.id, { onDelete: 'restrict' }),
  designationId: uuid('designation_id').notNull().references(() => designations.id, { onDelete: 'restrict' }),
  gradeId: uuid('grade_id').references(() => grades.id, { onDelete: 'set null' }),
  jdId: uuid('jd_id').references(() => jobDescriptions.id, { onDelete: 'set null' }),
  vacancyTitle: varchar('vacancy_title', { length: 150 }).notNull(),
  approvedHeadcount: integer('approved_headcount').notNull().default(1),
  publishedDate: date('published_date').notNull().default(sql`CURRENT_DATE`),
  targetClosureDate: date('target_closure_date'),
  recruiterUserId: uuid('recruiter_user_id').references(() => users.id),
  postingChannels: text('posting_channels'), // JSON array: ["Portal", "LinkedIn", "Internal"]
  status: varchar('status', { length: 30 }).notNull().default('OPEN'), // OPEN, ON_HOLD, CLOSED, CANCELLED
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const candidates = pgTable('candidates', {
  id: uuid('id').primaryKey().defaultRandom(),
  candidateNumber: varchar('candidate_number', { length: 30 }).notNull().unique(), // e.g. CAN-0001
  firstName: varchar('first_name', { length: 100 }).notNull(),
  middleName: varchar('middle_name', { length: 100 }),
  lastName: varchar('last_name', { length: 100 }).notNull().default(' '),
  fullName: varchar('full_name', { length: 250 }).notNull(),
  fatherName: varchar('father_name', { length: 150 }),
  identityNumber: varchar('identity_number', { length: 50 }), // CNIC / Passport
  dateOfBirth: date('date_of_birth'),
  gender: varchar('gender', { length: 20 }), // Male, Female, Other
  mobile: varchar('mobile', { length: 50 }).notNull(),
  email: varchar('email', { length: 150 }).notNull(),
  city: varchar('city', { length: 100 }),
  province: varchar('province', { length: 100 }),
  country: varchar('country', { length: 100 }).default('Pakistan'),
  currentEmployer: varchar('current_employer', { length: 150 }),
  currentDesignation: varchar('current_designation', { length: 150 }),
  currentSalary: numeric('current_salary', { precision: 15, scale: 2 }),
  expectedSalary: numeric('expected_salary', { precision: 15, scale: 2 }),
  noticePeriodDays: integer('notice_period_days').default(30),
  totalExperienceYears: numeric('total_experience_years', { precision: 4, scale: 1 }).default('0.0'),
  relevantExperienceYears: numeric('relevant_experience_years', { precision: 4, scale: 1 }).default('0.0'),
  highestQualification: varchar('highest_qualification', { length: 100 }),
  primarySkills: text('primary_skills'),
  sourceId: uuid('source_id').references(() => candidateSources.id, { onDelete: 'set null' }),
  candidateStatus: varchar('candidate_status', { length: 30 }).notNull().default('AVAILABLE'), // AVAILABLE, IN_PROCESS, SHORTLISTED, SELECTED, OFFERED, HIRED, REJECTED, BLACKLISTED
  convertedEmployeeId: uuid('converted_employee_id').references(() => employees.id, { onDelete: 'set null' }),
  remarks: text('remarks'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const candidateApplications = pgTable('candidate_applications', {
  id: uuid('id').primaryKey().defaultRandom(),
  applicationNumber: varchar('application_number', { length: 30 }).notNull().unique(), // e.g. APP-2026-0001
  candidateId: uuid('candidate_id').notNull().references(() => candidates.id, { onDelete: 'cascade' }),
  vacancyId: uuid('vacancy_id').notNull().references(() => vacancies.id, { onDelete: 'restrict' }),
  applicationDate: date('application_date').notNull().default(sql`CURRENT_DATE`),
  sourceId: uuid('source_id').references(() => candidateSources.id, { onDelete: 'set null' }),
  agencyId: uuid('agency_id').references(() => recruitmentAgencies.id, { onDelete: 'set null' }),
  recruiterUserId: uuid('recruiter_user_id').references(() => users.id),
  currentStage: varchar('current_stage', { length: 30 }).notNull().default('NEW'), // NEW, SCREENING, SHORTLISTED, TEST, INTERVIEW, SELECTION, OFFER, PRE_EMPLOYMENT, JOINING, JOINED, REJECTED, WITHDRAWN
  applicationStatus: varchar('application_status', { length: 30 }).notNull().default('NEW'),
  rejectionReason: text('rejection_reason'),
  remarks: text('remarks'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const employeeReferrals = pgTable('employee_referrals', {
  id: uuid('id').primaryKey().defaultRandom(),
  referringEmployeeId: uuid('referring_employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  candidateId: uuid('candidate_id').notNull().references(() => candidates.id, { onDelete: 'cascade' }),
  vacancyId: uuid('vacancy_id').references(() => vacancies.id, { onDelete: 'set null' }),
  applicationId: uuid('application_id').references(() => candidateApplications.id, { onDelete: 'set null' }),
  referralDate: date('referral_date').notNull().default(sql`CURRENT_DATE`),
  relationship: varchar('relationship', { length: 100 }),
  referralBonusEligible: boolean('referral_bonus_eligible').default(false),
  referralStatus: varchar('referral_status', { length: 30 }).notNull().default('SUBMITTED'), // SUBMITTED, ACKNOWLEDGED, CANDIDATE_HIRED, REWARD_PAID, REJECTED
  remarks: text('remarks'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const candidateResumes = pgTable('candidate_resumes', {
  id: uuid('id').primaryKey().defaultRandom(),
  candidateId: uuid('candidate_id').notNull().references(() => candidates.id, { onDelete: 'cascade' }),
  applicationId: uuid('application_id').references(() => candidateApplications.id, { onDelete: 'set null' }),
  fileName: varchar('file_name', { length: 200 }).notNull(),
  fileUrl: text('file_url').notNull(),
  fileType: varchar('file_type', { length: 50 }).default('PDF'),
  fileSizeBytes: integer('file_size_bytes'),
  version: varchar('version', { length: 20 }).default('1.0'),
  isCurrent: boolean('is_current').notNull().default(true),
  uploadedAt: timestamp('uploaded_at', { withTimezone: true }).notNull().defaultNow(),
});

export const candidateScreenings = pgTable('candidate_screenings', {
  id: uuid('id').primaryKey().defaultRandom(),
  applicationId: uuid('application_id').notNull().references(() => candidateApplications.id, { onDelete: 'cascade' }),
  screenedByUserId: uuid('screened_by_user_id').notNull().references(() => users.id),
  screeningDate: date('screening_date').notNull().default(sql`CURRENT_DATE`),
  qualificationMatch: boolean('qualification_match').notNull().default(true),
  experienceMatch: boolean('experience_match').notNull().default(true),
  skillsMatch: boolean('skills_match').notNull().default(true),
  salaryFit: boolean('salary_fit').notNull().default(true),
  noticePeriodAcceptable: boolean('notice_period_acceptable').notNull().default(true),
  screeningResult: varchar('screening_result', { length: 20 }).notNull(), // PASS, FAIL, HOLD
  recommendation: varchar('recommendation', { length: 30 }).notNull(), // PROCEED_TO_TEST, PROCEED_TO_INTERVIEW, SHORTLIST, REJECT
  comments: text('comments'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const candidateInterviews = pgTable('candidate_interviews', {
  id: uuid('id').primaryKey().defaultRandom(),
  applicationId: uuid('application_id').notNull().references(() => candidateApplications.id, { onDelete: 'cascade' }),
  candidateId: uuid('candidate_id').notNull().references(() => candidates.id, { onDelete: 'cascade' }),
  vacancyId: uuid('vacancy_id').notNull().references(() => vacancies.id, { onDelete: 'restrict' }),
  roundNumber: integer('round_number').notNull().default(1),
  interviewType: varchar('interview_type', { length: 50 }).notNull(), // HR Interview, Technical Interview, Department Interview, Management Interview, Final Interview
  interviewMode: varchar('interview_mode', { length: 30 }).notNull().default('In-Person'), // In-Person, Video Call, Phone
  scheduledDate: date('scheduled_date').notNull(),
  scheduledTime: varchar('scheduled_time', { length: 10 }).notNull(), // e.g. "14:30"
  locationVenue: varchar('location_venue', { length: 200 }),
  meetingLink: text('meeting_link'),
  interviewStatus: varchar('interview_status', { length: 30 }).notNull().default('SCHEDULED'), // SCHEDULED, IN_PROGRESS, COMPLETED, CANCELLED, RESCHEDULED, NO_SHOW
  overallResult: varchar('overall_result', { length: 30 }), // RECOMMENDED, NOT_RECOMMENDED, ON_HOLD, FURTHER_INTERVIEW
  remarks: text('remarks'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const interviewPanelMembers = pgTable('interview_panel_members', {
  id: uuid('id').primaryKey().defaultRandom(),
  interviewId: uuid('interview_id').notNull().references(() => candidateInterviews.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').references(() => employees.id, { onDelete: 'set null' }),
  externalInterviewerName: varchar('external_interviewer_name', { length: 150 }),
  roleInInterview: varchar('role_in_interview', { length: 50 }).notNull().default('Panelist'), // Lead Interviewer, Technical Evaluator, HR Observer
  sequence: integer('sequence').default(1),
});

export const interviewEvaluations = pgTable('interview_evaluations', {
  id: uuid('id').primaryKey().defaultRandom(),
  interviewId: uuid('interview_id').notNull().references(() => candidateInterviews.id, { onDelete: 'cascade' }),
  evaluatorEmployeeId: uuid('evaluator_employee_id').references(() => employees.id, { onDelete: 'set null' }),
  evaluatorUserId: uuid('evaluator_user_id').references(() => users.id),
  technicalRating: integer('technical_rating'), // 1 to 5
  jobKnowledgeRating: integer('job_knowledge_rating'), // 1 to 5
  communicationRating: integer('communication_rating'), // 1 to 5
  problemSolvingRating: integer('problem_solving_rating'), // 1 to 5
  leadershipRating: integer('leadership_rating'), // 1 to 5
  culturalFitRating: integer('cultural_fit_rating'), // 1 to 5
  averageScore: numeric('average_score', { precision: 3, scale: 2 }),
  recommendation: varchar('recommendation', { length: 30 }).notNull(), // SELECT, REJECT, HOLD, FURTHER_INTERVIEW
  strengths: text('strengths'),
  weaknesses: text('weaknesses'),
  detailedComments: text('detailed_comments'),
  evaluationDate: date('evaluation_date').notNull().default(sql`CURRENT_DATE`),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const candidateAssessments = pgTable('candidate_assessments', {
  id: uuid('id').primaryKey().defaultRandom(),
  applicationId: uuid('application_id').notNull().references(() => candidateApplications.id, { onDelete: 'cascade' }),
  candidateId: uuid('candidate_id').notNull().references(() => candidates.id, { onDelete: 'cascade' }),
  assessmentName: varchar('assessment_name', { length: 150 }).notNull(),
  assessmentType: varchar('assessment_type', { length: 50 }).notNull(), // Technical Test, Aptitude Test, Personality Test, Coding Challenge
  conductedDate: date('conducted_date').notNull().default(sql`CURRENT_DATE`),
  maxMarks: numeric('max_marks', { precision: 6, scale: 2 }).notNull().default('100.00'),
  obtainedMarks: numeric('obtained_marks', { precision: 6, scale: 2 }).notNull(),
  passingPercentage: numeric('passing_percentage', { precision: 5, scale: 2 }).notNull().default('60.00'),
  percentage: numeric('percentage', { precision: 5, scale: 2 }).notNull(),
  result: varchar('result', { length: 20 }).notNull(), // PASS, FAIL, HOLD
  evaluatorUserId: uuid('evaluator_user_id').references(() => users.id),
  documentUrl: text('document_url'),
  remarks: text('remarks'),
  sourceType: varchar('source_type', { length: 40 }).notNull().default('INTERVIEWER_ASSESSMENT'), // CANDIDATE_QUESTIONNAIRE, INTERVIEWER_ASSESSMENT, PRACTICAL_TEST
  attemptId: uuid('attempt_id'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const candidateSelections = pgTable('candidate_selections', {
  id: uuid('id').primaryKey().defaultRandom(),
  applicationId: uuid('application_id').notNull().references(() => candidateApplications.id, { onDelete: 'cascade' }),
  candidateId: uuid('candidate_id').notNull().references(() => candidates.id, { onDelete: 'cascade' }),
  vacancyId: uuid('vacancy_id').notNull().references(() => vacancies.id, { onDelete: 'restrict' }),
  recommendedDesignationId: uuid('recommended_designation_id').notNull().references(() => designations.id, { onDelete: 'restrict' }),
  recommendedGradeId: uuid('recommended_grade_id').notNull().references(() => grades.id, { onDelete: 'restrict' }),
  proposedSalary: numeric('proposed_salary', { precision: 15, scale: 2 }).notNull(),
  employmentTypeId: uuid('employment_type_id').references(() => employmentTypes.id, { onDelete: 'set null' }),
  employeeCategoryId: uuid('employee_category_id').references(() => employeeCategories.id, { onDelete: 'set null' }),
  proposedJoiningDate: date('proposed_joining_date').notNull(),
  reportingManagerEmployeeId: uuid('reporting_manager_employee_id').references(() => employees.id, { onDelete: 'set null' }),
  costCentreId: uuid('cost_centre_id').references(() => costCentres.id, { onDelete: 'set null' }),
  selectionStatus: varchar('selection_status', { length: 30 }).notNull().default('PENDING_APPROVAL'), // PENDING_APPROVAL, APPROVED, REJECTED
  selectionRemarks: text('selection_remarks'),
  approvedByUserId: uuid('approved_by_user_id').references(() => users.id),
  approvalDate: timestamp('approval_date', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const candidateOffers = pgTable('candidate_offers', {
  id: uuid('id').primaryKey().defaultRandom(),
  offerNumber: varchar('offer_number', { length: 30 }).notNull().unique(), // e.g. OFF-2026-0001
  applicationId: uuid('application_id').notNull().references(() => candidateApplications.id, { onDelete: 'cascade' }),
  candidateId: uuid('candidate_id').notNull().references(() => candidates.id, { onDelete: 'cascade' }),
  positionId: uuid('position_id').notNull().references(() => jobPositions.id, { onDelete: 'restrict' }),
  designationId: uuid('designation_id').notNull().references(() => designations.id, { onDelete: 'restrict' }),
  gradeId: uuid('grade_id').notNull().references(() => grades.id, { onDelete: 'restrict' }),
  templateId: uuid('template_id').references(() => documentTemplates.id, { onDelete: 'set null' }),
  baseSalary: numeric('base_salary', { precision: 15, scale: 2 }).notNull(),
  allowancesBreakdown: jsonb('allowances_breakdown'),
  grossSalary: numeric('gross_salary', { precision: 15, scale: 2 }).notNull(),
  benefitsSummary: text('benefits_summary'),
  offerDate: date('offer_date').notNull().default(sql`CURRENT_DATE`),
  joiningDate: date('joining_date').notNull(),
  expiryDate: date('expiry_date').notNull(),
  offerStatus: varchar('offer_status', { length: 30 }).notNull().default('DRAFT'), // DRAFT, APPROVAL_PENDING, APPROVED, ISSUED, ACCEPTED, REJECTED, EXPIRED, WITHDRAWN
  generatedOfferLetterText: text('generated_offer_letter_text'),
  candidateSignedDocumentUrl: text('candidate_signed_document_url'),
  acceptanceRejectionDate: date('acceptance_rejection_date'),
  acceptanceNotes: text('acceptance_notes'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const preEmploymentChecklists = pgTable('pre_employment_checklists', {
  id: uuid('id').primaryKey().defaultRandom(),
  applicationId: uuid('application_id').notNull().references(() => candidateApplications.id, { onDelete: 'cascade' }),
  candidateId: uuid('candidate_id').notNull().references(() => candidates.id, { onDelete: 'cascade' }),
  checkType: varchar('check_type', { length: 50 }).notNull(), // CNIC, Degree, Experience, Background, Medical, Police
  itemName: varchar('item_name', { length: 150 }).notNull(),
  isMandatory: boolean('is_mandatory').notNull().default(true),
  isSubmitted: boolean('is_submitted').notNull().default(false),
  documentReferenceUrl: text('document_reference_url'),
  verificationStatus: varchar('verification_status', { length: 30 }).notNull().default('PENDING'), // PENDING, VERIFIED, REJECTED, NOT_REQUIRED, OVERRIDDEN
  verifiedByUserId: uuid('verified_by_user_id').references(() => users.id),
  verifiedDate: date('verified_date'),
  overrideReason: text('override_reason'),
  overrideByUserId: uuid('override_by_user_id').references(() => users.id),
  remarks: text('remarks'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

// ==========================================
// DRIZZLE RELATIONS (RECRUITMENT)
// ==========================================

export const manpowerRequisitionsRelations = relations(manpowerRequisitions, ({ one, many }) => ({
  company: one(companies, { fields: [manpowerRequisitions.companyId], references: [companies.id] }),
  location: one(locations, { fields: [manpowerRequisitions.locationId], references: [locations.id] }),
  department: one(departments, { fields: [manpowerRequisitions.departmentId], references: [departments.id] }),
  position: one(jobPositions, { fields: [manpowerRequisitions.positionId], references: [jobPositions.id] }),
  designation: one(designations, { fields: [manpowerRequisitions.designationId], references: [designations.id] }),
  grade: one(grades, { fields: [manpowerRequisitions.gradeId], references: [grades.id] }),
  requestedBy: one(users, { fields: [manpowerRequisitions.requestedByUserId], references: [users.id] }),
  approvals: many(requisitionApprovals),
  vacancies: many(vacancies),
}));

export const vacanciesRelations = relations(vacancies, ({ one, many }) => ({
  requisition: one(manpowerRequisitions, { fields: [vacancies.requisitionId], references: [manpowerRequisitions.id] }),
  company: one(companies, { fields: [vacancies.companyId], references: [companies.id] }),
  location: one(locations, { fields: [vacancies.locationId], references: [locations.id] }),
  department: one(departments, { fields: [vacancies.departmentId], references: [departments.id] }),
  position: one(jobPositions, { fields: [vacancies.positionId], references: [jobPositions.id] }),
  designation: one(designations, { fields: [vacancies.designationId], references: [designations.id] }),
  jd: one(jobDescriptions, { fields: [vacancies.jdId], references: [jobDescriptions.id] }),
  applications: many(candidateApplications),
}));

export const candidatesRelations = relations(candidates, ({ one, many }) => ({
  source: one(candidateSources, { fields: [candidates.sourceId], references: [candidateSources.id] }),
  convertedEmployee: one(employees, { fields: [candidates.convertedEmployeeId], references: [employees.id] }),
  applications: many(candidateApplications),
  resumes: many(candidateResumes),
  referrals: many(employeeReferrals),
}));

export const candidateApplicationsRelations = relations(candidateApplications, ({ one, many }) => ({
  candidate: one(candidates, { fields: [candidateApplications.candidateId], references: [candidates.id] }),
  vacancy: one(vacancies, { fields: [candidateApplications.vacancyId], references: [vacancies.id] }),
  source: one(candidateSources, { fields: [candidateApplications.sourceId], references: [candidateSources.id] }),
  agency: one(recruitmentAgencies, { fields: [candidateApplications.agencyId], references: [recruitmentAgencies.id] }),
  recruiter: one(users, { fields: [candidateApplications.recruiterUserId], references: [users.id] }),
  screenings: many(candidateScreenings),
  interviews: many(candidateInterviews),
  assessments: many(candidateAssessments),
  selections: many(candidateSelections),
  offers: many(candidateOffers),
  checklists: many(preEmploymentChecklists),
}));

export const candidateInterviewsRelations = relations(candidateInterviews, ({ one, many }) => ({
  application: one(candidateApplications, { fields: [candidateInterviews.applicationId], references: [candidateApplications.id] }),
  candidate: one(candidates, { fields: [candidateInterviews.candidateId], references: [candidates.id] }),
  vacancy: one(vacancies, { fields: [candidateInterviews.vacancyId], references: [vacancies.id] }),
  panelMembers: many(interviewPanelMembers),
  evaluations: many(interviewEvaluations),
}));

// ==========================================
// PHASE 4: EMPLOYEE ONBOARDING & JOINING SCHEMA
// ==========================================

export const onboardingRecords = pgTable('onboarding_records', {
  id: uuid('id').primaryKey().defaultRandom(),
  onboardingNumber: varchar('onboarding_number', { length: 30 }).notNull(), // e.g. ONB-2026-0001
  candidateId: uuid('candidate_id').notNull().references(() => candidates.id, { onDelete: 'cascade' }),
  applicationId: uuid('application_id').notNull().references(() => candidateApplications.id, { onDelete: 'cascade' }),
  offerId: uuid('offer_id').references(() => candidateOffers.id, { onDelete: 'set null' }),
  requisitionId: uuid('requisition_id').references(() => manpowerRequisitions.id, { onDelete: 'set null' }),
  vacancyId: uuid('vacancy_id').references(() => vacancies.id, { onDelete: 'set null' }),
  employeeId: uuid('employee_id').references(() => employees.id, { onDelete: 'set null' }),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  locationId: uuid('location_id').notNull().references(() => locations.id, { onDelete: 'restrict' }),
  departmentId: uuid('department_id').notNull().references(() => departments.id, { onDelete: 'restrict' }),
  sectionId: uuid('section_id').references(() => sections.id, { onDelete: 'set null' }),
  positionId: uuid('position_id').notNull().references(() => jobPositions.id, { onDelete: 'restrict' }),
  designationId: uuid('designation_id').notNull().references(() => designations.id, { onDelete: 'restrict' }),
  gradeId: uuid('grade_id').references(() => grades.id, { onDelete: 'set null' }),
  employmentTypeId: uuid('employment_type_id').references(() => employmentTypes.id, { onDelete: 'set null' }),
  employeeCategoryId: uuid('employee_category_id').references(() => employeeCategories.id, { onDelete: 'set null' }),
  reportingManagerEmployeeId: uuid('reporting_manager_employee_id').references(() => employees.id, { onDelete: 'set null' }),
  shiftId: uuid('shift_id').references(() => shifts.id, { onDelete: 'set null' }),
  expectedJoiningDate: date('expected_joining_date').notNull(),
  actualJoiningDate: date('actual_joining_date'),
  onboardingStartDate: date('onboarding_start_date').notNull().default(sql`CURRENT_DATE`),
  onboardingCompletionDate: date('onboarding_completion_date'),
  status: varchar('status', { length: 40 }).notNull().default('INITIATED'), // INITIATED, PRE_JOINING, JOINING_PENDING, JOINED, DOCUMENT_VERIFICATION, REGISTRATION_PENDING, ALLOCATION_PENDING, TASKS_IN_PROGRESS, PROBATION_SETUP, COMPLETED, ON_HOLD, CANCELLED
  joiningStatus: varchar('joining_status', { length: 30 }).notNull().default('PENDING'), // PENDING, JOINED, NO_SHOW, DELAYED, CANCELLED
  remarks: text('remarks'),
  createdBy: uuid('created_by').references(() => users.id),
  updatedBy: uuid('updated_by').references(() => users.id),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const onboardingChecklistConfigs = pgTable('onboarding_checklist_configs', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').references(() => companies.id, { onDelete: 'cascade' }),
  itemCode: varchar('item_code', { length: 50 }).notNull(),
  itemName: varchar('item_name', { length: 150 }).notNull(),
  category: varchar('category', { length: 50 }).notNull(), // Pre-Joining, Registration, Verification, Allocation, Assets, Orientation, Compliance
  description: text('description'),
  responsibleDepartment: varchar('responsible_department', { length: 100 }).notNull().default('HR'), // HR, IT, Admin, Operations, Security
  isMandatory: boolean('is_mandatory').notNull().default(true),
  defaultDueDays: integer('default_due_days').notNull().default(3),
  sortOrder: integer('sort_order').notNull().default(1),
  status: varchar('status', { length: 20 }).notNull().default('ACTIVE'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const onboardingTasks = pgTable('onboarding_tasks', {
  id: uuid('id').primaryKey().defaultRandom(),
  onboardingId: uuid('onboarding_id').notNull().references(() => onboardingRecords.id, { onDelete: 'cascade' }),
  taskType: varchar('task_type', { length: 50 }).notNull(), // CHECKLIST, DOCUMENT, REGISTRATION, ALLOCATION, SHIFT, ID_CARD, ASSET, UNIFORM_PPE, SYSTEM_ACCESS, ORIENTATION, POLICY_ACK, PROBATION
  taskName: varchar('task_name', { length: 150 }).notNull(),
  description: text('description'),
  responsibleDepartment: varchar('responsible_department', { length: 100 }).notNull().default('HR'),
  responsibleUserId: uuid('responsible_user_id').references(() => users.id),
  dueDate: date('due_date'),
  completedDate: date('completed_date'),
  status: varchar('status', { length: 30 }).notNull().default('PENDING'), // PENDING, IN_PROGRESS, COMPLETED, WAIVED, NOT_APPLICABLE, OVERDUE
  priority: varchar('priority', { length: 20 }).notNull().default('MEDIUM'), // LOW, MEDIUM, HIGH, URGENT
  isMandatory: boolean('is_mandatory').notNull().default(true),
  isWaived: boolean('is_waived').notNull().default(false),
  waiverReason: text('waiver_reason'),
  waivedByUserId: uuid('waived_by_user_id').references(() => users.id),
  waivedAt: timestamp('waived_at', { withTimezone: true }),
  completedByUserId: uuid('completed_by_user_id').references(() => users.id),
  remarks: text('remarks'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const onboardingDocumentVerifications = pgTable('onboarding_document_verifications', {
  id: uuid('id').primaryKey().defaultRandom(),
  onboardingId: uuid('onboarding_id').notNull().references(() => onboardingRecords.id, { onDelete: 'cascade' }),
  candidateId: uuid('candidate_id').references(() => candidates.id, { onDelete: 'set null' }),
  employeeId: uuid('employee_id').references(() => employees.id, { onDelete: 'set null' }),
  documentType: varchar('document_type', { length: 60 }).notNull(), // CNIC, Degree, Experience, Medical, Police, Photo, Appointment Letter, Signed Offer, Bank Proof
  documentTitle: varchar('document_title', { length: 150 }).notNull(),
  documentReference: text('document_reference'),
  fileUrl: text('file_url'),
  submittedDate: date('submitted_date'),
  status: varchar('status', { length: 30 }).notNull().default('REQUIRED'), // REQUIRED, SUBMITTED, UNDER_VERIFICATION, VERIFIED, REJECTED, NOT_APPLICABLE, WAIVED
  isMandatory: boolean('is_mandatory').notNull().default(true),
  verifiedByUserId: uuid('verified_by_user_id').references(() => users.id),
  verificationDate: date('verification_date'),
  rejectionReason: text('rejection_reason'),
  remarks: text('remarks'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const employeeIdCards = pgTable('employee_id_cards', {
  id: uuid('id').primaryKey().defaultRandom(),
  onboardingId: uuid('onboarding_id').references(() => onboardingRecords.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  cardNumber: varchar('card_number', { length: 50 }).notNull(),
  cardType: varchar('card_type', { length: 50 }).notNull().default('Standard RFID Smart Card'),
  issueDate: date('issue_date').notNull().default(sql`CURRENT_DATE`),
  issuedByUserId: uuid('issued_by_user_id').references(() => users.id),
  cardStatus: varchar('card_status', { length: 30 }).notNull().default('ISSUED'), // PENDING, ISSUED, ACTIVE, LOST, DAMAGED, REPLACED, RETURNED, CANCELLED
  replacementDate: date('replacement_date'),
  replacementReason: text('replacement_reason'),
  returnDate: date('return_date'),
  remarks: text('remarks'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const onboardingAssetRequests = pgTable('onboarding_asset_requests', {
  id: uuid('id').primaryKey().defaultRandom(),
  onboardingId: uuid('onboarding_id').notNull().references(() => onboardingRecords.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').references(() => employees.id, { onDelete: 'set null' }),
  assetCategory: varchar('asset_category', { length: 50 }).notNull(), // Laptop, Desktop, Mobile, SIM, Furniture, Tools, Access Key, Other
  itemName: varchar('item_name', { length: 150 }).notNull(),
  specifications: text('specifications'),
  serialNumber: varchar('serial_number', { length: 100 }),
  assetTag: varchar('asset_tag', { length: 100 }),
  status: varchar('status', { length: 30 }).notNull().default('REQUESTED'), // REQUESTED, APPROVED, ALLOCATED, ISSUED, REJECTED, RETURNED
  requestedDate: date('requested_date').notNull().default(sql`CURRENT_DATE`),
  issuedDate: date('issued_date'),
  issuedByUserId: uuid('issued_by_user_id').references(() => users.id),
  acknowledgedByEmployee: boolean('acknowledged_by_employee').notNull().default(false),
  acknowledgementDate: date('acknowledgement_date'),
  remarks: text('remarks'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const onboardingUniformPpe = pgTable('onboarding_uniform_ppe', {
  id: uuid('id').primaryKey().defaultRandom(),
  onboardingId: uuid('onboarding_id').notNull().references(() => onboardingRecords.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').references(() => employees.id, { onDelete: 'set null' }),
  itemType: varchar('item_type', { length: 50 }).notNull(), // Uniform, Safety Shoes, Helmet, Gloves, Safety Goggles, High-Vis Vest, Ear Protection
  itemName: varchar('item_name', { length: 150 }).notNull(),
  sizeSpec: varchar('size_spec', { length: 50 }),
  quantity: integer('quantity').notNull().default(1),
  issueDate: date('issue_date'),
  issuedByUserId: uuid('issued_by_user_id').references(() => users.id),
  acknowledgedByEmployee: boolean('acknowledged_by_employee').notNull().default(false),
  status: varchar('status', { length: 30 }).notNull().default('PENDING'), // PENDING, ISSUED, REPLACED, RETURNED
  remarks: text('remarks'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const onboardingAccessRequests = pgTable('onboarding_access_requests', {
  id: uuid('id').primaryKey().defaultRandom(),
  onboardingId: uuid('onboarding_id').notNull().references(() => onboardingRecords.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').references(() => employees.id, { onDelete: 'set null' }),
  accessType: varchar('access_type', { length: 50 }).notNull(), // Company Email, HRMS Portal, ERP, Attendance System, Department Software, VPN / Network, Bio-Device
  systemName: varchar('system_name', { length: 100 }).notNull(),
  accountIdentifier: varchar('account_identifier', { length: 150 }),
  requestedDate: date('requested_date').notNull().default(sql`CURRENT_DATE`),
  requestedByUserId: uuid('requested_by_user_id').references(() => users.id),
  responsibleUserId: uuid('responsible_user_id').references(() => users.id),
  status: varchar('status', { length: 30 }).notNull().default('REQUESTED'), // REQUESTED, APPROVED, IN_PROGRESS, COMPLETED, REJECTED, NOT_REQUIRED
  completedDate: date('completed_date'),
  remarks: text('remarks'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const employeeOrientations = pgTable('employee_orientations', {
  id: uuid('id').primaryKey().defaultRandom(),
  onboardingId: uuid('onboarding_id').notNull().references(() => onboardingRecords.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').references(() => employees.id, { onDelete: 'set null' }),
  orientationDate: date('orientation_date').notNull(),
  locationVenue: varchar('location_venue', { length: 150 }),
  trainerName: varchar('trainer_name', { length: 150 }),
  topicsCovered: text('topics_covered'),
  employeeAttended: boolean('employee_attended').notNull().default(false),
  employeeAcknowledged: boolean('employee_acknowledged').notNull().default(false),
  acknowledgementDate: date('acknowledgement_date'),
  status: varchar('status', { length: 30 }).notNull().default('SCHEDULED'), // SCHEDULED, IN_PROGRESS, COMPLETED, RESCHEDULED, MISSED
  remarks: text('remarks'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const employeePolicyAcknowledgements = pgTable('employee_policy_acknowledgements', {
  id: uuid('id').primaryKey().defaultRandom(),
  onboardingId: uuid('onboarding_id').references(() => onboardingRecords.id, { onDelete: 'set null' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  policyId: uuid('policy_id').notNull().references(() => hrPolicies.id, { onDelete: 'restrict' }),
  policyCode: varchar('policy_code', { length: 50 }).notNull(),
  policyName: varchar('policy_name', { length: 150 }).notNull(),
  policyVersion: varchar('policy_version', { length: 20 }).notNull(),
  acknowledgementDate: date('acknowledgement_date'),
  acknowledgementMethod: varchar('acknowledgement_method', { length: 50 }).notNull().default('DIGITAL_SIGNATURE'), // DIGITAL_SIGNATURE, PORTAL_CHECKBOX, PHYSICAL_FORM
  status: varchar('status', { length: 30 }).notNull().default('PENDING'), // PENDING, ACKNOWLEDGED, WAIVED
  notes: text('notes'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('uq_emp_policy_version').on(t.employeeId, t.policyId, t.policyVersion),
]);

export const employeeProbationRecords = pgTable('employee_probation_records', {
  id: uuid('id').primaryKey().defaultRandom(),
  onboardingId: uuid('onboarding_id').references(() => onboardingRecords.id, { onDelete: 'set null' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  probationRequired: boolean('probation_required').notNull().default(true),
  probationStartDate: date('probation_start_date').notNull(),
  probationPeriodMonths: integer('probation_period_months').notNull().default(3),
  probationEndDate: date('probation_end_date').notNull(),
  confirmationDueDate: date('confirmation_due_date').notNull(),
  reportingManagerEmployeeId: uuid('reporting_manager_employee_id').references(() => employees.id, { onDelete: 'set null' }),
  status: varchar('status', { length: 30 }).notNull().default('IN_PROGRESS'), // NOT_STARTED, IN_PROGRESS, CONFIRMATION_DUE, EXTENDED, CONFIRMED, NOT_CONFIRMED, CLOSED
  reviewNotes: text('review_notes'),
  evaluationDate: date('evaluation_date'),
  evaluatedByUserId: uuid('evaluated_by_user_id').references(() => users.id),
  extendedUntilDate: date('extended_until_date'),
  remarks: text('remarks'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const onboardingStatusHistory = pgTable('onboarding_status_history', {
  id: uuid('id').primaryKey().defaultRandom(),
  onboardingId: uuid('onboarding_id').notNull().references(() => onboardingRecords.id, { onDelete: 'cascade' }),
  previousStatus: varchar('previous_status', { length: 40 }),
  newStatus: varchar('new_status', { length: 40 }).notNull(),
  changeReason: text('change_reason').notNull(),
  changedByUserId: uuid('changed_by_user_id').references(() => users.id),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

// ==========================================
// DRIZZLE RELATIONS (ONBOARDING)
// ==========================================

export const onboardingRecordsRelations = relations(onboardingRecords, ({ one, many }) => ({
  candidate: one(candidates, { fields: [onboardingRecords.candidateId], references: [candidates.id] }),
  application: one(candidateApplications, { fields: [onboardingRecords.applicationId], references: [candidateApplications.id] }),
  offer: one(candidateOffers, { fields: [onboardingRecords.offerId], references: [candidateOffers.id] }),
  requisition: one(manpowerRequisitions, { fields: [onboardingRecords.requisitionId], references: [manpowerRequisitions.id] }),
  vacancy: one(vacancies, { fields: [onboardingRecords.vacancyId], references: [vacancies.id] }),
  employee: one(employees, { fields: [onboardingRecords.employeeId], references: [employees.id] }),
  company: one(companies, { fields: [onboardingRecords.companyId], references: [companies.id] }),
  location: one(locations, { fields: [onboardingRecords.locationId], references: [locations.id] }),
  department: one(departments, { fields: [onboardingRecords.departmentId], references: [departments.id] }),
  section: one(sections, { fields: [onboardingRecords.sectionId], references: [sections.id] }),
  position: one(jobPositions, { fields: [onboardingRecords.positionId], references: [jobPositions.id] }),
  designation: one(designations, { fields: [onboardingRecords.designationId], references: [designations.id] }),
  grade: one(grades, { fields: [onboardingRecords.gradeId], references: [grades.id] }),
  employmentType: one(employmentTypes, { fields: [onboardingRecords.employmentTypeId], references: [employmentTypes.id] }),
  employeeCategory: one(employeeCategories, { fields: [onboardingRecords.employeeCategoryId], references: [employeeCategories.id] }),
  reportingManager: one(employees, { fields: [onboardingRecords.reportingManagerEmployeeId], references: [employees.id] }),
  shift: one(shifts, { fields: [onboardingRecords.shiftId], references: [shifts.id] }),
  tasks: many(onboardingTasks),
  documents: many(onboardingDocumentVerifications),
  idCards: many(employeeIdCards),
  assets: many(onboardingAssetRequests),
  uniformPpe: many(onboardingUniformPpe),
  accessRequests: many(onboardingAccessRequests),
  orientations: many(employeeOrientations),
  policies: many(employeePolicyAcknowledgements),
  probations: many(employeeProbationRecords),
  statusHistory: many(onboardingStatusHistory),
}));

export const onboardingTasksRelations = relations(onboardingTasks, ({ one }) => ({
  onboarding: one(onboardingRecords, { fields: [onboardingTasks.onboardingId], references: [onboardingRecords.id] }),
  responsibleUser: one(users, { fields: [onboardingTasks.responsibleUserId], references: [users.id] }),
  waivedByUser: one(users, { fields: [onboardingTasks.waivedByUserId], references: [users.id] }),
  completedByUser: one(users, { fields: [onboardingTasks.completedByUserId], references: [users.id] }),
}));

// ==========================================
// PHASE 5: ATTENDANCE & TIME MANAGEMENT SCHEMA
// ==========================================

// 0. Site Attendance Connectors (for multi-location / edge agents, e.g. Location 3 PC agent)
export const siteConnectors = pgTable('site_connectors', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  locationId: uuid('location_id').references(() => locations.id, { onDelete: 'set null' }),
  connectorCode: varchar('connector_code', { length: 50 }).notNull().unique(),
  connectorName: varchar('connector_name', { length: 150 }).notNull(),
  apiKey: varchar('api_key', { length: 255 }).notNull(),
  hostName: varchar('host_name', { length: 150 }),
  ipAddress: varchar('ip_address', { length: 50 }),
  osInfo: varchar('os_info', { length: 150 }),
  version: varchar('version', { length: 50 }).notNull().default('1.0.0'),
  status: varchar('status', { length: 30 }).notNull().default('ONLINE'), // ONLINE, OFFLINE, DEGRADED, STANDBY
  lastHeartbeatAt: timestamp('last_heartbeat_at', { withTimezone: true }),
  syncIntervalMinutes: integer('sync_interval_minutes').notNull().default(30),
  bufferCount: integer('buffer_count').notNull().default(0),
  configJson: text('config_json'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// 1. Biometric & Edge Attendance Devices (ZKTeco CL2010A, CL4000A, MB460/ID, etc.)
export const attendanceDevices = pgTable('attendance_devices', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  locationId: uuid('location_id').notNull().references(() => locations.id, { onDelete: 'restrict' }),
  deviceCode: varchar('device_code', { length: 50 }).notNull(),
  deviceName: varchar('device_name', { length: 150 }).notNull(),
  deviceIp: varchar('device_ip', { length: 50 }),
  port: integer('port').default(4370),
  deviceType: varchar('device_type', { length: 50 }).notNull().default('Biometric/Fingerprint'),
  model: varchar('model', { length: 50 }).default('CL4000A'), // CL2010A, CL4000A, MB460/ID, GENERIC_ZK
  serialNumber: varchar('serial_number', { length: 100 }),
  commPassword: varchar('comm_password', { length: 50 }).default('0'),
  connectionType: varchar('connection_type', { length: 50 }).notNull().default('SITE_CONNECTOR'), // DIRECT_TCP, SITE_CONNECTOR, ADMS_PUSH, V2011_SYNC
  transport: varchar('transport', { length: 50 }).default('DIRECT_TCP'), // DIRECT_TCP, CONNECTOR_ASSIGNED, CLOUD_ADMS
  isActive: boolean('is_active').notNull().default(true),
  siteConnectorId: uuid('site_connector_id').references(() => siteConnectors.id, { onDelete: 'set null' }),
  syncIntervalMinutes: integer('sync_interval_minutes').notNull().default(30),
  firmwareVersion: varchar('firmware_version', { length: 100 }),
  deviceLocationNote: text('device_location_note'),
  healthStatus: varchar('health_status', { length: 30 }).notNull().default('HEALTHY'), // HEALTHY, WARNING, ERROR, OFFLINE
  lastErrorMessage: text('last_error_message'),
  lastSuccessSyncAt: timestamp('last_success_sync_at', { withTimezone: true }),
  totalPunchesSynced: integer('total_punches_synced').notNull().default(0),
  status: varchar('status', { length: 30 }).notNull().default('ACTIVE'), // ACTIVE, INACTIVE, ERROR, OFFLINE
  lastSyncAt: timestamp('last_sync_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

// 1b. Device Synchronization Logs (Audit Trail)
export const deviceSyncLogs = pgTable('device_sync_logs', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').references(() => companies.id, { onDelete: 'set null' }),
  deviceId: uuid('device_id').references(() => attendanceDevices.id, { onDelete: 'set null' }),
  connectorId: uuid('connector_id').references(() => siteConnectors.id, { onDelete: 'set null' }),
  syncType: varchar('sync_type', { length: 50 }).notNull().default('AUTO_SCHEDULE'), // AUTO_SCHEDULE, MANUAL_POLL, CONNECTOR_PUSH, ADMS_PUSH, V2011_SYNC, SIMULATION
  startTime: timestamp('start_time', { withTimezone: true }).notNull().defaultNow(),
  endTime: timestamp('end_time', { withTimezone: true }),
  status: varchar('status', { length: 30 }).notNull().default('SUCCESS'), // SUCCESS, PARTIAL, FAILED
  recordsFetched: integer('records_fetched').notNull().default(0),
  recordsInserted: integer('records_inserted').notNull().default(0),
  duplicatesSkipped: integer('duplicates_skipped').notNull().default(0),
  unmatchedCount: integer('unmatched_count').notNull().default(0),
  errorMessage: text('error_message'),
  detailsJson: text('details_json'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
});

// 1c. Unmatched Biometric Punches Quarantine
export const deviceUnmatchedPunches = pgTable('device_unmatched_punches', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').references(() => companies.id, { onDelete: 'restrict' }),
  deviceId: uuid('device_id').references(() => attendanceDevices.id, { onDelete: 'set null' }),
  rawEmployeeRef: varchar('raw_employee_ref', { length: 50 }),
  punchTime: timestamp('punch_time', { withTimezone: true }),
  punchType: varchar('punch_type', { length: 30 }).default('CHECK_IN'),
  punchSource: varchar('punch_source', { length: 30 }).default('BIOMETRIC'),
  status: varchar('status', { length: 30 }).default('PENDING'), // PENDING, RESOLVED, IGNORED
  resolvedEmployeeId: uuid('resolved_employee_id').references(() => employees.id, { onDelete: 'set null' }),
  resolutionNote: text('resolution_note'),
  resolvedAt: timestamp('resolved_at', { withTimezone: true }),
  resolvedBy: uuid('resolved_by').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
});

// 2. Raw Attendance Punches (Immutable Layer 1)
export const attendancePunches = pgTable('attendance_punches', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').references(() => companies.id, { onDelete: 'set null' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  deviceId: uuid('device_id').references(() => attendanceDevices.id, { onDelete: 'set null' }),
  punchTime: timestamp('punch_time', { withTimezone: true }).notNull(),
  punchDate: date('punch_date'),
  punchType: varchar('punch_type', { length: 20 }).notNull().default('CHECK_IN'), // CHECK_IN, CHECK_OUT, UNKNOWN
  punchSource: varchar('punch_source', { length: 30 }).notNull().default('DEVICE'), // DEVICE, MOBILE, WEB, MANUAL, LEGACY_IMPORT
  scheduledIn: varchar('scheduled_in', { length: 30 }),
  scheduledOut: varchar('scheduled_out', { length: 30 }),
  actualIn: varchar('actual_in', { length: 30 }),
  actualOut: varchar('actual_out', { length: 30 }),
  punchIn: varchar('punch_in', { length: 30 }),
  punchOut: varchar('punch_out', { length: 30 }),
  latitude: numeric('latitude', { precision: 10, scale: 7 }),
  longitude: numeric('longitude', { precision: 10, scale: 7 }),
  locationAccuracy: numeric('location_accuracy', { precision: 10, scale: 2 }),
  isManual: boolean('is_manual').notNull().default(false),
  manualEntryReason: text('manual_entry_reason'),
  verifiedBy: uuid('verified_by').references(() => users.id),
  deviceEmployeeReference: varchar('device_employee_reference', { length: 50 }),
  ipAddress: varchar('ip_address', { length: 50 }),
  rawReference: text('raw_reference'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

// 3. Processed Daily Attendance Ledger (Layer 3 Single Source of Truth)
export const dailyAttendance = pgTable('daily_attendance', {
  id: uuid('id').primaryKey().defaultRandom(),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  locationId: uuid('location_id').notNull().references(() => locations.id, { onDelete: 'restrict' }),
  departmentId: uuid('department_id').references(() => departments.id, { onDelete: 'set null' }),
  sectionId: uuid('section_id').references(() => sections.id, { onDelete: 'set null' }),
  shiftId: uuid('shift_id').references(() => shifts.id, { onDelete: 'set null' }),
  rosterId: uuid('roster_id'),
  attendanceDate: date('attendance_date').notNull(),
  firstPunchIn: varchar('first_punch_in', { length: 30 }),
  lastPunchOut: varchar('last_punch_out', { length: 30 }),
  punchIn: varchar('punch_in', { length: 30 }),
  punchOut: varchar('punch_out', { length: 30 }),
  scheduledIn: varchar('scheduled_in', { length: 30 }),
  scheduledOut: varchar('scheduled_out', { length: 30 }),
  actualIn: varchar('actual_in', { length: 30 }),
  actualOut: varchar('actual_out', { length: 30 }),
  actualWorkMinutes: integer('actual_work_minutes').notNull().default(0),
  breakMinutes: integer('break_minutes').notNull().default(0),
  lateMinutes: integer('late_minutes').notNull().default(0),
  earlyDepartureMinutes: integer('early_departure_minutes').notNull().default(0),
  overtimeMinutes: integer('overtime_minutes').notNull().default(0),
  scheduledHours: numeric('scheduled_hours', { precision: 5, scale: 2 }).default('8.00'),
  workedHours: numeric('worked_hours', { precision: 5, scale: 2 }).default('0.00'),
  normalHours: numeric('normal_hours', { precision: 5, scale: 2 }).default('0.00'),
  overtimeHours: numeric('overtime_hours', { precision: 5, scale: 2 }).default('0.00'),
  shortHours: numeric('short_hours', { precision: 5, scale: 2 }).default('0.00'),
  absentHours: numeric('absent_hours', { precision: 5, scale: 2 }).default('0.00'),
  attendanceStatus: varchar('attendance_status', { length: 30 }).notNull().default('PRESENT'), // PRESENT, LATE, HALF_DAY, ABSENT, ON_LEAVE, HOLIDAY, WEEKLY_OFF, OFF_DAY_WORKED, HOLIDAY_WORKED, INCOMPLETE, MISSING_PUNCH, SHORT_HOURS, REST_DAY, EXCUSED, NOT_SCHEDULED
  attendanceSource: varchar('attendance_source', { length: 30 }).default('BIOMETRIC'), // BIOMETRIC, MOBILE, WEB, MANUAL, AUTO
  isLeave: boolean('is_leave').notNull().default(false),
  leaveTypeCode: varchar('leave_type_code', { length: 50 }),
  isLate: boolean('is_late').notNull().default(false),
  isHalfDay: boolean('is_half_day').notNull().default(false),
  isOvertime: boolean('is_overtime').notNull().default(false),
  isRegularized: boolean('is_regularized').notNull().default(false),
  regularizationStatus: varchar('regularization_status', { length: 30 }).default('NONE'), // NONE, PENDING, APPROVED, REJECTED
  regularizationReason: text('regularization_reason'),
  regularizedBy: uuid('regularized_by').references(() => users.id),
  weeklyOffSource: varchar('weekly_off_source', { length: 30 }), // ROSTER, EMPLOYEE_RULE, SHIFT_DEFAULT, CALENDAR, NONE
  approvalStatus: varchar('approval_status', { length: 30 }).default('APPROVED'),
  processingStatus: varchar('processing_status', { length: 30 }).default('PROCESSED'),
  remarks: text('remarks'),
  processedAt: timestamp('processed_at', { withTimezone: true }).defaultNow(),
  processedBy: uuid('processed_by').references(() => users.id),
  isLocked: boolean('is_locked').notNull().default(false),
  lockedAt: timestamp('locked_at', { withTimezone: true }),
  lockedBy: uuid('locked_by').references(() => users.id),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('uq_emp_attendance_date').on(t.employeeId, t.attendanceDate),
]);

// 4. Configurable Attendance Geofenced Locations for Mobile App
export const attendanceLocations = pgTable('attendance_locations', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
  locationId: uuid('location_id').references(() => locations.id, { onDelete: 'set null' }),
  locationName: varchar('location_name', { length: 150 }).notNull(),
  latitude: numeric('latitude', { precision: 10, scale: 7 }).notNull(),
  longitude: numeric('longitude', { precision: 10, scale: 7 }).notNull(),
  radiusMeters: integer('radius_meters').notNull().default(200),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// 5. Shift Rosters
export const shiftRosters = pgTable('shift_rosters', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  rosterDate: date('roster_date'),
  startDate: date('start_date'),
  endDate: date('end_date'),
  shiftId: uuid('shift_id').references(() => shifts.id, { onDelete: 'restrict' }),
  isWeeklyOff: boolean('is_weekly_off').notNull().default(false),
  isHoliday: boolean('is_holiday').notNull().default(false),
  weeklyOffDays: text('weekly_off_days'), // optional JSON array string, e.g. ["Sunday"]
  status: varchar('status', { length: 20 }).notNull().default('APPROVED'), // DRAFT, APPROVED, CANCELLED
  remarks: text('remarks'),
  createdBy: uuid('created_by').references(() => users.id),
  approvedBy: uuid('approved_by').references(() => users.id),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('idx_shift_rosters_emp_dates').on(t.employeeId, t.startDate, t.endDate),
]);

// 6. Attendance Regularizations
export const attendanceRegularizations = pgTable('attendance_regularizations', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  attendanceDate: date('attendance_date').notNull(),
  dailyAttendanceId: uuid('daily_attendance_id').references(() => dailyAttendance.id, { onDelete: 'set null' }),
  regularizationType: varchar('regularization_type', { length: 50 }).notNull(), // MISSING_IN, MISSING_OUT, WRONG_PUNCH, MANUAL_ATTENDANCE, OFFICIAL_DUTY, FIELD_VISIT, EXCUSED_LATE
  requestedIn: varchar('requested_in', { length: 10 }),
  requestedOut: varchar('requested_out', { length: 10 }),
  reason: text('reason').notNull(),
  supportingDocumentUrl: text('supporting_document_url'),
  status: varchar('status', { length: 30 }).notNull().default('SUBMITTED'), // DRAFT, SUBMITTED, APPROVED, REJECTED, CANCELLED
  requestedBy: uuid('requested_by').references(() => users.id),
  requestedAt: timestamp('requested_at', { withTimezone: true }).notNull().defaultNow(),
  approvedBy: uuid('approved_by').references(() => users.id),
  approvedAt: timestamp('approved_at', { withTimezone: true }),
  approvalRemarks: text('approval_remarks'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// 7. Attendance Adjustments (Immutable Audit Trail)
export const attendanceAdjustments = pgTable('attendance_adjustments', {
  id: uuid('id').primaryKey().defaultRandom(),
  dailyAttendanceId: uuid('daily_attendance_id').notNull().references(() => dailyAttendance.id, { onDelete: 'cascade' }),
  regularizationId: uuid('regularization_id').references(() => attendanceRegularizations.id, { onDelete: 'set null' }),
  originalIn: varchar('original_in', { length: 10 }),
  originalOut: varchar('original_out', { length: 10 }),
  originalStatus: varchar('original_status', { length: 30 }),
  adjustedIn: varchar('adjusted_in', { length: 10 }),
  adjustedOut: varchar('adjusted_out', { length: 10 }),
  adjustedStatus: varchar('adjusted_status', { length: 30 }),
  adjustmentReason: text('adjustment_reason').notNull(),
  adjustedBy: uuid('adjusted_by').references(() => users.id),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

// 8. Overtime Records
export const attendanceOvertimeRecords = pgTable('attendance_overtime_records', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  dailyAttendanceId: uuid('daily_attendance_id').references(() => dailyAttendance.id, { onDelete: 'set null' }),
  overtimeDate: date('overtime_date').notNull(),
  overtimeType: varchar('overtime_type', { length: 30 }).notNull(), // NORMAL_DAY, WEEKLY_OFF, HOLIDAY
  eligibleMinutes: integer('eligible_minutes').notNull().default(0),
  eligibleHours: numeric('eligible_hours', { precision: 5, scale: 2 }).notNull().default('0.00'),
  requestedHours: numeric('requested_hours', { precision: 5, scale: 2 }).notNull().default('0.00'),
  approvedHours: numeric('approved_hours', { precision: 5, scale: 2 }).notNull().default('0.00'),
  hourlyRate: numeric('hourly_rate', { precision: 10, scale: 2 }).default('0.00'),
  rateMultiplier: numeric('rate_multiplier', { precision: 3, scale: 2 }).notNull().default('1.50'),
  status: varchar('status', { length: 30 }).notNull().default('CALCULATED'), // CALCULATED, REQUESTED, APPROVED, REJECTED, PROCESSED
  approvedBy: uuid('approved_by').references(() => users.id),
  approvalRemarks: text('approval_remarks'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// 9. Attendance Processing Batches
export const attendanceProcessingBatches = pgTable('attendance_processing_batches', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
  batchNumber: varchar('batch_number', { length: 50 }).notNull(),
  dateFrom: date('date_from').notNull(),
  dateTo: date('date_to').notNull(),
  locationId: uuid('location_id').references(() => locations.id, { onDelete: 'set null' }),
  departmentId: uuid('department_id').references(() => departments.id, { onDelete: 'set null' }),
  employeesProcessed: integer('employees_processed').notNull().default(0),
  totalPresent: integer('total_present').notNull().default(0),
  totalAbsent: integer('total_absent').notNull().default(0),
  totalLate: integer('total_late').notNull().default(0),
  totalOvertimeHours: numeric('total_overtime_hours', { precision: 8, scale: 2 }).notNull().default('0.00'),
  status: varchar('status', { length: 30 }).notNull().default('COMPLETED'), // PROCESSING, COMPLETED, FAILED
  errorDetails: text('error_details'),
  processedBy: uuid('processed_by').references(() => users.id),
  processedAt: timestamp('processed_at', { withTimezone: true }).notNull().defaultNow(),
});

// 10. Attendance Closing Periods
export const attendancePeriods = pgTable('attendance_periods', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
  periodName: varchar('period_name', { length: 100 }).notNull(),
  periodCode: varchar('period_code', { length: 60 }).notNull(),
  startDate: date('start_date').notNull(),
  endDate: date('end_date').notNull(),
  status: varchar('status', { length: 30 }).notNull().default('OPEN'), // OPEN, PROCESSING, REVIEW, CLOSED, REOPENED
  closedBy: uuid('closed_by').references(() => users.id),
  closedAt: timestamp('closed_at', { withTimezone: true }),
  remarks: text('remarks'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('uq_company_period_code').on(t.companyId, t.periodCode),
]);

// Relations for Attendance Module
export const dailyAttendanceRelations = relations(dailyAttendance, ({ one, many }) => ({
  employee: one(employees, { fields: [dailyAttendance.employeeId], references: [employees.id] }),
  company: one(companies, { fields: [dailyAttendance.companyId], references: [companies.id] }),
  location: one(locations, { fields: [dailyAttendance.locationId], references: [locations.id] }),
  department: one(departments, { fields: [dailyAttendance.departmentId], references: [departments.id] }),
  section: one(sections, { fields: [dailyAttendance.sectionId], references: [sections.id] }),
  shift: one(shifts, { fields: [dailyAttendance.shiftId], references: [shifts.id] }),
  roster: one(shiftRosters, { fields: [dailyAttendance.rosterId], references: [shiftRosters.id] }),
  adjustments: many(attendanceAdjustments),
  overtimeRecords: many(attendanceOvertimeRecords),
}));

export const attendancePunchesRelations = relations(attendancePunches, ({ one }) => ({
  employee: one(employees, { fields: [attendancePunches.employeeId], references: [employees.id] }),
  device: one(attendanceDevices, { fields: [attendancePunches.deviceId], references: [attendanceDevices.id] }),
}));

export const shiftRostersRelations = relations(shiftRosters, ({ one }) => ({
  employee: one(employees, { fields: [shiftRosters.employeeId], references: [employees.id] }),
  shift: one(shifts, { fields: [shiftRosters.shiftId], references: [shifts.id] }),
}));

// ==========================================
// PHASE 6: LEAVE MANAGEMENT SYSTEM
// ==========================================

// 1. Leave Years (Configurable Calendar/Financial Years)
export const leaveYears = pgTable('leave_years', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
  locationId: uuid('location_id').references(() => locations.id, { onDelete: 'set null' }),
  yearCode: varchar('year_code', { length: 30 }).notNull(), // e.g. "LY-2026", "FY-2025-2026"
  yearName: varchar('year_name', { length: 100 }).notNull(), // e.g. "Calendar Year 2026"
  startDate: date('start_date').notNull(),
  endDate: date('end_date').notNull(),
  status: varchar('status', { length: 20 }).notNull().default('OPEN'), // OPEN, CLOSED, PROCESSING
  isCurrent: boolean('is_current').notNull().default(false),
  closedAt: timestamp('closed_at', { withTimezone: true }),
  closedBy: uuid('closed_by').references(() => users.id),
  closingRemarks: text('closing_remarks'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  createdBy: uuid('created_by').references(() => users.id),
}, (t) => [
  uniqueIndex('uq_company_leave_year_code').on(t.companyId, t.yearCode),
]);

// 2. Leave Types (Configurable Master - companyId NULL = Global / Shared across all companies)
export const leaveTypes = pgTable('leave_types', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').references(() => companies.id, { onDelete: 'cascade' }),
  leaveCode: varchar('leave_code', { length: 30 }).notNull(), // AL, SL, CL, ML, PL, LWP, etc.
  leaveName: varchar('leave_name', { length: 100 }).notNull(),
  description: text('description'),
  paidOrUnpaid: varchar('paid_or_unpaid', { length: 20 }).notNull().default('PAID'), // PAID, UNPAID
  unitType: varchar('unit_type', { length: 20 }).notNull().default('DAYS'), // DAYS, HOURS, HALF_DAY
  annualQuota: numeric('annual_quota', { precision: 5, scale: 2 }).notNull().default('0.00'),
  halfDayAllowed: boolean('half_day_allowed').notNull().default(true),
  hourlyLeaveAllowed: boolean('hourly_leave_allowed').notNull().default(false),
  attachmentRequired: boolean('attachment_required').notNull().default(false),
  medicalDocumentRequired: boolean('medical_document_required').notNull().default(false),
  approvalRequired: boolean('approval_required').notNull().default(true),
  encashable: boolean('encashable').notNull().default(false),
  carryForwardAllowed: boolean('carry_forward_allowed').notNull().default(false),
  maximumCarryForward: numeric('maximum_carry_forward', { precision: 5, scale: 2 }).default('0.00'),
  minimumNoticeDays: integer('minimum_notice_days').default(0),
  maximumDaysPerApplication: numeric('maximum_days_per_application', { precision: 5, scale: 2 }).default('30.00'),
  applicableGender: varchar('applicable_gender', { length: 20 }).default('ALL'), // ALL, MALE, FEMALE, OTHER
  applicableEmployeeCategoryId: uuid('applicable_employee_category_id').references(() => employeeCategories.id, { onDelete: 'set null' }),
  applicableEmploymentTypeId: uuid('applicable_employment_type_id').references(() => employmentTypes.id, { onDelete: 'set null' }),
  applicableLocationId: uuid('applicable_location_id').references(() => locations.id, { onDelete: 'set null' }),
  allowNegativeBalance: boolean('allow_negative_balance').notNull().default(false),
  negativeBalanceLimit: numeric('negative_balance_limit', { precision: 5, scale: 2 }).default('0.00'),
  colorCode: varchar('color_code', { length: 20 }).default('#3B82F6'),
  active: boolean('active').notNull().default(true),
  effectiveFrom: date('effective_from'),
  effectiveTo: date('effective_to'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  createdBy: uuid('created_by').references(() => users.id),
}, (t) => [
  uniqueIndex('uq_company_leave_code').on(t.companyId, t.leaveCode),
]);

// 3. Leave Policies (Eligibility, Accrual & Usage Rules - companyId NULL = Global / Shared across all companies)
export const leavePolicies = pgTable('leave_policies', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').references(() => companies.id, { onDelete: 'cascade' }),
  leaveTypeId: uuid('leave_type_id').notNull().references(() => leaveTypes.id, { onDelete: 'cascade' }),
  policyCode: varchar('policy_code', { length: 50 }).notNull(),
  policyName: varchar('policy_name', { length: 150 }).notNull(),
  locationId: uuid('location_id').references(() => locations.id, { onDelete: 'set null' }),
  employeeCategoryId: uuid('employee_category_id').references(() => employeeCategories.id, { onDelete: 'set null' }),
  employmentTypeId: uuid('employment_type_id').references(() => employmentTypes.id, { onDelete: 'set null' }),
  departmentId: uuid('department_id').references(() => departments.id, { onDelete: 'set null' }),
  genderApplicability: varchar('gender_applicability', { length: 20 }).default('ALL'),
  minServiceMonths: integer('min_service_months').default(0),
  entitlementAmount: numeric('entitlement_amount', { precision: 5, scale: 2 }).notNull().default('0.00'),
  entitlementFrequency: varchar('entitlement_frequency', { length: 30 }).default('ANNUAL'), // ANNUAL, MONTHLY, QUARTERLY, ONCE_IN_SERVICE
  accrualFrequency: varchar('accrual_frequency', { length: 30 }).default('MONTHLY'), // ANNUAL_FRONT_LOAD, MONTHLY, DAILY, PRORATED_JOINING
  accrualStartRule: varchar('accrual_start_rule', { length: 50 }).default('IMMEDIATE'), // IMMEDIATE, AFTER_PROBATION, AFTER_CONFIRMATION, SERVICE_COMPLETION
  accrualMethod: varchar('accrual_method', { length: 50 }).default('EQUAL_MONTHLY'), // EQUAL_MONTHLY, FRONT_LOADED, TENURE_TIERED
  carryForwardRule: varchar('carry_forward_rule', { length: 50 }).default('NONE'), // NONE, CAPPED_DAYS, PERCENTAGE, UNLIMITED
  maxCarryForwardDays: numeric('max_carry_forward_days', { precision: 5, scale: 2 }).default('0.00'),
  encashmentRule: varchar('encashment_rule', { length: 50 }).default('NOT_ALLOWED'), // NOT_ALLOWED, AT_YEAR_END, ON_SEPARATION, ANYTIME_MIN_BALANCE
  minBalanceForEncashment: numeric('min_balance_for_encashment', { precision: 5, scale: 2 }).default('0.00'),
  maxEncashmentDays: numeric('max_encashment_days', { precision: 5, scale: 2 }).default('0.00'),
  maximumBalance: numeric('maximum_balance', { precision: 5, scale: 2 }).default('60.00'),
  minimumNoticeDays: integer('minimum_notice_days').default(0),
  documentationRequirement: varchar('documentation_requirement', { length: 50 }).default('NONE'), // NONE, BEYOND_X_DAYS, MANDATORY
  documentationMinDays: integer('documentation_min_days').default(3),
  approvalWorkflowId: uuid('approval_workflow_id').references(() => approvalWorkflows.id, { onDelete: 'set null' }),
  sandwichRuleEnabled: boolean('sandwich_rule_enabled').notNull().default(false),
  sandwichRuleScope: varchar('sandwich_rule_scope', { length: 30 }).notNull().default('BOTH'), // BOTH, WEEKLY_OFF_ONLY, HOLIDAY_ONLY
  sandwichCountingMode: varchar('sandwich_counting_mode', { length: 30 }).notNull().default('BETWEEN_LEAVE_DAYS'), // BETWEEN_LEAVE_DAYS, ALL_IN_RANGE
  active: boolean('active').notNull().default(true),
  effectiveFrom: date('effective_from'),
  effectiveTo: date('effective_to'),
  remarks: text('remarks'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  createdBy: uuid('created_by').references(() => users.id),
}, (t) => [
  uniqueIndex('uq_company_policy_code').on(t.companyId, t.policyCode),
]);

// 4. Leave Entitlements (Per Employee, Year, and Leave Type)
export const leaveEntitlements = pgTable('leave_entitlements', {
  id: uuid('id').primaryKey().defaultRandom(),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  leaveTypeId: uuid('leave_type_id').notNull().references(() => leaveTypes.id, { onDelete: 'cascade' }),
  leavePolicyId: uuid('leave_policy_id').references(() => leavePolicies.id, { onDelete: 'set null' }),
  leaveYearId: uuid('leave_year_id').notNull().references(() => leaveYears.id, { onDelete: 'cascade' }),
  entitledDays: numeric('entitled_days', { precision: 5, scale: 2 }).notNull().default('0.00'),
  openingBalance: numeric('opening_balance', { precision: 5, scale: 2 }).notNull().default('0.00'),
  carriedForward: numeric('carried_forward', { precision: 5, scale: 2 }).notNull().default('0.00'),
  accrued: numeric('accrued', { precision: 5, scale: 2 }).notNull().default('0.00'),
  adjustment: numeric('adjustment', { precision: 5, scale: 2 }).notNull().default('0.00'),
  consumed: numeric('consumed', { precision: 5, scale: 2 }).notNull().default('0.00'),
  pendingApproval: numeric('pending_approval', { precision: 5, scale: 2 }).notNull().default('0.00'),
  encashed: numeric('encashed', { precision: 5, scale: 2 }).notNull().default('0.00'),
  expired: numeric('expired', { precision: 5, scale: 2 }).notNull().default('0.00'),
  closingBalance: numeric('closing_balance', { precision: 5, scale: 2 }).notNull().default('0.00'),
  status: varchar('status', { length: 20 }).notNull().default('ACTIVE'), // ACTIVE, LOCKED, CLOSED
  effectiveFrom: date('effective_from'),
  effectiveTo: date('effective_to'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('uq_emp_type_year_entitlement').on(t.employeeId, t.leaveTypeId, t.leaveYearId),
]);

// 5. Leave Transaction Ledger (Immutable Audit-Proof Balance Ledger)
export const leaveTransactions = pgTable('leave_transactions', {
  id: uuid('id').primaryKey().defaultRandom(),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  leaveTypeId: uuid('leave_type_id').notNull().references(() => leaveTypes.id, { onDelete: 'cascade' }),
  leaveYearId: uuid('leave_year_id').notNull().references(() => leaveYears.id, { onDelete: 'cascade' }),
  transactionDate: timestamp('transaction_date', { withTimezone: true }).notNull().defaultNow(),
  transactionType: varchar('transaction_type', { length: 50 }).notNull(), // OPENING, ACCRUAL, CARRY_FORWARD, LEAVE_USED, ADJUSTMENT_CREDIT, ADJUSTMENT_DEBIT, ENCASHMENT, EXPIRY, REVERSAL, CORRECTION
  quantity: numeric('quantity', { precision: 6, scale: 2 }).notNull(), // positive for additions, negative for consumptions
  balanceBefore: numeric('balance_before', { precision: 6, scale: 2 }),
  balanceAfter: numeric('balance_after', { precision: 6, scale: 2 }),
  referenceType: varchar('reference_type', { length: 50 }), // LEAVE_APPLICATION, LEAVE_ADJUSTMENT, LEAVE_ENCASHMENT, ACCRUAL_BATCH, YEAR_END_CLOSE, MANUAL_OVERRIDE
  referenceId: uuid('reference_id'),
  remarks: text('remarks'),
  createdBy: uuid('created_by').references(() => users.id),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

// 6. Leave Accruals (Batch Execution History)
export const leaveAccruals = pgTable('leave_accruals', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
  leaveYearId: uuid('leave_year_id').notNull().references(() => leaveYears.id, { onDelete: 'cascade' }),
  batchNumber: varchar('batch_number', { length: 50 }).notNull(),
  periodMonth: integer('period_month').notNull(),
  periodYear: integer('period_year').notNull(),
  totalEmployees: integer('total_employees').notNull().default(0),
  totalAccruedDays: numeric('total_accrued_days', { precision: 8, scale: 2 }).notNull().default('0.00'),
  runType: varchar('run_type', { length: 30 }).default('MONTHLY'), // MONTHLY, ANNUAL, AD_HOC, PRORATED
  status: varchar('status', { length: 30 }).default('COMPLETED'),
  remarks: text('remarks'),
  processedBy: uuid('processed_by').references(() => users.id),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

// 7. Leave Applications
export const leaveApplications = pgTable('leave_applications', {
  id: uuid('id').primaryKey().defaultRandom(),
  applicationNumber: varchar('application_number', { length: 50 }).notNull(),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  leaveTypeId: uuid('leave_type_id').notNull().references(() => leaveTypes.id, { onDelete: 'restrict' }),
  leaveYearId: uuid('leave_year_id').notNull().references(() => leaveYears.id, { onDelete: 'restrict' }),
  leavePolicyId: uuid('leave_policy_id').references(() => leavePolicies.id, { onDelete: 'set null' }),
  fromDate: date('from_date').notNull(),
  toDate: date('to_date').notNull(),
  totalCalendarDays: integer('total_calendar_days').notNull().default(1),
  workingDaysDeducted: numeric('working_days_deducted', { precision: 5, scale: 2 }).notNull().default('1.00'),
  requestedHours: numeric('requested_hours', { precision: 5, scale: 2 }).default('0.00'),
  isHalfDay: boolean('is_half_day').notNull().default(false),
  halfDayType: varchar('half_day_type', { length: 20 }).default('NONE'), // NONE, FIRST_HALF, SECOND_HALF
  isHourly: boolean('is_hourly').notNull().default(false),
  startTime: varchar('start_time', { length: 10 }),
  endTime: varchar('end_time', { length: 10 }),
  reason: text('reason').notNull(),
  contactDuringLeave: varchar('contact_during_leave', { length: 100 }),
  addressDuringLeave: text('address_during_leave'),
  supportingDocumentUrl: text('supporting_document_url'),
  supportingDocumentName: varchar('supporting_document_name', { length: 255 }),
  status: varchar('status', { length: 30 }).notNull().default('PENDING_APPROVAL'), // DRAFT, SUBMITTED, PENDING_APPROVAL, APPROVED, PARTIALLY_APPROVED, REJECTED, CANCELLED, WITHDRAWN
  approvalStatus: varchar('approval_status', { length: 30 }).notNull().default('PENDING'), // PENDING, APPROVED, REJECTED
  currentLevelOrder: integer('current_level_order').default(1),
  totalApprovalLevels: integer('total_approval_levels').default(1),
  cancellationStatus: varchar('cancellation_status', { length: 30 }).default('NONE'), // NONE, REQUESTED, APPROVED, REJECTED
  cancellationReason: text('cancellation_reason'),
  cancellationDate: timestamp('cancellation_date', { withTimezone: true }),
  cancellationApprovedBy: uuid('cancellation_approved_by').references(() => users.id),
  approvedBy: uuid('approved_by').references(() => users.id),
  approvedAt: timestamp('approved_at', { withTimezone: true }),
  approvalRemarks: text('approval_remarks'),
  rejectedBy: uuid('rejected_by').references(() => users.id),
  rejectedAt: timestamp('rejected_at', { withTimezone: true }),
  rejectionReason: text('rejection_reason'),
  submittedAt: timestamp('submitted_at', { withTimezone: true }).defaultNow(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// 8. Leave Application Days (Itemized Calendar Day-Level Deductions)
export const leaveApplicationDays = pgTable('leave_application_days', {
  id: uuid('id').primaryKey().defaultRandom(),
  applicationId: uuid('application_id').notNull().references(() => leaveApplications.id, { onDelete: 'cascade' }),
  leaveDate: date('leave_date').notNull(),
  dayType: varchar('day_type', { length: 30 }).notNull().default('FULL_DAY'), // FULL_DAY, HALF_DAY_FIRST, HALF_DAY_SECOND, HOURLY, HOLIDAY, WEEKLY_OFF, SANDWICH_HOLIDAY, SANDWICH_WEEKLY_OFF, NON_WORKING
  leaveUnits: numeric('leave_units', { precision: 4, scale: 2 }).notNull().default('1.00'), // 1.0, 0.5, 0.0
  hours: numeric('hours', { precision: 4, scale: 2 }).default('0.00'),
  isCounted: boolean('is_counted').notNull().default(true),
  holidayOrOffReason: varchar('holiday_or_off_reason', { length: 150 }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

// 9. Leave Application Approval History
export const leaveApprovalHistory = pgTable('leave_approval_history', {
  id: uuid('id').primaryKey().defaultRandom(),
  applicationId: uuid('application_id').notNull().references(() => leaveApplications.id, { onDelete: 'cascade' }),
  approverId: uuid('approver_id').references(() => users.id),
  approverUserId: uuid('approver_user_id').references(() => users.id),
  levelOrder: integer('level_order').notNull().default(1),
  levelName: varchar('level_name', { length: 100 }).default('Reporting Manager'),
  action: varchar('action', { length: 30 }).notNull(), // SUBMITTED, APPROVED, REJECTED, CANCELLED, CANCELLATION_APPROVED, WITHDRAWN
  comments: text('comments'),
  previousStatus: varchar('previous_status', { length: 30 }),
  newStatus: varchar('new_status', { length: 30 }),
  actionDate: timestamp('action_date', { withTimezone: true }).defaultNow(),
});

// 10. Leave Adjustments (HR Direct Credit/Debit with Audit)
export const leaveAdjustments = pgTable('leave_adjustments', {
  id: uuid('id').primaryKey().defaultRandom(),
  adjustmentNumber: varchar('adjustment_number', { length: 50 }).notNull(),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  leaveTypeId: uuid('leave_type_id').notNull().references(() => leaveTypes.id, { onDelete: 'restrict' }),
  leaveYearId: uuid('leave_year_id').notNull().references(() => leaveYears.id, { onDelete: 'restrict' }),
  adjustmentType: varchar('adjustment_type', { length: 20 }).notNull(), // CREDIT, DEBIT
  quantity: numeric('quantity', { precision: 5, scale: 2 }).notNull(),
  reason: text('reason').notNull(),
  supportingDocumentUrl: text('supporting_document_url'),
  status: varchar('status', { length: 20 }).notNull().default('APPROVED'), // PENDING, APPROVED, REJECTED
  adjustedBy: uuid('adjusted_by').references(() => users.id),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

// 11. Leave Encashments (Requests & Processing with Payroll Integration Handshake)
export const leaveEncashments = pgTable('leave_encashments', {
  id: uuid('id').primaryKey().defaultRandom(),
  encashmentNumber: varchar('encashment_number', { length: 50 }).notNull(),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  leaveTypeId: uuid('leave_type_id').notNull().references(() => leaveTypes.id, { onDelete: 'restrict' }),
  leaveYearId: uuid('leave_year_id').notNull().references(() => leaveYears.id, { onDelete: 'restrict' }),
  requestedDays: numeric('requested_days', { precision: 5, scale: 2 }).notNull(),
  approvedDays: numeric('approved_days', { precision: 5, scale: 2 }).default('0.00'),
  encashmentDate: date('encashment_date').notNull(),
  status: varchar('status', { length: 30 }).notNull().default('PENDING'), // DRAFT, PENDING, APPROVED, REJECTED, PROCESSED, CANCELLED
  payrollPeriodId: uuid('payroll_period_id'), // Integration anchor for future Payroll
  remarks: text('remarks'),
  approvedBy: uuid('approved_by').references(() => users.id),
  approvedAt: timestamp('approved_at', { withTimezone: true }),
  rejectionReason: text('rejection_reason'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// Relations for Leave Management Module
export const leaveYearsRelations = relations(leaveYears, ({ one, many }) => ({
  company: one(companies, { fields: [leaveYears.companyId], references: [companies.id] }),
  location: one(locations, { fields: [leaveYears.locationId], references: [locations.id] }),
  entitlements: many(leaveEntitlements),
  applications: many(leaveApplications),
}));

export const leaveTypesRelations = relations(leaveTypes, ({ one, many }) => ({
  company: one(companies, { fields: [leaveTypes.companyId], references: [companies.id] }),
  category: one(employeeCategories, { fields: [leaveTypes.applicableEmployeeCategoryId], references: [employeeCategories.id] }),
  employmentType: one(employmentTypes, { fields: [leaveTypes.applicableEmploymentTypeId], references: [employmentTypes.id] }),
  location: one(locations, { fields: [leaveTypes.applicableLocationId], references: [locations.id] }),
  policies: many(leavePolicies),
  entitlements: many(leaveEntitlements),
}));

export const leavePoliciesRelations = relations(leavePolicies, ({ one, many }) => ({
  company: one(companies, { fields: [leavePolicies.companyId], references: [companies.id] }),
  leaveType: one(leaveTypes, { fields: [leavePolicies.leaveTypeId], references: [leaveTypes.id] }),
  workflow: one(approvalWorkflows, { fields: [leavePolicies.approvalWorkflowId], references: [approvalWorkflows.id] }),
  entitlements: many(leaveEntitlements),
}));

export const leaveEntitlementsRelations = relations(leaveEntitlements, ({ one }) => ({
  employee: one(employees, { fields: [leaveEntitlements.employeeId], references: [employees.id] }),
  leaveType: one(leaveTypes, { fields: [leaveEntitlements.leaveTypeId], references: [leaveTypes.id] }),
  leavePolicy: one(leavePolicies, { fields: [leaveEntitlements.leavePolicyId], references: [leavePolicies.id] }),
  leaveYear: one(leaveYears, { fields: [leaveEntitlements.leaveYearId], references: [leaveYears.id] }),
}));

export const leaveTransactionsRelations = relations(leaveTransactions, ({ one }) => ({
  employee: one(employees, { fields: [leaveTransactions.employeeId], references: [employees.id] }),
  leaveType: one(leaveTypes, { fields: [leaveTransactions.leaveTypeId], references: [leaveTypes.id] }),
  leaveYear: one(leaveYears, { fields: [leaveTransactions.leaveYearId], references: [leaveYears.id] }),
  creator: one(users, { fields: [leaveTransactions.createdBy], references: [users.id] }),
}));

export const leaveApplicationsRelations = relations(leaveApplications, ({ one, many }) => ({
  employee: one(employees, { fields: [leaveApplications.employeeId], references: [employees.id] }),
  leaveType: one(leaveTypes, { fields: [leaveApplications.leaveTypeId], references: [leaveTypes.id] }),
  leaveYear: one(leaveYears, { fields: [leaveApplications.leaveYearId], references: [leaveYears.id] }),
  leavePolicy: one(leavePolicies, { fields: [leaveApplications.leavePolicyId], references: [leavePolicies.id] }),
  approver: one(users, { fields: [leaveApplications.approvedBy], references: [users.id] }),
  rejecter: one(users, { fields: [leaveApplications.rejectedBy], references: [users.id] }),
  days: many(leaveApplicationDays),
  history: many(leaveApprovalHistory),
}));

export const leaveApplicationDaysRelations = relations(leaveApplicationDays, ({ one }) => ({
  application: one(leaveApplications, { fields: [leaveApplicationDays.applicationId], references: [leaveApplications.id] }),
}));

export const leaveApprovalHistoryRelations = relations(leaveApprovalHistory, ({ one }) => ({
  application: one(leaveApplications, { fields: [leaveApprovalHistory.applicationId], references: [leaveApplications.id] }),
  approver: one(users, { fields: [leaveApprovalHistory.approverId], references: [users.id] }),
}));

export const leaveAdjustmentsRelations = relations(leaveAdjustments, ({ one }) => ({
  employee: one(employees, { fields: [leaveAdjustments.employeeId], references: [employees.id] }),
  leaveType: one(leaveTypes, { fields: [leaveAdjustments.leaveTypeId], references: [leaveTypes.id] }),
  leaveYear: one(leaveYears, { fields: [leaveAdjustments.leaveYearId], references: [leaveYears.id] }),
  adjuster: one(users, { fields: [leaveAdjustments.adjustedBy], references: [users.id] }),
}));

export const leaveEncashmentsRelations = relations(leaveEncashments, ({ one }) => ({
  employee: one(employees, { fields: [leaveEncashments.employeeId], references: [employees.id] }),
  leaveType: one(leaveTypes, { fields: [leaveEncashments.leaveTypeId], references: [leaveTypes.id] }),
  leaveYear: one(leaveYears, { fields: [leaveEncashments.leaveYearId], references: [leaveYears.id] }),
  approver: one(users, { fields: [leaveEncashments.approvedBy], references: [users.id] }),
}));

// ============================================================================
// PHASE 7: PAYROLL & COMPENSATION MODULE
// ============================================================================

// 1. Salary Components Master
export const salaryComponents = pgTable('salary_components', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  componentCode: varchar('component_code', { length: 50 }).notNull(),
  componentName: varchar('component_name', { length: 150 }).notNull(),
  componentType: varchar('component_type', { length: 30 }).notNull(), // EARNING, DEDUCTION, EMPLOYER_CONTRIBUTION, REIMBURSEMENT
  calculationMethod: varchar('calculation_method', { length: 30 }).notNull().default('FIXED'), // FIXED, PERCENTAGE, FORMULA
  percentageBasedOn: varchar('percentage_based_on', { length: 50 }).default('BASIC'), // BASIC, GROSS
  defaultAmount: numeric('default_amount', { precision: 15, scale: 2 }).default('0.00'),
  defaultPercentage: numeric('default_percentage', { precision: 6, scale: 2 }).default('0.00'),
  formulaRule: text('formula_rule'),
  isTaxable: boolean('is_taxable').notNull().default(true),
  isRecurring: boolean('is_recurring').notNull().default(true),
  inGrossSalary: boolean('in_gross_salary').notNull().default(true),
  inNetSalary: boolean('in_net_salary').notNull().default(true),
  inOtBase: boolean('in_ot_base').notNull().default(false),
  inEobiBase: boolean('in_eobi_base').notNull().default(false),
  inPessiBase: boolean('in_pessi_base').notNull().default(false),
  isProratable: boolean('is_proratable').notNull().default(true),
  hasEmployerContribution: boolean('has_employer_contribution').notNull().default(false),
  employerContributionMethod: varchar('employer_contribution_method', { length: 30 }).default('PERCENTAGE'), // PERCENTAGE, FIXED, FORMULA
  employerContributionRate: numeric('employer_contribution_rate', { precision: 6, scale: 2 }).default('0.00'),
  employerContributionAmount: numeric('employer_contribution_amount', { precision: 15, scale: 2 }).default('0.00'),
  employerContributionBasedOn: varchar('employer_contribution_based_on', { length: 50 }).default('BASIC'), // BASIC, GROSS, STATUTORY_WAGE_BASE
  statutoryWageCeiling: numeric('statutory_wage_ceiling', { precision: 15, scale: 2 }),
  effectiveFrom: date('effective_from'),
  effectiveTo: date('effective_to'),
  status: varchar('status', { length: 20 }).notNull().default('ACTIVE'), // ACTIVE, INACTIVE
  remarks: text('remarks'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// 2. Salary Structures
export const salaryStructures = pgTable('salary_structures', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').references(() => companies.id, { onDelete: 'set null' }),
  structureCode: varchar('structure_code', { length: 50 }).notNull(),
  structureName: varchar('structure_name', { length: 150 }).notNull(),
  description: text('description'),
  gradeId: uuid('grade_id').references(() => grades.id, { onDelete: 'set null' }),
  status: varchar('status', { length: 20 }).notNull().default('ACTIVE'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// 3. Salary Structure Components Junction
export const salaryStructureComponents = pgTable('salary_structure_components', {
  id: uuid('id').primaryKey().defaultRandom(),
  salaryStructureId: uuid('salary_structure_id').notNull().references(() => salaryStructures.id, { onDelete: 'cascade' }),
  componentId: uuid('component_id').notNull().references(() => salaryComponents.id, { onDelete: 'restrict' }),
  calculationType: varchar('calculation_type', { length: 30 }).notNull().default('FIXED'), // FIXED, PERCENTAGE_OF_BASIC, PERCENTAGE_OF_GROSS, FORMULA
  defaultValue: numeric('default_value', { precision: 15, scale: 2 }).notNull().default('0.00'),
  employerContributionValue: numeric('employer_contribution_value', { precision: 15, scale: 2 }).default('0.00'),
  isMandatory: boolean('is_mandatory').notNull().default(true),
  sortOrder: integer('sort_order').notNull().default(1),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

// 4. Employee Compensation Records
export const employeeCompensation = pgTable('employee_compensation', {
  id: uuid('id').primaryKey().defaultRandom(),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  salaryStructureId: uuid('salary_structure_id').references(() => salaryStructures.id, { onDelete: 'set null' }),
  basicSalary: numeric('basic_salary', { precision: 15, scale: 2 }).notNull(),
  grossSalary: numeric('gross_salary', { precision: 15, scale: 2 }).notNull(),
  currency: varchar('currency', { length: 10 }).notNull().default('PKR'),
  paymentFrequency: varchar('payment_frequency', { length: 20 }).notNull().default('MONTHLY'),
  paymentMethod: varchar('payment_method', { length: 30 }).notNull().default('ONLINE_TRANSFER'), // ONLINE_TRANSFER, CASH, CROSS_CHEQUE, SPLIT
  cashSalaryAllocation: numeric('cash_salary_allocation', { precision: 15, scale: 2 }).notNull().default('0.00'),
  taxExemptCashAllocation: numeric('tax_exempt_cash_allocation', { precision: 15, scale: 2 }).notNull().default('0.00'),
  isTaxExemptionApproved: boolean('is_tax_exemption_approved').notNull().default(false),
  taxExemptionApprovalRef: varchar('tax_exemption_approval_ref', { length: 100 }),
  taxExemptionLegalBasis: text('tax_exemption_legal_basis'),
  effectiveFrom: date('effective_from').notNull(),
  effectiveTo: date('effective_to'),
  isCurrent: boolean('is_current').notNull().default(true),
  isOvertimeEligible: boolean('is_overtime_eligible').notNull().default(false),
  status: varchar('status', { length: 20 }).notNull().default('ACTIVE'),
  remarks: text('remarks'),
  createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// 5. Employee Salary Components
export const employeeSalaryComponents = pgTable('employee_salary_components', {
  id: uuid('id').primaryKey().defaultRandom(),
  compensationId: uuid('compensation_id').notNull().references(() => employeeCompensation.id, { onDelete: 'cascade' }),
  componentId: uuid('component_id').notNull().references(() => salaryComponents.id, { onDelete: 'restrict' }),
  amount: numeric('amount', { precision: 15, scale: 2 }).notNull().default('0.00'),
  employerAmount: numeric('employer_amount', { precision: 15, scale: 2 }).default('0.00'),
  isProratable: boolean('is_proratable'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

// 6. Salary Revisions
export const salaryRevisions = pgTable('salary_revisions', {
  id: uuid('id').primaryKey().defaultRandom(),
  revisionNumber: varchar('revision_number', { length: 50 }).notNull(),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  previousBasic: numeric('previous_basic', { precision: 15, scale: 2 }).notNull(),
  newBasic: numeric('new_basic', { precision: 15, scale: 2 }).notNull(),
  previousGross: numeric('previous_gross', { precision: 15, scale: 2 }).notNull(),
  newGross: numeric('new_gross', { precision: 15, scale: 2 }).notNull(),
  previousCashAllocation: numeric('previous_cash_allocation', { precision: 15, scale: 2 }).default('0.00'),
  newCashAllocation: numeric('new_cash_allocation', { precision: 15, scale: 2 }).default('0.00'),
  previousTaxExemptCash: numeric('previous_tax_exempt_cash', { precision: 15, scale: 2 }).default('0.00'),
  newTaxExemptCash: numeric('new_tax_exempt_cash', { precision: 15, scale: 2 }).default('0.00'),
  isTaxExemptionApproved: boolean('is_tax_exemption_approved').default(false),
  taxExemptionApprovalRef: varchar('tax_exemption_approval_ref', { length: 100 }),
  taxExemptionLegalBasis: text('tax_exemption_legal_basis'),
  previousStructureId: uuid('previous_structure_id').references(() => salaryStructures.id, { onDelete: 'set null' }),
  newStructureId: uuid('new_structure_id').references(() => salaryStructures.id, { onDelete: 'set null' }),
  effectiveDate: date('effective_date').notNull(),
  revisionType: varchar('revision_type', { length: 50 }).notNull(), // ANNUAL, PROMOTION, ADJUSTMENT, MARKET_ADJUSTMENT, CORRECTION, OTHER
  reason: text('reason').notNull(),
  recommendedBy: uuid('recommended_by').references(() => users.id, { onDelete: 'set null' }),
  approvedBy: uuid('approved_by').references(() => users.id, { onDelete: 'set null' }),
  approvalDate: timestamp('approval_date', { withTimezone: true }),
  status: varchar('status', { length: 30 }).notNull().default('PENDING'), // PENDING, APPROVED, REJECTED, APPLIED
  supportingDocumentUrl: text('supporting_document_url'),
  remarks: text('remarks'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// 7. Increments
export const increments = pgTable('increments', {
  id: uuid('id').primaryKey().defaultRandom(),
  incrementNumber: varchar('increment_number', { length: 50 }).notNull(),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  currentSalary: numeric('current_salary', { precision: 15, scale: 2 }).notNull(),
  incrementAmount: numeric('increment_amount', { precision: 15, scale: 2 }).notNull(),
  incrementPercentage: numeric('increment_percentage', { precision: 6, scale: 2 }).notNull(),
  revisedSalary: numeric('revised_salary', { precision: 15, scale: 2 }).notNull(),
  effectiveDate: date('effective_date').notNull(),
  reason: text('reason').notNull(),
  recommendedBy: uuid('recommended_by').references(() => users.id, { onDelete: 'set null' }),
  approvedBy: uuid('approved_by').references(() => users.id, { onDelete: 'set null' }),
  status: varchar('status', { length: 30 }).notNull().default('PENDING'), // PENDING, APPROVED, REJECTED, APPLIED
  remarks: text('remarks'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// 8. Payroll Arrears
export const payrollArrears = pgTable('payroll_arrears', {
  id: uuid('id').primaryKey().defaultRandom(),
  arrearNumber: varchar('arrear_number', { length: 50 }).notNull(),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  payrollPeriodId: uuid('payroll_period_id'),
  arrearType: varchar('arrear_type', { length: 50 }).notNull(), // BACKDATED_INCREMENT, SALARY_REVISION, ALLOWANCE, ATTENDANCE_CORRECTION, OTHER
  fromDate: date('from_date').notNull(),
  toDate: date('to_date').notNull(),
  previousAmount: numeric('previous_amount', { precision: 15, scale: 2 }).notNull(),
  revisedAmount: numeric('revised_amount', { precision: 15, scale: 2 }).notNull(),
  difference: numeric('difference', { precision: 15, scale: 2 }).notNull(),
  arrearAmount: numeric('arrear_amount', { precision: 15, scale: 2 }).notNull(),
  reason: text('reason').notNull(),
  status: varchar('status', { length: 30 }).notNull().default('PENDING'), // PENDING, APPROVED, PROCESSED, REJECTED
  approvedBy: uuid('approved_by').references(() => users.id, { onDelete: 'set null' }),
  remarks: text('remarks'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// 9. Payroll Bonuses
export const payrollBonuses = pgTable('payroll_bonuses', {
  id: uuid('id').primaryKey().defaultRandom(),
  bonusCode: varchar('bonus_code', { length: 50 }).notNull(),
  bonusName: varchar('bonus_name', { length: 150 }).notNull(),
  bonusType: varchar('bonus_type', { length: 50 }).notNull(), // PERFORMANCE, FESTIVAL, ANNUAL, SPECIAL
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  employeeId: uuid('employee_id').references(() => employees.id, { onDelete: 'cascade' }),
  calculationBasis: varchar('calculation_basis', { length: 50 }).notNull().default('FIXED'), // FIXED, PERCENTAGE_OF_BASIC, PERCENTAGE_OF_GROSS
  percentage: numeric('percentage', { precision: 6, scale: 2 }).default('0.00'),
  amount: numeric('amount', { precision: 15, scale: 2 }).notNull(),
  effectivePeriod: varchar('effective_period', { length: 20 }),
  payrollPeriodId: uuid('payroll_period_id'),
  reason: text('reason'),
  status: varchar('status', { length: 30 }).notNull().default('PENDING'), // PENDING, APPROVED, PROCESSED, CANCELLED
  approvedBy: uuid('approved_by').references(() => users.id, { onDelete: 'set null' }),
  remarks: text('remarks'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// 10. Payroll Incentives
export const payrollIncentives = pgTable('payroll_incentives', {
  id: uuid('id').primaryKey().defaultRandom(),
  incentiveNumber: varchar('incentive_number', { length: 50 }).notNull(),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  incentiveScheme: varchar('incentive_scheme', { length: 150 }).notNull(),
  targetValue: numeric('target_value', { precision: 15, scale: 2 }).default('0.00'),
  achievementValue: numeric('achievement_value', { precision: 15, scale: 2 }).default('0.00'),
  calculationRule: text('calculation_rule'),
  incentiveAmount: numeric('incentive_amount', { precision: 15, scale: 2 }).notNull(),
  payrollPeriodId: uuid('payroll_period_id'),
  status: varchar('status', { length: 30 }).notNull().default('PENDING'),
  approvedBy: uuid('approved_by').references(() => users.id, { onDelete: 'set null' }),
  remarks: text('remarks'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// 11. Payroll Commissions
export const payrollCommissions = pgTable('payroll_commissions', {
  id: uuid('id').primaryKey().defaultRandom(),
  commissionNumber: varchar('commission_number', { length: 50 }).notNull(),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  commissionType: varchar('commission_type', { length: 50 }).notNull().default('SALES'),
  calculationBasis: varchar('calculation_basis', { length: 50 }).notNull().default('PERCENTAGE_OF_SALES'),
  salesReference: varchar('sales_reference', { length: 100 }),
  commissionRate: numeric('commission_rate', { precision: 6, scale: 2 }).default('0.00'),
  commissionAmount: numeric('commission_amount', { precision: 15, scale: 2 }).notNull(),
  period: varchar('period', { length: 20 }),
  payrollPeriodId: uuid('payroll_period_id'),
  status: varchar('status', { length: 30 }).notNull().default('PENDING'),
  approvedBy: uuid('approved_by').references(() => users.id, { onDelete: 'set null' }),
  remarks: text('remarks'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// 12. Payroll Loan Deductions Integration
export const payrollLoanDeductions = pgTable('payroll_loan_deductions', {
  id: uuid('id').primaryKey().defaultRandom(),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  payrollPeriodId: uuid('payroll_period_id'),
  loanReference: varchar('loan_reference', { length: 100 }).notNull(),
  deductionType: varchar('deduction_type', { length: 30 }).notNull().default('LOAN'), // LOAN, SALARY_ADVANCE
  installmentAmount: numeric('installment_amount', { precision: 15, scale: 2 }).notNull(),
  deductionMonth: varchar('deduction_month', { length: 10 }).notNull(),
  remainingBalance: numeric('remaining_balance', { precision: 15, scale: 2 }).notNull(),
  status: varchar('status', { length: 30 }).notNull().default('PENDING'), // PENDING, DEDUCTED, PAUSED, COMPLETED
  remarks: text('remarks'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

// 13. Payroll Tax Rules & Slabs
export const payrollTaxRules = pgTable('payroll_tax_rules', {
  id: uuid('id').primaryKey().defaultRandom(),
  taxYearCode: varchar('tax_year_code', { length: 50 }).notNull(), // e.g. TY-2025-2026
  description: varchar('description', { length: 200 }),
  startDate: date('start_date').notNull(),
  endDate: date('end_date').notNull(),
  effectiveFrom: date('effective_from').notNull(),
  effectiveTo: date('effective_to'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const payrollTaxSlabs = pgTable('payroll_tax_slabs', {
  id: uuid('id').primaryKey().defaultRandom(),
  taxRuleId: uuid('tax_rule_id').notNull().references(() => payrollTaxRules.id, { onDelete: 'cascade' }),
  slabOrder: integer('slab_order').notNull(),
  minTaxableIncome: numeric('min_taxable_income', { precision: 15, scale: 2 }).notNull(),
  maxTaxableIncome: numeric('max_taxable_income', { precision: 15, scale: 2 }),
  fixedTaxAmount: numeric('fixed_tax_amount', { precision: 15, scale: 2 }).notNull().default('0.00'),
  taxRatePercent: numeric('tax_rate_percent', { precision: 6, scale: 2 }).notNull().default('0.00'),
  description: varchar('description', { length: 200 }),
});

// 14. EOBI Rules & Contributions
export const eobiRules = pgTable('eobi_rules', {
  id: uuid('id').primaryKey().defaultRandom(),
  ruleName: varchar('rule_name', { length: 100 }).notNull(),
  effectiveFrom: date('effective_from').notNull(),
  effectiveTo: date('effective_to'),
  employeeRatePct: numeric('employee_rate_pct', { precision: 5, scale: 2 }).notNull().default('1.00'),
  employerRatePct: numeric('employer_rate_pct', { precision: 5, scale: 2 }).notNull().default('5.00'),
  minWageBase: numeric('min_wage_base', { precision: 15, scale: 2 }).notNull().default('37000.00'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const eobiEmployeeMonthlyContributions = pgTable('eobi_employee_monthly_contributions', {
  id: uuid('id').primaryKey().defaultRandom(),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  payrollPeriodId: uuid('payroll_period_id'),
  month: integer('month').notNull(),
  year: integer('year').notNull(),
  contributionBase: numeric('contribution_base', { precision: 15, scale: 2 }).notNull(),
  applicableRate: numeric('applicable_rate', { precision: 5, scale: 2 }).notNull(),
  contributionAmount: numeric('contribution_amount', { precision: 15, scale: 2 }).notNull(),
  paymentStatus: varchar('payment_status', { length: 30 }).notNull().default('UNPAID'),
  paymentDate: date('payment_date'),
  paymentReference: varchar('payment_reference', { length: 100 }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const eobiEmployerMonthlyContributions = pgTable('eobi_employer_monthly_contributions', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  payrollPeriodId: uuid('payroll_period_id'),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  month: integer('month').notNull(),
  year: integer('year').notNull(),
  contributionBase: numeric('contribution_base', { precision: 15, scale: 2 }).notNull(),
  applicableRate: numeric('applicable_rate', { precision: 5, scale: 2 }).notNull(),
  contributionAmount: numeric('contribution_amount', { precision: 15, scale: 2 }).notNull(),
  paymentStatus: varchar('payment_status', { length: 30 }).notNull().default('UNPAID'),
  paymentDate: date('payment_date'),
  paymentReference: varchar('payment_reference', { length: 100 }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

// 15. PESSI Rules & Contributions
export const pessiRules = pgTable('pessi_rules', {
  id: uuid('id').primaryKey().defaultRandom(),
  ruleName: varchar('rule_name', { length: 100 }).notNull(),
  effectiveFrom: date('effective_from').notNull(),
  effectiveTo: date('effective_to'),
  employerRatePct: numeric('employer_rate_pct', { precision: 5, scale: 2 }).notNull().default('6.00'),
  wageCeilingAmount: numeric('wage_ceiling_amount', { precision: 15, scale: 2 }).notNull().default('37000.00'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const pessiEmployeeMonthlyContributions = pgTable('pessi_employee_monthly_contributions', {
  id: uuid('id').primaryKey().defaultRandom(),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  payrollPeriodId: uuid('payroll_period_id'),
  month: integer('month').notNull(),
  year: integer('year').notNull(),
  contributionBase: numeric('contribution_base', { precision: 15, scale: 2 }).notNull(),
  applicableRate: numeric('applicable_rate', { precision: 5, scale: 2 }).notNull().default('0.00'),
  contributionAmount: numeric('contribution_amount', { precision: 15, scale: 2 }).notNull().default('0.00'),
  paymentStatus: varchar('payment_status', { length: 30 }).notNull().default('UNPAID'),
  paymentDate: date('payment_date'),
  paymentReference: varchar('payment_reference', { length: 100 }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const pessiEmployerMonthlyContributions = pgTable('pessi_employer_monthly_contributions', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  payrollPeriodId: uuid('payroll_period_id'),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  month: integer('month').notNull(),
  year: integer('year').notNull(),
  contributionBase: numeric('contribution_base', { precision: 15, scale: 2 }).notNull(),
  applicableRate: numeric('applicable_rate', { precision: 5, scale: 2 }).notNull(),
  contributionAmount: numeric('contribution_amount', { precision: 15, scale: 2 }).notNull(),
  paymentStatus: varchar('payment_status', { length: 30 }).notNull().default('UNPAID'),
  paymentDate: date('payment_date'),
  paymentReference: varchar('payment_reference', { length: 100 }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

// ==========================================
// 15B. FISCAL YEARS MASTER
// ==========================================
export const fiscalYears = pgTable('fiscal_years', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  fiscalYearCode: varchar('fiscal_year_code', { length: 30 }).notNull(), // 'FY-2026-27'
  fiscalYearName: varchar('fiscal_year_name', { length: 100 }).notNull(), // 'FY 2026–2027'
  startDate: date('start_date').notNull(), // '2026-07-01'
  endDate: date('end_date').notNull(), // '2027-06-30'
  numberOfPeriods: integer('number_of_periods').notNull().default(12),
  status: varchar('status', { length: 30 }).notNull().default('OPEN'), // 'DRAFT', 'OPEN', 'CLOSING', 'CLOSED', 'REOPENED'
  isCurrent: boolean('is_current').notNull().default(true),
  openedAt: timestamp('opened_at', { withTimezone: true }).defaultNow(),
  openedBy: uuid('opened_by').references(() => users.id, { onDelete: 'set null' }),
  closedAt: timestamp('closed_at', { withTimezone: true }),
  closedBy: uuid('closed_by').references(() => users.id, { onDelete: 'set null' }),
  reopenedAt: timestamp('reopened_at', { withTimezone: true }),
  reopenedBy: uuid('reopened_by').references(() => users.id, { onDelete: 'set null' }),
  closingNotes: text('closing_notes'),
  remarks: text('remarks'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('uq_company_fiscal_year_code').on(t.companyId, t.fiscalYearCode),
]);

// 16. Payroll Periods (Extended as authoritative Monthly HR Period)
export const payrollPeriods = pgTable('payroll_periods', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  fiscalYearId: uuid('fiscal_year_id').references(() => fiscalYears.id, { onDelete: 'set null' }),
  periodCode: varchar('period_code', { length: 60 }),
  sequenceNumber: integer('sequence_number').default(1), // 1 to 12
  periodName: varchar('period_name', { length: 100 }).notNull(),
  salaryMonth: varchar('salary_month', { length: 10 }).notNull(), // '2026-10'
  startDate: date('start_date').notNull(),
  endDate: date('end_date').notNull(),
  cutoffDate: date('cutoff_date'),
  operationalStatus: varchar('operational_status', { length: 20 }).notNull().default('UPCOMING'), // UPCOMING, OPEN, CLOSED
  status: varchar('status', { length: 30 }).notNull().default('DRAFT'), // DRAFT, OPEN, INPUT_REVIEW, PROCESSING, CALCULATED, REVIEW, APPROVAL_PENDING, APPROVED, FINALIZED, PAID, CLOSED, REOPENED
  attendanceStatus: varchar('attendance_status', { length: 30 }).default('OPEN'), // OPEN, IN_REVIEW, CLOSED
  isLocked: boolean('is_locked').notNull().default(false),
  lockedAt: timestamp('locked_at', { withTimezone: true }),
  lockedBy: uuid('locked_by').references(() => users.id, { onDelete: 'set null' }),
  totalEmployees: integer('total_employees').default(0),
  grossPayroll: numeric('gross_payroll', { precision: 15, scale: 2 }).default('0.00'),
  totalDeductions: numeric('total_deductions', { precision: 15, scale: 2 }).default('0.00'),
  netPayroll: numeric('net_payroll', { precision: 15, scale: 2 }).default('0.00'),
  processingDate: timestamp('processing_date', { withTimezone: true }),
  approvedDate: timestamp('approved_date', { withTimezone: true }),
  finalizedDate: timestamp('finalized_date', { withTimezone: true }),
  paidDate: timestamp('paid_date', { withTimezone: true }),
  closedDate: timestamp('closed_date', { withTimezone: true }),
  reopenedDate: timestamp('reopened_date', { withTimezone: true }),
  reopenedBy: uuid('reopened_by').references(() => users.id, { onDelete: 'set null' }),
  reopenReason: text('reopen_reason'),
  processedBy: uuid('processed_by').references(() => users.id, { onDelete: 'set null' }),
  approvedBy: uuid('approved_by').references(() => users.id, { onDelete: 'set null' }),
  finalizedBy: uuid('finalized_by').references(() => users.id, { onDelete: 'set null' }),
  remarks: text('remarks'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// 16B. Fiscal Year Closing Checklist & Validation History
export const fiscalYearClosingChecklists = pgTable('fiscal_year_closing_checklists', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  fiscalYearId: uuid('fiscal_year_id').notNull().references(() => fiscalYears.id, { onDelete: 'cascade' }),
  validationSummary: jsonb('validation_summary').notNull(),
  allPassed: boolean('all_passed').notNull().default(false),
  validatedBy: uuid('validated_by').references(() => users.id, { onDelete: 'set null' }),
  validatedAt: timestamp('validated_at', { withTimezone: true }).notNull().defaultNow(),
  closedAt: timestamp('closed_at', { withTimezone: true }),
  closedBy: uuid('closed_by').references(() => users.id, { onDelete: 'set null' }),
  remarks: text('remarks'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

// 16C. Fiscal Year / Period Controlled Reopen Requests
export const fiscalYearReopenRequests = pgTable('fiscal_year_reopen_requests', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  fiscalYearId: uuid('fiscal_year_id').notNull().references(() => fiscalYears.id, { onDelete: 'cascade' }),
  payrollPeriodId: uuid('payroll_period_id').references(() => payrollPeriods.id, { onDelete: 'set null' }),
  targetType: varchar('target_type', { length: 30 }).notNull(), // 'FISCAL_YEAR' | 'MONTHLY_PERIOD'
  reason: text('reason').notNull(),
  affectedModule: varchar('affected_module', { length: 50 }).notNull().default('PAYROLL'), // 'PAYROLL', 'ATTENDANCE', 'STATUTORY', 'ALL'
  requestedBy: uuid('requested_by').notNull().references(() => users.id, { onDelete: 'cascade' }),
  status: varchar('status', { length: 30 }).notNull().default('PENDING'), // 'PENDING', 'APPROVED', 'REJECTED', 'EXECUTED'
  approvedBy: uuid('approved_by').references(() => users.id, { onDelete: 'set null' }),
  approvedAt: timestamp('approved_at', { withTimezone: true }),
  rejectionReason: text('rejection_reason'),
  actionNotes: text('action_notes'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// 16D. Draft Payroll Batches
export const draftPayrollBatches = pgTable('draft_payroll_batches', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  payrollPeriodId: uuid('payroll_period_id').notNull().references(() => payrollPeriods.id, { onDelete: 'cascade' }),
  fiscalYearId: uuid('fiscal_year_id').references(() => fiscalYears.id, { onDelete: 'set null' }),
  batchNumber: varchar('batch_number', { length: 50 }).notNull().unique(),
  calculationVersion: integer('calculation_version').notNull().default(1),
  status: varchar('status', { length: 30 }).notNull().default('DRAFT_READY'), // DRAFT_CALCULATING, DRAFT_READY, DRAFT_WITH_EXCEPTIONS, DRAFT_DISCARDED, POSTED
  isCurrent: boolean('is_current').notNull().default(true),
  isStale: boolean('is_stale').notNull().default(false),
  staleReason: text('stale_reason'),
  inputSnapshotHash: text('input_snapshot_hash'),
  totalEmployees: integer('total_employees').notNull().default(0),
  totalGrossSalary: numeric('total_gross_salary', { precision: 15, scale: 2 }).notNull().default('0.00'),
  totalAllowances: numeric('total_allowances', { precision: 15, scale: 2 }).notNull().default('0.00'),
  totalDeductions: numeric('total_deductions', { precision: 15, scale: 2 }).notNull().default('0.00'),
  totalIncomeTax: numeric('total_income_tax', { precision: 15, scale: 2 }).notNull().default('0.00'),
  totalFuelAllowance: numeric('total_fuel_allowance', { precision: 15, scale: 2 }).notNull().default('0.00'),
  totalLoanDeductions: numeric('total_loan_deductions', { precision: 15, scale: 2 }).notNull().default('0.00'),
  totalEobiEmployee: numeric('total_eobi_employee', { precision: 15, scale: 2 }).notNull().default('0.00'),
  totalEobiEmployer: numeric('total_eobi_employer', { precision: 15, scale: 2 }).notNull().default('0.00'),
  totalPessiEmployer: numeric('total_pessi_employer', { precision: 15, scale: 2 }).notNull().default('0.00'),
  totalNetSalary: numeric('total_net_salary', { precision: 15, scale: 2 }).notNull().default('0.00'),
  totalCashPayable: numeric('total_cash_payable', { precision: 15, scale: 2 }).notNull().default('0.00'),
  totalBankPayable: numeric('total_bank_payable', { precision: 15, scale: 2 }).notNull().default('0.00'),
  exceptionsCount: integer('exceptions_count').notNull().default(0),
  exceptionsSummary: jsonb('exceptions_summary'),
  verificationNotes: text('verification_notes'),
  createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  completedAt: timestamp('completed_at', { withTimezone: true }),
  discardedBy: uuid('discarded_by').references(() => users.id, { onDelete: 'set null' }),
  discardedAt: timestamp('discarded_at', { withTimezone: true }),
  discardReason: text('discard_reason'),
  postedBy: uuid('posted_by').references(() => users.id, { onDelete: 'set null' }),
  postedAt: timestamp('posted_at', { withTimezone: true }),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// 16E. Draft Payroll Employee Results
export const draftPayrollEmployeeResults = pgTable('draft_payroll_employee_results', {
  id: uuid('id').primaryKey().defaultRandom(),
  draftBatchId: uuid('draft_batch_id').notNull().references(() => draftPayrollBatches.id, { onDelete: 'cascade' }),
  payrollPeriodId: uuid('payroll_period_id').notNull().references(() => payrollPeriods.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  departmentId: uuid('department_id').references(() => departments.id, { onDelete: 'set null' }),
  designationId: uuid('designation_id').references(() => designations.id, { onDelete: 'set null' }),
  totalDays: integer('total_days').notNull().default(30),
  workingDays: integer('working_days').notNull().default(26),
  workedDays: numeric('worked_days', { precision: 4, scale: 1 }).notNull().default('26.0'),
  paidLeaves: numeric('paid_leaves', { precision: 4, scale: 1 }).notNull().default('0.0'),
  lwpDays: numeric('lwp_days', { precision: 4, scale: 1 }).notNull().default('0.0'),
  absentDays: numeric('absent_days', { precision: 4, scale: 1 }).notNull().default('0.0'),
  basicSalary: numeric('basic_salary', { precision: 15, scale: 2 }).notNull(),
  allowancesTotal: numeric('allowances_total', { precision: 15, scale: 2 }).notNull().default('0.00'),
  hraAllowance: numeric('hra_allowance', { precision: 15, scale: 2 }).notNull().default('0.00'),
  medicalAllowance: numeric('medical_allowance', { precision: 15, scale: 2 }).notNull().default('0.00'),
  conveyanceAllowance: numeric('conveyance_allowance', { precision: 15, scale: 2 }).notNull().default('0.00'),
  utilityAllowance: numeric('utility_allowance', { precision: 15, scale: 2 }).notNull().default('0.00'),
  specialAllowance: numeric('special_allowance', { precision: 15, scale: 2 }).notNull().default('0.00'),
  otherAllowances: numeric('other_allowances', { precision: 15, scale: 2 }).notNull().default('0.00'),
  grossSalary: numeric('gross_salary', { precision: 15, scale: 2 }).notNull(),
  fuelAllowance: numeric('fuel_allowance', { precision: 15, scale: 2 }).notNull().default('0.00'),
  overtimeNormalHours: numeric('overtime_normal_hours', { precision: 6, scale: 2 }).notNull().default('0.00'),
  overtimeRestHours: numeric('overtime_rest_hours', { precision: 6, scale: 2 }).notNull().default('0.00'),
  overtimeHolidayHours: numeric('overtime_holiday_hours', { precision: 6, scale: 2 }).notNull().default('0.00'),
  overtimeAmount: numeric('overtime_amount', { precision: 15, scale: 2 }).notNull().default('0.00'),
  bonusAmount: numeric('bonus_amount', { precision: 15, scale: 2 }).notNull().default('0.00'),
  incentiveAmount: numeric('incentive_amount', { precision: 15, scale: 2 }).notNull().default('0.00'),
  commissionAmount: numeric('commission_amount', { precision: 15, scale: 2 }).notNull().default('0.00'),
  arrearsAmount: numeric('arrears_amount', { precision: 15, scale: 2 }).notNull().default('0.00'),
  otherEarnings: numeric('other_earnings', { precision: 15, scale: 2 }).notNull().default('0.00'),
  totalEarnings: numeric('total_earnings', { precision: 15, scale: 2 }).notNull(),
  attendanceDeduction: numeric('attendance_deduction', { precision: 15, scale: 2 }).notNull().default('0.00'),
  lwpDeduction: numeric('lwp_deduction', { precision: 15, scale: 2 }).notNull().default('0.00'),
  loanDeduction: numeric('loan_deduction', { precision: 15, scale: 2 }).notNull().default('0.00'),
  taxDeduction: numeric('tax_deduction', { precision: 15, scale: 2 }).notNull().default('0.00'),
  eobiDeduction: numeric('eobi_deduction', { precision: 15, scale: 2 }).notNull().default('0.00'),
  pessiDeduction: numeric('pessi_deduction', { precision: 15, scale: 2 }).notNull().default('0.00'),
  otherDeductions: numeric('other_deductions', { precision: 15, scale: 2 }).notNull().default('0.00'),
  totalDeductions: numeric('total_deductions', { precision: 15, scale: 2 }).notNull().default('0.00'),
  netSalary: numeric('net_salary', { precision: 15, scale: 2 }).notNull(),
  cashSalaryAllocation: numeric('cash_salary_allocation', { precision: 15, scale: 2 }).notNull().default('0.00'),
  cashSalaryPayable: numeric('cash_salary_payable', { precision: 15, scale: 2 }).notNull().default('0.00'),
  bankTransferPayable: numeric('bank_transfer_payable', { precision: 15, scale: 2 }).notNull().default('0.00'),
  taxableIncomeBeforeExemption: numeric('taxable_income_before_exemption', { precision: 15, scale: 2 }).notNull().default('0.00'),
  approvedTaxExemptAmount: numeric('approved_tax_exempt_amount', { precision: 15, scale: 2 }).notNull().default('0.00'),
  finalTaxableIncome: numeric('final_taxable_income', { precision: 15, scale: 2 }).notNull().default('0.00'),
  eobiEmployerAmount: numeric('eobi_employer_amount', { precision: 15, scale: 2 }).notNull().default('0.00'),
  pessiEmployerAmount: numeric('pessi_employer_amount', { precision: 15, scale: 2 }).notNull().default('0.00'),
  totalEmployerCost: numeric('total_employer_cost', { precision: 15, scale: 2 }).notNull(),
  isNegativeSalary: boolean('is_negative_salary').notNull().default(false),
  exceptionFlags: text('exception_flags'),
  warningFlags: text('warning_flags'),
  calculationStatus: varchar('calculation_status', { length: 30 }).notNull().default('CALCULATED'),
  calculatedAt: timestamp('calculated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('uq_draft_emp_result').on(t.draftBatchId, t.employeeId),
  uniqueIndex('uq_draft_emp_period_result').on(t.payrollPeriodId, t.employeeId),
]);

// 16F. Draft Payroll Component Results
export const draftPayrollComponentResults = pgTable('draft_payroll_component_results', {
  id: uuid('id').primaryKey().defaultRandom(),
  draftEmployeeResultId: uuid('draft_employee_result_id').notNull().references(() => draftPayrollEmployeeResults.id, { onDelete: 'cascade' }),
  draftBatchId: uuid('draft_batch_id').notNull().references(() => draftPayrollBatches.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  componentId: uuid('component_id').references(() => salaryComponents.id, { onDelete: 'set null' }),
  componentCode: varchar('component_code', { length: 50 }).notNull(),
  componentName: varchar('component_name', { length: 150 }).notNull(),
  componentType: varchar('component_type', { length: 30 }).notNull(),
  calculationBasis: varchar('calculation_basis', { length: 50 }),
  quantity: numeric('quantity', { precision: 8, scale: 2 }).notNull().default('1.00'),
  rate: numeric('rate', { precision: 15, scale: 2 }).notNull().default('0.00'),
  amount: numeric('amount', { precision: 15, scale: 2 }).notNull(),
  sourceModule: varchar('source_module', { length: 50 }).notNull(),
  sourceRecordId: uuid('source_record_id'),
  calculationExplanation: text('calculation_explanation'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

// 16G. Payroll Period Employee Exclusions / Salary Holds (Long Absence / Unpaid Leave)
export const payrollPeriodExclusions = pgTable('payroll_period_exclusions', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  payrollPeriodId: uuid('payroll_period_id').notNull().references(() => payrollPeriods.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  exclusionType: varchar('exclusion_type', { length: 40 }).notNull().default('LONG_ABSENCE'), // LONG_ABSENCE, UNPAID_LEAVE, SALARY_HOLD
  reason: text('reason').notNull(),
  deferLoans: boolean('defer_loans').notNull().default(false),
  status: varchar('status', { length: 20 }).notNull().default('ACTIVE'), // ACTIVE, RELEASED
  excludedBy: uuid('excluded_by').references(() => users.id, { onDelete: 'set null' }),
  excludedAt: timestamp('excluded_at', { withTimezone: true }).notNull().defaultNow(),
  releasedBy: uuid('released_by').references(() => users.id, { onDelete: 'set null' }),
  releasedAt: timestamp('released_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('uq_payroll_period_exclusion_emp').on(t.payrollPeriodId, t.employeeId),
]);

// 17. Payroll Employee Results
export const payrollEmployeeResults = pgTable('payroll_employee_results', {
  id: uuid('id').primaryKey().defaultRandom(),
  draftBatchId: uuid('draft_batch_id').references(() => draftPayrollBatches.id, { onDelete: 'set null' }),
  payrollPeriodId: uuid('payroll_period_id').notNull().references(() => payrollPeriods.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  departmentId: uuid('department_id').references(() => departments.id, { onDelete: 'set null' }),
  designationId: uuid('designation_id').references(() => designations.id, { onDelete: 'set null' }),
  totalDays: integer('total_days').notNull().default(30),
  workingDays: integer('working_days').notNull().default(26),
  workedDays: numeric('worked_days', { precision: 4, scale: 1 }).notNull().default('26.0'),
  paidLeaves: numeric('paid_leaves', { precision: 4, scale: 1 }).notNull().default('0.0'),
  lwpDays: numeric('lwp_days', { precision: 4, scale: 1 }).notNull().default('0.0'),
  absentDays: numeric('absent_days', { precision: 4, scale: 1 }).notNull().default('0.0'),
  basicSalary: numeric('basic_salary', { precision: 15, scale: 2 }).notNull(),
  allowancesTotal: numeric('allowances_total', { precision: 15, scale: 2 }).notNull().default('0.00'),
  hraAllowance: numeric('hra_allowance', { precision: 15, scale: 2 }).notNull().default('0.00'),
  medicalAllowance: numeric('medical_allowance', { precision: 15, scale: 2 }).notNull().default('0.00'),
  conveyanceAllowance: numeric('conveyance_allowance', { precision: 15, scale: 2 }).notNull().default('0.00'),
  utilityAllowance: numeric('utility_allowance', { precision: 15, scale: 2 }).notNull().default('0.00'),
  specialAllowance: numeric('special_allowance', { precision: 15, scale: 2 }).notNull().default('0.00'),
  otherAllowances: numeric('other_allowances', { precision: 15, scale: 2 }).notNull().default('0.00'),
  fuelAllowance: numeric('fuel_allowance', { precision: 15, scale: 2 }).notNull().default('0.00'),
  grossSalary: numeric('gross_salary', { precision: 15, scale: 2 }).notNull(),
  overtimeNormalHours: numeric('overtime_normal_hours', { precision: 6, scale: 2 }).notNull().default('0.00'),
  overtimeRestHours: numeric('overtime_rest_hours', { precision: 6, scale: 2 }).notNull().default('0.00'),
  overtimeHolidayHours: numeric('overtime_holiday_hours', { precision: 6, scale: 2 }).notNull().default('0.00'),
  overtimeAmount: numeric('overtime_amount', { precision: 15, scale: 2 }).notNull().default('0.00'),
  bonusAmount: numeric('bonus_amount', { precision: 15, scale: 2 }).notNull().default('0.00'),
  incentiveAmount: numeric('incentive_amount', { precision: 15, scale: 2 }).notNull().default('0.00'),
  commissionAmount: numeric('commission_amount', { precision: 15, scale: 2 }).notNull().default('0.00'),
  arrearsAmount: numeric('arrears_amount', { precision: 15, scale: 2 }).notNull().default('0.00'),
  otherEarnings: numeric('other_earnings', { precision: 15, scale: 2 }).notNull().default('0.00'),
  totalEarnings: numeric('total_earnings', { precision: 15, scale: 2 }).notNull(),
  attendanceDeduction: numeric('attendance_deduction', { precision: 15, scale: 2 }).notNull().default('0.00'),
  lwpDeduction: numeric('lwp_deduction', { precision: 15, scale: 2 }).notNull().default('0.00'),
  loanDeduction: numeric('loan_deduction', { precision: 15, scale: 2 }).notNull().default('0.00'),
  taxDeduction: numeric('tax_deduction', { precision: 15, scale: 2 }).notNull().default('0.00'),
  eobiDeduction: numeric('eobi_deduction', { precision: 15, scale: 2 }).notNull().default('0.00'),
  pessiDeduction: numeric('pessi_deduction', { precision: 15, scale: 2 }).notNull().default('0.00'),
  otherDeductions: numeric('other_deductions', { precision: 15, scale: 2 }).notNull().default('0.00'),
  totalDeductions: numeric('total_deductions', { precision: 15, scale: 2 }).notNull().default('0.00'),
  netSalary: numeric('net_salary', { precision: 15, scale: 2 }).notNull(),
  taxableIncomeBeforeExemption: numeric('taxable_income_before_exemption', { precision: 15, scale: 2 }).notNull().default('0.00'),
  approvedTaxExemptAmount: numeric('approved_tax_exempt_amount', { precision: 15, scale: 2 }).notNull().default('0.00'),
  finalTaxableIncome: numeric('final_taxable_income', { precision: 15, scale: 2 }).notNull().default('0.00'),
  cashSalaryAllocation: numeric('cash_salary_allocation', { precision: 15, scale: 2 }).notNull().default('0.00'),
  cashSalaryPayable: numeric('cash_salary_payable', { precision: 15, scale: 2 }).notNull().default('0.00'),
  bankTransferPayable: numeric('bank_transfer_payable', { precision: 15, scale: 2 }).notNull().default('0.00'),
  totalSalaryPaid: numeric('total_salary_paid', { precision: 15, scale: 2 }).notNull().default('0.00'),
  paymentReconciliationStatus: varchar('payment_reconciliation_status', { length: 50 }).notNull().default('RECONCILED'), // RECONCILED, ALLOCATION_EXCEEDS_NET, UNALLOCATED
  cashPaymentStatus: varchar('cash_payment_status', { length: 30 }).notNull().default('UNPAID'), // UNPAID, REGISTERED, PAID
  bankPaymentStatus: varchar('bank_payment_status', { length: 30 }).notNull().default('UNPAID'), // UNPAID, BATCHED, PAID
  taxExemptionAudit: text('tax_exemption_audit'),
  eobiEmployerAmount: numeric('eobi_employer_amount', { precision: 15, scale: 2 }).notNull().default('0.00'),
  pessiEmployerAmount: numeric('pessi_employer_amount', { precision: 15, scale: 2 }).notNull().default('0.00'),
  totalEmployerCost: numeric('total_employer_cost', { precision: 15, scale: 2 }).notNull(),
  calculationStatus: varchar('calculation_status', { length: 30 }).notNull().default('CALCULATED'),
  finalizedStatus: varchar('finalized_status', { length: 30 }).notNull().default('DRAFT'),
  paymentStatus: varchar('payment_status', { length: 30 }).notNull().default('UNPAID'),
  isNegativeSalary: boolean('is_negative_salary').notNull().default(false),
  exceptionFlags: text('exception_flags'),
  calculatedAt: timestamp('calculated_at', { withTimezone: true }).notNull().defaultNow(),
  remarks: text('remarks'),
}, (t) => [
  uniqueIndex('uq_payroll_emp_period_result').on(t.payrollPeriodId, t.employeeId),
]);

// 18. Payroll Component Results
export const payrollComponentResults = pgTable('payroll_component_results', {
  id: uuid('id').primaryKey().defaultRandom(),
  payrollEmployeeResultId: uuid('payroll_employee_result_id').notNull().references(() => payrollEmployeeResults.id, { onDelete: 'cascade' }),
  payrollPeriodId: uuid('payroll_period_id').notNull().references(() => payrollPeriods.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  componentId: uuid('component_id').references(() => salaryComponents.id, { onDelete: 'set null' }),
  componentCode: varchar('component_code', { length: 50 }).notNull(),
  componentName: varchar('component_name', { length: 150 }).notNull(),
  componentType: varchar('component_type', { length: 30 }).notNull(), // EARNING, DEDUCTION, EMPLOYER_CONTRIBUTION
  calculationBasis: varchar('calculation_basis', { length: 50 }),
  quantity: numeric('quantity', { precision: 8, scale: 2 }).notNull().default('1.00'),
  rate: numeric('rate', { precision: 15, scale: 2 }).notNull().default('0.00'),
  amount: numeric('amount', { precision: 15, scale: 2 }).notNull(),
  sourceModule: varchar('source_module', { length: 50 }).notNull(), // COMPENSATION, ATTENDANCE, LEAVE, OVERTIME, BONUS, INCENTIVE, COMMISSION, ARREARS, TAX_ENGINE, EOBI_ENGINE, PESSI_ENGINE, LOAN_MODULE, MANUAL_ADJUSTMENT
  sourceRecordId: uuid('source_record_id'),
  calculationExplanation: text('calculation_explanation'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

// 19. Payroll Adjustments
export const payrollAdjustments = pgTable('payroll_adjustments', {
  id: uuid('id').primaryKey().defaultRandom(),
  adjustmentNumber: varchar('adjustment_number', { length: 50 }).notNull(),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  payrollPeriodId: uuid('payroll_period_id').notNull().references(() => payrollPeriods.id, { onDelete: 'cascade' }),
  componentId: uuid('component_id').references(() => salaryComponents.id, { onDelete: 'set null' }),
  adjustmentType: varchar('adjustment_type', { length: 30 }).notNull(), // EARNING, DEDUCTION
  amount: numeric('amount', { precision: 15, scale: 2 }).notNull(),
  reason: text('reason').notNull(),
  requestedBy: uuid('requested_by').references(() => users.id, { onDelete: 'set null' }),
  approvedBy: uuid('approved_by').references(() => users.id, { onDelete: 'set null' }),
  status: varchar('status', { length: 30 }).notNull().default('PENDING'), // PENDING, APPROVED, REJECTED, APPLIED
  supportingDocumentUrl: text('supporting_document_url'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// 20. Bank Salary Batches & Items
export const bankSalaryBatches = pgTable('bank_salary_batches', {
  id: uuid('id').primaryKey().defaultRandom(),
  batchNumber: varchar('batch_number', { length: 50 }).notNull(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  payrollPeriodId: uuid('payroll_period_id').notNull().references(() => payrollPeriods.id, { onDelete: 'cascade' }),
  bankName: varchar('bank_name', { length: 100 }).notNull(),
  companyAccountNumber: varchar('company_account_number', { length: 50 }),
  totalEmployees: integer('total_employees').notNull().default(0),
  totalNetAmount: numeric('total_net_amount', { precision: 15, scale: 2 }).notNull().default('0.00'),
  status: varchar('status', { length: 30 }).notNull().default('PREPARED'), // PREPARED, APPROVED, GENERATED, SUBMITTED, PAID, REJECTED
  formatType: varchar('format_type', { length: 50 }).notNull().default('STANDARD_EXCEL'),
  generatedAt: timestamp('generated_at', { withTimezone: true }),
  generatedBy: uuid('generated_by').references(() => users.id, { onDelete: 'set null' }),
  disbursedAt: timestamp('disbursed_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const bankSalaryItems = pgTable('bank_salary_items', {
  id: uuid('id').primaryKey().defaultRandom(),
  batchId: uuid('batch_id').notNull().references(() => bankSalaryBatches.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  bankName: varchar('bank_name', { length: 100 }),
  accountTitle: varchar('account_title', { length: 150 }),
  accountNumber: varchar('account_number', { length: 50 }),
  iban: varchar('iban', { length: 50 }),
  netSalary: numeric('net_salary', { precision: 15, scale: 2 }).notNull(),
  paymentReference: varchar('payment_reference', { length: 100 }),
  status: varchar('status', { length: 30 }).notNull().default('PENDING'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

// 20B. Cash Salary Disbursement Batches & Register Items
export const cashDisbursementBatches = pgTable('cash_disbursement_batches', {
  id: uuid('id').primaryKey().defaultRandom(),
  batchNumber: varchar('batch_number', { length: 50 }).notNull(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  payrollPeriodId: uuid('payroll_period_id').notNull().references(() => payrollPeriods.id, { onDelete: 'cascade' }),
  cashierName: varchar('cashier_name', { length: 100 }),
  disbursementLocation: varchar('disbursement_location', { length: 150 }),
  totalEmployees: integer('total_employees').notNull().default(0),
  totalCashAmount: numeric('total_cash_amount', { precision: 15, scale: 2 }).notNull().default('0.00'),
  status: varchar('status', { length: 30 }).notNull().default('PREPARED'), // PREPARED, APPROVED, GENERATED, DISBURSED
  generatedAt: timestamp('generated_at', { withTimezone: true }),
  generatedBy: uuid('generated_by').references(() => users.id, { onDelete: 'set null' }),
  disbursedAt: timestamp('disbursed_at', { withTimezone: true }),
  remarks: text('remarks'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const cashDisbursementItems = pgTable('cash_disbursement_items', {
  id: uuid('id').primaryKey().defaultRandom(),
  batchId: uuid('batch_id').notNull().references(() => cashDisbursementBatches.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  payrollEmployeeResultId: uuid('payroll_employee_result_id').references(() => payrollEmployeeResults.id, { onDelete: 'set null' }),
  employeeCode: varchar('employee_code', { length: 50 }),
  employeeName: varchar('employee_name', { length: 150 }),
  departmentName: varchar('department_name', { length: 100 }),
  netSalary: numeric('net_salary', { precision: 15, scale: 2 }).notNull(),
  cashAllocatedAmount: numeric('cash_allocated_amount', { precision: 15, scale: 2 }).notNull(),
  bankTransferAmount: numeric('bank_transfer_amount', { precision: 15, scale: 2 }).notNull(),
  paymentReference: varchar('payment_reference', { length: 100 }),
  recipientSignatureAcknowledged: boolean('recipient_signature_acknowledged').notNull().default(false),
  recipientCnic: varchar('recipient_cnic', { length: 50 }),
  status: varchar('status', { length: 30 }).notNull().default('PENDING'), // PENDING, DISBURSED, CANCELLED
  disbursedAt: timestamp('disbursed_at', { withTimezone: true }),
  disbursedBy: uuid('disbursed_by').references(() => users.id, { onDelete: 'set null' }),
  remarks: text('remarks'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

// 21. Salary Slips
export const salarySlips = pgTable('salary_slips', {
  id: uuid('id').primaryKey().defaultRandom(),
  slipNumber: varchar('slip_number', { length: 50 }).notNull(),
  payrollPeriodId: uuid('payroll_period_id').notNull().references(() => payrollPeriods.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  issueDate: date('issue_date').notNull(),
  grossEarnings: numeric('gross_earnings', { precision: 15, scale: 2 }).notNull(),
  totalDeductions: numeric('total_deductions', { precision: 15, scale: 2 }).notNull(),
  netSalary: numeric('net_salary', { precision: 15, scale: 2 }).notNull(),
  taxableIncome: numeric('taxable_income', { precision: 15, scale: 2 }).default('0.00'),
  taxExemptAmount: numeric('tax_exempt_amount', { precision: 15, scale: 2 }).default('0.00'),
  cashPayment: numeric('cash_payment', { precision: 15, scale: 2 }).default('0.00'),
  bankTransferPayment: numeric('bank_transfer_payment', { precision: 15, scale: 2 }).default('0.00'),
  totalSalaryPaid: numeric('total_salary_paid', { precision: 15, scale: 2 }).default('0.00'),
  paymentMethod: varchar('payment_method', { length: 50 }).default('ONLINE_TRANSFER'),
  isPublished: boolean('is_published').notNull().default(false),
  publishedAt: timestamp('published_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

// 22. Payroll Processing Logs
export const payrollProcessingLogs = pgTable('payroll_processing_logs', {
  id: uuid('id').primaryKey().defaultRandom(),
  payrollPeriodId: uuid('payroll_period_id').notNull().references(() => payrollPeriods.id, { onDelete: 'cascade' }),
  action: varchar('action', { length: 50 }).notNull(), // CALCULATE, RECALCULATE, REVIEW, APPROVE, FINALIZE, REOPEN, ADJUST
  performedBy: uuid('performed_by').references(() => users.id, { onDelete: 'set null' }),
  details: text('details'),
  totalEmployeesProcessed: integer('total_employees_processed').notNull().default(0),
  exceptionsCount: integer('exceptions_count').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

// 23. Payroll Settings
export const payrollSettings = pgTable('payroll_settings', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  lwpDeductionFormula: varchar('lwp_deduction_formula', { length: 50 }).notNull().default('CALENDAR_DAYS'), // CALENDAR_DAYS, FIXED_30_DAYS, WORKING_DAYS
  overtimeNormalMultiplier: numeric('overtime_normal_multiplier', { precision: 4, scale: 2 }).notNull().default('1.50'),
  overtimeRestDayMultiplier: numeric('overtime_rest_day_multiplier', { precision: 4, scale: 2 }).notNull().default('2.00'),
  overtimeHolidayMultiplier: numeric('overtime_holiday_multiplier', { precision: 4, scale: 2 }).notNull().default('2.50'),
  overtimeBaseComponent: varchar('overtime_base_component', { length: 50 }).notNull().default('GROSS_SALARY'), // BASIC_ONLY, GROSS_SALARY
  lateDeductionGraceCount: integer('late_deduction_grace_count').notNull().default(3),
  lateDeductionFractionOfDay: numeric('late_deduction_fraction_of_day', { precision: 4, scale: 2 }).notNull().default('0.50'),
  currencySymbol: varchar('currency_symbol', { length: 10 }).notNull().default('Rs.'),
  currencyCode: varchar('currency_code', { length: 10 }).notNull().default('PKR'),
  enableEobi: boolean('enable_eobi').notNull().default(true),
  enablePessi: boolean('enable_pessi').notNull().default(true),
  enableIncomeTax: boolean('enable_income_tax').notNull().default(true),
  exemptCashSalaryFromIncomeTax: boolean('exempt_cash_salary_from_income_tax').notNull().default(true),
  missingAttendancePolicy: varchar('missing_attendance_policy', { length: 50 }).notNull().default('ASSUME_PRESENT_WITH_WARNING'), // 'ZERO_PAY_ON_MISSING_ATTENDANCE' | 'ASSUME_PRESENT_WITH_WARNING'
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// ==========================================
// 23B. FUEL ALLOWANCE MANAGEMENT MODULE
// ==========================================

export const fuelAllowanceSettings = pgTable('fuel_allowance_settings', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  defaultFuelType: varchar('default_fuel_type', { length: 50 }).notNull().default('PETROL'), // PETROL, DIESEL, CNG, HIGH_OCTANE
  roundingRule: varchar('rounding_rule', { length: 50 }).notNull().default('NEAREST_WHOLE_RUPEE'), // NEAREST_WHOLE_RUPEE, TWO_DECIMALS, CEIL, FLOOR
  prorationBasis: varchar('proration_basis', { length: 50 }).notNull().default('CALENDAR_DAYS'), // CALENDAR_DAYS
  includeApprovedLeaveInPayableDays: boolean('include_approved_leave_in_payable_days').notNull().default(true),
  includeWeeklyOffsInPayableDays: boolean('include_weekly_offs_in_payable_days').notNull().default(true),
  includeHolidaysInPayableDays: boolean('include_holidays_in_payable_days').notNull().default(true),
  autoIncludeInPayroll: boolean('auto_include_in_payroll').notNull().default(true),
  requireApprovalForRate: boolean('require_approval_for_rate').notNull().default(false),
  requireApprovalForAllocation: boolean('require_approval_for_allocation').notNull().default(false),
  remarks: text('remarks'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const fuelRates = pgTable('fuel_rates', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  payrollPeriodId: uuid('payroll_period_id').references(() => payrollPeriods.id, { onDelete: 'set null' }),
  salaryMonth: varchar('salary_month', { length: 10 }).notNull(), // '2026-07'
  fuelType: varchar('fuel_type', { length: 50 }).notNull().default('PETROL'), // PETROL, DIESEL, HIGH_OCTANE
  ratePerLitre: numeric('rate_per_litre', { precision: 12, scale: 2 }).notNull(), // e.g. 350.00
  effectiveDate: date('effective_date').notNull(),
  remarks: text('remarks'),
  status: varchar('status', { length: 30 }).notNull().default('APPROVED'), // DRAFT, PENDING_APPROVAL, APPROVED, ARCHIVED
  enteredBy: uuid('entered_by').references(() => users.id, { onDelete: 'set null' }),
  approvedBy: uuid('approved_by').references(() => users.id, { onDelete: 'set null' }),
  approvedAt: timestamp('approved_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const fuelAllocations = pgTable('fuel_allocations', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  fuelType: varchar('fuel_type', { length: 50 }).notNull().default('PETROL'),
  allocatedLitres: numeric('allocated_litres', { precision: 10, scale: 2 }).notNull(), // e.g. 100.00
  effectiveFrom: date('effective_from').notNull(),
  effectiveTo: date('effective_to'),
  isCurrent: boolean('is_current').notNull().default(true),
  status: varchar('status', { length: 30 }).notNull().default('ACTIVE'), // ACTIVE, INACTIVE, SUSPENDED
  remarks: text('remarks'),
  createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
  approvedBy: uuid('approved_by').references(() => users.id, { onDelete: 'set null' }),
  approvedAt: timestamp('approved_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const fuelCalculations = pgTable('fuel_calculations', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  payrollPeriodId: uuid('payroll_period_id').notNull().references(() => payrollPeriods.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  fuelAllocationId: uuid('fuel_allocation_id').references(() => fuelAllocations.id, { onDelete: 'set null' }),
  fuelRateId: uuid('fuel_rate_id').references(() => fuelRates.id, { onDelete: 'set null' }),
  salaryMonth: varchar('salary_month', { length: 10 }).notNull(), // e.g. '2026-07'
  fuelType: varchar('fuel_type', { length: 50 }).notNull().default('PETROL'),
  allocatedLitres: numeric('allocated_litres', { precision: 10, scale: 2 }).notNull(),
  ratePerLitre: numeric('rate_per_litre', { precision: 12, scale: 2 }).notNull(),
  fullMonthlyAllowance: numeric('full_monthly_allowance', { precision: 15, scale: 2 }).notNull(), // allocatedLitres * ratePerLitre
  calendarDays: integer('calendar_days').notNull(), // 28, 29, 30, 31
  eligiblePayableDays: numeric('eligible_payable_days', { precision: 5, scale: 2 }).notNull(), // e.g. 30.00
  absentDaysDeducted: numeric('absent_days_deducted', { precision: 5, scale: 2 }).notNull().default('0.00'),
  unroundedPayableAllowance: numeric('unrounded_payable_allowance', { precision: 15, scale: 4 }).notNull(),
  finalPayableAllowance: numeric('final_payable_allowance', { precision: 15, scale: 2 }).notNull(), // e.g. 33871.00
  adjustmentAmount: numeric('adjustment_amount', { precision: 15, scale: 2 }).notNull().default('0.00'),
  adjustmentRemarks: text('adjustment_remarks'),
  calculationStatus: varchar('calculation_status', { length: 30 }).notNull().default('CALCULATED'), // CALCULATED, FLAGGED_FOR_REVIEW, VERIFIED, FINALIZED
  flagReason: text('flag_reason'),
  isIncludedInPayroll: boolean('is_included_in_payroll').notNull().default(true),
  payrollEmployeeResultId: uuid('payroll_employee_result_id').references(() => payrollEmployeeResults.id, { onDelete: 'set null' }),
  calculatedAt: timestamp('calculated_at', { withTimezone: true }).notNull().defaultNow(),
  verifiedBy: uuid('verified_by').references(() => users.id, { onDelete: 'set null' }),
  verifiedAt: timestamp('verified_at', { withTimezone: true }),
  remarks: text('remarks'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// Legacy / Extended Loan and Pay tables for schema synchronization
export const employeeSalaryStructures = pgTable('employee_salary_structures', {
  id: uuid('id').primaryKey().defaultRandom(),
  employeeId: uuid('employee_id').references(() => employees.id, { onDelete: 'cascade' }),
  basicSalary: numeric('basic_salary'),
  houseRentAllowance: numeric('house_rent_allowance'),
  medicalAllowance: numeric('medical_allowance'),
  conveyanceAllowance: numeric('conveyance_allowance'),
  specialAllowance: numeric('special_allowance'),
  grossSalary: numeric('gross_salary'),
  effectiveFrom: date('effective_from'),
  effectiveTo: date('effective_to'),
  isCurrent: boolean('is_current').default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
});

// ==========================================
// PHASE 12: EMPLOYEE LOANS, ADVANCES & RECOVERIES
// ==========================================

export const loanTypes = pgTable('loan_types', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
  typeCode: varchar('type_code', { length: 50 }).notNull(),
  typeName: varchar('type_name', { length: 150 }).notNull(),
  description: text('description'),
  applicableCategories: jsonb('applicable_categories').default(['ALL']),
  applicableGrades: jsonb('applicable_grades').default(['ALL']),
  minServiceMonths: integer('min_service_months').default(6),
  maxAmount: numeric('max_amount'),
  maxSalaryMultiple: numeric('max_salary_multiple').default('3.0'),
  maxTenureMonths: integer('max_tenure_months').default(24),
  minInstallmentAmount: numeric('min_installment_amount').default('1000.00'),
  interestApplicable: boolean('interest_applicable').default(false),
  interestMethod: varchar('interest_method', { length: 50 }).default('NO_INTEREST'), // NO_INTEREST, FLAT, REDUCING_BALANCE
  interestRate: numeric('interest_rate').default('0.00'),
  processingFeePct: numeric('processing_fee_pct').default('0.00'),
  processingFeeFlat: numeric('processing_fee_flat').default('0.00'),
  requiresGuarantor: boolean('requires_guarantor').default(false),
  requiresDocuments: boolean('requires_documents').default(false),
  approvalWorkflow: varchar('approval_workflow', { length: 50 }).default('STANDARD'),
  effectiveFrom: date('effective_from'),
  effectiveTo: date('effective_to'),
  status: varchar('status', { length: 20 }).default('ACTIVE'),
  remarks: text('remarks'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
});

export const loanPolicies = pgTable('loan_policies', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
  policyCode: varchar('policy_code', { length: 50 }).notNull(),
  policyName: varchar('policy_name', { length: 150 }).notNull(),
  description: text('description'),
  maxActiveLoansPerEmployee: integer('max_active_loans_per_employee').default(1),
  minServiceMonths: integer('min_service_months').default(6),
  maxDtiRatioPct: numeric('max_dti_ratio_pct').default('40.00'),
  coolingPeriodMonths: integer('cooling_period_months').default(3),
  allowEarlySettlement: boolean('allow_early_settlement').default(true),
  earlySettlementRebatePct: numeric('early_settlement_rebate_pct').default('0.00'),
  requireClearanceOnSeparation: boolean('require_clearance_on_separation').default(true),
  effectiveFrom: date('effective_from').notNull(),
  effectiveTo: date('effective_to'),
  isDefault: boolean('is_default').default(false),
  status: varchar('status', { length: 20 }).default('ACTIVE'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
});

export const loanApplications = pgTable('loan_applications', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
  applicationNumber: varchar('application_number', { length: 50 }).notNull().unique(),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  loanTypeId: uuid('loan_type_id').notNull().references(() => loanTypes.id, { onDelete: 'restrict' }),
  policyId: uuid('policy_id').references(() => loanPolicies.id, { onDelete: 'set null' }),
  requestedAmount: numeric('requested_amount').notNull(),
  requestedTenureMonths: integer('requested_tenure_months').notNull(),
  requestedInstallments: integer('requested_installments'),
  preferredInstallmentAmount: numeric('preferred_installment_amount'),
  purpose: text('purpose').notNull(),
  applicationDate: date('application_date').notNull(),
  requiredDate: date('required_date'),
  currentGrossSalary: numeric('current_gross_salary'),
  currentNetSalary: numeric('current_net_salary'),
  eligibilityCheckResult: jsonb('eligibility_check_result'),
  guarantorEmployeeId: uuid('guarantor_employee_id').references(() => employees.id, { onDelete: 'set null' }),
  guarantorConsentStatus: varchar('guarantor_consent_status', { length: 30 }).default('NOT_REQUIRED'),
  supportingDocuments: jsonb('supporting_documents'),
  remarks: text('remarks'),
  status: varchar('status', { length: 30 }).default('SUBMITTED'), // DRAFT, SUBMITTED, UNDER_REVIEW, APPROVAL_PENDING, APPROVED, REJECTED, CANCELLED, DISBURSEMENT_PENDING, DISBURSED
  currentApproverLevel: integer('current_approver_level').default(1),
  submittedAt: timestamp('submitted_at', { withTimezone: true }).defaultNow(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
});

export const loanApprovals = pgTable('loan_approvals', {
  id: uuid('id').primaryKey().defaultRandom(),
  applicationId: uuid('application_id').notNull().references(() => loanApplications.id, { onDelete: 'cascade' }),
  levelOrder: integer('level_order').notNull(),
  levelName: varchar('level_name', { length: 100 }).notNull(),
  approverRole: varchar('approver_role', { length: 50 }).notNull(),
  approverUserId: uuid('approver_user_id').references(() => users.id, { onDelete: 'set null' }),
  action: varchar('action', { length: 30 }).default('PENDING'), // PENDING, APPROVED, REJECTED, RETURNED
  comments: text('comments'),
  actionDate: timestamp('action_date', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
});

export const employeeLoans = pgTable('employee_loans', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
  loanNumber: varchar('loan_number', { length: 50 }).notNull().unique(),
  applicationId: uuid('application_id').references(() => loanApplications.id, { onDelete: 'set null' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  loanTypeId: uuid('loan_type_id').notNull().references(() => loanTypes.id, { onDelete: 'restrict' }),
  policyId: uuid('policy_id').references(() => loanPolicies.id, { onDelete: 'set null' }),
  approvedAmount: numeric('approved_amount').notNull(),
  disbursedAmount: numeric('disbursed_amount').default('0.00'),
  interestMethod: varchar('interest_method', { length: 50 }).default('NO_INTEREST'),
  interestRate: numeric('interest_rate').default('0.00'),
  processingFee: numeric('processing_fee').default('0.00'),
  totalPrincipal: numeric('total_principal').notNull(),
  totalInterest: numeric('total_interest').default('0.00'),
  totalCharges: numeric('total_charges').default('0.00'),
  totalPayable: numeric('total_payable').notNull(),
  totalRecovered: numeric('total_recovered').default('0.00'),
  totalWaived: numeric('total_waived').default('0.00'),
  remainingPrincipal: numeric('remaining_principal').notNull(),
  remainingInterest: numeric('remaining_interest').default('0.00'),
  remainingCharges: numeric('remaining_charges').default('0.00'),
  outstandingBalance: numeric('outstanding_balance').notNull(),
  // Backwards-compatibility columns for legacy PostgreSQL instances
  principalAmount: numeric('principal_amount'),
  balanceAmount: numeric('balance_amount'),
  interestAmount: numeric('interest_amount'),
  totalPaid: numeric('total_paid').default('0.00'),
  tenureMonths: integer('tenure_months').notNull(),
  installmentAmount: numeric('installment_amount').notNull(),
  totalInstallments: integer('total_installments').notNull(),
  paidInstallments: integer('paid_installments').default(0),
  remainingInstallments: integer('remaining_installments').notNull(),
  disbursementDate: date('disbursement_date'),
  disbursementMethod: varchar('disbursement_method', { length: 50 }),
  disbursementReference: varchar('disbursement_reference', { length: 100 }),
  deductionStartMonth: varchar('deduction_start_month', { length: 20 }),
  nextInstallmentDueDate: date('next_installment_due_date'),
  nextInstallmentAmount: numeric('next_installment_amount'),
  overdueAmount: numeric('overdue_amount').default('0.00'),
  overdueInstallmentsCount: integer('overdue_installments_count').default(0),
  guarantorEmployeeId: uuid('guarantor_employee_id').references(() => employees.id, { onDelete: 'set null' }),
  guarantorRemarks: text('guarantor_remarks'),
  settlementStatus: varchar('settlement_status', { length: 30 }),
  settlementDate: date('settlement_date'),
  settlementAmount: numeric('settlement_amount'),
  loanStatus: varchar('loan_status', { length: 30 }).default('APPROVED'), // APPROVED, DISBURSEMENT_PENDING, ACTIVE, SETTLED, CLOSED, DEFAULTED
  isHistorical: boolean('is_historical').default(false),
  historicalRecoveriesBeforeGoLive: numeric('historical_recoveries_before_go_live').default('0.00'),
  initialOpeningBalance: numeric('initial_opening_balance').default('0.00'),
  openingFiscalYearId: uuid('opening_fiscal_year_id').references(() => fiscalYears.id, { onDelete: 'set null' }),
  approvedBy: uuid('approved_by').references(() => users.id, { onDelete: 'set null' }),
  approvedAt: timestamp('approved_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
});

export const loanDisbursements = pgTable('loan_disbursements', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
  loanId: uuid('loan_id').notNull().references(() => employeeLoans.id, { onDelete: 'cascade' }),
  disbursementNumber: varchar('disbursement_number', { length: 50 }).notNull().unique(),
  approvedAmount: numeric('approved_amount').notNull(),
  disbursedAmount: numeric('disbursed_amount').notNull(),
  disbursementDate: date('disbursement_date').notNull(),
  paymentMethod: varchar('payment_method', { length: 50 }).notNull(), // BANK_TRANSFER, CHEQUE, CASH, PAYROLL
  bankName: varchar('bank_name', { length: 100 }),
  bankAccountNumber: varchar('bank_account_number', { length: 50 }),
  transactionReference: varchar('transaction_reference', { length: 100 }),
  voucherNumber: varchar('voucher_number', { length: 100 }),
  disbursedBy: uuid('disbursed_by').references(() => users.id, { onDelete: 'set null' }),
  supportingDocumentUrl: text('supporting_document_url'),
  remarks: text('remarks'),
  status: varchar('status', { length: 30 }).default('DISBURSED'), // PENDING, APPROVED, DISBURSED, CANCELLED
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
});

export const loanRepaymentSchedules = pgTable('loan_repayment_schedules', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').references(() => companies.id, { onDelete: 'cascade' }),
  loanId: uuid('loan_id').notNull().references(() => employeeLoans.id, { onDelete: 'cascade' }),
  installmentNumber: integer('installment_number').notNull(),
  dueDate: date('due_date').notNull(),
  dueMonth: varchar('due_month', { length: 20 }).notNull(),
  principalAmount: numeric('principal_amount').notNull(),
  interestAmount: numeric('interest_amount').default('0.00'),
  chargesAmount: numeric('charges_amount').default('0.00'),
  totalInstallmentAmount: numeric('total_installment_amount').notNull(),
  // Backwards-compatibility columns for legacy PostgreSQL instances
  installmentAmount: numeric('installment_amount'),
  paidAmount: numeric('paid_amount').default('0.00'),
  paidPrincipal: numeric('paid_principal').default('0.00'),
  paidInterest: numeric('paid_interest').default('0.00'),
  paidCharges: numeric('paid_charges').default('0.00'),
  totalPaidAmount: numeric('total_paid_amount').default('0.00'),
  outstandingAmount: numeric('outstanding_amount').notNull(),
  status: varchar('status', { length: 30 }).default('SCHEDULED'), // SCHEDULED, DUE, PARTIALLY_PAID, PAID, OVERDUE, WAIVED, REVERSED, CANCELLED
  paymentDate: date('payment_date'),
  payrollPeriodId: uuid('payroll_period_id').references(() => payrollPeriods.id, { onDelete: 'set null' }),
  payrollDeductionReference: varchar('payroll_deduction_reference', { length: 100 }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
});

export const salaryAdvances = pgTable('salary_advances', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
  advanceNumber: varchar('advance_number', { length: 50 }).notNull().unique(),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  requestedAmount: numeric('requested_amount').notNull(),
  eligibleAmount: numeric('eligible_amount'),
  approvedAmount: numeric('approved_amount'),
  disbursedAmount: numeric('disbursed_amount').default('0.00'),
  applicationDate: date('application_date').notNull(),
  disbursementDate: date('disbursement_date'),
  recoveryMonth: varchar('recovery_month', { length: 20 }).notNull(),
  recoveryMethod: varchar('recovery_method', { length: 50 }).default('NEXT_PAYROLL_FULL'), // NEXT_PAYROLL_FULL, INSTALLMENTS, MANUAL
  installmentsCount: integer('installments_count').default(1),
  recoveredAmount: numeric('recovered_amount').default('0.00'),
  balanceAmount: numeric('balance_amount').notNull(),
  reason: text('reason').notNull(),
  status: varchar('status', { length: 30 }).default('PENDING'), // PENDING, APPROVED, DISBURSED, RECOVERED, PARTIALLY_RECOVERED, REJECTED, CANCELLED
  approvedBy: uuid('approved_by').references(() => users.id, { onDelete: 'set null' }),
  approvedAt: timestamp('approved_at', { withTimezone: true }),
  payrollPeriodId: uuid('payroll_period_id').references(() => payrollPeriods.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
});

export const loanRecoveries = pgTable('loan_recoveries', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
  recoveryNumber: varchar('recovery_number', { length: 50 }).notNull().unique(),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  loanId: uuid('loan_id').references(() => employeeLoans.id, { onDelete: 'set null' }),
  scheduleId: uuid('schedule_id').references(() => loanRepaymentSchedules.id, { onDelete: 'set null' }),
  salaryAdvanceId: uuid('salary_advance_id').references(() => salaryAdvances.id, { onDelete: 'set null' }),
  recoveryType: varchar('recovery_type', { length: 50 }).notNull(), // PAYROLL_DEDUCTION, DIRECT_BANK, CASH, CHEQUE, FINAL_SETTLEMENT, WAIVER
  recoveryDate: date('recovery_date').notNull(),
  payrollPeriodId: uuid('payroll_period_id').references(() => payrollPeriods.id, { onDelete: 'set null' }),
  payrollPeriodCode: varchar('payroll_period_code', { length: 50 }),
  fiscalYearId: uuid('fiscal_year_id').references(() => fiscalYears.id, { onDelete: 'set null' }),
  fiscalYearCode: varchar('fiscal_year_code', { length: 30 }),
  principalRecovered: numeric('principal_recovered').default('0.00'),
  interestRecovered: numeric('interest_recovered').default('0.00'),
  chargesRecovered: numeric('charges_recovered').default('0.00'),
  totalRecoveredAmount: numeric('total_recovered_amount').notNull(),
  paymentReference: varchar('payment_reference', { length: 100 }),
  remarks: text('remarks'),
  status: varchar('status', { length: 30 }).default('POSTED'), // PENDING, POSTED, REVERSED
  processedBy: uuid('processed_by').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
});

export const loanAdjustments = pgTable('loan_adjustments', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
  adjustmentNumber: varchar('adjustment_number', { length: 50 }).notNull().unique(),
  loanId: uuid('loan_id').notNull().references(() => employeeLoans.id, { onDelete: 'cascade' }),
  adjustmentType: varchar('adjustment_type', { length: 50 }).notNull(), // PRINCIPAL_WAIVER, INTEREST_WAIVER, CORRECTION, REVERSAL, RESCHEDULE
  amount: numeric('amount').notNull(),
  previousBalance: numeric('previous_balance').notNull(),
  newBalance: numeric('new_balance').notNull(),
  reason: text('reason').notNull(),
  requestedBy: uuid('requested_by').references(() => users.id, { onDelete: 'set null' }),
  approvedBy: uuid('approved_by').references(() => users.id, { onDelete: 'set null' }),
  approvedAt: timestamp('approved_at', { withTimezone: true }),
  status: varchar('status', { length: 30 }).default('APPLIED'), // PENDING, APPLIED, REJECTED
  supportingDocumentUrl: text('supporting_document_url'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
});

export const loanAdjustmentRequests = pgTable('loan_adjustment_requests', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
  requestNumber: varchar('request_number', { length: 50 }).notNull().unique(),
  loanId: uuid('loan_id').notNull().references(() => employeeLoans.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  requestType: varchar('request_type', { length: 50 }).notNull(), // INSTALLMENT_REVISION, TEMPORARY_SUSPENSION, ADDITIONAL_PAYMENT, FULL_SETTLEMENT
  initiatedBy: varchar('initiated_by', { length: 30 }).notNull().default('EMPLOYEE'), // EMPLOYEE, HR_FINANCE
  requestedBy: uuid('requested_by').references(() => users.id, { onDelete: 'set null' }),
  reason: text('reason').notNull(),
  effectiveMonth: varchar('effective_month', { length: 7 }),
  effectiveDate: date('effective_date'),
  currentInstallment: numeric('current_installment'),
  proposedInstallment: numeric('proposed_installment'),
  currentTenureMonths: integer('current_tenure_months'),
  revisedTenureMonths: integer('revised_tenure_months'),
  suspensionStartMonth: varchar('suspension_start_month', { length: 7 }),
  suspensionEndMonth: varchar('suspension_end_month', { length: 7 }),
  suspensionMonths: integer('suspension_months'),
  paymentAmount: numeric('payment_amount'),
  paymentMethod: varchar('payment_method', { length: 50 }), // CASH, BANK_TRANSFER, ONLINE, CHEQUE
  paymentReference: varchar('payment_reference', { length: 100 }),
  supportingDocumentUrl: text('supporting_document_url'),
  currentOutstandingBalance: numeric('current_outstanding_balance'),
  newOutstandingBalance: numeric('new_outstanding_balance'),
  status: varchar('status', { length: 30 }).notNull().default('PENDING'), // PENDING, APPROVED, REJECTED, CLARIFICATION_REQUESTED
  approvalAction: varchar('approval_action', { length: 30 }),
  approvedBy: uuid('approved_by').references(() => users.id, { onDelete: 'set null' }),
  approvedAt: timestamp('approved_at', { withTimezone: true }),
  approverRemarks: text('approver_remarks'),
  rejectionReason: text('rejection_reason'),
  appliedAt: timestamp('applied_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const loanSettlements = pgTable('loan_settlements', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
  settlementNumber: varchar('settlement_number', { length: 50 }).notNull().unique(),
  loanId: uuid('loan_id').notNull().references(() => employeeLoans.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  settlementType: varchar('settlement_type', { length: 50 }).notNull(), // EARLY_SETTLEMENT, SEPARATION_SETTLEMENT, WRITE_OFF
  settlementDate: date('settlement_date').notNull(),
  unpaidPrincipal: numeric('unpaid_principal').notNull(),
  unpaidInterest: numeric('unpaid_interest').default('0.00'),
  unpaidCharges: numeric('unpaid_charges').default('0.00'),
  waiverDiscountAmount: numeric('waiver_discount_amount').default('0.00'),
  netSettlementAmount: numeric('net_settlement_amount').notNull(),
  amountPaid: numeric('amount_paid').notNull(),
  paymentMethod: varchar('payment_method', { length: 50 }).notNull(), // BANK_TRANSFER, CASH, PAYROLL_FINAL_SETTLEMENT, CHEQUE
  paymentReference: varchar('payment_reference', { length: 100 }),
  status: varchar('status', { length: 30 }).default('SETTLED'), // REQUESTED, APPROVAL_PENDING, APPROVED, SETTLED, CANCELLED
  approvedBy: uuid('approved_by').references(() => users.id, { onDelete: 'set null' }),
  remarks: text('remarks'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
});

export const loanSettings = pgTable('loan_settings', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
  loanNumberPrefix: varchar('loan_number_prefix', { length: 20 }).default('LON-'),
  advanceNumberPrefix: varchar('advance_number_prefix', { length: 20 }).default('ADV-'),
  autoDeductInPayroll: boolean('auto_deduct_in_payroll').default(true),
  allowEarlySettlement: boolean('allow_early_settlement').default(true),
  notifyOnInstallmentDue: boolean('notify_on_installment_due').default(true),
  notifyDaysBeforeDue: integer('notify_days_before_due').default(5),
  blockSalaryProcessingIfDispute: boolean('block_salary_processing_if_dispute').default(false),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
  updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
}, (t) => [
  uniqueIndex('uq_loan_settings_company').on(t.companyId),
]);

export const loanFiscalYearOpeningBalances = pgTable('loan_fiscal_year_opening_balances', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
  loanId: uuid('loan_id').notNull().references(() => employeeLoans.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  fiscalYearId: uuid('fiscal_year_id').notNull().references(() => fiscalYears.id, { onDelete: 'restrict' }),
  previousFiscalYearId: uuid('previous_fiscal_year_id').references(() => fiscalYears.id, { onDelete: 'set null' }),
  originalLoanAmount: numeric('original_loan_amount', { precision: 15, scale: 2 }).notNull(),
  originalLoanDate: date('original_loan_date'),
  originalDisbursementReference: varchar('original_disbursement_reference', { length: 100 }),
  totalRecoveredPrior: numeric('total_recovered_prior', { precision: 15, scale: 2 }).notNull().default('0.00'),
  openingOutstandingBalance: numeric('opening_outstanding_balance', { precision: 15, scale: 2 }),
  openingBalance: numeric('opening_balance', { precision: 15, scale: 2 }).default('0.00'),
  openingPrincipal: numeric('opening_principal', { precision: 15, scale: 2 }).default('0.00'),
  openingInterest: numeric('opening_interest', { precision: 15, scale: 2 }).default('0.00'),
  openingBalanceDate: date('opening_balance_date').notNull(),
  monthlyInstallment: numeric('monthly_installment', { precision: 15, scale: 2 }).notNull().default('0.00'),
  remainingInstallments: integer('remaining_installments').notNull().default(0),
  currentFyRecovered: numeric('current_fy_recovered', { precision: 15, scale: 2 }).notNull().default('0.00'),
  closingOutstandingBalance: numeric('closing_outstanding_balance', { precision: 15, scale: 2 }).default('0.00'),
  entryType: varchar('entry_type', { length: 50 }).notNull().default('GO_LIVE_MIGRATION'), // GO_LIVE_MIGRATION, YEAR_END_CARRY_FORWARD, HISTORICAL_REGISTRATION, MANUAL_OPENING
  carryForwardStatus: varchar('carry_forward_status', { length: 30 }).notNull().default('ACTIVE'), // DRAFT, PENDING_APPROVAL, ACTIVE, CARRIED_FORWARD, SETTLED
  status: varchar('status', { length: 30 }).notNull().default('APPROVED'), // PENDING, APPROVED, REJECTED
  isVerified: boolean('is_verified').notNull().default(true),
  discrepancyNote: text('discrepancy_note'),
  remarks: text('remarks'),
  supportingDocumentUrl: text('supporting_document_url'),
  enteredBy: uuid('entered_by').references(() => users.id, { onDelete: 'set null' }),
  enteredAt: timestamp('entered_at', { withTimezone: true }).defaultNow(),
  approvedBy: uuid('approved_by').references(() => users.id, { onDelete: 'set null' }),
  approvedAt: timestamp('approved_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('uq_loan_fiscal_year_opening').on(t.loanId, t.fiscalYearId),
]);

export const payslips = pgTable('payslips', {
  id: uuid('id').primaryKey().defaultRandom(),
  payrollPeriodId: uuid('payroll_period_id').references(() => payrollPeriods.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').references(() => employees.id, { onDelete: 'cascade' }),
  companyId: uuid('company_id').references(() => companies.id, { onDelete: 'cascade' }),
  departmentId: uuid('department_id').references(() => departments.id, { onDelete: 'set null' }),
  designationId: uuid('designation_id').references(() => designations.id, { onDelete: 'set null' }),
  bankAccountNumber: varchar('bank_account_number', { length: 50 }),
  totalDays: integer('total_days'),
  workedDays: numeric('worked_days'),
  paidLeaves: numeric('paid_leaves'),
  unpaidAbsentDays: numeric('unpaid_absent_days'),
  basicSalary: numeric('basic_salary'),
  grossEarnings: numeric('gross_earnings'),
  incomeTaxDeduction: numeric('income_tax_deduction'),
  eobiDeduction: numeric('eobi_deduction'),
  pessiDeduction: numeric('pessi_deduction'),
  loanDeduction: numeric('loan_deduction'),
  advanceDeduction: numeric('advance_deduction'),
  otherDeductions: numeric('other_deductions'),
  totalDeductions: numeric('total_deductions'),
  netSalary: numeric('net_salary'),
  paymentStatus: varchar('payment_status', { length: 30 }).default('PENDING'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
});

// Relations for Phase 7 Payroll
export const salaryComponentsRelations = relations(salaryComponents, ({ one, many }) => ({
  company: one(companies, { fields: [salaryComponents.companyId], references: [companies.id] }),
  structureComponents: many(salaryStructureComponents),
  employeeComponents: many(employeeSalaryComponents),
}));

export const salaryStructuresRelations = relations(salaryStructures, ({ one, many }) => ({
  company: one(companies, { fields: [salaryStructures.companyId], references: [companies.id] }),
  grade: one(grades, { fields: [salaryStructures.gradeId], references: [grades.id] }),
  components: many(salaryStructureComponents),
  compensations: many(employeeCompensation),
}));

export const salaryStructureComponentsRelations = relations(salaryStructureComponents, ({ one }) => ({
  structure: one(salaryStructures, { fields: [salaryStructureComponents.salaryStructureId], references: [salaryStructures.id] }),
  component: one(salaryComponents, { fields: [salaryStructureComponents.componentId], references: [salaryComponents.id] }),
}));

export const employeeCompensationRelations = relations(employeeCompensation, ({ one, many }) => ({
  employee: one(employees, { fields: [employeeCompensation.employeeId], references: [employees.id] }),
  company: one(companies, { fields: [employeeCompensation.companyId], references: [companies.id] }),
  salaryStructure: one(salaryStructures, { fields: [employeeCompensation.salaryStructureId], references: [salaryStructures.id] }),
  components: many(employeeSalaryComponents),
}));

export const employeeSalaryComponentsRelations = relations(employeeSalaryComponents, ({ one }) => ({
  compensation: one(employeeCompensation, { fields: [employeeSalaryComponents.compensationId], references: [employeeCompensation.id] }),
  component: one(salaryComponents, { fields: [employeeSalaryComponents.componentId], references: [salaryComponents.id] }),
}));

export const salaryRevisionsRelations = relations(salaryRevisions, ({ one }) => ({
  employee: one(employees, { fields: [salaryRevisions.employeeId], references: [employees.id] }),
  company: one(companies, { fields: [salaryRevisions.companyId], references: [companies.id] }),
  previousStructure: one(salaryStructures, { fields: [salaryRevisions.previousStructureId], references: [salaryStructures.id] }),
  newStructure: one(salaryStructures, { fields: [salaryRevisions.newStructureId], references: [salaryStructures.id] }),
  recommender: one(users, { fields: [salaryRevisions.recommendedBy], references: [users.id] }),
  approver: one(users, { fields: [salaryRevisions.approvedBy], references: [users.id] }),
}));

export const incrementsRelations = relations(increments, ({ one }) => ({
  employee: one(employees, { fields: [increments.employeeId], references: [employees.id] }),
  company: one(companies, { fields: [increments.companyId], references: [companies.id] }),
  recommender: one(users, { fields: [increments.recommendedBy], references: [users.id] }),
  approver: one(users, { fields: [increments.approvedBy], references: [users.id] }),
}));

export const fiscalYearsRelations = relations(fiscalYears, ({ one, many }) => ({
  company: one(companies, { fields: [fiscalYears.companyId], references: [companies.id] }),
  periods: many(payrollPeriods),
  checklists: many(fiscalYearClosingChecklists),
  reopenRequests: many(fiscalYearReopenRequests),
}));

export const fiscalYearClosingChecklistsRelations = relations(fiscalYearClosingChecklists, ({ one }) => ({
  company: one(companies, { fields: [fiscalYearClosingChecklists.companyId], references: [companies.id] }),
  fiscalYear: one(fiscalYears, { fields: [fiscalYearClosingChecklists.fiscalYearId], references: [fiscalYears.id] }),
}));

export const fiscalYearReopenRequestsRelations = relations(fiscalYearReopenRequests, ({ one }) => ({
  company: one(companies, { fields: [fiscalYearReopenRequests.companyId], references: [companies.id] }),
  fiscalYear: one(fiscalYears, { fields: [fiscalYearReopenRequests.fiscalYearId], references: [fiscalYears.id] }),
  period: one(payrollPeriods, { fields: [fiscalYearReopenRequests.payrollPeriodId], references: [payrollPeriods.id] }),
  requestedByUser: one(users, { fields: [fiscalYearReopenRequests.requestedBy], references: [users.id] }),
  approvedByUser: one(users, { fields: [fiscalYearReopenRequests.approvedBy], references: [users.id] }),
}));

export const payrollPeriodsRelations = relations(payrollPeriods, ({ one, many }) => ({
  company: one(companies, { fields: [payrollPeriods.companyId], references: [companies.id] }),
  fiscalYear: one(fiscalYears, { fields: [payrollPeriods.fiscalYearId], references: [fiscalYears.id] }),
  employeeResults: many(payrollEmployeeResults),
  componentResults: many(payrollComponentResults),
  adjustments: many(payrollAdjustments),
  bankBatches: many(bankSalaryBatches),
  salarySlips: many(salarySlips),
  logs: many(payrollProcessingLogs),
  reopenRequests: many(fiscalYearReopenRequests),
}));

export const payrollEmployeeResultsRelations = relations(payrollEmployeeResults, ({ one, many }) => ({
  period: one(payrollPeriods, { fields: [payrollEmployeeResults.payrollPeriodId], references: [payrollPeriods.id] }),
  employee: one(employees, { fields: [payrollEmployeeResults.employeeId], references: [employees.id] }),
  company: one(companies, { fields: [payrollEmployeeResults.companyId], references: [companies.id] }),
  department: one(departments, { fields: [payrollEmployeeResults.departmentId], references: [departments.id] }),
  designation: one(designations, { fields: [payrollEmployeeResults.designationId], references: [designations.id] }),
  components: many(payrollComponentResults),
}));

export const payrollComponentResultsRelations = relations(payrollComponentResults, ({ one }) => ({
  employeeResult: one(payrollEmployeeResults, { fields: [payrollComponentResults.payrollEmployeeResultId], references: [payrollEmployeeResults.id] }),
  period: one(payrollPeriods, { fields: [payrollComponentResults.payrollPeriodId], references: [payrollPeriods.id] }),
  employee: one(employees, { fields: [payrollComponentResults.employeeId], references: [employees.id] }),
  component: one(salaryComponents, { fields: [payrollComponentResults.componentId], references: [salaryComponents.id] }),
}));

export const payrollTaxRulesRelations = relations(payrollTaxRules, ({ many }) => ({
  slabs: many(payrollTaxSlabs),
}));

export const payrollTaxSlabsRelations = relations(payrollTaxSlabs, ({ one }) => ({
  rule: one(payrollTaxRules, { fields: [payrollTaxSlabs.taxRuleId], references: [payrollTaxRules.id] }),
}));

export const bankSalaryBatchesRelations = relations(bankSalaryBatches, ({ one, many }) => ({
  company: one(companies, { fields: [bankSalaryBatches.companyId], references: [companies.id] }),
  period: one(payrollPeriods, { fields: [bankSalaryBatches.payrollPeriodId], references: [payrollPeriods.id] }),
  items: many(bankSalaryItems),
}));

export const bankSalaryItemsRelations = relations(bankSalaryItems, ({ one }) => ({
  batch: one(bankSalaryBatches, { fields: [bankSalaryItems.batchId], references: [bankSalaryBatches.id] }),
  employee: one(employees, { fields: [bankSalaryItems.employeeId], references: [employees.id] }),
}));

export const salarySlipsRelations = relations(salarySlips, ({ one }) => ({
  period: one(payrollPeriods, { fields: [salarySlips.payrollPeriodId], references: [payrollPeriods.id] }),
  employee: one(employees, { fields: [salarySlips.employeeId], references: [employees.id] }),
  company: one(companies, { fields: [salarySlips.companyId], references: [companies.id] }),
}));

export const cashDisbursementBatchesRelations = relations(cashDisbursementBatches, ({ one, many }) => ({
  company: one(companies, { fields: [cashDisbursementBatches.companyId], references: [companies.id] }),
  period: one(payrollPeriods, { fields: [cashDisbursementBatches.payrollPeriodId], references: [payrollPeriods.id] }),
  items: many(cashDisbursementItems),
}));

export const cashDisbursementItemsRelations = relations(cashDisbursementItems, ({ one }) => ({
  batch: one(cashDisbursementBatches, { fields: [cashDisbursementItems.batchId], references: [cashDisbursementBatches.id] }),
  employee: one(employees, { fields: [cashDisbursementItems.employeeId], references: [employees.id] }),
  employeeResult: one(payrollEmployeeResults, { fields: [cashDisbursementItems.payrollEmployeeResultId], references: [payrollEmployeeResults.id] }),
}));

// ============================================================================
// PHASE 8: PERFORMANCE MANAGEMENT MODULE
// ============================================================================

// 1. Performance Cycles (Configurable Annual, Half-Yearly, Quarterly, etc.)
export const performanceCycles = pgTable('performance_cycles', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  cycleCode: varchar('cycle_code', { length: 50 }).notNull(),
  cycleName: varchar('cycle_name', { length: 150 }).notNull(),
  cycleType: varchar('cycle_type', { length: 50 }).notNull().default('ANNUAL'), // ANNUAL, HALF_YEARLY, QUARTERLY, MONTHLY, PROBATIONARY, PROJECT
  locationId: uuid('location_id').references(() => locations.id, { onDelete: 'set null' }),
  departmentId: uuid('department_id').references(() => departments.id, { onDelete: 'set null' }),
  employeeCategoryId: uuid('employee_category_id').references(() => employeeCategories.id, { onDelete: 'set null' }),
  gradeId: uuid('grade_id').references(() => grades.id, { onDelete: 'set null' }),
  startDate: date('start_date').notNull(),
  endDate: date('end_date').notNull(),
  goalSettingStart: date('goal_setting_start'),
  goalSettingEnd: date('goal_setting_end'),
  selfAppraisalStart: date('self_appraisal_start'),
  selfAppraisalEnd: date('self_appraisal_end'),
  supervisorAppraisalStart: date('supervisor_appraisal_start'),
  supervisorAppraisalEnd: date('supervisor_appraisal_end'),
  hodReviewStart: date('hod_review_start'),
  hodReviewEnd: date('hod_review_end'),
  finalReviewDate: date('final_review_date'),
  status: varchar('status', { length: 50 }).notNull().default('DRAFT'), // DRAFT, OPEN, GOAL_SETTING, SELF_ASSESSMENT, SUPERVISOR_ASSESSMENT, HOD_REVIEW, CALIBRATION, FINAL_REVIEW, CLOSED, CANCELLED
  description: text('description'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  createdBy: uuid('created_by').references(() => users.id),
  approvedBy: uuid('approved_by').references(() => users.id),
}, (t) => [
  uniqueIndex('uq_company_cycle_code').on(t.companyId, t.cycleCode),
]);

// 2. Centralized KPI / KRA Library
export const kpiKraLibrary = pgTable('kpi_kra_library', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  code: varchar('code', { length: 50 }).notNull(),
  kraCategory: varchar('kra_category', { length: 100 }).notNull(), // Production, Quality, Cost Control, Safety, Attendance, Sales, Compliance, etc.
  kpiName: varchar('kpi_name', { length: 150 }).notNull(),
  description: text('description'),
  measurementMethod: varchar('measurement_method', { length: 50 }).notNull().default('NUMERIC'), // NUMERIC, PERCENTAGE, AMOUNT, QUANTITY, RATIO, RATING, BOOLEAN
  unitOfMeasurement: varchar('unit_of_measurement', { length: 50 }).default('%'),
  formulaRule: text('formula_rule'),
  baseline: numeric('baseline', { precision: 15, scale: 2 }).default('0.00'),
  targetType: varchar('target_type', { length: 50 }).default('NUMERIC'),
  direction: varchar('direction', { length: 30 }).notNull().default('HIGHER_IS_BETTER'), // HIGHER_IS_BETTER, LOWER_IS_BETTER, RANGE
  dataSource: varchar('data_source', { length: 100 }).default('MANUAL_ENTRY'), // MANUAL_ENTRY, ATTENDANCE_MODULE, PAYROLL_MODULE, SALES_CRM
  departmentId: uuid('department_id').references(() => departments.id, { onDelete: 'set null' }),
  positionId: uuid('position_id').references(() => jobPositions.id, { onDelete: 'set null' }),
  gradeId: uuid('grade_id').references(() => grades.id, { onDelete: 'set null' }),
  employeeCategoryId: uuid('employee_category_id').references(() => employeeCategories.id, { onDelete: 'set null' }),
  isActive: boolean('is_active').notNull().default(true),
  effectiveFrom: date('effective_from'),
  effectiveTo: date('effective_to'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  createdBy: uuid('created_by').references(() => users.id),
}, (t) => [
  uniqueIndex('uq_company_kpi_code').on(t.companyId, t.code),
]);

// 3. Employee KRA / KPI Assignments
export const employeePerformanceKras = pgTable('employee_performance_kras', {
  id: uuid('id').primaryKey().defaultRandom(),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  performanceCycleId: uuid('performance_cycle_id').notNull().references(() => performanceCycles.id, { onDelete: 'cascade' }),
  kpiId: uuid('kpi_id').notNull().references(() => kpiKraLibrary.id, { onDelete: 'restrict' }),
  kraCategory: varchar('kra_category', { length: 100 }),
  kpiName: varchar('kpi_name', { length: 150 }),
  weightage: numeric('weightage', { precision: 5, scale: 2 }).notNull().default('0.00'), // Must sum to 100
  target: numeric('target', { precision: 15, scale: 2 }).notNull().default('0.00'),
  unit: varchar('unit', { length: 50 }).default('%'),
  baseline: numeric('baseline', { precision: 15, scale: 2 }).default('0.00'),
  actualAchievement: numeric('actual_achievement', { precision: 15, scale: 2 }).default('0.00'),
  achievementPercentage: numeric('achievement_percentage', { precision: 6, scale: 2 }).default('0.00'),
  dueDate: date('due_date'),
  dataSource: varchar('data_source', { length: 100 }).default('MANUAL'),
  employeeRemarks: text('employee_remarks'),
  managerRemarks: text('manager_remarks'),
  status: varchar('status', { length: 30 }).notNull().default('ASSIGNED'), // ASSIGNED, IN_PROGRESS, SUBMITTED, EVALUATED
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  createdBy: uuid('created_by').references(() => users.id),
});

// 4. Performance Goals
export const performanceGoals = pgTable('performance_goals', {
  id: uuid('id').primaryKey().defaultRandom(),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  performanceCycleId: uuid('performance_cycle_id').notNull().references(() => performanceCycles.id, { onDelete: 'cascade' }),
  goalCategory: varchar('goal_category', { length: 100 }).notNull(), // Strategic, Operational, Developmental, Project, Innovation
  goalTitle: varchar('goal_title', { length: 200 }).notNull(),
  objective: text('objective'),
  targetMetric: varchar('target_metric', { length: 100 }),
  weight: numeric('weight', { precision: 5, scale: 2 }).default('0.00'),
  startDate: date('start_date'),
  dueDate: date('due_date'),
  priority: varchar('priority', { length: 20 }).notNull().default('MEDIUM'), // LOW, MEDIUM, HIGH, CRITICAL
  status: varchar('status', { length: 30 }).notNull().default('DRAFT'), // DRAFT, SUBMITTED, APPROVED, IN_PROGRESS, COMPLETED, PARTIALLY_COMPLETED, NOT_ACHIEVED, CANCELLED
  achievementPercentage: numeric('achievement_percentage', { precision: 5, scale: 2 }).default('0.00'),
  evidenceUrl: text('evidence_url'),
  employeeComments: text('employee_comments'),
  managerComments: text('manager_comments'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  createdBy: uuid('created_by').references(() => users.id),
});

// 5. Competency Library Master
export const competencyLibrary = pgTable('competency_library', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  competencyCode: varchar('competency_code', { length: 50 }).notNull(),
  competencyName: varchar('competency_name', { length: 150 }).notNull(),
  category: varchar('category', { length: 100 }).notNull().default('CORE'), // CORE, LEADERSHIP, FUNCTIONAL, BEHAVIORAL
  description: text('description'),
  applicableGradeId: uuid('applicable_grade_id').references(() => grades.id, { onDelete: 'set null' }),
  applicableCategoryId: uuid('applicable_category_id').references(() => employeeCategories.id, { onDelete: 'set null' }),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  createdBy: uuid('created_by').references(() => users.id),
}, (t) => [
  uniqueIndex('uq_company_competency_code').on(t.companyId, t.competencyCode),
]);

// 6. Rating Scales Master
export const ratingScales = pgTable('rating_scales', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  scaleCode: varchar('scale_code', { length: 50 }).notNull(),
  scaleName: varchar('scale_name', { length: 100 }).notNull(),
  scaleType: varchar('scale_type', { length: 30 }).notNull().default('5_POINT'), // 5_POINT, 4_POINT, PERCENTAGE_BANDS
  description: text('description'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  createdBy: uuid('created_by').references(() => users.id),
}, (t) => [
  uniqueIndex('uq_company_rating_scale_code').on(t.companyId, t.scaleCode),
]);

// 7. Rating Scale Bands
export const ratingScaleBands = pgTable('rating_scale_bands', {
  id: uuid('id').primaryKey().defaultRandom(),
  ratingScaleId: uuid('rating_scale_id').notNull().references(() => ratingScales.id, { onDelete: 'cascade' }),
  ratingLevel: numeric('rating_level', { precision: 4, scale: 2 }).notNull(),
  ratingLabel: varchar('rating_label', { length: 100 }).notNull(), // Outstanding, Exceeds Expectations, Meets Expectations, Needs Improvement, Unsatisfactory
  minScore: numeric('min_score', { precision: 5, scale: 2 }).notNull(),
  maxScore: numeric('max_score', { precision: 5, scale: 2 }).notNull(),
  description: text('description'),
  colorCode: varchar('color_code', { length: 30 }).default('#10B981'),
  sortOrder: integer('sort_order').default(1),
});

// 8. Performance Appraisal Templates
export const performanceTemplates = pgTable('performance_templates', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  templateCode: varchar('template_code', { length: 50 }).notNull(),
  templateName: varchar('template_name', { length: 150 }).notNull(),
  description: text('description'),
  gradeId: uuid('grade_id').references(() => grades.id, { onDelete: 'set null' }),
  employeeCategoryId: uuid('employee_category_id').references(() => employeeCategories.id, { onDelete: 'set null' }),
  departmentId: uuid('department_id').references(() => departments.id, { onDelete: 'set null' }),
  ratingScaleId: uuid('rating_scale_id').references(() => ratingScales.id, { onDelete: 'set null' }),
  kraWeight: numeric('kra_weight', { precision: 5, scale: 2 }).notNull().default('60.00'),
  goalsWeight: numeric('goals_weight', { precision: 5, scale: 2 }).notNull().default('20.00'),
  competenciesWeight: numeric('competencies_weight', { precision: 5, scale: 2 }).notNull().default('20.00'),
  attendanceWeight: numeric('attendance_weight', { precision: 5, scale: 2 }).default('0.00'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  createdBy: uuid('created_by').references(() => users.id),
}, (t) => [
  uniqueIndex('uq_company_perf_template_code').on(t.companyId, t.templateCode),
]);

// 9. Template Sections
export const performanceTemplateSections = pgTable('performance_template_sections', {
  id: uuid('id').primaryKey().defaultRandom(),
  templateId: uuid('template_id').notNull().references(() => performanceTemplates.id, { onDelete: 'cascade' }),
  sectionKey: varchar('section_key', { length: 50 }).notNull(), // KRAS, GOALS, COMPETENCIES, ATTENDANCE
  sectionTitle: varchar('section_title', { length: 100 }).notNull(),
  weight: numeric('weight', { precision: 5, scale: 2 }).notNull().default('25.00'),
  sortOrder: integer('sort_order').notNull().default(1),
  description: text('description'),
});

// 10. Performance Reviews (Master Review per Employee per Cycle)
export const performanceReviews = pgTable('performance_reviews', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  performanceCycleId: uuid('performance_cycle_id').notNull().references(() => performanceCycles.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  templateId: uuid('template_id').references(() => performanceTemplates.id, { onDelete: 'set null' }),
  supervisorEmployeeId: uuid('supervisor_employee_id').references(() => employees.id, { onDelete: 'set null' }),
  hodEmployeeId: uuid('hod_employee_id').references(() => employees.id, { onDelete: 'set null' }),
  selfScore: numeric('self_score', { precision: 5, scale: 2 }),
  selfSubmittedAt: timestamp('self_submitted_at', { withTimezone: true }),
  supervisorScore: numeric('supervisor_score', { precision: 5, scale: 2 }),
  supervisorSubmittedAt: timestamp('supervisor_submitted_at', { withTimezone: true }),
  hodScore: numeric('hod_score', { precision: 5, scale: 2 }),
  hodReviewedAt: timestamp('hod_reviewed_at', { withTimezone: true }),
  calculatedFinalScore: numeric('calculated_final_score', { precision: 5, scale: 2 }).notNull().default('0.00'),
  calibratedFinalScore: numeric('calibrated_final_score', { precision: 5, scale: 2 }),
  finalRating: varchar('final_rating', { length: 50 }),
  strengths: text('strengths'),
  areasForImprovement: text('areas_for_improvement'),
  developmentNeeds: text('development_needs'),
  employeeComments: text('employee_comments'),
  supervisorComments: text('supervisor_comments'),
  hodComments: text('hod_comments'),
  finalReviewerComments: text('final_reviewer_comments'),
  status: varchar('status', { length: 50 }).notNull().default('DRAFT'), // DRAFT, SELF_APPRAISAL, SUPERVISOR_REVIEW, HOD_REVIEW, CALIBRATION, APPROVED, FINALIZED, REOPENED
  finalizedAt: timestamp('finalized_at', { withTimezone: true }),
  finalizedBy: uuid('finalized_by').references(() => users.id),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  createdBy: uuid('created_by').references(() => users.id),
}, (t) => [
  uniqueIndex('uq_emp_perf_cycle_review').on(t.employeeId, t.performanceCycleId),
]);

// 11. Performance Review Items (Itemized score breakdown)
export const performanceReviewItems = pgTable('performance_review_items', {
  id: uuid('id').primaryKey().defaultRandom(),
  reviewId: uuid('review_id').notNull().references(() => performanceReviews.id, { onDelete: 'cascade' }),
  itemType: varchar('item_type', { length: 30 }).notNull(), // KRA, GOAL, COMPETENCY, ATTENDANCE
  referenceId: uuid('reference_id'),
  title: varchar('title', { length: 200 }).notNull(),
  weight: numeric('weight', { precision: 5, scale: 2 }).notNull().default('0.00'),
  targetValue: varchar('target_value', { length: 100 }),
  actualValue: varchar('actual_value', { length: 100 }),
  selfRating: numeric('self_rating', { precision: 4, scale: 2 }),
  supervisorRating: numeric('supervisor_rating', { precision: 4, scale: 2 }),
  hodRating: numeric('hod_rating', { precision: 4, scale: 2 }),
  weightedScore: numeric('weighted_score', { precision: 6, scale: 2 }).notNull().default('0.00'),
  comments: text('comments'),
});

// 12. Calibration Adjustments (Audit Trail of normalized scores)
export const performanceCalibrations = pgTable('performance_calibrations', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  performanceCycleId: uuid('performance_cycle_id').notNull().references(() => performanceCycles.id, { onDelete: 'cascade' }),
  reviewId: uuid('review_id').notNull().references(() => performanceReviews.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  originalScore: numeric('original_score', { precision: 5, scale: 2 }).notNull(),
  originalRating: varchar('original_rating', { length: 50 }).notNull(),
  calibratedScore: numeric('calibrated_score', { precision: 5, scale: 2 }).notNull(),
  calibratedRating: varchar('calibrated_rating', { length: 50 }).notNull(),
  calibrationReason: text('calibration_reason').notNull(),
  calibratedBy: uuid('calibrated_by').notNull().references(() => users.id),
  calibratedAt: timestamp('calibrated_at', { withTimezone: true }).notNull().defaultNow(),
});

// 13. Performance Improvement Plans (PIP)
export const performanceImprovementPlans = pgTable('performance_improvement_plans', {
  id: uuid('id').primaryKey().defaultRandom(),
  pipNumber: varchar('pip_number', { length: 50 }).notNull().unique(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  performanceCycleId: uuid('performance_cycle_id').references(() => performanceCycles.id, { onDelete: 'set null' }),
  reason: text('reason').notNull(),
  performanceIssue: text('performance_issue').notNull(),
  expectedStandard: text('expected_standard').notNull(),
  improvementObjective: text('improvement_objective').notNull(),
  actionPlan: text('action_plan').notNull(),
  supportRequired: text('support_required'),
  durationWeeks: integer('duration_weeks').notNull().default(8),
  startDate: date('start_date').notNull(),
  reviewDate: date('review_date').notNull(),
  supervisorEmployeeId: uuid('supervisor_employee_id').references(() => employees.id, { onDelete: 'set null' }),
  hrResponsibleUserId: uuid('hr_responsible_user_id').references(() => users.id, { onDelete: 'set null' }),
  status: varchar('status', { length: 30 }).notNull().default('DRAFT'), // DRAFT, ACTIVE, UNDER_REVIEW, EXTENDED, SUCCESSFULLY_COMPLETED, UNSUCCESSFUL, CLOSED, CANCELLED
  outcome: text('outcome'),
  employeeComments: text('employee_comments'),
  managerComments: text('manager_comments'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  createdBy: uuid('created_by').references(() => users.id),
});

export const pipMilestones = pgTable('pip_milestones', {
  id: uuid('id').primaryKey().defaultRandom(),
  pipId: uuid('pip_id').notNull().references(() => performanceImprovementPlans.id, { onDelete: 'cascade' }),
  milestoneTitle: varchar('milestone_title', { length: 200 }).notNull(),
  dueDate: date('due_date').notNull(),
  expectedOutcome: text('expected_outcome'),
  actualOutcome: text('actual_outcome'),
  status: varchar('status', { length: 30 }).notNull().default('PENDING'), // PENDING, ACHIEVED, MISSED, IN_PROGRESS
  reviewRemarks: text('review_remarks'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// 14. Increment Recommendations (Handoff to Payroll without direct mutation)
export const performanceIncrementRecommendations = pgTable('performance_increment_recommendations', {
  id: uuid('id').primaryKey().defaultRandom(),
  recommendationNumber: varchar('recommendation_number', { length: 50 }).notNull(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  performanceCycleId: uuid('performance_cycle_id').notNull().references(() => performanceCycles.id, { onDelete: 'cascade' }),
  reviewId: uuid('review_id').references(() => performanceReviews.id, { onDelete: 'set null' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  currentSalary: numeric('current_salary', { precision: 15, scale: 2 }).notNull(),
  currentGradeId: uuid('current_grade_id').references(() => grades.id, { onDelete: 'set null' }),
  currentDesignationId: uuid('current_designation_id').references(() => designations.id, { onDelete: 'set null' }),
  finalScore: numeric('final_score', { precision: 5, scale: 2 }).notNull(),
  finalRating: varchar('final_rating', { length: 50 }).notNull(),
  recommendedIncrementPct: numeric('recommended_increment_pct', { precision: 5, scale: 2 }).notNull(),
  recommendedIncrementAmount: numeric('recommended_increment_amount', { precision: 15, scale: 2 }).notNull(),
  recommendedEffectiveDate: date('recommended_effective_date').notNull(),
  reason: text('reason').notNull(),
  managerRecommendation: text('manager_recommendation'),
  hodRecommendation: text('hod_recommendation'),
  hrReviewRemarks: text('hr_review_remarks'),
  status: varchar('status', { length: 30 }).notNull().default('PENDING'), // PENDING, APPROVED, REJECTED, HANDED_OFF_TO_PAYROLL
  approvedBy: uuid('approved_by').references(() => users.id),
  approvedAt: timestamp('approved_at', { withTimezone: true }),
  payrollRevisionId: uuid('payroll_revision_id'), // Integration link
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  createdBy: uuid('created_by').references(() => users.id),
});

// 15. Promotion Recommendations (Handoff to Employee Movement without direct mutation)
export const performancePromotionRecommendations = pgTable('performance_promotion_recommendations', {
  id: uuid('id').primaryKey().defaultRandom(),
  recommendationNumber: varchar('recommendation_number', { length: 50 }).notNull().unique(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  performanceCycleId: uuid('performance_cycle_id').notNull().references(() => performanceCycles.id, { onDelete: 'cascade' }),
  reviewId: uuid('review_id').references(() => performanceReviews.id, { onDelete: 'set null' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  currentPositionId: uuid('current_position_id').references(() => jobPositions.id, { onDelete: 'set null' }),
  currentDesignationId: uuid('current_designation_id').references(() => designations.id, { onDelete: 'set null' }),
  currentGradeId: uuid('current_grade_id').references(() => grades.id, { onDelete: 'set null' }),
  proposedPositionId: uuid('proposed_position_id').references(() => jobPositions.id, { onDelete: 'set null' }),
  proposedDesignationId: uuid('proposed_designation_id').references(() => designations.id, { onDelete: 'set null' }),
  proposedGradeId: uuid('proposed_grade_id').references(() => grades.id, { onDelete: 'set null' }),
  finalScore: numeric('final_score', { precision: 5, scale: 2 }).notNull(),
  finalRating: varchar('final_rating', { length: 50 }).notNull(),
  recommendationReason: text('recommendation_reason').notNull(),
  managerRecommendation: text('manager_recommendation'),
  hodRecommendation: text('hod_recommendation'),
  hrReviewRemarks: text('hr_review_remarks'),
  status: varchar('status', { length: 30 }).notNull().default('PENDING'), // PENDING, APPROVED, REJECTED, HANDED_OFF_TO_MOVEMENT
  effectiveDate: date('effective_date').notNull(),
  approvedBy: uuid('approved_by').references(() => users.id),
  approvedAt: timestamp('approved_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  createdBy: uuid('created_by').references(() => users.id),
});

// 16. Performance Settings
export const performanceSettings = pgTable('performance_settings', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  defaultCycleType: varchar('default_cycle_type', { length: 50 }).notNull().default('ANNUAL'),
  allowSelfAppraisal: boolean('allow_self_appraisal').notNull().default(true),
  requireHodReview: boolean('require_hod_review').notNull().default(true),
  allowGoalCascading: boolean('allow_goal_cascading').notNull().default(true),
  defaultRatingScaleId: uuid('default_rating_scale_id').references(() => ratingScales.id, { onDelete: 'set null' }),
  enforce100PercentWeight: boolean('enforce_100_percent_weight').notNull().default(true),
  minPassingScore: numeric('min_passing_score', { precision: 5, scale: 2 }).default('60.00'),
  pipTriggerScore: numeric('pip_trigger_score', { precision: 5, scale: 2 }).default('50.00'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// 17. Merit Increment Slabs Policy Matrix
export const performanceIncrementSlabs = pgTable('performance_increment_slabs', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
  slabName: varchar('slab_name', { length: 100 }).notNull(),
  minScore: numeric('min_score', { precision: 5, scale: 2 }).notNull(),
  maxScore: numeric('max_score', { precision: 5, scale: 2 }).notNull(),
  incrementPercentage: numeric('increment_percentage', { precision: 5, scale: 2 }).notNull(),
  ratingLabel: varchar('rating_label', { length: 100 }).notNull(),
  allowPromotion: boolean('allow_promotion').notNull().default(false),
  description: text('description'),
  sortOrder: integer('sort_order').default(1),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const performanceIncrementSlabsRelations = relations(performanceIncrementSlabs, ({ one }) => ({
  company: one(companies, { fields: [performanceIncrementSlabs.companyId], references: [companies.id] }),
}));

// Relations for Phase 8 Performance
export const performanceCyclesRelations = relations(performanceCycles, ({ one, many }) => ({
  company: one(companies, { fields: [performanceCycles.companyId], references: [companies.id] }),
  reviews: many(performanceReviews),
  employeeKras: many(employeePerformanceKras),
  goals: many(performanceGoals),
}));

export const kpiKraLibraryRelations = relations(kpiKraLibrary, ({ one, many }) => ({
  company: one(companies, { fields: [kpiKraLibrary.companyId], references: [companies.id] }),
  department: one(departments, { fields: [kpiKraLibrary.departmentId], references: [departments.id] }),
  employeeKras: many(employeePerformanceKras),
}));

export const employeePerformanceKrasRelations = relations(employeePerformanceKras, ({ one }) => ({
  employee: one(employees, { fields: [employeePerformanceKras.employeeId], references: [employees.id] }),
  cycle: one(performanceCycles, { fields: [employeePerformanceKras.performanceCycleId], references: [performanceCycles.id] }),
  kpi: one(kpiKraLibrary, { fields: [employeePerformanceKras.kpiId], references: [kpiKraLibrary.id] }),
}));

export const performanceGoalsRelations = relations(performanceGoals, ({ one }) => ({
  employee: one(employees, { fields: [performanceGoals.employeeId], references: [employees.id] }),
  cycle: one(performanceCycles, { fields: [performanceGoals.performanceCycleId], references: [performanceCycles.id] }),
}));

export const ratingScalesRelations = relations(ratingScales, ({ one, many }) => ({
  company: one(companies, { fields: [ratingScales.companyId], references: [companies.id] }),
  bands: many(ratingScaleBands),
}));

export const ratingScaleBandsRelations = relations(ratingScaleBands, ({ one }) => ({
  scale: one(ratingScales, { fields: [ratingScaleBands.ratingScaleId], references: [ratingScales.id] }),
}));

export const performanceTemplatesRelations = relations(performanceTemplates, ({ one, many }) => ({
  company: one(companies, { fields: [performanceTemplates.companyId], references: [companies.id] }),
  sections: many(performanceTemplateSections),
  scale: one(ratingScales, { fields: [performanceTemplates.ratingScaleId], references: [ratingScales.id] }),
}));

export const performanceTemplateSectionsRelations = relations(performanceTemplateSections, ({ one }) => ({
  template: one(performanceTemplates, { fields: [performanceTemplateSections.templateId], references: [performanceTemplates.id] }),
}));

export const performanceReviewsRelations = relations(performanceReviews, ({ one, many }) => ({
  company: one(companies, { fields: [performanceReviews.companyId], references: [companies.id] }),
  cycle: one(performanceCycles, { fields: [performanceReviews.performanceCycleId], references: [performanceCycles.id] }),
  employee: one(employees, { fields: [performanceReviews.employeeId], references: [employees.id] }),
  supervisor: one(employees, { fields: [performanceReviews.supervisorEmployeeId], references: [employees.id] }),
  hod: one(employees, { fields: [performanceReviews.hodEmployeeId], references: [employees.id] }),
  items: many(performanceReviewItems),
  calibrations: many(performanceCalibrations),
}));

export const performanceReviewItemsRelations = relations(performanceReviewItems, ({ one }) => ({
  review: one(performanceReviews, { fields: [performanceReviewItems.reviewId], references: [performanceReviews.id] }),
}));

export const performanceImprovementPlansRelations = relations(performanceImprovementPlans, ({ one, many }) => ({
  company: one(companies, { fields: [performanceImprovementPlans.companyId], references: [companies.id] }),
  employee: one(employees, { fields: [performanceImprovementPlans.employeeId], references: [employees.id] }),
  cycle: one(performanceCycles, { fields: [performanceImprovementPlans.performanceCycleId], references: [performanceCycles.id] }),
  milestones: many(pipMilestones),
}));

export const pipMilestonesRelations = relations(pipMilestones, ({ one }) => ({
  pip: one(performanceImprovementPlans, { fields: [pipMilestones.pipId], references: [performanceImprovementPlans.id] }),
}));

export const performanceIncrementRecommendationsRelations = relations(performanceIncrementRecommendations, ({ one }) => ({
  company: one(companies, { fields: [performanceIncrementRecommendations.companyId], references: [companies.id] }),
  cycle: one(performanceCycles, { fields: [performanceIncrementRecommendations.performanceCycleId], references: [performanceCycles.id] }),
  employee: one(employees, { fields: [performanceIncrementRecommendations.employeeId], references: [employees.id] }),
  review: one(performanceReviews, { fields: [performanceIncrementRecommendations.reviewId], references: [performanceReviews.id] }),
}));

export const performancePromotionRecommendationsRelations = relations(performancePromotionRecommendations, ({ one }) => ({
  company: one(companies, { fields: [performancePromotionRecommendations.companyId], references: [companies.id] }),
  cycle: one(performanceCycles, { fields: [performancePromotionRecommendations.performanceCycleId], references: [performanceCycles.id] }),
  employee: one(employees, { fields: [performancePromotionRecommendations.employeeId], references: [employees.id] }),
  review: one(performanceReviews, { fields: [performancePromotionRecommendations.reviewId], references: [performanceReviews.id] }),
}));

// ==========================================
// PHASE 9: TRAINING & DEVELOPMENT
// ==========================================

// 1. Training Programs Master
export const trainingPrograms = pgTable('training_programs', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  programCode: varchar('program_code', { length: 50 }).notNull(),
  programName: varchar('program_name', { length: 200 }).notNull(),
  category: varchar('category', { length: 100 }).notNull().default('TECHNICAL'), // TECHNICAL, FUNCTIONAL, BEHAVIOURAL, LEADERSHIP, SAFETY, QUALITY, COMPLIANCE, ORIENTATION, SOFT_SKILLS, MANAGEMENT, CERTIFICATION, PRODUCT_PROCESS
  trainingType: varchar('training_type', { length: 50 }).notNull().default('INTERNAL'), // INTERNAL, EXTERNAL, BLENDED, ONLINE
  deliveryMethod: varchar('delivery_method', { length: 50 }).notNull().default('CLASSROOM'), // CLASSROOM, ON_THE_JOB, WORKSHOP, E_LEARNING, VIRTUAL, SEMINAR
  durationHours: numeric('duration_hours', { precision: 6, scale: 2 }).notNull().default('8.00'),
  description: text('description'),
  objectives: text('objectives'),
  learningOutcomes: text('learning_outcomes'),
  targetAudience: text('target_audience'),
  applicableGradeId: uuid('applicable_grade_id').references(() => grades.id, { onDelete: 'set null' }),
  applicableDepartmentId: uuid('applicable_department_id').references(() => departments.id, { onDelete: 'set null' }),
  applicableCategoryId: uuid('applicable_category_id').references(() => employeeCategories.id, { onDelete: 'set null' }),
  competencyId: uuid('competency_id').references(() => competencyLibrary.id, { onDelete: 'set null' }),
  isCertificationApplicable: boolean('is_certification_applicable').notNull().default(false),
  validityMonths: integer('validity_months').default(12),
  isActive: boolean('is_active').notNull().default(true),
  status: varchar('status', { length: 20 }).notNull().default('ACTIVE'),
  remarks: text('remarks'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  createdBy: uuid('created_by').references(() => users.id),
}, (t) => [
  uniqueIndex('uq_company_training_program_code').on(t.companyId, t.programCode),
]);

// 2. Training Providers Master
export const trainingProviders = pgTable('training_providers', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  providerCode: varchar('provider_code', { length: 50 }).notNull(),
  providerName: varchar('provider_name', { length: 200 }).notNull(),
  providerType: varchar('provider_type', { length: 50 }).notNull().default('INSTITUTE'), // INSTITUTE, UNIVERSITY, CONSULTANCY, VENDOR, CERTIFICATION_BODY, INTERNAL_ACADEMY
  contactPerson: varchar('contact_person', { length: 150 }),
  email: varchar('email', { length: 150 }),
  phone: varchar('phone', { length: 50 }),
  address: text('address'),
  city: varchar('city', { length: 100 }),
  rating: numeric('rating', { precision: 3, scale: 2 }).default('5.00'),
  status: varchar('status', { length: 20 }).notNull().default('ACTIVE'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  createdBy: uuid('created_by').references(() => users.id),
}, (t) => [
  uniqueIndex('uq_company_provider_code').on(t.companyId, t.providerCode),
]);

// 3. Training Trainers Master
export const trainingTrainers = pgTable('training_trainers', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  trainerType: varchar('trainer_type', { length: 30 }).notNull().default('INTERNAL'), // INTERNAL, EXTERNAL
  employeeId: uuid('employee_id').references(() => employees.id, { onDelete: 'set null' }), // Reusing Employee Master for internal trainers!
  trainerName: varchar('trainer_name', { length: 150 }).notNull(),
  organization: varchar('organization', { length: 150 }),
  email: varchar('email', { length: 150 }),
  phone: varchar('phone', { length: 50 }),
  expertise: text('expertise'),
  certifications: text('certifications'),
  experienceYears: integer('experience_years').default(0),
  feePerDay: numeric('fee_per_day', { precision: 12, scale: 2 }).default('0'),
  feePerHour: numeric('fee_per_hour', { precision: 12, scale: 2 }).default('0'),
  currency: varchar('currency', { length: 10 }).notNull().default('PKR'),
  rating: numeric('rating', { precision: 3, scale: 2 }).default('5.00'),
  status: varchar('status', { length: 20 }).notNull().default('ACTIVE'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  createdBy: uuid('created_by').references(() => users.id),
});

// 4. Training Sessions / Scheduled Events
export const trainingSessions = pgTable('training_sessions', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  sessionCode: varchar('session_code', { length: 50 }).notNull(),
  programId: uuid('program_id').notNull().references(() => trainingPrograms.id, { onDelete: 'restrict' }),
  sessionType: varchar('session_type', { length: 30 }).notNull().default('INTERNAL'), // INTERNAL, EXTERNAL
  trainerId: uuid('trainer_id').references(() => trainingTrainers.id, { onDelete: 'set null' }),
  providerId: uuid('provider_id').references(() => trainingProviders.id, { onDelete: 'set null' }),
  sessionTitle: varchar('session_title', { length: 200 }).notNull(),
  startDate: date('start_date').notNull(),
  endDate: date('end_date').notNull(),
  startTime: varchar('start_time', { length: 10 }).notNull().default('09:00'),
  endTime: varchar('end_time', { length: 10 }).notNull().default('17:00'),
  locationId: uuid('location_id').references(() => locations.id, { onDelete: 'set null' }),
  venue: varchar('venue', { length: 200 }),
  capacity: integer('capacity').notNull().default(25),
  totalDurationHours: numeric('total_duration_hours', { precision: 6, scale: 2 }).notNull().default('8.00'),
  budgetedCost: numeric('budgeted_cost', { precision: 14, scale: 2 }).notNull().default('0'),
  actualCost: numeric('actual_cost', { precision: 14, scale: 2 }).notNull().default('0'),
  status: varchar('status', { length: 30 }).notNull().default('SCHEDULED'), // PLANNED, SCHEDULED, OPEN, IN_PROGRESS, COMPLETED, CANCELLED, POSTPONED
  organizer: varchar('organizer', { length: 150 }),
  remarks: text('remarks'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  createdBy: uuid('created_by').references(() => users.id),
}, (t) => [
  uniqueIndex('uq_company_session_code').on(t.companyId, t.sessionCode),
]);

// 5. Training Needs Analysis (TNA)
export const trainingNeeds = pgTable('training_needs', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  departmentId: uuid('department_id').references(() => departments.id, { onDelete: 'set null' }),
  positionId: uuid('position_id').references(() => jobPositions.id, { onDelete: 'set null' }),
  gradeId: uuid('grade_id').references(() => grades.id, { onDelete: 'set null' }),
  competencyId: uuid('competency_id').references(() => competencyLibrary.id, { onDelete: 'set null' }),
  skillName: varchar('skill_name', { length: 150 }).notNull(),
  currentProficiency: integer('current_proficiency').notNull().default(1),
  requiredProficiency: integer('required_proficiency').notNull().default(3),
  gapIdentified: integer('gap_identified').notNull().default(2),
  trainingObjective: text('training_objective'),
  source: varchar('source', { length: 50 }).notNull().default('SUPERVISOR_RECOMMENDATION'), // EMPLOYEE_REQUEST, SUPERVISOR_RECOMMENDATION, HOD_RECOMMENDATION, HR_ASSESSMENT, PERFORMANCE_APPRAISAL, ONBOARDING, SAFETY, AUDIT
  priority: varchar('priority', { length: 20 }).notNull().default('MEDIUM'), // LOW, MEDIUM, HIGH, CRITICAL
  recommendedProgramId: uuid('recommended_program_id').references(() => trainingPrograms.id, { onDelete: 'set null' }),
  proposedDate: date('proposed_date'),
  recommendedBy: uuid('recommended_by').references(() => employees.id, { onDelete: 'set null' }),
  status: varchar('status', { length: 30 }).notNull().default('IDENTIFIED'), // IDENTIFIED, REQUESTED, SCHEDULED, COMPLETED, CANCELLED
  remarks: text('remarks'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  createdBy: uuid('created_by').references(() => users.id),
});

// 6. Training Requests
export const trainingRequests = pgTable('training_requests', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  requestCode: varchar('request_code', { length: 50 }).notNull(),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  needId: uuid('need_id').references(() => trainingNeeds.id, { onDelete: 'set null' }),
  programId: uuid('program_id').references(() => trainingPrograms.id, { onDelete: 'set null' }),
  trainingType: varchar('training_type', { length: 30 }).notNull().default('INTERNAL'),
  proposedDate: date('proposed_date'),
  estimatedDurationHours: numeric('estimated_duration_hours', { precision: 6, scale: 2 }).default('8.00'),
  estimatedCost: numeric('estimated_cost', { precision: 12, scale: 2 }).default('0'),
  justification: text('justification').notNull(),
  approvalStatus: varchar('approval_status', { length: 30 }).notNull().default('SUBMITTED'), // DRAFT, SUBMITTED, UNDER_REVIEW, APPROVAL_PENDING, APPROVED, REJECTED, CANCELLED, COMPLETED
  currentApproverLevel: integer('current_approver_level').notNull().default(1),
  approvedBy: uuid('approved_by').references(() => users.id),
  approvedAt: timestamp('approved_at', { withTimezone: true }),
  approvalComments: text('approval_comments'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  createdBy: uuid('created_by').references(() => users.id),
}, (t) => [
  uniqueIndex('uq_company_training_request_code').on(t.companyId, t.requestCode),
]);

// 7. Training Participants / Nominations
export const trainingParticipants = pgTable('training_participants', {
  id: uuid('id').primaryKey().defaultRandom(),
  sessionId: uuid('session_id').notNull().references(() => trainingSessions.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  nominationSource: varchar('nomination_source', { length: 50 }).notNull().default('HR_NOMINATION'), // SELF, SUPERVISOR, HR_NOMINATION, MANDATORY, APPRAISAL_GAP
  nominatedBy: uuid('nominated_by').references(() => users.id),
  approvalStatus: varchar('approval_status', { length: 30 }).notNull().default('APPROVED'), // NOMINATED, APPROVED, CONFIRMED, CANCELLED
  attendanceStatus: varchar('attendance_status', { length: 30 }).notNull().default('CONFIRMED'), // NOMINATED, CONFIRMED, ATTENDED, PARTIALLY_ATTENDED, ABSENT, CANCELLED
  completionStatus: varchar('completion_status', { length: 30 }).notNull().default('PENDING'), // PENDING, COMPLETED, NOT_COMPLETED, DROPPED
  preTestScore: numeric('pre_test_score', { precision: 5, scale: 2 }),
  postTestScore: numeric('post_test_score', { precision: 5, scale: 2 }),
  resultStatus: varchar('result_status', { length: 20 }).notNull().default('PENDING'), // PENDING, PASSED, FAILED, EXEMPTED
  isCertified: boolean('is_certified').notNull().default(false),
  remarks: text('remarks'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('uq_session_employee_participant').on(t.sessionId, t.employeeId),
]);

// 8. Training Attendance Roll
export const trainingAttendance = pgTable('training_attendance', {
  id: uuid('id').primaryKey().defaultRandom(),
  sessionId: uuid('session_id').notNull().references(() => trainingSessions.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  attendanceDate: date('attendance_date').notNull(),
  checkInTime: varchar('check_in_time', { length: 10 }),
  checkOutTime: varchar('check_out_time', { length: 10 }),
  attendanceStatus: varchar('attendance_status', { length: 30 }).notNull().default('PRESENT'), // PRESENT, ABSENT, PARTIAL, EXCUSED, NOT_SCHEDULED
  attendancePercentage: numeric('attendance_percentage', { precision: 5, scale: 2 }).notNull().default('100.00'),
  remarks: text('remarks'),
  verifiedBy: uuid('verified_by').references(() => users.id),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('uq_session_emp_attendance_date').on(t.sessionId, t.employeeId, t.attendanceDate),
]);

// 9. Training Costs Ledger
export const trainingCosts = pgTable('training_costs', {
  id: uuid('id').primaryKey().defaultRandom(),
  sessionId: uuid('session_id').notNull().references(() => trainingSessions.id, { onDelete: 'cascade' }),
  costCategory: varchar('cost_category', { length: 50 }).notNull(), // TRAINER_FEE, COURSE_FEE, REGISTRATION_FEE, VENUE, TRAINING_MATERIAL, TRAVEL, ACCOMMODATION, MEALS, CERTIFICATION, OTHER
  amount: numeric('amount', { precision: 14, scale: 2 }).notNull(),
  currency: varchar('currency', { length: 10 }).notNull().default('PKR'),
  vendor: varchar('vendor', { length: 150 }),
  invoiceReference: varchar('invoice_reference', { length: 100 }),
  expenseDate: date('expense_date').notNull().default(sql`CURRENT_DATE`),
  approvedAmount: numeric('approved_amount', { precision: 14, scale: 2 }),
  actualAmount: numeric('actual_amount', { precision: 14, scale: 2 }),
  remarks: text('remarks'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  createdBy: uuid('created_by').references(() => users.id),
});

// 10. Training Evaluations
export const trainingEvaluations = pgTable('training_evaluations', {
  id: uuid('id').primaryKey().defaultRandom(),
  sessionId: uuid('session_id').notNull().references(() => trainingSessions.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  evaluatorType: varchar('evaluator_type', { length: 30 }).notNull().default('PARTICIPANT'), // PARTICIPANT, TRAINER, SUPERVISOR
  contentRating: numeric('content_rating', { precision: 3, scale: 1 }).notNull().default('4.0'),
  trainerRating: numeric('trainer_rating', { precision: 3, scale: 1 }).notNull().default('4.0'),
  logisticsRating: numeric('logistics_rating', { precision: 3, scale: 1 }).notNull().default('4.0'),
  overallSatisfaction: numeric('overall_satisfaction', { precision: 3, scale: 1 }).notNull().default('4.0'),
  learningGainedScore: numeric('learning_gained_score', { precision: 3, scale: 1 }).notNull().default('4.0'),
  recommendationScore: numeric('recommendation_score', { precision: 3, scale: 1 }).notNull().default('4.0'),
  keyTakeaways: text('key_takeaways'),
  comments: text('comments'),
  feedbackDate: date('feedback_date').notNull().default(sql`CURRENT_DATE`),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('uq_session_emp_eval_type').on(t.sessionId, t.employeeId, t.evaluatorType),
]);

// 11. Training Certifications
export const trainingCertifications = pgTable('training_certifications', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  programId: uuid('program_id').references(() => trainingPrograms.id, { onDelete: 'set null' }),
  sessionId: uuid('session_id').references(() => trainingSessions.id, { onDelete: 'set null' }),
  certificateNumber: varchar('certificate_number', { length: 100 }).notNull(),
  certificateName: varchar('certificate_name', { length: 200 }).notNull(),
  issuingOrganization: varchar('issuing_organization', { length: 150 }).notNull(),
  issueDate: date('issue_date').notNull(),
  expiryDate: date('expiry_date'),
  documentUrl: text('document_url'),
  status: varchar('status', { length: 20 }).notNull().default('ACTIVE'), // ACTIVE, EXPIRING, EXPIRED, REVOKED
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  createdBy: uuid('created_by').references(() => users.id),
}, (t) => [
  uniqueIndex('uq_company_cert_number').on(t.companyId, t.certificateNumber),
]);

// 12. Skills Master Catalog
export const skillsMaster = pgTable('skills_master', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  skillCode: varchar('skill_code', { length: 50 }).notNull(),
  skillName: varchar('skill_name', { length: 150 }).notNull(),
  category: varchar('category', { length: 50 }).notNull().default('TECHNICAL'), // TECHNICAL, FUNCTIONAL, BEHAVIORAL, MANAGEMENT, SAFETY, DIGITAL
  description: text('description'),
  status: varchar('status', { length: 20 }).notNull().default('ACTIVE'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  createdBy: uuid('created_by').references(() => users.id),
}, (t) => [
  uniqueIndex('uq_company_skill_code').on(t.companyId, t.skillCode),
]);

// 13. Employee Skills Matrix / Skill Assessments
export const employeeSkillAssessments = pgTable('employee_skill_assessments', {
  id: uuid('id').primaryKey().defaultRandom(),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  skillId: uuid('skill_id').notNull().references(() => skillsMaster.id, { onDelete: 'cascade' }),
  currentProficiency: integer('current_proficiency').notNull().default(1), // 1: Beginner, 2: Basic, 3: Intermediate, 4: Advanced, 5: Expert
  requiredProficiency: integer('required_proficiency').notNull().default(3),
  proficiencyGap: integer('proficiency_gap').notNull().default(2),
  lastAssessedDate: date('last_assessed_date').notNull().default(sql`CURRENT_DATE`),
  assessedBy: uuid('assessed_by').references(() => employees.id, { onDelete: 'set null' }),
  evidenceReference: text('evidence_reference'),
  developmentAction: text('development_action'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('uq_emp_skill_item').on(t.employeeId, t.skillId),
]);

// 14. Individual Development Plans (IDP)
export const individualDevelopmentPlans = pgTable('individual_development_plans', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  planTitle: varchar('plan_title', { length: 200 }).notNull(),
  developmentObjective: text('development_objective').notNull(),
  competencyId: uuid('competency_id').references(() => competencyLibrary.id, { onDelete: 'set null' }),
  targetDate: date('target_date').notNull(),
  reviewDate: date('review_date'),
  mentorEmployeeId: uuid('mentor_employee_id').references(() => employees.id, { onDelete: 'set null' }),
  progressPercentage: numeric('progress_percentage', { precision: 5, scale: 2 }).notNull().default('0.00'),
  status: varchar('status', { length: 30 }).notNull().default('ACTIVE'), // DRAFT, APPROVED, ACTIVE, IN_PROGRESS, COMPLETED, CANCELLED
  notes: text('notes'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  createdBy: uuid('created_by').references(() => users.id),
});

// 15. IDP Activities
export const idpActivities = pgTable('idp_activities', {
  id: uuid('id').primaryKey().defaultRandom(),
  idpId: uuid('idp_id').notNull().references(() => individualDevelopmentPlans.id, { onDelete: 'cascade' }),
  activityType: varchar('activity_type', { length: 50 }).notNull().default('TRAINING'), // TRAINING, COACHING, MENTORING, JOB_ROTATION, PROJECT, SELF_STUDY
  title: varchar('title', { length: 200 }).notNull(),
  description: text('description'),
  programId: uuid('program_id').references(() => trainingPrograms.id, { onDelete: 'set null' }),
  targetDate: date('target_date'),
  progressPercentage: numeric('progress_percentage', { precision: 5, scale: 2 }).notNull().default('0.00'),
  status: varchar('status', { length: 30 }).notNull().default('PENDING'), // PENDING, IN_PROGRESS, COMPLETED, CANCELLED
  outcome: text('outcome'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// 16. Training Settings
export const trainingSettings = pgTable('training_settings', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  passingScorePercentage: numeric('passing_score_percentage', { precision: 5, scale: 2 }).notNull().default('70.00'),
  annualTrainingHoursTarget: integer('annual_training_hours_target').notNull().default(40),
  certExpiryWarningDays: integer('cert_expiry_warning_days').notNull().default(30),
  allowSelfNomination: boolean('allow_self_nomination').notNull().default(true),
  requireManagerApproval: boolean('require_manager_approval').notNull().default(true),
  defaultEvaluationScale: varchar('default_evaluation_scale', { length: 20 }).notNull().default('5_POINT'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  updatedBy: uuid('updated_by').references(() => users.id),
}, (t) => [
  uniqueIndex('uq_training_settings_company').on(t.companyId),
]);

// ==========================================
// PHASE 9: RELATIONS
// ==========================================

export const trainingProgramsRelations = relations(trainingPrograms, ({ one, many }) => ({
  company: one(companies, { fields: [trainingPrograms.companyId], references: [companies.id] }),
  department: one(departments, { fields: [trainingPrograms.applicableDepartmentId], references: [departments.id] }),
  grade: one(grades, { fields: [trainingPrograms.applicableGradeId], references: [grades.id] }),
  category: one(employeeCategories, { fields: [trainingPrograms.applicableCategoryId], references: [employeeCategories.id] }),
  competency: one(competencyLibrary, { fields: [trainingPrograms.competencyId], references: [competencyLibrary.id] }),
  sessions: many(trainingSessions),
}));

export const trainingSessionsRelations = relations(trainingSessions, ({ one, many }) => ({
  company: one(companies, { fields: [trainingSessions.companyId], references: [companies.id] }),
  program: one(trainingPrograms, { fields: [trainingSessions.programId], references: [trainingPrograms.id] }),
  trainer: one(trainingTrainers, { fields: [trainingSessions.trainerId], references: [trainingTrainers.id] }),
  provider: one(trainingProviders, { fields: [trainingSessions.providerId], references: [trainingProviders.id] }),
  location: one(locations, { fields: [trainingSessions.locationId], references: [locations.id] }),
  participants: many(trainingParticipants),
  attendance: many(trainingAttendance),
  costs: many(trainingCosts),
  evaluations: many(trainingEvaluations),
}));

export const trainingTrainersRelations = relations(trainingTrainers, ({ one, many }) => ({
  company: one(companies, { fields: [trainingTrainers.companyId], references: [companies.id] }),
  employee: one(employees, { fields: [trainingTrainers.employeeId], references: [employees.id] }),
  sessions: many(trainingSessions),
}));

export const trainingParticipantsRelations = relations(trainingParticipants, ({ one }) => ({
  session: one(trainingSessions, { fields: [trainingParticipants.sessionId], references: [trainingSessions.id] }),
  employee: one(employees, { fields: [trainingParticipants.employeeId], references: [employees.id] }),
}));

export const trainingAttendanceRelations = relations(trainingAttendance, ({ one }) => ({
  session: one(trainingSessions, { fields: [trainingAttendance.sessionId], references: [trainingSessions.id] }),
  employee: one(employees, { fields: [trainingAttendance.employeeId], references: [employees.id] }),
}));

export const trainingNeedsRelations = relations(trainingNeeds, ({ one }) => ({
  company: one(companies, { fields: [trainingNeeds.companyId], references: [companies.id] }),
  employee: one(employees, { fields: [trainingNeeds.employeeId], references: [employees.id] }),
  competency: one(competencyLibrary, { fields: [trainingNeeds.competencyId], references: [competencyLibrary.id] }),
  program: one(trainingPrograms, { fields: [trainingNeeds.recommendedProgramId], references: [trainingPrograms.id] }),
}));

export const trainingRequestsRelations = relations(trainingRequests, ({ one }) => ({
  company: one(companies, { fields: [trainingRequests.companyId], references: [companies.id] }),
  employee: one(employees, { fields: [trainingRequests.employeeId], references: [employees.id] }),
  need: one(trainingNeeds, { fields: [trainingRequests.needId], references: [trainingNeeds.id] }),
  program: one(trainingPrograms, { fields: [trainingRequests.programId], references: [trainingPrograms.id] }),
}));

export const trainingCertificationsRelations = relations(trainingCertifications, ({ one }) => ({
  company: one(companies, { fields: [trainingCertifications.companyId], references: [companies.id] }),
  employee: one(employees, { fields: [trainingCertifications.employeeId], references: [employees.id] }),
  program: one(trainingPrograms, { fields: [trainingCertifications.programId], references: [trainingPrograms.id] }),
  session: one(trainingSessions, { fields: [trainingCertifications.sessionId], references: [trainingSessions.id] }),
}));

export const employeeSkillAssessmentsRelations = relations(employeeSkillAssessments, ({ one }) => ({
  employee: one(employees, { fields: [employeeSkillAssessments.employeeId], references: [employees.id] }),
  skill: one(skillsMaster, { fields: [employeeSkillAssessments.skillId], references: [skillsMaster.id] }),
}));

export const individualDevelopmentPlansRelations = relations(individualDevelopmentPlans, ({ one, many }) => ({
  company: one(companies, { fields: [individualDevelopmentPlans.companyId], references: [companies.id] }),
  employee: one(employees, { fields: [individualDevelopmentPlans.employeeId], references: [employees.id] }),
  competency: one(competencyLibrary, { fields: [individualDevelopmentPlans.competencyId], references: [competencyLibrary.id] }),
  mentor: one(employees, { fields: [individualDevelopmentPlans.mentorEmployeeId], references: [employees.id] }),
  activities: many(idpActivities),
}));

export const idpActivitiesRelations = relations(idpActivities, ({ one }) => ({
  idp: one(individualDevelopmentPlans, { fields: [idpActivities.idpId], references: [individualDevelopmentPlans.id] }),
  program: one(trainingPrograms, { fields: [idpActivities.programId], references: [trainingPrograms.id] }),
}));

// ============================================================================
// PHASE 10: EMPLOYEE MOVEMENT, TRANSFERS, PROMOTIONS & CAREER MANAGEMENT
// ============================================================================

// 1. Centralized Employee Movement Requests
export const employeeMovementRequests = pgTable('employee_movement_requests', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  requestNumber: varchar('request_number', { length: 50 }).notNull(),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  movementType: varchar('movement_type', { length: 50 }).notNull(), // DEPARTMENT_TRANSFER, PLANT_TRANSFER, SECTION_TRANSFER, POSITION_CHANGE, DESIGNATION_CHANGE, GRADE_CHANGE, PROMOTION, DEMOTION, REPORTING_MANAGER_CHANGE, SALARY_REVISION, TEMPORARY_ASSIGNMENT, LATERAL_TRANSFER, OTHER

  // Current Assignment Snapshot
  currentCompanyId: uuid('current_company_id').references(() => companies.id, { onDelete: 'set null' }),
  currentLocationId: uuid('current_location_id').references(() => locations.id, { onDelete: 'set null' }),
  currentDepartmentId: uuid('current_department_id').references(() => departments.id, { onDelete: 'set null' }),
  currentSectionId: uuid('current_section_id').references(() => sections.id, { onDelete: 'set null' }),
  currentPositionId: uuid('current_position_id').references(() => jobPositions.id, { onDelete: 'set null' }),
  currentDesignationId: uuid('current_designation_id').references(() => designations.id, { onDelete: 'set null' }),
  currentGradeId: uuid('current_grade_id').references(() => grades.id, { onDelete: 'set null' }),
  currentCostCentreId: uuid('current_cost_centre_id').references(() => costCentres.id, { onDelete: 'set null' }),
  currentShiftId: uuid('current_shift_id').references(() => shifts.id, { onDelete: 'set null' }),
  currentReportingToEmployeeId: uuid('current_reporting_to_employee_id').references(() => employees.id, { onDelete: 'set null' }),
  currentBasicSalary: numeric('current_basic_salary', { precision: 15, scale: 2 }),
  currentGrossSalary: numeric('current_gross_salary', { precision: 15, scale: 2 }),

  // Proposed Assignment Details
  proposedCompanyId: uuid('proposed_company_id').references(() => companies.id, { onDelete: 'set null' }),
  proposedLocationId: uuid('proposed_location_id').references(() => locations.id, { onDelete: 'set null' }),
  proposedDepartmentId: uuid('proposed_department_id').references(() => departments.id, { onDelete: 'set null' }),
  proposedSectionId: uuid('proposed_section_id').references(() => sections.id, { onDelete: 'set null' }),
  proposedPositionId: uuid('proposed_position_id').references(() => jobPositions.id, { onDelete: 'set null' }),
  proposedDesignationId: uuid('proposed_designation_id').references(() => designations.id, { onDelete: 'set null' }),
  proposedGradeId: uuid('proposed_grade_id').references(() => grades.id, { onDelete: 'set null' }),
  proposedCostCentreId: uuid('proposed_cost_centre_id').references(() => costCentres.id, { onDelete: 'set null' }),
  proposedShiftId: uuid('proposed_shift_id').references(() => shifts.id, { onDelete: 'set null' }),
  proposedReportingToEmployeeId: uuid('proposed_reporting_to_employee_id').references(() => employees.id, { onDelete: 'set null' }),
  proposedBasicSalary: numeric('proposed_basic_salary', { precision: 15, scale: 2 }),
  proposedGrossSalary: numeric('proposed_gross_salary', { precision: 15, scale: 2 }),
  proposedSalaryStructureId: uuid('proposed_salary_structure_id').references(() => salaryStructures.id, { onDelete: 'set null' }),

  // Temporary Assignment Specifics
  isTemporary: boolean('is_temporary').notNull().default(false),
  temporaryStartDate: date('temporary_start_date'),
  temporaryEndDate: date('temporary_end_date'),
  temporaryPurpose: text('temporary_purpose'),

  // Justification, Effective Date & Documentation
  effectiveDate: date('effective_date').notNull(),
  reason: varchar('reason', { length: 200 }).notNull(),
  justification: text('justification'),
  supportingDocumentUrl: text('supporting_document_url'),
  documentReference: varchar('document_reference', { length: 100 }),

  // Linkages to Performance & Compensation
  performanceScore: numeric('performance_score', { precision: 5, scale: 2 }),
  performanceRating: varchar('performance_rating', { length: 50 }),
  performanceReviewId: uuid('performance_review_id').references(() => performanceReviews.id, { onDelete: 'set null' }),
  promotionRecommendationId: uuid('promotion_recommendation_id').references(() => performancePromotionRecommendations.id, { onDelete: 'set null' }),
  salaryRevisionId: uuid('salary_revision_id').references(() => salaryRevisions.id, { onDelete: 'set null' }),

  // Multi-Stakeholder Comments
  employeeRemarks: text('employee_remarks'),
  managerRemarks: text('manager_remarks'),
  hodRemarks: text('hod_remarks'),
  hrRemarks: text('hr_remarks'),

  // Status & Approvals Lifecycle
  status: varchar('status', { length: 30 }).notNull().default('SUBMITTED'), // DRAFT, SUBMITTED, UNDER_REVIEW, APPROVAL_PENDING, APPROVED, REJECTED, CANCELLED, IMPLEMENTED
  currentApproverLevel: integer('current_approver_level').notNull().default(1),
  approvedBy: uuid('approved_by').references(() => users.id),
  approvedAt: timestamp('approved_at', { withTimezone: true }),
  approvalComments: text('approval_comments'),
  implementedAt: timestamp('implemented_at', { withTimezone: true }),
  implementedBy: uuid('implemented_by').references(() => users.id),

  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  createdBy: uuid('created_by').references(() => users.id),
  updatedBy: uuid('updated_by').references(() => users.id),
}, (t) => [
  uniqueIndex('uq_company_movement_request_number').on(t.companyId, t.requestNumber),
]);

// 2. Multi-tier Approval History for Movement Requests
export const employeeMovementApprovals = pgTable('employee_movement_approvals', {
  id: uuid('id').primaryKey().defaultRandom(),
  movementRequestId: uuid('movement_request_id').notNull().references(() => employeeMovementRequests.id, { onDelete: 'cascade' }),
  levelOrder: integer('level_order').notNull(),
  levelName: varchar('level_name', { length: 100 }).notNull(),
  approverId: uuid('approver_id').references(() => users.id),
  approverRole: varchar('approver_role', { length: 50 }).notNull(), // 'Direct Supervisor', 'Department Head', 'HR Manager', 'Management'
  action: varchar('action', { length: 30 }).notNull().default('PENDING'), // PENDING, APPROVED, REJECTED, RETURNED, SKIPPED
  comments: text('comments'),
  actionDate: timestamp('action_date', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

// 3. Succession Planning: Critical Positions
export const successionCriticalPositions = pgTable('succession_critical_positions', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  positionId: uuid('position_id').notNull().references(() => jobPositions.id, { onDelete: 'restrict' }),
  locationId: uuid('location_id').references(() => locations.id, { onDelete: 'set null' }),
  departmentId: uuid('department_id').references(() => departments.id, { onDelete: 'set null' }),
  criticalityLevel: varchar('criticality_level', { length: 30 }).notNull().default('HIGH'), // CRITICAL, HIGH, MEDIUM, LOW
  businessImpact: varchar('business_impact', { length: 30 }).notNull().default('SEVERE'), // SEVERE, HIGH, MODERATE, LOW
  vacancyRisk: varchar('vacancy_risk', { length: 30 }).notNull().default('MEDIUM'), // HIGH, MEDIUM, LOW
  replacementDifficulty: varchar('replacement_difficulty', { length: 30 }).notNull().default('DIFFICULT'), // HARD_TO_FILL, DIFFICULT, MODERATE, EASY
  requiredExperienceYears: integer('required_experience_years').default(5),
  keyCompetencies: text('key_competencies'),
  impactDescription: text('impact_description'),
  status: varchar('status', { length: 20 }).notNull().default('ACTIVE'), // ACTIVE, INACTIVE, REVIEW_DUE
  reviewDate: date('review_date'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  createdBy: uuid('created_by').references(() => users.id),
}, (t) => [
  uniqueIndex('uq_company_critical_position').on(t.companyId, t.positionId),
]);

// 4. Succession Candidates Pipeline
export const successionCandidates = pgTable('succession_candidates', {
  id: uuid('id').primaryKey().defaultRandom(),
  criticalPositionId: uuid('critical_position_id').notNull().references(() => successionCriticalPositions.id, { onDelete: 'cascade' }),
  candidateEmployeeId: uuid('candidate_employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  readinessLevel: varchar('readiness_level', { length: 50 }).notNull().default('READY_1_YEAR'), // READY_NOW, READY_1_YEAR, READY_2_YEARS, DEVELOPMENT_REQUIRED, LONG_TERM
  readinessTargetDate: date('readiness_target_date'),
  strengths: text('strengths'),
  competencyGaps: text('competency_gaps'),
  developmentPlan: text('development_plan'),
  idpId: uuid('idp_id').references(() => individualDevelopmentPlans.id, { onDelete: 'set null' }),
  riskLevel: varchar('risk_level', { length: 20 }).notNull().default('LOW'), // LOW, MEDIUM, HIGH (flight risk)
  emergencySuccessor: boolean('emergency_successor').notNull().default(false),
  status: varchar('status', { length: 20 }).notNull().default('ACTIVE'), // ACTIVE, NOMINATED, PROMOTED, TRANSFERRED, WITHDRAWN
  hrRemarks: text('hr_remarks'),
  assessedBy: uuid('assessed_by').references(() => users.id),
  assessedAt: timestamp('assessed_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('uq_crit_pos_candidate').on(t.criticalPositionId, t.candidateEmployeeId),
]);

// 5. Movement Module Settings
export const movementSettings = pgTable('movement_settings', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  requireHodApproval: boolean('require_hod_approval').notNull().default(true),
  requireHrApproval: boolean('require_hr_approval').notNull().default(true),
  requireManagementApprovalForPromotions: boolean('require_mgmt_approval_promotions').notNull().default(true),
  allowSelfRequest: boolean('allow_self_request').notNull().default(false),
  maxTemporaryAssignmentMonths: integer('max_temporary_assignment_months').notNull().default(6),
  autoExpireTemporaryAssignments: boolean('auto_expire_temp_assignments').notNull().default(true),
  defaultHandoverDays: integer('default_handover_days').notNull().default(14),
  notificationEmails: text('notification_emails'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  updatedBy: uuid('updated_by').references(() => users.id),
}, (t) => [
  uniqueIndex('uq_movement_settings_company').on(t.companyId),
]);

// 6. Central In-App Notifications
export const notifications = pgTable('notifications', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').references(() => companies.id, { onDelete: 'cascade' }),
  userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').references(() => employees.id, { onDelete: 'cascade' }),
  title: varchar('title', { length: 200 }).notNull(),
  message: text('message').notNull(),
  type: varchar('type', { length: 50 }).notNull().default('INFO'), // INFO, APPROVAL_REQUIRED, APPROVED, REJECTED, EFFECTIVE_DATE, ALERT
  category: varchar('category', { length: 50 }).default('GENERAL'),
  priority: varchar('priority', { length: 20 }).default('MEDIUM'),
  sourceModule: varchar('source_module', { length: 50 }).default('SYSTEM'),
  actionUrl: varchar('action_url', { length: 255 }),
  isRead: boolean('is_read').notNull().default(false),
  eventId: uuid('event_id'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

// 7. Central Notification Events (Outbox & Idempotent Event Log)
export const notificationEvents = pgTable('notification_events', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').references(() => companies.id, { onDelete: 'set null' }),
  eventType: varchar('event_type', { length: 100 }).notNull(),
  sourceModule: varchar('source_module', { length: 50 }).notNull(),
  sourceTransactionRef: varchar('source_transaction_ref', { length: 100 }),
  employeeId: uuid('employee_id').references(() => employees.id, { onDelete: 'set null' }),
  recipientType: varchar('recipient_type', { length: 50 }).notNull().default('EMPLOYEE'),
  recipientTarget: text('recipient_target'),
  category: varchar('category', { length: 50 }).notNull().default('GENERAL'),
  priority: varchar('priority', { length: 20 }).notNull().default('MEDIUM'),
  preferredLanguage: varchar('preferred_language', { length: 10 }).notNull().default('EN'),
  templateCode: varchar('template_code', { length: 100 }),
  payloadJson: text('payload_json'),
  requiredChannels: text('required_channels').notNull().default('IN_APP,EMAIL'),
  status: varchar('status', { length: 30 }).notNull().default('PENDING'),
  errorMessage: text('error_message'),
  idempotencyKey: varchar('idempotency_key', { length: 200 }).unique(),
  scheduledAt: timestamp('scheduled_at', { withTimezone: true }).notNull().defaultNow(),
  processedAt: timestamp('processed_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

// 8. Bilingual Notification Templates (EN / UR)
export const notificationTemplates = pgTable('notification_templates', {
  id: uuid('id').primaryKey().defaultRandom(),
  templateCode: varchar('template_code', { length: 100 }).notNull(),
  templateName: varchar('template_name', { length: 200 }).notNull(),
  category: varchar('category', { length: 50 }).notNull().default('GENERAL'),
  sourceModule: varchar('source_module', { length: 50 }).notNull().default('SYSTEM'),
  eventType: varchar('event_type', { length: 100 }).notNull(),
  channel: varchar('channel', { length: 30 }).notNull().default('ALL'),
  language: varchar('language', { length: 10 }).notNull().default('EN'),
  subject: text('subject'),
  body: text('body').notNull(),
  availableVariablesJson: text('available_variables_json'),
  version: integer('version').notNull().default(1),
  isActive: boolean('is_active').notNull().default(true),
  isMandatory: boolean('is_mandatory').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// 9. Email Configuration (SMTP & Delivery Providers)
export const notificationEmailConfigs = pgTable('notification_email_configs', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').references(() => companies.id, { onDelete: 'set null' }),
  providerType: varchar('provider_type', { length: 50 }).notNull().default('SMTP'),
  smtpHost: varchar('smtp_host', { length: 200 }),
  smtpPort: integer('smtp_port').default(587),
  smtpSecure: boolean('smtp_secure').default(false),
  smtpUsername: varchar('smtp_username', { length: 200 }),
  smtpPassword: text('smtp_password'),
  senderEmail: varchar('sender_email', { length: 200 }).notNull().default('noreply@indushrms.com'),
  senderName: varchar('sender_name', { length: 200 }).notNull().default('Indus HRMS Notifications'),
  replyToEmail: varchar('reply_to_email', { length: 200 }),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// 10. Employee & User Notification Preferences
export const notificationPreferences = pgTable('notification_preferences', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').references(() => employees.id, { onDelete: 'cascade' }),
  preferredLanguage: varchar('preferred_language', { length: 10 }).notNull().default('EN'),
  emailEnabled: boolean('email_enabled').notNull().default(true),
  inAppEnabled: boolean('in_app_enabled').notNull().default(true),
  optionalBirthdayEnabled: boolean('optional_birthday_enabled').notNull().default(true),
  optionalAnniversaryEnabled: boolean('optional_anniversary_enabled').notNull().default(true),
  optionalAnnouncementsEnabled: boolean('optional_announcements_enabled').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// 11. Multi-Channel Delivery Logs & Retries
export const notificationDeliveryLogs = pgTable('notification_delivery_logs', {
  id: uuid('id').primaryKey().defaultRandom(),
  eventId: uuid('event_id').references(() => notificationEvents.id, { onDelete: 'cascade' }),
  notificationId: uuid('notification_id').references(() => notifications.id, { onDelete: 'set null' }),
  channel: varchar('channel', { length: 30 }).notNull(),
  recipient: text('recipient').notNull(),
  status: varchar('status', { length: 30 }).notNull().default('QUEUED'),
  attemptCount: integer('attempt_count').notNull().default(1),
  maxAttempts: integer('max_attempts').notNull().default(3),
  providerMessageId: text('provider_message_id'),
  errorMessage: text('error_message'),
  sentAt: timestamp('sent_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

// 12. Central Announcements & Official Notices
export const announcements = pgTable('announcements', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').references(() => companies.id, { onDelete: 'cascade' }),
  title: varchar('title', { length: 255 }).notNull(),
  category: varchar('category', { length: 100 }).notNull().default('GENERAL'), // PUBLIC_HOLIDAYS, ATTENDANCE_HOURS, HR_POLICIES, FACILITY_CLOSURE, TRAINING_MEETINGS, SAFETY_EMERGENCY, COMPANY_EVENTS, GENERAL
  description: text('description').notNull(),
  descriptionUrdu: text('description_urdu'),
  language: varchar('language', { length: 20 }).notNull().default('EN'), // EN, UR, BOTH
  priority: varchar('priority', { length: 20 }).notNull().default('NORMAL'), // NORMAL, IMPORTANT, URGENT
  status: varchar('status', { length: 30 }).notNull().default('DRAFT'), // DRAFT, SCHEDULED, PUBLISHED, ARCHIVED
  targetType: varchar('target_type', { length: 50 }).notNull().default('ALL'), // ALL, MANAGEMENT, CUSTOM
  targetCompanies: text('target_companies'), // JSON array of company UUIDs
  targetLocations: text('target_locations'), // JSON array of location UUIDs
  targetDepartments: text('target_departments'), // JSON array of department UUIDs
  targetDesignations: text('target_designations'), // JSON array of designation UUIDs
  targetEmployeeIds: text('target_employee_ids'), // JSON array of specific employee UUIDs
  attachmentUrl: text('attachment_url'),
  attachmentName: varchar('attachment_name', { length: 255 }),
  attachmentSize: integer('attachment_size'),
  attachmentType: varchar('attachment_type', { length: 100 }),
  acknowledgementRequired: boolean('acknowledgement_required').notNull().default(false),
  publishedAt: timestamp('published_at', { withTimezone: true }),
  scheduledAt: timestamp('scheduled_at', { withTimezone: true }),
  expiresAt: timestamp('expires_at', { withTimezone: true }),
  version: integer('version').notNull().default(1),
  createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
  updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
  publishedBy: uuid('published_by').references(() => users.id, { onDelete: 'set null' }),
  archivedBy: uuid('archived_by').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('idx_announcements_company').on(t.companyId),
  index('idx_announcements_status').on(t.status),
  index('idx_announcements_published_at').on(t.publishedAt),
  index('idx_announcements_priority').on(t.priority),
]);

// 13. Announcement Recipient & Acknowledgement Tracking
export const announcementRecipients = pgTable('announcement_recipients', {
  id: uuid('id').primaryKey().defaultRandom(),
  announcementId: uuid('announcement_id').notNull().references(() => announcements.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
  isRead: boolean('is_read').notNull().default(false),
  readAt: timestamp('read_at', { withTimezone: true }),
  isAcknowledged: boolean('is_acknowledged').notNull().default(false),
  acknowledgedAt: timestamp('acknowledged_at', { withTimezone: true }),
  acknowledgementNotes: text('acknowledgement_notes'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('uq_announcement_recipient').on(t.announcementId, t.employeeId),
  index('idx_announcement_recipients_emp').on(t.employeeId),
  index('idx_announcement_recipients_user').on(t.userId),
  index('idx_announcement_recipients_read').on(t.isRead),
  index('idx_announcement_recipients_ack').on(t.isAcknowledged),
]);

// 14. Announcement Material Revision History
export const announcementRevisions = pgTable('announcement_revisions', {
  id: uuid('id').primaryKey().defaultRandom(),
  announcementId: uuid('announcement_id').notNull().references(() => announcements.id, { onDelete: 'cascade' }),
  version: integer('version').notNull(),
  title: varchar('title', { length: 255 }).notNull(),
  description: text('description').notNull(),
  changeSummary: text('change_summary'),
  changedBy: uuid('changed_by').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('idx_announcement_revisions_announcement').on(t.announcementId),
]);

// 15. Central Polls & Voting System
export const polls = pgTable('polls', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').references(() => companies.id, { onDelete: 'cascade' }),
  title: varchar('title', { length: 255 }).notNull(),
  description: text('description').notNull(),
  category: varchar('category', { length: 100 }).notNull().default('GENERAL'),
  status: varchar('status', { length: 30 }).notNull().default('DRAFT'), // DRAFT, SCHEDULED, ACTIVE, CLOSED, CANCELLED
  startDate: timestamp('start_date', { withTimezone: true }).notNull(),
  closingDate: timestamp('closing_date', { withTimezone: true }).notNull(),
  allowMultiple: boolean('allow_multiple').notNull().default(false),
  isAnonymous: boolean('is_anonymous').notNull().default(true),
  showResultsToEmployees: boolean('show_results_to_employees').notNull().default(true),
  allowComments: boolean('allow_comments').notNull().default(false),
  targetType: varchar('target_type', { length: 50 }).notNull().default('ALL'), // ALL, MANAGEMENT, CUSTOM
  targetCompanies: text('target_companies'), // JSON array of company UUIDs
  targetLocations: text('target_locations'), // JSON array of location UUIDs
  targetDepartments: text('target_departments'), // JSON array of department UUIDs
  targetDesignations: text('target_designations'), // JSON array of designation UUIDs
  targetEmployeeIds: text('target_employee_ids'), // JSON array of employee UUIDs
  totalEligibleCount: integer('total_eligible_count').notNull().default(0),
  totalVotesCount: integer('total_votes_count').notNull().default(0),
  createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
  publishedBy: uuid('published_by').references(() => users.id, { onDelete: 'set null' }),
  publishedAt: timestamp('published_at', { withTimezone: true }),
  closedBy: uuid('closed_by').references(() => users.id, { onDelete: 'set null' }),
  closedAt: timestamp('closed_at', { withTimezone: true }),
  cancelledBy: uuid('cancelled_by').references(() => users.id, { onDelete: 'set null' }),
  cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
  cancellationReason: text('cancellation_reason'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('idx_polls_company').on(t.companyId),
  index('idx_polls_status').on(t.status),
  index('idx_polls_start_date').on(t.startDate),
  index('idx_polls_closing_date').on(t.closingDate),
  index('idx_polls_category').on(t.category),
]);

export const pollOptions = pgTable('poll_options', {
  id: uuid('id').primaryKey().defaultRandom(),
  pollId: uuid('poll_id').notNull().references(() => polls.id, { onDelete: 'cascade' }),
  optionText: varchar('option_text', { length: 500 }).notNull(),
  displayOrder: integer('display_order').notNull().default(0),
  voteCount: integer('vote_count').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('idx_poll_options_poll').on(t.pollId),
]);

export const pollRecipients = pgTable('poll_recipients', {
  id: uuid('id').primaryKey().defaultRandom(),
  pollId: uuid('poll_id').notNull().references(() => polls.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
  hasVoted: boolean('has_voted').notNull().default(false),
  votedAt: timestamp('voted_at', { withTimezone: true }),
  notifiedAt: timestamp('notified_at', { withTimezone: true }),
  reminderSentAt: timestamp('reminder_sent_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('uq_poll_recipients').on(t.pollId, t.employeeId),
  index('idx_poll_recipients_poll').on(t.pollId),
  index('idx_poll_recipients_emp').on(t.employeeId),
  index('idx_poll_recipients_voted').on(t.hasVoted),
]);

export const pollVotes = pgTable('poll_votes', {
  id: uuid('id').primaryKey().defaultRandom(),
  pollId: uuid('poll_id').notNull().references(() => polls.id, { onDelete: 'cascade' }),
  optionId: uuid('option_id').notNull().references(() => pollOptions.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').references(() => employees.id, { onDelete: 'set null' }),
  userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
  ipAddress: varchar('ip_address', { length: 100 }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('idx_poll_votes_poll').on(t.pollId),
  index('idx_poll_votes_option').on(t.optionId),
  index('idx_poll_votes_emp').on(t.employeeId),
]);

export const pollComments = pgTable('poll_comments', {
  id: uuid('id').primaryKey().defaultRandom(),
  pollId: uuid('poll_id').notNull().references(() => polls.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').references(() => employees.id, { onDelete: 'set null' }),
  userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
  commentText: text('comment_text').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('idx_poll_comments_poll').on(t.pollId),
]);

// 16. Central Employee Surveys & Feedback System
export const surveys = pgTable('surveys', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').references(() => companies.id, { onDelete: 'cascade' }),
  title: varchar('title', { length: 255 }).notNull(),
  description: text('description').notNull(),
  category: varchar('category', { length: 100 }).notNull().default('GENERAL_FEEDBACK'),
  instructions: text('instructions'),
  status: varchar('status', { length: 30 }).notNull().default('DRAFT'), // DRAFT, SCHEDULED, ACTIVE, CLOSED, ARCHIVED
  startDate: timestamp('start_date', { withTimezone: true }).notNull(),
  closingDate: timestamp('closing_date', { withTimezone: true }).notNull(),
  isAnonymous: boolean('is_anonymous').notNull().default(true),
  allowMultipleSubmissions: boolean('allow_multiple_submissions').notNull().default(false),
  allowEditingBeforeClosing: boolean('allow_editing_before_closing').notNull().default(false),
  showResultsToParticipants: boolean('show_results_to_participants').notNull().default(true),
  isMandatory: boolean('is_mandatory').notNull().default(false),
  estimatedMinutes: integer('estimated_minutes').default(5),
  targetType: varchar('target_type', { length: 50 }).notNull().default('ALL'), // ALL, MANAGEMENT, CUSTOM
  targetCompanies: text('target_companies'), // JSON array of company UUIDs
  targetLocations: text('target_locations'), // JSON array of location UUIDs
  targetDepartments: text('target_departments'), // JSON array of department UUIDs
  targetDesignations: text('target_designations'), // JSON array of designation UUIDs
  targetEmployeeIds: text('target_employee_ids'), // JSON array of employee UUIDs
  totalEligibleCount: integer('total_eligible_count').notNull().default(0),
  totalResponsesCount: integer('total_responses_count').notNull().default(0),
  createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
  publishedBy: uuid('published_by').references(() => users.id, { onDelete: 'set null' }),
  publishedAt: timestamp('published_at', { withTimezone: true }),
  closedBy: uuid('closed_by').references(() => users.id, { onDelete: 'set null' }),
  closedAt: timestamp('closed_at', { withTimezone: true }),
  archivedBy: uuid('archived_by').references(() => users.id, { onDelete: 'set null' }),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('idx_surveys_company').on(t.companyId),
  index('idx_surveys_status').on(t.status),
  index('idx_surveys_start_date').on(t.startDate),
  index('idx_surveys_closing_date').on(t.closingDate),
  index('idx_surveys_category').on(t.category),
]);

export const surveyQuestions = pgTable('survey_questions', {
  id: uuid('id').primaryKey().defaultRandom(),
  surveyId: uuid('survey_id').notNull().references(() => surveys.id, { onDelete: 'cascade' }),
  questionText: text('question_text').notNull(),
  questionType: varchar('question_type', { length: 50 }).notNull(), // SINGLE_CHOICE, MULTIPLE_CHOICE, RATING_SCALE, YES_NO, AGREEMENT_SCALE, TEXT_RESPONSE, SHORT_ANSWER
  description: text('description'),
  isRequired: boolean('is_required').notNull().default(true),
  displayOrder: integer('display_order').notNull().default(0),
  config: jsonb('config'), // e.g. { minRating: 1, maxRating: 5 }
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('idx_survey_questions_survey').on(t.surveyId),
  index('idx_survey_questions_order').on(t.surveyId, t.displayOrder),
]);

export const surveyQuestionOptions = pgTable('survey_question_options', {
  id: uuid('id').primaryKey().defaultRandom(),
  questionId: uuid('question_id').notNull().references(() => surveyQuestions.id, { onDelete: 'cascade' }),
  surveyId: uuid('survey_id').notNull().references(() => surveys.id, { onDelete: 'cascade' }),
  optionText: varchar('option_text', { length: 500 }).notNull(),
  displayOrder: integer('display_order').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('idx_survey_q_options_question').on(t.questionId),
  index('idx_survey_q_options_survey').on(t.surveyId),
]);

export const surveyRecipients = pgTable('survey_recipients', {
  id: uuid('id').primaryKey().defaultRandom(),
  surveyId: uuid('survey_id').notNull().references(() => surveys.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
  status: varchar('status', { length: 30 }).notNull().default('PENDING'), // PENDING, IN_PROGRESS, COMPLETED
  startedAt: timestamp('started_at', { withTimezone: true }),
  completedAt: timestamp('completed_at', { withTimezone: true }),
  draftAnswers: jsonb('draft_answers'),
  notifiedAt: timestamp('notified_at', { withTimezone: true }),
  reminderSentAt: timestamp('reminder_sent_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('uq_survey_recipients').on(t.surveyId, t.employeeId),
  index('idx_survey_recipients_survey').on(t.surveyId),
  index('idx_survey_recipients_emp').on(t.employeeId),
  index('idx_survey_recipients_status').on(t.status),
]);

export const surveyResponses = pgTable('survey_responses', {
  id: uuid('id').primaryKey().defaultRandom(),
  surveyId: uuid('survey_id').notNull().references(() => surveys.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').references(() => employees.id, { onDelete: 'set null' }), // NULL if anonymous!
  userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }), // NULL if anonymous!
  ipAddress: varchar('ip_address', { length: 100 }), // NULL if anonymous!
  submittedAt: timestamp('submitted_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('idx_survey_responses_survey').on(t.surveyId),
  index('idx_survey_responses_emp').on(t.employeeId),
]);

export const surveyAnswers = pgTable('survey_answers', {
  id: uuid('id').primaryKey().defaultRandom(),
  responseId: uuid('response_id').notNull().references(() => surveyResponses.id, { onDelete: 'cascade' }),
  surveyId: uuid('survey_id').notNull().references(() => surveys.id, { onDelete: 'cascade' }),
  questionId: uuid('question_id').notNull().references(() => surveyQuestions.id, { onDelete: 'cascade' }),
  selectedOptionIds: jsonb('selected_option_ids'),
  numericRating: integer('numeric_rating'),
  textAnswer: text('text_answer'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('idx_survey_answers_response').on(t.responseId),
  index('idx_survey_answers_survey').on(t.surveyId),
  index('idx_survey_answers_question').on(t.questionId),
]);

// 17. Central Suggestion Box & Continuous Improvement Hub
export const suggestions = pgTable('suggestions', {
  id: uuid('id').primaryKey().defaultRandom(),
  refNumber: varchar('ref_number', { length: 50 }).notNull().unique(), // SUG-2026-0001
  trackingToken: varchar('tracking_token', { length: 100 }).notNull(),
  companyId: uuid('company_id').references(() => companies.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').references(() => employees.id, { onDelete: 'set null' }), // NULL if anonymous
  isAnonymous: boolean('is_anonymous').notNull().default(false),
  title: varchar('title', { length: 255 }).notNull(),
  category: varchar('category', { length: 100 }).notNull().default('GENERAL_SUGGESTIONS'),
  description: text('description').notNull(),
  problemIdentified: text('problem_identified'),
  proposedSolution: text('proposed_solution'),
  expectedBenefits: text('expected_benefits'),
  targetDepartmentId: uuid('target_department_id').references(() => departments.id, { onDelete: 'set null' }),
  priority: varchar('priority', { length: 20 }).notNull().default('MEDIUM'), // LOW, MEDIUM, HIGH, URGENT
  status: varchar('status', { length: 50 }).notNull().default('SUBMITTED'), // SUBMITTED, ACKNOWLEDGED, UNDER_REVIEW, EVALUATION, APPROVED, REJECTED, ON_HOLD, IN_PROGRESS, IMPLEMENTED, CLOSED
  assignedToDepartmentId: uuid('assigned_to_department_id').references(() => departments.id, { onDelete: 'set null' }),
  assignedToUserId: uuid('assigned_to_user_id').references(() => users.id, { onDelete: 'set null' }),
  assignedDate: timestamp('assigned_date', { withTimezone: true }),
  targetImplementationDate: date('target_implementation_date'),
  actualImplementationDate: date('actual_implementation_date'),
  implementationStatus: varchar('implementation_status', { length: 50 }).default('NOT_STARTED'), // NOT_STARTED, IN_PROGRESS, COMPLETED, DELAYED
  implementationNotes: text('implementation_notes'),
  attachmentsJson: jsonb('attachments_json'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('idx_suggestions_ref').on(t.refNumber),
  index('idx_suggestions_company').on(t.companyId),
  index('idx_suggestions_employee').on(t.employeeId),
  index('idx_suggestions_status').on(t.status),
  index('idx_suggestions_category').on(t.category),
  index('idx_suggestions_anonymous').on(t.isAnonymous),
  index('idx_suggestions_created').on(t.createdAt),
]);

export const suggestionEvaluations = pgTable('suggestion_evaluations', {
  id: uuid('id').primaryKey().defaultRandom(),
  suggestionId: uuid('suggestion_id').notNull().references(() => suggestions.id, { onDelete: 'cascade' }),
  evaluatorUserId: uuid('evaluator_user_id').references(() => users.id, { onDelete: 'set null' }),
  feasibility: varchar('feasibility', { length: 50 }).notNull(), // FEASIBLE, FEASIBLE_WITH_MODIFICATIONS, NOT_FEASIBLE, FURTHER_INFO_REQUIRED
  estimatedImplementationCost: numeric('estimated_implementation_cost', { precision: 14, scale: 2 }),
  expectedCostSavings: numeric('expected_cost_savings', { precision: 14, scale: 2 }),
  expectedProductivityImprovement: text('expected_productivity_improvement'),
  expectedQualityImprovement: text('expected_quality_improvement'),
  safetyWelfareImpact: text('safety_welfare_impact'),
  implementationComplexity: varchar('implementation_complexity', { length: 30 }), // LOW, MEDIUM, HIGH
  evaluationComments: text('evaluation_comments').notNull(),
  finalRecommendation: varchar('final_recommendation', { length: 50 }).notNull(), // APPROVE, REJECT, HOLD, MODIFY
  evaluatedAt: timestamp('evaluated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('idx_sug_eval_suggestion').on(t.suggestionId),
  index('idx_sug_eval_user').on(t.evaluatorUserId),
]);

export const suggestionStatusHistory = pgTable('suggestion_status_history', {
  id: uuid('id').primaryKey().defaultRandom(),
  suggestionId: uuid('suggestion_id').notNull().references(() => suggestions.id, { onDelete: 'cascade' }),
  action: varchar('action', { length: 100 }).notNull(),
  previousStatus: varchar('previous_status', { length: 50 }),
  newStatus: varchar('new_status', { length: 50 }).notNull(),
  changedByUserId: uuid('changed_by_user_id').references(() => users.id, { onDelete: 'set null' }),
  notes: text('notes'),
  changedAt: timestamp('changed_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('idx_sug_hist_suggestion').on(t.suggestionId),
  index('idx_sug_hist_date').on(t.changedAt),
]);

export const suggestionCommunications = pgTable('suggestion_communications', {
  id: uuid('id').primaryKey().defaultRandom(),
  suggestionId: uuid('suggestion_id').notNull().references(() => suggestions.id, { onDelete: 'cascade' }),
  senderType: varchar('sender_type', { length: 20 }).notNull().default('HR'), // HR, EMPLOYEE
  senderUserId: uuid('sender_user_id').references(() => users.id, { onDelete: 'set null' }),
  isInternalNote: boolean('is_internal_note').notNull().default(false), // true = HR internal only, false = visible to employee
  messageText: text('message_text').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('idx_sug_comm_suggestion').on(t.suggestionId),
  index('idx_sug_comm_internal').on(t.isInternalNote),
]);

export const suggestionRewards = pgTable('suggestion_rewards', {
  id: uuid('id').primaryKey().defaultRandom(),
  suggestionId: uuid('suggestion_id').notNull().references(() => suggestions.id, { onDelete: 'cascade' }),
  rewardType: varchar('reward_type', { length: 50 }).notNull().default('RECOGNITION_AWARD'), // CERTIFICATE, CASH_BONUS, GIFT, RECOGNITION_AWARD, OTHER
  rewardAmount: numeric('reward_amount', { precision: 14, scale: 2 }),
  recognitionDate: date('recognition_date').notNull().default(sql`CURRENT_DATE`),
  approvedByUserId: uuid('approved_by_user_id').references(() => users.id, { onDelete: 'set null' }),
  remarks: text('remarks'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('idx_sug_rewards_suggestion').on(t.suggestionId),
]);

// 18. Central Events & Invitations System
export const events = pgTable('events', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').references(() => companies.id, { onDelete: 'set null' }),
  title: varchar('title', { length: 255 }).notNull(),
  category: varchar('category', { length: 100 }).notNull().default('COMPANY_MEETING'),
  description: text('description').notNull(),
  objectives: text('objectives'),
  eventDate: date('event_date').notNull(),
  startTime: varchar('start_time', { length: 10 }).notNull(),
  endTime: varchar('end_time', { length: 10 }).notNull(),
  eventType: varchar('event_type', { length: 30 }).notNull().default('PHYSICAL'), // PHYSICAL, ONLINE, HYBRID
  venue: varchar('venue', { length: 255 }),
  meetingPlatform: varchar('meeting_platform', { length: 100 }),
  meetingLink: text('meeting_link'),
  organizerDepartmentId: uuid('organizer_department_id').references(() => departments.id, { onDelete: 'set null' }),
  contactPersonName: varchar('contact_person_name', { length: 255 }).notNull(),
  contactDetails: varchar('contact_details', { length: 255 }).notNull(),
  targetType: varchar('target_type', { length: 50 }).notNull().default('ALL'), // ALL, CUSTOM, MANAGEMENT
  targetCompanies: jsonb('target_companies'),
  targetLocations: jsonb('target_locations'),
  targetDepartments: jsonb('target_departments'),
  targetSections: jsonb('target_sections'),
  targetDesignations: jsonb('target_designations'),
  targetEmployeeIds: jsonb('target_employee_ids'),
  isRegistrationRequired: boolean('is_registration_required').notNull().default(false),
  registrationDeadline: timestamp('registration_deadline', { withTimezone: true }),
  maxCapacity: integer('max_capacity'),
  allowGuestParticipation: boolean('allow_guest_participation').notNull().default(false),
  maxGuestsPerEmployee: integer('max_guests_per_employee').notNull().default(0),
  attachments: jsonb('attachments'),
  bannerUrl: text('banner_url'),
  status: varchar('status', { length: 30 }).notNull().default('DRAFT'), // DRAFT, SCHEDULED, PUBLISHED, ACTIVE, COMPLETED, CANCELLED
  cancellationReason: text('cancellation_reason'),
  feedbackEnabled: boolean('feedback_enabled').notNull().default(false),
  totalInvitedCount: integer('total_invited_count').notNull().default(0),
  totalAcceptedCount: integer('total_accepted_count').notNull().default(0),
  totalDeclinedCount: integer('total_declined_count').notNull().default(0),
  totalRegisteredCount: integer('total_registered_count').notNull().default(0),
  totalAttendedCount: integer('total_attended_count').notNull().default(0),
  publishedAt: timestamp('published_at', { withTimezone: true }),
  cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
  completedAt: timestamp('completed_at', { withTimezone: true }),
  createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('idx_events_company').on(t.companyId),
  index('idx_events_date').on(t.eventDate),
  index('idx_events_status').on(t.status),
  index('idx_events_category').on(t.category),
  index('idx_events_type').on(t.eventType),
]);

export const eventInvitations = pgTable('event_invitations', {
  id: uuid('id').primaryKey().defaultRandom(),
  eventId: uuid('event_id').notNull().references(() => events.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
  invitationStatus: varchar('invitation_status', { length: 30 }).notNull().default('INVITED'), // INVITED, NOTIFIED
  rsvpStatus: varchar('rsvp_status', { length: 30 }).notNull().default('PENDING'), // PENDING, ACCEPTED, DECLINED, MAYBE
  rsvpAt: timestamp('rsvp_at', { withTimezone: true }),
  rsvpNotes: text('rsvp_notes'),
  notifiedAt: timestamp('notified_at', { withTimezone: true }),
  reminderSentAt: timestamp('reminder_sent_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('uq_event_invitation').on(t.eventId, t.employeeId),
  index('idx_event_invitations_event').on(t.eventId),
  index('idx_event_invitations_employee').on(t.employeeId),
  index('idx_event_invitations_rsvp').on(t.rsvpStatus),
]);

export const eventRegistrations = pgTable('event_registrations', {
  id: uuid('id').primaryKey().defaultRandom(),
  eventId: uuid('event_id').notNull().references(() => events.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
  registrationStatus: varchar('registration_status', { length: 30 }).notNull().default('CONFIRMED'), // CONFIRMED, WAITLISTED, CANCELLED
  ticketCode: varchar('ticket_code', { length: 50 }).notNull().unique(), // EVT-REG-XXXXXX
  guestCount: integer('guest_count').notNull().default(0),
  specialRequirements: text('special_requirements'),
  registeredAt: timestamp('registered_at', { withTimezone: true }).notNull().defaultNow(),
  cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
  cancellationReason: text('cancellation_reason'),
}, (t) => [
  uniqueIndex('uq_event_registration').on(t.eventId, t.employeeId),
  index('idx_event_registrations_event').on(t.eventId),
  index('idx_event_registrations_employee').on(t.employeeId),
  index('idx_event_registrations_status').on(t.registrationStatus),
  index('idx_event_registrations_ticket').on(t.ticketCode),
]);

export const eventAttendance = pgTable('event_attendance', {
  id: uuid('id').primaryKey().defaultRandom(),
  eventId: uuid('event_id').notNull().references(() => events.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  attendanceStatus: varchar('attendance_status', { length: 30 }).notNull().default('PRESENT'), // PRESENT, ABSENT, EXCUSED
  checkInMethod: varchar('check_in_method', { length: 30 }).notNull().default('MANUAL'), // MANUAL, QR_CODE, BULK_UPLOAD
  checkInTime: timestamp('check_in_time', { withTimezone: true }).notNull().defaultNow(),
  markedByUserId: uuid('marked_by_user_id').references(() => users.id, { onDelete: 'set null' }),
  notes: text('notes'),
}, (t) => [
  uniqueIndex('uq_event_attendance').on(t.eventId, t.employeeId),
  index('idx_event_attendance_event').on(t.eventId),
  index('idx_event_attendance_employee').on(t.employeeId),
  index('idx_event_attendance_status').on(t.attendanceStatus),
]);

export const eventFeedback = pgTable('event_feedback', {
  id: uuid('id').primaryKey().defaultRandom(),
  eventId: uuid('event_id').notNull().references(() => events.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').references(() => employees.id, { onDelete: 'set null' }),
  isAnonymous: boolean('is_anonymous').notNull().default(true),
  overallRating: integer('overall_rating').notNull(),
  organizationRating: integer('organization_rating').notNull(),
  venueRating: integer('venue_rating').notNull(),
  contentRating: integer('content_rating').notNull(),
  suggestions: text('suggestions'),
  comments: text('comments'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('idx_event_feedback_event').on(t.eventId),
  index('idx_event_feedback_employee').on(t.employeeId),
]);

// ==========================================
// PHASE 10: RELATIONS
// ==========================================

export const employeeMovementRequestsRelations = relations(employeeMovementRequests, ({ one, many }) => ({
  company: one(companies, { fields: [employeeMovementRequests.companyId], references: [companies.id] }),
  employee: one(employees, { fields: [employeeMovementRequests.employeeId], references: [employees.id] }),
  currentDepartment: one(departments, { fields: [employeeMovementRequests.currentDepartmentId], references: [departments.id] }),
  proposedDepartment: one(departments, { fields: [employeeMovementRequests.proposedDepartmentId], references: [departments.id] }),
  currentLocation: one(locations, { fields: [employeeMovementRequests.currentLocationId], references: [locations.id] }),
  proposedLocation: one(locations, { fields: [employeeMovementRequests.proposedLocationId], references: [locations.id] }),
  currentPosition: one(jobPositions, { fields: [employeeMovementRequests.currentPositionId], references: [jobPositions.id] }),
  proposedPosition: one(jobPositions, { fields: [employeeMovementRequests.proposedPositionId], references: [jobPositions.id] }),
  currentDesignation: one(designations, { fields: [employeeMovementRequests.currentDesignationId], references: [designations.id] }),
  proposedDesignation: one(designations, { fields: [employeeMovementRequests.proposedDesignationId], references: [designations.id] }),
  currentGrade: one(grades, { fields: [employeeMovementRequests.currentGradeId], references: [grades.id] }),
  proposedGrade: one(grades, { fields: [employeeMovementRequests.proposedGradeId], references: [grades.id] }),
  currentReportingManager: one(employees, { fields: [employeeMovementRequests.currentReportingToEmployeeId], references: [employees.id] }),
  proposedReportingManager: one(employees, { fields: [employeeMovementRequests.proposedReportingToEmployeeId], references: [employees.id] }),
  approvals: many(employeeMovementApprovals),
}));

export const employeeMovementApprovalsRelations = relations(employeeMovementApprovals, ({ one }) => ({
  request: one(employeeMovementRequests, { fields: [employeeMovementApprovals.movementRequestId], references: [employeeMovementRequests.id] }),
  approver: one(users, { fields: [employeeMovementApprovals.approverId], references: [users.id] }),
}));

export const successionCriticalPositionsRelations = relations(successionCriticalPositions, ({ one, many }) => ({
  company: one(companies, { fields: [successionCriticalPositions.companyId], references: [companies.id] }),
  position: one(jobPositions, { fields: [successionCriticalPositions.positionId], references: [jobPositions.id] }),
  department: one(departments, { fields: [successionCriticalPositions.departmentId], references: [departments.id] }),
  location: one(locations, { fields: [successionCriticalPositions.locationId], references: [locations.id] }),
  candidates: many(successionCandidates),
}));

export const successionCandidatesRelations = relations(successionCandidates, ({ one }) => ({
  criticalPosition: one(successionCriticalPositions, { fields: [successionCandidates.criticalPositionId], references: [successionCriticalPositions.id] }),
  candidateEmployee: one(employees, { fields: [successionCandidates.candidateEmployeeId], references: [employees.id] }),
  idp: one(individualDevelopmentPlans, { fields: [successionCandidates.idpId], references: [individualDevelopmentPlans.id] }),
}));

// ============================================================================
// PHASE 11: EMPLOYEE ASSETS & COMPANY PROPERTY
// ============================================================================

// 1. Asset Categories
export const assetCategories = pgTable('asset_categories', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  categoryCode: varchar('category_code', { length: 50 }).notNull(),
  categoryName: varchar('category_name', { length: 100 }).notNull(),
  description: text('description'),
  parentCategoryId: uuid('parent_category_id').references((): any => assetCategories.id, { onDelete: 'set null' }),
  assetType: varchar('asset_type', { length: 50 }).notNull().default('SERIALIZED'), // SERIALIZED, NON_SERIALIZED_QUANTITY
  requiresSerialNumber: boolean('requires_serial_number').notNull().default(true),
  requiresRegistrationNumber: boolean('requires_registration_number').notNull().default(false),
  requiresEmployeeAssignment: boolean('requires_employee_assignment').notNull().default(true),
  requiresReturn: boolean('requires_return').notNull().default(true),
  requiresClearance: boolean('requires_clearance').notNull().default(true),
  depreciationApplicable: boolean('depreciation_applicable').notNull().default(false),
  maintenanceApplicable: boolean('maintenance_applicable').notNull().default(false),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
}, (t) => [
  uniqueIndex('uq_company_asset_cat_code').on(t.companyId, t.categoryCode),
]);

// 2. Asset Master
export const assets = pgTable('assets', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  assetCode: varchar('asset_code', { length: 50 }).notNull(), // AST-000001
  categoryId: uuid('category_id').notNull().references(() => assetCategories.id, { onDelete: 'restrict' }),
  assetName: varchar('asset_name', { length: 150 }).notNull(),
  description: text('description'),
  manufacturer: varchar('manufacturer', { length: 100 }),
  brand: varchar('brand', { length: 100 }),
  model: varchar('model', { length: 100 }),
  serialNumber: varchar('serial_number', { length: 100 }),
  identificationNumber: varchar('identification_number', { length: 100 }), // Barcode, QR, IMEI, Vehicle Reg No, SIM No, etc.
  deviceType: varchar('device_type', { length: 50 }), // LAPTOP, DESKTOP, MOBILE, VEHICLE, FUEL_CARD, UNIFORM, PPE, TOOL, OTHER
  specifications: jsonb('specifications'), // CPU, RAM, Storage, OS, MAC, Hostname, Fuel Type, Engine, Chassis, Size, etc.
  purchaseDate: date('purchase_date'),
  purchaseCost: numeric('purchase_cost', { precision: 15, scale: 2 }).default('0.00'),
  supplierVendor: varchar('supplier_vendor', { length: 150 }),
  invoiceReference: varchar('invoice_reference', { length: 100 }),
  warrantyStart: date('warranty_start'),
  warrantyEnd: date('warranty_end'),
  currentLocationId: uuid('current_location_id').references(() => locations.id, { onDelete: 'set null' }),
  currentDepartmentId: uuid('current_department_id').references(() => departments.id, { onDelete: 'set null' }),
  currentCustodianEmployeeId: uuid('current_custodian_employee_id').references(() => employees.id, { onDelete: 'set null' }),
  isQuantityBased: boolean('is_quantity_based').notNull().default(false),
  totalQuantity: integer('total_quantity').notNull().default(1),
  availableQuantity: integer('available_quantity').notNull().default(1),
  assignedQuantity: integer('assigned_quantity').notNull().default(0),
  status: varchar('status', { length: 50 }).notNull().default('AVAILABLE'), // AVAILABLE, ASSIGNED, IN_REPAIR, DAMAGED, LOST, UNDER_INVESTIGATION, RETURNED, IN_STORAGE, RESERVED, DISPOSED, SCRAPPED, RETIRED
  condition: varchar('condition', { length: 50 }).notNull().default('NEW'), // NEW, EXCELLENT, GOOD, FAIR, POOR, DAMAGED, NON_FUNCTIONAL
  ownership: varchar('ownership', { length: 50 }).notNull().default('COMPANY_OWNED'), // COMPANY_OWNED, LEASED, RENTED
  usefulLifeYears: integer('useful_life_years'),
  disposalDate: date('disposal_date'),
  disposalReason: text('disposal_reason'),
  remarks: text('remarks'),
  supportingDocumentUrl: text('supporting_document_url'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
}, (t) => [
  uniqueIndex('uq_company_asset_code').on(t.companyId, t.assetCode),
]);

// 3. Asset Assignments (Issuance & Custody tracking)
export const assetAssignments = pgTable('asset_assignments', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  assignmentNumber: varchar('assignment_number', { length: 50 }).notNull(),
  assetId: uuid('asset_id').notNull().references(() => assets.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  locationId: uuid('location_id').references(() => locations.id, { onDelete: 'set null' }),
  departmentId: uuid('department_id').references(() => departments.id, { onDelete: 'set null' }),
  positionId: uuid('position_id').references(() => jobPositions.id, { onDelete: 'set null' }),
  quantity: integer('quantity').notNull().default(1),
  assignedDate: date('assigned_date').notNull(),
  expectedReturnDate: date('expected_return_date'),
  actualReturnDate: date('actual_return_date'),
  conditionAtIssue: varchar('condition_at_issue', { length: 50 }).notNull().default('GOOD'),
  conditionAtReturn: varchar('condition_at_return', { length: 50 }),
  issuedByUserId: uuid('issued_by_user_id').references(() => users.id, { onDelete: 'set null' }),
  receivedByUserId: uuid('received_by_user_id').references(() => users.id, { onDelete: 'set null' }),
  employeeAcknowledged: boolean('employee_acknowledged').notNull().default(false),
  acknowledgementDate: timestamp('acknowledgement_date', { withTimezone: true }),
  status: varchar('status', { length: 50 }).notNull().default('ACTIVE'), // ACTIVE, RETURNED, TRANSFERRED, REPLACED, DAMAGED, LOST
  remarks: text('remarks'),
  supportingDocumentUrl: text('supporting_document_url'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// 4. Asset Transfers
export const assetTransfers = pgTable('asset_transfers', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  transferNumber: varchar('transfer_number', { length: 50 }).notNull(),
  assetId: uuid('asset_id').notNull().references(() => assets.id, { onDelete: 'cascade' }),
  fromEmployeeId: uuid('from_employee_id').references(() => employees.id, { onDelete: 'set null' }),
  toEmployeeId: uuid('to_employee_id').references(() => employees.id, { onDelete: 'set null' }),
  fromLocationId: uuid('from_location_id').references(() => locations.id, { onDelete: 'set null' }),
  toLocationId: uuid('to_location_id').references(() => locations.id, { onDelete: 'set null' }),
  fromDepartmentId: uuid('from_department_id').references(() => departments.id, { onDelete: 'set null' }),
  toDepartmentId: uuid('to_department_id').references(() => departments.id, { onDelete: 'set null' }),
  transferDate: date('transfer_date').notNull(),
  reason: text('reason').notNull(),
  condition: varchar('condition', { length: 50 }).notNull().default('GOOD'),
  status: varchar('status', { length: 50 }).notNull().default('SUBMITTED'), // SUBMITTED, APPROVED, IN_TRANSIT, COMPLETED, REJECTED
  approvedByUserId: uuid('approved_by_user_id').references(() => users.id, { onDelete: 'set null' }),
  approvedAt: timestamp('approved_at', { withTimezone: true }),
  remarks: text('remarks'),
  supportingDocumentUrl: text('supporting_document_url'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// 5. Asset Returns
export const assetReturns = pgTable('asset_returns', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  returnNumber: varchar('return_number', { length: 50 }).notNull(),
  assignmentId: uuid('assignment_id').references(() => assetAssignments.id, { onDelete: 'set null' }),
  assetId: uuid('asset_id').notNull().references(() => assets.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  returnDate: date('return_date').notNull(),
  returnReason: varchar('return_reason', { length: 50 }).notNull().default('NORMAL'), // SEPARATION, TRANSFER, REPLACEMENT, REPAIR, END_OF_NEED, NORMAL
  conditionAtReturn: varchar('condition_at_return', { length: 50 }).notNull().default('GOOD'),
  accessoriesReturned: text('accessories_returned'),
  missingItems: text('missing_items'),
  damageNoted: boolean('damage_noted').notNull().default(false),
  damageDeductionRequired: boolean('damage_deduction_required').notNull().default(false),
  receivedByUserId: uuid('received_by_user_id').references(() => users.id, { onDelete: 'set null' }),
  employeeAcknowledged: boolean('employee_acknowledged').notNull().default(false),
  status: varchar('status', { length: 50 }).notNull().default('COMPLETED'), // PENDING_INSPECTION, INSPECTED, COMPLETED
  remarks: text('remarks'),
  supportingDocumentUrl: text('supporting_document_url'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// 6. Asset Damage & Loss Reports
export const assetDamageLossReports = pgTable('asset_damage_loss_reports', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  incidentNumber: varchar('incident_number', { length: 50 }).notNull(),
  incidentType: varchar('incident_type', { length: 50 }).notNull(), // DAMAGE, LOSS
  assetId: uuid('asset_id').notNull().references(() => assets.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').references(() => employees.id, { onDelete: 'set null' }),
  incidentDate: date('incident_date').notNull(),
  lastKnownLocation: varchar('last_known_location', { length: 150 }),
  description: text('description').notNull(),
  circumstances: text('circumstances'),
  damageType: varchar('damage_type', { length: 100 }), // SCREEN_CRACK, WATER_DAMAGE, ACCIDENT, THEFT, MISPLACED, HARDWARE_FAILURE, OTHER
  condition: varchar('condition', { length: 50 }).default('DAMAGED'),
  estimatedRepairOrReplacementCost: numeric('estimated_cost', { precision: 15, scale: 2 }).default('0.00'),
  actualCost: numeric('actual_cost', { precision: 15, scale: 2 }).default('0.00'),
  policeReportReference: varchar('police_report_reference', { length: 100 }),
  employeeStatement: text('employee_statement'),
  managerRemarks: text('manager_remarks'),
  hrInvestigation: text('hr_investigation'),
  investigationOutcome: varchar('investigation_outcome', { length: 50 }).default('UNDER_INVESTIGATION'), // REPAIRABLE, SCRAP, FOUND, RECOVERED, EMPLOYEE_RESPONSIBILITY, COMPANY_LOSS, UNDER_INVESTIGATION
  financialRecoveryApproved: boolean('financial_recovery_approved').notNull().default(false),
  recoveryAmount: numeric('recovery_amount', { precision: 15, scale: 2 }).default('0.00'),
  payrollAdjustmentId: uuid('payroll_adjustment_id').references(() => payrollAdjustments.id, { onDelete: 'set null' }),
  approvedByUserId: uuid('approved_by_user_id').references(() => users.id, { onDelete: 'set null' }),
  approvedAt: timestamp('approved_at', { withTimezone: true }),
  status: varchar('status', { length: 50 }).notNull().default('REPORTED'), // REPORTED, UNDER_INVESTIGATION, RESOLVED, CLOSED
  remarks: text('remarks'),
  supportingDocumentUrl: text('supporting_document_url'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// 7. Asset Repairs & Maintenance
export const assetRepairs = pgTable('asset_repairs', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  repairNumber: varchar('repair_number', { length: 50 }).notNull(),
  assetId: uuid('asset_id').notNull().references(() => assets.id, { onDelete: 'cascade' }),
  problemDescription: text('problem_description').notNull(),
  reportedDate: date('reported_date').notNull(),
  vendorTechnician: varchar('vendor_technician', { length: 150 }),
  repairStartDate: date('repair_start_date'),
  repairEndDate: date('repair_end_date'),
  estimatedCost: numeric('estimated_cost', { precision: 15, scale: 2 }).default('0.00'),
  actualCost: numeric('actual_cost', { precision: 15, scale: 2 }).default('0.00'),
  warrantyClaim: boolean('warranty_claim').notNull().default(false),
  repairDescription: text('repair_description'),
  partsReplaced: text('parts_replaced'),
  conditionAfterRepair: varchar('condition_after_repair', { length: 50 }).default('GOOD'),
  status: varchar('status', { length: 50 }).notNull().default('REPORTED'), // REPORTED, APPROVED, SENT_FOR_REPAIR, UNDER_REPAIR, REPAIRED, RETURNED_TO_STORE, NOT_REPAIRABLE, CANCELLED
  approvedByUserId: uuid('approved_by_user_id').references(() => users.id, { onDelete: 'set null' }),
  remarks: text('remarks'),
  invoiceDocumentUrl: text('invoice_document_url'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// 8. Asset Clearance (Separation Asset Verification)
export const assetClearanceRequests = pgTable('asset_clearance_requests', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  clearanceNumber: varchar('clearance_number', { length: 50 }).notNull(),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  separationDate: date('separation_date'),
  status: varchar('status', { length: 50 }).notNull().default('PENDING'), // PENDING, IN_PROGRESS, PARTIALLY_CLEARED, CLEARED, EXCEPTION_APPROVED, ON_HOLD
  totalAssetsIssued: integer('total_assets_issued').notNull().default(0),
  returnedAssetsCount: integer('returned_assets_count').notNull().default(0),
  pendingAssetsCount: integer('pending_assets_count').notNull().default(0),
  exceptionReason: text('exception_reason'),
  exceptionApprovedByUserId: uuid('exception_approved_by_user_id').references(() => users.id, { onDelete: 'set null' }),
  clearedAt: timestamp('cleared_at', { withTimezone: true }),
  clearedByUserId: uuid('cleared_by_user_id').references(() => users.id, { onDelete: 'set null' }),
  remarks: text('remarks'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// 9. Asset Settings & Policies
export const assetSettings = pgTable('asset_settings', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  assetTagPrefix: varchar('asset_tag_prefix', { length: 20 }).notNull().default('AST-'),
  warrantyExpiryAlertDays: integer('warranty_expiry_alert_days').notNull().default(30),
  requireEmployeeAcknowledgement: boolean('require_employee_acknowledgement').notNull().default(true),
  requireClearanceForExit: boolean('require_clearance_for_exit').notNull().default(true),
  allowSelfServiceReporting: boolean('allow_self_service_reporting').notNull().default(true),
  autoBlockDisposedAssets: boolean('auto_block_disposed_assets').notNull().default(true),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
}, (t) => [
  uniqueIndex('uq_asset_settings_company').on(t.companyId),
]);

// ==========================================
// PHASE 11: RELATIONS
// ==========================================

export const assetCategoriesRelations = relations(assetCategories, ({ one, many }) => ({
  company: one(companies, { fields: [assetCategories.companyId], references: [companies.id] }),
  parentCategory: one(assetCategories, { fields: [assetCategories.parentCategoryId], references: [assetCategories.id] }),
  assets: many(assets),
}));

export const assetsRelations = relations(assets, ({ one, many }) => ({
  company: one(companies, { fields: [assets.companyId], references: [companies.id] }),
  category: one(assetCategories, { fields: [assets.categoryId], references: [assetCategories.id] }),
  currentLocation: one(locations, { fields: [assets.currentLocationId], references: [locations.id] }),
  currentDepartment: one(departments, { fields: [assets.currentDepartmentId], references: [departments.id] }),
  currentCustodian: one(employees, { fields: [assets.currentCustodianEmployeeId], references: [employees.id] }),
  assignments: many(assetAssignments),
  transfers: many(assetTransfers),
  returns: many(assetReturns),
  damageLossReports: many(assetDamageLossReports),
  repairs: many(assetRepairs),
}));

export const assetAssignmentsRelations = relations(assetAssignments, ({ one }) => ({
  company: one(companies, { fields: [assetAssignments.companyId], references: [companies.id] }),
  asset: one(assets, { fields: [assetAssignments.assetId], references: [assets.id] }),
  employee: one(employees, { fields: [assetAssignments.employeeId], references: [employees.id] }),
  location: one(locations, { fields: [assetAssignments.locationId], references: [locations.id] }),
  department: one(departments, { fields: [assetAssignments.departmentId], references: [departments.id] }),
  position: one(jobPositions, { fields: [assetAssignments.positionId], references: [jobPositions.id] }),
  issuedBy: one(users, { fields: [assetAssignments.issuedByUserId], references: [users.id] }),
  receivedBy: one(users, { fields: [assetAssignments.receivedByUserId], references: [users.id] }),
}));

export const assetTransfersRelations = relations(assetTransfers, ({ one }) => ({
  company: one(companies, { fields: [assetTransfers.companyId], references: [companies.id] }),
  asset: one(assets, { fields: [assetTransfers.assetId], references: [assets.id] }),
  fromEmployee: one(employees, { fields: [assetTransfers.fromEmployeeId], references: [employees.id] }),
  toEmployee: one(employees, { fields: [assetTransfers.toEmployeeId], references: [employees.id] }),
  fromLocation: one(locations, { fields: [assetTransfers.fromLocationId], references: [locations.id] }),
  toLocation: one(locations, { fields: [assetTransfers.toLocationId], references: [locations.id] }),
  fromDepartment: one(departments, { fields: [assetTransfers.fromDepartmentId], references: [departments.id] }),
  toDepartment: one(departments, { fields: [assetTransfers.toDepartmentId], references: [departments.id] }),
  approvedBy: one(users, { fields: [assetTransfers.approvedByUserId], references: [users.id] }),
}));

export const assetReturnsRelations = relations(assetReturns, ({ one }) => ({
  company: one(companies, { fields: [assetReturns.companyId], references: [companies.id] }),
  assignment: one(assetAssignments, { fields: [assetReturns.assignmentId], references: [assetAssignments.id] }),
  asset: one(assets, { fields: [assetReturns.assetId], references: [assets.id] }),
  employee: one(employees, { fields: [assetReturns.employeeId], references: [employees.id] }),
  receivedBy: one(users, { fields: [assetReturns.receivedByUserId], references: [users.id] }),
}));

export const assetDamageLossReportsRelations = relations(assetDamageLossReports, ({ one }) => ({
  company: one(companies, { fields: [assetDamageLossReports.companyId], references: [companies.id] }),
  asset: one(assets, { fields: [assetDamageLossReports.assetId], references: [assets.id] }),
  employee: one(employees, { fields: [assetDamageLossReports.employeeId], references: [employees.id] }),
  payrollAdjustment: one(payrollAdjustments, { fields: [assetDamageLossReports.payrollAdjustmentId], references: [payrollAdjustments.id] }),
  approvedBy: one(users, { fields: [assetDamageLossReports.approvedByUserId], references: [users.id] }),
}));

export const assetRepairsRelations = relations(assetRepairs, ({ one }) => ({
  company: one(companies, { fields: [assetRepairs.companyId], references: [companies.id] }),
  asset: one(assets, { fields: [assetRepairs.assetId], references: [assets.id] }),
  approvedBy: one(users, { fields: [assetRepairs.approvedByUserId], references: [users.id] }),
}));

export const assetClearanceRequestsRelations = relations(assetClearanceRequests, ({ one }) => ({
  company: one(companies, { fields: [assetClearanceRequests.companyId], references: [companies.id] }),
  employee: one(employees, { fields: [assetClearanceRequests.employeeId], references: [employees.id] }),
  clearedBy: one(users, { fields: [assetClearanceRequests.clearedByUserId], references: [users.id] }),
  exceptionApprovedBy: one(users, { fields: [assetClearanceRequests.exceptionApprovedByUserId], references: [users.id] }),
}));

// ==========================================
// PHASE 12: RELATIONS (LOANS & ADVANCES)
// ==========================================

export const loanTypesRelations = relations(loanTypes, ({ one, many }) => ({
  company: one(companies, { fields: [loanTypes.companyId], references: [companies.id] }),
  applications: many(loanApplications),
  loans: many(employeeLoans),
}));

export const loanPoliciesRelations = relations(loanPolicies, ({ one, many }) => ({
  company: one(companies, { fields: [loanPolicies.companyId], references: [companies.id] }),
  applications: many(loanApplications),
  loans: many(employeeLoans),
}));

export const loanApplicationsRelations = relations(loanApplications, ({ one, many }) => ({
  company: one(companies, { fields: [loanApplications.companyId], references: [companies.id] }),
  employee: one(employees, { fields: [loanApplications.employeeId], references: [employees.id] }),
  loanType: one(loanTypes, { fields: [loanApplications.loanTypeId], references: [loanTypes.id] }),
  policy: one(loanPolicies, { fields: [loanApplications.policyId], references: [loanPolicies.id] }),
  guarantor: one(employees, { fields: [loanApplications.guarantorEmployeeId], references: [employees.id] }),
  approvals: many(loanApprovals),
  loans: many(employeeLoans),
}));

export const loanApprovalsRelations = relations(loanApprovals, ({ one }) => ({
  application: one(loanApplications, { fields: [loanApprovals.applicationId], references: [loanApplications.id] }),
  approverUser: one(users, { fields: [loanApprovals.approverUserId], references: [users.id] }),
}));

export const employeeLoansRelations = relations(employeeLoans, ({ one, many }) => ({
  company: one(companies, { fields: [employeeLoans.companyId], references: [companies.id] }),
  employee: one(employees, { fields: [employeeLoans.employeeId], references: [employees.id] }),
  loanType: one(loanTypes, { fields: [employeeLoans.loanTypeId], references: [loanTypes.id] }),
  policy: one(loanPolicies, { fields: [employeeLoans.policyId], references: [loanPolicies.id] }),
  application: one(loanApplications, { fields: [employeeLoans.applicationId], references: [loanApplications.id] }),
  guarantor: one(employees, { fields: [employeeLoans.guarantorEmployeeId], references: [employees.id] }),
  schedules: many(loanRepaymentSchedules),
  disbursements: many(loanDisbursements),
  recoveries: many(loanRecoveries),
  adjustments: many(loanAdjustments),
  settlements: many(loanSettlements),
}));

export const loanDisbursementsRelations = relations(loanDisbursements, ({ one }) => ({
  company: one(companies, { fields: [loanDisbursements.companyId], references: [companies.id] }),
  loan: one(employeeLoans, { fields: [loanDisbursements.loanId], references: [employeeLoans.id] }),
  disbursedByUser: one(users, { fields: [loanDisbursements.disbursedBy], references: [users.id] }),
}));

export const loanRepaymentSchedulesRelations = relations(loanRepaymentSchedules, ({ one, many }) => ({
  company: one(companies, { fields: [loanRepaymentSchedules.companyId], references: [companies.id] }),
  loan: one(employeeLoans, { fields: [loanRepaymentSchedules.loanId], references: [employeeLoans.id] }),
  payrollPeriod: one(payrollPeriods, { fields: [loanRepaymentSchedules.payrollPeriodId], references: [payrollPeriods.id] }),
  recoveries: many(loanRecoveries),
}));

export const salaryAdvancesRelations = relations(salaryAdvances, ({ one, many }) => ({
  company: one(companies, { fields: [salaryAdvances.companyId], references: [companies.id] }),
  employee: one(employees, { fields: [salaryAdvances.employeeId], references: [employees.id] }),
  approvedByUser: one(users, { fields: [salaryAdvances.approvedBy], references: [users.id] }),
  payrollPeriod: one(payrollPeriods, { fields: [salaryAdvances.payrollPeriodId], references: [payrollPeriods.id] }),
  recoveries: many(loanRecoveries),
}));

export const loanRecoveriesRelations = relations(loanRecoveries, ({ one }) => ({
  company: one(companies, { fields: [loanRecoveries.companyId], references: [companies.id] }),
  employee: one(employees, { fields: [loanRecoveries.employeeId], references: [employees.id] }),
  loan: one(employeeLoans, { fields: [loanRecoveries.loanId], references: [employeeLoans.id] }),
  schedule: one(loanRepaymentSchedules, { fields: [loanRecoveries.scheduleId], references: [loanRepaymentSchedules.id] }),
  salaryAdvance: one(salaryAdvances, { fields: [loanRecoveries.salaryAdvanceId], references: [salaryAdvances.id] }),
  payrollPeriod: one(payrollPeriods, { fields: [loanRecoveries.payrollPeriodId], references: [payrollPeriods.id] }),
  processedByUser: one(users, { fields: [loanRecoveries.processedBy], references: [users.id] }),
}));

export const loanAdjustmentsRelations = relations(loanAdjustments, ({ one }) => ({
  company: one(companies, { fields: [loanAdjustments.companyId], references: [companies.id] }),
  loan: one(employeeLoans, { fields: [loanAdjustments.loanId], references: [employeeLoans.id] }),
  requestedByUser: one(users, { fields: [loanAdjustments.requestedBy], references: [users.id] }),
  approvedByUser: one(users, { fields: [loanAdjustments.approvedBy], references: [users.id] }),
}));

export const loanSettlementsRelations = relations(loanSettlements, ({ one }) => ({
  company: one(companies, { fields: [loanSettlements.companyId], references: [companies.id] }),
  loan: one(employeeLoans, { fields: [loanSettlements.loanId], references: [employeeLoans.id] }),
  employee: one(employees, { fields: [loanSettlements.employeeId], references: [employees.id] }),
  approvedByUser: one(users, { fields: [loanSettlements.approvedBy], references: [users.id] }),
}));

export const loanSettingsRelations = relations(loanSettings, ({ one }) => ({
  company: one(companies, { fields: [loanSettings.companyId], references: [companies.id] }),
  updatedByUser: one(users, { fields: [loanSettings.updatedBy], references: [users.id] }),
}));

export const loanFiscalYearOpeningBalancesRelations = relations(loanFiscalYearOpeningBalances, ({ one }) => ({
  company: one(companies, { fields: [loanFiscalYearOpeningBalances.companyId], references: [companies.id] }),
  loan: one(employeeLoans, { fields: [loanFiscalYearOpeningBalances.loanId], references: [employeeLoans.id] }),
  employee: one(employees, { fields: [loanFiscalYearOpeningBalances.employeeId], references: [employees.id] }),
  fiscalYear: one(fiscalYears, { fields: [loanFiscalYearOpeningBalances.fiscalYearId], references: [fiscalYears.id] }),
  previousFiscalYear: one(fiscalYears, { fields: [loanFiscalYearOpeningBalances.previousFiscalYearId], references: [fiscalYears.id] }),
  enteredByUser: one(users, { fields: [loanFiscalYearOpeningBalances.enteredBy], references: [users.id] }),
  approvedByUser: one(users, { fields: [loanFiscalYearOpeningBalances.approvedBy], references: [users.id] }),
}));

export const employeeWeeklyOffRulesRelations = relations(employeeWeeklyOffRules, ({ one }) => ({
  company: one(companies, { fields: [employeeWeeklyOffRules.companyId], references: [companies.id] }),
  employee: one(employees, { fields: [employeeWeeklyOffRules.employeeId], references: [employees.id] }),
  createdByUser: one(users, { fields: [employeeWeeklyOffRules.createdBy], references: [users.id] }),
  updatedByUser: one(users, { fields: [employeeWeeklyOffRules.updatedBy], references: [users.id] }),
}));

// ==========================================
// PHASE 13: CENTRALIZED BULK DATA IMPORT FRAMEWORK
// ==========================================

export const bulkImportTemplates = pgTable('bulk_import_templates', {
  id: uuid('id').primaryKey().defaultRandom(),
  importType: varchar('import_type', { length: 50 }).notNull(),
  module: varchar('module', { length: 50 }).notNull(),
  title: varchar('title', { length: 150 }).notNull(),
  description: text('description'),
  templateVersion: varchar('template_version', { length: 20 }).notNull().default('v1.0.0'),
  versionDate: date('version_date').notNull().default(sql`CURRENT_DATE`),
  status: varchar('status', { length: 20 }).notNull().default('ACTIVE'),
  columnsDefinition: jsonb('columns_definition').notNull(),
  supportedModes: jsonb('supported_modes').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const bulkImportBatches = pgTable('bulk_import_batches', {
  id: uuid('id').primaryKey().defaultRandom(),
  batchNumber: varchar('batch_number', { length: 50 }).notNull(),
  companyId: uuid('company_id').references(() => companies.id, { onDelete: 'set null' }),
  importType: varchar('import_type', { length: 50 }).notNull(),
  templateVersion: varchar('template_version', { length: 20 }).notNull().default('v1.0.0'),
  fileName: varchar('file_name', { length: 255 }).notNull(),
  fileSize: integer('file_size').default(0),
  fileChecksum: varchar('file_checksum', { length: 64 }),
  importMode: varchar('import_mode', { length: 30 }).notNull().default('INSERT_ONLY'), // INSERT_ONLY, UPSERT, UPDATE_ONLY, TRANSACTION_IMPORT
  status: varchar('status', { length: 30 }).notNull().default('UPLOADED'), // UPLOADED, VALIDATING, VALIDATED, VALIDATION_FAILED, READY_FOR_IMPORT, IMPORTING, COMPLETED, COMPLETED_WITH_ERRORS, FAILED, ROLLED_BACK
  totalRows: integer('total_rows').notNull().default(0),
  validRows: integer('valid_rows').notNull().default(0),
  errorRows: integer('error_rows').notNull().default(0),
  warningRows: integer('warning_rows').notNull().default(0),
  importedRows: integer('imported_rows').notNull().default(0),
  skippedRows: integer('skipped_rows').notNull().default(0),
  failedRows: integer('failed_rows').notNull().default(0),
  summary: jsonb('summary'),
  columnMapping: jsonb('column_mapping'),
  canRollback: boolean('can_rollback').notNull().default(true),
  isRolledBack: boolean('is_rolled_back').notNull().default(false),
  rollbackNotes: text('rollback_notes'),
  rolledBackAt: timestamp('rolled_back_at', { withTimezone: true }),
  rolledBackBy: uuid('rolled_back_by').references(() => users.id),
  uploadedBy: uuid('uploaded_by').references(() => users.id),
  startedAt: timestamp('started_at', { withTimezone: true }),
  completedAt: timestamp('completed_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const bulkImportErrors = pgTable('bulk_import_errors', {
  id: uuid('id').primaryKey().defaultRandom(),
  batchId: uuid('batch_id').notNull().references(() => bulkImportBatches.id, { onDelete: 'cascade' }),
  rowNumber: integer('row_number').notNull(),
  field: varchar('field', { length: 100 }),
  providedValue: text('provided_value'),
  severity: varchar('severity', { length: 20 }).notNull().default('ERROR'), // ERROR, WARNING
  errorCode: varchar('error_code', { length: 50 }),
  message: text('message').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const bulkImportRecords = pgTable('bulk_import_records', {
  id: uuid('id').primaryKey().defaultRandom(),
  batchId: uuid('batch_id').notNull().references(() => bulkImportBatches.id, { onDelete: 'cascade' }),
  rowNumber: integer('row_number').notNull(),
  recordId: varchar('record_id', { length: 64 }).notNull(),
  tableName: varchar('table_name', { length: 64 }).notNull(),
  action: varchar('action', { length: 20 }).notNull(), // INSERTED, UPDATED, SKIPPED
  previousData: jsonb('previous_data'),
  newData: jsonb('new_data'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const bulkImportBatchesRelations = relations(bulkImportBatches, ({ one, many }) => ({
  company: one(companies, { fields: [bulkImportBatches.companyId], references: [companies.id] }),
  uploadedByUser: one(users, { fields: [bulkImportBatches.uploadedBy], references: [users.id] }),
  rolledBackByUser: one(users, { fields: [bulkImportBatches.rolledBackBy], references: [users.id] }),
  errors: many(bulkImportErrors),
  records: many(bulkImportRecords),
}));

export const bulkImportErrorsRelations = relations(bulkImportErrors, ({ one }) => ({
  batch: one(bulkImportBatches, { fields: [bulkImportErrors.batchId], references: [bulkImportBatches.id] }),
}));

export const bulkImportRecordsRelations = relations(bulkImportRecords, ({ one }) => ({
  batch: one(bulkImportBatches, { fields: [bulkImportRecords.batchId], references: [bulkImportBatches.id] }),
}));

// ==========================================
// PHASE 13: EMPLOYEE RELATIONS & GRIEVANCES
// ==========================================

export const erCategories = pgTable('er_categories', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').references(() => companies.id), // Nullable for shared standard categories
  categoryCode: varchar('category_code', { length: 50 }).notNull(),
  categoryName: varchar('category_name', { length: 150 }).notNull(),
  categoryType: varchar('category_type', { length: 50 }).notNull().default('GENERAL'), // COMPLAINT, GRIEVANCE, CONFLICT, FEEDBACK, COUNSELLING, GENERAL
  description: text('description'),
  defaultSlaDays: integer('default_sla_days').notNull().default(7),
  confidentialityDefault: varchar('confidentiality_default', { length: 50 }).notNull().default('NORMAL'), // NORMAL, CONFIDENTIAL, HIGHLY_CONFIDENTIAL, RESTRICTED
  status: varchar('status', { length: 20 }).notNull().default('ACTIVE'), // ACTIVE, INACTIVE
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const erCases = pgTable('er_cases', {
  id: uuid('id').primaryKey().defaultRandom(),
  caseNumber: varchar('case_number', { length: 50 }).notNull(),
  caseType: varchar('case_type', { length: 50 }).notNull(), // COMPLAINT, GRIEVANCE, CONFLICT
  companyId: uuid('company_id').notNull().references(() => companies.id),
  employeeId: uuid('employee_id').references(() => employees.id), // Nullable for anonymous complaints
  isAnonymous: boolean('is_anonymous').notNull().default(false),
  categoryId: uuid('category_id').references(() => erCategories.id),
  subject: varchar('subject', { length: 255 }).notNull(),
  description: text('description').notNull(),
  incidentDate: date('incident_date'),
  incidentLocation: varchar('incident_location', { length: 255 }),
  departmentId: uuid('department_id').references(() => departments.id),
  locationId: uuid('location_id').references(() => locations.id),
  sectionId: uuid('section_id').references(() => sections.id),
  respondentEmployeeId: uuid('respondent_employee_id').references(() => employees.id),
  respondentName: varchar('respondent_name', { length: 255 }),
  personsInvolvedJson: jsonb('persons_involved_json'),
  witnessesJson: jsonb('witnesses_json'),
  confidentialityLevel: varchar('confidentiality_level', { length: 50 }).notNull().default('NORMAL'), // NORMAL, CONFIDENTIAL, HIGHLY_CONFIDENTIAL, RESTRICTED
  priority: varchar('priority', { length: 20 }).notNull().default('MEDIUM'), // LOW, MEDIUM, HIGH, CRITICAL
  status: varchar('status', { length: 50 }).notNull().default('SUBMITTED'), // DRAFT, SUBMITTED, ACKNOWLEDGED, UNDER_REVIEW, INVESTIGATION, HEARING, DECISION_PENDING, RESOLUTION_PROPOSED, RESOLVED, CLOSED, REJECTED, WITHDRAWN, ESCALATED
  assignedToUserId: uuid('assigned_to_user_id').references(() => users.id),
  assignedDate: timestamp('assigned_date', { withTimezone: true }),
  targetResolutionDate: date('target_resolution_date'),
  desiredOutcome: text('desired_outcome'),
  closureDate: timestamp('closure_date', { withTimezone: true }),
  closureReason: text('closure_reason'),
  resolutionSummary: text('resolution_summary'),
  disciplinaryReferral: boolean('disciplinary_referral').default(false),
  disciplinaryNotes: text('disciplinary_notes'),
  createdBy: uuid('created_by').references(() => users.id),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const erInvestigations = pgTable('er_investigations', {
  id: uuid('id').primaryKey().defaultRandom(),
  investigationNumber: varchar('investigation_number', { length: 50 }).notNull(),
  caseId: uuid('case_id').notNull().references(() => erCases.id, { onDelete: 'cascade' }),
  leadInvestigatorUserId: uuid('lead_investigator_user_id').references(() => users.id),
  coInvestigatorUserIds: jsonb('co_investigator_user_ids'),
  startDate: date('start_date'),
  targetCompletionDate: date('target_completion_date'),
  actualCompletionDate: date('actual_completion_date'),
  allegationsSummary: text('allegations_summary'),
  evidenceSummary: text('evidence_summary'),
  witnessStatementsSummary: text('witness_statements_summary'),
  findings: text('findings'),
  observations: text('observations'),
  conclusion: varchar('conclusion', { length: 50 }), // SUBSTANTIATED, PARTIALLY_SUBSTANTIATED, UNSUBSTANTIATED, INCONCLUSIVE
  recommendations: text('recommendations'),
  disciplinaryReferral: boolean('disciplinary_referral').default(false),
  disciplinaryNotes: text('disciplinary_notes'),
  confidentialityLevel: varchar('confidentiality_level', { length: 50 }).default('CONFIDENTIAL'),
  status: varchar('status', { length: 50 }).default('ASSIGNED'), // ASSIGNED, IN_PROGRESS, ON_HOLD, COMPLETED, CANCELLED
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
});

export const erInvestigationInterviews = pgTable('er_investigation_interviews', {
  id: uuid('id').primaryKey().defaultRandom(),
  investigationId: uuid('investigation_id').notNull().references(() => erInvestigations.id, { onDelete: 'cascade' }),
  intervieweeType: varchar('interviewee_type', { length: 50 }).notNull(), // COMPLAINANT, RESPONDENT, WITNESS, SUBJECT_MATTER_EXPERT, OTHER
  employeeId: uuid('employee_id').references(() => employees.id),
  intervieweeName: varchar('interviewee_name', { length: 255 }).notNull(),
  interviewDate: date('interview_date').notNull(),
  interviewLocation: varchar('interview_location', { length: 255 }),
  statementSummary: text('statement_summary').notNull(),
  interviewNotes: text('interview_notes'),
  signedOff: boolean('signed_off').notNull().default(false),
  signedOffDate: date('signed_off_date'),
  confidentialityLevel: varchar('confidentiality_level', { length: 50 }).notNull().default('CONFIDENTIAL'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const erCounsellingRecords = pgTable('er_counselling_records', {
  id: uuid('id').primaryKey().defaultRandom(),
  counsellingNumber: varchar('counselling_number', { length: 50 }).notNull(),
  companyId: uuid('company_id').notNull().references(() => companies.id),
  employeeId: uuid('employee_id').notNull().references(() => employees.id),
  counsellorUserId: uuid('counsellor_user_id').references(() => users.id),
  caseId: uuid('case_id').references(() => erCases.id),
  sessionDate: date('session_date').notNull(),
  counsellingType: varchar('counselling_type', { length: 50 }).notNull(), // PERFORMANCE, CONDUCT, ATTENDANCE, WORKPLACE_ADJUSTMENT, INTERPERSONAL, STRESS_WELLBEING, OTHER
  reason: text('reason').notNull(),
  discussionSummary: text('discussion_summary').notNull(),
  employeeComments: text('employee_comments'),
  agreedActionPlan: text('agreed_action_plan'),
  followUpDate: date('follow_up_date'),
  followUpStatus: varchar('follow_up_status', { length: 50 }).notNull().default('PENDING'), // PENDING, SATISFACTORY, UNSATISFACTORY, ESCALATED
  followUpNotes: text('follow_up_notes'),
  confidentialityLevel: varchar('confidentiality_level', { length: 50 }).notNull().default('CONFIDENTIAL'),
  status: varchar('status', { length: 50 }).notNull().default('COMPLETED'), // SCHEDULED, IN_PROGRESS, COMPLETED, FOLLOW_UP_REQUIRED, CLOSED
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const erConflicts = pgTable('er_conflicts', {
  id: uuid('id').primaryKey().defaultRandom(),
  conflictNumber: varchar('conflict_number', { length: 50 }).notNull(),
  companyId: uuid('company_id').notNull().references(() => companies.id),
  caseId: uuid('case_id').references(() => erCases.id),
  conflictType: varchar('conflict_type', { length: 50 }).notNull(), // PEER_VS_PEER, EMP_VS_SUPERVISOR, TEAM_CONFLICT, INTER_DEPARTMENTAL, COMMUNICATION, ROLE_CLARITY, OTHER
  partyAEmployeeIds: jsonb('party_a_employee_ids').notNull(),
  partyBEmployeeIds: jsonb('party_b_employee_ids').notNull(),
  description: text('description').notNull(),
  mediatorUserId: uuid('mediator_user_id').references(() => users.id),
  mediationScheduledDate: date('mediation_scheduled_date'),
  mediationNotes: text('mediation_notes'),
  agreedTerms: text('agreed_terms'),
  followUpDate: date('follow_up_date'),
  followUpNotes: text('follow_up_notes'),
  status: varchar('status', { length: 50 }).notNull().default('OPEN'), // OPEN, UNDER_REVIEW, MEDIATION_SCHEDULED, MEDIATED, RESOLVED, ESCALATED, CLOSED
  confidentialityLevel: varchar('confidentiality_level', { length: 50 }).notNull().default('CONFIDENTIAL'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const erMeetings = pgTable('er_meetings', {
  id: uuid('id').primaryKey().defaultRandom(),
  meetingNumber: varchar('meeting_number', { length: 50 }).notNull(),
  companyId: uuid('company_id').notNull().references(() => companies.id),
  caseId: uuid('case_id').references(() => erCases.id),
  investigationId: uuid('investigation_id').references(() => erInvestigations.id),
  conflictId: uuid('conflict_id').references(() => erConflicts.id),
  meetingType: varchar('meeting_type', { length: 50 }).notNull(), // HEARING, GRIEVANCE_REVIEW, MEDIATION, COUNSELLING_REVIEW, MANAGEMENT_PANEL, INVESTIGATION_INQUIRY, FOLLOW_UP
  title: varchar('title', { length: 255 }).notNull(),
  meetingDate: date('meeting_date').notNull(),
  startTime: varchar('start_time', { length: 30 }),
  endTime: varchar('end_time', { length: 30 }),
  location: varchar('location', { length: 255 }),
  chairpersonUserId: uuid('chairperson_user_id').references(() => users.id),
  attendeesJson: jsonb('attendees_json'),
  agenda: text('agenda'),
  minutes: text('minutes'),
  findingsAndDecisions: text('findings_and_decisions'),
  actionItemsJson: jsonb('action_items_json'),
  status: varchar('status', { length: 50 }).notNull().default('SCHEDULED'), // SCHEDULED, CONDUCTED, CANCELLED, POSTPONED
  confidentialityLevel: varchar('confidentiality_level', { length: 50 }).notNull().default('CONFIDENTIAL'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const erFeedback = pgTable('er_feedback', {
  id: uuid('id').primaryKey().defaultRandom(),
  feedbackNumber: varchar('feedback_number', { length: 50 }).notNull(),
  companyId: uuid('company_id').notNull().references(() => companies.id),
  employeeId: uuid('employee_id').references(() => employees.id), // Nullable for anonymous feedback
  isAnonymous: boolean('is_anonymous').notNull().default(false),
  feedbackType: varchar('feedback_type', { length: 50 }).notNull(), // GENERAL_SUGGESTION, POLICY_FEEDBACK, MANAGEMENT_PRACTICE, WORK_ENVIRONMENT, CULTURE, OTHER
  categoryId: uuid('category_id').references(() => erCategories.id),
  subject: varchar('subject', { length: 255 }).notNull(),
  feedbackText: text('feedback_text').notNull(),
  suggestedImprovement: text('suggested_improvement'),
  departmentId: uuid('department_id').references(() => departments.id),
  confidentialityLevel: varchar('confidentiality_level', { length: 50 }).notNull().default('NORMAL'),
  status: varchar('status', { length: 50 }).notNull().default('SUBMITTED'), // SUBMITTED, UNDER_REVIEW, CONSIDERED, ACTIONED, CLOSED
  assignedReviewerUserId: uuid('assigned_reviewer_user_id').references(() => users.id),
  managementResponse: text('management_response'),
  responseDate: timestamp('response_date', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const erResolutions = pgTable('er_resolutions', {
  id: uuid('id').primaryKey().defaultRandom(),
  caseId: uuid('case_id').notNull().references(() => erCases.id, { onDelete: 'cascade' }),
  resolutionNumber: varchar('resolution_number', { length: 50 }).notNull(),
  resolutionType: varchar('resolution_type', { length: 50 }).notNull(), // INFORMAL_SETTLEMENT, FORMAL_DECISION, POLICY_CLARIFICATION, WORKPLACE_ADJUSTMENT, APOLOGY, MEDIATION_ACCORD, COUNSELLING_DIRECTIVE, DISCIPLINARY_REFERRAL, NO_SUBSTANTIATION, OTHER
  decisionSummary: text('decision_summary').notNull(),
  correctiveActions: text('corrective_actions'),
  preventiveActions: text('preventive_actions'),
  responsiblePerson: varchar('responsible_person', { length: 255 }),
  actionDueDate: date('action_due_date'),
  actionCompletedDate: date('action_completed_date'),
  employeeAcceptanceStatus: varchar('employee_acceptance_status', { length: 50 }).notNull().default('PENDING'), // PENDING, ACCEPTED, REJECTED, APPEALED
  employeeResponseDate: timestamp('employee_response_date', { withTimezone: true }),
  employeeRemarks: text('employee_remarks'),
  appealReason: text('appeal_reason'),
  appealDate: timestamp('appeal_date', { withTimezone: true }),
  appealStatus: varchar('appeal_status', { length: 50 }).notNull().default('NONE'), // NONE, LODGED, UNDER_REVIEW, UPHELD, OVERTURNED, MODIFIED
  appealDecisionSummary: text('appeal_decision_summary'),
  appealDecidedByUserId: uuid('appeal_decided_by_user_id').references(() => users.id),
  appealDecidedAt: timestamp('appeal_decided_at', { withTimezone: true }),
  status: varchar('status', { length: 50 }).notNull().default('PROPOSED'), // PROPOSED, ACCEPTED, IMPLEMENTED, APPEALED, CLOSED
  resolvedByUserId: uuid('resolved_by_user_id').references(() => users.id),
  resolvedAt: timestamp('resolved_at', { withTimezone: true }).notNull().defaultNow(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const erCaseHistory = pgTable('er_case_history', {
  id: uuid('id').primaryKey().defaultRandom(),
  caseId: uuid('case_id').notNull().references(() => erCases.id, { onDelete: 'cascade' }),
  action: varchar('action', { length: 50 }).notNull(), // CREATED, SUBMITTED, ACKNOWLEDGED, ASSIGNED, REASSIGNED, INVESTIGATION_LAUNCHED, INTERVIEW_CONDUCTED, MEETING_HELD, FINDINGS_RECORDED, RESOLUTION_PROPOSED, EMPLOYEE_ACCEPTED, APPEAL_LODGED, APPEAL_DECIDED, STATUS_CHANGED, CLOSED, REOPENED
  actionByUserId: uuid('action_by_user_id').references(() => users.id),
  previousStatus: varchar('previous_status', { length: 50 }),
  newStatus: varchar('new_status', { length: 50 }),
  title: varchar('title', { length: 255 }).notNull(),
  details: text('details'),
  confidentialityLevel: varchar('confidentiality_level', { length: 50 }).notNull().default('NORMAL'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const erSettings = pgTable('er_settings', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').references(() => companies.id),
  settingKey: varchar('setting_key', { length: 100 }).notNull(),
  settingValue: text('setting_value').notNull(),
  dataType: varchar('data_type', { length: 20 }).notNull().default('STRING'),
  description: text('description'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  updatedBy: uuid('updated_by').references(() => users.id),
});

// ER Relations
export const erCategoriesRelations = relations(erCategories, ({ one, many }) => ({
  company: one(companies, { fields: [erCategories.companyId], references: [companies.id] }),
  cases: many(erCases),
  feedback: many(erFeedback),
}));

export const erCasesRelations = relations(erCases, ({ one, many }) => ({
  company: one(companies, { fields: [erCases.companyId], references: [companies.id] }),
  employee: one(employees, { fields: [erCases.employeeId], references: [employees.id] }),
  respondentEmployee: one(employees, { fields: [erCases.respondentEmployeeId], references: [employees.id] }),
  category: one(erCategories, { fields: [erCases.categoryId], references: [erCategories.id] }),
  department: one(departments, { fields: [erCases.departmentId], references: [departments.id] }),
  location: one(locations, { fields: [erCases.locationId], references: [locations.id] }),
  section: one(sections, { fields: [erCases.sectionId], references: [sections.id] }),
  assignedUser: one(users, { fields: [erCases.assignedToUserId], references: [users.id] }),
  createdByUser: one(users, { fields: [erCases.createdBy], references: [users.id] }),
  investigations: many(erInvestigations),
  counsellingRecords: many(erCounsellingRecords),
  meetings: many(erMeetings),
  resolutions: many(erResolutions),
  history: many(erCaseHistory),
}));

export const erInvestigationsRelations = relations(erInvestigations, ({ one, many }) => ({
  case: one(erCases, { fields: [erInvestigations.caseId], references: [erCases.id] }),
  leadInvestigator: one(users, { fields: [erInvestigations.leadInvestigatorUserId], references: [users.id] }),
  interviews: many(erInvestigationInterviews),
  meetings: many(erMeetings),
}));

export const erInvestigationInterviewsRelations = relations(erInvestigationInterviews, ({ one }) => ({
  investigation: one(erInvestigations, { fields: [erInvestigationInterviews.investigationId], references: [erInvestigations.id] }),
  employee: one(employees, { fields: [erInvestigationInterviews.employeeId], references: [employees.id] }),
}));

export const erCounsellingRecordsRelations = relations(erCounsellingRecords, ({ one }) => ({
  company: one(companies, { fields: [erCounsellingRecords.companyId], references: [companies.id] }),
  employee: one(employees, { fields: [erCounsellingRecords.employeeId], references: [employees.id] }),
  counsellorUser: one(users, { fields: [erCounsellingRecords.counsellorUserId], references: [users.id] }),
  case: one(erCases, { fields: [erCounsellingRecords.caseId], references: [erCases.id] }),
}));

export const erConflictsRelations = relations(erConflicts, ({ one, many }) => ({
  company: one(companies, { fields: [erConflicts.companyId], references: [companies.id] }),
  case: one(erCases, { fields: [erConflicts.caseId], references: [erCases.id] }),
  mediatorUser: one(users, { fields: [erConflicts.mediatorUserId], references: [users.id] }),
  meetings: many(erMeetings),
}));

export const erMeetingsRelations = relations(erMeetings, ({ one }) => ({
  company: one(companies, { fields: [erMeetings.companyId], references: [companies.id] }),
  case: one(erCases, { fields: [erMeetings.caseId], references: [erCases.id] }),
  investigation: one(erInvestigations, { fields: [erMeetings.investigationId], references: [erInvestigations.id] }),
  conflict: one(erConflicts, { fields: [erMeetings.conflictId], references: [erConflicts.id] }),
  chairpersonUser: one(users, { fields: [erMeetings.chairpersonUserId], references: [users.id] }),
}));

export const erFeedbackRelations = relations(erFeedback, ({ one }) => ({
  company: one(companies, { fields: [erFeedback.companyId], references: [companies.id] }),
  employee: one(employees, { fields: [erFeedback.employeeId], references: [employees.id] }),
  category: one(erCategories, { fields: [erFeedback.categoryId], references: [erCategories.id] }),
  department: one(departments, { fields: [erFeedback.departmentId], references: [departments.id] }),
  assignedReviewer: one(users, { fields: [erFeedback.assignedReviewerUserId], references: [users.id] }),
}));

export const erResolutionsRelations = relations(erResolutions, ({ one }) => ({
  case: one(erCases, { fields: [erResolutions.caseId], references: [erCases.id] }),
  resolvedByUser: one(users, { fields: [erResolutions.resolvedByUserId], references: [users.id] }),
  appealDecidedByUser: one(users, { fields: [erResolutions.appealDecidedByUserId], references: [users.id] }),
}));

export const erCaseHistoryRelations = relations(erCaseHistory, ({ one }) => ({
  case: one(erCases, { fields: [erCaseHistory.caseId], references: [erCases.id] }),
  actionByUser: one(users, { fields: [erCaseHistory.actionByUserId], references: [users.id] }),
}));

// ============================================================================
// PHASE 14: DISCIPLINE & DISCIPLINARY MANAGEMENT
// ============================================================================

// 1. Configurable Misconduct / Violation Categories
export const disciplineMisconductCategories = pgTable('discipline_misconduct_categories', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').references(() => companies.id, { onDelete: 'cascade' }),
  categoryCode: varchar('category_code', { length: 50 }).notNull(),
  categoryName: varchar('category_name', { length: 150 }).notNull(),
  severity: varchar('severity', { length: 30 }).notNull().default('MODERATE'), // MINOR, MODERATE, MAJOR, GROSS_MISCONDUCT
  description: text('description'),
  defaultSlaDays: integer('default_sla_days').notNull().default(14),
  showCauseRequiredDefault: boolean('show_cause_required_default').notNull().default(true),
  investigationRequiredDefault: boolean('investigation_required_default').notNull().default(false),
  confidentialityDefault: varchar('confidentiality_default', { length: 30 }).notNull().default('CONFIDENTIAL'),
  status: varchar('status', { length: 20 }).notNull().default('ACTIVE'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
});

// 2. Central Disciplinary Cases Ledger
export const disciplineCases = pgTable('discipline_cases', {
  id: uuid('id').primaryKey().defaultRandom(),
  caseNumber: varchar('case_number', { length: 50 }).notNull(), // DSC-2026-0001
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'restrict' }),
  assignmentSnapshotId: uuid('assignment_snapshot_id').references(() => employeeAssignments.id, { onDelete: 'set null' }),
  sourceType: varchar('source_type', { length: 40 }).notNull().default('MANAGEMENT'), // EMPLOYEE_RELATIONS, MANAGEMENT, SUPERVISOR, ATTENDANCE, SECURITY, QUALITY, SAFETY, AUDIT, OTHER
  sourceRecordId: text('source_record_id'),
  sourceNotes: text('source_notes'),
  categoryId: uuid('category_id').references(() => disciplineMisconductCategories.id, { onDelete: 'set null' }),
  allegedViolation: varchar('alleged_violation', { length: 250 }).notNull(),
  incidentDate: date('incident_date').notNull(),
  reportedDate: date('reported_date').notNull(),
  incidentLocation: varchar('incident_location', { length: 255 }),
  description: text('description').notNull(),
  reportedByUserId: uuid('reported_by_user_id').references(() => users.id, { onDelete: 'set null' }),
  reportedByEmployeeId: uuid('reported_by_employee_id').references(() => employees.id, { onDelete: 'set null' }),
  reportedByName: varchar('reported_by_name', { length: 150 }),
  locationId: uuid('location_id').references(() => locations.id, { onDelete: 'set null' }),
  departmentId: uuid('department_id').references(() => departments.id, { onDelete: 'set null' }),
  sectionId: uuid('section_id').references(() => sections.id, { onDelete: 'set null' }),
  designationId: uuid('designation_id').references(() => designations.id, { onDelete: 'set null' }),
  positionId: uuid('position_id').references(() => jobPositions.id, { onDelete: 'set null' }),
  reportingManagerId: uuid('reporting_manager_id').references(() => employees.id, { onDelete: 'set null' }),
  witnessesJson: text('witnesses_json'), // JSON array of witnesses
  initialEvidence: text('initial_evidence'),
  supportingDocumentsJson: text('supporting_documents_json'),
  priority: varchar('priority', { length: 20 }).notNull().default('MEDIUM'), // LOW, MEDIUM, HIGH, CRITICAL
  confidentialityLevel: varchar('confidentiality_level', { length: 30 }).notNull().default('CONFIDENTIAL'), // NORMAL, CONFIDENTIAL, HIGHLY_CONFIDENTIAL, RESTRICTED
  assignedHrUserId: uuid('assigned_hr_user_id').references(() => users.id, { onDelete: 'set null' }),
  assignedInvestigatorUserId: uuid('assigned_investigator_user_id').references(() => users.id, { onDelete: 'set null' }),
  status: varchar('status', { length: 30 }).notNull().default('REPORTED'), // DRAFT, REPORTED, UNDER_REVIEW, INVESTIGATION, SHOW_CAUSE_PENDING, RESPONSE_PENDING, HEARING_PENDING, DECISION_PENDING, DECISION_ISSUED, APPEAL_PENDING, RESOLUTION_PENDING, CLOSED, WITHDRAWN, CANCELLED
  currentStage: varchar('current_stage', { length: 40 }).notNull().default('CASE_INITIATION'), // CASE_INITIATION, INITIAL_REVIEW, INVESTIGATION, SHOW_CAUSE, HEARING, DECISION, WARNING_ISSUED, PENALTY_ENFORCED, APPEAL, CLOSED
  finalDecision: varchar('final_decision', { length: 40 }), // NO_VIOLATION_ESTABLISHED, CASE_CLOSED_NO_ACTION, COUNSELLING, WARNING, FINAL_WARNING, PENALTY, SUSPENSION, RECOVERY, OTHER_APPROVED_ACTION, TERMINATION_RECOMMENDATION, REFER_TO_MANAGEMENT
  closureDate: date('closure_date'),
  closureReason: text('closure_reason'),
  closedByUserId: uuid('closed_by_user_id').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
  createdBy: uuid('created_by').references(() => users.id),
});

// 3. Initial Case Review Assessment
export const disciplineInitialReviews = pgTable('discipline_initial_reviews', {
  id: uuid('id').primaryKey().defaultRandom(),
  caseId: uuid('case_id').notNull().references(() => disciplineCases.id, { onDelete: 'cascade' }),
  reviewerUserId: uuid('reviewer_user_id').notNull().references(() => users.id, { onDelete: 'restrict' }),
  reviewDate: date('review_date').notNull(),
  initialAssessment: text('initial_assessment').notNull(),
  allegationSummary: text('allegation_summary'),
  availableEvidence: text('available_evidence'),
  employeeStatus: varchar('employee_status', { length: 50 }),
  relevantPolicies: text('relevant_policies'),
  previousDisciplinaryNoted: boolean('previous_disciplinary_noted').default(false),
  previousDisciplinaryNotes: text('previous_disciplinary_notes'),
  immediateActionRequired: boolean('immediate_action_required').default(false),
  immediateActionDescription: text('immediate_action_description'),
  investigationRequired: boolean('investigation_required').default(false),
  showCauseRequired: boolean('show_cause_required').default(true),
  recommendation: varchar('recommendation', { length: 50 }).notNull(), // NO_ACTION, COUNSELLING, INFORMAL_ACTION, FORMAL_DISCIPLINARY_PROCESS, INVESTIGATION_REQUIRED, REFER_TO_OTHER_MODULE, CLOSE
  recommendationReason: text('recommendation_reason'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
});

// 4. Formal Show Cause Notices
export const disciplineShowCauseNotices = pgTable('discipline_show_cause_notices', {
  id: uuid('id').primaryKey().defaultRandom(),
  noticeNumber: varchar('notice_number', { length: 50 }).notNull(), // SCN-2026-0001
  caseId: uuid('case_id').notNull().references(() => disciplineCases.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'restrict' }),
  noticeDate: date('notice_date').notNull(),
  responseDueDate: date('response_due_date').notNull(),
  subject: varchar('subject', { length: 255 }).notNull(),
  allegations: text('allegations').notNull(),
  factsReliedUpon: text('facts_relied_upon'),
  relevantPolicyReference: text('relevant_policy_reference'),
  requiredResponseNotes: text('required_response_notes'),
  issuedByUserId: uuid('issued_by_user_id').notNull().references(() => users.id, { onDelete: 'restrict' }),
  approvedByUserId: uuid('approved_by_user_id').references(() => users.id, { onDelete: 'set null' }),
  deliveryMethod: varchar('delivery_method', { length: 50 }).notNull().default('IN_HAND'), // IN_HAND, REGISTERED_POST, COURIER, EMAIL, PORTAL
  deliveryDate: date('delivery_date'),
  deliveredBy: varchar('delivered_by', { length: 150 }),
  acknowledgementDate: date('acknowledgement_date'),
  acknowledgedByEmployee: boolean('acknowledged_by_employee').default(false),
  supportingDocumentsJson: text('supporting_documents_json'),
  templateId: uuid('template_id').references(() => documentTemplates.id, { onDelete: 'set null' }),
  status: varchar('status', { length: 30 }).notNull().default('DRAFT'), // DRAFT, APPROVAL_PENDING, APPROVED, ISSUED, ACKNOWLEDGED, RESPONSE_PENDING, RESPONSE_RECEIVED, EXPIRED, WITHDRAWN, CANCELLED
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
});

// 5. Employee Responses
export const disciplineResponses = pgTable('discipline_responses', {
  id: uuid('id').primaryKey().defaultRandom(),
  responseNumber: varchar('response_number', { length: 50 }).notNull(), // RSP-2026-0001
  caseId: uuid('case_id').notNull().references(() => disciplineCases.id, { onDelete: 'cascade' }),
  noticeId: uuid('notice_id').references(() => disciplineShowCauseNotices.id, { onDelete: 'set null' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'restrict' }),
  responseDate: date('response_date').notNull(),
  responseText: text('response_text').notNull(),
  supportingDocumentsJson: text('supporting_documents_json'),
  submittedBy: varchar('submitted_by', { length: 50 }).notNull().default('EMPLOYEE'), // EMPLOYEE, REPRESENTATIVE, HR_ASSISTED
  acknowledgementDate: date('acknowledgement_date'),
  reviewedByUserId: uuid('reviewed_by_user_id').references(() => users.id, { onDelete: 'set null' }),
  reviewDate: date('review_date'),
  reviewComments: text('review_comments'),
  status: varchar('status', { length: 30 }).notNull().default('SUBMITTED'), // DRAFT, SUBMITTED, RECEIVED, UNDER_REVIEW, ACCEPTED, REJECTED, PARTIALLY_ACCEPTED
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
});

// 6. Investigations
export const disciplineInvestigations = pgTable('discipline_investigations', {
  id: uuid('id').primaryKey().defaultRandom(),
  investigationNumber: varchar('investigation_number', { length: 50 }).notNull(), // DINV-2026-0001
  caseId: uuid('case_id').notNull().references(() => disciplineCases.id, { onDelete: 'cascade' }),
  investigatorUserId: uuid('investigator_user_id').notNull().references(() => users.id, { onDelete: 'restrict' }),
  coInvestigatorUserId: uuid('co_investigator_user_id').references(() => users.id, { onDelete: 'set null' }),
  startDate: date('start_date').notNull(),
  expectedCompletionDate: date('expected_completion_date'),
  completionDate: date('completion_date'),
  allegations: text('allegations').notNull(),
  issuesToDetermine: text('issues_to_determine'),
  evidenceSummary: text('evidence_summary'),
  witnessesSummary: text('witnesses_summary'),
  findings: text('findings'),
  recommendations: text('recommendations'),
  recommendedDecision: varchar('recommended_decision', { length: 50 }),
  reportDocumentUrl: text('report_document_url'),
  status: varchar('status', { length: 30 }).notNull().default('ASSIGNED'), // ASSIGNED, IN_PROGRESS, ON_HOLD, COMPLETED, CANCELLED
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
});

// 7. Investigation Interviews
export const disciplineInvestigationInterviews = pgTable('discipline_investigation_interviews', {
  id: uuid('id').primaryKey().defaultRandom(),
  investigationId: uuid('investigation_id').notNull().references(() => disciplineInvestigations.id, { onDelete: 'cascade' }),
  interviewDate: date('interview_date').notNull(),
  interviewTime: varchar('interview_time', { length: 20 }),
  location: varchar('location', { length: 150 }),
  intervieweeType: varchar('interviewee_type', { length: 30 }).notNull().default('EMPLOYEE'), // EMPLOYEE, EXTERNAL_WITNESS, SUPERVISOR, SECURITY_OFFICER, OTHER
  intervieweeEmployeeId: uuid('interviewee_employee_id').references(() => employees.id, { onDelete: 'set null' }),
  intervieweeName: varchar('interviewee_name', { length: 150 }).notNull(),
  interviewerUserId: uuid('interviewer_user_id').notNull().references(() => users.id, { onDelete: 'restrict' }),
  statementNotes: text('statement_notes').notNull(),
  supportingDocumentsJson: text('supporting_documents_json'),
  acknowledgedByInterviewee: boolean('acknowledged_by_interviewee').default(false),
  acknowledgementDate: date('acknowledgement_date'),
  followUpRequired: boolean('follow_up_required').default(false),
  followUpNotes: text('follow_up_notes'),
  confidentialityLevel: varchar('confidentiality_level', { length: 30 }).notNull().default('CONFIDENTIAL'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
});

// 8. Formal Hearings
export const disciplineHearings = pgTable('discipline_hearings', {
  id: uuid('id').primaryKey().defaultRandom(),
  hearingNumber: varchar('hearing_number', { length: 50 }).notNull(), // HRG-2026-0001
  caseId: uuid('case_id').notNull().references(() => disciplineCases.id, { onDelete: 'cascade' }),
  noticeId: uuid('notice_id').references(() => disciplineShowCauseNotices.id, { onDelete: 'set null' }),
  hearingDate: date('hearing_date').notNull(),
  hearingTime: varchar('hearing_time', { length: 20 }).notNull(),
  location: varchar('location', { length: 150 }).notNull(),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'restrict' }),
  hrRepresentativeUserId: uuid('hr_representative_user_id').notNull().references(() => users.id, { onDelete: 'restrict' }),
  managementRepresentativeUserId: uuid('management_representative_user_id').references(() => users.id, { onDelete: 'set null' }),
  investigatorUserId: uuid('investigator_user_id').references(() => users.id, { onDelete: 'set null' }),
  panelMembersJson: text('panel_members_json'),
  agenda: text('agenda').notNull(),
  allegationsDiscussed: text('allegations_discussed'),
  employeeExplanation: text('employee_explanation'),
  evidenceConsidered: text('evidence_considered'),
  questionsAndAnswers: text('questions_and_answers'),
  proceedingsNotes: text('proceedings_notes'),
  supportingDocumentsJson: text('supporting_documents_json'),
  outcomeSummary: text('outcome_summary'),
  nextActionRecommended: varchar('next_action_recommended', { length: 100 }),
  status: varchar('status', { length: 30 }).notNull().default('SCHEDULED'), // SCHEDULED, HELD, ADJOURNED, CANCELLED, COMPLETED
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
});

// 9. Formal Disciplinary Decisions
export const disciplineDecisions = pgTable('discipline_decisions', {
  id: uuid('id').primaryKey().defaultRandom(),
  decisionNumber: varchar('decision_number', { length: 50 }).notNull(), // DCD-2026-0001
  caseId: uuid('case_id').notNull().references(() => disciplineCases.id, { onDelete: 'cascade' }),
  decisionDate: date('decision_date').notNull(),
  decisionMakerUserId: uuid('decision_maker_user_id').notNull().references(() => users.id, { onDelete: 'restrict' }),
  allegationsEstablished: text('allegations_established').notNull(),
  findings: text('findings').notNull(),
  evidenceConsidered: text('evidence_considered'),
  employeeResponseConsidered: text('employee_response_considered'),
  investigationOutcomeConsidered: text('investigation_outcome_considered'),
  decisionType: varchar('decision_type', { length: 50 }).notNull(), // NO_VIOLATION_ESTABLISHED, CASE_CLOSED_NO_ACTION, COUNSELLING, WARNING, FINAL_WARNING, PENALTY, SUSPENSION, RECOVERY, OTHER_APPROVED_ACTION, TERMINATION_RECOMMENDATION, REFER_TO_MANAGEMENT
  reasoning: text('reasoning').notNull(),
  prescribedAction: text('prescribed_action'),
  effectiveDate: date('effective_date').notNull(),
  durationMonths: integer('duration_months'),
  appealAllowed: boolean('appeal_allowed').notNull().default(true),
  appealDeadlineDate: date('appeal_deadline_date'),
  appealProcessInstructions: text('appeal_process_instructions'),
  supportingDocumentUrl: text('supporting_document_url'),
  status: varchar('status', { length: 30 }).notNull().default('ISSUED'), // DRAFT, APPROVAL_PENDING, APPROVED, ISSUED, COMMUNICATED, SUPERSEDED_BY_APPEAL
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
});

// 10. Disciplinary Warnings Ledger
export const disciplineWarnings = pgTable('discipline_warnings', {
  id: uuid('id').primaryKey().defaultRandom(),
  warningNumber: varchar('warning_number', { length: 50 }).notNull(), // WRN-2026-0001
  caseId: uuid('case_id').notNull().references(() => disciplineCases.id, { onDelete: 'cascade' }),
  decisionId: uuid('decision_id').references(() => disciplineDecisions.id, { onDelete: 'set null' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'restrict' }),
  warningType: varchar('warning_type', { length: 50 }).notNull(), // VERBAL_WARNING, WRITTEN_WARNING, FINAL_WRITTEN_WARNING, LETTER_OF_REPRIMAND
  warningDate: date('warning_date').notNull(),
  effectiveDate: date('effective_date').notNull(),
  validityMonths: integer('validity_months').notNull().default(6),
  expiryDate: date('expiry_date'),
  reason: text('reason').notNull(),
  issuedByUserId: uuid('issued_by_user_id').notNull().references(() => users.id, { onDelete: 'restrict' }),
  approvedByUserId: uuid('approved_by_user_id').references(() => users.id, { onDelete: 'set null' }),
  documentUrl: text('document_url'),
  employeeAcknowledged: boolean('employee_acknowledged').default(false),
  acknowledgementDate: date('acknowledgement_date'),
  employeeComments: text('employee_comments'),
  status: varchar('status', { length: 30 }).notNull().default('ACTIVE'), // ACTIVE, EXPIRED, REVOKED_ON_APPEAL, SUPERSEDED
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
});

// 11. Penalties & Corrective Actions
export const disciplinePenalties = pgTable('discipline_penalties', {
  id: uuid('id').primaryKey().defaultRandom(),
  penaltyNumber: varchar('penalty_number', { length: 50 }).notNull(), // PEN-2026-0001
  caseId: uuid('case_id').notNull().references(() => disciplineCases.id, { onDelete: 'cascade' }),
  decisionId: uuid('decision_id').references(() => disciplineDecisions.id, { onDelete: 'set null' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'restrict' }),
  actionType: varchar('action_type', { length: 50 }).notNull(), // COUNSELLING, WRITTEN_WARNING, FINAL_WARNING, TRAINING, CORRECTIVE_ACTION_PLAN, SUSPENSION, RECOVERY, OTHER
  actionTitle: varchar('action_title', { length: 150 }).notNull(),
  description: text('description').notNull(),
  effectiveDate: date('effective_date').notNull(),
  targetCompletionDate: date('target_completion_date'),
  completionDate: date('completion_date'),
  approvedByUserId: uuid('approved_by_user_id').references(() => users.id, { onDelete: 'set null' }),
  completionEvidenceNotes: text('completion_evidence_notes'),
  isPayrollRecovery: boolean('is_payroll_recovery').notNull().default(false),
  payrollRecoveryAmount: numeric('payroll_recovery_amount', { precision: 15, scale: 2 }),
  payrollRecoveryPeriod: varchar('payroll_recovery_period', { length: 30 }),
  payrollAdjustmentId: uuid('payroll_adjustment_id'),
  payrollProcessed: boolean('payroll_processed').notNull().default(false),
  status: varchar('status', { length: 30 }).notNull().default('PENDING'), // PENDING, APPROVED, IN_PROGRESS, COMPLETED, REVOKED_ON_APPEAL, CANCELLED
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
});

// 12. Suspension Records
export const disciplineSuspensions = pgTable('discipline_suspensions', {
  id: uuid('id').primaryKey().defaultRandom(),
  suspensionNumber: varchar('suspension_number', { length: 50 }).notNull(), // SUS-2026-0001
  caseId: uuid('case_id').notNull().references(() => disciplineCases.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'restrict' }),
  startDate: date('start_date').notNull(),
  endDate: date('end_date').notNull(),
  suspensionType: varchar('suspension_type', { length: 40 }).notNull().default('INVESTIGATIVE'), // INVESTIGATIVE, DISCIPLINARY, PRECAUTIONARY
  isPaid: boolean('is_paid').notNull().default(true),
  paidPercentage: numeric('paid_percentage', { precision: 5, scale: 2 }).default('100.00'),
  reason: text('reason').notNull(),
  approvedByUserId: uuid('approved_by_user_id').references(() => users.id, { onDelete: 'set null' }),
  terms: text('terms'),
  returnToDutyDate: date('return_to_duty_date'),
  returnToDutyConfirmed: boolean('return_to_duty_confirmed').default(false),
  supportingDocumentUrl: text('supporting_document_url'),
  status: varchar('status', { length: 30 }).notNull().default('ACTIVE'), // PENDING_APPROVAL, ACTIVE, COMPLETED, LIFTED, REVOKED
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
});

// 13. Disciplinary Appeals
export const disciplineAppeals = pgTable('discipline_appeals', {
  id: uuid('id').primaryKey().defaultRandom(),
  appealNumber: varchar('appeal_number', { length: 50 }).notNull(), // APL-2026-0001
  caseId: uuid('case_id').notNull().references(() => disciplineCases.id, { onDelete: 'cascade' }),
  decisionId: uuid('decision_id').notNull().references(() => disciplineDecisions.id, { onDelete: 'restrict' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'restrict' }),
  appealDate: date('appeal_date').notNull(),
  grounds: text('grounds').notNull(),
  supportingDocumentsJson: text('supporting_documents_json'),
  reviewerUserId: uuid('reviewer_user_id').references(() => users.id, { onDelete: 'set null' }),
  reviewDate: date('review_date'),
  appealOutcome: varchar('appeal_outcome', { length: 50 }), // UPHOLD, MODIFY, REVERSE, REMAND_FOR_REVIEW
  decisionReason: text('decision_reason'),
  modifiedActionDetails: text('modified_action_details'),
  status: varchar('status', { length: 30 }).notNull().default('SUBMITTED'), // DRAFT, SUBMITTED, UNDER_REVIEW, ACCEPTED, PARTIALLY_ACCEPTED, REJECTED, CLOSED, WITHDRAWN
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
});

// 14. Immutable Case Audit History
export const disciplineCaseHistory = pgTable('discipline_case_history', {
  id: uuid('id').primaryKey().defaultRandom(),
  caseId: uuid('case_id').notNull().references(() => disciplineCases.id, { onDelete: 'cascade' }),
  action: varchar('action', { length: 50 }).notNull(),
  title: varchar('title', { length: 150 }).notNull(),
  previousStatus: varchar('previous_status', { length: 50 }),
  newStatus: varchar('new_status', { length: 50 }),
  details: text('details'),
  confidentialityLevel: varchar('confidentiality_level', { length: 30 }).notNull().default('CONFIDENTIAL'),
  actionByUserId: uuid('action_by_user_id').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
});

// 15. Module Configuration & SLA Rules
export const disciplineSettings = pgTable('discipline_settings', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
  defaultResponseWindowDays: integer('default_response_window_days').notNull().default(7),
  defaultInvestigationWindowDays: integer('default_investigation_window_days').notNull().default(14),
  defaultAppealWindowDays: integer('default_appeal_window_days').notNull().default(15),
  warningValidityDefaultMonths: integer('warning_validity_default_months').notNull().default(6),
  finalWarningValidityDefaultMonths: integer('final_warning_validity_default_months').notNull().default(12),
  requireApprovalForSCN: boolean('require_approval_for_scn').notNull().default(true),
  requireApprovalForDecision: boolean('require_approval_for_decision').notNull().default(true),
  confidentialityDefault: varchar('confidentiality_default', { length: 30 }).notNull().default('CONFIDENTIAL'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
  updatedByUserId: uuid('updated_by_user_id').references(() => users.id, { onDelete: 'set null' }),
});

// Drizzle Relations for Phase 14
export const disciplineMisconductCategoriesRelations = relations(disciplineMisconductCategories, ({ one, many }) => ({
  company: one(companies, { fields: [disciplineMisconductCategories.companyId], references: [companies.id] }),
  cases: many(disciplineCases),
}));

export const disciplineCasesRelations = relations(disciplineCases, ({ one, many }) => ({
  company: one(companies, { fields: [disciplineCases.companyId], references: [companies.id] }),
  employee: one(employees, { fields: [disciplineCases.employeeId], references: [employees.id] }),
  category: one(disciplineMisconductCategories, { fields: [disciplineCases.categoryId], references: [disciplineMisconductCategories.id] }),
  location: one(locations, { fields: [disciplineCases.locationId], references: [locations.id] }),
  department: one(departments, { fields: [disciplineCases.departmentId], references: [departments.id] }),
  section: one(sections, { fields: [disciplineCases.sectionId], references: [sections.id] }),
  designation: one(designations, { fields: [disciplineCases.designationId], references: [designations.id] }),
  position: one(jobPositions, { fields: [disciplineCases.positionId], references: [jobPositions.id] }),
  assignedHrUser: one(users, { fields: [disciplineCases.assignedHrUserId], references: [users.id] }),
  assignedInvestigatorUser: one(users, { fields: [disciplineCases.assignedInvestigatorUserId], references: [users.id] }),
  reviews: many(disciplineInitialReviews),
  notices: many(disciplineShowCauseNotices),
  responses: many(disciplineResponses),
  investigations: many(disciplineInvestigations),
  hearings: many(disciplineHearings),
  decisions: many(disciplineDecisions),
  warnings: many(disciplineWarnings),
  penalties: many(disciplinePenalties),
  suspensions: many(disciplineSuspensions),
  appeals: many(disciplineAppeals),
  history: many(disciplineCaseHistory),
}));

export const disciplineInitialReviewsRelations = relations(disciplineInitialReviews, ({ one }) => ({
  case: one(disciplineCases, { fields: [disciplineInitialReviews.caseId], references: [disciplineCases.id] }),
  reviewerUser: one(users, { fields: [disciplineInitialReviews.reviewerUserId], references: [users.id] }),
}));

export const disciplineShowCauseNoticesRelations = relations(disciplineShowCauseNotices, ({ one, many }) => ({
  case: one(disciplineCases, { fields: [disciplineShowCauseNotices.caseId], references: [disciplineCases.id] }),
  employee: one(employees, { fields: [disciplineShowCauseNotices.employeeId], references: [employees.id] }),
  issuedByUser: one(users, { fields: [disciplineShowCauseNotices.issuedByUserId], references: [users.id] }),
  approvedByUser: one(users, { fields: [disciplineShowCauseNotices.approvedByUserId], references: [users.id] }),
  responses: many(disciplineResponses),
}));

export const disciplineResponsesRelations = relations(disciplineResponses, ({ one }) => ({
  case: one(disciplineCases, { fields: [disciplineResponses.caseId], references: [disciplineCases.id] }),
  notice: one(disciplineShowCauseNotices, { fields: [disciplineResponses.noticeId], references: [disciplineShowCauseNotices.id] }),
  employee: one(employees, { fields: [disciplineResponses.employeeId], references: [employees.id] }),
  reviewedByUser: one(users, { fields: [disciplineResponses.reviewedByUserId], references: [users.id] }),
}));

export const disciplineInvestigationsRelations = relations(disciplineInvestigations, ({ one, many }) => ({
  case: one(disciplineCases, { fields: [disciplineInvestigations.caseId], references: [disciplineCases.id] }),
  investigatorUser: one(users, { fields: [disciplineInvestigations.investigatorUserId], references: [users.id] }),
  interviews: many(disciplineInvestigationInterviews),
}));

export const disciplineInvestigationInterviewsRelations = relations(disciplineInvestigationInterviews, ({ one }) => ({
  investigation: one(disciplineInvestigations, { fields: [disciplineInvestigationInterviews.investigationId], references: [disciplineInvestigations.id] }),
  intervieweeEmployee: one(employees, { fields: [disciplineInvestigationInterviews.intervieweeEmployeeId], references: [employees.id] }),
  interviewerUser: one(users, { fields: [disciplineInvestigationInterviews.interviewerUserId], references: [users.id] }),
}));

export const disciplineHearingsRelations = relations(disciplineHearings, ({ one }) => ({
  case: one(disciplineCases, { fields: [disciplineHearings.caseId], references: [disciplineCases.id] }),
  notice: one(disciplineShowCauseNotices, { fields: [disciplineHearings.noticeId], references: [disciplineShowCauseNotices.id] }),
  employee: one(employees, { fields: [disciplineHearings.employeeId], references: [employees.id] }),
  hrRepresentativeUser: one(users, { fields: [disciplineHearings.hrRepresentativeUserId], references: [users.id] }),
}));

export const disciplineDecisionsRelations = relations(disciplineDecisions, ({ one, many }) => ({
  case: one(disciplineCases, { fields: [disciplineDecisions.caseId], references: [disciplineCases.id] }),
  decisionMakerUser: one(users, { fields: [disciplineDecisions.decisionMakerUserId], references: [users.id] }),
  warnings: many(disciplineWarnings),
  penalties: many(disciplinePenalties),
  appeals: many(disciplineAppeals),
}));

export const disciplineWarningsRelations = relations(disciplineWarnings, ({ one }) => ({
  case: one(disciplineCases, { fields: [disciplineWarnings.caseId], references: [disciplineCases.id] }),
  decision: one(disciplineDecisions, { fields: [disciplineWarnings.decisionId], references: [disciplineDecisions.id] }),
  employee: one(employees, { fields: [disciplineWarnings.employeeId], references: [employees.id] }),
  issuedByUser: one(users, { fields: [disciplineWarnings.issuedByUserId], references: [users.id] }),
  approvedByUser: one(users, { fields: [disciplineWarnings.approvedByUserId], references: [users.id] }),
}));

export const disciplinePenaltiesRelations = relations(disciplinePenalties, ({ one }) => ({
  case: one(disciplineCases, { fields: [disciplinePenalties.caseId], references: [disciplineCases.id] }),
  decision: one(disciplineDecisions, { fields: [disciplinePenalties.decisionId], references: [disciplineDecisions.id] }),
  employee: one(employees, { fields: [disciplinePenalties.employeeId], references: [employees.id] }),
  approvedByUser: one(users, { fields: [disciplinePenalties.approvedByUserId], references: [users.id] }),
}));

export const disciplineSuspensionsRelations = relations(disciplineSuspensions, ({ one }) => ({
  case: one(disciplineCases, { fields: [disciplineSuspensions.caseId], references: [disciplineCases.id] }),
  employee: one(employees, { fields: [disciplineSuspensions.employeeId], references: [employees.id] }),
  approvedByUser: one(users, { fields: [disciplineSuspensions.approvedByUserId], references: [users.id] }),
}));

export const disciplineAppealsRelations = relations(disciplineAppeals, ({ one }) => ({
  case: one(disciplineCases, { fields: [disciplineAppeals.caseId], references: [disciplineCases.id] }),
  decision: one(disciplineDecisions, { fields: [disciplineAppeals.decisionId], references: [disciplineDecisions.id] }),
  employee: one(employees, { fields: [disciplineAppeals.employeeId], references: [employees.id] }),
  reviewerUser: one(users, { fields: [disciplineAppeals.reviewerUserId], references: [users.id] }),
}));

export const disciplineCaseHistoryRelations = relations(disciplineCaseHistory, ({ one }) => ({
  case: one(disciplineCases, { fields: [disciplineCaseHistory.caseId], references: [disciplineCases.id] }),
  actionByUser: one(users, { fields: [disciplineCaseHistory.actionByUserId], references: [users.id] }),
}));

export const disciplineSettingsRelations = relations(disciplineSettings, ({ one }) => ({
  company: one(companies, { fields: [disciplineSettings.companyId], references: [companies.id] }),
  updatedByUser: one(users, { fields: [disciplineSettings.updatedByUserId], references: [users.id] }),
}));

// ==========================================
// PHASE 15 — EMPLOYEE LIFECYCLE & SEPARATION MANAGEMENT
// ==========================================

// 1. Separation Cases (Master Case Tracker)
export const separationCases = pgTable('separation_cases', {
  id: uuid('id').primaryKey().defaultRandom(),
  caseNumber: varchar('case_number', { length: 50 }).notNull(), // SEP-2026-0001
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'restrict' }),
  separationType: varchar('separation_type', { length: 50 }).notNull(), // RESIGNATION, TERMINATION, DISMISSAL, RETIREMENT, CONTRACT_EXPIRY, POSITION_ABOLITION
  status: varchar('status', { length: 50 }).notNull().default('SUBMITTED'), // DRAFT, SUBMITTED, UNDER_REVIEW, APPROVAL_PENDING, APPROVED, NOTICE_PERIOD, CLEARANCE_PENDING, SETTLEMENT_PENDING, COMPLETED, REJECTED, WITHDRAWN, CANCELLED
  currentStage: varchar('current_stage', { length: 50 }).notNull().default('INITIATION'), // INITIATION, APPROVAL, NOTICE_PERIOD, EXIT_INTERVIEW, CLEARANCE, FINAL_SETTLEMENT, SETTLEMENT_PAID, CERTIFICATE_ISSUED, CLOSED
  initiationDate: date('initiation_date').notNull(),
  submissionDate: date('submission_date'),
  proposedLastWorkingDate: date('proposed_last_working_date'),
  approvedLastWorkingDate: date('approved_last_working_date'),
  actualLastWorkingDate: date('actual_last_working_date'),
  contractualNoticeDays: integer('contractual_notice_days').default(30),
  noticePeriodServedDays: integer('notice_period_served_days').default(0),
  noticePeriodShortfallDays: integer('notice_period_shortfall_days').default(0),
  noticePeriodWaiverDays: integer('notice_period_waiver_days').default(0),
  noticePeriodTreatment: varchar('notice_period_treatment', { length: 50 }).default('FULL_SERVED'), // FULL_SERVED, PARTIAL_SERVED, WAIVED, SALARY_IN_LIEU, EARLY_RELEASE_APPROVED
  reasonCategory: varchar('reason_category', { length: 100 }), // BETTER_OPPORTUNITY, RELOCATION, HIGHER_EDUCATION, PERSONAL, HEALTH, PERFORMANCE, RESTRUCTURING, DISCIPLINARY, SUPERANNUATION, CONTRACT_ENDED, REDUNDANCY
  reasonDetails: text('reason_details'),
  handoverNotes: text('handover_notes'),
  disciplinaryCaseId: uuid('disciplinary_case_id').references(() => disciplineCases.id, { onDelete: 'set null' }),
  initiatedByUserId: uuid('initiated_by_user_id').references(() => users.id, { onDelete: 'set null' }),
  approvedByUserId: uuid('approved_by_user_id').references(() => users.id, { onDelete: 'set null' }),
  approvalDate: date('approval_date'),
  approvalRemarks: text('approval_remarks'),
  rejectionReason: text('rejection_reason'),
  closedAt: timestamp('closed_at', { withTimezone: true }),
  closedByUserId: uuid('closed_by_user_id').references(() => users.id, { onDelete: 'set null' }),
  supportingDocumentsJson: text('supporting_documents_json'),
  confidentialRemarks: text('confidential_remarks'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
});

// 2. Resignation Requests & Workflow
export const resignationRequests = pgTable('resignation_requests', {
  id: uuid('id').primaryKey().defaultRandom(),
  resignationNumber: varchar('resignation_number', { length: 50 }).notNull(), // RSG-2026-0001
  caseId: uuid('case_id').notNull().references(() => separationCases.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'restrict' }),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  submissionDate: date('submission_date').notNull(),
  proposedLastWorkingDate: date('proposed_last_working_date').notNull(),
  noticePeriodDays: integer('notice_period_days').notNull().default(30),
  reasonCategory: varchar('reason_category', { length: 100 }).notNull(),
  reasonDetails: text('reason_details').notNull(),
  handoverPlan: text('handover_plan'),
  supportingDocUrl: text('supporting_doc_url'),
  status: varchar('status', { length: 50 }).notNull().default('SUBMITTED'), // SUBMITTED, PENDING_MANAGER_APPROVAL, PENDING_HR_APPROVAL, APPROVED, REJECTED, WITHDRAWAL_REQUESTED, WITHDRAWN
  managerDecision: varchar('manager_decision', { length: 30 }), // APPROVED, REJECTED, NEGOTIATE_LWD
  managerDecisionDate: date('manager_decision_date'),
  managerRemarks: text('manager_remarks'),
  managerProposedLwd: date('manager_proposed_lwd'),
  hrDecision: varchar('hr_decision', { length: 30 }), // APPROVED, REJECTED
  hrDecisionDate: date('hr_decision_date'),
  hrRemarks: text('hr_remarks'),
  isWithdrawalRequested: boolean('is_withdrawal_requested').default(false),
  withdrawalReason: text('withdrawal_reason'),
  withdrawnAt: timestamp('withdrawn_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
});

// 3. Early Release Requests
export const separationEarlyReleases = pgTable('separation_early_releases', {
  id: uuid('id').primaryKey().defaultRandom(),
  requestNumber: varchar('request_number', { length: 50 }).notNull(), // ERL-2026-0001
  caseId: uuid('case_id').notNull().references(() => separationCases.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'restrict' }),
  requestDate: date('request_date').notNull(),
  originalApprovedLwd: date('original_approved_lwd').notNull(),
  requestedEarlyReleaseDate: date('requested_early_release_date').notNull(),
  approvedEarlyReleaseDate: date('approved_early_release_date'),
  noticeShortfallDays: integer('notice_shortfall_days').notNull().default(0),
  proposedTreatment: varchar('proposed_treatment', { length: 50 }).notNull().default('WAIVED_NO_RECOVERY'), // WAIVED_NO_RECOVERY, SALARY_IN_LIEU_RECOVERY, DEDUCT_FROM_LEAVE, OTHER
  reason: text('reason').notNull(),
  financialImpactEstimated: numeric('financial_impact_estimated', { precision: 12, scale: 2 }).default('0.00'),
  status: varchar('status', { length: 30 }).notNull().default('REQUESTED'), // REQUESTED, APPROVED, REJECTED, CANCELLED
  approverUserId: uuid('approver_user_id').references(() => users.id, { onDelete: 'set null' }),
  approvalDate: date('approval_date'),
  remarks: text('remarks'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
});

// 4. Notice Period & Salary in Lieu Calculations
export const separationNoticeCalculations = pgTable('separation_notice_calculations', {
  id: uuid('id').primaryKey().defaultRandom(),
  caseId: uuid('case_id').notNull().references(() => separationCases.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'restrict' }),
  calculationDate: date('calculation_date').notNull(),
  noticeDirection: varchar('notice_direction', { length: 50 }).notNull(), // EMPLOYEE_OWES_COMPANY, COMPANY_PAYS_EMPLOYEE, WAIVED
  contractualDays: integer('contractual_days').notNull(),
  servedDays: integer('served_days').notNull().default(0),
  unservedDays: integer('unserved_days').notNull().default(0),
  waivedDays: integer('waived_days').notNull().default(0),
  salaryBasis: varchar('salary_basis', { length: 30 }).notNull().default('GROSS_SALARY'), // GROSS_SALARY, BASIC_SALARY, CUSTOM
  monthlySalaryAmount: numeric('monthly_salary_amount', { precision: 12, scale: 2 }).notNull().default('0.00'),
  perDayRate: numeric('per_day_rate', { precision: 12, scale: 2 }).notNull().default('0.00'),
  totalCalculatedAmount: numeric('total_calculated_amount', { precision: 12, scale: 2 }).notNull().default('0.00'),
  finalPayableOrRecoverableAmount: numeric('final_payable_or_recoverable_amount', { precision: 12, scale: 2 }).notNull().default('0.00'),
  isWaiverApproved: boolean('is_waiver_approved').default(false),
  waiverApprovedByUserId: uuid('waiver_approved_by_user_id').references(() => users.id, { onDelete: 'set null' }),
  waiverReason: text('waiver_reason'),
  status: varchar('status', { length: 30 }).notNull().default('DRAFT'), // DRAFT, APPROVED, INCLUDED_IN_SETTLEMENT, DISCARDED
  remarks: text('remarks'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
});

// 5. Exit Interviews
export const separationExitInterviews = pgTable('separation_exit_interviews', {
  id: uuid('id').primaryKey().defaultRandom(),
  caseId: uuid('case_id').notNull().references(() => separationCases.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'restrict' }),
  interviewDate: date('interview_date'),
  interviewerUserId: uuid('interviewer_user_id').references(() => users.id, { onDelete: 'set null' }),
  isDeclined: boolean('is_declined').default(false),
  declineReason: text('decline_reason'),
  primaryLeavingReason: varchar('primary_leaving_reason', { length: 150 }),
  newEmployer: varchar('new_employer', { length: 150 }),
  newSalaryHikePct: numeric('new_salary_hike_pct', { precision: 5, scale: 2 }),
  ratingJobSatisfaction: integer('rating_job_satisfaction').default(3), // 1 - 5
  ratingManagementSupport: integer('rating_management_support').default(3),
  ratingCompensation: integer('rating_compensation').default(3),
  ratingWorkLifeBalance: integer('rating_work_life_balance').default(3),
  ratingCulture: integer('rating_culture').default(3),
  ratingCareerGrowth: integer('rating_career_growth').default(3),
  feedbackManagement: text('feedback_management'),
  feedbackTeam: text('feedback_team'),
  feedbackWorkingConditions: text('feedback_working_conditions'),
  feedbackSuggestions: text('feedback_suggestions'),
  wouldRecommendCompany: boolean('would_recommend_company').default(true),
  wouldRejoin: boolean('would_rejoin').default(true),
  status: varchar('status', { length: 30 }).notNull().default('SCHEDULED'), // SCHEDULED, COMPLETED, DECLINED, SKIPPED
  confidentiality: varchar('confidentiality', { length: 30 }).default('HR_ONLY'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
});

// 6. Clearance Department Definitions
export const separationClearanceDepartments = pgTable('separation_clearance_departments', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').references(() => companies.id, { onDelete: 'cascade' }),
  departmentCode: varchar('department_code', { length: 50 }).notNull(), // HR, IT, ACCOUNTS, ADMIN, STORES, SECURITY, ASSETS, LINE_MANAGER
  departmentName: varchar('department_name', { length: 150 }).notNull(),
  defaultAssigneeRole: varchar('default_assignee_role', { length: 50 }),
  standardChecklistJson: text('standard_checklist_json'),
  displayOrder: integer('display_order').default(1),
  isActive: boolean('is_active').default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
});

// 7. Clearance Tasks (Department Level Checklist)
export const separationClearanceTasks = pgTable('separation_clearance_tasks', {
  id: uuid('id').primaryKey().defaultRandom(),
  caseId: uuid('case_id').notNull().references(() => separationCases.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'restrict' }),
  departmentCode: varchar('department_code', { length: 50 }).notNull(), // HR, IT, ACCOUNTS, ADMIN, STORES, SECURITY, ASSETS, LINE_MANAGER
  departmentName: varchar('department_name', { length: 150 }).notNull(),
  taskDescription: text('task_description').notNull(),
  assignedUserId: uuid('assigned_user_id').references(() => users.id, { onDelete: 'set null' }),
  isMandatory: boolean('is_mandatory').default(true),
  status: varchar('status', { length: 50 }).notNull().default('PENDING'), // PENDING, IN_PROGRESS, CLEARED, NOT_APPLICABLE, ISSUE_REPORTED, REQUIRES_REVIEW, REJECTED
  clearedByUserId: uuid('cleared_by_user_id').references(() => users.id, { onDelete: 'set null' }),
  clearedAt: timestamp('cleared_at', { withTimezone: true }),
  issuesReported: text('issues_reported'),
  recoveryAmountAssessed: numeric('recovery_amount_assessed', { precision: 12, scale: 2 }).default('0.00'),
  supportingDocUrl: text('supporting_doc_url'),
  remarks: text('remarks'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
});

// 8. Final Settlements Ledger
export const separationFinalSettlements = pgTable('separation_final_settlements', {
  id: uuid('id').primaryKey().defaultRandom(),
  settlementNumber: varchar('settlement_number', { length: 50 }).notNull(), // SET-2026-0001
  caseId: uuid('case_id').notNull().references(() => separationCases.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'restrict' }),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  settlementDate: date('settlement_date').notNull(),
  lastWorkingDate: date('last_working_date').notNull(),
  payableDays: integer('payable_days').notNull().default(0),
  basicSalaryRate: numeric('basic_salary_rate', { precision: 12, scale: 2 }).notNull().default('0.00'),
  grossSalaryRate: numeric('gross_salary_rate', { precision: 12, scale: 2 }).notNull().default('0.00'),
  // Payables
  salaryPayableAmount: numeric('salary_payable_amount', { precision: 12, scale: 2 }).notNull().default('0.00'),
  leaveEncashmentDays: numeric('leave_encashment_days', { precision: 6, scale: 2 }).default('0.00'),
  leaveEncashmentRate: numeric('leave_encashment_rate', { precision: 12, scale: 2 }).default('0.00'),
  leaveEncashmentAmount: numeric('leave_encashment_amount', { precision: 12, scale: 2 }).default('0.00'),
  overtimeHours: numeric('overtime_hours', { precision: 6, scale: 2 }).default('0.00'),
  overtimeAmount: numeric('overtime_amount', { precision: 12, scale: 2 }).default('0.00'),
  bonusGratuityAmount: numeric('bonus_gratuity_amount', { precision: 12, scale: 2 }).default('0.00'),
  noticePayableAmount: numeric('notice_payable_amount', { precision: 12, scale: 2 }).default('0.00'),
  otherPayablesJson: text('other_payables_json'),
  totalPayablesAmount: numeric('total_payables_amount', { precision: 12, scale: 2 }).notNull().default('0.00'),
  // Recoveries / Deductions
  outstandingLoanDeduction: numeric('outstanding_loan_deduction', { precision: 12, scale: 2 }).default('0.00'),
  salaryAdvanceDeduction: numeric('salary_advance_deduction', { precision: 12, scale: 2 }).default('0.00'),
  noticeShortfallRecovery: numeric('notice_shortfall_recovery', { precision: 12, scale: 2 }).default('0.00'),
  assetDamageRecovery: numeric('asset_damage_recovery', { precision: 12, scale: 2 }).default('0.00'),
  unpaidAbsenceDeduction: numeric('unpaid_absence_deduction', { precision: 12, scale: 2 }).default('0.00'),
  taxDeduction: numeric('tax_deduction', { precision: 12, scale: 2 }).default('0.00'),
  otherDeductionsJson: text('other_deductions_json'),
  totalDeductionsAmount: numeric('total_deductions_amount', { precision: 12, scale: 2 }).notNull().default('0.00'),
  // Net
  netSettlementAmount: numeric('net_settlement_amount', { precision: 12, scale: 2 }).notNull().default('0.00'),
  status: varchar('status', { length: 50 }).notNull().default('DRAFT'), // DRAFT, VERIFIED_BY_HR, APPROVAL_PENDING, APPROVED, PAYMENT_PROCESSED, DISCARDED
  verifiedByUserId: uuid('verified_by_user_id').references(() => users.id, { onDelete: 'set null' }),
  verifiedAt: timestamp('verified_at', { withTimezone: true }),
  approvedByUserId: uuid('approved_by_user_id').references(() => users.id, { onDelete: 'set null' }),
  approvedAt: timestamp('approved_at', { withTimezone: true }),
  // Payment info
  paymentDate: date('payment_date'),
  paymentMode: varchar('payment_mode', { length: 50 }), // ONLINE_TRANSFER, CHEQUE, CASH
  paymentReference: varchar('payment_reference', { length: 100 }),
  disbursementBankName: varchar('disbursement_bank_name', { length: 150 }),
  paymentNotes: text('payment_notes'),
  paidByUserId: uuid('paid_by_user_id').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
});

// 9. Service / Experience Certificates Ledger
export const separationCertificates = pgTable('separation_certificates', {
  id: uuid('id').primaryKey().defaultRandom(),
  certificateNumber: varchar('certificate_number', { length: 50 }).notNull(), // CERT-2026-0001
  caseId: uuid('case_id').notNull().references(() => separationCases.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'restrict' }),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  certificateType: varchar('certificate_type', { length: 50 }).notNull().default('EXPERIENCE_CERTIFICATE'), // EXPERIENCE_CERTIFICATE, SERVICE_CERTIFICATE, RELIEVING_LETTER
  issueDate: date('issue_date').notNull(),
  employeeName: varchar('employee_name', { length: 250 }).notNull(),
  designation: varchar('designation', { length: 150 }).notNull(),
  department: varchar('department', { length: 150 }).notNull(),
  dateOfJoining: date('date_of_joining').notNull(),
  dateOfLeaving: date('date_of_leaving').notNull(),
  conductStatement: text('conduct_statement').default('During their tenure with us, their conduct and performance were found satisfactory.'),
  signatoryName: varchar('signatory_name', { length: 150 }).notNull(),
  signatoryTitle: varchar('signatory_title', { length: 150 }).notNull(),
  certificateBody: text('certificate_body').notNull(),
  status: varchar('status', { length: 30 }).notNull().default('ISSUED'), // DRAFT, ISSUED, REVOKED
  issuedByUserId: uuid('issued_by_user_id').references(() => users.id, { onDelete: 'set null' }),
  documentUrl: text('document_url'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
});

// 10. Separation Case History / Audit Trail
export const separationCaseHistory = pgTable('separation_case_history', {
  id: uuid('id').primaryKey().defaultRandom(),
  caseId: uuid('case_id').notNull().references(() => separationCases.id, { onDelete: 'cascade' }),
  action: varchar('action', { length: 100 }).notNull(),
  title: varchar('title', { length: 150 }).notNull(),
  previousStatus: varchar('previous_status', { length: 50 }),
  newStatus: varchar('new_status', { length: 50 }),
  details: text('details'),
  actionByUserId: uuid('action_by_user_id').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
});

// 11. Separation Settings
export const separationSettings = pgTable('separation_settings', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').references(() => companies.id, { onDelete: 'cascade' }),
  defaultNoticeDaysPermanent: integer('default_notice_days_permanent').default(30),
  defaultNoticeDaysProbation: integer('default_notice_days_probation').default(14),
  defaultNoticeDaysContract: integer('default_notice_days_contract').default(30),
  defaultNoticeDaysExecutive: integer('default_notice_days_executive').default(60),
  salaryBasisForNoticeInLieu: varchar('salary_basis_for_notice_in_lieu', { length: 30 }).default('GROSS_SALARY'), // GROSS_SALARY, BASIC_SALARY
  leaveEncashmentFormula: varchar('leave_encashment_formula', { length: 50 }).default('GROSS_SALARY_DIV_30'), // BASIC_SALARY_DIV_30, GROSS_SALARY_DIV_30
  retirementAgeMale: integer('retirement_age_male').default(60),
  retirementAgeFemale: integer('retirement_age_female').default(60),
  requireClearanceBeforeSettlement: boolean('require_clearance_before_settlement').default(true),
  requireExitInterview: boolean('require_exit_interview').default(true),
  updatedByUserId: uuid('updated_by_user_id').references(() => users.id, { onDelete: 'set null' }),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
});

// Drizzle Relations for Separation tables
export const separationCasesRelations = relations(separationCases, ({ one, many }) => ({
  company: one(companies, { fields: [separationCases.companyId], references: [companies.id] }),
  employee: one(employees, { fields: [separationCases.employeeId], references: [employees.id] }),
  disciplinaryCase: one(disciplineCases, { fields: [separationCases.disciplinaryCaseId], references: [disciplineCases.id] }),
  initiatedByUser: one(users, { fields: [separationCases.initiatedByUserId], references: [users.id] }),
  approvedByUser: one(users, { fields: [separationCases.approvedByUserId], references: [users.id] }),
  closedByUser: one(users, { fields: [separationCases.closedByUserId], references: [users.id] }),
  resignationRequests: many(resignationRequests),
  earlyReleases: many(separationEarlyReleases),
  noticeCalculations: many(separationNoticeCalculations),
  exitInterviews: many(separationExitInterviews),
  clearanceTasks: many(separationClearanceTasks),
  finalSettlements: many(separationFinalSettlements),
  certificates: many(separationCertificates),
  history: many(separationCaseHistory),
}));

export const resignationRequestsRelations = relations(resignationRequests, ({ one }) => ({
  case: one(separationCases, { fields: [resignationRequests.caseId], references: [separationCases.id] }),
  employee: one(employees, { fields: [resignationRequests.employeeId], references: [employees.id] }),
  company: one(companies, { fields: [resignationRequests.companyId], references: [companies.id] }),
}));

export const separationEarlyReleasesRelations = relations(separationEarlyReleases, ({ one }) => ({
  case: one(separationCases, { fields: [separationEarlyReleases.caseId], references: [separationCases.id] }),
  employee: one(employees, { fields: [separationEarlyReleases.employeeId], references: [employees.id] }),
  approverUser: one(users, { fields: [separationEarlyReleases.approverUserId], references: [users.id] }),
}));

export const separationNoticeCalculationsRelations = relations(separationNoticeCalculations, ({ one }) => ({
  case: one(separationCases, { fields: [separationNoticeCalculations.caseId], references: [separationCases.id] }),
  employee: one(employees, { fields: [separationNoticeCalculations.employeeId], references: [employees.id] }),
  waiverApprovedByUser: one(users, { fields: [separationNoticeCalculations.waiverApprovedByUserId], references: [users.id] }),
}));

export const separationExitInterviewsRelations = relations(separationExitInterviews, ({ one }) => ({
  case: one(separationCases, { fields: [separationExitInterviews.caseId], references: [separationCases.id] }),
  employee: one(employees, { fields: [separationExitInterviews.employeeId], references: [employees.id] }),
  interviewerUser: one(users, { fields: [separationExitInterviews.interviewerUserId], references: [users.id] }),
}));

export const separationClearanceTasksRelations = relations(separationClearanceTasks, ({ one }) => ({
  case: one(separationCases, { fields: [separationClearanceTasks.caseId], references: [separationCases.id] }),
  employee: one(employees, { fields: [separationClearanceTasks.employeeId], references: [employees.id] }),
  assignedUser: one(users, { fields: [separationClearanceTasks.assignedUserId], references: [users.id] }),
  clearedByUser: one(users, { fields: [separationClearanceTasks.clearedByUserId], references: [users.id] }),
}));

export const separationFinalSettlementsRelations = relations(separationFinalSettlements, ({ one }) => ({
  case: one(separationCases, { fields: [separationFinalSettlements.caseId], references: [separationCases.id] }),
  employee: one(employees, { fields: [separationFinalSettlements.employeeId], references: [employees.id] }),
  company: one(companies, { fields: [separationFinalSettlements.companyId], references: [companies.id] }),
  verifiedByUser: one(users, { fields: [separationFinalSettlements.verifiedByUserId], references: [users.id] }),
  approvedByUser: one(users, { fields: [separationFinalSettlements.approvedByUserId], references: [users.id] }),
  paidByUser: one(users, { fields: [separationFinalSettlements.paidByUserId], references: [users.id] }),
}));

export const separationCertificatesRelations = relations(separationCertificates, ({ one }) => ({
  case: one(separationCases, { fields: [separationCertificates.caseId], references: [separationCases.id] }),
  employee: one(employees, { fields: [separationCertificates.employeeId], references: [employees.id] }),
  company: one(companies, { fields: [separationCertificates.companyId], references: [companies.id] }),
  issuedByUser: one(users, { fields: [separationCertificates.issuedByUserId], references: [users.id] }),
}));

export const separationCaseHistoryRelations = relations(separationCaseHistory, ({ one }) => ({
  case: one(separationCases, { fields: [separationCaseHistory.caseId], references: [separationCases.id] }),
  actionByUser: one(users, { fields: [separationCaseHistory.actionByUserId], references: [users.id] }),
}));

export const separationSettingsRelations = relations(separationSettings, ({ one }) => ({
  company: one(companies, { fields: [separationSettings.companyId], references: [companies.id] }),
  updatedByUser: one(users, { fields: [separationSettings.updatedByUserId], references: [users.id] }),
}));

// ============================================================================
// PHASE 16 — STATUTORY & LEGAL COMPLIANCE MANAGEMENT
// ============================================================================

// 1. Compliance Jurisdictions (Punjab, KP, ICT, Federal, etc.)
export const complianceJurisdictions = pgTable('compliance_jurisdictions', {
  id: uuid('id').primaryKey().defaultRandom(),
  code: varchar('code', { length: 50 }).notNull(), // PUNJAB, KHYBER_PAKHTUNKHWA, ISLAMABAD_CAPITAL_TERRITORY, FEDERAL
  name: varchar('name', { length: 150 }).notNull(),
  country: varchar('country', { length: 50 }).default('Pakistan'),
  description: text('description'),
  isActive: boolean('is_active').default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
});

// 2. Compliance Establishments (Factories, Plants, Offices, Shops, Warehouses)
export const complianceEstablishments = pgTable('compliance_establishments', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
  locationId: uuid('location_id').references(() => locations.id, { onDelete: 'set null' }),
  establishmentCode: varchar('establishment_code', { length: 50 }).notNull(),
  establishmentName: varchar('establishment_name', { length: 150 }).notNull(),
  establishmentType: varchar('establishment_type', { length: 50 }).notNull(), // MANUFACTURING_PLANT, COMMERCIAL_ESTABLISHMENT, RETAIL_SHOP, OFFICE, WAREHOUSE, OTHER
  jurisdictionCode: varchar('jurisdiction_code', { length: 50 }).notNull(), // PUNJAB, KHYBER_PAKHTUNKHWA, ISLAMABAD_CAPITAL_TERRITORY, FEDERAL
  businessActivity: varchar('business_activity', { length: 255 }),
  factoryRegistrationNo: varchar('factory_registration_no', { length: 100 }),
  labourDeptRegNo: varchar('labour_dept_reg_no', { length: 100 }),
  eobiRegNo: varchar('eobi_reg_no', { length: 100 }),
  socialSecurityRegNo: varchar('social_security_reg_no', { length: 100 }),
  socialSecurityInstitution: varchar('social_security_institution', { length: 50 }).default('PESSI'), // PESSI, KPK_ESSI, IESSI, OTHER
  professionalTaxRegNo: varchar('professional_tax_reg_no', { length: 100 }),
  fbrNtn: varchar('fbr_ntn', { length: 50 }),
  fbrStrn: varchar('fbr_strn', { length: 50 }),
  standingOrdersApplicable: boolean('standing_orders_applicable').default(true),
  factoryActApplicable: boolean('factory_act_applicable').default(true),
  shopsActApplicable: boolean('shops_act_applicable').default(false),
  effectiveDate: date('effective_date'),
  status: varchar('status', { length: 30 }).default('ACTIVE'), // ACTIVE, INACTIVE, UNDER_INSPECTION
  notes: text('notes'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
});

// 3. Legal & Regulatory Register (Acts, Rules, Gazettes, Amendments)
export const complianceLegalRegister = pgTable('compliance_legal_register', {
  id: uuid('id').primaryKey().defaultRandom(),
  lawActName: varchar('law_act_name', { length: 255 }).notNull(),
  rulesRegulations: varchar('rules_regulations', { length: 255 }),
  category: varchar('category', { length: 60 }).notNull(), // EOBI, SOCIAL_SECURITY, INCOME_TAX, PROFESSIONAL_TAX, LABOUR_LAWS, MINIMUM_WAGE, WORKING_HOURS_OVERTIME, LEAVE_RULES, CHILD_LABOUR, EMPLOYMENT_CONTRACTS, FACTORY_RULES, SHOPS_COMMERCIAL, HEALTH_SAFETY, OTHER
  issuingAuthority: varchar('issuing_authority', { length: 150 }).notNull(),
  jurisdictionCode: varchar('jurisdiction_code', { length: 50 }).notNull(), // FEDERAL, PUNJAB, KHYBER_PAKHTUNKHWA, ISLAMABAD_CAPITAL_TERRITORY, ALL
  relevantSectionRule: varchar('relevant_section_rule', { length: 150 }),
  gazetteReference: varchar('gazette_reference', { length: 150 }),
  publicationDate: date('publication_date'),
  commencementDate: date('commencement_date'),
  effectiveDate: date('effective_date').notNull(),
  expiryDate: date('expiry_date'),
  complianceRequirement: text('compliance_requirement').notNull(),
  responsibleDepartment: varchar('responsible_department', { length: 100 }).default('HR & Legal'),
  complianceFrequency: varchar('compliance_frequency', { length: 50 }).default('MONTHLY'), // MONTHLY, QUARTERLY, ANNUAL, EVENT_DRIVEN, CONTINUOUS
  verificationStatus: varchar('verification_status', { length: 50 }).default('VERIFIED'), // DRAFT, UNDER_REVIEW, VERIFIED, SUPERSEDED
  lastReviewedDate: date('last_reviewed_date'),
  reviewedByUserId: uuid('reviewed_by_user_id').references(() => users.id, { onDelete: 'set null' }),
  documentUrl: text('document_url'),
  notes: text('notes'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
});

// 4. Compliance Applicability Rules (Tests, Limits & Thresholds)
export const complianceApplicabilityRules = pgTable('compliance_applicability_rules', {
  id: uuid('id').primaryKey().defaultRandom(),
  ruleName: varchar('rule_name', { length: 150 }).notNull(),
  legalRegisterId: uuid('legal_register_id').references(() => complianceLegalRegister.id, { onDelete: 'set null' }),
  companyId: uuid('company_id').references(() => companies.id, { onDelete: 'cascade' }),
  establishmentType: varchar('establishment_type', { length: 50 }).default('ALL'), // ALL or specific
  jurisdictionCode: varchar('jurisdiction_code', { length: 50 }).default('ALL'), // ALL or specific
  employeeCategory: varchar('employee_category', { length: 50 }).default('ALL'), // ALL, MANAGEMENT, STAFF, FACTORY_WORKER, CONTRACTOR, APPRENTICE
  complianceTest: varchar('compliance_test', { length: 100 }).notNull(), // MINIMUM_WAGE_CHECK, MAX_DAILY_HOURS, MAX_WEEKLY_HOURS, OVERTIME_MULTIPLIER, EOBI_REGISTRATION, SOCIAL_SECURITY_REGISTRATION, TAX_WITHHOLDING, ANNUAL_LEAVE_ENTITLEMENT, CONTRACT_EXECUTION, MINIMUM_AGE_VERIFICATION
  thresholdValue: numeric('threshold_value', { precision: 15, scale: 2 }),
  thresholdUnit: varchar('threshold_unit', { length: 50 }), // PKR_PER_MONTH, HOURS_PER_DAY, HOURS_PER_WEEK, MULTIPLIER, YEARS_OF_AGE, DAYS_PER_YEAR
  effectiveFrom: date('effective_from').notNull(),
  effectiveTo: date('effective_to'),
  severity: varchar('severity', { length: 30 }).default('HIGH'), // LOW, MEDIUM, HIGH, CRITICAL
  isExempted: boolean('is_exempted').default(false),
  exemptionReason: text('exemption_reason'),
  isActive: boolean('is_active').default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
});

// 5. Compliance Payment References (Challan & CPR reconciliation for EOBI, PESSI, Tax, Prof Tax)
export const compliancePaymentReferences = pgTable('compliance_payment_references', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
  establishmentId: uuid('establishment_id').references(() => complianceEstablishments.id, { onDelete: 'set null' }),
  statutoryCategory: varchar('statutory_category', { length: 50 }).notNull(), // EOBI, SOCIAL_SECURITY, INCOME_TAX, PROFESSIONAL_TAX
  fiscalYear: varchar('fiscal_year', { length: 30 }),
  periodMonth: varchar('period_month', { length: 30 }).notNull(), // e.g. '2026-10' or 'October 2026'
  bankName: varchar('bank_name', { length: 150 }),
  challanNumber: varchar('challan_number', { length: 100 }),
  cprOrRefNumber: varchar('cpr_or_ref_number', { length: 100 }),
  paymentDate: date('payment_date'),
  dueDate: date('due_date'),
  calculatedLiability: numeric('calculated_liability', { precision: 15, scale: 2 }).default('0.00'),
  amountPaid: numeric('amount_paid', { precision: 15, scale: 2 }).notNull().default('0.00'),
  varianceAmount: numeric('variance_amount', { precision: 15, scale: 2 }).default('0.00'),
  paymentEvidenceUrl: text('payment_evidence_url'),
  reconciliationStatus: varchar('reconciliation_status', { length: 50 }).default('RECONCILED'), // RECONCILED, VARIANCE_DETECTED, PENDING_VERIFICATION, UNPAID, PARTIAL
  verifiedByUserId: uuid('verified_by_user_id').references(() => users.id, { onDelete: 'set null' }),
  verifiedAt: timestamp('verified_at', { withTimezone: true }),
  notes: text('notes'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
});

// 6. Government Notices (EOBI, PESSI, FBR, Labour Dept, Factory Inspectorate)
export const complianceGovernmentNotices = pgTable('compliance_government_notices', {
  id: uuid('id').primaryKey().defaultRandom(),
  noticeReferenceNo: varchar('notice_reference_no', { length: 100 }).notNull(),
  issuingAuthority: varchar('issuing_authority', { length: 150 }).notNull(), // EOBI, PESSI, KPK_ESSI, FBR, LABOUR_DEPARTMENT, FACTORY_INSPECTORATE, MINIMUM_WAGES_BOARD, PROVINCIAL_EXCISE, OTHER
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
  establishmentId: uuid('establishment_id').references(() => complianceEstablishments.id, { onDelete: 'set null' }),
  noticeType: varchar('notice_type', { length: 100 }).notNull(), // SHOW_CAUSE, INFORMATION_REQUEST, AUDIT_NOTICE, ARREARS_DEMAND, INSPECTION_CALL, PENALTY_NOTICE, ROUTINE_INQUIRY, SUMMONS
  dateIssued: date('date_issued'),
  dateReceived: date('date_received').notNull(),
  responseDueDate: date('response_due_date').notNull(),
  subject: varchar('subject', { length: 255 }).notNull(),
  relevantLaw: varchar('relevant_law', { length: 255 }),
  noticeDescription: text('notice_description').notNull(),
  responsibleDepartment: varchar('responsible_department', { length: 100 }).default('Legal & Compliance'),
  assignedUserId: uuid('assigned_user_id').references(() => users.id, { onDelete: 'set null' }),
  status: varchar('status', { length: 50 }).default('RECEIVED'), // RECEIVED, UNDER_REVIEW, RESPONSE_DRAFTED, RESPONSE_SUBMITTED, ACKNOWLEDGEMENT_RECEIVED, RESOLVED, CLOSED, ESCALATED
  responseDetails: text('response_details'),
  responseSubmissionDate: date('response_submission_date'),
  submissionReference: varchar('submission_reference', { length: 100 }),
  acknowledgementProofUrl: text('acknowledgement_proof_url'),
  noticeDocumentUrl: text('notice_document_url'),
  closureDate: date('closure_date'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
});

// 7. Labour Inspections & Regulatory Audits
export const complianceLabourInspections = pgTable('compliance_labour_inspections', {
  id: uuid('id').primaryKey().defaultRandom(),
  inspectionReference: varchar('inspection_reference', { length: 100 }).notNull(),
  inspectingAuthority: varchar('inspecting_authority', { length: 150 }).notNull(), // LABOUR_DEPARTMENT, FACTORY_INSPECTORATE, EOBI, SOCIAL_SECURITY, FIRE_CIVIL_DEFENSE, OTHER
  inspectorName: varchar('inspector_name', { length: 150 }),
  inspectorDesignation: varchar('inspector_designation', { length: 150 }),
  inspectionDate: date('inspection_date').notNull(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
  establishmentId: uuid('establishment_id').references(() => complianceEstablishments.id, { onDelete: 'set null' }),
  inspectionType: varchar('inspection_type', { length: 100 }).notNull(), // ROUTINE_LABOUR, FACTORY_SAFETY, WAGES_BENEFITS, MINIMUM_AGE_VERIFICATION, ACCIDENT_INQUIRY, SPECIAL
  areasInspected: text('areas_inspected'),
  observations: text('observations'),
  nonComplianceFindings: text('non_compliance_findings'),
  targetCompletionDate: date('target_completion_date'),
  status: varchar('status', { length: 50 }).default('FINDINGS_ISSUED'), // SCHEDULED, IN_PROGRESS, FINDINGS_ISSUED, ACTION_PLAN_SUBMITTED, CLEARED, CLOSED
  reportDocumentUrl: text('report_document_url'),
  closureDate: date('closure_date'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
});

// 8. Corrective Actions (CAPA)
export const complianceCorrectiveActions = pgTable('compliance_corrective_actions', {
  id: uuid('id').primaryKey().defaultRandom(),
  inspectionId: uuid('inspection_id').references(() => complianceLabourInspections.id, { onDelete: 'cascade' }),
  noticeId: uuid('notice_id').references(() => complianceGovernmentNotices.id, { onDelete: 'cascade' }),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
  findingDescription: text('finding_description').notNull(),
  riskSeverity: varchar('risk_severity', { length: 30 }).default('MEDIUM'), // LOW, MEDIUM, HIGH, CRITICAL
  requiredAction: text('required_action').notNull(),
  assignedUserId: uuid('assigned_user_id').references(() => users.id, { onDelete: 'set null' }),
  targetDate: date('target_date').notNull(),
  completionDate: date('completion_date'),
  status: varchar('status', { length: 50 }).default('OPEN'), // OPEN, IN_PROGRESS, RESOLVED, VERIFIED, OVERDUE
  evidenceOfCorrection: text('evidence_of_correction'),
  evidenceDocumentUrl: text('evidence_document_url'),
  verifiedByUserId: uuid('verified_by_user_id').references(() => users.id, { onDelete: 'set null' }),
  verifiedAt: timestamp('verified_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
});

// 9. Legal Case Records (Labour Court, NIRC, Claims, Writ Petitions)
export const complianceLegalCases = pgTable('compliance_legal_cases', {
  id: uuid('id').primaryKey().defaultRandom(),
  caseReference: varchar('case_reference', { length: 100 }).notNull(), // Suit / Case No
  caseTitle: varchar('case_title', { length: 255 }).notNull(),
  caseType: varchar('case_type', { length: 100 }).notNull(), // LABOUR_COURT, INDUSTRIAL_DISPUTE, WAGE_CLAIM, EOBI_PESSI_DISPUTE, NIRC_PROCEEDING, WRIT_PETITION, TERMINATION_DISMISSAL_CHALLENGE, CIVIL_SUIT
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').references(() => employees.id, { onDelete: 'set null' }),
  courtAuthority: varchar('court_authority', { length: 200 }).notNull(), // e.g. Punjab Labour Court No. 1, Lahore
  jurisdiction: varchar('jurisdiction', { length: 100 }).notNull(),
  legalCounsel: varchar('legal_counsel', { length: 150 }),
  filingDate: date('filing_date').notNull(),
  caseSubject: text('case_subject').notNull(),
  financialExposure: numeric('financial_exposure', { precision: 15, scale: 2 }).default('0.00'),
  currentStatus: varchar('current_status', { length: 50 }).default('HEARING_SCHEDULED'), // FILED, NOTICE_ISSUED, WRITTEN_STATEMENT_FILED, EVIDENCE_STAGE, ARGUMENTS, RESERVED, DECIDED, APPEALED, SETTLED, CLOSED
  nextHearingDate: date('next_hearing_date'),
  hearingHistoryJson: text('hearing_history_json'),
  ordersJudgmentsSummary: text('orders_judgments_summary'),
  requiredActions: text('required_actions'),
  pleadingsDocumentUrl: text('pleadings_document_url'),
  closureDate: date('closure_date'),
  finalOutcome: text('final_outcome'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
});

// 10. Compliance Calendar Events
export const complianceCalendarEvents = pgTable('compliance_calendar_events', {
  id: uuid('id').primaryKey().defaultRandom(),
  obligationTitle: varchar('obligation_title', { length: 200 }).notNull(),
  statutoryCategory: varchar('statutory_category', { length: 60 }).notNull(), // EOBI, SOCIAL_SECURITY, INCOME_TAX, PROFESSIONAL_TAX, MINIMUM_WAGE, LABOUR_INSPECTION, STATUTORY_REGISTER, ANNUAL_FILING, LICENCE_RENEWAL
  applicableLaw: varchar('applicable_law', { length: 200 }),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
  establishmentId: uuid('establishment_id').references(() => complianceEstablishments.id, { onDelete: 'set null' }),
  frequency: varchar('frequency', { length: 50 }).default('MONTHLY'), // MONTHLY, QUARTERLY, BI_ANNUAL, ANNUAL, EVENT_BASED
  periodIdentifier: varchar('period_identifier', { length: 50 }), // e.g. 'Oct 2026', 'FY 2026-27'
  dueDate: date('due_date').notNull(),
  responsibleDepartment: varchar('responsible_department', { length: 100 }).default('HR & Payroll'),
  assignedUserId: uuid('assigned_user_id').references(() => users.id, { onDelete: 'set null' }),
  status: varchar('status', { length: 50 }).default('UPCOMING'), // UPCOMING, DUE_SOON, DUE, IN_PROGRESS, SUBMITTED, PAID, COMPLETED, OVERDUE, EXEMPTED
  submissionReference: varchar('submission_reference', { length: 100 }),
  paymentReference: varchar('payment_reference', { length: 100 }),
  amount: numeric('amount', { precision: 15, scale: 2 }),
  completionDate: date('completion_date'),
  notes: text('notes'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
});

// 11. Compliance Settings
export const complianceSettings = pgTable('compliance_settings', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').references(() => companies.id, { onDelete: 'cascade' }),
  defaultMinimumWagePunjab: numeric('default_minimum_wage_punjab', { precision: 15, scale: 2 }).default('37000.00'),
  defaultMinimumWageKp: numeric('default_minimum_wage_kp', { precision: 15, scale: 2 }).default('36000.00'),
  defaultMinimumWageIct: numeric('default_minimum_wage_ict', { precision: 15, scale: 2 }).default('37000.00'),
  maxDailyWorkingHoursFactory: integer('max_daily_working_hours_factory').default(9),
  maxWeeklyWorkingHoursFactory: integer('max_weekly_working_hours_factory').default(48),
  maxDailyWorkingHoursCommercial: integer('max_daily_working_hours_commercial').default(9),
  maxWeeklyWorkingHoursCommercial: integer('max_weekly_working_hours_commercial').default(48),
  minimumEmploymentAge: integer('minimum_employment_age').default(14),
  hazardousWorkMinimumAge: integer('hazardous_work_minimum_age').default(18),
  overtimeMultiplierStandard: numeric('overtime_multiplier_standard', { precision: 4, scale: 2 }).default('2.00'),
  calendarAlertDaysJson: varchar('calendar_alert_days_json', { length: 100 }).default('[30, 15, 7, 3, 1]'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
});

// Relations
export const complianceEstablishmentsRelations = relations(complianceEstablishments, ({ one }) => ({
  company: one(companies, { fields: [complianceEstablishments.companyId], references: [companies.id] }),
  location: one(locations, { fields: [complianceEstablishments.locationId], references: [locations.id] }),
}));

export const complianceApplicabilityRulesRelations = relations(complianceApplicabilityRules, ({ one }) => ({
  legalRegister: one(complianceLegalRegister, { fields: [complianceApplicabilityRules.legalRegisterId], references: [complianceLegalRegister.id] }),
  company: one(companies, { fields: [complianceApplicabilityRules.companyId], references: [companies.id] }),
}));

export const compliancePaymentReferencesRelations = relations(compliancePaymentReferences, ({ one }) => ({
  company: one(companies, { fields: [compliancePaymentReferences.companyId], references: [companies.id] }),
  establishment: one(complianceEstablishments, { fields: [compliancePaymentReferences.establishmentId], references: [complianceEstablishments.id] }),
  verifiedByUser: one(users, { fields: [compliancePaymentReferences.verifiedByUserId], references: [users.id] }),
}));

export const complianceGovernmentNoticesRelations = relations(complianceGovernmentNotices, ({ one }) => ({
  company: one(companies, { fields: [complianceGovernmentNotices.companyId], references: [companies.id] }),
  establishment: one(complianceEstablishments, { fields: [complianceGovernmentNotices.establishmentId], references: [complianceEstablishments.id] }),
  assignedUser: one(users, { fields: [complianceGovernmentNotices.assignedUserId], references: [users.id] }),
}));

export const complianceLabourInspectionsRelations = relations(complianceLabourInspections, ({ one }) => ({
  company: one(companies, { fields: [complianceLabourInspections.companyId], references: [companies.id] }),
  establishment: one(complianceEstablishments, { fields: [complianceLabourInspections.establishmentId], references: [complianceEstablishments.id] }),
}));

export const complianceCorrectiveActionsRelations = relations(complianceCorrectiveActions, ({ one }) => ({
  inspection: one(complianceLabourInspections, { fields: [complianceCorrectiveActions.inspectionId], references: [complianceLabourInspections.id] }),
  notice: one(complianceGovernmentNotices, { fields: [complianceCorrectiveActions.noticeId], references: [complianceGovernmentNotices.id] }),
  company: one(companies, { fields: [complianceCorrectiveActions.companyId], references: [companies.id] }),
  assignedUser: one(users, { fields: [complianceCorrectiveActions.assignedUserId], references: [users.id] }),
  verifiedByUser: one(users, { fields: [complianceCorrectiveActions.verifiedByUserId], references: [users.id] }),
}));

export const complianceLegalCasesRelations = relations(complianceLegalCases, ({ one }) => ({
  company: one(companies, { fields: [complianceLegalCases.companyId], references: [companies.id] }),
  employee: one(employees, { fields: [complianceLegalCases.employeeId], references: [employees.id] }),
}));

export const complianceCalendarEventsRelations = relations(complianceCalendarEvents, ({ one }) => ({
  company: one(companies, { fields: [complianceCalendarEvents.companyId], references: [companies.id] }),
  establishment: one(complianceEstablishments, { fields: [complianceCalendarEvents.establishmentId], references: [complianceEstablishments.id] }),
  assignedUser: one(users, { fields: [complianceCalendarEvents.assignedUserId], references: [users.id] }),
}));

export const complianceSettingsRelations = relations(complianceSettings, ({ one }) => ({
  company: one(companies, { fields: [complianceSettings.companyId], references: [companies.id] }),
}));

// ==========================================
// 17. HEALTH, SAFETY & WELFARE MANAGEMENT (PHASE 17)
// ==========================================

export const employeeMedicalRecords = pgTable('employee_medical_records', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  recordReference: varchar('record_reference', { length: 60 }).notNull(),
  examinationType: varchar('examination_type', { length: 60 }).notNull(), // PRE_EMPLOYMENT, PERIODIC_ANNUAL, OCCUPATIONAL_HAZARD, RETURN_TO_WORK, MACHINERY_FITNESS, SPECIAL
  examinationDate: date('examination_date').notNull(),
  medicalProviderId: uuid('medical_provider_id'),
  providerName: varchar('provider_name', { length: 200 }),
  examiningDoctor: varchar('examining_doctor', { length: 150 }),
  fitnessResult: varchar('fitness_result', { length: 40 }).notNull().default('FIT'), // FIT, FIT_WITH_RESTRICTIONS, TEMPORARILY_UNFIT, UNFIT, PENDING_EXAMINATION, EXPIRED, UNDER_REVIEW
  fitnessValidUntil: date('fitness_valid_until'),
  workRestrictions: text('work_restrictions'), // Non-confidential operational restriction description
  confidentialDiagnosis: text('confidential_diagnosis'), // Strictly restricted medical detail
  bloodGroup: varchar('blood_group', { length: 10 }),
  visionCheck: varchar('vision_check', { length: 100 }),
  hearingCheck: varchar('hearing_check', { length: 100 }),
  respiratoryFitTest: varchar('respiratory_fit_test', { length: 100 }),
  followUpRequired: boolean('follow_up_required').default(false),
  followUpDueDate: date('follow_up_due_date'),
  nextExaminationDate: date('next_examination_date'),
  certificateUrl: text('certificate_url'),
  isConfidential: boolean('is_confidential').default(true),
  remarks: text('remarks'),
  recordedByUserId: uuid('recorded_by_user_id').references(() => users.id),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
});

export const medicalProviders = pgTable('medical_providers', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
  providerCode: varchar('provider_code', { length: 40 }).notNull(),
  providerName: varchar('provider_name', { length: 200 }).notNull(),
  providerType: varchar('provider_type', { length: 60 }).notNull().default('HOSPITAL'), // HOSPITAL, CLINIC, DIAGNOSTIC_LAB, SPECIALIST, OCCUPATIONAL_HEALTH, EMERGENCY_CARE
  address: text('address'),
  city: varchar('city', { length: 100 }).notNull().default('Lahore'),
  province: varchar('province', { length: 100 }).notNull().default('Punjab'),
  contactPhone: varchar('contact_phone', { length: 50 }),
  contactEmail: varchar('contact_email', { length: 100 }),
  focalPersonName: varchar('focal_person_name', { length: 150 }),
  focalPersonDesignation: varchar('focal_person_designation', { length: 100 }),
  servicesOffered: text('services_offered'),
  panelDiscountPercent: numeric('panel_discount_percent', { precision: 5, scale: 2 }).default('0.00'),
  agreementStartDate: date('agreement_start_date'),
  agreementEndDate: date('agreement_end_date'),
  billingArrangement: varchar('billing_arrangement', { length: 50 }).default('CREDIT_MONTHLY'), // CREDIT_MONTHLY, DIRECT_REIMBURSEMENT, DISCOUNT_CARD, CASH_WITH_RECEIPT
  status: varchar('status', { length: 30 }).notNull().default('ACTIVE'), // ACTIVE, SUSPENDED, EXPIRED
  isPanelProvider: boolean('is_panel_provider').default(true),
  agreementDocUrl: text('agreement_doc_url'),
  remarks: text('remarks'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
});

export const workplaceIncidents = pgTable('workplace_incidents', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
  locationId: uuid('location_id').references(() => locations.id),
  departmentId: uuid('department_id').references(() => departments.id),
  incidentReference: varchar('incident_reference', { length: 60 }).notNull().unique(), // e.g. INC-2026-001
  incidentCategory: varchar('incident_category', { length: 60 }).notNull(), // WORKPLACE_INJURY, NEAR_MISS, PROPERTY_DAMAGE, FIRE_INCIDENT, ELECTRICAL, CHEMICAL_SPILL, UNSAFE_CONDITION, UNSAFE_ACT
  incidentSeverity: varchar('incident_severity', { length: 40 }).notNull().default('FIRST_AID_ONLY'), // FIRST_AID_ONLY, MEDICAL_TREATMENT_REQUIRED, RESTRICTED_WORK, LOST_TIME_INJURY, SERIOUS_INJURY, FATALITY
  incidentDate: date('incident_date').notNull(),
  incidentTime: varchar('incident_time', { length: 20 }),
  specificArea: varchar('specific_area', { length: 150 }).notNull(),
  title: varchar('title', { length: 250 }).notNull(),
  description: text('description').notNull(),
  immediateActionTaken: text('immediate_action_taken'),
  affectedPersonType: varchar('affected_person_type', { length: 40 }).default('EMPLOYEE'), // EMPLOYEE, CONTRACTOR_WORKER, VISITOR, EQUIPMENT_ONLY
  reportedByEmployeeId: uuid('reported_by_employee_id').references(() => employees.id),
  reportedByName: varchar('reported_by_name', { length: 150 }),
  reportedDate: date('reported_date').notNull().default(sql`CURRENT_DATE`),
  witnessNames: text('witness_names'),
  equipmentMachineryInvolved: varchar('equipment_machinery_involved', { length: 200 }),
  supervisorInCharge: varchar('supervisor_in_charge', { length: 150 }),
  status: varchar('status', { length: 40 }).notNull().default('REPORTED'), // REPORTED, UNDER_REVIEW, INVESTIGATION, CAPA_IN_PROGRESS, RESOLVED, CLOSED
  isInjuryInvolved: boolean('is_injury_involved').default(false),
  isLostTimeInjury: boolean('is_lost_time_injury').default(false),
  lostWorkDays: integer('lost_work_days').default(0),
  closureDate: date('closure_date'),
  closureRemarks: text('closure_remarks'),
  evidenceDocUrls: text('evidence_doc_urls'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
});

export const workplaceInjuries = pgTable('workplace_injuries', {
  id: uuid('id').primaryKey().defaultRandom(),
  incidentId: uuid('incident_id').notNull().references(() => workplaceIncidents.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').references(() => employees.id, { onDelete: 'cascade' }),
  contractorWorkerName: varchar('contractor_worker_name', { length: 150 }),
  injuryType: varchar('injury_type', { length: 60 }).notNull(), // CUT_LACERATION, BURN, SLIP_TRIP_FALL, MACHINERY_CRUSH, ELECTRICAL_SHOCK, CHEMICAL_BURN, EYE_INJURY, RESPIRATORY, FRACTURE, SPRAIN_STRAIN
  bodyPartAffected: varchar('body_part_affected', { length: 100 }),
  injurySeverity: varchar('injury_severity', { length: 40 }).notNull().default('MINOR'), // MINOR, MODERATE, SEVERE, CRITICAL, FATAL
  firstAidProvidedOnSpot: boolean('first_aid_provided_on_spot').default(true),
  firstAiderName: varchar('first_aider_name', { length: 150 }),
  referredToHospital: boolean('referred_to_hospital').default(false),
  hospitalId: uuid('hospital_id').references(() => medicalProviders.id),
  hospitalName: varchar('hospital_name', { length: 200 }),
  admittedToHospital: boolean('admitted_to_hospital').default(false),
  daysHospitalized: integer('days_hospitalized').default(0),
  resumptionDate: date('resumption_date'),
  medicalClearanceSubmitted: boolean('medical_clearance_submitted').default(false),
  pessiInjuryReportFiled: boolean('pessi_injury_report_filed').default(false),
  pessiReportRef: varchar('pessi_report_ref', { length: 100 }),
  injuryDescription: text('injury_description'),
  treatmentNotes: text('treatment_notes'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
});

export const incidentInvestigations = pgTable('incident_investigations', {
  id: uuid('id').primaryKey().defaultRandom(),
  incidentId: uuid('incident_id').notNull().references(() => workplaceIncidents.id, { onDelete: 'cascade' }),
  investigationReference: varchar('investigation_reference', { length: 60 }).notNull().unique(),
  leadInvestigatorUserId: uuid('lead_investigator_user_id').references(() => users.id),
  leadInvestigatorName: varchar('lead_investigator_name', { length: 150 }).notNull(),
  investigationTeamMembers: text('investigation_team_members'),
  startDate: date('start_date').notNull(),
  targetCompletionDate: date('target_completion_date'),
  actualCompletionDate: date('actual_completion_date'),
  investigationMethodology: varchar('investigation_methodology', { length: 50 }).default('ROOT_CAUSE_ANALYSIS'), // FIVE_WHYS, FISHBONE_DIAGRAM, ROOT_CAUSE_ANALYSIS, FAULT_TREE
  immediateCauses: text('immediate_causes').notNull(),
  rootCauses: text('root_causes').notNull(),
  contributingFactors: text('contributing_factors'),
  investigationFindings: text('investigation_findings').notNull(),
  investigationRecommendations: text('investigation_recommendations').notNull(),
  reportDocUrl: text('report_doc_url'),
  status: varchar('status', { length: 40 }).notNull().default('IN_PROGRESS'), // IN_PROGRESS, COMPLETED, REVIEWED, APPROVED
  reviewedByUserId: uuid('reviewed_by_user_id').references(() => users.id),
  reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
});

export const safetyCorrectiveActions = pgTable('safety_corrective_actions', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
  incidentId: uuid('incident_id').references(() => workplaceIncidents.id),
  investigationId: uuid('investigation_id').references(() => incidentInvestigations.id),
  actionReference: varchar('action_reference', { length: 60 }).notNull(),
  actionCategory: varchar('action_category', { length: 50 }).default('ENGINEERING_CONTROL'), // ELIMINATION, SUBSTITUTION, ENGINEERING_CONTROL, ADMINISTRATIVE_CONTROL, PPE, PROCEDURE_REVISION, TRAINING
  actionDescription: text('action_description').notNull(),
  assignedToUserId: uuid('assigned_to_user_id').references(() => users.id),
  assignedToName: varchar('assigned_to_name', { length: 150 }).notNull(),
  assignedDepartment: varchar('assigned_department', { length: 100 }),
  priority: varchar('priority', { length: 30 }).notNull().default('MEDIUM'), // LOW, MEDIUM, HIGH, CRITICAL
  targetDate: date('target_date').notNull(),
  completionDate: date('completion_date'),
  evidenceNotes: text('evidence_notes'),
  evidenceDocUrl: text('evidence_doc_url'),
  verificationStatus: varchar('verification_status', { length: 40 }).notNull().default('PENDING_COMPLETION'), // PENDING_COMPLETION, UNDER_VERIFICATION, VERIFIED_EFFECTIVE, REJECTED
  verifiedByUserId: uuid('verified_by_user_id').references(() => users.id),
  verifiedDate: date('verified_date'),
  status: varchar('status', { length: 30 }).notNull().default('OPEN'), // OPEN, ASSIGNED, IN_PROGRESS, COMPLETED, VERIFIED, OVERDUE, CLOSED
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
});

export const firstAidStations = pgTable('first_aid_stations', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
  locationId: uuid('location_id').references(() => locations.id),
  stationCode: varchar('station_code', { length: 40 }).notNull(),
  stationName: varchar('station_name', { length: 150 }).notNull(),
  stationType: varchar('station_type', { length: 50 }).notNull().default('BOX_WALL_MOUNTED'), // MEDICAL_ROOM, BOX_WALL_MOUNTED, PORTABLE_KIT, EYEWASH_STATION
  exactLocation: varchar('exact_location', { length: 200 }).notNull(),
  focalFirstAiderEmployeeId: uuid('focal_first_aider_employee_id').references(() => employees.id),
  focalFirstAiderName: varchar('focal_first_aider_name', { length: 150 }),
  trainedPersonnelCount: integer('trained_personnel_count').default(2),
  hasEyewash: boolean('has_eyewash').default(false),
  hasOxygenCylinder: boolean('has_oxygen_cylinder').default(false),
  hasStretcher: boolean('has_stretcher').default(false),
  lastInspectionDate: date('last_inspection_date'),
  nextInspectionDueDate: date('next_inspection_due_date'),
  boxStatus: varchar('box_status', { length: 30 }).notNull().default('OPERATIONAL'), // OPERATIONAL, REPLENISHMENT_REQUIRED, EXPIRED_ITEMS_FOUND, UNDER_MAINTENANCE
  inspectionRemarks: text('inspection_remarks'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
});

export const firstAidSupplies = pgTable('first_aid_supplies', {
  id: uuid('id').primaryKey().defaultRandom(),
  stationId: uuid('station_id').notNull().references(() => firstAidStations.id, { onDelete: 'cascade' }),
  itemName: varchar('item_name', { length: 150 }).notNull(),
  category: varchar('category', { length: 60 }).default('DRESSINGS'), // DRESSINGS, ANTISEPTIC, BURN_CARE, EYE_CARE, PPE, INSTRUMENTS
  currentQuantity: integer('current_quantity').notNull().default(1),
  minimumRequiredQuantity: integer('minimum_required_quantity').notNull().default(2),
  unitOfMeasure: varchar('unit_of_measure', { length: 30 }).default('Pcs'),
  expiryDate: date('expiry_date'),
  isExpired: boolean('is_expired').default(false),
  isLowStock: boolean('is_low_stock').default(false),
  lastRestockedDate: date('last_restocked_date'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
});

export const firstAidIncidentLogs = pgTable('first_aid_incident_logs', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
  stationId: uuid('station_id').references(() => firstAidStations.id),
  incidentId: uuid('incident_id').references(() => workplaceIncidents.id),
  employeeId: uuid('employee_id').references(() => employees.id),
  personName: varchar('person_name', { length: 150 }).notNull(),
  personType: varchar('person_type', { length: 40 }).default('EMPLOYEE'),
  treatmentDate: date('treatment_date').notNull(),
  treatmentTime: varchar('treatment_time', { length: 20 }),
  natureOfComplaint: varchar('nature_of_complaint', { length: 200 }).notNull(),
  firstAidAdministered: text('first_aid_administered').notNull(),
  suppliesConsumed: text('supplies_consumed'),
  administeredBy: varchar('administered_by', { length: 150 }).notNull(),
  referredToDoctor: boolean('referred_to_doctor').default(false),
  fitToResumeDuty: boolean('fit_to_resume_duty').default(true),
  remarks: text('remarks'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
});

export const medicalClaims = pgTable('medical_claims', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  claimReference: varchar('claim_reference', { length: 60 }).notNull().unique(),
  claimCategory: varchar('claim_category', { length: 50 }).notNull(), // CONSULTATION, DIAGNOSTIC_TESTS, HOSPITALIZATION, MEDICINE, EMERGENCY_TREATMENT, SURGERY, MATERNITY, DENTAL, OPTICAL
  patientRelation: varchar('patient_relation', { length: 40 }).notNull().default('SELF'), // SELF, SPOUSE, CHILD, DEPENDENT_PARENT
  patientName: varchar('patient_name', { length: 150 }).notNull(),
  treatmentStartDate: date('treatment_start_date').notNull(),
  treatmentEndDate: date('treatment_end_date'),
  hospitalClinicName: varchar('hospital_clinic_name', { length: 200 }).notNull(),
  doctorName: varchar('doctor_name', { length: 150 }),
  illnessDiagnosis: varchar('illness_diagnosis', { length: 250 }).notNull(),
  totalClaimedAmount: numeric('total_claimed_amount', { precision: 15, scale: 2 }).notNull(),
  totalApprovedAmount: numeric('total_approved_amount', { precision: 15, scale: 2 }).default('0.00'),
  totalRejectedAmount: numeric('total_rejected_amount', { precision: 15, scale: 2 }).default('0.00'),
  companyPayableAmount: numeric('company_payable_amount', { precision: 15, scale: 2 }).default('0.00'),
  employeePayableAmount: numeric('employee_payable_amount', { precision: 15, scale: 2 }).default('0.00'),
  status: varchar('status', { length: 40 }).notNull().default('SUBMITTED'), // DRAFT, SUBMITTED, UNDER_REVIEW, DOCUMENTS_REQUIRED, APPROVAL_PENDING, APPROVED, PARTIALLY_APPROVED, REJECTED, PAYMENT_PENDING, PAID, CLOSED
  pessiClaimEligible: boolean('pessi_claim_eligible').default(false),
  paymentMethod: varchar('payment_method', { length: 40 }).default('PAYROLL_REIMBURSEMENT'), // PAYROLL_REIMBURSEMENT, FINANCE_CHEQUE, DIRECT_BANK_TRANSFER, PANEL_SETTLEMENT
  paymentReference: varchar('payment_reference', { length: 100 }),
  paymentDate: date('payment_date'),
  reviewedByUserId: uuid('reviewed_by_user_id').references(() => users.id),
  reviewedDate: date('reviewed_date'),
  reviewNotes: text('review_notes'),
  receiptsDocUrls: text('receipts_doc_urls'),
  prescriptionsDocUrls: text('prescriptions_doc_urls'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
});

export const safetyTrainingSchedules = pgTable('safety_training_schedules', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
  safetyTopicCategory: varchar('safety_topic_category', { length: 60 }).notNull(), // FIRE_SAFETY, FIRST_AID, MACHINE_GUARDING, CHEMICAL_HANDLING, FORKLIFT_OPERATION, PPE_USAGE, LOTO, CONFINED_SPACE, EMERGENCY_EVACUATION
  topicName: varchar('topic_name', { length: 200 }).notNull(),
  targetDepartment: varchar('target_department', { length: 100 }).default('ALL_PLANTS'),
  mandatoryForRoles: text('mandatory_for_roles'),
  validityMonths: integer('validity_months').default(12),
  trainerType: varchar('trainer_type', { length: 40 }).default('INTERNAL_EHS'), // INTERNAL_EHS, CERTIFIED_EXTERNAL, RESCUE_1122, CIVIL_DEFENCE
  trainerName: varchar('trainer_name', { length: 150 }),
  scheduledDate: date('scheduled_date').notNull(),
  venue: varchar('venue', { length: 150 }).notNull(),
  durationHours: numeric('duration_hours', { precision: 4, scale: 2 }).default('4.00'),
  totalEnrolled: integer('total_enrolled').default(0),
  totalAttended: integer('total_attended').default(0),
  status: varchar('status', { length: 30 }).notNull().default('SCHEDULED'), // SCHEDULED, IN_PROGRESS, COMPLETED, POSTPONED, CANCELLED
  completionReportUrl: text('completion_report_url'),
  remarks: text('remarks'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
});

export const ppeAssignments = pgTable('ppe_assignments', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  ppeCategory: varchar('ppe_category', { length: 60 }).notNull(), // SAFETY_SHOES, HELMET, HEAT_RESISTANT_GLOVES, NITRILE_GLOVES, SAFETY_GOGGLES, FACE_SHIELD, EAR_PLUGS_MUFFS, RESPIRATOR_MASK, HIGH_VIS_VEST, BOILER_SUIT
  itemName: varchar('item_name', { length: 150 }).notNull(),
  sizeSpecification: varchar('size_specification', { length: 50 }),
  quantityIssued: integer('quantity_issued').notNull().default(1),
  issueDate: date('issue_date').notNull(),
  expectedReplacementDate: date('expected_replacement_date'),
  actualReturnDate: date('actual_return_date'),
  itemCondition: varchar('item_condition', { length: 30 }).default('NEW'), // NEW, GOOD, WORN, DAMAGED
  isSerialized: boolean('is_serialized').default(false),
  assetSerialNumber: varchar('asset_serial_number', { length: 100 }),
  issuedByUserId: uuid('issued_by_user_id').references(() => users.id),
  acknowledgedByEmployee: boolean('acknowledged_by_employee').default(true),
  acknowledgementDate: date('acknowledgement_date'),
  replacementReason: varchar('replacement_reason', { length: 60 }),
  status: varchar('status', { length: 30 }).notNull().default('ACTIVE_ISSUED'), // ACTIVE_ISSUED, REPLACED, RETURNED, DAMAGED_LOST
  remarks: text('remarks'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
});

export const welfareFacilities = pgTable('welfare_facilities', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
  locationId: uuid('location_id').references(() => locations.id),
  facilityCode: varchar('facility_code', { length: 40 }).notNull(),
  facilityName: varchar('facility_name', { length: 150 }).notNull(),
  facilityCategory: varchar('facility_category', { length: 60 }).notNull(), // DRINKING_WATER, WASHROOM_SANITATION, REST_AREA, CANTEEN_FOOD, DINING_HALL, PRAYER_AREA, CHANGING_ROOM_LOCKERS, FIRST_AID_ROOM, EMPLOYEE_TRANSPORT
  specificLocation: varchar('specific_location', { length: 200 }).notNull(),
  capacity: integer('capacity').default(50),
  focalPersonName: varchar('focal_person_name', { length: 150 }),
  maintenanceFrequency: varchar('maintenance_frequency', { length: 40 }).default('MONTHLY'),
  lastInspectionDate: date('last_inspection_date'),
  nextInspectionDueDate: date('next_inspection_due_date'),
  cleanlinessRating: varchar('cleanliness_rating', { length: 30 }).default('EXCELLENT'),
  functionalityStatus: varchar('functionality_status', { length: 30 }).default('OPERATIONAL'),
  status: varchar('status', { length: 30 }).notNull().default('ACTIVE'),
  remarks: text('remarks'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
});

export const welfareFacilityInspections = pgTable('welfare_facility_inspections', {
  id: uuid('id').primaryKey().defaultRandom(),
  facilityId: uuid('facility_id').notNull().references(() => welfareFacilities.id, { onDelete: 'cascade' }),
  inspectionDate: date('inspection_date').notNull(),
  inspectorUserId: uuid('inspector_user_id').references(() => users.id),
  inspectorName: varchar('inspector_name', { length: 150 }).notNull(),
  hygieneCleanlinessScore: integer('hygiene_cleanliness_score').default(90),
  waterTestedTds: integer('water_tested_tds'),
  observedDeficiencies: text('observed_deficiencies'),
  correctiveActionRecommended: text('corrective_action_recommended'),
  assignedTo: varchar('assigned_to', { length: 150 }),
  rectificationTargetDate: date('rectification_target_date'),
  rectifiedDate: date('rectified_date'),
  inspectionOutcome: varchar('inspection_outcome', { length: 40 }).default('SATISFACTORY'),
  status: varchar('status', { length: 30 }).default('COMPLETED'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
});

export const employeeWelfareRequests = pgTable('employee_welfare_requests', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  requestReference: varchar('request_reference', { length: 60 }).notNull().unique(),
  requestCategory: varchar('request_category', { length: 60 }).notNull(), // MEDICAL_ASSISTANCE, EMERGENCY_WELFARE, FACILITY_ISSUE, DRINKING_WATER, SANITATION, CANTEEN_FOOD, REST_AREA, TRANSPORT
  priority: varchar('priority', { length: 30 }).notNull().default('MEDIUM'),
  isConfidential: boolean('is_confidential').default(false),
  subject: varchar('subject', { length: 250 }).notNull(),
  description: text('description').notNull(),
  supportingDocUrl: text('supporting_doc_url'),
  assignedDepartment: varchar('assigned_department', { length: 100 }).default('HR_WELFARE'),
  assignedToUserId: uuid('assigned_to_user_id').references(() => users.id),
  status: varchar('status', { length: 40 }).notNull().default('SUBMITTED'), // SUBMITTED, UNDER_REVIEW, ASSIGNED, IN_PROGRESS, RESOLVED, REJECTED, CLOSED
  resolutionDetails: text('resolution_details'),
  resolvedDate: date('resolved_date'),
  employeeFeedbackRating: integer('employee_feedback_rating'),
  employeeFeedbackRemarks: text('employee_feedback_remarks'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
});

export const safetyInspections = pgTable('safety_inspections', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
  locationId: uuid('location_id').references(() => locations.id),
  inspectionReference: varchar('inspection_reference', { length: 60 }).notNull().unique(),
  inspectionTitle: varchar('inspection_title', { length: 200 }).notNull(),
  inspectionType: varchar('inspection_type', { length: 60 }).default('ROUTINE_PLANT_WALKTHROUGH'), // ROUTINE_PLANT_WALKTHROUGH, FIRE_SAFETY_AUDIT, MACHINE_SAFETY, ELECTRICAL_AUDIT, CHEMICAL_STORAGE, HOUSEKEEPING
  departmentArea: varchar('department_area', { length: 150 }).notNull(),
  inspectionDate: date('inspection_date').notNull(),
  inspectorName: varchar('inspector_name', { length: 150 }).notNull(),
  inspectorRole: varchar('inspector_role', { length: 100 }),
  totalCheckpoints: integer('total_checkpoints').default(20),
  passedCheckpoints: integer('passed_checkpoints').default(19),
  failedCheckpoints: integer('failed_checkpoints').default(1),
  hazardRating: varchar('hazard_rating', { length: 30 }).default('LOW'),
  summaryObservations: text('summary_observations').notNull(),
  requiredActions: text('required_actions'),
  reportDocUrl: text('report_doc_url'),
  status: varchar('status', { length: 30 }).default('COMPLETED'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
});

export const workplaceHazards = pgTable('workplace_hazards', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
  reportReference: varchar('report_reference', { length: 60 }).notNull().unique(),
  hazardType: varchar('hazard_type', { length: 60 }).notNull(), // UNSAFE_MACHINERY, ELECTRICAL_HAZARD, CHEMICAL_LEAK, SLIPPERY_FLOOR, FIRE_RISK, BLOCKED_EXIT, MISSING_PPE, IMPROPER_STACKING
  specificLocation: varchar('specific_location', { length: 200 }).notNull(),
  description: text('description').notNull(),
  isNearMiss: boolean('is_near_miss').default(false),
  nearMissPotentialConsequence: text('near_miss_potential_consequence'),
  riskLevel: varchar('risk_level', { length: 30 }).notNull().default('MEDIUM'),
  isAnonymous: boolean('is_anonymous').default(false),
  reportedByEmployeeId: uuid('reported_by_employee_id').references(() => employees.id),
  reportedByName: varchar('reported_by_name', { length: 150 }),
  reportedDate: date('reported_date').notNull().default(sql`CURRENT_DATE`),
  immediateActionTaken: text('immediate_action_taken'),
  correctiveActionRequired: text('corrective_action_required'),
  assignedToUserId: uuid('assigned_to_user_id').references(() => users.id),
  targetClosureDate: date('target_closure_date'),
  closureDate: date('closure_date'),
  closureRemarks: text('closure_remarks'),
  status: varchar('status', { length: 30 }).notNull().default('OPEN'),
  photoUrl: text('photo_url'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
});

// Phase 17 Relations
export const employeeMedicalRecordsRelations = relations(employeeMedicalRecords, ({ one }) => ({
  company: one(companies, { fields: [employeeMedicalRecords.companyId], references: [companies.id] }),
  employee: one(employees, { fields: [employeeMedicalRecords.employeeId], references: [employees.id] }),
  medicalProvider: one(medicalProviders, { fields: [employeeMedicalRecords.medicalProviderId], references: [medicalProviders.id] }),
}));

export const workplaceIncidentsRelations = relations(workplaceIncidents, ({ one, many }) => ({
  company: one(companies, { fields: [workplaceIncidents.companyId], references: [companies.id] }),
  location: one(locations, { fields: [workplaceIncidents.locationId], references: [locations.id] }),
  department: one(departments, { fields: [workplaceIncidents.departmentId], references: [departments.id] }),
  reportedByEmployee: one(employees, { fields: [workplaceIncidents.reportedByEmployeeId], references: [employees.id] }),
  injuries: many(workplaceInjuries),
  investigations: many(incidentInvestigations),
  correctiveActions: many(safetyCorrectiveActions),
}));

export const workplaceInjuriesRelations = relations(workplaceInjuries, ({ one }) => ({
  incident: one(workplaceIncidents, { fields: [workplaceInjuries.incidentId], references: [workplaceIncidents.id] }),
  employee: one(employees, { fields: [workplaceInjuries.employeeId], references: [employees.id] }),
  hospital: one(medicalProviders, { fields: [workplaceInjuries.hospitalId], references: [medicalProviders.id] }),
}));

export const incidentInvestigationsRelations = relations(incidentInvestigations, ({ one, many }) => ({
  incident: one(workplaceIncidents, { fields: [incidentInvestigations.incidentId], references: [workplaceIncidents.id] }),
  leadInvestigator: one(users, { fields: [incidentInvestigations.leadInvestigatorUserId], references: [users.id] }),
  correctiveActions: many(safetyCorrectiveActions),
}));

export const safetyCorrectiveActionsRelations = relations(safetyCorrectiveActions, ({ one }) => ({
  company: one(companies, { fields: [safetyCorrectiveActions.companyId], references: [companies.id] }),
  incident: one(workplaceIncidents, { fields: [safetyCorrectiveActions.incidentId], references: [workplaceIncidents.id] }),
  investigation: one(incidentInvestigations, { fields: [safetyCorrectiveActions.investigationId], references: [incidentInvestigations.id] }),
  assignedToUser: one(users, { fields: [safetyCorrectiveActions.assignedToUserId], references: [users.id] }),
  verifiedByUser: one(users, { fields: [safetyCorrectiveActions.verifiedByUserId], references: [users.id] }),
}));

export const firstAidStationsRelations = relations(firstAidStations, ({ one, many }) => ({
  company: one(companies, { fields: [firstAidStations.companyId], references: [companies.id] }),
  location: one(locations, { fields: [firstAidStations.locationId], references: [locations.id] }),
  focalFirstAider: one(employees, { fields: [firstAidStations.focalFirstAiderEmployeeId], references: [employees.id] }),
  supplies: many(firstAidSupplies),
  incidentLogs: many(firstAidIncidentLogs),
}));

export const firstAidSuppliesRelations = relations(firstAidSupplies, ({ one }) => ({
  station: one(firstAidStations, { fields: [firstAidSupplies.stationId], references: [firstAidStations.id] }),
}));

export const firstAidIncidentLogsRelations = relations(firstAidIncidentLogs, ({ one }) => ({
  company: one(companies, { fields: [firstAidIncidentLogs.companyId], references: [companies.id] }),
  station: one(firstAidStations, { fields: [firstAidIncidentLogs.stationId], references: [firstAidStations.id] }),
  incident: one(workplaceIncidents, { fields: [firstAidIncidentLogs.incidentId], references: [workplaceIncidents.id] }),
  employee: one(employees, { fields: [firstAidIncidentLogs.employeeId], references: [employees.id] }),
}));

export const medicalClaimsRelations = relations(medicalClaims, ({ one }) => ({
  company: one(companies, { fields: [medicalClaims.companyId], references: [companies.id] }),
  employee: one(employees, { fields: [medicalClaims.employeeId], references: [employees.id] }),
  reviewedByUser: one(users, { fields: [medicalClaims.reviewedByUserId], references: [users.id] }),
}));

export const ppeAssignmentsRelations = relations(ppeAssignments, ({ one }) => ({
  company: one(companies, { fields: [ppeAssignments.companyId], references: [companies.id] }),
  employee: one(employees, { fields: [ppeAssignments.employeeId], references: [employees.id] }),
  issuedByUser: one(users, { fields: [ppeAssignments.issuedByUserId], references: [users.id] }),
}));

export const welfareFacilitiesRelations = relations(welfareFacilities, ({ one, many }) => ({
  company: one(companies, { fields: [welfareFacilities.companyId], references: [companies.id] }),
  location: one(locations, { fields: [welfareFacilities.locationId], references: [locations.id] }),
  inspections: many(welfareFacilityInspections),
}));

export const welfareFacilityInspectionsRelations = relations(welfareFacilityInspections, ({ one }) => ({
  facility: one(welfareFacilities, { fields: [welfareFacilityInspections.facilityId], references: [welfareFacilities.id] }),
  inspectorUser: one(users, { fields: [welfareFacilityInspections.inspectorUserId], references: [users.id] }),
}));

export const employeeWelfareRequestsRelations = relations(employeeWelfareRequests, ({ one }) => ({
  company: one(companies, { fields: [employeeWelfareRequests.companyId], references: [companies.id] }),
  employee: one(employees, { fields: [employeeWelfareRequests.employeeId], references: [employees.id] }),
  assignedToUser: one(users, { fields: [employeeWelfareRequests.assignedToUserId], references: [users.id] }),
}));

export const safetyInspectionsRelations = relations(safetyInspections, ({ one }) => ({
  company: one(companies, { fields: [safetyInspections.companyId], references: [companies.id] }),
  location: one(locations, { fields: [safetyInspections.locationId], references: [locations.id] }),
}));

export const workplaceHazardsRelations = relations(workplaceHazards, ({ one }) => ({
  company: one(companies, { fields: [workplaceHazards.companyId], references: [companies.id] }),
  reportedByEmployee: one(employees, { fields: [workplaceHazards.reportedByEmployeeId], references: [employees.id] }),
  assignedToUser: one(users, { fields: [workplaceHazards.assignedToUserId], references: [users.id] }),
}));

// ==========================================
// 19. EMPLOYEE DOCUMENTS & DIGITAL RECORDS RELATIONS
// ==========================================

export const documentCategoriesRelations = relations(documentCategories, ({ one, many }) => ({
  company: one(companies, { fields: [documentCategories.companyId], references: [companies.id] }),
  documents: many(employeeDocuments),
}));

export const employeeDocumentsRelations = relations(employeeDocuments, ({ one, many }) => ({
  company: one(companies, { fields: [employeeDocuments.companyId], references: [companies.id] }),
  employee: one(employees, { fields: [employeeDocuments.employeeId], references: [employees.id] }),
  category: one(documentCategories, { fields: [employeeDocuments.categoryId], references: [documentCategories.id] }),
  verifiedByUser: one(users, { fields: [employeeDocuments.verifiedBy], references: [users.id] }),
  uploadedByUser: one(users, { fields: [employeeDocuments.uploadedByUserId], references: [users.id] }),
  versions: many(documentVersions),
  expiryAlerts: many(documentExpiryAlerts),
  accessLogs: many(documentAccessLogs),
}));

export const documentVersionsRelations = relations(documentVersions, ({ one }) => ({
  document: one(employeeDocuments, { fields: [documentVersions.documentId], references: [employeeDocuments.id] }),
  uploadedByUser: one(users, { fields: [documentVersions.uploadedByUserId], references: [users.id] }),
}));

export const documentExpiryAlertsRelations = relations(documentExpiryAlerts, ({ one }) => ({
  document: one(employeeDocuments, { fields: [documentExpiryAlerts.documentId], references: [employeeDocuments.id] }),
  employee: one(employees, { fields: [documentExpiryAlerts.employeeId], references: [employees.id] }),
}));

export const documentAccessLogsRelations = relations(documentAccessLogs, ({ one }) => ({
  document: one(employeeDocuments, { fields: [documentAccessLogs.documentId], references: [employeeDocuments.id] }),
  employee: one(employees, { fields: [documentAccessLogs.employeeId], references: [employees.id] }),
  user: one(users, { fields: [documentAccessLogs.userId], references: [users.id] }),
}));

export const documentRetentionPoliciesRelations = relations(documentRetentionPolicies, ({ one }) => ({
  company: one(companies, { fields: [documentRetentionPolicies.companyId], references: [companies.id] }),
}));

// ==========================================
// PHASE 20: HR FINANCE & BENEFITS ADMINISTRATION
// ==========================================

export const benefitCategories = pgTable('benefit_categories', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').references(() => companies.id, { onDelete: 'cascade' }),
  categoryCode: varchar('category_code', { length: 50 }).notNull(), // MEDICAL, HEALTH_INSURANCE, LIFE_INSURANCE, PROVIDENT_FUND, GRATUITY, BONUS, INCENTIVE, FUEL_ALLOWANCE, MOBILE_ALLOWANCE, TRAVEL_ALLOWANCE, WELFARE_OTHER
  categoryName: varchar('category_name', { length: 150 }).notNull(),
  description: text('description'),
  isTaxableDefault: boolean('is_taxable_default').notNull().default(true),
  taxTreatment: varchar('tax_treatment', { length: 40 }).notNull().default('TAXABLE'), // TAXABLE, EXEMPT, PARTIALLY_TAXABLE, REQUIRES_REVIEW
  payrollIntegrationType: varchar('payroll_integration_type', { length: 50 }).notNull().default('EARNING'), // EARNING, DEDUCTION, REIMBURSEMENT, STATUTORY, NON_MONETARY, OFF_CYCLE
  salaryComponentCode: varchar('salary_component_code', { length: 50 }),
  isActive: boolean('is_active').notNull().default(true),
  displayOrder: integer('display_order').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const benefitPolicies = pgTable('benefit_policies', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').references(() => companies.id, { onDelete: 'cascade' }),
  categoryId: uuid('category_id').references(() => benefitCategories.id, { onDelete: 'set null' }),
  categoryCode: varchar('category_code', { length: 50 }).notNull(),
  policyCode: varchar('policy_code', { length: 50 }).notNull().unique(),
  policyName: varchar('policy_name', { length: 200 }).notNull(),
  description: text('description'),
  eligibilityCriteria: text('eligibility_criteria'),
  eligibleGrades: text('eligible_grades').default('ALL'), // Comma-separated or 'ALL'
  eligibleDepartments: text('eligible_departments').default('ALL'),
  eligibleEmployeeCategories: text('eligible_employee_categories').default('ALL'),
  eligibleEmploymentTypes: text('eligible_employment_types').default('ALL'),
  minServiceMonths: integer('min_service_months').notNull().default(0),
  requiresConfirmation: boolean('requires_confirmation').notNull().default(false),
  calculationMethod: varchar('calculation_method', { length: 50 }).notNull().default('FIXED_AMOUNT'), // FIXED_AMOUNT, PERCENTAGE_OF_BASIC, PERCENTAGE_OF_GROSS, REIMBURSEMENT_CAP, FORMULA, NON_MONETARY
  monetaryValue: numeric('monetary_value', { precision: 15, scale: 2 }).default('0.00'),
  percentage: numeric('percentage', { precision: 6, scale: 2 }).default('0.00'),
  annualLimit: numeric('annual_limit', { precision: 15, scale: 2 }).default('0.00'),
  employerContributionRate: numeric('employer_contribution_rate', { precision: 6, scale: 2 }).default('0.00'),
  employeeContributionRate: numeric('employee_contribution_rate', { precision: 6, scale: 2 }).default('0.00'),
  employerContributionFixed: numeric('employer_contribution_fixed', { precision: 15, scale: 2 }).default('0.00'),
  employeeContributionFixed: numeric('employee_contribution_fixed', { precision: 15, scale: 2 }).default('0.00'),
  paymentFrequency: varchar('payment_frequency', { length: 40 }).notNull().default('MONTHLY'), // MONTHLY, ANNUAL, BI_ANNUAL, PER_CLAIM, UPON_SEPARATION, ONE_TIME
  taxTreatment: varchar('tax_treatment', { length: 40 }).notNull().default('TAXABLE'),
  taxExemptionLimit: numeric('tax_exemption_limit', { precision: 15, scale: 2 }).default('0.00'),
  effectiveStartDate: date('effective_start_date').notNull(),
  effectiveEndDate: date('effective_end_date'),
  requiresApproval: boolean('requires_approval').notNull().default(true),
  supportingDocsRequired: text('supporting_docs_required'),
  status: varchar('status', { length: 30 }).notNull().default('ACTIVE'), // ACTIVE, INACTIVE, DRAFT, SUPERSEDED
  remarks: text('remarks'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
  updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
});

export const employeeBenefitEligibilities = pgTable('employee_benefit_eligibilities', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').references(() => companies.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  policyId: uuid('policy_id').notNull().references(() => benefitPolicies.id, { onDelete: 'cascade' }),
  categoryCode: varchar('category_code', { length: 50 }).notNull(),
  isEligible: boolean('is_eligible').notNull().default(true),
  eligibilityReason: text('eligibility_reason'),
  calculatedEntitlement: numeric('calculated_entitlement', { precision: 15, scale: 2 }).default('0.00'),
  effectiveFrom: date('effective_from').notNull(),
  effectiveTo: date('effective_to'),
  lastEvaluatedAt: timestamp('last_evaluated_at', { withTimezone: true }).defaultNow(),
  status: varchar('status', { length: 30 }).notNull().default('ACTIVE'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const employeeBenefitEnrolments = pgTable('employee_benefit_enrolments', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').references(() => companies.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  policyId: uuid('policy_id').notNull().references(() => benefitPolicies.id, { onDelete: 'cascade' }),
  enrolmentNumber: varchar('enrolment_number', { length: 60 }).notNull().unique(),
  enrolmentDate: date('enrolment_date').notNull(),
  coverageStartDate: date('coverage_start_date').notNull(),
  coverageEndDate: date('coverage_end_date'),
  optedAmount: numeric('opted_amount', { precision: 15, scale: 2 }).default('0.00'),
  employeeContribution: numeric('employee_contribution', { precision: 15, scale: 2 }).default('0.00'),
  employerContribution: numeric('employer_contribution', { precision: 15, scale: 2 }).default('0.00'),
  dependantCount: integer('dependant_count').notNull().default(0),
  status: varchar('status', { length: 30 }).notNull().default('ACTIVE'), // ACTIVE, PENDING_APPROVAL, SUSPENDED, TERMINATED
  approvedBy: uuid('approved_by').references(() => users.id, { onDelete: 'set null' }),
  approvedAt: timestamp('approved_at', { withTimezone: true }),
  remarks: text('remarks'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const insurancePolicies = pgTable('insurance_policies', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').references(() => companies.id, { onDelete: 'cascade' }),
  policyNumber: varchar('policy_number', { length: 80 }).notNull(),
  insuranceProvider: varchar('insurance_provider', { length: 150 }).notNull(),
  insuranceType: varchar('insurance_type', { length: 50 }).notNull(), // GROUP_HEALTH, HOSPITALIZATION, ACCIDENT, LIFE, OPD_SPECIAL
  policyName: varchar('policy_name', { length: 200 }).notNull(),
  startDate: date('start_date').notNull(),
  endDate: date('end_date').notNull(),
  totalCoverageAmount: numeric('total_coverage_amount', { precision: 18, scale: 2 }),
  coveragePerEmployee: numeric('coverage_per_employee', { precision: 15, scale: 2 }),
  annualPremiumPerEmployee: numeric('annual_premium_per_employee', { precision: 12, scale: 2 }),
  employerContributionPercent: numeric('employer_contribution_percent', { precision: 6, scale: 2 }).default('100.00'),
  employeeContributionPercent: numeric('employee_contribution_percent', { precision: 6, scale: 2 }).default('0.00'),
  exclusions: text('exclusions'),
  renewalDate: date('renewal_date'),
  policyDocUrl: text('policy_doc_url'),
  contactPerson: varchar('contact_person', { length: 150 }),
  contactPhone: varchar('contact_phone', { length: 50 }),
  contactEmail: varchar('contact_email', { length: 150 }),
  status: varchar('status', { length: 30 }).notNull().default('ACTIVE'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const employeeInsuranceEnrolments = pgTable('employee_insurance_enrolments', {
  id: uuid('id').primaryKey().defaultRandom(),
  insurancePolicyId: uuid('insurance_policy_id').notNull().references(() => insurancePolicies.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  certificateNumber: varchar('certificate_number', { length: 80 }),
  enrolmentDate: date('enrolment_date').notNull(),
  sumInsured: numeric('sum_insured', { precision: 15, scale: 2 }).notNull(),
  premiumEmployeeShare: numeric('premium_employee_share', { precision: 12, scale: 2 }).default('0.00'),
  premiumEmployerShare: numeric('premium_employer_share', { precision: 12, scale: 2 }).default('0.00'),
  coverageStatus: varchar('coverage_status', { length: 30 }).notNull().default('ACTIVE'), // ACTIVE, SUSPENDED, CANCELLED, CLAIMED
  healthCardNumber: varchar('health_card_number', { length: 80 }),
  cardIssuanceDate: date('card_issuance_date'),
  cardExpiryDate: date('card_expiry_date'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const insuranceDependants = pgTable('insurance_dependants', {
  id: uuid('id').primaryKey().defaultRandom(),
  enrolmentId: uuid('enrolment_id').notNull().references(() => employeeInsuranceEnrolments.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  dependantName: varchar('dependant_name', { length: 150 }).notNull(),
  relationship: varchar('relationship', { length: 50 }).notNull(), // SPOUSE, CHILD, PARENT
  gender: varchar('gender', { length: 20 }),
  dateOfBirth: date('date_of_birth'),
  cnicOrBForm: varchar('cnic_or_b_form', { length: 50 }),
  coverageLimit: numeric('coverage_limit', { precision: 15, scale: 2 }),
  status: varchar('status', { length: 30 }).notNull().default('ACTIVE'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const insuranceNominees = pgTable('insurance_nominees', {
  id: uuid('id').primaryKey().defaultRandom(),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  policyType: varchar('policy_type', { length: 50 }).notNull().default('LIFE_INSURANCE'), // LIFE_INSURANCE, PROVIDENT_FUND, GRATUITY
  nomineeName: varchar('nominee_name', { length: 150 }).notNull(),
  relationship: varchar('relationship', { length: 50 }).notNull(),
  cnicNumber: varchar('cnic_number', { length: 50 }).notNull(),
  sharePercentage: numeric('share_percentage', { precision: 5, scale: 2 }).notNull().default('100.00'),
  dateOfBirth: date('date_of_birth'),
  isMinor: boolean('is_minor').notNull().default(false),
  guardianName: varchar('guardian_name', { length: 150 }),
  contactNumber: varchar('contact_number', { length: 50 }),
  address: text('address'),
  isVerified: boolean('is_verified').notNull().default(false),
  verifiedBy: uuid('verified_by').references(() => users.id, { onDelete: 'set null' }),
  status: varchar('status', { length: 30 }).notNull().default('ACTIVE'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const providentFundPolicies = pgTable('provident_fund_policies', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').references(() => companies.id, { onDelete: 'cascade' }),
  schemeName: varchar('scheme_name', { length: 150 }).notNull(),
  schemeCode: varchar('scheme_code', { length: 50 }).notNull().unique(),
  registrationNumber: varchar('registration_number', { length: 80 }),
  employeeContributionRate: numeric('employee_contribution_rate', { precision: 5, scale: 2 }).notNull().default('8.33'),
  employerContributionRate: numeric('employer_contribution_rate', { precision: 5, scale: 2 }).notNull().default('8.33'),
  salaryBasis: varchar('salary_basis', { length: 40 }).notNull().default('BASIC_SALARY'), // BASIC_SALARY, GROSS_SALARY
  minServiceMonthsForEmployerShare: integer('min_service_months_for_employer_share').notNull().default(12),
  vestingScheduleJson: text('vesting_schedule_json'), // JSON array e.g. [{"years":1,"vestedPercent":50},{"years":3,"vestedPercent":100}]
  annualInterestRate: numeric('annual_interest_rate', { precision: 5, scale: 2 }).default('10.50'),
  allowLoanAgainstPf: boolean('allow_loan_against_pf').notNull().default(true),
  maxLoanPercentOfEmployeeBalance: numeric('max_loan_percent_of_employee_balance', { precision: 5, scale: 2 }).default('80.00'),
  effectiveDate: date('effective_date').notNull(),
  status: varchar('status', { length: 30 }).notNull().default('ACTIVE'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const providentFundEnrolments = pgTable('provident_fund_enrolments', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').references(() => companies.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  pfPolicyId: uuid('pf_policy_id').references(() => providentFundPolicies.id, { onDelete: 'set null' }),
  pfAccountNumber: varchar('pf_account_number', { length: 60 }).notNull().unique(),
  enrolmentDate: date('enrolment_date').notNull(),
  currentEmployeeBalance: numeric('current_employee_balance', { precision: 15, scale: 2 }).notNull().default('0.00'),
  currentEmployerBalance: numeric('current_employer_balance', { precision: 15, scale: 2 }).notNull().default('0.00'),
  currentInterestBalance: numeric('current_interest_balance', { precision: 15, scale: 2 }).notNull().default('0.00'),
  totalPfBalance: numeric('total_pf_balance', { precision: 15, scale: 2 }).notNull().default('0.00'),
  status: varchar('status', { length: 30 }).notNull().default('ACTIVE'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const providentFundLedgers = pgTable('provident_fund_ledgers', {
  id: uuid('id').primaryKey().defaultRandom(),
  enrolmentId: uuid('enrolment_id').notNull().references(() => providentFundEnrolments.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  companyId: uuid('company_id').references(() => companies.id, { onDelete: 'cascade' }),
  transactionDate: date('transaction_date').notNull(),
  transactionType: varchar('transaction_type', { length: 50 }).notNull(), // MONTHLY_CONTRIBUTION, INTEREST_CREDIT, WITHDRAWAL_ADVANCE, LOAN_REPAYMENT, FINAL_SETTLEMENT, OPENING_BALANCE, MANUAL_ADJUSTMENT
  payrollPeriodId: uuid('payroll_period_id'),
  salaryMonth: varchar('salary_month', { length: 10 }), // '2026-07'
  employeeContribution: numeric('employee_contribution', { precision: 15, scale: 2 }).notNull().default('0.00'),
  employerContribution: numeric('employer_contribution', { precision: 15, scale: 2 }).notNull().default('0.00'),
  interestAmount: numeric('interest_amount', { precision: 15, scale: 2 }).notNull().default('0.00'),
  withdrawalAmount: numeric('withdrawal_amount', { precision: 15, scale: 2 }).notNull().default('0.00'),
  balanceAfterTransaction: numeric('balance_after_transaction', { precision: 15, scale: 2 }).notNull(),
  remarks: text('remarks'),
  referenceNumber: varchar('reference_number', { length: 100 }),
  postedBy: uuid('posted_by').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const providentFundWithdrawalRequests = pgTable('provident_fund_withdrawal_requests', {
  id: uuid('id').primaryKey().defaultRandom(),
  enrolmentId: uuid('enrolment_id').notNull().references(() => providentFundEnrolments.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  requestType: varchar('request_type', { length: 50 }).notNull(), // NON_REFUNDABLE_WITHDRAWAL, REFUNDABLE_LOAN, FINAL_SETTLEMENT
  requestedAmount: numeric('requested_amount', { precision: 15, scale: 2 }).notNull(),
  approvedAmount: numeric('approved_amount', { precision: 15, scale: 2 }).default('0.00'),
  reason: text('reason'),
  status: varchar('status', { length: 30 }).notNull().default('SUBMITTED'), // SUBMITTED, UNDER_REVIEW, APPROVED, REJECTED, DISBURSED
  approvedBy: uuid('approved_by').references(() => users.id, { onDelete: 'set null' }),
  approvedAt: timestamp('approved_at', { withTimezone: true }),
  disbursedDate: date('disbursed_date'),
  remarks: text('remarks'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const gratuityPolicies = pgTable('gratuity_policies', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').references(() => companies.id, { onDelete: 'cascade' }),
  policyCode: varchar('policy_code', { length: 50 }).notNull().unique(),
  policyName: varchar('policy_name', { length: 150 }).notNull(),
  applicableJurisdiction: varchar('applicable_jurisdiction', { length: 150 }).default('Pakistan Labour Laws (Standing Orders 1968)'),
  minServiceYears: numeric('min_service_years', { precision: 4, scale: 2 }).notNull().default('1.00'),
  daysPerYearOfService: integer('days_per_year_of_service').notNull().default(30),
  wageCalculationBasis: varchar('wage_calculation_basis', { length: 40 }).notNull().default('LAST_DRAWN_BASIC'), // LAST_DRAWN_BASIC, LAST_DRAWN_GROSS
  proratePartialYears: boolean('prorate_partial_years').notNull().default(true),
  effectiveStartDate: date('effective_start_date').notNull(),
  status: varchar('status', { length: 30 }).notNull().default('ACTIVE'),
  remarks: text('remarks'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const gratuityCalculations = pgTable('gratuity_calculations', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').references(() => companies.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  policyId: uuid('policy_id').references(() => gratuityPolicies.id, { onDelete: 'set null' }),
  calculationType: varchar('calculation_type', { length: 40 }).notNull().default('PERIODIC_LIABILITY_ESTIMATE'), // PERIODIC_LIABILITY_ESTIMATE, SEPARATION_FINAL_SETTLEMENT
  joiningDate: date('joining_date').notNull(),
  calculationDate: date('calculation_date').notNull(),
  completedYears: numeric('completed_years', { precision: 5, scale: 2 }).notNull(),
  lastDrawnBasicSalary: numeric('last_drawn_basic_salary', { precision: 15, scale: 2 }).notNull(),
  dailyWageRate: numeric('daily_wage_rate', { precision: 15, scale: 2 }).notNull(),
  formulaApplied: text('formula_applied'),
  estimatedGratuityAmount: numeric('estimated_gratuity_amount', { precision: 15, scale: 2 }).notNull(),
  approvedGratuityAmount: numeric('approved_gratuity_amount', { precision: 15, scale: 2 }),
  status: varchar('status', { length: 30 }).notNull().default('ACCRUED_LIABILITY'), // ACCRUED_LIABILITY, PENDING_APPROVAL, APPROVED_ENTITLEMENT, SETTLED_IN_SEPARATION, PAID
  settlementId: uuid('settlement_id'),
  settledDate: date('settled_date'),
  approvedBy: uuid('approved_by').references(() => users.id, { onDelete: 'set null' }),
  remarks: text('remarks'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const incentiveSchemes = pgTable('incentive_schemes', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').references(() => companies.id, { onDelete: 'cascade' }),
  schemeCode: varchar('scheme_code', { length: 50 }).notNull().unique(),
  schemeName: varchar('scheme_name', { length: 150 }).notNull(),
  schemeType: varchar('scheme_type', { length: 50 }).notNull(), // PRODUCTION_TARGET, QUALITY_YIELD, SALES_TARGET, ATTENDANCE_PUNCTUALITY, KPI_PERFORMANCE
  targetDepartment: varchar('target_department', { length: 100 }),
  metricName: varchar('metric_name', { length: 100 }).notNull(),
  targetValue: numeric('target_value', { precision: 15, scale: 2 }).notNull(),
  thresholdPercent: numeric('threshold_percent', { precision: 6, scale: 2 }).default('90.00'),
  ratePerUnitAboveTarget: numeric('rate_per_unit_above_target', { precision: 12, scale: 2 }),
  fixedBonusAtTarget: numeric('fixed_bonus_at_target', { precision: 12, scale: 2 }),
  maxIncentiveCap: numeric('max_incentive_cap', { precision: 15, scale: 2 }),
  effectiveStartDate: date('effective_start_date').notNull(),
  effectiveEndDate: date('effective_end_date'),
  status: varchar('status', { length: 30 }).notNull().default('ACTIVE'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const employeeIncentiveResults = pgTable('employee_incentive_results', {
  id: uuid('id').primaryKey().defaultRandom(),
  schemeId: uuid('scheme_id').notNull().references(() => incentiveSchemes.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  companyId: uuid('company_id').references(() => companies.id, { onDelete: 'cascade' }),
  payrollPeriodId: uuid('payroll_period_id'),
  periodMonth: varchar('period_month', { length: 10 }).notNull(), // '2026-07'
  targetValue: numeric('target_value', { precision: 15, scale: 2 }),
  actualValue: numeric('actual_value', { precision: 15, scale: 2 }),
  achievementPercent: numeric('achievement_percent', { precision: 6, scale: 2 }),
  calculatedIncentive: numeric('calculated_incentive', { precision: 15, scale: 2 }).notNull(),
  approvedIncentive: numeric('approved_incentive', { precision: 15, scale: 2 }).notNull(),
  status: varchar('status', { length: 30 }).notNull().default('PENDING_APPROVAL'), // PENDING_APPROVAL, APPROVED, PROCESSED_IN_PAYROLL, REJECTED
  approvedBy: uuid('approved_by').references(() => users.id, { onDelete: 'set null' }),
  payrollItemId: uuid('payroll_item_id'),
  remarks: text('remarks'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const benefitClaims = pgTable('benefit_claims', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').references(() => companies.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  claimReference: varchar('claim_reference', { length: 60 }).notNull().unique(),
  categoryCode: varchar('category_code', { length: 50 }).notNull(), // MEDICAL, TRAVEL, MOBILE, EDUCATION_AID, WELFARE_OTHER
  policyId: uuid('policy_id').references(() => benefitPolicies.id, { onDelete: 'set null' }),
  claimDate: date('claim_date').notNull(),
  claimedAmount: numeric('claimed_amount', { precision: 15, scale: 2 }).notNull(),
  approvedAmount: numeric('approved_amount', { precision: 15, scale: 2 }).default('0.00'),
  rejectedAmount: numeric('rejected_amount', { precision: 15, scale: 2 }).default('0.00'),
  patientOrBeneficiaryName: varchar('patient_or_beneficiary_name', { length: 150 }),
  expenseDate: date('expense_date').notNull(),
  expenseDescription: text('expense_description').notNull(),
  receiptNumbers: varchar('receipt_numbers', { length: 200 }),
  receiptDocsUrl: text('receipt_docs_url'),
  paymentMethod: varchar('payment_method', { length: 40 }).notNull().default('PAYROLL_REIMBURSEMENT'), // PAYROLL_REIMBURSEMENT, DIRECT_BANK_TRANSFER, CASH_VOUCHER
  status: varchar('status', { length: 40 }).notNull().default('SUBMITTED'), // SUBMITTED, VERIFIED, APPROVED, PARTIALLY_APPROVED, REJECTED, PAYROLL_POSTED, PAID
  verifiedBy: uuid('verified_by').references(() => users.id, { onDelete: 'set null' }),
  verifiedAt: timestamp('verified_at', { withTimezone: true }),
  approvedBy: uuid('approved_by').references(() => users.id, { onDelete: 'set null' }),
  approvedAt: timestamp('approved_at', { withTimezone: true }),
  payrollPeriodId: uuid('payroll_period_id'),
  paymentDate: date('payment_date'),
  remarks: text('remarks'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const travelClaims = pgTable('travel_claims', {
  id: uuid('id').primaryKey().defaultRandom(),
  claimId: uuid('claim_id').notNull().references(() => benefitClaims.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  travelPurpose: varchar('travel_purpose', { length: 250 }).notNull(),
  travelType: varchar('travel_type', { length: 50 }).notNull().default('LOCAL_CONVEYANCE'), // LOCAL_CONVEYANCE, OUTSTATION_DOMESTIC, INTERNATIONAL_BUSINESS
  originCity: varchar('origin_city', { length: 100 }).notNull(),
  destinationCity: varchar('destination_city', { length: 100 }).notNull(),
  departureDate: date('departure_date').notNull(),
  returnDate: date('return_date'),
  distanceKm: numeric('distance_km', { precision: 8, scale: 2 }),
  modeOfTransport: varchar('mode_of_transport', { length: 50 }), // COMPANY_VEHICLE, OWN_CAR, TRAIN, AIR, PUBLIC_BUS, CAREEM_UBER
  hotelExpenses: numeric('hotel_expenses', { precision: 15, scale: 2 }).default('0.00'),
  dailyAllowanceDiem: numeric('daily_allowance_diem', { precision: 15, scale: 2 }).default('0.00'),
  conveyanceExpenses: numeric('conveyance_expenses', { precision: 15, scale: 2 }).default('0.00'),
  mealExpenses: numeric('meal_expenses', { precision: 15, scale: 2 }).default('0.00'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const employeeBenefitHistory = pgTable('employee_benefit_history', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').references(() => companies.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  benefitName: varchar('benefit_name', { length: 150 }).notNull(),
  categoryCode: varchar('category_code', { length: 50 }).notNull(),
  eventType: varchar('event_type', { length: 50 }).notNull(), // ENROLMENT, ELIGIBILITY_CHANGE, RATE_REVISION, BENEFIT_PAYMENT, CLAIM_SUBMISSION, CLAIM_APPROVED, PROMOTION_REASSESSMENT, TERMINATION_SETTLEMENT
  eventDate: date('event_date').notNull(),
  amount: numeric('amount', { precision: 15, scale: 2 }),
  previousState: text('previous_state'),
  newState: text('new_state'),
  notes: text('notes'),
  referenceCode: varchar('reference_code', { length: 80 }),
  actionByUserId: uuid('action_by_user_id').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

// Relations for Phase 20
export const benefitCategoriesRelations = relations(benefitCategories, ({ one, many }) => ({
  company: one(companies, { fields: [benefitCategories.companyId], references: [companies.id] }),
  policies: many(benefitPolicies),
}));

export const benefitPoliciesRelations = relations(benefitPolicies, ({ one, many }) => ({
  company: one(companies, { fields: [benefitPolicies.companyId], references: [companies.id] }),
  category: one(benefitCategories, { fields: [benefitPolicies.categoryId], references: [benefitCategories.id] }),
  enrolments: many(employeeBenefitEnrolments),
  eligibilities: many(employeeBenefitEligibilities),
}));

export const employeeBenefitEligibilitiesRelations = relations(employeeBenefitEligibilities, ({ one }) => ({
  employee: one(employees, { fields: [employeeBenefitEligibilities.employeeId], references: [employees.id] }),
  policy: one(benefitPolicies, { fields: [employeeBenefitEligibilities.policyId], references: [benefitPolicies.id] }),
}));

export const employeeBenefitEnrolmentsRelations = relations(employeeBenefitEnrolments, ({ one }) => ({
  employee: one(employees, { fields: [employeeBenefitEnrolments.employeeId], references: [employees.id] }),
  policy: one(benefitPolicies, { fields: [employeeBenefitEnrolments.policyId], references: [benefitPolicies.id] }),
}));

export const insurancePoliciesRelations = relations(insurancePolicies, ({ one, many }) => ({
  company: one(companies, { fields: [insurancePolicies.companyId], references: [companies.id] }),
  enrolments: many(employeeInsuranceEnrolments),
}));

export const employeeInsuranceEnrolmentsRelations = relations(employeeInsuranceEnrolments, ({ one, many }) => ({
  insurancePolicy: one(insurancePolicies, { fields: [employeeInsuranceEnrolments.insurancePolicyId], references: [insurancePolicies.id] }),
  employee: one(employees, { fields: [employeeInsuranceEnrolments.employeeId], references: [employees.id] }),
  dependants: many(insuranceDependants),
}));

export const providentFundPoliciesRelations = relations(providentFundPolicies, ({ one, many }) => ({
  company: one(companies, { fields: [providentFundPolicies.companyId], references: [companies.id] }),
  enrolments: many(providentFundEnrolments),
}));

export const providentFundEnrolmentsRelations = relations(providentFundEnrolments, ({ one, many }) => ({
  employee: one(employees, { fields: [providentFundEnrolments.employeeId], references: [employees.id] }),
  pfPolicy: one(providentFundPolicies, { fields: [providentFundEnrolments.pfPolicyId], references: [providentFundPolicies.id] }),
  ledgers: many(providentFundLedgers),
  withdrawalRequests: many(providentFundWithdrawalRequests),
}));

export const benefitClaimsRelations = relations(benefitClaims, ({ one, many }) => ({
  employee: one(employees, { fields: [benefitClaims.employeeId], references: [employees.id] }),
  policy: one(benefitPolicies, { fields: [benefitClaims.policyId], references: [benefitPolicies.id] }),
  travelClaimDetails: many(travelClaims),
}));

// ==========================================
// PHASE 21: HR REPORTING & ANALYTICS GOVERNANCE
// ==========================================

export const reportingMetricDefinitions = pgTable('reporting_metric_definitions', {
  id: uuid('id').primaryKey().defaultRandom(),
  kpiCode: varchar('kpi_code', { length: 50 }).notNull().unique(),
  kpiName: varchar('kpi_name', { length: 150 }).notNull(),
  description: text('description'),
  category: varchar('category', { length: 50 }).notNull(), // WORKFORCE, ATTENDANCE, PAYROLL, TURNOVER, RECRUITMENT, TRAINING, PERFORMANCE, COMPLIANCE
  formula: text('formula').notNull(),
  dataSource: varchar('data_source', { length: 100 }).notNull(),
  frequency: varchar('frequency', { length: 30 }).notNull().default('MONTHLY'), // DAILY, WEEKLY, MONTHLY, QUARTERLY, ANNUALLY
  targetValue: numeric('target_value', { precision: 12, scale: 2 }).notNull(),
  minimumAcceptable: numeric('minimum_acceptable', { precision: 12, scale: 2 }),
  maximumValue: numeric('maximum_value', { precision: 12, scale: 2 }),
  measurementUnit: varchar('measurement_unit', { length: 30 }).notNull().default('%'), // %, DAYS, HOURS, RATIO, CURRENCY, COUNT
  direction: varchar('direction', { length: 30 }).notNull().default('HIGHER_IS_BETTER'), // HIGHER_IS_BETTER, LOWER_IS_BETTER
  responsibleDept: varchar('responsible_dept', { length: 100 }),
  responsiblePerson: varchar('responsible_person', { length: 100 }),
  status: varchar('status', { length: 20 }).notNull().default('ACTIVE'), // ACTIVE, INACTIVE, DRAFT
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  createdBy: uuid('created_by').references(() => users.id),
});

export const reportingSavedReports = pgTable('reporting_saved_reports', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').references(() => companies.id, { onDelete: 'cascade' }),
  reportName: varchar('report_name', { length: 150 }).notNull(),
  description: text('description'),
  category: varchar('category', { length: 50 }).notNull(), // HEADCOUNT, ATTENDANCE, PAYROLL, COST, TURNOVER, RECRUITMENT, PERFORMANCE, TRAINING, DISCIPLINE, COMPLIANCE, CUSTOM
  dataset: varchar('dataset', { length: 50 }).notNull(), // employees, attendance, payroll, leaves, separations, recruitment, training, appraisals, discipline
  selectedColumns: jsonb('selected_columns').notNull().$type<string[]>(),
  columnAliases: jsonb('column_aliases').$type<Record<string, string>>(),
  columnOrder: jsonb('column_order').$type<string[]>(),
  filters: jsonb('filters').$type<Record<string, any>>(),
  dateRangeConfig: jsonb('date_range_config').$type<{ preset?: string; startDate?: string; endDate?: string }>(),
  groupBy: varchar('group_by', { length: 50 }),
  sortBy: varchar('sort_by', { length: 50 }),
  sortDirection: varchar('sort_direction', { length: 10 }).default('ASC'),
  summaryCalculations: jsonb('summary_calculations').$type<Array<{ field: string; type: 'COUNT' | 'SUM' | 'AVG' | 'MIN' | 'MAX' }>>(),
  isShared: boolean('is_shared').notNull().default(false),
  sharingScope: varchar('sharing_scope', { length: 30 }).default('PRIVATE'), // PRIVATE, ALL_AUTHORIZED, SPECIFIC_ROLES, SPECIFIC_USERS
  sharedRoles: jsonb('shared_roles').$type<string[]>(),
  lastRunAt: timestamp('last_run_at', { withTimezone: true }),
  runCount: integer('run_count').default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  createdBy: uuid('created_by').references(() => users.id),
});

export const reportingSchedules = pgTable('reporting_schedules', {
  id: uuid('id').primaryKey().defaultRandom(),
  scheduleName: varchar('schedule_name', { length: 150 }).notNull(),
  reportType: varchar('report_type', { length: 100 }).notNull(),
  savedReportId: uuid('saved_report_id').references(() => reportingSavedReports.id),
  frequency: varchar('frequency', { length: 30 }).notNull(), // DAILY, WEEKLY, MONTHLY, QUARTERLY
  deliveryFormat: varchar('delivery_format', { length: 20 }).notNull().default('XLSX'), // XLSX, CSV, PDF, SUMMARY_EMAIL
  recipients: jsonb('recipients').notNull().$type<string[]>(),
  runTime: varchar('run_time', { length: 10 }).default('08:00'),
  dayOfWeek: integer('day_of_week'), // 0-6 (0=Sunday)
  dayOfMonth: integer('day_of_month'), // 1-31
  status: varchar('status', { length: 20 }).notNull().default('ACTIVE'), // ACTIVE, PAUSED
  lastRunAt: timestamp('last_run_at', { withTimezone: true }),
  nextRunAt: timestamp('next_run_at', { withTimezone: true }),
  lastStatus: varchar('last_status', { length: 30 }), // SUCCESS, FAILED
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  createdBy: uuid('created_by').references(() => users.id),
});

export const reportingExecutionHistory = pgTable('reporting_execution_history', {
  id: uuid('id').primaryKey().defaultRandom(),
  reportTitle: varchar('report_title', { length: 200 }).notNull(),
  category: varchar('category', { length: 50 }).notNull(),
  format: varchar('format', { length: 20 }).notNull(), // XLSX, CSV, PDF, PREVIEW
  filtersApplied: jsonb('filters_applied').$type<Record<string, any>>(),
  recordCount: integer('record_count').default(0),
  status: varchar('status', { length: 20 }).notNull().default('COMPLETED'), // COMPLETED, FAILED
  executionDurationMs: integer('execution_duration_ms').default(0),
  generatedBy: varchar('generated_by', { length: 150 }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const reportingMetricDefinitionsRelations = relations(reportingMetricDefinitions, ({ one }) => ({
  creator: one(users, { fields: [reportingMetricDefinitions.createdBy], references: [users.id] }),
}));

export const reportingSavedReportsRelations = relations(reportingSavedReports, ({ one, many }) => ({
  creator: one(users, { fields: [reportingSavedReports.createdBy], references: [users.id] }),
  schedules: many(reportingSchedules),
}));

export const reportingSchedulesRelations = relations(reportingSchedules, ({ one }) => ({
  savedReport: one(reportingSavedReports, { fields: [reportingSchedules.savedReportId], references: [reportingSavedReports.id] }),
  creator: one(users, { fields: [reportingSchedules.createdBy], references: [users.id] }),
}));

// ==========================================
// PHASE 22: EMPLOYEE SELF-SERVICE (ESS)
// ==========================================

export const employeeProfileChangeRequests = pgTable('employee_profile_change_requests', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  fieldName: varchar('field_name', { length: 80 }).notNull(),
  fieldLabel: varchar('field_label', { length: 100 }).notNull(),
  currentValue: text('current_value'),
  requestedValue: text('requested_value').notNull(),
  reason: text('reason').notNull(),
  supportingDocUrl: text('supporting_doc_url'),
  status: varchar('status', { length: 30 }).notNull().default('PENDING'), // PENDING, APPROVED, REJECTED, CANCELLED
  requestedAt: timestamp('requested_at', { withTimezone: true }).notNull().defaultNow(),
  approvedBy: uuid('approved_by').references(() => users.id),
  approvedAt: timestamp('approved_at', { withTimezone: true }),
  reviewRemarks: text('review_remarks'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const employeeHrServiceRequests = pgTable('employee_hr_service_requests', {
  id: uuid('id').primaryKey().defaultRandom(),
  requestNumber: varchar('request_number', { length: 50 }).notNull().unique(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  requestType: varchar('request_type', { length: 80 }).notNull(), // EMPLOYMENT_VERIFICATION, EXPERIENCE_CERTIFICATE, SALARY_CERTIFICATE, HR_LETTER, ADDRESS_UPDATE, DUPLICATE_DOCUMENT, GENERAL_QUERY, OTHER
  priority: varchar('priority', { length: 20 }).notNull().default('MEDIUM'), // LOW, MEDIUM, HIGH, URGENT
  subject: varchar('subject', { length: 200 }).notNull(),
  description: text('description').notNull(),
  requiredByDate: date('required_by_date'),
  supportingDocUrl: text('supporting_doc_url'),
  status: varchar('status', { length: 30 }).notNull().default('SUBMITTED'), // SUBMITTED, IN_REVIEW, IN_PROGRESS, COMPLETED, REJECTED, CANCELLED
  assignedTo: uuid('assigned_to').references(() => users.id),
  hrResponse: text('hr_response'),
  issuedDocUrl: text('issued_doc_url'),
  completedAt: timestamp('completed_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const employeeEssPreferences = pgTable('employee_ess_preferences', {
  id: uuid('id').primaryKey().defaultRandom(),
  employeeId: uuid('employee_id').notNull().unique().references(() => employees.id, { onDelete: 'cascade' }),
  preferredLanguage: varchar('preferred_language', { length: 10 }).notNull().default('en'), // en, ur
  emailNotifications: boolean('email_notifications').notNull().default(true),
  smsNotifications: boolean('sms_notifications').notNull().default(true),
  whatsappNotifications: boolean('whatsapp_notifications').notNull().default(false),
  quickActions: text('quick_actions').default('["mark-attendance","my-leave","salary-slips","my-requests"]'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const employeeProfileChangeRequestsRelations = relations(employeeProfileChangeRequests, ({ one }) => ({
  employee: one(employees, { fields: [employeeProfileChangeRequests.employeeId], references: [employees.id] }),
  company: one(companies, { fields: [employeeProfileChangeRequests.companyId], references: [companies.id] }),
  approver: one(users, { fields: [employeeProfileChangeRequests.approvedBy], references: [users.id] }),
}));

export const employeeHrServiceRequestsRelations = relations(employeeHrServiceRequests, ({ one }) => ({
  employee: one(employees, { fields: [employeeHrServiceRequests.employeeId], references: [employees.id] }),
  company: one(companies, { fields: [employeeHrServiceRequests.companyId], references: [companies.id] }),
  assignedUser: one(users, { fields: [employeeHrServiceRequests.assignedTo], references: [users.id] }),
}));

export const employeeEssPreferencesRelations = relations(employeeEssPreferences, ({ one }) => ({
  employee: one(employees, { fields: [employeeEssPreferences.employeeId], references: [employees.id] }),
}));

// ==========================================
// MANAGER / HOD SELF-SERVICE: DELEGATED APPROVALS
// ==========================================

export const managerDelegations = pgTable('manager_delegations', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').references(() => companies.id, { onDelete: 'cascade' }),
  delegatorEmployeeId: uuid('delegator_employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  delegatorUserId: uuid('delegator_user_id').references(() => users.id, { onDelete: 'set null' }),
  delegateEmployeeId: uuid('delegate_employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  delegateUserId: uuid('delegate_user_id').references(() => users.id, { onDelete: 'set null' }),
  approvalType: varchar('approval_type', { length: 50 }).notNull().default('ALL'), // ALL, LEAVE, ATTENDANCE, OVERTIME, REGULARIZATION, TRAINING, REQUISITION
  scopeType: varchar('scope_type', { length: 50 }).notNull().default('ALL_TEAMS'), // ALL_TEAMS, DEPARTMENT, SECTION, DIRECT_REPORTS
  departmentId: uuid('department_id').references(() => departments.id, { onDelete: 'set null' }),
  startDate: date('start_date').notNull(),
  endDate: date('end_date').notNull(),
  reason: text('reason').notNull(),
  authorizationReference: varchar('authorization_reference', { length: 100 }),
  status: varchar('status', { length: 20 }).notNull().default('ACTIVE'), // ACTIVE, REVOKED, EXPIRED
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
  updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
});

// ==========================================
// CENTRAL ADMINISTRATION & SECURITY MANAGEMENT
// ==========================================

export const userLocationAccess = pgTable('user_location_access', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  locationId: uuid('location_id').notNull().references(() => locations.id, { onDelete: 'cascade' }),
  assignedAt: timestamp('assigned_at', { withTimezone: true }).notNull().defaultNow(),
  assignedBy: uuid('assigned_by').references(() => users.id, { onDelete: 'set null' }),
}, (t) => [
  uniqueIndex('uq_user_location_access').on(t.userId, t.locationId),
]);

export const userDepartmentAccess = pgTable('user_department_access', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  departmentId: uuid('department_id').notNull().references(() => departments.id, { onDelete: 'cascade' }),
  assignedAt: timestamp('assigned_at', { withTimezone: true }).notNull().defaultNow(),
  assignedBy: uuid('assigned_by').references(() => users.id, { onDelete: 'set null' }),
}, (t) => [
  uniqueIndex('uq_user_department_access').on(t.userId, t.departmentId),
]);

export const userCompanyAccess = pgTable('user_company_access', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
  assignedAt: timestamp('assigned_at', { withTimezone: true }).notNull().defaultNow(),
  assignedBy: uuid('assigned_by').references(() => users.id, { onDelete: 'set null' }),
}, (t) => [
  uniqueIndex('uq_user_company_access').on(t.userId, t.companyId),
]);

export const userLoginHistory = pgTable('user_login_history', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
  email: varchar('email', { length: 255 }).notNull(),
  status: varchar('status', { length: 30 }).notNull(), // SUCCESS, FAILED, LOCKED, PASSWORD_RESET, SESSION_REVOKED
  failureReason: varchar('failure_reason', { length: 255 }),
  ipAddress: varchar('ip_address', { length: 45 }),
  userAgent: text('user_agent'),
  sessionRef: varchar('session_ref', { length: 128 }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const userSessions = pgTable('user_sessions', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  sessionToken: varchar('session_token', { length: 128 }).notNull().unique(),
  ipAddress: varchar('ip_address', { length: 45 }),
  userAgent: text('user_agent'),
  deviceInfo: varchar('device_info', { length: 150 }),
  status: varchar('status', { length: 20 }).notNull().default('ACTIVE'), // ACTIVE, REVOKED, EXPIRED
  lastActiveAt: timestamp('last_active_at', { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  revokedAt: timestamp('revoked_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const systemSecurityPolicies = pgTable('system_security_policies', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id'),
  minPasswordLength: integer('min_password_length').notNull().default(8),
  requireUppercase: boolean('require_uppercase').notNull().default(true),
  requireLowercase: boolean('require_lowercase').notNull().default(true),
  requireNumbers: boolean('require_numbers').notNull().default(true),
  requireSpecialChars: boolean('require_special_chars').notNull().default(true),
  maxFailedLoginAttempts: integer('max_failed_login_attempts').notNull().default(5),
  lockoutDurationMinutes: integer('lockout_duration_minutes').notNull().default(15),
  sessionTimeoutMinutes: integer('session_timeout_minutes').notNull().default(60),
  mfaEnforcedForPrivileged: boolean('mfa_enforced_for_privileged').notNull().default(false),
  passwordExpiryDays: integer('password_expiry_days').notNull().default(90),
  preventPasswordReuseCount: integer('prevent_password_reuse_count').notNull().default(3),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
});

export const systemBackups = pgTable('system_backups', {
  id: uuid('id').primaryKey().defaultRandom(),
  backupName: varchar('backup_name', { length: 150 }).notNull(),
  backupType: varchar('backup_type', { length: 50 }).notNull(), // FULL_DATABASE, SCHEMA_ONLY, DOCUMENTS_METADATA
  destination: varchar('destination', { length: 255 }).notNull().default('cloud_sql_storage/snapshots'),
  fileSizeBytes: bigint('file_size_bytes', { mode: 'number' }).notNull().default(0),
  tableCount: integer('table_count').notNull().default(0),
  recordCount: integer('record_count').notNull().default(0),
  status: varchar('status', { length: 30 }).notNull().default('COMPLETED'), // COMPLETED, FAILED, IN_PROGRESS
  checksum: varchar('checksum', { length: 128 }),
  verificationStatus: varchar('verification_status', { length: 30 }).notNull().default('UNVERIFIED'), // VERIFIED, UNVERIFIED, FAILED
  verifiedAt: timestamp('verified_at', { withTimezone: true }),
  metadataJson: jsonb('metadata_json'),
  errorMessage: text('error_message'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
});

export const systemRecoveryLogs = pgTable('system_recovery_logs', {
  id: uuid('id').primaryKey().defaultRandom(),
  backupId: uuid('backup_id').references(() => systemBackups.id, { onDelete: 'set null' }),
  recoveryType: varchar('recovery_type', { length: 50 }).notNull(), // VERIFICATION_TEST, POINT_IN_TIME, DISASTER_RECOVERY
  targetEnvironment: varchar('target_environment', { length: 50 }).notNull(), // ISOLATED_SANDBOX, STAGING, PRODUCTION
  status: varchar('status', { length: 30 }).notNull().default('COMPLETED'), // PENDING_APPROVAL, IN_PROGRESS, COMPLETED, FAILED
  tablesRestored: integer('tables_restored').notNull().default(0),
  recordsVerified: integer('records_verified').notNull().default(0),
  verificationResultsJson: jsonb('verification_results_json'),
  notes: text('notes'),
  performedBy: uuid('performed_by').references(() => users.id, { onDelete: 'set null' }),
  performedAt: timestamp('performed_at', { withTimezone: true }).notNull().defaultNow(),
});

export const systemIntegrations = pgTable('system_integrations', {
  id: uuid('id').primaryKey().defaultRandom(),
  integrationCode: varchar('integration_code', { length: 50 }).notNull().unique(), // ZKTECO_BIOMETRIC, EMAIL_SMTP, SMS_PAKISTAN, WHATSAPP_BUSINESS, MOBILE_PUSH_ANDROID, WEBHOOK_OUTBOUND
  integrationName: varchar('integration_name', { length: 100 }).notNull(),
  category: varchar('category', { length: 50 }).notNull(), // ATTENDANCE, COMMUNICATION, INTEGRATION
  environment: varchar('environment', { length: 30 }).notNull().default('PRODUCTION'),
  status: varchar('status', { length: 30 }).notNull().default('ACTIVE'), // ACTIVE, INACTIVE, ERROR, DEGRADED, PLANNED
  connectionStatus: varchar('connection_status', { length: 30 }).notNull().default('CONNECTED'), // CONNECTED, DISCONNECTED, TEST_FAILED, PLANNED_PHASE
  configJson: jsonb('config_json'),
  lastHealthCheckAt: timestamp('last_health_check_at', { withTimezone: true }),
  lastSuccessAt: timestamp('last_success_at', { withTimezone: true }),
  lastFailureAt: timestamp('last_failure_at', { withTimezone: true }),
  errorCount: integer('error_count').notNull().default(0),
  lastError: text('last_error'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
});

// PHASE 24: TEAM AVAILABILITY CALENDAR & COVERAGE PLANNING (MSS)
// ===============================================================
export const teamAvailabilitySettings = pgTable('team_availability_settings', {
  id: uuid('id').primaryKey().defaultRandom(),
  managerEmployeeId: uuid('manager_employee_id').notNull().unique().references(() => employees.id, { onDelete: 'cascade' }),
  departmentId: uuid('department_id').references(() => departments.id, { onDelete: 'set null' }),
  minStaffingThreshold: integer('min_staffing_threshold').notNull().default(5),
  minStaffingPercentage: numeric('min_staffing_percentage', { precision: 5, scale: 2 }).notNull().default('70.00'),
  alertEnabled: boolean('alert_enabled').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('idx_team_avail_settings_mgr').on(t.managerEmployeeId),
  index('idx_team_avail_settings_dept').on(t.departmentId),
]);

export const teamAvailabilitySettingsRelations = relations(teamAvailabilitySettings, ({ one }) => ({
  manager: one(employees, { fields: [teamAvailabilitySettings.managerEmployeeId], references: [employees.id] }),
  department: one(departments, { fields: [teamAvailabilitySettings.departmentId], references: [departments.id] }),
}));

// ===============================================================
// PHASE 25: TRAINING QUIZZES & ASSESSMENTS (TRAINING & DEV)
// ===============================================================

// 1. Reusable Question Bank
export const trainingQuestionBank = pgTable('training_question_bank', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
  category: varchar('category', { length: 100 }).notNull().default('GENERAL'),
  topic: varchar('topic', { length: 150 }),
  difficultyLevel: varchar('difficulty_level', { length: 20 }).notNull().default('MEDIUM'), // EASY, MEDIUM, HARD
  questionType: varchar('question_type', { length: 50 }).notNull(), // MULTIPLE_CHOICE_SINGLE, MULTIPLE_CHOICE_MULTIPLE, TRUE_FALSE, YES_NO, SHORT_ANSWER, DESCRIPTIVE, RATING_SCALE
  questionText: text('question_text').notNull(),
  instructions: text('instructions'),
  answerOptionsJson: jsonb('answer_options_json'),
  correctAnswersJson: jsonb('correct_answers_json'),
  defaultMarks: numeric('default_marks', { precision: 5, scale: 2 }).notNull().default('1.00'),
  allowPartialMarks: boolean('allow_partial_marks').notNull().default(false),
  attachmentUrl: text('attachment_url'),
  attachmentName: varchar('attachment_name', { length: 255 }),
  isActive: boolean('is_active').notNull().default(true),
  createdBy: uuid('created_by').references(() => users.id),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('idx_tqb_company').on(t.companyId),
  index('idx_tqb_category').on(t.category),
  index('idx_tqb_type').on(t.questionType),
]);

export const trainingQuestionBankRelations = relations(trainingQuestionBank, ({ one, many }) => ({
  company: one(companies, { fields: [trainingQuestionBank.companyId], references: [companies.id] }),
  createdByUser: one(users, { fields: [trainingQuestionBank.createdBy], references: [users.id] }),
  questions: many(trainingQuizQuestions),
}));

// 2. Training Quizzes Master
export const trainingQuizzes = pgTable('training_quizzes', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
  programId: uuid('program_id').references(() => trainingPrograms.id, { onDelete: 'set null' }),
  sessionId: uuid('session_id').references(() => trainingSessions.id, { onDelete: 'set null' }),
  quizCode: varchar('quiz_code', { length: 50 }).notNull(),
  title: varchar('title', { length: 255 }).notNull(),
  description: text('description'),
  topic: varchar('topic', { length: 150 }),
  instructions: text('instructions'),
  totalMarks: numeric('total_marks', { precision: 6, scale: 2 }).notNull().default('100.00'),
  passingPercentage: numeric('passing_percentage', { precision: 5, scale: 2 }).notNull().default('60.00'),
  timeLimitMinutes: integer('time_limit_minutes').notNull().default(30),
  maxAttempts: integer('max_attempts').notNull().default(1),
  startDate: timestamp('start_date', { withTimezone: true }).notNull(),
  closingDate: timestamp('closing_date', { withTimezone: true }).notNull(),
  targetType: varchar('target_type', { length: 50 }).notNull().default('ALL'), // ALL, COMPANIES, LOCATIONS, DEPARTMENTS, SECTIONS, DESIGNATIONS, EMPLOYEES, ENROLLED_TRAINING
  targetCompanies: jsonb('target_companies'),
  targetLocations: jsonb('target_locations'),
  targetDepartments: jsonb('target_departments'),
  targetSections: jsonb('target_sections'),
  targetDesignations: jsonb('target_designations'),
  targetEmployees: jsonb('target_employees'),
  isMandatory: boolean('is_mandatory').notNull().default(false),
  randomizeQuestions: boolean('randomize_questions').notNull().default(false),
  allowReviewAnswers: boolean('allow_review_answers').notNull().default(true),
  showResultsMode: varchar('show_results_mode', { length: 50 }).notNull().default('IMMEDIATELY'), // IMMEDIATELY, AFTER_EVALUATION, AFTER_CLOSING, MANUAL
  scoringMethod: varchar('scoring_method', { length: 30 }).notNull().default('HIGHEST_SCORE'), // HIGHEST_SCORE, LATEST_SCORE
  retakeWaitingHours: integer('retake_waiting_hours').notNull().default(0),
  status: varchar('status', { length: 30 }).notNull().default('DRAFT'), // DRAFT, SCHEDULED, PUBLISHED, CLOSED, ARCHIVED
  createdBy: uuid('created_by').references(() => users.id),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('uq_company_quiz_code').on(t.companyId, t.quizCode),
  index('idx_tq_company').on(t.companyId),
  index('idx_tq_program').on(t.programId),
  index('idx_tq_session').on(t.sessionId),
  index('idx_tq_status').on(t.status),
]);

export const trainingQuizzesRelations = relations(trainingQuizzes, ({ one, many }) => ({
  company: one(companies, { fields: [trainingQuizzes.companyId], references: [companies.id] }),
  program: one(trainingPrograms, { fields: [trainingQuizzes.programId], references: [trainingPrograms.id] }),
  session: one(trainingSessions, { fields: [trainingQuizzes.sessionId], references: [trainingSessions.id] }),
  createdByUser: one(users, { fields: [trainingQuizzes.createdBy], references: [users.id] }),
  questions: many(trainingQuizQuestions),
  assignments: many(trainingQuizAssignments),
  attempts: many(trainingQuizAttempts),
}));

// 3. Quiz Questions
export const trainingQuizQuestions = pgTable('training_quiz_questions', {
  id: uuid('id').primaryKey().defaultRandom(),
  quizId: uuid('quiz_id').notNull().references(() => trainingQuizzes.id, { onDelete: 'cascade' }),
  questionBankId: uuid('question_bank_id').references(() => trainingQuestionBank.id, { onDelete: 'set null' }),
  questionType: varchar('question_type', { length: 50 }).notNull(),
  questionText: text('question_text').notNull(),
  instructions: text('instructions'),
  answerOptionsJson: jsonb('answer_options_json'),
  correctAnswersJson: jsonb('correct_answers_json'),
  marks: numeric('marks', { precision: 5, scale: 2 }).notNull().default('1.00'),
  allowPartialMarks: boolean('allow_partial_marks').notNull().default(false),
  displayOrder: integer('display_order').notNull().default(1),
  isMandatory: boolean('is_mandatory').notNull().default(true),
  explanation: text('explanation'),
  attachmentUrl: text('attachment_url'),
  attachmentName: varchar('attachment_name', { length: 255 }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('idx_tqq_quiz').on(t.quizId),
  index('idx_tqq_order').on(t.quizId, t.displayOrder),
]);

export const trainingQuizQuestionsRelations = relations(trainingQuizQuestions, ({ one }) => ({
  quiz: one(trainingQuizzes, { fields: [trainingQuizQuestions.quizId], references: [trainingQuizzes.id] }),
  questionBankItem: one(trainingQuestionBank, { fields: [trainingQuizQuestions.questionBankId], references: [trainingQuestionBank.id] }),
}));

// 4. Quiz Assignments
export const trainingQuizAssignments = pgTable('training_quiz_assignments', {
  id: uuid('id').primaryKey().defaultRandom(),
  quizId: uuid('quiz_id').notNull().references(() => trainingQuizzes.id, { onDelete: 'cascade' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  isMandatory: boolean('is_mandatory').notNull().default(false),
  dueDate: timestamp('due_date', { withTimezone: true }),
  status: varchar('status', { length: 30 }).notNull().default('PENDING'), // PENDING, IN_PROGRESS, COMPLETED, EXPIRED
  assignedAt: timestamp('assigned_at', { withTimezone: true }).notNull().defaultNow(),
  completedAt: timestamp('completed_at', { withTimezone: true }),
}, (t) => [
  uniqueIndex('uq_quiz_employee_assignment').on(t.quizId, t.employeeId),
  index('idx_tqa_quiz').on(t.quizId),
  index('idx_tqa_emp').on(t.employeeId),
  index('idx_tqa_status').on(t.status),
]);

export const trainingQuizAssignmentsRelations = relations(trainingQuizAssignments, ({ one, many }) => ({
  quiz: one(trainingQuizzes, { fields: [trainingQuizAssignments.quizId], references: [trainingQuizzes.id] }),
  employee: one(employees, { fields: [trainingQuizAssignments.employeeId], references: [employees.id] }),
  attempts: many(trainingQuizAttempts),
}));

// 5. Quiz Attempts
export const trainingQuizAttempts = pgTable('training_quiz_attempts', {
  id: uuid('id').primaryKey().defaultRandom(),
  quizId: uuid('quiz_id').notNull().references(() => trainingQuizzes.id, { onDelete: 'cascade' }),
  assignmentId: uuid('assignment_id').references(() => trainingQuizAssignments.id, { onDelete: 'set null' }),
  employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
  attemptNumber: integer('attempt_number').notNull().default(1),
  startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
  submittedAt: timestamp('submitted_at', { withTimezone: true }),
  durationSeconds: integer('duration_seconds').default(0),
  totalScoreObtained: numeric('total_score_obtained', { precision: 6, scale: 2 }).default('0.00'),
  maxPossibleScore: numeric('max_possible_score', { precision: 6, scale: 2 }).default('0.00'),
  percentageObtained: numeric('percentage_obtained', { precision: 5, scale: 2 }).default('0.00'),
  isPassed: boolean('is_passed').default(false),
  evaluationStatus: varchar('evaluation_status', { length: 30 }).notNull().default('AUTO_EVALUATED'), // AUTO_EVALUATED, EVALUATION_PENDING, FULLY_EVALUATED
  evaluatorUserId: uuid('evaluator_user_id').references(() => users.id),
  evaluatorRemarks: text('evaluator_remarks'),
  evaluatedAt: timestamp('evaluated_at', { withTimezone: true }),
  questionsSnapshot: jsonb('questions_snapshot'),
  status: varchar('status', { length: 30 }).notNull().default('IN_PROGRESS'), // IN_PROGRESS, SUBMITTED, TIMED_OUT, CANCELLED
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('idx_tqat_quiz').on(t.quizId),
  index('idx_tqat_emp').on(t.employeeId),
  index('idx_tqat_eval').on(t.evaluationStatus),
]);

export const trainingQuizAttemptsRelations = relations(trainingQuizAttempts, ({ one, many }) => ({
  quiz: one(trainingQuizzes, { fields: [trainingQuizAttempts.quizId], references: [trainingQuizzes.id] }),
  assignment: one(trainingQuizAssignments, { fields: [trainingQuizAttempts.assignmentId], references: [trainingQuizAssignments.id] }),
  employee: one(employees, { fields: [trainingQuizAttempts.employeeId], references: [employees.id] }),
  evaluatorUser: one(users, { fields: [trainingQuizAttempts.evaluatorUserId], references: [users.id] }),
  answers: many(trainingQuizAttemptAnswers),
}));

// 6. Quiz Attempt Answers
export const trainingQuizAttemptAnswers = pgTable('training_quiz_attempt_answers', {
  id: uuid('id').primaryKey().defaultRandom(),
  attemptId: uuid('attempt_id').notNull().references(() => trainingQuizAttempts.id, { onDelete: 'cascade' }),
  questionId: uuid('question_id').notNull().references(() => trainingQuizQuestions.id, { onDelete: 'cascade' }),
  questionType: varchar('question_type', { length: 50 }).notNull(),
  questionTextSnapshot: text('question_text_snapshot'),
  employeeAnswerJson: jsonb('employee_answer_json'),
  isCorrect: boolean('is_correct'),
  marksAwarded: numeric('marks_awarded', { precision: 5, scale: 2 }).default('0.00'),
  maxMarks: numeric('max_marks', { precision: 5, scale: 2 }).notNull().default('1.00'),
  evaluatorFeedback: text('evaluator_feedback'),
  evaluatedBy: uuid('evaluated_by').references(() => users.id),
  evaluatedAt: timestamp('evaluated_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('idx_tqaa_attempt').on(t.attemptId),
  index('idx_tqaa_question').on(t.questionId),
]);

export const trainingQuizAttemptAnswersRelations = relations(trainingQuizAttemptAnswers, ({ one }) => ({
  attempt: one(trainingQuizAttempts, { fields: [trainingQuizAttemptAnswers.attemptId], references: [trainingQuizAttempts.id] }),
  question: one(trainingQuizQuestions, { fields: [trainingQuizAttemptAnswers.questionId], references: [trainingQuizQuestions.id] }),
  evaluatedByUser: one(users, { fields: [trainingQuizAttemptAnswers.evaluatedBy], references: [users.id] }),
}));

// ============================================================================
// PHASE 22: FINANCIAL ACCOUNTING, GENERAL LEDGER (GL) & ERP INTEGRATION
// ============================================================================

// 1. General Ledger (GL) Chart of Accounts (COA)
export const glAccounts = pgTable('gl_accounts', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
  accountCode: varchar('account_code', { length: 50 }).notNull(),
  accountName: varchar('account_name', { length: 200 }).notNull(),
  accountType: varchar('account_type', { length: 30 }).notNull(), // EXPENSE, LIABILITY, ASSET, CLEARING, EQUITY
  category: varchar('category', { length: 60 }), // DIRECT_LABOUR, FACTORY_OVERHEAD, ADMIN_EXPENSE, SELLING_EXPENSE, STATUTORY_LIABILITY, PAYROLL_CLEARING, ADVANCE_RECEIVABLE
  description: text('description'),
  status: varchar('status', { length: 20 }).notNull().default('ACTIVE'), // ACTIVE, INACTIVE
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('uq_company_gl_account_code').on(t.companyId, t.accountCode),
  index('idx_gla_company').on(t.companyId),
  index('idx_gla_type').on(t.accountType),
]);

export const glAccountsRelations = relations(glAccounts, ({ one, many }) => ({
  company: one(companies, { fields: [glAccounts.companyId], references: [companies.id] }),
  mappings: many(payrollGlMappings),
}));

// 2. Payroll Component to General Ledger Mapping Matrix
export const payrollGlMappings = pgTable('payroll_gl_mappings', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
  mappingKey: varchar('mapping_key', { length: 80 }).notNull(), // e.g. 'BASIC_SALARY', 'HRA', 'MEDICAL', 'CONVEYANCE', 'FUEL', 'OVERTIME', 'BONUS', 'TAX_WITHHOLDING', 'EOBI_EMPLOYEE', 'EOBI_EMPLOYER', 'PESSI_EMPLOYER', 'LOAN_RECOVERY', 'BANK_CLEARING', 'CASH_CLEARING'
  mappingLabel: varchar('mapping_label', { length: 150 }).notNull(),
  componentType: varchar('component_type', { length: 30 }).notNull(), // EARNING, DEDUCTION, STATUTORY_EXPENSE, STATUTORY_LIABILITY, CLEARING, ASSET_RECOVERY
  postingSide: varchar('posting_side', { length: 10 }).notNull(), // DEBIT, CREDIT
  glAccountId: uuid('gl_account_id').references(() => glAccounts.id, { onDelete: 'set null' }),
  costCentreId: uuid('cost_centre_id').references(() => costCentres.id, { onDelete: 'set null' }),
  departmentId: uuid('department_id').references(() => departments.id, { onDelete: 'set null' }),
  description: text('description'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('idx_pglm_company').on(t.companyId),
  index('idx_pglm_key').on(t.mappingKey),
  index('idx_pglm_gl_account').on(t.glAccountId),
]);

export const payrollGlMappingsRelations = relations(payrollGlMappings, ({ one }) => ({
  company: one(companies, { fields: [payrollGlMappings.companyId], references: [companies.id] }),
  glAccount: one(glAccounts, { fields: [payrollGlMappings.glAccountId], references: [glAccounts.id] }),
  costCentre: one(costCentres, { fields: [payrollGlMappings.costCentreId], references: [costCentres.id] }),
  department: one(departments, { fields: [payrollGlMappings.departmentId], references: [departments.id] }),
}));

// 3. Accounting & ERP Software Integration Settings
export const accountingIntegrationConfigs = pgTable('accounting_integration_configs', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
  softwareName: varchar('software_name', { length: 100 }).notNull().default('NetSol Financials'),
  targetUrl: text('target_url'),
  authType: varchar('auth_type', { length: 30 }).notNull().default('BEARER_TOKEN'), // BEARER_TOKEN, API_KEY, BASIC_AUTH, NONE
  apiKey: text('api_key'),
  apiSecret: text('api_secret'),
  exportFormat: varchar('export_format', { length: 50 }).notNull().default('NETSOL_STANDARD_JSON'), // NETSOL_STANDARD_JSON, UNIVERSAL_STANDARD_JV, SAP_B1, QUICKBOOKS, CUSTOM_WEBHOOK
  customHeadersJson: jsonb('custom_headers_json'),
  inboundApiKey: varchar('inbound_api_key', { length: 120 }), // secure auth token for NetSol/ERP to pull from HRMS
  autoPushOnFinalize: boolean('auto_push_on_finalize').notNull().default(false),
  status: varchar('status', { length: 20 }).notNull().default('ACTIVE'), // ACTIVE, INACTIVE
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('uq_company_integration_config').on(t.companyId, t.softwareName),
  index('idx_aic_company').on(t.companyId),
]);

export const accountingIntegrationConfigsRelations = relations(accountingIntegrationConfigs, ({ one }) => ({
  company: one(companies, { fields: [accountingIntegrationConfigs.companyId], references: [companies.id] }),
}));

// 4. Accounting & ERP Sync Audit Ledger
export const accountingSyncLogs = pgTable('accounting_sync_logs', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
  payrollPeriodId: uuid('payroll_period_id').references(() => payrollPeriods.id, { onDelete: 'set null' }),
  voucherNumber: varchar('voucher_number', { length: 50 }).notNull(),
  syncType: varchar('sync_type', { length: 30 }).notNull(), // OUTBOUND_PUSH, INBOUND_PULL, EXCEL_EXPORT
  targetSoftware: varchar('target_software', { length: 100 }).notNull().default('NetSol Financials'),
  status: varchar('status', { length: 30 }).notNull(), // SUCCESS, FAILED, PENDING
  httpStatusCode: integer('http_status_code'),
  totalDebit: numeric('total_debit', { precision: 15, scale: 2 }).default('0.00'),
  totalCredit: numeric('total_credit', { precision: 15, scale: 2 }).default('0.00'),
  recordsCount: integer('records_count').default(0),
  requestPayload: jsonb('request_payload'),
  responsePayload: jsonb('response_payload'),
  errorMessage: text('error_message'),
  syncedBy: uuid('synced_by').references(() => users.id, { onDelete: 'set null' }),
  syncedAt: timestamp('synced_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('idx_asl_company').on(t.companyId),
  index('idx_asl_period').on(t.payrollPeriodId),
  index('idx_asl_status').on(t.status),
]);

export const accountingSyncLogsRelations = relations(accountingSyncLogs, ({ one }) => ({
  company: one(companies, { fields: [accountingSyncLogs.companyId], references: [companies.id] }),
  payrollPeriod: one(payrollPeriods, { fields: [accountingSyncLogs.payrollPeriodId], references: [payrollPeriods.id] }),
  syncedByUser: one(users, { fields: [accountingSyncLogs.syncedBy], references: [users.id] }),
}));

// ============================================================================
// PHASE 3B: CANDIDATE QUESTIONNAIRES & ONLINE TESTING (RECRUITMENT ENHANCEMENT)
// ============================================================================

export const recruitmentAssessmentCategories = pgTable('recruitment_assessment_categories', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').references(() => companies.id, { onDelete: 'cascade' }),
  categoryCode: varchar('category_code', { length: 50 }).notNull(),
  categoryName: varchar('category_name', { length: 150 }).notNull(),
  description: text('description'),
  isSystemDefault: boolean('is_system_default').notNull().default(false),
  isActive: boolean('is_active').notNull().default(true),
  createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('uq_rec_cat_code').on(t.categoryCode),
  index('idx_rec_cat_active').on(t.isActive),
]);

export const recruitmentQuestionBank = pgTable('recruitment_question_bank', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').references(() => companies.id, { onDelete: 'cascade' }),
  categoryId: uuid('category_id').references(() => recruitmentAssessmentCategories.id, { onDelete: 'set null' }),
  categoryName: varchar('category_name', { length: 150 }).notNull().default('Technical Test'),
  departmentId: uuid('department_id').references(() => departments.id, { onDelete: 'set null' }),
  jobFunction: varchar('job_function', { length: 150 }),
  difficultyLevel: varchar('difficulty_level', { length: 20 }).notNull().default('MEDIUM'), // EASY, MEDIUM, HARD
  questionType: varchar('question_type', { length: 50 }).notNull(), // MCQ_SINGLE, MCQ_MULTIPLE, TRUE_FALSE, YES_NO, SHORT_ANSWER, DESCRIPTIVE, NUMERICAL, RATING_SCALE, FILE_UPLOAD, CODING_TECHNICAL, CASE_STUDY, IMAGE_BASED
  questionText: text('question_text').notNull(),
  instructions: text('instructions'),
  answerOptionsJson: jsonb('answer_options_json'), // Options array / scale config / numerical tolerance config
  correctAnswerJson: jsonb('correct_answer_json'), // Answer key (NEVER returned to candidate APIs)
  defaultMarks: numeric('default_marks', { precision: 6, scale: 2 }).notNull().default('1.00'),
  allowPartialMarks: boolean('allow_partial_marks').notNull().default(false),
  isMandatoryDefault: boolean('is_mandatory_default').notNull().default(true),
  attachmentUrl: text('attachment_url'),
  attachmentName: varchar('attachment_name', { length: 255 }),
  isActive: boolean('is_active').notNull().default(true),
  createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('idx_rqb_company').on(t.companyId),
  index('idx_rqb_category').on(t.categoryName),
  index('idx_rqb_type').on(t.questionType),
  index('idx_rqb_active').on(t.isActive),
]);

export const recruitmentQuestionnaires = pgTable('recruitment_questionnaires', {
  id: uuid('id').primaryKey().defaultRandom(),
  questionnaireCode: varchar('questionnaire_code', { length: 40 }).notNull().unique(),
  title: varchar('title', { length: 255 }).notNull(),
  categoryId: uuid('category_id').references(() => recruitmentAssessmentCategories.id, { onDelete: 'set null' }),
  categoryName: varchar('category_name', { length: 150 }).notNull().default('Technical Test'),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  departmentId: uuid('department_id').references(() => departments.id, { onDelete: 'set null' }),
  positionId: uuid('position_id').references(() => jobPositions.id, { onDelete: 'set null' }),
  designationId: uuid('designation_id').references(() => designations.id, { onDelete: 'set null' }),
  vacancyId: uuid('vacancy_id').references(() => vacancies.id, { onDelete: 'set null' }),
  instructions: text('instructions'),
  totalQuestions: integer('total_questions').notNull().default(0),
  totalMarks: numeric('total_marks', { precision: 7, scale: 2 }).notNull().default('0.00'),
  passingPercentage: numeric('passing_percentage', { precision: 5, scale: 2 }).notNull().default('60.00'),
  estimatedDurationMinutes: integer('estimated_duration_minutes').notNull().default(30),
  actualTimeLimitMinutes: integer('actual_time_limit_minutes'),
  enforceTimeLimit: boolean('enforce_time_limit').notNull().default(true),
  availableFrom: timestamp('available_from', { withTimezone: true }),
  submissionDeadline: timestamp('submission_deadline', { withTimezone: true }),
  maxAttempts: integer('max_attempts').notNull().default(1),
  allowSaveResume: boolean('allow_save_resume').notNull().default(true),
  allowReviewBeforeSubmit: boolean('allow_review_before_submit').notNull().default(true),
  showResultsToCandidate: boolean('show_results_to_candidate').notNull().default(false),
  randomizeQuestions: boolean('randomize_questions').notNull().default(false),
  status: varchar('status', { length: 30 }).notNull().default('DRAFT'), // DRAFT, PUBLISHED, CLOSED, ARCHIVED
  createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('idx_rq_company').on(t.companyId),
  index('idx_rq_position').on(t.positionId),
  index('idx_rq_vacancy').on(t.vacancyId),
  index('idx_rq_status').on(t.status),
]);

export const recruitmentQuestionnaireQuestions = pgTable('recruitment_questionnaire_questions', {
  id: uuid('id').primaryKey().defaultRandom(),
  questionnaireId: uuid('questionnaire_id').notNull().references(() => recruitmentQuestionnaires.id, { onDelete: 'cascade' }),
  questionBankId: uuid('question_bank_id').references(() => recruitmentQuestionBank.id, { onDelete: 'set null' }),
  displayOrder: integer('display_order').notNull().default(1),
  isMandatory: boolean('is_mandatory').notNull().default(true),
  marks: numeric('marks', { precision: 6, scale: 2 }).notNull().default('1.00'),
  allowPartialMarks: boolean('allow_partial_marks').notNull().default(false),
  questionType: varchar('question_type', { length: 50 }).notNull(),
  questionText: text('question_text').notNull(),
  instructions: text('instructions'),
  answerOptionsJson: jsonb('answer_options_json'),
  correctAnswerJson: jsonb('correct_answer_json'),
  attachmentUrl: text('attachment_url'),
  attachmentName: varchar('attachment_name', { length: 255 }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('idx_rqq_questionnaire').on(t.questionnaireId),
  index('idx_rqq_order').on(t.questionnaireId, t.displayOrder),
]);

export const candidateTestAssignments = pgTable('candidate_test_assignments', {
  id: uuid('id').primaryKey().defaultRandom(),
  assignmentNumber: varchar('assignment_number', { length: 40 }).notNull().unique(),
  questionnaireId: uuid('questionnaire_id').notNull().references(() => recruitmentQuestionnaires.id, { onDelete: 'cascade' }),
  applicationId: uuid('application_id').notNull().references(() => candidateApplications.id, { onDelete: 'cascade' }),
  candidateId: uuid('candidate_id').notNull().references(() => candidates.id, { onDelete: 'cascade' }),
  vacancyId: uuid('vacancy_id').notNull().references(() => vacancies.id, { onDelete: 'restrict' }),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  accessToken: varchar('access_token', { length: 128 }).notNull().unique(),
  accessTokenHash: varchar('access_token_hash', { length: 128 }).notNull().unique(),
  linkRevoked: boolean('link_revoked').notNull().default(false),
  assignedDate: timestamp('assigned_date', { withTimezone: true }).notNull().defaultNow(),
  availableFrom: timestamp('available_from', { withTimezone: true }),
  submissionDeadline: timestamp('submission_deadline', { withTimezone: true }),
  maxAttempts: integer('max_attempts').notNull().default(1),
  attemptsUsed: integer('attempts_used').notNull().default(0),
  assignmentStatus: varchar('assignment_status', { length: 30 }).notNull().default('ASSIGNED'), // ASSIGNED, NOT_STARTED, IN_PROGRESS, SUBMITTED, PENDING_EVALUATION, EVALUATED, PASSED, FAILED, EXPIRED, CANCELLED
  assignedByUserId: uuid('assigned_by_user_id').references(() => users.id, { onDelete: 'set null' }),
  resultsPublishedToCandidate: boolean('results_published_to_candidate').notNull().default(false),
  lastReminderSentAt: timestamp('last_reminder_sent_at', { withTimezone: true }),
  notes: text('notes'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('idx_cta_questionnaire').on(t.questionnaireId),
  index('idx_cta_application').on(t.applicationId),
  index('idx_cta_candidate').on(t.candidateId),
  index('idx_cta_vacancy').on(t.vacancyId),
  index('idx_cta_status').on(t.assignmentStatus),
]);

export const candidateTestAttempts = pgTable('candidate_test_attempts', {
  id: uuid('id').primaryKey().defaultRandom(),
  submissionRef: varchar('submission_ref', { length: 40 }).notNull().unique(),
  assignmentId: uuid('assignment_id').notNull().references(() => candidateTestAssignments.id, { onDelete: 'cascade' }),
  questionnaireId: uuid('questionnaire_id').notNull().references(() => recruitmentQuestionnaires.id, { onDelete: 'restrict' }),
  applicationId: uuid('application_id').notNull().references(() => candidateApplications.id, { onDelete: 'cascade' }),
  candidateId: uuid('candidate_id').notNull().references(() => candidates.id, { onDelete: 'cascade' }),
  attemptNumber: integer('attempt_number').notNull().default(1),
  questionnaireSnapshotJson: jsonb('questionnaire_snapshot_json').notNull(),
  startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp('expires_at', { withTimezone: true }),
  submittedAt: timestamp('submitted_at', { withTimezone: true }),
  autoSubmitted: boolean('auto_submitted').notNull().default(false),
  durationSeconds: integer('duration_seconds').notNull().default(0),
  totalMaxMarks: numeric('total_max_marks', { precision: 7, scale: 2 }).notNull().default('0.00'),
  autoScoredMarks: numeric('auto_scored_marks', { precision: 7, scale: 2 }).notNull().default('0.00'),
  manualScoredMarks: numeric('manual_scored_marks', { precision: 7, scale: 2 }).notNull().default('0.00'),
  obtainedMarks: numeric('obtained_marks', { precision: 7, scale: 2 }).notNull().default('0.00'),
  percentage: numeric('percentage', { precision: 5, scale: 2 }).notNull().default('0.00'),
  passingPercentage: numeric('passing_percentage', { precision: 5, scale: 2 }).notNull().default('60.00'),
  evaluationStatus: varchar('evaluation_status', { length: 30 }).notNull().default('IN_PROGRESS'), // IN_PROGRESS, AUTO_EVALUATED, PENDING_EVALUATION, EVALUATED
  resultStatus: varchar('result_status', { length: 30 }).notNull().default('IN_PROGRESS'), // IN_PROGRESS, PENDING_EVALUATION, PASSED, FAILED, EXPIRED
  evaluatorUserId: uuid('evaluator_user_id').references(() => users.id, { onDelete: 'set null' }),
  evaluatorRemarks: text('evaluator_remarks'),
  evaluatedAt: timestamp('evaluated_at', { withTimezone: true }),
  candidateAssessmentId: uuid('candidate_assessment_id').references(() => candidateAssessments.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('idx_ctat_assignment').on(t.assignmentId),
  index('idx_ctat_application').on(t.applicationId),
  index('idx_ctat_candidate').on(t.candidateId),
  index('idx_ctat_eval_status').on(t.evaluationStatus),
  index('idx_ctat_result_status').on(t.resultStatus),
]);

export const candidateTestAnswers = pgTable('candidate_test_answers', {
  id: uuid('id').primaryKey().defaultRandom(),
  attemptId: uuid('attempt_id').notNull().references(() => candidateTestAttempts.id, { onDelete: 'cascade' }),
  questionnaireQuestionId: uuid('questionnaire_question_id').references(() => recruitmentQuestionnaireQuestions.id, { onDelete: 'set null' }),
  questionBankId: uuid('question_bank_id').references(() => recruitmentQuestionBank.id, { onDelete: 'set null' }),
  displayOrder: integer('display_order').notNull().default(1),
  questionType: varchar('question_type', { length: 50 }).notNull(),
  questionTextSnapshot: text('question_text_snapshot').notNull(),
  instructionsSnapshot: text('instructions_snapshot'),
  answerOptionsSnapshotJson: jsonb('answer_options_snapshot_json'),
  correctAnswerSnapshotJson: jsonb('correct_answer_snapshot_json'),
  isMandatorySnapshot: boolean('is_mandatory_snapshot').notNull().default(true),
  maxMarks: numeric('max_marks', { precision: 6, scale: 2 }).notNull().default('1.00'),
  allowPartialMarks: boolean('allow_partial_marks').notNull().default(false),
  attachmentUrlSnapshot: text('attachment_url_snapshot'),
  attachmentNameSnapshot: varchar('attachment_name_snapshot', { length: 255 }),
  candidateAnswerJson: jsonb('candidate_answer_json'),
  uploadedFileUrl: text('uploaded_file_url'),
  uploadedFileName: varchar('uploaded_file_name', { length: 255 }),
  isAnswered: boolean('is_answered').notNull().default(false),
  requiresManualGrading: boolean('requires_manual_grading').notNull().default(false),
  isCorrect: boolean('is_correct'),
  autoMarksAwarded: numeric('auto_marks_awarded', { precision: 6, scale: 2 }),
  manualMarksAwarded: numeric('manual_marks_awarded', { precision: 6, scale: 2 }),
  finalMarksAwarded: numeric('final_marks_awarded', { precision: 6, scale: 2 }).notNull().default('0.00'),
  evaluationStatus: varchar('evaluation_status', { length: 30 }).notNull().default('PENDING'), // PENDING, AUTO_GRADED, MANUALLY_GRADED
  evaluatorRemarks: text('evaluator_remarks'),
  evaluatedByUserId: uuid('evaluated_by_user_id').references(() => users.id, { onDelete: 'set null' }),
  evaluatedAt: timestamp('evaluated_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('idx_ctans_attempt').on(t.attemptId),
  index('idx_ctans_order').on(t.attemptId, t.displayOrder),
]);

export const recruitmentComparisonConfigs = pgTable('recruitment_comparison_configs', {
  id: uuid('id').primaryKey().defaultRandom(),
  vacancyId: uuid('vacancy_id').notNull().unique().references(() => vacancies.id, { onDelete: 'cascade' }),
  technicalWeight: numeric('technical_weight', { precision: 5, scale: 2 }).notNull().default('30.00'),
  aptitudeWeight: numeric('aptitude_weight', { precision: 5, scale: 2 }).notNull().default('15.00'),
  codingPracticalWeight: numeric('coding_practical_weight', { precision: 5, scale: 2 }).notNull().default('15.00'),
  caseStudyWeight: numeric('case_study_weight', { precision: 5, scale: 2 }).notNull().default('15.00'),
  interviewWeight: numeric('interview_weight', { precision: 5, scale: 2 }).notNull().default('25.00'),
  otherAssessmentWeight: numeric('other_assessment_weight', { precision: 5, scale: 2 }).notNull().default('0.00'),
  updatedByUserId: uuid('updated_by_user_id').references(() => users.id, { onDelete: 'set null' }),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});






