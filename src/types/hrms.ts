export interface User {
  id: string;
  uid: string;
  email: string;
  firstName: string;
  lastName: string;
  phone?: string;
  status: 'ACTIVE' | 'INACTIVE' | 'SUSPENDED' | 'LOCKED';
  isSuperAdmin: boolean;
  createdAt: string;
}

export interface AdminUser extends User {
  fullName: string;
  employeeId?: string | null;
  employeeCode?: string | null;
  companyId?: string | null;
  companyName?: string | null;
  locationId?: string | null;
  locationName?: string | null;
  departmentId?: string | null;
  departmentName?: string | null;
  dataScope: string;
  lastLoginAt?: string | null;
  lastPasswordChangeAt?: string | null;
  failedLoginAttempts: number;
  lockedUntil?: string | null;
  forcePasswordChange: boolean;
  notes?: string | null;
  roles: { roleId: string; roleCode: string; roleName: string }[];
}

export interface BankMaster {
  id: string;
  bankName: string;
  bankCode: string;
  shortName?: string | null;
  clearingCode?: string | null;
  swiftCode?: string | null;
  isActive: boolean;
  isPrimarySalaryBank: boolean;
  remarks?: string | null;
  employeeCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface ReligionMaster {
  id: string;
  name: string;
  code?: string | null;
  isActive: boolean;
  isDefault: boolean;
  displayOrder: number;
  remarks?: string | null;
  employeeCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface NationalityMaster {
  id: string;
  name: string;
  code?: string | null;
  country: string;
  isActive: boolean;
  isDefault: boolean;
  displayOrder: number;
  remarks?: string | null;
  employeeCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface ProvinceMaster {
  id: string;
  name: string;
  code?: string | null;
  country: string;
  isActive: boolean;
  isDefault: boolean;
  displayOrder: number;
  remarks?: string | null;
  cityCount?: number;
  employeeCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface CityMaster {
  id: string;
  name: string;
  code?: string | null;
  provinceId?: string | null;
  provinceName?: string | null;
  country: string;
  isActive: boolean;
  isDefault: boolean;
  displayOrder: number;
  remarks?: string | null;
  employeeCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface SystemBackupRecord {
  id: string;
  backupName: string;
  backupType: 'FULL_DATABASE' | 'SCHEMA_ONLY' | 'DOCUMENTS_METADATA';
  destination: string;
  fileSizeBytes: number;
  tableCount: number;
  recordCount: number;
  status: 'COMPLETED' | 'FAILED' | 'IN_PROGRESS';
  checksum?: string | null;
  verificationStatus: 'VERIFIED' | 'UNVERIFIED' | 'FAILED';
  verifiedAt?: string | null;
  metadataJson?: any;
  fileExists?: boolean;
  createdAt: string;
}

export interface SystemIntegrationRecord {
  id: string;
  integrationCode: string;
  integrationName: string;
  category: string;
  environment: string;
  status: string;
  connectionStatus: string;
  configJson?: any;
  lastHealthCheckAt?: string | null;
  lastSuccessAt?: string | null;
  lastFailureAt?: string | null;
  errorCount: number;
  lastError?: string | null;
  updatedAt: string;
}

export interface Role {
  id: string;
  roleCode: string;
  roleName: string;
  description?: string;
  isSystemRole: boolean;
  status: 'ACTIVE' | 'INACTIVE';
}

export interface Permission {
  id: string;
  module: string;
  permissionCode: string;
  permissionName: string;
  description?: string;
}

export interface Company {
  id: string;
  companyCode: string;
  companyName: string;
  legalName: string;
  registrationNumber?: string;
  ntn?: string;
  strn?: string;
  address: string;
  city: string;
  province: string;
  country: string;
  phone?: string;
  email?: string;
  status: 'ACTIVE' | 'INACTIVE';
  effectiveFrom: string;
  effectiveTo?: string;
  leaveCycleType?: 'CALENDAR_YEAR' | 'FISCAL_YEAR';
  createdAt: string;
}

export interface Location {
  id: string;
  companyId?: string | null;
  companyName?: string;
  locationCode: string;
  locationName: string;
  locationType: 'Head Office' | 'Plant' | 'Branch' | 'Warehouse' | 'Other';
  address: string;
  city: string;
  province: string;
  country: string;
  phone?: string;
  email?: string;
  status: 'ACTIVE' | 'INACTIVE';
  effectiveFrom: string;
  effectiveTo?: string;
}

export interface Department {
  id: string;
  companyId?: string | null;
  companyName?: string;
  isCommon?: boolean;
  locationId?: string;
  locationName?: string;
  departmentCode: string;
  departmentName: string;
  parentDepartmentId?: string;
  departmentHeadEmployeeId?: string;
  departmentHeadName?: string;
  departmentHeadCode?: string;
  costCenterId?: string;
  status: 'ACTIVE' | 'INACTIVE';
  effectiveFrom: string;
  effectiveTo?: string;
}

export interface Section {
  id: string;
  departmentId: string;
  departmentName?: string;
  departmentCode?: string;
  companyId?: string | null;
  companyName?: string;
  isCommon?: boolean;
  locationId?: string;
  locationName?: string;
  sectionCode: string;
  sectionName: string;
  sectionHeadEmployeeId?: string;
  status: 'ACTIVE' | 'INACTIVE';
  effectiveFrom: string;
  effectiveTo?: string;
}

export interface Designation {
  id: string;
  companyId?: string | null;
  companyName?: string;
  isCommon?: boolean;
  designationCode: string;
  designationName: string;
  description?: string;
  status: 'ACTIVE' | 'INACTIVE';
  effectiveFrom: string;
  effectiveTo?: string;
}

export interface Grade {
  id: string;
  companyId?: string | null;
  companyName?: string;
  isCommon?: boolean;
  gradeCode: string;
  gradeName: string;
  level: number;
  minimumSalary: string;
  maximumSalary: string;
  status: 'ACTIVE' | 'INACTIVE';
  effectiveFrom: string;
  effectiveTo?: string;
}

export interface JobPosition {
  id: string;
  companyId?: string | null;
  companyName?: string;
  isCommon?: boolean;
  locationId?: string | null;
  locationName?: string;
  departmentId: string;
  departmentName?: string;
  department?: string;
  sectionId?: string;
  sectionName?: string;
  designationId: string;
  designationName?: string;
  designation?: string;
  gradeId?: string;
  gradeName?: string;
  positionCode: string;
  positionTitle: string;
  reportingPositionId?: string;
  approvedHeadcount: number;
  status: 'Vacant' | 'Filled' | 'Frozen' | 'Abolished';
  effectiveFrom: string;
  effectiveTo?: string;
}

export interface ReportingHierarchy {
  id: string;
  companyId: string;
  companyName?: string;
  employeeId: string;
  reportsToEmployeeId: string;
  reportingType: 'Direct' | 'Dotted' | 'Functional' | 'Administrative';
  effectiveFrom: string;
  effectiveTo?: string;
  status: 'ACTIVE' | 'INACTIVE';
}

export interface CostCentre {
  id: string;
  companyId?: string | null;
  companyName?: string;
  isCommon?: boolean;
  locationId?: string;
  locationName?: string;
  departmentId?: string;
  departmentName?: string;
  costCentreCode: string;
  costCentreName: string;
  parentCostCentreId?: string;
  description?: string;
  status: 'ACTIVE' | 'INACTIVE';
  effectiveFrom: string;
  effectiveTo?: string;
}

export interface EmployeeCategory {
  id: string;
  companyId?: string | null;
  companyName?: string;
  isCommon?: boolean;
  categoryCode: string;
  categoryName: string;
  description?: string;
  status: 'ACTIVE' | 'INACTIVE';
  effectiveFrom: string;
  effectiveTo?: string;
}

export interface Shift {
  id: string;
  companyId?: string | null;
  companyName?: string;
  isCommon?: boolean;
  locationId?: string;
  locationName?: string;
  shiftCode: string;
  shiftName: string;
  startTime: string;
  endTime: string;
  breakMinutes: number;
  workingMinutes: number;
  graceMinutes: number;
  isOvernight: boolean;
  lateRule: string;
  earlyDepartureRule: string;
  overtimeRule: string;
  weeklyOffDays?: string | string[]; // e.g. ["Sunday"] or JSON string
  isVariableWeeklyOff?: boolean;
  assignedEmployeeCount?: number;
  status: 'ACTIVE' | 'INACTIVE';
  effectiveFrom: string;
  effectiveTo?: string;
}

export interface EmployeeWeeklyOffRule {
  id: string;
  companyId: string;
  employeeId: string;
  employeeName?: string;
  employeeCode?: string;
  departmentName?: string;
  shiftName?: string;
  weeklyOffDays: string | string[];
  isRotating: boolean;
  effectiveFrom: string;
  effectiveTo?: string | null;
  remarks?: string | null;
  status: 'ACTIVE' | 'INACTIVE';
  createdAt?: string;
  updatedAt?: string;
}

export interface HrPolicy {
  id: string;
  companyId: string;
  companyName?: string;
  policyCode: string;
  policyName: string;
  policyCategory: string;
  description: string;
  version: string;
  documentReference?: string;
  status: 'ACTIVE' | 'INACTIVE' | 'ARCHIVED';
  effectiveFrom: string;
  effectiveTo?: string;
}

export interface DocumentTemplate {
  id: string;
  companyId: string;
  companyName?: string;
  templateCode: string;
  templateName: string;
  documentType: string;
  templateContent: string;
  version: string;
  status: 'ACTIVE' | 'INACTIVE';
  effectiveFrom: string;
  effectiveTo?: string;
}

export interface WorkCalendar {
  id: string;
  companyId?: string | null;
  companyName?: string;
  locationId?: string;
  locationName?: string;
  calendarCode: string;
  calendarName: string;
  calendarYear: number;
  status: 'ACTIVE' | 'INACTIVE';
  effectiveFrom: string;
  effectiveTo: string;
}

export interface Holiday {
  id: string;
  calendarId: string;
  holidayName: string;
  holidayType: 'Public' | 'Company' | 'Plant' | 'Special Working Day' | 'Special Holiday';
  holidayDate: string;
  isOptional: boolean;
  description?: string;
}

export interface ApprovalLevel {
  id?: string;
  workflowId?: string;
  levelOrder: number;
  levelName: string;
  approverType: 'Direct Supervisor' | 'Department Head' | 'Specific Position' | 'Specific Role' | 'Specific User' | 'Location Head' | 'HR Authority' | 'Finance Authority';
  positionId?: string;
  positionTitle?: string;
  roleId?: string;
  roleName?: string;
  userId?: string;
  userName?: string;
  slaHours: number;
  autoEscalate: boolean;
  approvalMode?: 'SEQUENTIAL' | 'PARALLEL';
  completionRule?: 'ALL' | 'ANY';
  escalateToType?: string;
  escalateToUserId?: string;
  escalateToRoleId?: string;
  escalateAfterHours?: number;
  reminderHours?: number;
  canReturnForCorrection?: boolean;
  canReassign?: boolean;
  preventSelfApproval?: boolean;
}

export interface ApprovalWorkflow {
  id: string;
  companyId: string;
  companyName?: string;
  locationId?: string;
  locationName?: string;
  departmentId?: string;
  departmentName?: string;
  employeeCategoryId?: string;
  employeeCategoryName?: string;
  gradeId?: string;
  gradeName?: string;
  requestType: string;
  module?: string;
  subRequestType?: string;
  minAmount?: number | string;
  maxAmount?: number | string;
  isDefault?: boolean;
  priority?: number;
  version?: number;
  workflowName: string;
  description?: string;
  status: 'ACTIVE' | 'INACTIVE';
  levels?: ApprovalLevel[];
  createdAt?: string;
  updatedAt?: string;
}

export interface AuditLog {
  id: string;
  userId?: string;
  userEmail?: string;
  userFirstName?: string;
  userLastName?: string;
  action: string;
  module: string;
  tableName: string;
  recordId: string;
  previousState?: any;
  newState?: any;
  ipAddress?: string;
  performedAt: string;
}

// ==========================================
// PHASE 2: EMPLOYEE MASTER / PERSONNEL MANAGEMENT
// ==========================================

export interface EmploymentType {
  id: string;
  companyId?: string | null;
  companyName?: string;
  isCommon?: boolean;
  typeCode: string;
  typeName: string;
  description?: string;
  status: 'ACTIVE' | 'INACTIVE';
  createdAt?: string;
}

export type EmploymentStatusType =
  | 'ACTIVE'
  | 'PROBATION'
  | 'CONFIRMED'
  | 'NOTICE_PERIOD'
  | 'SUSPENDED'
  | 'ON_LEAVE'
  | 'INACTIVE'
  | 'RETIRED'
  | 'TERMINATED'
  | 'RESIGNED'
  | 'CONTRACT_EXPIRED'
  | 'DECEASED'
  | 'FORMER_EMPLOYEE';

export interface Employee {
  id: string;
  employeeId: string;
  firstName: string;
  middleName?: string;
  lastName: string;
  fullName: string;
  fatherName: string;
  gender: 'Male' | 'Female' | 'Other';
  dateOfBirth: string;
  maritalStatus: 'Single' | 'Married' | 'Divorced' | 'Widowed';
  nationality: string;
  bloodGroup?: string;
  religion?: string;
  personalEmail?: string;
  officialEmail?: string;
  mobileNumber: string;
  alternateMobileNumber?: string;
  cnic?: string | null;
  cnicNumber?: string | null;
  ntn?: string | null;
  taxStatus?: string | null;
  bankName?: string | null;
  accountNumber?: string | null;
  iban?: string | null;
  eobiNumber?: string | null;
  pessiNumber?: string | null;
  profilePhotoUrl?: string;
  joiningDate: string;
  confirmationDate?: string;
  lastWorkingDate?: string | null;

  // Assignment Links
  companyId: string;
  companyName?: string;
  locationId: string;
  locationName?: string;
  departmentId: string;
  departmentName?: string;
  department?: string;
  sectionId?: string;
  sectionName?: string;
  designationId: string;
  designationName?: string;
  designation?: string;
  positionId?: string;
  positionTitle?: string;
  gradeId?: string;
  gradeName?: string;
  gradeCode?: string;
  costCentreId?: string;
  costCentreName?: string;
  shiftId?: string;
  shiftName?: string;
  employmentTypeId?: string;
  employmentTypeName?: string;
  employeeCategoryId?: string;
  categoryName?: string;
  reportingToEmployeeId?: string;
  reportingManagerName?: string;
  reportingManagerEmployeeId?: string;

  employmentStatus: EmploymentStatusType;
  status: 'ACTIVE' | 'INACTIVE' | 'DRAFT';
  salaryPaymentMethod?: 'ONLINE_TRANSFER' | 'CASH' | 'CROSS_CHEQUE';
  isOvertimeEligible?: boolean;
  webInAllowed?: boolean;
  webOutAllowed?: boolean;
  mobileInAllowed?: boolean;
  mobileOutAllowed?: boolean;
  attendanceMachineId?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface EmployeeAssignment {
  id: string;
  employeeId: string;
  companyId: string;
  companyName?: string;
  locationId: string;
  locationName?: string;
  departmentId: string;
  departmentName?: string;
  department?: string;
  sectionId?: string;
  sectionName?: string;
  designationId: string;
  designationName?: string;
  designation?: string;
  positionId?: string;
  positionTitle?: string;
  gradeId?: string;
  gradeName?: string;
  costCentreId?: string;
  costCentreName?: string;
  shiftId?: string;
  shiftName?: string;
  reportingToEmployeeId?: string;
  reportingManagerName?: string;
  employmentTypeId?: string;
  employmentTypeName?: string;
  employeeCategoryId?: string;
  categoryName?: string;
  effectiveFrom: string;
  effectiveTo?: string;
  isCurrent: boolean;
  reason: string;
  notes?: string;
  createdAt?: string;
}

export interface EmployeeContact {
  id: string;
  employeeId: string;
  contactType: string;
  mobile?: string;
  telephone?: string;
  email?: string;
  contactName?: string;
  relationship?: string;
  isPrimary: boolean;
  effectiveFrom?: string;
  effectiveTo?: string;
  status: 'ACTIVE' | 'INACTIVE';
  createdAt?: string;
}

export interface EmployeeFamily {
  id: string;
  employeeId: string;
  name: string;
  relationship: string;
  gender: string;
  dateOfBirth?: string;
  identityNumber?: string;
  occupation?: string;
  dependentStatus: 'Dependent' | 'Non-Dependent';
  contactNumber?: string;
  isBeneficiary: boolean;
  remarks?: string;
  status: 'ACTIVE' | 'INACTIVE';
  createdAt?: string;
}

export interface EmployeeEmergencyContact {
  id: string;
  employeeId: string;
  contactName: string;
  relationship: string;
  mobile: string;
  alternateMobile?: string;
  address?: string;
  priority: number;
  isPrimary: boolean;
  status: 'ACTIVE' | 'INACTIVE';
  createdAt?: string;
}

export interface EmployeeIdentityDocument {
  id: string;
  employeeId: string;
  documentType: string;
  documentNumber: string;
  issueDate?: string;
  expiryDate?: string;
  issuingAuthority?: string;
  documentFileUrl?: string;
  verificationStatus: 'Unverified' | 'Verified' | 'Rejected';
  verifiedDate?: string;
  remarks?: string;
  createdAt?: string;
}

export interface EmployeeAddress {
  id: string;
  employeeId: string;
  addressType: 'Current' | 'Permanent' | 'Temporary' | 'Native';
  addressLine1: string;
  addressLine2?: string;
  city: string;
  district?: string;
  province: string;
  country: string;
  postalCode?: string;
  effectiveFrom?: string;
  effectiveTo?: string;
  isCurrent: boolean;
  createdAt?: string;
}

export interface EmployeeEducation {
  id: string;
  employeeId: string;
  degreeLevel: string;
  qualificationName: string;
  majorSubject?: string;
  institution: string;
  boardUniversity?: string;
  startYear?: number;
  completionYear: number;
  gradeDivision?: string;
  percentageCgpa?: string;
  verificationStatus: 'Unverified' | 'Verified' | 'Rejected';
  documentReference?: string;
  remarks?: string;
  createdAt?: string;
}

export interface EmployeeQualification {
  id: string;
  employeeId: string;
  qualificationTitle: string;
  certificationCategory?: string;
  issuingOrganization: string;
  certificateNumber?: string;
  issueDate?: string;
  expiryDate?: string;
  verificationStatus: 'Unverified' | 'Verified' | 'Rejected';
  documentReference?: string;
  remarks?: string;
  createdAt?: string;
}

export interface EmployeeSkill {
  id: string;
  employeeId: string;
  skillName: string;
  skillCategory: string;
  skillLevel: 'Beginner' | 'Intermediate' | 'Advanced' | 'Expert';
  yearsOfExperience?: number;
  isVerified: boolean;
  verificationDate?: string;
  remarks?: string;
  createdAt?: string;
}

export interface EmployeePreviousEmployment {
  id: string;
  employeeId: string;
  employerName: string;
  designation: string;
  department?: string;
  joiningDate: string;
  leavingDate: string;
  lastSalary?: string | number;
  reasonForLeaving?: string;
  referenceContactName?: string;
  referenceContactPhone?: string;
  experienceCertificateUrl?: string;
  remarks?: string;
  createdAt?: string;
}

export interface EmployeeBankAccount {
  id: string;
  employeeId: string;
  bankName: string;
  branchName?: string;
  branchCode?: string;
  accountTitle: string;
  accountNumber: string;
  iban?: string;
  accountType: 'Salary' | 'Savings' | 'Current';
  isPrimary: boolean;
  effectiveFrom?: string;
  effectiveTo?: string;
  verificationStatus: 'Unverified' | 'Verified' | 'Rejected';
  status: 'ACTIVE' | 'INACTIVE';
  createdAt?: string;
}

export interface EmployeeTaxInformation {
  id: string;
  employeeId: string;
  ntn: string;
  taxStatus: 'Filer' | 'Non-Filer' | 'Exempt';
  taxProfile?: string;
  taxYear?: number;
  taxExemptionNotes?: string;
  documentReference?: string;
  effectiveFrom?: string;
  effectiveTo?: string;
  remarks?: string;
  createdAt?: string;
}

export interface EmployeeEobi {
  id: string;
  employeeId: string;
  eobiRegistrationNumber: string;
  registrationDate?: string;
  eobiStatus: 'Registered' | 'Exempt' | 'Inactive';
  effectiveFrom?: string;
  effectiveTo?: string;
  remarks?: string;
  createdAt?: string;
}

export interface EmployeePessi {
  id: string;
  employeeId: string;
  pessiRegistrationNumber: string;
  socialSecurityNumber?: string;
  registrationDate?: string;
  status: 'Active' | 'Exempt' | 'Inactive';
  effectiveFrom?: string;
  effectiveTo?: string;
  remarks?: string;
  createdAt?: string;
}

export interface EmployeeDocument {
  id: string;
  employeeId: string;
  documentType: string;
  documentTitle: string;
  documentNumber?: string;
  issueDate?: string;
  expiryDate?: string;
  fileUrl?: string;
  verificationStatus: 'Unverified' | 'Verified' | 'Rejected';
  verifiedDate?: string;
  remarks?: string;
  createdAt?: string;
}

export interface EmployeeStatusHistory {
  id: string;
  employeeId: string;
  previousStatus?: string;
  newStatus: string;
  changeReason: string;
  effectiveDate: string;
  remarks?: string;
  createdAt?: string;
}

export interface EmployeeAttendanceSettings {
  id?: string;
  employeeId: string;
  attendanceMachineId?: string | null;
  webInAllowed: boolean;
  webOutAllowed: boolean;
  mobileInAllowed: boolean;
  mobileOutAllowed: boolean;
  isOvertimeEligible?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface EmployeeCompleteProfile extends Employee {
  assignments: EmployeeAssignment[];
  contacts: EmployeeContact[];
  family: EmployeeFamily[];
  emergencyContacts: EmployeeEmergencyContact[];
  identityDocuments: EmployeeIdentityDocument[];
  addresses: EmployeeAddress[];
  education: EmployeeEducation[];
  qualifications: EmployeeQualification[];
  skills: EmployeeSkill[];
  previousEmployment: EmployeePreviousEmployment[];
  bankAccounts: EmployeeBankAccount[];
  taxInformation?: EmployeeTaxInformation;
  eobi?: EmployeeEobi;
  pessi?: EmployeePessi;
  documents: EmployeeDocument[];
  statusHistory?: any[];
  jobDescription?: any;
  attendanceSettings?: EmployeeAttendanceSettings | null;
}

export * from './er.ts';
export * from './discipline.ts';
export * from './separation.ts';


