import { db } from '../../db/index.ts';
import {
  employees,
  employeeAssignments,
  departments,
  locations,
  companies,
  sections,
  designations,
  grades,
  shifts,
  dailyAttendance,
  leaveApplications,
  leaveTypes,
  draftPayrollEmployeeResults,
  payrollPeriods,
  employeeLoans,
  loanTypes,
  loanRepaymentSchedules,
  employeeIdentityDocuments,
  employeeTaxInformation,
  employeeBankAccounts,
  employeeEobi,
  employeePessi,
  jobPositions,
  costCentres,
  employeeAddresses,
  employeeEmergencyContacts,
  trainingQuizzes,
  trainingQuizAttempts,
  reportingSavedReports,
  reportingExecutionHistory,
  employeeAttendanceSettings,
  users,
} from '../../db/schema.ts';
import {
  formatEmployeeAttendancePunchColumns,
  appendEmployeeAttendanceReportColumns,
  isEmployeeDetailReportTarget,
} from './employeeAttendanceReportHelper.ts';
import { eq, and, or, inArray, desc, asc, sql, ilike } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import * as XLSX from '../../utils/excelAdapter.ts';
import type {
  ReportDatasetMeta,
  ReportDatasetFieldMeta,
  ReportPreviewRequest,
  ReportPreviewResult,
  SavedReportConfig,
  ReportFilterItem,
} from '../../types/analytics.ts';

export interface UserReportContext {
  userId: string;
  companyId?: string | null;
  departmentId?: string | null;
  dataScope?: string | null; // OWN, DIRECT_REPORTS, DEPARTMENT, LOCATION, COMPANY, ALL
  isSuperAdmin?: boolean;
  permissions?: string[];
  username?: string;
  canViewSalary?: boolean;
}

export class ReportBuilderService {
  /**
   * 1. Authoritative Datasets & Fields Metadata Definitions
   */
  public static getDatasetCatalog(context?: UserReportContext): ReportDatasetMeta[] {
    const hasPayrollAccess =
      context?.isSuperAdmin ||
      context?.canViewSalary ||
      context?.permissions?.some((p) => p.includes('payroll') || p.includes('salary') || p === '*');

    const srNoField: ReportDatasetFieldMeta = {
      key: 'srNo',
      label: 'Sr. No.',
      type: 'number',
      category: 'General',
      filterable: false,
      sortable: false,
      groupable: false,
      aggregatable: false,
    };

    return [
      {
        id: 'employees',
        label: 'Employee Information & Directory',
        category: 'EMPLOYEE_INFO',
        description: 'Complete employee master profiles, organizational placements, designations, status, and service history.',
        fields: [
          srNoField,
          { key: 'employeeId', label: 'Employee Code', type: 'string', category: 'Identification', filterable: true, sortable: true, groupable: false, aggregatable: false },
          { key: 'fullName', label: 'Full Name', type: 'string', category: 'Identification', filterable: true, sortable: true, groupable: false, aggregatable: false },
          { key: 'fatherName', label: 'Father Name', type: 'string', category: 'Identification', filterable: true, sortable: true, groupable: false, aggregatable: false },
          { key: 'gender', label: 'Gender', type: 'string', category: 'Demographics', filterable: true, sortable: true, groupable: true, aggregatable: false, options: [{ value: 'Male', label: 'Male' }, { value: 'Female', label: 'Female' }, { value: 'Other', label: 'Other' }] },
          { key: 'maritalStatus', label: 'Marital Status', type: 'string', category: 'Demographics', filterable: true, sortable: true, groupable: true, aggregatable: false },
          { key: 'dateOfBirth', label: 'Date of Birth', type: 'date', category: 'Demographics', filterable: true, sortable: true, groupable: false, aggregatable: false },
          { key: 'bloodGroup', label: 'Blood Group', type: 'string', category: 'Demographics', filterable: true, sortable: true, groupable: true, aggregatable: false },
          { key: 'religion', label: 'Religion', type: 'string', category: 'Demographics', filterable: true, sortable: true, groupable: true, aggregatable: false },
          { key: 'nationality', label: 'Nationality', type: 'string', category: 'Demographics', filterable: true, sortable: true, groupable: true, aggregatable: false },

          { key: 'companyCode', label: 'Company Code', type: 'string', category: 'Organizational Placement', filterable: true, sortable: true, groupable: true, aggregatable: false },
          { key: 'companyName', label: 'Company Name', type: 'string', category: 'Organizational Placement', filterable: true, sortable: true, groupable: true, aggregatable: false },
          { key: 'locationName', label: 'Plant / Location', type: 'string', category: 'Organizational Placement', filterable: true, sortable: true, groupable: true, aggregatable: false },
          { key: 'departmentName', label: 'Department', type: 'string', category: 'Organizational Placement', filterable: true, sortable: true, groupable: true, aggregatable: false },
          { key: 'sectionName', label: 'Section', type: 'string', category: 'Organizational Placement', filterable: true, sortable: true, groupable: true, aggregatable: false },
          { key: 'designationName', label: 'Designation', type: 'string', category: 'Organizational Placement', filterable: true, sortable: true, groupable: true, aggregatable: false },
          { key: 'positionTitle', label: 'Position Slot', type: 'string', category: 'Organizational Placement', filterable: true, sortable: true, groupable: true, aggregatable: false },
          { key: 'gradeName', label: 'Grade / Level', type: 'string', category: 'Organizational Placement', filterable: true, sortable: true, groupable: true, aggregatable: false },
          { key: 'costCentreName', label: 'Cost Centre', type: 'string', category: 'Organizational Placement', filterable: true, sortable: true, groupable: true, aggregatable: false },
          { key: 'shiftName', label: 'Assigned Shift', type: 'string', category: 'Organizational Placement', filterable: true, sortable: true, groupable: true, aggregatable: false },
          { key: 'reportingManager', label: 'Reporting Line Manager', type: 'string', category: 'Organizational Placement', filterable: true, sortable: true, groupable: true, aggregatable: false },

          { key: 'employmentStatus', label: 'Employment Status', type: 'string', category: 'Employment Contract', filterable: true, sortable: true, groupable: true, aggregatable: false, options: [{ value: 'Active', label: 'Active' }, { value: 'Probation', label: 'Probation' }, { value: 'Suspended', label: 'Suspended' }, { value: 'Resigned', label: 'Resigned' }, { value: 'Terminated', label: 'Terminated' }] },
          { key: 'employmentType', label: 'Employment Type', type: 'string', category: 'Employment Contract', filterable: true, sortable: true, groupable: true, aggregatable: false },
          { key: 'confirmationStatus', label: 'Confirmation Status', type: 'string', category: 'Employment Contract', filterable: true, sortable: true, groupable: true, aggregatable: false },
          { key: 'isOvertimeEligible', label: 'Overtime Entitled', type: 'string', category: 'Employment Contract', filterable: true, sortable: true, groupable: true, aggregatable: false },
          { key: 'joiningDate', label: 'Joining Date', type: 'date', category: 'Employment Contract', filterable: true, sortable: true, groupable: false, aggregatable: false },
          { key: 'confirmationDate', label: 'Confirmation Date', type: 'date', category: 'Employment Contract', filterable: true, sortable: true, groupable: false, aggregatable: false },

          { key: 'officialEmail', label: 'Official Email', type: 'string', category: 'Contacts & Addresses', filterable: true, sortable: true, groupable: false, aggregatable: false },
          { key: 'personalEmail', label: 'Personal Email', type: 'string', category: 'Contacts & Addresses', filterable: true, sortable: true, groupable: false, aggregatable: false },
          { key: 'mobileNumber', label: 'Mobile Number', type: 'string', category: 'Contacts & Addresses', filterable: true, sortable: true, groupable: false, aggregatable: false },
          { key: 'alternateMobileNumber', label: 'Alternate Mobile', type: 'string', category: 'Contacts & Addresses', filterable: true, sortable: true, groupable: false, aggregatable: false },
          { key: 'currentAddress', label: 'Current Residential Address', type: 'string', category: 'Contacts & Addresses', filterable: true, sortable: false, groupable: false, aggregatable: false },
          { key: 'permanentAddress', label: 'Permanent Address', type: 'string', category: 'Contacts & Addresses', filterable: true, sortable: false, groupable: false, aggregatable: false },
          { key: 'emergencyContact', label: 'Emergency Contact (Primary)', type: 'string', category: 'Contacts & Addresses', filterable: true, sortable: false, groupable: false, aggregatable: false },

          { key: 'cnic', label: 'CNIC / Identity Card', type: 'string', category: 'Identity & Statutory', isSensitive: true, filterable: true, sortable: true, groupable: false, aggregatable: false },
          { key: 'cnicVerificationStatus', label: 'CNIC Verification Status', type: 'string', category: 'Identity & Statutory', filterable: true, sortable: true, groupable: true, aggregatable: false },
          { key: 'ntn', label: 'NTN / Tax Number', type: 'string', category: 'Identity & Statutory', isSensitive: true, filterable: true, sortable: true, groupable: false, aggregatable: false },
          { key: 'eobiNumber', label: 'EOBI Registration #', type: 'string', category: 'Identity & Statutory', isSensitive: true, filterable: true, sortable: true, groupable: false, aggregatable: false },
          { key: 'eobiStatus', label: 'EOBI Status', type: 'string', category: 'Identity & Statutory', filterable: true, sortable: true, groupable: true, aggregatable: false },
          { key: 'pessiNumber', label: 'PESSI Registration #', type: 'string', category: 'Identity & Statutory', isSensitive: true, filterable: true, sortable: true, groupable: false, aggregatable: false },
          { key: 'pessiStatus', label: 'PESSI Status', type: 'string', category: 'Identity & Statutory', filterable: true, sortable: true, groupable: true, aggregatable: false },

          { key: 'salaryPaymentMethod', label: 'Disbursement Method', type: 'string', category: 'Disbursement & Banking', filterable: true, sortable: true, groupable: true, aggregatable: false },
          { key: 'bankName', label: 'Primary Bank Name', type: 'string', category: 'Disbursement & Banking', filterable: true, sortable: true, groupable: true, aggregatable: false },
          { key: 'bankAccountTitle', label: 'Bank Account Title', type: 'string', category: 'Disbursement & Banking', filterable: true, sortable: true, groupable: false, aggregatable: false },
          { key: 'bankAccountNumber', label: 'Account Number', type: 'string', category: 'Disbursement & Banking', isSensitive: true, filterable: true, sortable: true, groupable: false, aggregatable: false },
          { key: 'iban', label: 'Bank IBAN / Account #', type: 'string', category: 'Disbursement & Banking', isSensitive: true, filterable: true, sortable: true, groupable: false, aggregatable: false },

          { key: 'webInAllowed', label: 'Web Check-In Allowed', type: 'string', category: 'Attendance & Punch Rules', filterable: true, sortable: true, groupable: true, aggregatable: false, options: [{ value: 'Allowed', label: 'Allowed' }, { value: 'Blocked', label: 'Blocked' }] },
          { key: 'webOutAllowed', label: 'Web Check-Out Allowed', type: 'string', category: 'Attendance & Punch Rules', filterable: true, sortable: true, groupable: true, aggregatable: false, options: [{ value: 'Allowed', label: 'Allowed' }, { value: 'Blocked', label: 'Blocked' }] },
          { key: 'mobileInAllowed', label: 'Mobile GPS Punch Allowed', type: 'string', category: 'Attendance & Punch Rules', filterable: true, sortable: true, groupable: true, aggregatable: false, options: [{ value: 'Allowed', label: 'Allowed' }, { value: 'Restricted', label: 'Restricted' }] },
          { key: 'attendanceMachineId', label: 'Biometric Machine ID', type: 'string', category: 'Attendance & Punch Rules', filterable: true, sortable: true, groupable: true, aggregatable: false },
        ],
      },
      {
        id: 'attendance',
        label: 'Daily Attendance & Punctuality',
        category: 'ATTENDANCE',
        description: 'Comprehensive daily attendance logs, punch pairs, worked hours, late minutes, and overtime metrics.',
        fields: [
          srNoField,
          { key: 'employeeId', label: 'Employee Code', type: 'string', category: 'Employee', filterable: true, sortable: true, groupable: false, aggregatable: false },
          { key: 'fullName', label: 'Employee Name', type: 'string', category: 'Employee', filterable: true, sortable: true, groupable: false, aggregatable: false },
          { key: 'companyCode', label: 'Company Code', type: 'string', category: 'Placement', filterable: true, sortable: true, groupable: true, aggregatable: false },
          { key: 'companyName', label: 'Company / Employer', type: 'string', category: 'Placement', filterable: true, sortable: true, groupable: true, aggregatable: false },
          { key: 'departmentName', label: 'Department', type: 'string', category: 'Placement', filterable: true, sortable: true, groupable: true, aggregatable: false },
          { key: 'attendanceDate', label: 'Attendance Date', type: 'date', category: 'Time Log', filterable: true, sortable: true, groupable: false, aggregatable: false },
          { key: 'shiftName', label: 'Shift Name', type: 'string', category: 'Time Log', filterable: true, sortable: true, groupable: true, aggregatable: false },
          { key: 'attendanceStatus', label: 'Status', type: 'string', category: 'Time Log', filterable: true, sortable: true, groupable: true, aggregatable: false, options: [{ value: 'PRESENT', label: 'Present' }, { value: 'ABSENT', label: 'Absent' }, { value: 'LATE', label: 'Late' }, { value: 'HALF_DAY', label: 'Half Day' }, { value: 'LEAVE', label: 'Leave' }, { value: 'WEEKLY_OFF', label: 'Weekly Off' }, { value: 'HOLIDAY', label: 'Holiday' }] },
          { key: 'punchIn', label: 'Check-In Time', type: 'string', category: 'Punches', filterable: false, sortable: true, groupable: false, aggregatable: false },
          { key: 'punchOut', label: 'Check-Out Time', type: 'string', category: 'Punches', filterable: false, sortable: true, groupable: false, aggregatable: false },
          { key: 'workedHours', label: 'Worked Hours', type: 'number', category: 'Hours & Metrics', filterable: true, sortable: true, groupable: false, aggregatable: true },
          { key: 'overtimeMinutes', label: 'Overtime (Mins)', type: 'number', category: 'Hours & Metrics', filterable: true, sortable: true, groupable: false, aggregatable: true },
          { key: 'lateMinutes', label: 'Late (Mins)', type: 'number', category: 'Hours & Metrics', filterable: true, sortable: true, groupable: false, aggregatable: true },
          { key: 'earlyExitMinutes', label: 'Early Exit (Mins)', type: 'number', category: 'Hours & Metrics', filterable: true, sortable: true, groupable: false, aggregatable: true },
        ],
      },
      {
        id: 'leaves',
        label: 'Leave Applications & Balances',
        category: 'LEAVES',
        description: 'Employee leave requests, approved absences, reasons, and department utilization metrics.',
        fields: [
          srNoField,
          { key: 'applicationNumber', label: 'Application Number', type: 'string', category: 'Reference', filterable: true, sortable: true, groupable: false, aggregatable: false },
          { key: 'employeeId', label: 'Employee Code', type: 'string', category: 'Employee', filterable: true, sortable: true, groupable: false, aggregatable: false },
          { key: 'fullName', label: 'Employee Name', type: 'string', category: 'Employee', filterable: true, sortable: true, groupable: false, aggregatable: false },
          { key: 'companyCode', label: 'Company Code', type: 'string', category: 'Placement', filterable: true, sortable: true, groupable: true, aggregatable: false },
          { key: 'companyName', label: 'Company / Employer', type: 'string', category: 'Placement', filterable: true, sortable: true, groupable: true, aggregatable: false },
          { key: 'departmentName', label: 'Department', type: 'string', category: 'Placement', filterable: true, sortable: true, groupable: true, aggregatable: false },
          { key: 'leaveTypeName', label: 'Leave Type', type: 'string', category: 'Leave Details', filterable: true, sortable: true, groupable: true, aggregatable: false },
          { key: 'fromDate', label: 'From Date', type: 'date', category: 'Dates', filterable: true, sortable: true, groupable: false, aggregatable: false },
          { key: 'toDate', label: 'To Date', type: 'date', category: 'Dates', filterable: true, sortable: true, groupable: false, aggregatable: false },
          { key: 'totalDays', label: 'Total Calendar Days', type: 'number', category: 'Metrics', filterable: true, sortable: true, groupable: false, aggregatable: true },
          { key: 'approvalStatus', label: 'Approval Status', type: 'string', category: 'Status', filterable: true, sortable: true, groupable: true, aggregatable: false, options: [{ value: 'SUBMITTED', label: 'Submitted' }, { value: 'APPROVED', label: 'Approved' }, { value: 'REJECTED', label: 'Rejected' }, { value: 'CANCELLED', label: 'Cancelled' }] },
          { key: 'reason', label: 'Justification / Reason', type: 'string', category: 'Details', filterable: true, sortable: false, groupable: false, aggregatable: false },
        ],
      },
      ...(hasPayrollAccess
        ? [
            {
              id: 'payroll',
              label: 'Payroll & Compensation',
              category: 'PAYROLL',
              description: 'Processed monthly employee payroll batches, salary components, statutory tax, EOBI, PESSI, and net disbursements.',
              fields: [
                srNoField,
                { key: 'employeeId', label: 'Employee Code', type: 'string', category: 'Employee', filterable: true, sortable: true, groupable: false, aggregatable: false },
                { key: 'fullName', label: 'Employee Name', type: 'string', category: 'Employee', filterable: true, sortable: true, groupable: false, aggregatable: false },
                { key: 'cnic', label: 'CNIC / Identity Card', type: 'string', category: 'Identity & Statutory', isSensitive: true, filterable: true, sortable: true, groupable: false, aggregatable: false },
                { key: 'ntn', label: 'National Tax Number (NTN)', type: 'string', category: 'Identity & Statutory', isSensitive: true, filterable: true, sortable: true, groupable: false, aggregatable: false },
                { key: 'departmentName', label: 'Department', type: 'string', category: 'Placement', filterable: true, sortable: true, groupable: true, aggregatable: false },
                { key: 'designationName', label: 'Designation', type: 'string', category: 'Placement', filterable: true, sortable: true, groupable: true, aggregatable: false },
                { key: 'companyCode', label: 'Company Code', type: 'string', category: 'Placement', filterable: true, sortable: true, groupable: true, aggregatable: false },
                { key: 'companyName', label: 'Company / Employer', type: 'string', category: 'Placement', filterable: true, sortable: true, groupable: true, aggregatable: false },
                { key: 'periodName', label: 'Payroll Period / Month', type: 'string', category: 'Period', filterable: true, sortable: true, groupable: true, aggregatable: false },
                { key: 'basicSalary', label: 'Basic Salary', type: 'number', category: 'Earnings', isSensitive: true, filterable: true, sortable: true, groupable: false, aggregatable: true },
                { key: 'allowancesTotal', label: 'Total Allowances', type: 'number', category: 'Earnings', isSensitive: true, filterable: true, sortable: true, groupable: false, aggregatable: true },
                { key: 'overtimeAmount', label: 'Overtime Pay', type: 'number', category: 'Earnings', isSensitive: true, filterable: true, sortable: true, groupable: false, aggregatable: true },
                { key: 'bonusAmount', label: 'Bonus / Incentives', type: 'number', category: 'Earnings', isSensitive: true, filterable: true, sortable: true, groupable: false, aggregatable: true },
                { key: 'arrearsAmount', label: 'Arrears / Adjustments', type: 'number', category: 'Earnings', isSensitive: true, filterable: true, sortable: true, groupable: false, aggregatable: true },
                { key: 'grossSalary', label: 'Gross Salary / Earnings', type: 'number', category: 'Earnings', isSensitive: true, filterable: true, sortable: true, groupable: false, aggregatable: true },
                { key: 'taxableIncome', label: 'Taxable Income Base', type: 'number', category: 'Statutory & Tax', isSensitive: true, filterable: true, sortable: true, groupable: false, aggregatable: true },
                { key: 'taxDeduction', label: 'Income Tax (WHT)', type: 'number', category: 'Statutory & Tax', isSensitive: true, filterable: true, sortable: true, groupable: false, aggregatable: true },
                { key: 'eobiNumber', label: 'EOBI Registration #', type: 'string', category: 'Statutory & Tax', isSensitive: true, filterable: true, sortable: true, groupable: false, aggregatable: false },
                { key: 'eobiDeduction', label: 'EOBI Employee Share (1%)', type: 'number', category: 'Statutory & Tax', isSensitive: true, filterable: true, sortable: true, groupable: false, aggregatable: true },
                { key: 'eobiEmployerAmount', label: 'EOBI Employer Share (5%)', type: 'number', category: 'Statutory & Tax', isSensitive: true, filterable: true, sortable: true, groupable: false, aggregatable: true },
                { key: 'totalEobiContribution', label: 'Total EOBI Contribution', type: 'number', category: 'Statutory & Tax', isSensitive: true, filterable: true, sortable: true, groupable: false, aggregatable: true },
                { key: 'pessiNumber', label: 'PESSI Registration #', type: 'string', category: 'Statutory & Tax', isSensitive: true, filterable: true, sortable: true, groupable: false, aggregatable: false },
                { key: 'pessiDeduction', label: 'PESSI Employee Share', type: 'number', category: 'Statutory & Tax', isSensitive: true, filterable: true, sortable: true, groupable: false, aggregatable: true },
                { key: 'pessiEmployerAmount', label: 'PESSI Employer Share (6%)', type: 'number', category: 'Statutory & Tax', isSensitive: true, filterable: true, sortable: true, groupable: false, aggregatable: true },
                { key: 'loanDeduction', label: 'Monthly Loan / Advance Deduction', type: 'number', category: 'Deductions & Recoveries', isSensitive: true, filterable: true, sortable: true, groupable: false, aggregatable: true },
                { key: 'attendanceDeduction', label: 'Attendance / Late Deduction', type: 'number', category: 'Deductions & Recoveries', isSensitive: true, filterable: true, sortable: true, groupable: false, aggregatable: true },
                { key: 'totalDeductions', label: 'Total Deductions', type: 'number', category: 'Deductions & Recoveries', isSensitive: true, filterable: true, sortable: true, groupable: false, aggregatable: true },
                { key: 'netSalary', label: 'Net Payable Salary', type: 'number', category: 'Net Pay & Disbursement', isSensitive: true, filterable: true, sortable: true, groupable: false, aggregatable: true },
                { key: 'paymentMode', label: 'Payment Mode', type: 'string', category: 'Net Pay & Disbursement', filterable: true, sortable: true, groupable: true, aggregatable: false, options: [{ value: 'BANK', label: 'Bank Transfer' }, { value: 'CASH', label: 'Cash' }, { value: 'CHEQUE', label: 'Cheque' }] },
                { key: 'bankName', label: 'Disbursement Bank', type: 'string', category: 'Net Pay & Disbursement', filterable: true, sortable: true, groupable: true, aggregatable: false },
                { key: 'accountNumber', label: 'Bank Account / IBAN', type: 'string', category: 'Net Pay & Disbursement', isSensitive: true, filterable: true, sortable: true, groupable: false, aggregatable: false },
              ],
            },
          ]
        : []),
      {
        id: 'loans',
        label: 'Loans & Advances Ledger',
        category: 'LOANS',
        description: 'Employee company loans, approved principal, installments, remaining balances, and recovery status.',
        fields: [
          srNoField,
          { key: 'employeeId', label: 'Employee Code', type: 'string', category: 'Employee', filterable: true, sortable: true, groupable: false, aggregatable: false },
          { key: 'fullName', label: 'Employee Name', type: 'string', category: 'Employee', filterable: true, sortable: true, groupable: false, aggregatable: false },
          { key: 'cnic', label: 'CNIC / Identity Card', type: 'string', category: 'Employee', isSensitive: true, filterable: true, sortable: true, groupable: false, aggregatable: false },
          { key: 'companyCode', label: 'Company Code', type: 'string', category: 'Placement', filterable: true, sortable: true, groupable: true, aggregatable: false },
          { key: 'companyName', label: 'Company / Employer', type: 'string', category: 'Placement', filterable: true, sortable: true, groupable: true, aggregatable: false },
          { key: 'departmentName', label: 'Department', type: 'string', category: 'Placement', filterable: true, sortable: true, groupable: true, aggregatable: false },
          { key: 'loanNumber', label: 'Loan / Advance #', type: 'string', category: 'Loan Details', filterable: true, sortable: true, groupable: false, aggregatable: false },
          { key: 'loanType', label: 'Loan Category', type: 'string', category: 'Loan Details', filterable: true, sortable: true, groupable: true, aggregatable: false },
          { key: 'requestedAmount', label: 'Requested Amount', type: 'number', category: 'Financials', filterable: true, sortable: true, groupable: false, aggregatable: true },
          { key: 'approvedAmount', label: 'Approved Principal', type: 'number', category: 'Financials', filterable: true, sortable: true, groupable: false, aggregatable: true },
          { key: 'installmentAmount', label: 'Monthly Installment', type: 'number', category: 'Financials', filterable: true, sortable: true, groupable: false, aggregatable: true },
          { key: 'totalRecovered', label: 'Total Recovered To Date', type: 'number', category: 'Financials', filterable: true, sortable: true, groupable: false, aggregatable: true },
          { key: 'outstandingBalance', label: 'Outstanding Balance', type: 'number', category: 'Financials', filterable: true, sortable: true, groupable: false, aggregatable: true },
          { key: 'repaymentPeriodMonths', label: 'Total Tenure (Months)', type: 'number', category: 'Tenure', filterable: true, sortable: true, groupable: false, aggregatable: false },
          { key: 'remainingInstallments', label: 'Remaining Installments', type: 'number', category: 'Tenure', filterable: true, sortable: true, groupable: false, aggregatable: false },
          { key: 'disbursementDate', label: 'Disbursement Date', type: 'date', category: 'Tenure', filterable: true, sortable: true, groupable: false, aggregatable: false },
          { key: 'status', label: 'Loan Status', type: 'string', category: 'Status', filterable: true, sortable: true, groupable: true, aggregatable: false },
        ],
      },
      {
        id: 'training',
        label: 'Training Quizzes & Assessments',
        category: 'TRAINING',
        description: 'Participant quiz attempts, scores, percentage results, pass/fail status, and trainer remarks.',
        fields: [
          srNoField,
          { key: 'quizCode', label: 'Quiz Code', type: 'string', category: 'Assessment', filterable: true, sortable: true, groupable: false, aggregatable: false },
          { key: 'quizTitle', label: 'Quiz Title', type: 'string', category: 'Assessment', filterable: true, sortable: true, groupable: true, aggregatable: false },
          { key: 'topic', label: 'Topic', type: 'string', category: 'Assessment', filterable: true, sortable: true, groupable: true, aggregatable: false },
          { key: 'employeeId', label: 'Candidate Code', type: 'string', category: 'Candidate', filterable: true, sortable: true, groupable: false, aggregatable: false },
          { key: 'candidateName', label: 'Candidate Name', type: 'string', category: 'Candidate', filterable: true, sortable: true, groupable: false, aggregatable: false },
          { key: 'companyCode', label: 'Company Code', type: 'string', category: 'Placement', filterable: true, sortable: true, groupable: true, aggregatable: false },
          { key: 'companyName', label: 'Company / Employer', type: 'string', category: 'Placement', filterable: true, sortable: true, groupable: true, aggregatable: false },
          { key: 'departmentName', label: 'Department', type: 'string', category: 'Placement', filterable: true, sortable: true, groupable: true, aggregatable: false },
          { key: 'attemptNumber', label: 'Attempt #', type: 'number', category: 'Attempt', filterable: true, sortable: true, groupable: false, aggregatable: false },
          { key: 'durationSeconds', label: 'Duration (Secs)', type: 'number', category: 'Metrics', filterable: true, sortable: true, groupable: false, aggregatable: true },
          { key: 'totalScoreObtained', label: 'Score Obtained', type: 'number', category: 'Metrics', filterable: true, sortable: true, groupable: false, aggregatable: true },
          { key: 'percentageObtained', label: 'Percentage (%)', type: 'number', category: 'Metrics', filterable: true, sortable: true, groupable: false, aggregatable: true },
          { key: 'isPassed', label: 'Result Status', type: 'string', category: 'Status', filterable: true, sortable: true, groupable: true, aggregatable: false, options: [{ value: 'PASSED', label: 'Passed' }, { value: 'FAILED', label: 'Failed' }] },
          { key: 'evaluationStatus', label: 'Evaluation Status', type: 'string', category: 'Status', filterable: true, sortable: true, groupable: true, aggregatable: false },
        ],
      },
      {
        id: 'org',
        label: 'Organizational Master & Staffing',
        category: 'ORGANIZATION',
        description: 'Organizational departments, locations, designations, sections, and staffing headcounts.',
        fields: [
          srNoField,
          { key: 'departmentCode', label: 'Department Code', type: 'string', category: 'Department', filterable: true, sortable: true, groupable: false, aggregatable: false },
          { key: 'departmentName', label: 'Department Name', type: 'string', category: 'Department', filterable: true, sortable: true, groupable: true, aggregatable: false },
          { key: 'companyName', label: 'Company / Employer', type: 'string', category: 'Company', filterable: true, sortable: true, groupable: true, aggregatable: false },
          { key: 'locationName', label: 'Plant / Location', type: 'string', category: 'Location', filterable: true, sortable: true, groupable: true, aggregatable: false },
          { key: 'activeHeadcount', label: 'Active Headcount', type: 'number', category: 'Metrics', filterable: true, sortable: true, groupable: false, aggregatable: true },
        ],
      },
    ];
  }

  /**
   * 2. Execute Report Query Engine with Scope, Filtering, Aggregation, and Pagination
   */
  public static async executeReportQuery(
    req: ReportPreviewRequest,
    context?: UserReportContext,
  ): Promise<ReportPreviewResult> {
    const startTime = Date.now();
    const dataset = req.dataset || 'employees';
    const page = Math.max(1, req.page || 1);
    const pageSize = Math.min(25000, Math.max(1, req.pageSize || 50));

    // Resolve base rows from PostgreSQL depending on authoritative dataset with SQL pushdown filters
    let rows: Record<string, any>[] = [];

    if (dataset === 'employees') {
      rows = await this.queryEmployeeDataset(req.filters, context);
    } else if (dataset === 'attendance') {
      rows = await this.queryAttendanceDataset(req.dateRangeConfig, req.filters, context);
    } else if (dataset === 'leaves') {
      rows = await this.queryLeaveDataset(req.dateRangeConfig, req.filters, context);
    } else if (dataset === 'payroll') {
      rows = await this.queryPayrollDataset(req.dateRangeConfig, req.filters, context);
    } else if (dataset === 'loans') {
      rows = await this.queryLoanDataset(req.filters, context);
    } else if (dataset === 'training') {
      rows = await this.queryTrainingDataset(req.filters, context);
    } else if (dataset === 'org') {
      rows = await this.queryOrgDataset(context);
    }

    // Normalize filters if passed as flat object or with conditions
    const normalizedConditions: ReportFilterItem[] = [...(req.filters?.conditions || [])];
    const rawFilters = req.filters as Record<string, any> | undefined;
    if (rawFilters) {
      if (rawFilters.employeeId && !normalizedConditions.some((c) => c.field === 'employeeId')) {
        normalizedConditions.push({ field: 'employeeId', operator: 'EQUALS', value: rawFilters.employeeId });
      }
      if (rawFilters.department && !normalizedConditions.some((c) => c.field === 'departmentName' || c.field === 'department')) {
        normalizedConditions.push({ field: 'departmentName', operator: 'IN', value: rawFilters.department });
      }
      if ((rawFilters.companyName || rawFilters.companyCode) && !normalizedConditions.some((c) => c.field === 'companyName' || c.field === 'companyCode')) {
        normalizedConditions.push({ field: 'companyName', operator: 'IN', value: rawFilters.companyName || rawFilters.companyCode });
      }
    }

    // Apply Filter Criteria (AND / OR conditions)
    if (normalizedConditions.length > 0) {
      const matchType = req.filters?.matchType || 'AND';
      rows = rows.filter((row) => {
        const results = normalizedConditions.map((cond) => this.evaluateCondition(row, cond));
        return matchType === 'AND' ? results.every(Boolean) : results.some(Boolean);
      });
    }

    // Mask sensitive fields if unauthorized
    const hasFinancialAccess =
      context?.isSuperAdmin ||
      context?.canViewSalary ||
      context?.permissions?.some((p) => p.includes('payroll') || p.includes('salary') || p === '*');

    const hasPiiAccess =
      hasFinancialAccess ||
      context?.isSuperAdmin ||
      context?.permissions?.some((p) =>
        p.includes('hr') || p.includes('personnel') || p.includes('employee') || p.includes('admin') || p === '*'
      );

    if (!hasFinancialAccess || !hasPiiAccess) {
      const financialKeys = [
        'basicSalary',
        'grossSalary',
        'taxableIncome',
        'allowancesTotal',
        'totalDeductions',
        'taxDeduction',
        'eobiDeduction',
        'eobiEmployerAmount',
        'totalEobiContribution',
        'pessiDeduction',
        'pessiEmployerAmount',
        'loanDeduction',
        'overtimeAmount',
        'bonusAmount',
        'arrearsAmount',
        'attendanceDeduction',
        'netSalary',
      ];
      rows = rows.map((r) => {
        const clone = { ...r };
        if (!hasFinancialAccess) {
          for (const k of financialKeys) {
            if (clone[k] !== undefined) clone[k] = '*** MASKED ***';
          }
        }
        if (!hasPiiAccess) {
          if (clone['cnic'] !== undefined) clone['cnic'] = '*** MASKED ***';
          if (clone['ntn'] !== undefined) clone['ntn'] = '*** MASKED ***';
          if (clone['iban'] !== undefined) clone['iban'] = '*** MASKED ***';
          if (clone['accountNumber'] !== undefined) clone['accountNumber'] = '*** MASKED ***';
          if (clone['bankAccountNumber'] !== undefined) clone['bankAccountNumber'] = '*** MASKED ***';
          if (clone['eobiNumber'] !== undefined) clone['eobiNumber'] = '*** MASKED ***';
          if (clone['pessiNumber'] !== undefined) clone['pessiNumber'] = '*** MASKED ***';
        }
        return clone;
      });
    }

    // Apply Sorting
    if (req.sortBy) {
      const dir = req.sortDirection === 'DESC' ? -1 : 1;
      const sortField = req.sortBy;
      rows.sort((a, b) => {
        const valA = a[sortField];
        const valB = b[sortField];
        if (valA === valB) return 0;
        if (valA === null || valA === undefined) return 1;
        if (valB === null || valB === undefined) return -1;
        if (typeof valA === 'number' && typeof valB === 'number') return (valA - valB) * dir;
        return String(valA).localeCompare(String(valB)) * dir;
      });
    }

    // Calculate sequential Sr. No. across the filtered dataset
    rows = rows.map((r, idx) => ({
      ...r,
      srNo: idx + 1,
    }));

    // Calculate Summary Totals across full filtered dataset
    const summaryTotals: Record<string, { type: string; value: number }> = {};
    if (req.summaryCalculations && req.summaryCalculations.length > 0) {
      for (const calc of req.summaryCalculations) {
        const { field, type } = calc;
        const numericValues = rows
          .map((r) => Number(r[field]))
          .filter((v) => !isNaN(v) && v !== null && v !== undefined);

        if (type === 'COUNT') {
          summaryTotals[`${field}_COUNT`] = { type: 'COUNT', value: rows.length };
        } else if (numericValues.length > 0) {
          if (type === 'SUM') {
            const sum = numericValues.reduce((acc, v) => acc + v, 0);
            summaryTotals[`${field}_SUM`] = { type: 'SUM', value: parseFloat(sum.toFixed(2)) };
          } else if (type === 'AVG') {
            const sum = numericValues.reduce((acc, v) => acc + v, 0);
            const avg = sum / numericValues.length;
            summaryTotals[`${field}_AVG`] = { type: 'AVG', value: parseFloat(avg.toFixed(2)) };
          } else if (type === 'MIN') {
            summaryTotals[`${field}_MIN`] = { type: 'MIN', value: Math.min(...numericValues) };
          } else if (type === 'MAX') {
            summaryTotals[`${field}_MAX`] = { type: 'MAX', value: Math.max(...numericValues) };
          }
        }
      }
    }

    // Build Column Metadata
    const catalog = this.getDatasetCatalog(context);
    const datasetMeta = catalog.find((c) => c.id === dataset);
    const selectedCols = (req.selectedColumns && req.selectedColumns.length > 0
      ? req.selectedColumns
      : datasetMeta?.fields.slice(0, 6).map((f) => f.key) || Object.keys(rows[0] || {})
    );

    const columns = selectedCols.map((colKey) => {
      if (colKey === 'srNo') {
        return {
          key: 'srNo',
          label: req.columnAliases?.['srNo'] || 'Sr. No.',
          type: 'number',
        };
      }
      const def = datasetMeta?.fields.find((f) => f.key === colKey);
      const customLabel = req.columnAliases?.[colKey];
      return {
        key: colKey,
        label: customLabel || def?.label || colKey,
        type: def?.type || 'string',
      };
    });

    // Handle Grouping
    let groups: ReportPreviewResult['groups'] | undefined = undefined;
    if (req.groupBy) {
      const groupKey = req.groupBy;
      const groupMap = new Map<string, any[]>();

      for (const r of rows) {
        const val = String(r[groupKey] !== undefined && r[groupKey] !== null ? r[groupKey] : 'Unassigned');
        if (!groupMap.has(val)) groupMap.set(val, []);
        groupMap.get(val)!.push(r);
      }

      groups = Array.from(groupMap.entries()).map(([gVal, gRows]) => {
        // Group subtotals
        const subtotals: Record<string, number> = {};
        if (req.summaryCalculations) {
          for (const calc of req.summaryCalculations) {
            const nums = gRows.map((gr) => Number(gr[calc.field])).filter((v) => !isNaN(v));
            if (calc.type === 'SUM' && nums.length > 0) {
              subtotals[calc.field] = parseFloat(nums.reduce((acc, v) => acc + v, 0).toFixed(2));
            } else if (calc.type === 'COUNT') {
              subtotals[calc.field] = gRows.length;
            }
          }
        }

        return {
          groupKey,
          groupValue: gVal,
          recordCount: gRows.length,
          rows: gRows.slice(0, 50).map((gr, grIdx) => ({
            ...gr,
            srNo: grIdx + 1,
          })),
          subtotals,
        };
      });
    }

    // Paginate full rows
    const totalRecords = rows.length;
    const totalPages = Math.ceil(totalRecords / pageSize);
    const offset = (page - 1) * pageSize;
    const paginatedRows = rows.slice(offset, offset + pageSize).map((r, pIdx) => ({
      ...r,
      srNo: offset + pIdx + 1,
    }));
    const duration = Date.now() - startTime;

    return {
      dataset,
      recordCount: paginatedRows.length,
      totalRecords,
      page,
      pageSize,
      totalPages,
      executionDurationMs: duration,
      columns,
      rows: paginatedRows,
      groups,
      summaryTotals,
    };
  }

  /**
   * Helper to parse multi-select filter targets from string, array, or delimiters
   */
  private static extractFilterTargets(val: any): string[] {
    if (val === undefined || val === null) return [];
    if (Array.isArray(val)) {
      return val.map((v) => String(v).toLowerCase().trim()).filter(Boolean);
    }
    const str = String(val).trim();
    if (!str) return [];
    if (str.startsWith('[') && str.endsWith(']')) {
      try {
        const parsed = JSON.parse(str);
        if (Array.isArray(parsed)) {
          return parsed.map((v) => String(v).toLowerCase().trim()).filter(Boolean);
        }
      } catch {}
    }
    // Delimiters: comma, semicolon, pipe
    if (str.includes(',') || str.includes(';') || str.includes('|')) {
      return str
        .split(/[,;|]+/)
        .map((s) => s.toLowerCase().trim())
        .filter(Boolean);
    }
    return [str.toLowerCase().trim()];
  }

  /**
   * Safe Filter Condition Evaluator
   */
  private static evaluateCondition(row: Record<string, any>, cond: ReportFilterItem): boolean {
    const rawVal = row[cond.field];
    const val = rawVal !== undefined && rawVal !== null ? String(rawVal).toLowerCase().trim() : '';
    const target = cond.value !== undefined && cond.value !== null ? String(cond.value).toLowerCase().trim() : '';

    // Special handling for employee search: match either employeeId OR fullName
    if (cond.field === 'employeeId' || cond.field === 'fullName') {
      const empCode = row['employeeId'] ? String(row['employeeId']).toLowerCase().trim() : '';
      const empName = row['fullName'] ? String(row['fullName']).toLowerCase().trim() : '';
      if (!target) return true;
      if (empCode === target || empName === target) return true;
      if (empCode.includes(target) || empName.includes(target)) return true;
      const parts = target.split(/\s+/).filter(Boolean);
      if (parts.length > 1 && parts.every((p) => empName.includes(p) || empCode.includes(p))) {
        return true;
      }
      return false;
    }

    // Special handling for department: match multi-values or case-insensitive target
    if (cond.field.toLowerCase().includes('department')) {
      const deptName = row['departmentName'] ? String(row['departmentName']).toLowerCase().trim() : '';
      const targets = this.extractFilterTargets(cond.value);
      if (targets.length === 0) return true;
      if (cond.operator === 'NOT_IN' || cond.operator === 'NOT_EQUALS') {
        return !targets.includes(deptName);
      }
      return targets.includes(deptName) || targets.some((t) => t === deptName || (t.length > 2 && deptName.includes(t)));
    }

    // Special handling for company: match companyName OR companyCode (e.g. CPI, NEX, GPI)
    if (cond.field === 'companyName' || cond.field === 'companyCode' || cond.field.toLowerCase().includes('company')) {
      const compName = row['companyName'] ? String(row['companyName']).toLowerCase().trim() : '';
      const compCode = row['companyCode'] ? String(row['companyCode']).toLowerCase().trim() : '';
      const targets = this.extractFilterTargets(cond.value);
      if (targets.length === 0) return true;
      if (cond.operator === 'NOT_IN' || cond.operator === 'NOT_EQUALS') {
        return !targets.includes(compCode) && !targets.includes(compName);
      }
      return (
        targets.includes(compCode) ||
        targets.includes(compName) ||
        targets.some((t) => t === compCode || t === compName || (t.length > 2 && compName.includes(t)) || compCode.includes(t))
      );
    }

    switch (cond.operator) {
      case 'IN' as any: {
        const targets = this.extractFilterTargets(cond.value);
        if (targets.length === 0) return true;
        return targets.includes(val) || targets.some((t) => t === val || (t.length > 2 && val.includes(t)));
      }
      case 'NOT_IN' as any: {
        const targets = this.extractFilterTargets(cond.value);
        if (targets.length === 0) return true;
        return !targets.includes(val);
      }
      case 'EQUALS': {
        if (Array.isArray(cond.value)) {
          const targets = this.extractFilterTargets(cond.value);
          return targets.length === 0 || targets.includes(val);
        }
        if (val === target) return true;
        // Check if multiple values separated by commas, semicolons or pipes
        if (target.includes(',') || target.includes(';') || target.includes('|')) {
          const targets = this.extractFilterTargets(target);
          return targets.includes(val);
        }
        // If user typed e.g. "Accounts & Finance & Human resource"
        if (target.includes(' & ') && target.toLowerCase().includes(val) && val.length > 2) {
          return true;
        }
        return false;
      }
      case 'NOT_EQUALS': {
        if (Array.isArray(cond.value)) {
          const targets = this.extractFilterTargets(cond.value);
          return !targets.includes(val);
        }
        if (target.includes(',') || target.includes(';') || target.includes('|')) {
          const targets = this.extractFilterTargets(target);
          return !targets.includes(val);
        }
        return val !== target;
      }
      case 'CONTAINS': {
        if (Array.isArray(cond.value)) {
          const targets = this.extractFilterTargets(cond.value);
          return targets.some((t) => val.includes(t));
        }
        if (val.includes(target)) return true;
        if (target.includes(',') || target.includes(';') || target.includes('|')) {
          const targets = this.extractFilterTargets(target);
          return targets.some((t) => val.includes(t));
        }
        if (target.includes(' & ') && target.toLowerCase().includes(val) && val.length > 2) {
          return true;
        }
        return false;
      }
      case 'NOT_CONTAINS':
        return !val.includes(target);
      case 'GREATER_THAN': {
        const numVal = parseFloat(String(rawVal));
        const numTarget = parseFloat(String(cond.value));
        return !isNaN(numVal) && !isNaN(numTarget) && numVal > numTarget;
      }
      case 'LESS_THAN': {
        const numVal = parseFloat(String(rawVal));
        const numTarget = parseFloat(String(cond.value));
        return !isNaN(numVal) && !isNaN(numTarget) && numVal < numTarget;
      }
      case 'BETWEEN': {
        if (!cond.value || !cond.value2) return true;
        const v = parseFloat(String(rawVal));
        const v1 = parseFloat(String(cond.value));
        const v2 = parseFloat(String(cond.value2));
        if (!isNaN(v) && !isNaN(v1) && !isNaN(v2)) {
          return v >= Math.min(v1, v2) && v <= Math.max(v1, v2);
        }
        // Date compare
        return String(rawVal) >= String(cond.value) && String(rawVal) <= String(cond.value2);
      }
      case 'BEFORE':
        return String(rawVal) < String(cond.value);
      case 'AFTER':
        return String(rawVal) > String(cond.value);
      case 'IS_EMPTY':
        return rawVal === null || rawVal === undefined || String(rawVal).trim() === '';
      case 'IS_NOT_EMPTY':
        return rawVal !== null && rawVal !== undefined && String(rawVal).trim() !== '';
      default:
        return true;
    }
  }

  /**
   * Extract SQL filter criteria for pushdown queries
   */
  private static extractSqlConditions(filters?: any) {
    let empSearch = '';
    let deptTargets: string[] = [];
    let companyTargets: string[] = [];

    if (filters) {
      if (filters.employeeId) {
        empSearch = String(filters.employeeId).trim();
      }
      if (filters.department) {
        const depts = this.extractFilterTargets(filters.department);
        if (depts.length > 0) deptTargets = depts;
      }
      if (filters.companyName || filters.companyCode) {
        const comps = this.extractFilterTargets(filters.companyName || filters.companyCode);
        if (comps.length > 0) companyTargets = comps;
      }

      if (filters.conditions && Array.isArray(filters.conditions)) {
        for (const cond of filters.conditions) {
          if ((cond.field === 'employeeId' || cond.field === 'fullName' || cond.field === 'candidateName') && cond.value) {
            const val = String(cond.value).trim();
            if (val) empSearch = val;
          }
          if (cond.field.toLowerCase().includes('department') && cond.value) {
            const depts = this.extractFilterTargets(cond.value);
            if (depts.length > 0) deptTargets = depts;
          }
          if ((cond.field.toLowerCase().includes('company') || cond.field === 'companyName' || cond.field === 'companyCode') && cond.value) {
            const comps = this.extractFilterTargets(cond.value);
            if (comps.length > 0) companyTargets = comps;
          }
        }
      }
    }

    return { empSearch, deptTargets, companyTargets };
  }

  private static buildEmployeeSqlCondition(empSearch: string) {
    if (!empSearch || !empSearch.trim()) return null;
    const term = `%${empSearch.trim()}%`;
    return or(ilike(employees.employeeId, term), ilike(employees.fullName, term));
  }

  private static buildDepartmentSqlCondition(deptTargets: string[]) {
    if (!deptTargets || deptTargets.length === 0) return null;
    return sql`LOWER(${departments.departmentName}) IN (${sql.join(
      deptTargets.map((d) => sql`${d.toLowerCase().trim()}`),
      sql`, `
    )})`;
  }

  private static buildCompanySqlCondition(companyTargets: string[]) {
    if (!companyTargets || companyTargets.length === 0) return null;
    return or(
      sql`LOWER(${companies.companyCode}) IN (${sql.join(
        companyTargets.map((c) => sql`${c.toLowerCase().trim()}`),
        sql`, `
      )})`,
      sql`LOWER(${companies.companyName}) IN (${sql.join(
        companyTargets.map((c) => sql`${c.toLowerCase().trim()}`),
        sql`, `
      )})`
    );
  }

  /**
   * 3. Authoritative Domain Dataset Queries (Drizzle ORM)
   */
  private static async queryEmployeeDataset(
    filters?: ReportPreviewRequest['filters'],
    context?: UserReportContext
  ): Promise<Record<string, any>[]> {
    const conditions = [];
    if (context?.dataScope === 'COMPANY' && context.companyId) {
      conditions.push(eq(employees.companyId, context.companyId));
    } else if (context?.dataScope === 'DEPARTMENT' && context.departmentId) {
      conditions.push(eq(employees.departmentId, context.departmentId));
    }

    const { empSearch, deptTargets, companyTargets } = this.extractSqlConditions(filters);
    const empCond = this.buildEmployeeSqlCondition(empSearch);
    if (empCond) conditions.push(empCond);
    const deptCond = this.buildDepartmentSqlCondition(deptTargets);
    if (deptCond) conditions.push(deptCond);
    const companyCond = this.buildCompanySqlCondition(companyTargets);
    if (companyCond) conditions.push(companyCond);

    const managers = alias(employees, 'rep_managers');
    const primaryBanks = alias(employeeBankAccounts, 'prim_banks');
    const currentAddrs = alias(employeeAddresses, 'curr_addrs');
    const permAddrs = alias(employeeAddresses, 'perm_addrs');
    const emergContacts = alias(employeeEmergencyContacts, 'emg_contacts');
    const cnicDocs = alias(employeeIdentityDocuments, 'cnic_identity');
    const eobiRecords = alias(employeeEobi, 'eobi_rec');
    const pessiRecords = alias(employeePessi, 'pessi_rec');

    const emps = await db
      .select({
        employee: employees,
        departmentName: departments.departmentName,
        designationName: designations.designationName,
        locationName: locations.locationName,
        companyName: companies.companyName,
        companyCode: companies.companyCode,
        sectionName: sections.sectionName,
        gradeName: grades.gradeName,
        shiftName: shifts.shiftName,
        positionTitle: jobPositions.positionTitle,
        costCentreName: costCentres.costCentreName,
        assignment: employeeAssignments,
        managerFullName: managers.fullName,
        managerEmployeeId: managers.employeeId,
        cnicNumber: cnicDocs.documentNumber,
        cnicVerificationStatus: cnicDocs.verificationStatus,
        ntn: employeeTaxInformation.ntn,
        eobiRegistrationNumber: eobiRecords.eobiRegistrationNumber,
        eobiStatus: eobiRecords.eobiStatus,
        pessiRegistrationNumber: pessiRecords.pessiRegistrationNumber,
        pessiStatus: pessiRecords.status,
        bankName: primaryBanks.bankName,
        accountTitle: primaryBanks.accountTitle,
        accountNumber: primaryBanks.accountNumber,
        iban: primaryBanks.iban,
        currentLine1: currentAddrs.addressLine1,
        currentCity: currentAddrs.city,
        currentProvince: currentAddrs.province,
        permLine1: permAddrs.addressLine1,
        permCity: permAddrs.city,
        permProvince: permAddrs.province,
        emergName: emergContacts.contactName,
        emergRel: emergContacts.relationship,
        emergMob: emergContacts.mobile,
        attMachineId: employeeAttendanceSettings.attendanceMachineId,
        webInAllowed: employeeAttendanceSettings.webInAllowed,
        webOutAllowed: employeeAttendanceSettings.webOutAllowed,
        mobileInAllowed: employeeAttendanceSettings.mobileInAllowed,
        mobileOutAllowed: employeeAttendanceSettings.mobileOutAllowed,
      })
      .from(employees)
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(designations, eq(employees.designationId, designations.id))
      .leftJoin(locations, eq(employees.locationId, locations.id))
      .leftJoin(companies, eq(employees.companyId, companies.id))
      .leftJoin(sections, eq(employees.sectionId, sections.id))
      .leftJoin(grades, eq(employees.gradeId, grades.id))
      .leftJoin(shifts, eq(employees.shiftId, shifts.id))
      .leftJoin(jobPositions, eq(employees.positionId, jobPositions.id))
      .leftJoin(costCentres, eq(employees.costCentreId, costCentres.id))
      .leftJoin(managers, eq(employees.reportingToEmployeeId, managers.id))
      .leftJoin(
        employeeAssignments,
        and(eq(employees.id, employeeAssignments.employeeId), eq(employeeAssignments.isCurrent, true))
      )
      .leftJoin(
        cnicDocs,
        and(
          eq(employees.id, cnicDocs.employeeId),
          eq(cnicDocs.documentType, 'CNIC')
        )
      )
      .leftJoin(employeeTaxInformation, eq(employees.id, employeeTaxInformation.employeeId))
      .leftJoin(eobiRecords, eq(employees.id, eobiRecords.employeeId))
      .leftJoin(pessiRecords, eq(employees.id, pessiRecords.employeeId))
      .leftJoin(
        primaryBanks,
        and(
          eq(employees.id, primaryBanks.employeeId),
          eq(primaryBanks.isPrimary, true)
        )
      )
      .leftJoin(
        currentAddrs,
        and(
          eq(employees.id, currentAddrs.employeeId),
          or(eq(currentAddrs.addressType, 'Current'), eq(currentAddrs.isCurrent, true))
        )
      )
      .leftJoin(
        permAddrs,
        and(
          eq(employees.id, permAddrs.employeeId),
          eq(permAddrs.addressType, 'Permanent')
        )
      )
      .leftJoin(
        emergContacts,
        and(
          eq(employees.id, emergContacts.employeeId),
          or(eq(emergContacts.isPrimary, true), eq(emergContacts.priority, 1))
        )
      )
      .leftJoin(employeeAttendanceSettings, eq(employees.id, employeeAttendanceSettings.employeeId))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .limit(empSearch ? 5000 : 10000);

    return emps.map(
      ({
        employee: e,
        departmentName,
        designationName,
        locationName,
        companyName,
        companyCode,
        sectionName,
        gradeName,
        shiftName,
        positionTitle,
        costCentreName,
        assignment: a,
        managerFullName,
        managerEmployeeId,
        cnicNumber,
        cnicVerificationStatus,
        ntn,
        eobiRegistrationNumber,
        eobiStatus,
        pessiRegistrationNumber,
        pessiStatus,
        bankName,
        accountTitle,
        accountNumber,
        iban,
        currentLine1,
        currentCity,
        currentProvince,
        permLine1,
        permCity,
        permProvince,
        emergName,
        emergRel,
        emergMob,
        attMachineId,
        webInAllowed,
        webOutAllowed,
        mobileInAllowed,
        mobileOutAllowed,
      }) => {
        // Format Current Address
        const curAddr = currentLine1
          ? `${currentLine1}${currentCity && currentCity !== 'Not Specified' ? `, ${currentCity}` : ''}${
              currentProvince ? `, ${currentProvince}` : ''
            }`
          : 'Not Recorded';

        // Format Permanent Address
        const permAddr = permLine1
          ? `${permLine1}${permCity && permCity !== 'Not Specified' ? `, ${permCity}` : ''}${
              permProvince ? `, ${permProvince}` : ''
            }`
          : 'Not Recorded';

        // Format Emergency Contact
        const emergStr = emergName
          ? `${emergName} (${emergRel || 'Next of Kin'}) - ${emergMob || 'N/A'}`
          : 'No emergency contact registered';

        // Format Reporting Manager
        const repMgr = managerFullName
          ? managerEmployeeId
            ? `${managerFullName} (${managerEmployeeId})`
            : managerFullName
          : 'Direct to Executive Board / CEO';

        // Format Salary Disbursement Method
        const paymentMethod =
          e.salaryPaymentMethod === 'CASH'
            ? 'Cash in Hand'
            : e.salaryPaymentMethod === 'CROSS_CHEQUE'
            ? 'Cross Cheque'
            : 'Bank Transfer';

        return {
          employeeId: e.employeeId,
          fullName: e.fullName || `${e.firstName} ${e.lastName}`.trim(),
          fatherName: e.fatherName || 'N/A',
          gender: e.gender || 'N/A',
          maritalStatus: e.maritalStatus || 'N/A',
          dateOfBirth: e.dateOfBirth || 'N/A',
          bloodGroup: e.bloodGroup || 'N/A',
          religion: e.religion || 'Islam',
          nationality: e.nationality || 'Pakistani',
          personalEmail: e.personalEmail || 'N/A',
          officialEmail: e.officialEmail || 'N/A',
          mobileNumber: e.mobileNumber || 'N/A',
          alternateMobileNumber: e.alternateMobileNumber || 'N/A',
          joiningDate: e.joiningDate,
          confirmationDate: e.confirmationDate || 'N/A',
          confirmationStatus: e.confirmationStatus || (e.employmentStatus === 'CONFIRMED' ? 'CONFIRMED' : 'PROBATION'),
          isOvertimeEligible: e.isOvertimeEligible ? 'Yes (Entitled)' : 'No (Excluded)',
          employmentStatus: e.employmentStatus,
          employmentType: (a as any)?.assignmentType || 'PERMANENT',
          companyCode: companyCode || 'CPI',
          companyName: companyName || 'Continental Plastic Industries (Pvt) Ltd.',
          locationName: locationName || 'Head Office',
          departmentName: departmentName || 'Operations',
          sectionName: sectionName || 'General',
          designationName: designationName || 'Staff',
          positionTitle: positionTitle || 'Unassigned',
          gradeName: gradeName || 'Standard',
          costCentreName: costCentreName || 'Corporate',
          shiftName: shiftName || 'General Shift',
          reportingManager: repMgr,
          cnic: cnicNumber || 'N/A',
          cnicVerificationStatus: cnicVerificationStatus || (cnicNumber ? 'Verified' : 'Unverified'),
          ntn: ntn || 'N/A',
          eobiNumber: eobiRegistrationNumber || 'N/A',
          eobiStatus: eobiStatus || (eobiRegistrationNumber ? 'Registered' : 'N/A'),
          pessiNumber: pessiRegistrationNumber || 'N/A',
          pessiStatus: pessiStatus || (pessiRegistrationNumber ? 'Active' : 'N/A'),
          salaryPaymentMethod: paymentMethod,
          bankName: bankName || 'N/A',
          bankAccountTitle: accountTitle || e.fullName || 'N/A',
          bankAccountNumber: accountNumber || 'N/A',
          iban: iban || 'N/A',
          currentAddress: curAddr,
          permanentAddress: permAddr,
          emergencyContact: emergStr,
          ...formatEmployeeAttendancePunchColumns({
            attendanceMachineId: attMachineId,
            webInAllowed,
            webOutAllowed,
            mobileInAllowed,
            mobileOutAllowed,
          }),
        };
      }
    );
  }

  private static async queryAttendanceDataset(
    dateRange?: { preset?: string; startDate?: string; endDate?: string },
    filters?: ReportPreviewRequest['filters'],
    context?: UserReportContext,
  ): Promise<Record<string, any>[]> {
    const conditions = [];

    // Date range filter
    const dates = this.resolveDateRange(dateRange);
    if (dates.start) conditions.push(sql`${dailyAttendance.attendanceDate} >= ${dates.start}`);
    if (dates.end) conditions.push(sql`${dailyAttendance.attendanceDate} <= ${dates.end}`);

    const { empSearch, deptTargets, companyTargets } = this.extractSqlConditions(filters);
    const empCond = this.buildEmployeeSqlCondition(empSearch);
    if (empCond) conditions.push(empCond);
    const deptCond = this.buildDepartmentSqlCondition(deptTargets);
    if (deptCond) conditions.push(deptCond);
    const companyCond = this.buildCompanySqlCondition(companyTargets);
    if (companyCond) conditions.push(companyCond);

    const atts = await db
      .select({
        att: dailyAttendance,
        employeeCode: employees.employeeId,
        fullName: employees.fullName,
        companyCode: companies.companyCode,
        companyName: companies.companyName,
        departmentName: departments.departmentName,
        shiftName: shifts.shiftName,
      })
      .from(dailyAttendance)
      .innerJoin(employees, eq(dailyAttendance.employeeId, employees.id))
      .leftJoin(companies, eq(employees.companyId, companies.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(shifts, eq(dailyAttendance.shiftId, shifts.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(dailyAttendance.attendanceDate))
      .limit(empSearch ? 5000 : 25000);

    return atts.map(({ att: a, employeeCode, fullName, companyCode, companyName, departmentName, shiftName }) => ({
      employeeId: employeeCode,
      fullName,
      companyCode: companyCode || 'CPI',
      companyName: companyName || 'Continental Plastic Industries (Pvt) Ltd.',
      departmentName: departmentName || 'Operations',
      attendanceDate: a.attendanceDate,
      shiftName: shiftName || 'Morning Shift',
      attendanceStatus: a.attendanceStatus,
      punchIn: a.punchIn || a.firstPunchIn || 'N/A',
      punchOut: a.punchOut || a.lastPunchOut || 'N/A',
      workedHours: parseFloat(a.workedHours || '8.00') || 8.0,
      overtimeMinutes: a.overtimeMinutes || 0,
      lateMinutes: a.lateMinutes || 0,
      earlyExitMinutes: (a as any).earlyDepartureMinutes || a.earlyExitMinutes || 0,
    }));
  }

  private static async queryLeaveDataset(
    dateRange?: { preset?: string; startDate?: string; endDate?: string },
    filters?: ReportPreviewRequest['filters'],
    context?: UserReportContext,
  ): Promise<Record<string, any>[]> {
    const conditions = [];
    const dates = this.resolveDateRange(dateRange);
    if (dates.start) conditions.push(sql`${leaveApplications.fromDate} >= ${dates.start}`);
    if (dates.end) conditions.push(sql`${leaveApplications.toDate} <= ${dates.end}`);

    const { empSearch, deptTargets, companyTargets } = this.extractSqlConditions(filters);
    const empCond = this.buildEmployeeSqlCondition(empSearch);
    if (empCond) conditions.push(empCond);
    const deptCond = this.buildDepartmentSqlCondition(deptTargets);
    if (deptCond) conditions.push(deptCond);
    const companyCond = this.buildCompanySqlCondition(companyTargets);
    if (companyCond) conditions.push(companyCond);

    const apps = await db
      .select({
        app: leaveApplications,
        employeeCode: employees.employeeId,
        fullName: employees.fullName,
        companyCode: companies.companyCode,
        companyName: companies.companyName,
        departmentName: departments.departmentName,
        leaveTypeName: leaveTypes.leaveName,
      })
      .from(leaveApplications)
      .innerJoin(employees, eq(leaveApplications.employeeId, employees.id))
      .leftJoin(companies, eq(employees.companyId, companies.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(leaveTypes, eq(leaveApplications.leaveTypeId, leaveTypes.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(leaveApplications.createdAt))
      .limit(empSearch ? 5000 : 15000);

    return apps.map(({ app: l, employeeCode, fullName, companyCode, companyName, departmentName, leaveTypeName }) => ({
      applicationNumber: l.applicationNumber,
      employeeId: employeeCode,
      fullName,
      companyCode: companyCode || 'CPI',
      companyName: companyName || 'Continental Plastic Industries (Pvt) Ltd.',
      departmentName: departmentName || 'Operations',
      leaveTypeName: leaveTypeName || 'Annual Leave',
      fromDate: l.fromDate,
      toDate: l.toDate,
      totalDays: l.totalCalendarDays || 1,
      approvalStatus: l.status,
      reason: l.reason || 'Personal matters',
    }));
  }

  private static async queryPayrollDataset(
    dateRange?: { preset?: string; startDate?: string; endDate?: string },
    filters?: ReportPreviewRequest['filters'],
    context?: UserReportContext,
  ): Promise<Record<string, any>[]> {
    const conditions = [];

    const { empSearch, deptTargets, companyTargets } = this.extractSqlConditions(filters);
    const empCond = this.buildEmployeeSqlCondition(empSearch);
    if (empCond) conditions.push(empCond);
    const deptCond = this.buildDepartmentSqlCondition(deptTargets);
    if (deptCond) conditions.push(deptCond);
    const companyCond = this.buildCompanySqlCondition(companyTargets);
    if (companyCond) conditions.push(companyCond);

    const results = await db
      .select({
        res: draftPayrollEmployeeResults,
        periodName: payrollPeriods.periodName,
        employeeCode: employees.employeeId,
        fullName: employees.fullName,
        departmentName: departments.departmentName,
        designationName: designations.designationName,
        companyName: companies.companyName,
        companyCode: companies.companyCode,
        cnicNumber: employeeIdentityDocuments.documentNumber,
        ntn: employeeTaxInformation.ntn,
        eobiNumber: employeeEobi.eobiRegistrationNumber,
        pessiNumber: employeePessi.pessiRegistrationNumber,
        bankName: employeeBankAccounts.bankName,
        accountNumber: employeeBankAccounts.accountNumber,
      })
      .from(draftPayrollEmployeeResults)
      .innerJoin(employees, eq(draftPayrollEmployeeResults.employeeId, employees.id))
      .leftJoin(payrollPeriods, eq(draftPayrollEmployeeResults.payrollPeriodId, payrollPeriods.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(designations, eq(employees.designationId, designations.id))
      .leftJoin(companies, eq(employees.companyId, companies.id))
      .leftJoin(
        employeeIdentityDocuments,
        and(
          eq(employees.id, employeeIdentityDocuments.employeeId),
          eq(employeeIdentityDocuments.documentType, 'CNIC')
        )
      )
      .leftJoin(employeeTaxInformation, eq(employees.id, employeeTaxInformation.employeeId))
      .leftJoin(employeeEobi, eq(employees.id, employeeEobi.employeeId))
      .leftJoin(employeePessi, eq(employees.id, employeePessi.employeeId))
      .leftJoin(
        employeeBankAccounts,
        and(
          eq(employees.id, employeeBankAccounts.employeeId),
          eq(employeeBankAccounts.isPrimary, true)
        )
      )
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .limit(empSearch ? 5000 : 15000);

    return results.map(
      ({
        res: p,
        periodName,
        employeeCode,
        fullName,
        departmentName,
        designationName,
        companyName,
        companyCode,
        cnicNumber,
        ntn,
        eobiNumber,
        pessiNumber,
        bankName,
        accountNumber,
      }) => {
        const basic = parseFloat(p.basicSalary || '0') || 0;
        const gross = parseFloat(p.grossSalary || '0') || 0;
        const taxable = parseFloat(p.finalTaxableIncome || p.taxableIncomeBeforeExemption || p.grossSalary || '0') || 0;
        const tax = parseFloat(p.taxDeduction || '0') || 0;
        const eobiEmp = parseFloat(p.eobiDeduction || '0') || 0;
        const eobiEmplr = parseFloat(p.eobiEmployerAmount || '0') || 0;
        const pessiEmp = parseFloat(p.pessiDeduction || '0') || 0;
        const pessiEmplr = parseFloat(p.pessiEmployerAmount || '0') || 0;
        const loanDed = parseFloat(p.loanDeduction || '0') || 0;
        const ot = parseFloat(p.overtimeAmount || '0') || 0;
        const bonus = parseFloat(p.bonusAmount || '0') || 0;
        const arrears = parseFloat(p.arrearsAmount || '0') || 0;
        const attDed = parseFloat(p.attendanceDeduction || '0') || 0;
        const totalDed = parseFloat(p.totalDeductions || '0') || 0;
        const net = parseFloat(p.netSalary || '0') || 0;

        return {
          employeeId: employeeCode,
          fullName,
          cnic: cnicNumber || 'N/A',
          ntn: ntn || 'N/A',
          departmentName: departmentName || 'Production',
          designationName: designationName || 'Staff',
          companyCode: companyCode || 'CPI',
          companyName: companyName || 'Continental Plastic Industries (Pvt) Ltd.',
          periodName: periodName || 'Current Salary Month',
          basicSalary: basic,
          grossSalary: gross,
          taxableIncome: taxable,
          taxDeduction: tax,
          eobiNumber: eobiNumber || 'N/A',
          eobiDeduction: eobiEmp,
          eobiEmployerAmount: eobiEmplr,
          totalEobiContribution: eobiEmp + eobiEmplr,
          pessiNumber: pessiNumber || 'N/A',
          pessiDeduction: pessiEmp,
          pessiEmployerAmount: pessiEmplr,
          loanDeduction: loanDed,
          overtimeAmount: ot,
          bonusAmount: bonus,
          arrearsAmount: arrears,
          allowancesTotal: parseFloat(p.allowancesTotal || '0') || 0,
          attendanceDeduction: attDed,
          totalDeductions: totalDed,
          netSalary: net,
          paymentMode: (p as any).paymentMode || 'BANK',
          bankName: bankName || 'N/A',
          accountNumber: accountNumber || 'N/A',
        };
      }
    );
  }

  private static async queryLoanDataset(
    filters?: ReportPreviewRequest['filters'],
    context?: UserReportContext
  ): Promise<Record<string, any>[]> {
    const conditions = [];

    const { empSearch, deptTargets, companyTargets } = this.extractSqlConditions(filters);
    const empCond = this.buildEmployeeSqlCondition(empSearch);
    if (empCond) conditions.push(empCond);
    const deptCond = this.buildDepartmentSqlCondition(deptTargets);
    if (deptCond) conditions.push(deptCond);
    const companyCond = this.buildCompanySqlCondition(companyTargets);
    if (companyCond) conditions.push(companyCond);

    const loans = await db
      .select({
        loan: employeeLoans,
        employeeCode: employees.employeeId,
        fullName: employees.fullName,
        companyCode: companies.companyCode,
        companyName: companies.companyName,
        departmentName: departments.departmentName,
        loanTypeName: loanTypes.typeName,
        cnicNumber: employeeIdentityDocuments.documentNumber,
      })
      .from(employeeLoans)
      .innerJoin(employees, eq(employeeLoans.employeeId, employees.id))
      .leftJoin(companies, eq(employees.companyId, companies.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(loanTypes, eq(employeeLoans.loanTypeId, loanTypes.id))
      .leftJoin(
        employeeIdentityDocuments,
        and(
          eq(employees.id, employeeIdentityDocuments.employeeId),
          eq(employeeIdentityDocuments.documentType, 'CNIC')
        )
      )
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .limit(empSearch ? 2000 : 10000);

    return loans.map(({ loan: l, employeeCode, fullName, companyCode, companyName, departmentName, loanTypeName, cnicNumber }) => ({
      employeeId: employeeCode,
      fullName,
      cnic: cnicNumber || 'N/A',
      companyCode: companyCode || 'CPI',
      companyName: companyName || 'Continental Plastic Industries (Pvt) Ltd.',
      departmentName: departmentName || 'Operations',
      loanNumber: l.loanNumber || 'N/A',
      loanType: loanTypeName || 'Personal Advance',
      requestedAmount: parseFloat(l.totalPrincipal || l.approvedAmount || '0') || 0,
      approvedAmount: parseFloat(l.approvedAmount || l.disbursedAmount || '0') || 0,
      installmentAmount: parseFloat(l.installmentAmount || '0') || 0,
      totalRecovered: parseFloat(l.totalRecovered || '0') || 0,
      outstandingBalance: parseFloat(l.outstandingBalance || l.remainingPrincipal || '0') || 0,
      repaymentPeriodMonths: l.tenureMonths || l.totalInstallments || 12,
      remainingInstallments: l.remainingInstallments || 0,
      disbursementDate: l.disbursementDate || 'N/A',
      status: l.loanStatus || 'ACTIVE',
    }));
  }

  private static async queryTrainingDataset(
    filters?: ReportPreviewRequest['filters'],
    context?: UserReportContext
  ): Promise<Record<string, any>[]> {
    const conditions = [];

    const { empSearch, deptTargets, companyTargets } = this.extractSqlConditions(filters);
    const empCond = this.buildEmployeeSqlCondition(empSearch);
    if (empCond) conditions.push(empCond);
    const deptCond = this.buildDepartmentSqlCondition(deptTargets);
    if (deptCond) conditions.push(deptCond);
    const companyCond = this.buildCompanySqlCondition(companyTargets);
    if (companyCond) conditions.push(companyCond);

    const attempts = await db
      .select({
        att: trainingQuizAttempts,
        quizTitle: trainingQuizzes.title,
        quizCode: trainingQuizzes.quizCode,
        topic: trainingQuizzes.topic,
        employeeCode: employees.employeeId,
        candidateName: employees.fullName,
        companyCode: companies.companyCode,
        companyName: companies.companyName,
        departmentName: departments.departmentName,
      })
      .from(trainingQuizAttempts)
      .innerJoin(trainingQuizzes, eq(trainingQuizAttempts.quizId, trainingQuizzes.id))
      .innerJoin(employees, eq(trainingQuizAttempts.employeeId, employees.id))
      .leftJoin(companies, eq(employees.companyId, companies.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .limit(empSearch ? 2000 : 10000);

    return attempts.map(({ att: a, quizTitle, quizCode, topic, employeeCode, candidateName, companyCode, companyName, departmentName }) => ({
      quizCode,
      quizTitle,
      topic: topic || 'General Training',
      employeeId: employeeCode,
      fullName: candidateName,
      candidateName,
      companyCode: companyCode || 'CPI',
      companyName: companyName || 'Continental Plastic Industries (Pvt) Ltd.',
      departmentName: departmentName || 'Operations',
      attemptNumber: a.attemptNumber,
      durationSeconds: a.durationSeconds || 0,
      totalScoreObtained: parseFloat(a.totalScoreObtained || '0') || 0,
      percentageObtained: parseFloat(a.percentageObtained || '0') || 0,
      isPassed: a.isPassed ? 'PASSED' : 'FAILED',
      evaluationStatus: a.evaluationStatus,
    }));
  }

  private static async queryOrgDataset(context?: UserReportContext): Promise<Record<string, any>[]> {
    const depts = await db
      .select({
        dept: departments,
        companyName: companies.companyName,
        locationName: locations.locationName,
      })
      .from(departments)
      .leftJoin(companies, eq(departments.companyId, companies.id))
      .leftJoin(locations, eq(departments.locationId, locations.id));

    // Get headcount per department
    const hcCounts = await db
      .select({
        departmentId: employees.departmentId,
        count: sql<number>`count(*)`,
      })
      .from(employees)
      .groupBy(employees.departmentId);

    const countMap = new Map<string, number>();
    hcCounts.forEach((c) => {
      if (c.departmentId) countMap.set(c.departmentId, Number(c.count));
    });

    return depts.map(({ dept: d, companyName, locationName }) => ({
      departmentCode: d.departmentCode,
      departmentName: d.departmentName,
      companyName: companyName || 'Continental Plastic Industries (Pvt) Ltd.',
      locationName: locationName || 'Head Office',
      activeHeadcount: countMap.get(d.id) || 0,
    }));
  }

  private static formatIso(val: any): string {
    if (!val) return new Date().toISOString();
    if (val instanceof Date) return val.toISOString();
    return String(val);
  }

  private static formatIsoOrNull(val: any): string | null {
    if (!val) return null;
    if (val instanceof Date) return val.toISOString();
    return String(val);
  }

  /**
   * Date Range Helper
   */
  private static resolveDateRange(dateRange?: { preset?: string; startDate?: string; endDate?: string }): {
    start?: string;
    end?: string;
  } {
    if (!dateRange) return {};
    const now = new Date();
    const todayStr = now.toISOString().split('T')[0];

    if (dateRange.preset === 'TODAY') {
      return { start: todayStr, end: todayStr };
    }
    if (dateRange.preset === 'YESTERDAY') {
      const yest = new Date(now);
      yest.setDate(yest.getDate() - 1);
      const yStr = yest.toISOString().split('T')[0];
      return { start: yStr, end: yStr };
    }
    if (dateRange.preset === 'THIS_MONTH') {
      const start = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().split('T')[0];
      const end = new Date(now.getFullYear(), now.getMonth() + 1, 0).toISOString().split('T')[0];
      return { start, end };
    }
    if (dateRange.preset === 'LAST_MONTH') {
      const start = new Date(now.getFullYear(), now.getMonth() - 1, 1).toISOString().split('T')[0];
      const end = new Date(now.getFullYear(), now.getMonth(), 0).toISOString().split('T')[0];
      return { start, end };
    }
    if (dateRange.preset === 'CUSTOM' && (dateRange.startDate || dateRange.endDate)) {
      return { start: dateRange.startDate, end: dateRange.endDate };
    }
    return {};
  }

  /**
   * 4. Saved Reports Management (CRUD)
   */
  public static async listSavedReports(context: UserReportContext): Promise<SavedReportConfig[]> {
    const list = await db
      .select({
        rep: reportingSavedReports,
        creatorFirstName: users.firstName,
        creatorLastName: users.lastName,
      })
      .from(reportingSavedReports)
      .leftJoin(users, eq(reportingSavedReports.createdBy, users.id))
      .orderBy(desc(reportingSavedReports.createdAt));

    return Promise.all(
      list.map(async ({ rep: r, creatorFirstName, creatorLastName }) => {
        const isOwner = r.createdBy === context.userId;
        const createdByName = creatorFirstName ? `${creatorFirstName} ${creatorLastName || ''}`.trim() : 'System Admin';

        let selectedColumns = (r.selectedColumns as string[]) || [];
        let columnAliases = (r.columnAliases as Record<string, string>) || {};
        let columnOrder = (r.columnOrder as string[]) || [];

        if (isEmployeeDetailReportTarget(r.reportName, r.dataset)) {
          const upgraded = appendEmployeeAttendanceReportColumns({
            selectedColumns,
            columnOrder,
            columnAliases,
          });
          if (upgraded.changed) {
            selectedColumns = upgraded.selectedColumns;
            columnAliases = upgraded.columnAliases;
            columnOrder = upgraded.columnOrder;
            try {
              await db
                .update(reportingSavedReports)
                .set({
                  selectedColumns,
                  columnAliases,
                  columnOrder,
                  updatedAt: new Date(),
                })
                .where(eq(reportingSavedReports.id, r.id));
            } catch {
              // Ignore persistence error when running without DB
            }
          }
        }

        return {
          id: r.id,
          companyId: r.companyId,
          reportName: r.reportName,
          description: r.description,
          category: r.category,
          dataset: r.dataset,
          selectedColumns,
          columnAliases,
          columnOrder,
          filters: r.filters || {},
          dateRangeConfig: r.dateRangeConfig || {},
          groupBy: r.groupBy,
          sortBy: r.sortBy,
          sortDirection: (r.sortDirection as any) || 'ASC',
          summaryCalculations: r.summaryCalculations || [],
          isShared: r.isShared,
          sharingScope: (r.sharingScope as any) || 'PRIVATE',
          sharedRoles: (r.sharedRoles as string[]) || [],
          lastRunAt: this.formatIsoOrNull(r.lastRunAt),
          runCount: r.runCount || 0,
          createdAt: this.formatIso(r.createdAt),
          updatedAt: this.formatIso(r.updatedAt),
          createdBy: r.createdBy,
          createdByName,
          isOwner,
        };
      })
    );
  }

  public static async createSavedReport(
    data: Partial<SavedReportConfig>,
    context: UserReportContext,
  ): Promise<SavedReportConfig> {
    if (!data.reportName || !data.dataset) {
      throw new Error('Report template name and dataset are required.');
    }

    const [created] = await db
      .insert(reportingSavedReports)
      .values({
        companyId: context.companyId || null,
        reportName: data.reportName,
        description: data.description || null,
        category: data.category || 'CUSTOM',
        dataset: data.dataset,
        selectedColumns: data.selectedColumns || ['employeeId', 'fullName', 'departmentName'],
        columnAliases: data.columnAliases || {},
        columnOrder: data.columnOrder || [],
        filters: (data.filters as any) || {},
        dateRangeConfig: data.dateRangeConfig || {},
        groupBy: data.groupBy || null,
        sortBy: data.sortBy || null,
        sortDirection: data.sortDirection || 'ASC',
        summaryCalculations: data.summaryCalculations || [],
        isShared: data.isShared !== undefined ? data.isShared : false,
        sharingScope: data.sharingScope || 'PRIVATE',
        sharedRoles: data.sharedRoles || [],
        createdBy: context.userId || null,
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      .returning();

    return {
      id: created.id,
      companyId: created.companyId,
      reportName: created.reportName,
      description: created.description,
      category: created.category,
      dataset: created.dataset,
      selectedColumns: (created.selectedColumns as string[]) || [],
      columnAliases: (created.columnAliases as Record<string, string>) || {},
      columnOrder: (created.columnOrder as string[]) || [],
      filters: created.filters || {},
      dateRangeConfig: created.dateRangeConfig || {},
      groupBy: created.groupBy,
      sortBy: created.sortBy,
      sortDirection: (created.sortDirection as any) || 'ASC',
      summaryCalculations: created.summaryCalculations || [],
      isShared: created.isShared,
      sharingScope: (created.sharingScope as any) || 'PRIVATE',
      sharedRoles: (created.sharedRoles as string[]) || [],
      lastRunAt: this.formatIsoOrNull(created.lastRunAt),
      runCount: created.runCount || 0,
      createdAt: this.formatIso(created.createdAt),
      updatedAt: this.formatIso(created.updatedAt),
      createdBy: created.createdBy,
      isOwner: true,
    };
  }

  public static async updateSavedReport(
    id: string,
    data: Partial<SavedReportConfig>,
    context: UserReportContext,
  ): Promise<SavedReportConfig> {
    const [existing] = await db.select().from(reportingSavedReports).where(eq(reportingSavedReports.id, id));
    if (!existing) throw new Error('Report template not found');

    if (!context.isSuperAdmin && existing.createdBy !== context.userId) {
      throw new Error('Unauthorized to modify another user’s saved report template.');
    }

    const [updated] = await db
      .update(reportingSavedReports)
      .set({
        reportName: data.reportName || existing.reportName,
        description: data.description !== undefined ? data.description : existing.description,
        category: data.category || existing.category,
        dataset: data.dataset || existing.dataset,
        selectedColumns: data.selectedColumns || existing.selectedColumns,
        columnAliases: data.columnAliases !== undefined ? data.columnAliases : existing.columnAliases,
        columnOrder: data.columnOrder !== undefined ? data.columnOrder : existing.columnOrder,
        filters: data.filters !== undefined ? (data.filters as any) : existing.filters,
        dateRangeConfig: data.dateRangeConfig !== undefined ? data.dateRangeConfig : existing.dateRangeConfig,
        groupBy: data.groupBy !== undefined ? data.groupBy : existing.groupBy,
        sortBy: data.sortBy !== undefined ? data.sortBy : existing.sortBy,
        sortDirection: data.sortDirection || existing.sortDirection,
        summaryCalculations: data.summaryCalculations !== undefined ? data.summaryCalculations : existing.summaryCalculations,
        isShared: data.isShared !== undefined ? data.isShared : existing.isShared,
        sharingScope: data.sharingScope || existing.sharingScope,
        sharedRoles: data.sharedRoles !== undefined ? data.sharedRoles : existing.sharedRoles,
        updatedAt: new Date(),
      })
      .where(eq(reportingSavedReports.id, id))
      .returning();

    return {
      id: updated.id,
      companyId: updated.companyId,
      reportName: updated.reportName,
      description: updated.description,
      category: updated.category,
      dataset: updated.dataset,
      selectedColumns: (updated.selectedColumns as string[]) || [],
      columnAliases: (updated.columnAliases as Record<string, string>) || {},
      columnOrder: (updated.columnOrder as string[]) || [],
      filters: updated.filters || {},
      dateRangeConfig: updated.dateRangeConfig || {},
      groupBy: updated.groupBy,
      sortBy: updated.sortBy,
      sortDirection: (updated.sortDirection as any) || 'ASC',
      summaryCalculations: updated.summaryCalculations || [],
      isShared: updated.isShared,
      sharingScope: (updated.sharingScope as any) || 'PRIVATE',
      sharedRoles: (updated.sharedRoles as string[]) || [],
      lastRunAt: this.formatIsoOrNull(updated.lastRunAt),
      runCount: updated.runCount || 0,
      createdAt: this.formatIso(updated.createdAt),
      updatedAt: this.formatIso(updated.updatedAt),
      createdBy: updated.createdBy,
      isOwner: updated.createdBy === context.userId,
    };
  }

  public static async duplicateSavedReport(id: string, context: UserReportContext): Promise<SavedReportConfig> {
    const [existing] = await db.select().from(reportingSavedReports).where(eq(reportingSavedReports.id, id));
    if (!existing) throw new Error('Report template not found');

    const newTitle = `Copy of ${existing.reportName}`;
    const [cloned] = await db
      .insert(reportingSavedReports)
      .values({
        companyId: context.companyId || existing.companyId,
        reportName: newTitle,
        description: existing.description,
        category: existing.category,
        dataset: existing.dataset,
        selectedColumns: existing.selectedColumns,
        columnAliases: existing.columnAliases,
        columnOrder: existing.columnOrder,
        filters: existing.filters,
        dateRangeConfig: existing.dateRangeConfig,
        groupBy: existing.groupBy,
        sortBy: existing.sortBy,
        sortDirection: existing.sortDirection,
        summaryCalculations: existing.summaryCalculations,
        isShared: false,
        sharingScope: 'PRIVATE',
        sharedRoles: [],
        createdBy: context.userId || null,
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      .returning();

    return {
      id: cloned.id,
      companyId: cloned.companyId,
      reportName: cloned.reportName,
      description: cloned.description,
      category: cloned.category,
      dataset: cloned.dataset,
      selectedColumns: (cloned.selectedColumns as string[]) || [],
      columnAliases: (cloned.columnAliases as Record<string, string>) || {},
      columnOrder: (cloned.columnOrder as string[]) || [],
      filters: cloned.filters || {},
      dateRangeConfig: cloned.dateRangeConfig || {},
      groupBy: cloned.groupBy,
      sortBy: cloned.sortBy,
      sortDirection: (cloned.sortDirection as any) || 'ASC',
      summaryCalculations: cloned.summaryCalculations || [],
      isShared: cloned.isShared,
      sharingScope: 'PRIVATE',
      sharedRoles: [],
      lastRunAt: null,
      runCount: 0,
      createdAt: this.formatIso(cloned.createdAt),
      updatedAt: this.formatIso(cloned.updatedAt),
      createdBy: cloned.createdBy,
      isOwner: true,
    };
  }

  public static async deleteSavedReport(id: string, context: UserReportContext): Promise<boolean> {
    const [existing] = await db.select().from(reportingSavedReports).where(eq(reportingSavedReports.id, id));
    if (!existing) throw new Error('Report template not found');

    if (!context.isSuperAdmin && existing.createdBy !== context.userId) {
      throw new Error('Unauthorized to delete another user’s saved report template.');
    }

    await db.delete(reportingSavedReports).where(eq(reportingSavedReports.id, id));
    return true;
  }

  public static async recordExecution(
    reportTitle: string,
    category: string,
    format: string,
    recordCount: number,
    durationMs: number,
    generatedBy: string,
    filtersApplied?: any,
  ): Promise<void> {
    await db.insert(reportingExecutionHistory).values({
      reportTitle,
      category,
      format,
      recordCount,
      executionDurationMs: durationMs,
      generatedBy,
      filtersApplied: filtersApplied || {},
      status: 'COMPLETED',
      createdAt: new Date(),
    });
  }

  /**
   * 5. Excel (.xlsx) Export Engine
   */
  public static async exportReportToExcel(req: ReportPreviewRequest, context?: UserReportContext): Promise<Buffer> {
    const preview = await this.executeReportQuery({ ...req, page: 1, pageSize: 5000 }, context);

    // Build worksheet data
    const headers = preview.columns.map((c) => c.label);
    const dataRows = preview.rows.map((row) => preview.columns.map((col) => row[col.key]));

    const wsData: any[][] = [headers, ...dataRows];

    // Append summary totals row if available
    if (preview.summaryTotals && Object.keys(preview.summaryTotals).length > 0) {
      const totalsRow: any[] = preview.columns.map((col, idx) => {
        if (idx === 0) return 'TOTAL / SUMMARY';
        const calcKey = Object.keys(preview.summaryTotals!).find((k) => k.startsWith(col.key));
        if (calcKey) {
          const item = preview.summaryTotals![calcKey];
          return `${item.type}: ${item.value}`;
        }
        return '';
      });
      wsData.push(totalsRow);
    }

    const ws = XLSX.utils.aoa_to_sheet(wsData);

    // Dynamic column width autofitting
    const colWidths = preview.columns.map((col) => {
      if (col.key === 'srNo') return { wch: 8 };
      if (col.key.toLowerCase().includes('company')) return { wch: 34 };
      if (col.key.toLowerCase().includes('name')) return { wch: 24 };
      if (col.key.toLowerCase().includes('email')) return { wch: 28 };
      if (col.key.toLowerCase().includes('cnic')) return { wch: 18 };
      if (col.key.toLowerCase().includes('eobi') || col.key.toLowerCase().includes('pessi')) return { wch: 20 };
      if (col.key.toLowerCase().includes('tax') || col.key.toLowerCase().includes('salary')) return { wch: 18 };
      if (col.key.toLowerCase().includes('period')) return { wch: 16 };
      if (col.key.toLowerCase().includes('loan')) return { wch: 22 };
      return { wch: Math.max(col.label.length + 3, 14) };
    });
    ws['!cols'] = colWidths;

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Report Data');

    // Metadata sheet
    const metaData = [
      ['Report Metadata', ''],
      ['Dataset', preview.dataset.toUpperCase()],
      ['Total Records Returned', preview.totalRecords],
      ['Date Generated', new Date().toISOString()],
      ['Generated By', context?.username || 'HR Reporting Engine'],
    ];
    const wsMeta = XLSX.utils.aoa_to_sheet(metaData);
    XLSX.utils.book_append_sheet(wb, wsMeta, 'Metadata');

    return await XLSX.writeBuffer(wb);
  }
}
