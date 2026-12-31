export type BulkImportType =
  // Employee & Organization
  | 'EMPLOYEE_MASTER'
  | 'EMPLOYEE_ASSIGNMENTS'
  | 'DEPARTMENTS'
  | 'SECTIONS'
  | 'DESIGNATIONS'
  | 'POSITIONS'
  | 'GRADES'
  | 'COST_CENTRES'
  | 'EMPLOYEE_CATEGORIES'
  // Attendance
  | 'ATTENDANCE_PUNCHES'
  | 'ATTENDANCE_TRANSACTIONS'
  | 'HISTORICAL_ATTENDANCE'
  // Shifts
  | 'SHIFTS'
  | 'SHIFT_ROSTERS'
  // Leave
  | 'LEAVE_TYPES'
  | 'LEAVE_OPENING_BALANCES'
  | 'LEAVE_TRANSACTIONS'
  | 'LEAVE_APPLICATIONS'
  // Payroll / Compensation
  | 'SALARY_STRUCTURES'
  | 'EMPLOYEE_SALARIES'
  | 'FUEL_ALLOCATIONS'
  // Loans & Advances
  | 'LOAN_OPENING_BALANCES';

export type BulkImportModule =
  | 'EMPLOYEE'
  | 'ORGANIZATION'
  | 'ATTENDANCE'
  | 'SHIFTS'
  | 'LEAVE'
  | 'PAYROLL'
  | 'LOANS';

export type ImportMode =
  | 'INSERT_ONLY'
  | 'UPSERT'
  | 'UPDATE_ONLY'
  | 'TRANSACTION_IMPORT';

export type ImportBatchStatus =
  | 'UPLOADED'
  | 'VALIDATING'
  | 'VALIDATED'
  | 'VALIDATION_FAILED'
  | 'READY_FOR_IMPORT'
  | 'IMPORTING'
  | 'COMPLETED'
  | 'COMPLETED_WITH_ERRORS'
  | 'FAILED'
  | 'ROLLED_BACK';

export interface TemplateColumnDefinition {
  key: string;
  name: string;
  required: boolean;
  type: 'text' | 'number' | 'date' | 'time' | 'datetime' | 'boolean' | 'decimal';
  description: string;
  example: string | number;
  allowedValues?: string[];
  format?: string;
  foreignKeyLookup?: {
    table: string;
    field: string;
    displayField?: string;
  };
  aliases?: string[];
}

export interface BulkImportTemplate {
  id?: string;
  importType: BulkImportType;
  module: BulkImportModule;
  title: string;
  description: string;
  templateVersion: string;
  versionDate: string;
  status: 'ACTIVE' | 'DEPRECATED';
  columns: TemplateColumnDefinition[];
  supportedModes: ImportMode[];
}

export interface RowErrorItem {
  field: string;
  message: string;
  code?: string;
}

export interface RowWarningItem {
  field: string;
  message: string;
  code?: string;
}

export interface RowDiffItem {
  field: string;
  oldValue: any;
  newValue: any;
}

export interface ValidationRowResult {
  rowNumber: number;
  data: Record<string, any>;
  status: 'NEW' | 'EXISTING' | 'DUPLICATE' | 'INVALID';
  errors: RowErrorItem[];
  warnings: RowWarningItem[];
  differences?: RowDiffItem[];
  targetId?: string;
}

export interface ValidationSummary {
  totalRows: number;
  validRows: number;
  errorRows: number;
  warningRows: number;
  newRecords: number;
  existingRecords: number;
  duplicateRows: number;
  rejectedRows: number;
}

export interface ColumnMappingItem {
  uploadedColumn: string;
  hrmsField: string;
  confidence: 'EXACT' | 'FUZZY' | 'MANUAL' | 'NONE';
  matched: boolean;
}

export interface ValidationResponse {
  importType: BulkImportType;
  templateVersion: string;
  fileName: string;
  fileSize?: number;
  importMode: ImportMode;
  columnMappings: ColumnMappingItem[];
  summary: ValidationSummary;
  rows: ValidationRowResult[];
  unmappedColumns: string[];
  missingRequiredFields: string[];
  isValid: boolean;
}

export interface BulkImportBatch {
  id: string;
  batchNumber: string;
  companyId?: string | null;
  companyName?: string | null;
  importType: BulkImportType;
  templateVersion: string;
  fileName: string;
  fileSize: number;
  fileChecksum?: string | null;
  importMode: ImportMode;
  status: ImportBatchStatus;
  totalRows: number;
  validRows: number;
  errorRows: number;
  warningRows: number;
  importedRows: number;
  skippedRows: number;
  failedRows: number;
  summary?: any;
  columnMapping?: any;
  canRollback: boolean;
  isRolledBack: boolean;
  rollbackNotes?: string | null;
  rolledBackAt?: string | null;
  rolledBackByName?: string | null;
  uploadedBy?: string | null;
  uploadedByName?: string | null;
  startedAt?: string | null;
  completedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BulkImportError {
  id: string;
  batchId: string;
  rowNumber: number;
  field?: string | null;
  providedValue?: string | null;
  severity: 'ERROR' | 'WARNING';
  errorCode?: string | null;
  message: string;
  createdAt: string;
}
