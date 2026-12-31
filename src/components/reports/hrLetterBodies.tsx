import React from 'react';
import { numberToWordsPKR } from '../../utils/pdfExport';
import {
  calculateServiceDuration,
  formatCurrencyAmount,
  formatLetterDate,
  formatShortLetterDate,
  getAppointmentStandardClauses,
  getConfirmationStandardClauses,
  getTransferStandardClauses,
  resolveConfirmationSalaryRevision,
  resolvePronouns,
  type HrLetterDef,
} from '../../utils/hrLetterReports';

export interface CompanyInfo {
  id: string;
  companyCode: string;
  companyName: string;
  legalName: string;
  ntn?: string | null;
  address: string;
  city: string;
  province: string;
  country: string;
  phone?: string | null;
  email?: string | null;
}

export interface LetterBankInfo {
  bankName: string;
  branchName: string;
  accountTitle: string;
  accountNumber: string;
  iban: string;
  paymentMethod: string;
}

export interface LetterEmployeeRecord {
  refNo: string;
  employee: {
    id: string;
    empId: string;
    fullName: string;
    fatherName: string;
    gender: string;
    dateOfBirth: string | null;
    joiningDate: string | null;
    confirmationDate: string | null;
    lastWorkingDate: string | null;
    confirmationStatus: string;
    employmentStatus: string;
    salaryPaymentMethod: string;
    departmentName: string;
    sectionName: string;
    designationName: string;
    locationName: string;
    locationCity: string;
    gradeName: string;
    employmentTypeName: string;
    categoryName: string;
    reportingManagerName: string;
    mobileNumber: string;
    officialEmail: string;
    cnic: string;
    ntn: string;
    taxStatus: string;
    address: string;
    bank: LetterBankInfo | null;
  };
  compensation: {
    basicSalary: number;
    grossSalary: number;
    currency: string;
    paymentMethod: string;
    effectiveFrom: string | null;
    components: {
      componentName: string;
      componentCode: string;
      componentType: string;
      amount: number;
    }[];
  } | null;
  latestPayroll: {
    salaryMonth: string;
    periodName: string;
    basicSalary: number;
    allowancesTotal: number;
    grossSalary: number;
    overtimeAmount: number;
    bonusAmount: number;
    arrearsAmount: number;
    totalEarnings: number;
    taxDeduction: number;
    eobiDeduction: number;
    pessiDeduction: number;
    loanDeduction: number;
    attendanceDeduction: number;
    lwpDeduction: number;
    otherDeductions: number;
    totalDeductions: number;
    netSalary: number;
  } | null;
  recentPayrollMonths: {
    salaryMonth: string;
    grossSalary: number;
    totalDeductions: number;
    taxDeduction: number;
    netSalary: number;
  }[];
  assignments: {
    id: string;
    effectiveFrom: string | null;
    effectiveTo: string | null;
    isCurrent: boolean;
    reason: string;
    locationName: string;
    departmentName: string;
    sectionName: string;
    designationName: string;
    gradeName: string;
  }[];
  promotions: MovementRecord[];
  transfers: MovementRecord[];
  increments: IncrementRecord[];
}

export interface MovementRecord {
  id: string;
  requestNumber: string;
  movementType: string;
  effectiveDate: string | null;
  reason: string;
  justification: string | null;
  status: string;
  isTemporary: boolean;
  temporaryEndDate: string | null;
  previous: {
    locationName: string;
    departmentName: string;
    sectionName: string;
    designationName: string;
    gradeName: string;
    managerName: string;
    basicSalary: number;
    grossSalary: number;
  };
  proposed: {
    locationName: string;
    departmentName: string;
    sectionName: string;
    designationName: string;
    gradeName: string;
    managerName: string;
    basicSalary: number;
    grossSalary: number;
  };
}

export interface IncrementRecord {
  id: string;
  source: 'INCREMENT' | 'REVISION';
  refNo: string;
  effectiveDate: string | null;
  previousSalary: number;
  incrementAmount: number;
  incrementPercentage: number;
  revisedSalary: number;
  previousBasic?: number;
  newBasic?: number;
  reason: string;
  status: string;
  remarks: string | null;
}

export interface LetterRenderOptions {
  refNo: string;
  issueDate: string;
  addressee: string;
  purpose: string;
  signatoryName: string;
  signatoryTitle: string;
  customRemarks: string;
  effectiveDateOverride: string;
  probationMonths: number;
  noticePeriodDays: number;
  showIds: boolean;
  showSalary: boolean;
  showBank: boolean;
  showHistory: boolean;
  showTerms: boolean;
  showSignatures: boolean;
  selectedEventId: string;
  confirmationPreviousSalary?: string;
  confirmationRevisedSalary?: string;
}

function formatPaymentMethod(method?: string | null): string {
  const m = String(method || '').toUpperCase();
  if (m === 'ONLINE_TRANSFER' || m === 'BANK' || m === 'BANK_TRANSFER') return 'Bank Transfer';
  if (m === 'CROSS_CHEQUE' || m === 'CHEQUE') return 'Cross Cheque';
  if (m === 'CASH') return 'Cash';
  if (m === 'SPLIT') return 'Bank Transfer / Cash';
  return method || 'Bank Transfer';
}

const SalaryBreakdownTable: React.FC<{
  record: LetterEmployeeRecord;
  title?: string;
}> = ({ record, title = 'Current Monthly Compensation Breakdown' }) => {
  const comp = record.compensation;
  const pay = record.latestPayroll;
  const currency = comp?.currency || 'PKR';

  const earnings = (comp?.components || []).filter((c) => c.componentType === 'EARNING');
  const deductions = (comp?.components || []).filter((c) => c.componentType === 'DEDUCTION');

  const basicAmount = comp?.basicSalary || pay?.basicSalary || 0;
  const grossAmount = comp?.grossSalary || pay?.grossSalary || basicAmount;
  const allowancesFallback = Math.max(0, grossAmount - basicAmount);
  const totalDed = pay?.totalDeductions ?? deductions.reduce((s, d) => s + d.amount, 0);
  const netPay = pay?.netSalary ?? Math.max(0, grossAmount - totalDed);

  return (
    <div className="pdf-avoid-break space-y-1.5">
      <div className="pdf-heading text-[10.5px] font-bold uppercase tracking-wider text-slate-700">
        {title}
        {pay?.salaryMonth ? ` (Latest Payroll: ${pay.salaryMonth})` : ''}
      </div>
      <table className="w-full border-collapse border border-slate-700 text-[11px]">
        <thead>
          <tr className="bg-slate-900 text-white text-[10px] uppercase tracking-wide">
            <th className="border border-slate-700 px-3 py-1.5 text-left">Particulars / Component</th>
            <th className="border border-slate-700 px-3 py-1.5 text-left w-28">Type</th>
            <th className="border border-slate-700 px-3 py-1.5 text-right w-40">Amount ({currency})</th>
          </tr>
        </thead>
        <tbody>
          {earnings.length > 0 ? (
            earnings.map((item, idx) => (
              <tr key={`e-${idx}`} className={idx % 2 === 1 ? 'bg-slate-50' : 'bg-white'}>
                <td className="border border-slate-400 px-3 py-1.5">{item.componentName}</td>
                <td className="border border-slate-400 px-3 py-1.5 text-slate-600">Earning</td>
                <td className="border border-slate-400 px-3 py-1.5 text-right font-mono tabular-nums">
                  {item.amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </td>
              </tr>
            ))
          ) : (
            <>
              <tr className="bg-white">
                <td className="border border-slate-400 px-3 py-1.5">Basic Salary</td>
                <td className="border border-slate-400 px-3 py-1.5 text-slate-600">Earning</td>
                <td className="border border-slate-400 px-3 py-1.5 text-right font-mono tabular-nums">
                  {basicAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </td>
              </tr>
              {allowancesFallback > 0 && (
                <tr className="bg-slate-50">
                  <td className="border border-slate-400 px-3 py-1.5">Allowances (House Rent / Medical / Conveyance / Other)</td>
                  <td className="border border-slate-400 px-3 py-1.5 text-slate-600">Earning</td>
                  <td className="border border-slate-400 px-3 py-1.5 text-right font-mono tabular-nums">
                    {allowancesFallback.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>
                </tr>
              )}
            </>
          )}
          <tr className="bg-slate-100 font-bold">
            <td colSpan={2} className="border border-slate-700 px-3 py-1.5">Gross Monthly Salary</td>
            <td className="border border-slate-700 px-3 py-1.5 text-right font-mono tabular-nums">
              {grossAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </td>
          </tr>
          {pay ? (
            <>
              {pay.taxDeduction > 0 && (
                <tr>
                  <td className="border border-slate-400 px-3 py-1">Income Tax Withholding</td>
                  <td className="border border-slate-400 px-3 py-1 text-slate-600">Deduction</td>
                  <td className="border border-slate-400 px-3 py-1 text-right font-mono tabular-nums">
                    {pay.taxDeduction.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>
                </tr>
              )}
              {(pay.eobiDeduction + pay.pessiDeduction) > 0 && (
                <tr className="bg-slate-50">
                  <td className="border border-slate-400 px-3 py-1">EOBI / PESSI (Employee Share)</td>
                  <td className="border border-slate-400 px-3 py-1 text-slate-600">Deduction</td>
                  <td className="border border-slate-400 px-3 py-1 text-right font-mono tabular-nums">
                    {(pay.eobiDeduction + pay.pessiDeduction).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>
                </tr>
              )}
              {pay.loanDeduction > 0 && (
                <tr>
                  <td className="border border-slate-400 px-3 py-1">Loan / Advance Recovery</td>
                  <td className="border border-slate-400 px-3 py-1 text-slate-600">Deduction</td>
                  <td className="border border-slate-400 px-3 py-1 text-right font-mono tabular-nums">
                    {pay.loanDeduction.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>
                </tr>
              )}
              {(pay.attendanceDeduction + pay.lwpDeduction + pay.otherDeductions) > 0 && (
                <tr className="bg-slate-50">
                  <td className="border border-slate-400 px-3 py-1">Attendance / LWP / Other Deductions</td>
                  <td className="border border-slate-400 px-3 py-1 text-slate-600">Deduction</td>
                  <td className="border border-slate-400 px-3 py-1 text-right font-mono tabular-nums">
                    {(pay.attendanceDeduction + pay.lwpDeduction + pay.otherDeductions).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>
                </tr>
              )}
            </>
          ) : (
            deductions.map((item, idx) => (
              <tr key={`d-${idx}`} className={idx % 2 === 1 ? 'bg-slate-50' : 'bg-white'}>
                <td className="border border-slate-400 px-3 py-1">{item.componentName}</td>
                <td className="border border-slate-400 px-3 py-1 text-slate-600">Deduction</td>
                <td className="border border-slate-400 px-3 py-1 text-right font-mono tabular-nums">
                  {item.amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </td>
              </tr>
            ))
          )}
          <tr className="bg-slate-200 font-extrabold text-slate-900">
            <td colSpan={2} className="border border-slate-900 px-3 py-2">Net Monthly Salary Payable</td>
            <td className="border border-slate-900 px-3 py-2 text-right font-mono tabular-nums">
              {netPay.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </td>
          </tr>
        </tbody>
      </table>
      <p className="text-[10.5px] text-slate-700 italic pt-0.5">
        In words: <strong>{numberToWordsPKR(netPay)}</strong>
      </p>
    </div>
  );
};

const EmployeeParticularsGrid: React.FC<{
  record: LetterEmployeeRecord;
  showIds: boolean;
  includeTenure?: boolean;
  issueDate: string;
}> = ({ record, showIds, includeTenure = false, issueDate }) => {
  const { employee } = record;
  const endRef = employee.lastWorkingDate || issueDate;
  const tenure = calculateServiceDuration(employee.joiningDate, endRef);

  return (
    <div className="pdf-avoid-break grid grid-cols-2 sm:grid-cols-3 gap-x-5 gap-y-2.5 border border-slate-400 rounded-sm p-3.5 bg-slate-50/70 text-[11px]">
      <div>
        <span className="text-[9.5px] uppercase font-semibold text-slate-500 block">Employee ID</span>
        <span className="font-mono font-bold text-slate-900">{employee.empId}</span>
      </div>
      <div>
        <span className="text-[9.5px] uppercase font-semibold text-slate-500 block">Full Name</span>
        <span className="font-bold text-slate-900">{employee.fullName}</span>
      </div>
      <div>
        <span className="text-[9.5px] uppercase font-semibold text-slate-500 block">Designation</span>
        <span className="font-semibold text-slate-900">{employee.designationName}</span>
      </div>
      <div>
        <span className="text-[9.5px] uppercase font-semibold text-slate-500 block">Department</span>
        <span className="font-semibold text-slate-900">{employee.departmentName}</span>
      </div>
      <div>
        <span className="text-[9.5px] uppercase font-semibold text-slate-500 block">Location / Plant</span>
        <span className="font-semibold text-slate-900">{employee.locationName}</span>
      </div>
      <div>
        <span className="text-[9.5px] uppercase font-semibold text-slate-500 block">Date of Joining</span>
        <span className="font-mono font-semibold text-slate-900">{formatShortLetterDate(employee.joiningDate)}</span>
      </div>
      {includeTenure && (
        <div>
          <span className="text-[9.5px] uppercase font-semibold text-slate-500 block">Total Tenure</span>
          <span className="font-semibold text-slate-900">{tenure.label}</span>
        </div>
      )}
      <div>
        <span className="text-[9.5px] uppercase font-semibold text-slate-500 block">Employment Status</span>
        <span className="font-semibold text-slate-900">{employee.employmentStatus.replace(/_/g, ' ')}</span>
      </div>
      {showIds && (
        <>
          <div>
            <span className="text-[9.5px] uppercase font-semibold text-slate-500 block">CNIC Number</span>
            <span className="font-mono font-semibold text-slate-900">{employee.cnic || '—'}</span>
          </div>
          {employee.ntn && (
            <div>
              <span className="text-[9.5px] uppercase font-semibold text-slate-500 block">NTN / Tax Status</span>
              <span className="font-mono font-semibold text-slate-900">
                {employee.ntn}{employee.taxStatus ? ` (${employee.taxStatus})` : ''}
              </span>
            </div>
          )}
        </>
      )}
    </div>
  );
};

const BankAccountBlock: React.FC<{ record: LetterEmployeeRecord }> = ({ record }) => {
  const { bank, salaryPaymentMethod } = record.employee;
  return (
    <div className="pdf-avoid-break border border-slate-400 rounded-sm p-3 bg-white text-[11px] space-y-1.5">
      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-700">
        Salary Disbursement &amp; Bank Details
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-5 gap-y-1.5">
        <div>
          <span className="text-[9.5px] uppercase text-slate-500 block">Payment Mode</span>
          <span className="font-semibold">{formatPaymentMethod(bank?.paymentMethod || salaryPaymentMethod)}</span>
        </div>
        <div>
          <span className="text-[9.5px] uppercase text-slate-500 block">Bank Name</span>
          <span className="font-semibold">{bank?.bankName || '—'}</span>
        </div>
        <div>
          <span className="text-[9.5px] uppercase text-slate-500 block">Branch</span>
          <span className="font-semibold">{bank?.branchName || '—'}</span>
        </div>
        <div>
          <span className="text-[9.5px] uppercase text-slate-500 block">Account Title</span>
          <span className="font-semibold">{bank?.accountTitle || record.employee.fullName}</span>
        </div>
        <div>
          <span className="text-[9.5px] uppercase text-slate-500 block">Account Number</span>
          <span className="font-mono font-semibold">{bank?.accountNumber || '—'}</span>
        </div>
        {bank?.iban && (
          <div>
            <span className="text-[9.5px] uppercase text-slate-500 block">IBAN</span>
            <span className="font-mono font-semibold">{bank.iban}</span>
          </div>
        )}
      </div>
    </div>
  );
};

const AssignmentTimelineTable: React.FC<{ record: LetterEmployeeRecord; issueDate: string }> = ({
  record,
  issueDate,
}) => {
  const { assignments, employee } = record;
  const rows =
    assignments.length > 0
      ? assignments
      : [
          {
            id: 'current-fallback',
            effectiveFrom: employee.joiningDate,
            effectiveTo: employee.lastWorkingDate,
            isCurrent: !employee.lastWorkingDate,
            reason: 'Current Assignment',
            locationName: employee.locationName,
            departmentName: employee.departmentName,
            sectionName: employee.sectionName,
            designationName: employee.designationName,
            gradeName: employee.gradeName,
          },
        ];

  return (
    <div className="space-y-1.5">
      <div className="pdf-heading text-[10.5px] font-bold uppercase tracking-wider text-slate-700">
        Chronological Service &amp; Assignment Record
      </div>
      <table className="w-full border-collapse border border-slate-700 text-[10.5px]">
        <thead>
          <tr className="bg-slate-900 text-white text-[9.5px] uppercase">
            <th className="border border-slate-700 px-2.5 py-1.5 text-left">From</th>
            <th className="border border-slate-700 px-2.5 py-1.5 text-left">To</th>
            <th className="border border-slate-700 px-2.5 py-1.5 text-left">Designation</th>
            <th className="border border-slate-700 px-2.5 py-1.5 text-left">Department</th>
            <th className="border border-slate-700 px-2.5 py-1.5 text-left">Location</th>
            <th className="border border-slate-700 px-2.5 py-1.5 text-left">Event / Basis</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((a, idx) => (
            <tr key={a.id} className={idx % 2 === 1 ? 'bg-slate-50' : 'bg-white'}>
              <td className="border border-slate-400 px-2.5 py-1.5 font-mono whitespace-nowrap">
                {formatShortLetterDate(a.effectiveFrom)}
              </td>
              <td className="border border-slate-400 px-2.5 py-1.5 font-mono whitespace-nowrap">
                {a.isCurrent && !a.effectiveTo ? `Present (${formatShortLetterDate(issueDate)})` : formatShortLetterDate(a.effectiveTo)}
              </td>
              <td className="border border-slate-400 px-2.5 py-1.5 font-semibold">{a.designationName}</td>
              <td className="border border-slate-400 px-2.5 py-1.5">{a.departmentName}</td>
              <td className="border border-slate-400 px-2.5 py-1.5">{a.locationName}</td>
              <td className="border border-slate-400 px-2.5 py-1.5">{a.reason}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

export const HrLetterSingleDocument: React.FC<{
  def: HrLetterDef;
  company: CompanyInfo | null;
  record: LetterEmployeeRecord;
  options: LetterRenderOptions;
  isFirstInBatch: boolean;
}> = ({ def, company, record, options, isFirstInBatch }) => {
  const { employee } = record;
  const companyName = company?.legalName || company?.companyName || 'ENTERPRISE HRMS';
  const pron = resolvePronouns(employee.gender);
  const fullNameLine = `${pron.salutation ? `${pron.salutation} ` : ''}${employee.fullName}`;
  const parentClause = employee.fatherName ? ` ${pron.childOf} ${employee.fatherName}` : '';
  const refNo = options.refNo || record.refNo;
  const grossMonthly = record.compensation?.grossSalary || record.latestPayroll?.grossSalary || 0;
  const netMonthly = record.latestPayroll?.netSalary || grossMonthly;
  const serviceEnd = employee.lastWorkingDate || options.issueDate;
  const tenure = calculateServiceDuration(employee.joiningDate, serviceEnd);
  const hasLeft = Boolean(employee.lastWorkingDate) || ['RESIGNED', 'TERMINATED', 'RETIRED', 'CONTRACT_EXPIRED', 'FORMER_EMPLOYEE'].includes(employee.employmentStatus.toUpperCase());

  const activePromotion =
    record.promotions.find((p) => p.id === options.selectedEventId) || record.promotions[0] || null;
  const activeTransfer =
    record.transfers.find((t) => t.id === options.selectedEventId) || record.transfers[0] || null;
  const activeIncrement =
    record.increments.find((i) => i.id === options.selectedEventId) || record.increments[0] || null;

  const showAcceptanceBlock =
    def.id === 'appointment-letter' ||
    def.id === 'confirmation-letter' ||
    def.id === 'promotion-letter' ||
    def.id === 'increment-letter' ||
    def.id === 'transfer-letter';

  const addresseeLine = options.addressee || def.defaultAddressee;
  const purposeLine = options.purpose || def.defaultPurpose;
  const cityLine = [company?.address, company?.city, company?.province, company?.country]
    .filter(Boolean)
    .join(', ');

  return (
    <article
      className={`bg-white p-8 sm:p-10 space-y-4 text-slate-900 ${
        !isFirstInBatch ? 'pdf-page-break-before border-t-4 border-dashed border-slate-300 print:border-t-0' : ''
      }`}
    >
      {/* Company Letterhead */}
      <header className="pdf-avoid-break border-b-2 border-slate-900 pb-4 flex items-start justify-between gap-4">
        <div className="space-y-0.5">
          <div className="text-[9.5px] font-bold uppercase tracking-[0.2em] text-slate-500">
            Human Resources &amp; Administration
          </div>
          <h2 className="text-xl font-extrabold tracking-tight text-slate-900 leading-tight">
            {companyName}
          </h2>
          {cityLine && <div className="text-[10.5px] text-slate-600 max-w-[430px]">{cityLine}</div>}
          <div className="text-[10px] text-slate-500 flex flex-wrap gap-x-3 gap-y-0.5 pt-0.5">
            {company?.phone && <span>Tel: {company.phone}</span>}
            {company?.email && <span>Email: {company.email}</span>}
            {company?.ntn && <span>NTN: {company.ntn}</span>}
          </div>
        </div>
        <div className="text-right text-[10.5px] font-mono border border-slate-400 px-3 py-2 bg-slate-50 shrink-0 leading-snug">
          <div className="font-bold text-slate-900">Ref: {refNo}</div>
          <div>Date: {formatLetterDate(options.issueDate)}</div>
          <div>Form: {def.formCode}</div>
        </div>
      </header>

      {/* Addressee / Subject Banner */}
      <div className="pdf-avoid-break space-y-2 pt-1">
        {addresseeLine && addresseeLine !== 'To Whom It May Concern' && (
          <div className="text-[11.5px] text-slate-800 space-y-0.5">
            <div className="font-bold uppercase tracking-wide text-[10px] text-slate-500">
              {addresseeLine}
            </div>
            {(def.id === 'appointment-letter' ||
              def.id === 'confirmation-letter' ||
              def.id === 'promotion-letter' ||
              def.id === 'increment-letter' ||
              def.id === 'transfer-letter') && (
              <div className="pt-1">
                <div className="font-bold text-slate-900">{fullNameLine}</div>
                <div className="text-[11px] text-slate-700">
                  Employee ID: <span className="font-mono font-semibold">{employee.empId}</span> • {employee.designationName} ({employee.departmentName})
                </div>
                {employee.address && (
                  <div className="text-[10.5px] text-slate-600">{employee.address}</div>
                )}
              </div>
            )}
          </div>
        )}
        <div className="text-center py-1.5">
          <h3 className="pdf-heading text-base font-extrabold uppercase tracking-[0.14em] underline underline-offset-4 text-slate-900">
            {addresseeLine === 'To Whom It May Concern' ? 'TO WHOM IT MAY CONCERN' : def.documentHeading}
          </h3>
          {addresseeLine === 'To Whom It May Concern' && (
            <div className="text-xs font-bold uppercase tracking-wider text-slate-600 mt-1">
              {def.documentHeading}
            </div>
          )}
        </div>
      </div>

      {/* ========================= 1. SALARY CERTIFICATE ========================= */}
      {def.id === 'salary-certificate' && (
        <>
          <p className="pdf-avoid-break text-[12.5px] leading-relaxed text-justify text-slate-800">
            This is to certify that <strong>{fullNameLine}</strong>
            {parentClause}, holding Employee ID <strong>{employee.empId}</strong>
            {options.showIds && employee.cnic ? <> and CNIC No. <strong>{employee.cnic}</strong></> : null}, is employed with{' '}
            <strong>{companyName}</strong> since <strong>{formatLetterDate(employee.joiningDate)}</strong> and is currently serving as{' '}
            <strong>{employee.designationName}</strong> in the <strong>{employee.departmentName}</strong> department at{' '}
            <strong>{employee.locationName}</strong>.
          </p>
          <p className="pdf-avoid-break text-[12.5px] leading-relaxed text-justify text-slate-800">
            {pron.possessiveCap} current gross monthly remuneration is{' '}
            <strong>{formatCurrencyAmount(grossMonthly, record.compensation?.currency || 'PKR')}</strong> and the latest monthly net salary payable
            after applicable statutory and authorized deductions is{' '}
            <strong>{formatCurrencyAmount(netMonthly, record.compensation?.currency || 'PKR')}</strong> (
            {numberToWordsPKR(netMonthly)}).
          </p>
          <EmployeeParticularsGrid record={record} showIds={options.showIds} issueDate={options.issueDate} />
          {options.showSalary && <SalaryBreakdownTable record={record} />}
          {options.showBank && <BankAccountBlock record={record} />}
          <p className="pdf-avoid-break text-[11.5px] leading-relaxed text-slate-700">
            This certificate is issued at the request of the employee for <strong>{purposeLine}</strong> without any financial
            liability or guarantee on the part of the company or its signatories.
          </p>
        </>
      )}

      {/* ========================= 2. SALARY VERIFICATION LETTER ========================= */}
      {def.id === 'salary-verification-letter' && (
        <>
          <p className="pdf-avoid-break text-[12.5px] leading-relaxed text-slate-800">
            Dear Sir / Madam,
          </p>
          <p className="pdf-avoid-break text-[12.5px] leading-relaxed text-justify text-slate-800">
            We hereby verify and confirm that <strong>{fullNameLine}</strong>
            {parentClause}, Employee ID <strong>{employee.empId}</strong>
            {options.showIds && employee.cnic ? <> (CNIC: <strong>{employee.cnic}</strong>)</> : null}, has been employed with{' '}
            <strong>{companyName}</strong> on a <strong>{employee.employmentTypeName}</strong> basis since{' '}
            <strong>{formatLetterDate(employee.joiningDate)}</strong> ({tenure.label} of service). {pron.subjectCap} currently holds the position
            of <strong>{employee.designationName}</strong> in the <strong>{employee.departmentName}</strong> department, with employment status{' '}
            <strong>{employee.employmentStatus.replace(/_/g, ' ')}</strong>.
          </p>
          <EmployeeParticularsGrid record={record} showIds={options.showIds} includeTenure issueDate={options.issueDate} />
          {options.showSalary && (
            <SalaryBreakdownTable record={record} title="Verified Monthly Remuneration Structure" />
          )}
          {options.showBank && <BankAccountBlock record={record} />}
          {record.recentPayrollMonths.length > 0 && options.showSalary && (
            <div className="pdf-avoid-break space-y-1.5">
              <div className="pdf-heading text-[10.5px] font-bold uppercase tracking-wider text-slate-700">
                Recent Payroll Disbursement History
              </div>
              <table className="w-full border-collapse border border-slate-700 text-[10.5px]">
                <thead>
                  <tr className="bg-slate-800 text-white text-[9.5px] uppercase">
                    <th className="border border-slate-700 px-2.5 py-1.5 text-left">Salary Month</th>
                    <th className="border border-slate-700 px-2.5 py-1.5 text-right">Gross Salary</th>
                    <th className="border border-slate-700 px-2.5 py-1.5 text-right">Deductions</th>
                    <th className="border border-slate-700 px-2.5 py-1.5 text-right">Tax</th>
                    <th className="border border-slate-700 px-2.5 py-1.5 text-right">Net Paid</th>
                  </tr>
                </thead>
                <tbody>
                  {record.recentPayrollMonths.map((m, idx) => (
                    <tr key={m.salaryMonth} className={idx % 2 === 1 ? 'bg-slate-50' : 'bg-white'}>
                      <td className="border border-slate-400 px-2.5 py-1 font-mono">{m.salaryMonth}</td>
                      <td className="border border-slate-400 px-2.5 py-1 text-right font-mono">{m.grossSalary.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                      <td className="border border-slate-400 px-2.5 py-1 text-right font-mono">{m.totalDeductions.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                      <td className="border border-slate-400 px-2.5 py-1 text-right font-mono">{m.taxDeduction.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                      <td className="border border-slate-400 px-2.5 py-1 text-right font-mono font-bold">{m.netSalary.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="pdf-avoid-break text-[11.5px] leading-relaxed text-slate-700">
            This verification is issued solely for <strong>{purposeLine}</strong> upon the employee&apos;s request. Should you require any
            further confirmation, please contact the Human Resources Department at the coordinates listed above.
          </p>
        </>
      )}

      {/* ========================= 3. EXPERIENCE CERTIFICATE ========================= */}
      {def.id === 'experience-certificate' && (
        <>
          <p className="pdf-avoid-break text-[12.5px] leading-relaxed text-justify text-slate-800">
            This is to certify that <strong>{fullNameLine}</strong>
            {parentClause}, Employee ID <strong>{employee.empId}</strong>
            {options.showIds && employee.cnic ? <> (CNIC: <strong>{employee.cnic}</strong>)</> : null},{' '}
            {hasLeft ? 'was employed' : 'has been employed'} with <strong>{companyName}</strong> from{' '}
            <strong>{formatLetterDate(employee.joiningDate)}</strong> to{' '}
            <strong>{employee.lastWorkingDate ? formatLetterDate(employee.lastWorkingDate) : 'Present'}</strong> (total tenure:{' '}
            <strong>{tenure.label}</strong>).
          </p>
          <p className="pdf-avoid-break text-[12.5px] leading-relaxed text-justify text-slate-800">
            At the time of {hasLeft ? 'leaving' : 'issuing this certificate'}, {pron.subject}{' '}
            {hasLeft ? 'held' : 'holds'} the designation of <strong>{employee.designationName}</strong> in the{' '}
            <strong>{employee.departmentName}</strong> department at <strong>{employee.locationName}</strong>. Throughout{' '}
            {pron.possessive} tenure, {pron.subject} demonstrated professionalism, dedication, and satisfactory conduct in discharging
            all assigned duties and responsibilities.
          </p>
          <EmployeeParticularsGrid record={record} showIds={options.showIds} includeTenure issueDate={options.issueDate} />
          {options.showHistory && record.assignments.length > 1 && (
            <AssignmentTimelineTable record={record} issueDate={options.issueDate} />
          )}
          <p className="pdf-avoid-break text-[12px] leading-relaxed text-justify text-slate-800">
            {hasLeft
              ? `We wish ${pron.object} continued success and all the very best in ${pron.possessive} future endeavors.`
              : `This certificate is issued at the request of the employee for ${purposeLine}.`}
          </p>
        </>
      )}

      {/* ========================= 4. SERVICE CERTIFICATE ========================= */}
      {def.id === 'service-certificate' && (
        <>
          <p className="pdf-avoid-break text-[12.5px] leading-relaxed text-justify text-slate-800">
            This Service Certificate is issued to place on official record that <strong>{fullNameLine}</strong>
            {parentClause}, Employee ID <strong>{employee.empId}</strong>
            {options.showIds && employee.cnic ? <> (CNIC: <strong>{employee.cnic}</strong>)</> : null}, joined{' '}
            <strong>{companyName}</strong> on <strong>{formatLetterDate(employee.joiningDate)}</strong> and has rendered{' '}
            <strong>{tenure.label}</strong> of continuous service through{' '}
            <strong>{employee.lastWorkingDate ? formatLetterDate(employee.lastWorkingDate) : formatLetterDate(options.issueDate)}</strong>.
          </p>
          <EmployeeParticularsGrid record={record} showIds={options.showIds} includeTenure issueDate={options.issueDate} />
          <AssignmentTimelineTable record={record} issueDate={options.issueDate} />
          {options.showSalary && <SalaryBreakdownTable record={record} title="Last Drawn / Current Monthly Remuneration" />}
          <p className="pdf-avoid-break text-[11.5px] leading-relaxed text-slate-700">
            According to our records, {pron.possessive} service conduct has remained satisfactory. This certificate is issued for{' '}
            <strong>{purposeLine}</strong> without prejudice to any company policy or legal obligation.
          </p>
        </>
      )}

      {/* ========================= 5. EMPLOYMENT CERTIFICATE ========================= */}
      {def.id === 'employment-certificate' && (
        <>
          <p className="pdf-avoid-break text-[12.5px] leading-relaxed text-justify text-slate-800">
            This is to certify that <strong>{fullNameLine}</strong>
            {parentClause}, holding Employee ID <strong>{employee.empId}</strong>
            {options.showIds && employee.cnic ? <> and CNIC No. <strong>{employee.cnic}</strong></> : null}, is a bonafide{' '}
            <strong>{employee.employmentTypeName}</strong> employee of <strong>{companyName}</strong> since{' '}
            <strong>{formatLetterDate(employee.joiningDate)}</strong>.
          </p>
          <p className="pdf-avoid-break text-[12.5px] leading-relaxed text-justify text-slate-800">
            {pron.subjectCap} is currently working as <strong>{employee.designationName}</strong> in the{' '}
            <strong>{employee.departmentName}</strong> department at <strong>{employee.locationName}</strong>
            {employee.reportingManagerName && employee.reportingManagerName !== '—'
              ? <>, reporting to <strong>{employee.reportingManagerName}</strong></>
              : null}
            . {pron.possessiveCap} current employment status is <strong>{employee.employmentStatus.replace(/_/g, ' ')}</strong>.
          </p>
          <EmployeeParticularsGrid record={record} showIds={options.showIds} includeTenure issueDate={options.issueDate} />
          {options.showSalary && <SalaryBreakdownTable record={record} />}
          <p className="pdf-avoid-break text-[11.5px] leading-relaxed text-slate-700">
            This employment confirmation is issued at the request of the employee for <strong>{purposeLine}</strong> and carries no
            financial obligation or guarantee by the company.
          </p>
        </>
      )}

      {/* ========================= 6. APPOINTMENT LETTER (MULTI-PAGE) ========================= */}
      {def.id === 'appointment-letter' && (
        <>
          <p className="pdf-avoid-break text-[12.5px] leading-relaxed text-slate-800">
            Dear <strong>{fullNameLine}</strong>,
          </p>
          <p className="pdf-avoid-break text-[12.5px] leading-relaxed text-justify text-slate-800">
            With reference to your application and subsequent interviews with us, we are pleased to offer you appointment as{' '}
            <strong>{employee.designationName}</strong>
            {employee.gradeName && employee.gradeName !== '—' ? <> (Grade: <strong>{employee.gradeName}</strong>)</> : null} in the{' '}
            <strong>{employee.departmentName}</strong> department at <strong>{companyName}</strong>, initially posted at{' '}
            <strong>{employee.locationName}</strong>, effective <strong>{formatLetterDate(options.effectiveDateOverride || employee.joiningDate)}</strong>.
          </p>
          <EmployeeParticularsGrid record={record} showIds={options.showIds} issueDate={options.issueDate} />
          {options.showSalary && (
            <SalaryBreakdownTable record={record} title="Schedule A — Monthly Remuneration & Benefits" />
          )}
          <p className="pdf-avoid-break text-[12px] leading-relaxed text-justify text-slate-800">
            Your employment shall be governed by the standard Terms &amp; Conditions of Employment enclosed in{' '}
            <strong>Schedule B</strong>, together with all company policies and applicable laws of Pakistan. We welcome you to{' '}
            <strong>{companyName}</strong> and look forward to a mutually rewarding association.
          </p>

          {options.showTerms && (
            <section className="pdf-page-break-before pt-4 space-y-3 border-t border-slate-300 print:border-t-0">
              <div className="pdf-heading border-b-2 border-slate-900 pb-1.5">
                <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500">
                  Appointment Letter — Ref: {refNo} • {employee.empId} ({employee.fullName})
                </div>
                <h4 className="text-sm font-extrabold uppercase tracking-wider text-slate-900">
                  Schedule B — Standard Terms &amp; Conditions of Employment
                </h4>
              </div>
              <div className="space-y-2.5">
                {getAppointmentStandardClauses({
                  companyName,
                  locationName: employee.locationName,
                  probationMonths: options.probationMonths,
                  noticePeriodDays: options.noticePeriodDays,
                }).map((clause) => (
                  <div
                    key={clause.number}
                    className="pdf-avoid-break border-l-2 border-slate-800 pl-3 py-0.5 text-[11.5px] leading-relaxed text-slate-800"
                  >
                    <div className="font-bold text-slate-900">
                      {clause.number}. {clause.title}
                    </div>
                    <p className="text-justify mt-0.5">{clause.body}</p>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}

      {/* ========================= 7. CONFIRMATION LETTER ========================= */}
      {def.id === 'confirmation-letter' && (
        <>
          <p className="pdf-avoid-break text-[12.5px] leading-relaxed text-slate-800">
            Dear <strong>{fullNameLine}</strong>,
          </p>
          <p className="pdf-avoid-break text-[12.5px] leading-relaxed text-justify text-slate-800">
            We are pleased to inform you that following the satisfactory completion of your probationary period and assessment of your
            performance, conduct, and attendance, management has confirmed your appointment as a regular/permanent employee of{' '}
            <strong>{companyName}</strong> in the capacity of <strong>{employee.designationName}</strong> in the{' '}
            <strong>{employee.departmentName}</strong> department, effective{' '}
            <strong>{formatLetterDate(options.effectiveDateOverride || employee.confirmationDate || options.issueDate)}</strong>.
          </p>
          <EmployeeParticularsGrid record={record} showIds={options.showIds} includeTenure issueDate={options.issueDate} />
          {options.showSalary && (() => {
            const rev = resolveConfirmationSalaryRevision({
              currentGross: grossMonthly,
              record: activeIncrement,
              manualPrevious: options.confirmationPreviousSalary,
              manualRevised: options.confirmationRevisedSalary,
            });
            const revCurrency = record.compensation?.currency || 'PKR';
            const revEffective = options.effectiveDateOverride || employee.confirmationDate || rev.effectiveDate || options.issueDate;
            return (
              <div className="pdf-avoid-break space-y-2 pt-1">
                <p className="text-[12px] leading-relaxed text-justify text-slate-800">
                  {rev.hasIncrease ? (
                    <>
                      In conjunction with your confirmation, management is pleased to revise your monthly gross salary from{' '}
                      <strong>{formatCurrencyAmount(rev.previousSalary, revCurrency)}</strong> to{' '}
                      <strong>{formatCurrencyAmount(rev.revisedSalary, revCurrency)}</strong>{' '}
                      (an increase of <strong>{formatCurrencyAmount(rev.incrementAmount, revCurrency)}</strong>
                      {rev.incrementPercentage ? ` / ${rev.incrementPercentage.toFixed(2)}%` : ''}), effective{' '}
                      <strong>{formatLetterDate(revEffective)}</strong>.
                    </>
                  ) : (
                    <>
                      Upon confirmation, your monthly gross remuneration stands at{' '}
                      <strong>{formatCurrencyAmount(rev.revisedSalary, revCurrency)}</strong>, effective{' '}
                      <strong>{formatLetterDate(revEffective)}</strong>.
                    </>
                  )}
                </p>
                <div className="pdf-heading text-[10.5px] font-bold uppercase tracking-wider text-slate-700">
                  {rev.hasIncrease ? 'Salary Revision Upon Confirmation' : 'Confirmed Monthly Remuneration'}
                  {rev.refNo && rev.source === 'RECORD' ? ` (Ref: ${rev.refNo})` : ''}
                </div>
                <table className="w-full border-collapse border border-slate-700 text-[11px]">
                  <thead>
                    <tr className="bg-slate-900 text-white text-[10px] uppercase">
                      <th className="border border-slate-700 px-3 py-1.5 text-left">Description</th>
                      <th className="border border-slate-700 px-3 py-1.5 text-right w-48">Amount ({revCurrency})</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rev.hasIncrease && (
                      <>
                        <tr>
                          <td className="border border-slate-400 px-3 py-1.5">Previous Monthly Gross Salary</td>
                          <td className="border border-slate-400 px-3 py-1.5 text-right font-mono tabular-nums">
                            {formatCurrencyAmount(rev.previousSalary, revCurrency)}
                          </td>
                        </tr>
                        <tr className="bg-slate-50">
                          <td className="border border-slate-400 px-3 py-1.5">
                            Confirmation Increment
                            {rev.incrementPercentage ? ` (${rev.incrementPercentage.toFixed(2)}%)` : ''}
                          </td>
                          <td className="border border-slate-400 px-3 py-1.5 text-right font-mono tabular-nums font-semibold text-emerald-800">
                            {formatCurrencyAmount(rev.incrementAmount, revCurrency)}
                          </td>
                        </tr>
                      </>
                    )}
                    <tr className="bg-slate-200 font-extrabold text-slate-900">
                      <td className="border border-slate-900 px-3 py-2">
                        {rev.hasIncrease ? 'Revised Monthly Gross Salary' : 'Confirmed Monthly Gross Salary'}
                      </td>
                      <td className="border border-slate-900 px-3 py-2 text-right font-mono tabular-nums">
                        {formatCurrencyAmount(rev.revisedSalary, revCurrency)}
                      </td>
                    </tr>
                  </tbody>
                </table>
                <p className="text-[10.5px] text-slate-700 italic">
                  {rev.hasIncrease ? 'Revised salary in words: ' : 'Confirmed salary in words: '}
                  <strong>{numberToWordsPKR(rev.revisedSalary)}</strong>
                </p>
                {rev.reason && rev.source === 'RECORD' && (
                  <p className="text-[10.5px] text-slate-600">
                    <strong>Basis / Remarks:</strong> {rev.reason}
                  </p>
                )}
              </div>
            );
          })()}
          {options.showTerms && (
            <div className="space-y-2 pt-1">
              <div className="pdf-heading text-[10.5px] font-bold uppercase tracking-wider text-slate-700">
                Key Terms Upon Confirmation
              </div>
              {getConfirmationStandardClauses({
                companyName,
                noticePeriodDays: options.noticePeriodDays,
              }).map((c) => (
                <div key={c.number} className="pdf-avoid-break text-[11.5px] leading-relaxed text-slate-800">
                  <strong>{c.number}. {c.title}:</strong> {c.body}
                </div>
              ))}
            </div>
          )}
          <p className="pdf-avoid-break text-[12px] leading-relaxed text-justify text-slate-800">
            We congratulate you on your confirmation and look forward to your continued dedication and valuable contribution to the
            growth of <strong>{companyName}</strong>.
          </p>
        </>
      )}

      {/* ========================= 8. PROMOTION LETTER ========================= */}
      {def.id === 'promotion-letter' && (
        <>
          <p className="pdf-avoid-break text-[12.5px] leading-relaxed text-slate-800">
            Dear <strong>{fullNameLine}</strong>,
          </p>
          <p className="pdf-avoid-break text-[12.5px] leading-relaxed text-justify text-slate-800">
            In recognition of your consistent performance, commitment, and valuable contributions to <strong>{companyName}</strong>,
            management is pleased to promote you to the position of{' '}
            <strong>{activePromotion?.proposed.designationName || employee.designationName}</strong>
            {activePromotion?.proposed.gradeName && activePromotion.proposed.gradeName !== '—'
              ? <> (Grade: <strong>{activePromotion.proposed.gradeName}</strong>)</>
              : null}{' '}
            with effect from{' '}
            <strong>{formatLetterDate(options.effectiveDateOverride || activePromotion?.effectiveDate || options.issueDate)}</strong>.
          </p>
          <div className="pdf-avoid-break space-y-1.5">
            <div className="pdf-heading text-[10.5px] font-bold uppercase tracking-wider text-slate-700">
              Promotion &amp; Assignment Summary
              {activePromotion?.requestNumber ? ` (Ref: ${activePromotion.requestNumber})` : ''}
            </div>
            <table className="w-full border-collapse border border-slate-700 text-[11px]">
              <thead>
                <tr className="bg-slate-900 text-white text-[10px] uppercase">
                  <th className="border border-slate-700 px-3 py-1.5 text-left">Attribute</th>
                  <th className="border border-slate-700 px-3 py-1.5 text-left">Previous</th>
                  <th className="border border-slate-700 px-3 py-1.5 text-left">Promoted / Revised</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="border border-slate-400 px-3 py-1.5 font-semibold">Designation</td>
                  <td className="border border-slate-400 px-3 py-1.5">{activePromotion?.previous.designationName || '—'}</td>
                  <td className="border border-slate-400 px-3 py-1.5 font-bold">{activePromotion?.proposed.designationName || employee.designationName}</td>
                </tr>
                <tr className="bg-slate-50">
                  <td className="border border-slate-400 px-3 py-1.5 font-semibold">Grade / Level</td>
                  <td className="border border-slate-400 px-3 py-1.5">{activePromotion?.previous.gradeName || '—'}</td>
                  <td className="border border-slate-400 px-3 py-1.5 font-bold">{activePromotion?.proposed.gradeName || employee.gradeName}</td>
                </tr>
                <tr>
                  <td className="border border-slate-400 px-3 py-1.5 font-semibold">Department</td>
                  <td className="border border-slate-400 px-3 py-1.5">{activePromotion?.previous.departmentName || employee.departmentName}</td>
                  <td className="border border-slate-400 px-3 py-1.5 font-bold">{activePromotion?.proposed.departmentName || employee.departmentName}</td>
                </tr>
                <tr className="bg-slate-50">
                  <td className="border border-slate-400 px-3 py-1.5 font-semibold">Location / Plant</td>
                  <td className="border border-slate-400 px-3 py-1.5">{activePromotion?.previous.locationName || employee.locationName}</td>
                  <td className="border border-slate-400 px-3 py-1.5 font-bold">{activePromotion?.proposed.locationName || employee.locationName}</td>
                </tr>
                {options.showSalary && (activePromotion?.proposed.grossSalary || grossMonthly > 0) && (
                  <tr className="bg-slate-100 font-bold">
                    <td className="border border-slate-700 px-3 py-1.5">Gross Monthly Salary</td>
                    <td className="border border-slate-700 px-3 py-1.5 font-mono">
                      {activePromotion?.previous.grossSalary
                        ? formatCurrencyAmount(activePromotion.previous.grossSalary)
                        : '—'}
                    </td>
                    <td className="border border-slate-700 px-3 py-1.5 font-mono">
                      {formatCurrencyAmount(activePromotion?.proposed.grossSalary || grossMonthly)}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {activePromotion?.reason && (
            <p className="pdf-avoid-break text-[11.5px] text-slate-700">
              <strong>Basis / Remarks:</strong> {activePromotion.reason}
              {activePromotion.justification ? ` — ${activePromotion.justification}` : ''}
            </p>
          )}
          <p className="pdf-avoid-break text-[12px] leading-relaxed text-justify text-slate-800">
            All other terms and conditions of your employment remain unchanged unless specifically stated otherwise. We congratulate
            you on this well-deserved promotion and wish you even greater success in your new role.
          </p>
        </>
      )}

      {/* ========================= 9. INCREMENT LETTER ========================= */}
      {def.id === 'increment-letter' && (
        <>
          <p className="pdf-avoid-break text-[12.5px] leading-relaxed text-slate-800">
            Dear <strong>{fullNameLine}</strong>,
          </p>
          <p className="pdf-avoid-break text-[12.5px] leading-relaxed text-justify text-slate-800">
            We are pleased to appreciate your continued dedication and valuable contribution to <strong>{companyName}</strong>.
            Following management&apos;s compensation review, your monthly salary has been revised with effect from{' '}
            <strong>{formatLetterDate(options.effectiveDateOverride || activeIncrement?.effectiveDate || options.issueDate)}</strong> as detailed below.
          </p>
          <EmployeeParticularsGrid record={record} showIds={options.showIds} issueDate={options.issueDate} />
          <div className="pdf-avoid-break space-y-1.5">
            <div className="pdf-heading text-[10.5px] font-bold uppercase tracking-wider text-slate-700">
              Compensation Revision Details
              {activeIncrement?.refNo ? ` (Ref: ${activeIncrement.refNo})` : ''}
            </div>
            <table className="w-full border-collapse border border-slate-700 text-[11.5px]">
              <thead>
                <tr className="bg-slate-900 text-white text-[10px] uppercase">
                  <th className="border border-slate-700 px-3 py-1.5 text-left">Description</th>
                  <th className="border border-slate-700 px-3 py-1.5 text-right w-48">Amount (PKR)</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="border border-slate-400 px-3 py-2">Previous Monthly Salary</td>
                  <td className="border border-slate-400 px-3 py-2 text-right font-mono tabular-nums">
                    {formatCurrencyAmount(activeIncrement?.previousSalary || grossMonthly)}
                  </td>
                </tr>
                <tr className="bg-slate-50">
                  <td className="border border-slate-400 px-3 py-2">
                    Increment Amount
                    {activeIncrement?.incrementPercentage ? ` (${activeIncrement.incrementPercentage.toFixed(2)}%)` : ''}
                  </td>
                  <td className="border border-slate-400 px-3 py-2 text-right font-mono tabular-nums font-semibold text-emerald-800">
                    {activeIncrement ? formatCurrencyAmount(activeIncrement.incrementAmount) : '—'}
                  </td>
                </tr>
                <tr className="bg-slate-200 font-extrabold text-slate-900">
                  <td className="border border-slate-900 px-3 py-2">Revised Monthly Salary</td>
                  <td className="border border-slate-900 px-3 py-2 text-right font-mono tabular-nums">
                    {formatCurrencyAmount(activeIncrement?.revisedSalary || grossMonthly)}
                  </td>
                </tr>
              </tbody>
            </table>
            <p className="text-[10.5px] text-slate-700 italic">
              Revised salary in words:{' '}
              <strong>{numberToWordsPKR(activeIncrement?.revisedSalary || grossMonthly)}</strong>
            </p>
          </div>
          {activeIncrement?.reason && (
            <p className="pdf-avoid-break text-[11.5px] text-slate-700">
              <strong>Reason / Review Basis:</strong> {activeIncrement.reason}
              {activeIncrement.remarks ? ` — ${activeIncrement.remarks}` : ''}
            </p>
          )}
          <p className="pdf-avoid-break text-[11.5px] leading-relaxed text-slate-700">
            This revision is strictly private and confidential. Please do not disclose your compensation details to any unauthorized
            person. All other terms and conditions of your employment remain unchanged.
          </p>
        </>
      )}

      {/* ========================= 10. TRANSFER LETTER ========================= */}
      {def.id === 'transfer-letter' && (
        <>
          <p className="pdf-avoid-break text-[12.5px] leading-relaxed text-slate-800">
            Dear <strong>{fullNameLine}</strong>,
          </p>
          <p className="pdf-avoid-break text-[12.5px] leading-relaxed text-justify text-slate-800">
            In view of operational and organizational requirements of <strong>{companyName}</strong>, management is pleased to inform
            you that your services are hereby transferred
            {activeTransfer?.isTemporary && activeTransfer.temporaryEndDate
              ? <> on a temporary assignment until <strong>{formatLetterDate(activeTransfer.temporaryEndDate)}</strong></>
              : null}{' '}
            with effect from{' '}
            <strong>{formatLetterDate(options.effectiveDateOverride || activeTransfer?.effectiveDate || options.issueDate)}</strong>,
            as per the assignment details below.
          </p>
          <div className="pdf-avoid-break space-y-1.5">
            <div className="pdf-heading text-[10.5px] font-bold uppercase tracking-wider text-slate-700">
              Transfer Assignment Matrix
              {activeTransfer?.requestNumber ? ` (Ref: ${activeTransfer.requestNumber})` : ''}
            </div>
            <table className="w-full border-collapse border border-slate-700 text-[11px]">
              <thead>
                <tr className="bg-slate-900 text-white text-[10px] uppercase">
                  <th className="border border-slate-700 px-3 py-1.5 text-left">Particulars</th>
                  <th className="border border-slate-700 px-3 py-1.5 text-left">Present Assignment</th>
                  <th className="border border-slate-700 px-3 py-1.5 text-left">New Assignment</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="border border-slate-400 px-3 py-1.5 font-semibold">Location / Plant</td>
                  <td className="border border-slate-400 px-3 py-1.5">{activeTransfer?.previous.locationName || employee.locationName}</td>
                  <td className="border border-slate-400 px-3 py-1.5 font-bold">{activeTransfer?.proposed.locationName || employee.locationName}</td>
                </tr>
                <tr className="bg-slate-50">
                  <td className="border border-slate-400 px-3 py-1.5 font-semibold">Department</td>
                  <td className="border border-slate-400 px-3 py-1.5">{activeTransfer?.previous.departmentName || employee.departmentName}</td>
                  <td className="border border-slate-400 px-3 py-1.5 font-bold">{activeTransfer?.proposed.departmentName || employee.departmentName}</td>
                </tr>
                <tr>
                  <td className="border border-slate-400 px-3 py-1.5 font-semibold">Section</td>
                  <td className="border border-slate-400 px-3 py-1.5">{activeTransfer?.previous.sectionName || employee.sectionName}</td>
                  <td className="border border-slate-400 px-3 py-1.5 font-bold">{activeTransfer?.proposed.sectionName || employee.sectionName}</td>
                </tr>
                <tr className="bg-slate-50">
                  <td className="border border-slate-400 px-3 py-1.5 font-semibold">Designation</td>
                  <td className="border border-slate-400 px-3 py-1.5">{activeTransfer?.previous.designationName || employee.designationName}</td>
                  <td className="border border-slate-400 px-3 py-1.5 font-bold">{activeTransfer?.proposed.designationName || employee.designationName}</td>
                </tr>
                <tr>
                  <td className="border border-slate-400 px-3 py-1.5 font-semibold">Reporting Manager</td>
                  <td className="border border-slate-400 px-3 py-1.5">{activeTransfer?.previous.managerName || employee.reportingManagerName}</td>
                  <td className="border border-slate-400 px-3 py-1.5 font-bold">{activeTransfer?.proposed.managerName || employee.reportingManagerName}</td>
                </tr>
              </tbody>
            </table>
          </div>
          {activeTransfer?.reason && (
            <p className="pdf-avoid-break text-[11.5px] text-slate-700">
              <strong>Transfer Basis:</strong> {activeTransfer.reason}
              {activeTransfer.justification ? ` — ${activeTransfer.justification}` : ''}
            </p>
          )}
          {options.showTerms && (
            <div className="space-y-2 pt-1">
              <div className="pdf-heading text-[10.5px] font-bold uppercase tracking-wider text-slate-700">
                Handover &amp; Reporting Instructions
              </div>
              {getTransferStandardClauses(7).map((c) => (
                <div key={c.number} className="pdf-avoid-break text-[11.5px] leading-relaxed text-slate-800">
                  <strong>{c.number}. {c.title}:</strong> {c.body}
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {/* Optional Custom Remarks */}
      {options.customRemarks.trim() && (
        <div className="pdf-avoid-break border border-slate-300 bg-slate-50 rounded-sm p-3 text-[11.5px] text-slate-800">
          <div className="font-bold text-[10px] uppercase tracking-wider text-slate-600 mb-0.5">
            Additional Note
          </div>
          <p className="whitespace-pre-line">{options.customRemarks.trim()}</p>
        </div>
      )}

      {/* Signatories & Optional Employee Acceptance Block */}
      {options.showSignatures && (
        <footer className="pdf-avoid-break pt-10 space-y-6 text-xs">
          <div className="grid grid-cols-2 gap-12">
            <div>
              <div className="border-b border-slate-600 h-10 mb-1.5" />
              <div className="font-bold text-slate-900">{options.signatoryName || 'Authorized Signatory'}</div>
              <div className="text-[10.5px] text-slate-600">{options.signatoryTitle || 'Head of Human Resources'}</div>
              <div className="text-[10px] text-slate-500">{companyName}</div>
            </div>
            {showAcceptanceBlock ? (
              <div>
                <div className="border-b border-slate-600 h-10 mb-1.5" />
                <div className="font-bold text-slate-900">Employee Acceptance &amp; Signature</div>
                <div className="text-[10.5px] text-slate-600">{employee.fullName} ({employee.empId})</div>
                <div className="text-[10px] text-slate-500">Date: ______________________</div>
              </div>
            ) : (
              <div>
                <div className="border-b border-slate-600 h-10 mb-1.5" />
                <div className="font-bold text-slate-900">Company Stamp / Verification</div>
                <div className="text-[10.5px] text-slate-600">Issued: {formatLetterDate(options.issueDate)}</div>
                <div className="text-[10px] text-slate-500">Form Code: {def.formCode}</div>
              </div>
            )}
          </div>
          <div className="border-t border-slate-200 pt-2 text-[9.5px] text-slate-400 flex items-center justify-between">
            <span>{companyName} • Official HR Document ({def.formCode})</span>
            <span>Ref: {refNo}</span>
          </div>
        </footer>
      )}
    </article>
  );
};
