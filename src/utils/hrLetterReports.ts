/**
 * Pure definitions, formatters, duration math, and safe HTML Word-export helpers
 * for the 10 Official HR Certificates & Letters (HR-LTR-01 through HR-LTR-10).
 */

export type HrLetterType =
  | 'salary-certificate'
  | 'salary-verification-letter'
  | 'experience-certificate'
  | 'service-certificate'
  | 'employment-certificate'
  | 'appointment-letter'
  | 'confirmation-letter'
  | 'promotion-letter'
  | 'increment-letter'
  | 'transfer-letter';

export interface HrLetterDef {
  id: HrLetterType;
  formCode: string;
  viewKey: string;
  category: 'hr-letters';
  title: string;
  shortTitle: string;
  documentHeading: string;
  description: string;
  defaultAddressee: string;
  defaultPurpose: string;
  showSalaryByDefault: boolean;
  showBankByDefault: boolean;
  showTermsByDefault: boolean;
  showHistoryByDefault: boolean;
}

export const HR_LETTER_DEFS: HrLetterDef[] = [
  {
    id: 'salary-certificate',
    formCode: 'HR-LTR-01',
    viewKey: 'reports-crystal-salary-certificate',
    category: 'hr-letters',
    title: 'Salary Certificate',
    shortTitle: 'Salary Certificate',
    documentHeading: 'SALARY CERTIFICATE',
    description: 'Official monthly remuneration certificate detailing basic salary, allowances, deductions, net payable, and fiscal-year summary.',
    defaultAddressee: 'To Whom It May Concern',
    defaultPurpose: 'General Verification / Banking / Personal Record',
    showSalaryByDefault: true,
    showBankByDefault: false,
    showTermsByDefault: false,
    showHistoryByDefault: false,
  },
  {
    id: 'salary-verification-letter',
    formCode: 'HR-LTR-02',
    viewKey: 'reports-crystal-salary-verification-letter',
    category: 'hr-letters',
    title: 'Salary Verification Letter',
    shortTitle: 'Salary Verification',
    documentHeading: 'SALARY VERIFICATION LETTER',
    description: 'Formal verification letter for banks, embassies, or financial institutions confirming employment, salary, and bank disbursement details.',
    defaultAddressee: 'The Manager / Visa Officer',
    defaultPurpose: 'Bank Account / Loan / Visa Processing',
    showSalaryByDefault: true,
    showBankByDefault: true,
    showTermsByDefault: false,
    showHistoryByDefault: false,
  },
  {
    id: 'experience-certificate',
    formCode: 'HR-LTR-03',
    viewKey: 'reports-crystal-experience-certificate',
    category: 'hr-letters',
    title: 'Experience Certificate',
    shortTitle: 'Experience Certificate',
    documentHeading: 'EXPERIENCE CERTIFICATE',
    description: 'Official certificate confirming tenure, roles held, department, conduct, and overall service duration.',
    defaultAddressee: 'To Whom It May Concern',
    defaultPurpose: 'Employment Experience Verification',
    showSalaryByDefault: false,
    showBankByDefault: false,
    showTermsByDefault: false,
    showHistoryByDefault: true,
  },
  {
    id: 'service-certificate',
    formCode: 'HR-LTR-04',
    viewKey: 'reports-crystal-service-certificate',
    category: 'hr-letters',
    title: 'Service Certificate',
    shortTitle: 'Service Certificate',
    documentHeading: 'SERVICE CERTIFICATE',
    description: 'Comprehensive service record certificate including full chronological assignment timeline, grades, locations, and total tenure.',
    defaultAddressee: 'To Whom It May Concern',
    defaultPurpose: 'Official Record of Service',
    showSalaryByDefault: false,
    showBankByDefault: false,
    showTermsByDefault: false,
    showHistoryByDefault: true,
  },
  {
    id: 'employment-certificate',
    formCode: 'HR-LTR-05',
    viewKey: 'reports-crystal-employment-certificate',
    category: 'hr-letters',
    title: 'Employment Certificate',
    shortTitle: 'Employment Certificate',
    documentHeading: 'EMPLOYMENT CERTIFICATE',
    description: 'Active employment confirmation letter specifying joining date, designation, department, location, status, and reporting structure.',
    defaultAddressee: 'To Whom It May Concern',
    defaultPurpose: 'Active Employment Verification / NOC',
    showSalaryByDefault: false,
    showBankByDefault: false,
    showTermsByDefault: false,
    showHistoryByDefault: false,
  },
  {
    id: 'appointment-letter',
    formCode: 'HR-LTR-06',
    viewKey: 'reports-crystal-appointment-letter',
    category: 'hr-letters',
    title: 'Appointment Letter',
    shortTitle: 'Appointment Letter',
    documentHeading: 'LETTER OF APPOINTMENT',
    description: 'Complete multi-page appointment letter with compensation schedule, standard terms & conditions annexure, and acceptance signatures.',
    defaultAddressee: 'Employee Copy',
    defaultPurpose: 'Formal Offer & Appointment Terms',
    showSalaryByDefault: true,
    showBankByDefault: false,
    showTermsByDefault: true,
    showHistoryByDefault: false,
  },
  {
    id: 'confirmation-letter',
    formCode: 'HR-LTR-07',
    viewKey: 'reports-crystal-confirmation-letter',
    category: 'hr-letters',
    title: 'Confirmation Letter',
    shortTitle: 'Confirmation Letter',
    documentHeading: 'LETTER OF CONFIRMATION',
    description: 'Formal probation completion and permanent employment confirmation letter with effective date, entitlements, and acknowledgement.',
    defaultAddressee: 'Employee Copy',
    defaultPurpose: 'Confirmation of Regular Employment',
    showSalaryByDefault: false,
    showBankByDefault: false,
    showTermsByDefault: true,
    showHistoryByDefault: false,
  },
  {
    id: 'promotion-letter',
    formCode: 'HR-LTR-08',
    viewKey: 'reports-crystal-promotion-letter',
    category: 'hr-letters',
    title: 'Promotion Letter',
    shortTitle: 'Promotion Letter',
    documentHeading: 'LETTER OF PROMOTION',
    description: 'Official promotion letter populated from Employee Movement requests showing previous vs. revised role, grade, and compensation.',
    defaultAddressee: 'Employee Copy',
    defaultPurpose: 'Career Advancement & Promotion Notice',
    showSalaryByDefault: true,
    showBankByDefault: false,
    showTermsByDefault: false,
    showHistoryByDefault: false,
  },
  {
    id: 'increment-letter',
    formCode: 'HR-LTR-09',
    viewKey: 'reports-crystal-increment-letter',
    category: 'hr-letters',
    title: 'Increment Letter',
    shortTitle: 'Increment Letter',
    documentHeading: 'SALARY INCREMENT LETTER',
    description: 'Official salary increment / revision letter populated from Increments and Salary Revisions showing prior, increase, and revised pay.',
    defaultAddressee: 'Private & Confidential',
    defaultPurpose: 'Annual / Merit Salary Revision Notice',
    showSalaryByDefault: true,
    showBankByDefault: false,
    showTermsByDefault: false,
    showHistoryByDefault: false,
  },
  {
    id: 'transfer-letter',
    formCode: 'HR-LTR-10',
    viewKey: 'reports-crystal-transfer-letter',
    category: 'hr-letters',
    title: 'Transfer Letter',
    shortTitle: 'Transfer Letter',
    documentHeading: 'EMPLOYEE TRANSFER ORDER',
    description: 'Official department, plant, location, or reporting manager transfer letter with previous vs. new assignment comparison.',
    defaultAddressee: 'Employee Copy',
    defaultPurpose: 'Official Transfer & Reporting Directive',
    showSalaryByDefault: false,
    showBankByDefault: false,
    showTermsByDefault: true,
    showHistoryByDefault: false,
  },
];

export function getHrLetterDef(letterType: string): HrLetterDef | undefined {
  return HR_LETTER_DEFS.find((d) => d.id === letterType);
}

export function isValidHrLetterType(letterType: string): letterType is HrLetterType {
  return HR_LETTER_DEFS.some((d) => d.id === letterType);
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
] as const;

export function formatLetterDate(dateStr?: string | null): string {
  if (!dateStr) return '—';
  const match = String(dateStr).trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return String(dateStr);
  const year = match[1];
  const monthIdx = parseInt(match[2], 10) - 1;
  const day = parseInt(match[3], 10);
  if (monthIdx < 0 || monthIdx > 11 || !Number.isFinite(day)) return String(dateStr);
  return `${day} ${MONTH_NAMES[monthIdx]} ${year}`;
}

export function formatShortLetterDate(dateStr?: string | null): string {
  if (!dateStr) return '—';
  const match = String(dateStr).trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return String(dateStr);
  return `${match[3]}-${match[2]}-${match[1]}`;
}

export function formatCurrencyAmount(amount: number | string | null | undefined, currency = 'PKR'): string {
  const num = Number(amount ?? 0);
  const safe = Number.isFinite(num) ? num : 0;
  return `${currency} ${safe.toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

export function calculateServiceDuration(
  startDateStr?: string | null,
  endDateStr?: string | null
): { years: number; months: number; days: number; label: string } {
  const sMatch = String(startDateStr || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!sMatch) return { years: 0, months: 0, days: 0, label: '—' };

  const start = new Date(Date.UTC(Number(sMatch[1]), Number(sMatch[2]) - 1, Number(sMatch[3])));
  let end: Date;
  const eMatch = String(endDateStr || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (eMatch) {
    end = new Date(Date.UTC(Number(eMatch[1]), Number(eMatch[2]) - 1, Number(eMatch[3])));
  } else {
    const now = new Date();
    end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  }

  if (end.getTime() < start.getTime()) {
    return { years: 0, months: 0, days: 0, label: '0 Days' };
  }

  let years = end.getUTCFullYear() - start.getUTCFullYear();
  let months = end.getUTCMonth() - start.getUTCMonth();
  let days = end.getUTCDate() - start.getUTCDate();

  if (days < 0) {
    months -= 1;
    const prevMonthDays = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), 0)).getUTCDate();
    days += prevMonthDays;
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }

  const parts: string[] = [];
  if (years > 0) parts.push(`${years} ${years === 1 ? 'Year' : 'Years'}`);
  if (months > 0) parts.push(`${months} ${months === 1 ? 'Month' : 'Months'}`);
  if (days > 0 || parts.length === 0) parts.push(`${days} ${days === 1 ? 'Day' : 'Days'}`);

  return { years, months, days, label: parts.join(', ') };
}

export function buildLetterRefNumber(
  companyCode: string | null | undefined,
  formCode: string,
  empCode: string | null | undefined,
  issueDate?: string | null
): string {
  const comp = (companyCode || 'HR').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6) || 'HR';
  const yearMatch = String(issueDate || '').match(/^(\d{4})/);
  const year = yearMatch ? yearMatch[1] : String(new Date().getFullYear());
  const emp = String(empCode || 'EMP').replace(/[^A-Za-z0-9-]/g, '').slice(0, 16) || 'EMP';
  return `${comp}/${formCode}/${year}/${emp}`;
}

export interface ConfirmationSalaryRevision {
  previousSalary: number;
  revisedSalary: number;
  incrementAmount: number;
  incrementPercentage: number;
  hasIncrease: boolean;
  refNo: string | null;
  effectiveDate: string | null;
  reason: string | null;
  source: 'MANUAL' | 'RECORD' | 'CURRENT';
}

/**
 * Resolves the optional salary revision block for a Confirmation Letter.
 * Prefers valid manual overrides (single mode), then a saved increment/salary revision
 * record, and finally falls back to the employee's current gross salary.
 */
export function resolveConfirmationSalaryRevision(params: {
  currentGross: number;
  record?: {
    refNo?: string | null;
    effectiveDate?: string | null;
    previousSalary?: number;
    incrementAmount?: number;
    incrementPercentage?: number;
    revisedSalary?: number;
    reason?: string | null;
  } | null;
  manualPrevious?: string | number | null;
  manualRevised?: string | number | null;
}): ConfirmationSalaryRevision {
  const safeGross = Number.isFinite(Number(params.currentGross)) ? Math.max(0, Number(params.currentGross)) : 0;
  const parseOptionalAmount = (raw: string | number | null | undefined): number | null => {
    if (raw === null || raw === undefined) return null;
    const cleaned = String(raw).replace(/,/g, '').trim();
    if (!cleaned) return null;
    const n = Number(cleaned);
    return Number.isFinite(n) && n >= 0 ? n : null;
  };

  const overridePrev = parseOptionalAmount(params.manualPrevious);
  const overrideRev = parseOptionalAmount(params.manualRevised);

  if (overridePrev !== null || overrideRev !== null) {
    const previousSalary = overridePrev ?? Number(params.record?.previousSalary || safeGross);
    const revisedSalary = overrideRev ?? Number(params.record?.revisedSalary || safeGross);
    const incrementAmount = Math.round((revisedSalary - previousSalary) * 100) / 100;
    const incrementPercentage =
      previousSalary > 0 ? Math.round((incrementAmount / previousSalary) * 10000) / 100 : 0;
    return {
      previousSalary,
      revisedSalary,
      incrementAmount,
      incrementPercentage,
      hasIncrease: incrementAmount > 0,
      refNo: params.record?.refNo || null,
      effectiveDate: params.record?.effectiveDate || null,
      reason: params.record?.reason || 'Confirmation Salary Revision',
      source: 'MANUAL',
    };
  }

  if (params.record && (Number(params.record.revisedSalary) > 0 || Number(params.record.previousSalary) > 0)) {
    const previousSalary = Number(params.record.previousSalary || safeGross);
    const revisedSalary = Number(params.record.revisedSalary || safeGross);
    const incrementAmount =
      Number.isFinite(Number(params.record.incrementAmount)) && Number(params.record.incrementAmount) !== 0
        ? Number(params.record.incrementAmount)
        : Math.round((revisedSalary - previousSalary) * 100) / 100;
    const incrementPercentage =
      Number.isFinite(Number(params.record.incrementPercentage)) && Number(params.record.incrementPercentage) !== 0
        ? Number(params.record.incrementPercentage)
        : previousSalary > 0
        ? Math.round((incrementAmount / previousSalary) * 10000) / 100
        : 0;
    return {
      previousSalary,
      revisedSalary,
      incrementAmount,
      incrementPercentage,
      hasIncrease: incrementAmount > 0,
      refNo: params.record.refNo || null,
      effectiveDate: params.record.effectiveDate || null,
      reason: params.record.reason || null,
      source: 'RECORD',
    };
  }

  return {
    previousSalary: safeGross,
    revisedSalary: safeGross,
    incrementAmount: 0,
    incrementPercentage: 0,
    hasIncrease: false,
    refNo: null,
    effectiveDate: null,
    reason: null,
    source: 'CURRENT',
  };
}

export function resolvePronouns(gender?: string | null): {
  salutation: string;
  subject: string;
  subjectCap: string;
  object: string;
  possessive: string;
  possessiveCap: string;
  childOf: string;
} {
  const g = String(gender || '').trim().toLowerCase();
  if (g === 'female' || g === 'f') {
    return {
      salutation: 'Ms.',
      subject: 'she',
      subjectCap: 'She',
      object: 'her',
      possessive: 'her',
      possessiveCap: 'Her',
      childOf: 'd/o',
    };
  }
  if (g === 'male' || g === 'm') {
    return {
      salutation: 'Mr.',
      subject: 'he',
      subjectCap: 'He',
      object: 'him',
      possessive: 'his',
      possessiveCap: 'His',
      childOf: 's/o',
    };
  }
  return {
    salutation: '',
    subject: 'they',
    subjectCap: 'They',
    object: 'them',
    possessive: 'their',
    possessiveCap: 'Their',
    childOf: 's/o / d/o',
  };
}

export function escapeHtmlText(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface AppointmentClause {
  number: number;
  title: string;
  body: string;
}

export function getAppointmentStandardClauses(params: {
  companyName: string;
  locationName: string;
  probationMonths?: number;
  noticePeriodDays?: number;
}): AppointmentClause[] {
  const prob = params.probationMonths ?? 3;
  const notice = params.noticePeriodDays ?? 30;
  return [
    {
      number: 1,
      title: 'Position, Duties & Reporting',
      body: `You will initially be posted at ${params.locationName || 'Head Office / Plant'} and shall perform such duties and responsibilities as may be assigned by management from time to time. The company reserves the right to transfer your services to any department, plant, branch, or affiliated entity based on operational requirements.`,
    },
    {
      number: 2,
      title: 'Probation & Confirmation',
      body: `Your appointment is subject to a probationary period of ${prob} month${prob === 1 ? '' : 's'} from the date of joining, which may be extended at management's discretion. Upon satisfactory completion of probation and performance evaluation, your employment will be confirmed in writing.`,
    },
    {
      number: 3,
      title: 'Working Hours, Attendance & Weekly Off',
      body: `You shall observe the scheduled shift timings, biometric attendance policy, and weekly rest day(s) applicable to your assigned department and location. Punctuality and adherence to attendance guidelines are mandatory conditions of employment.`,
    },
    {
      number: 4,
      title: 'Compensation, Payroll & Statutory Deductions',
      body: `Your monthly remuneration package is detailed in Schedule A. All payments are subject to applicable statutory deductions including Income Tax withholding, EOBI, PESSI, and any authorized recoveries under prevailing laws of Pakistan and company policy.`,
    },
    {
      number: 5,
      title: 'Leave Entitlement & Public Holidays',
      body: `You shall be entitled to annual, casual, sick, and gazetted public holidays in accordance with company policy and applicable labor laws, prorated during the first year of service and subject to prior approval from your line manager.`,
    },
    {
      number: 6,
      title: 'Confidentiality, Data Protection & Intellectual Property',
      body: `During and after your employment with ${params.companyName}, you shall maintain strict confidentiality regarding trade secrets, production processes, pricing, client lists, employee records, and proprietary business data. All work product created during employment shall remain the exclusive property of the company.`,
    },
    {
      number: 7,
      title: 'Conflict of Interest & Code of Conduct',
      body: `You shall devote your full working time and attention exclusively to the business of ${params.companyName} and shall not engage in any external employment, consultancy, or competing business activity without prior written consent from management.`,
    },
    {
      number: 8,
      title: 'Notice Period, Separation & Handover',
      body: `During probation, employment may be terminated by either party upon 7 days' written notice or pay in lieu thereof. Following confirmation, either party may terminate employment by providing ${notice} days' prior written notice or salary in lieu of notice, subject to full clearance and handover of all company assets and records.`,
    },
    {
      number: 9,
      title: 'Medical Fitness, Background Verification & Policy Compliance',
      body: `This appointment remains conditional upon satisfactory verification of your academic credentials, CNIC, prior employment references, and medical fitness, as well as compliance with the company's HR policies, HSE guidelines, and disciplinary code. Any misrepresentation of facts may result in immediate termination.`,
    },
    {
      number: 10,
      title: 'Governing Law & Acceptance',
      body: `This letter and the terms herein shall be governed by the applicable labor and employment laws of Pakistan. Please sign and return the duplicate copy of this Appointment Letter within 7 working days to signify your unconditional acceptance of these terms.`,
    },
  ];
}

export function getConfirmationStandardClauses(params: {
  companyName: string;
  noticePeriodDays?: number;
}): AppointmentClause[] {
  const notice = params.noticePeriodDays ?? 30;
  return [
    {
      number: 1,
      title: 'Employment Status',
      body: `Your status is updated from Probationary to Confirmed / Regular Employee of ${params.companyName}.`,
    },
    {
      number: 2,
      title: 'Leave & Benefits Eligibility',
      body: `You are eligible for all regular employee benefits, annual/casual/sick leave entitlements, and statutory protections as defined in the prevailing HR policy.`,
    },
    {
      number: 3,
      title: 'Notice Period',
      body: `Following confirmation, either party may terminate this employment by providing ${notice} days' prior written notice or gross salary in lieu thereof, subject to full clearance and handover.`,
    },
    {
      number: 4,
      title: 'Other Terms & Conditions',
      body: `All other terms and conditions stated in your original Appointment Letter and the Company Employee Handbook shall continue to remain in full force and effect.`,
    },
  ];
}

export function getTransferStandardClauses(noticeDays = 7): AppointmentClause[] {
  return [
    {
      number: 1,
      title: 'Handover & Charge Relinquishment',
      body: `You are advised to complete an orderly handover of all pending tasks, files, credentials, and assigned company assets to your current line manager or designated successor prior to relinquishing charge.`,
    },
    {
      number: 2,
      title: 'Reporting Timeline',
      body: `You are directed to report to your new department/location/reporting manager on the effective date stated above (or within ${noticeDays} days if relocation applies).`,
    },
    {
      number: 3,
      title: 'Continuity of Service',
      body: `Your length of service, accumulated benefits, and all other terms and conditions of employment shall remain unchanged and continuous unless specifically revised in writing.`,
    },
  ];
}

export function sanitizeWordFilename(base: string): string {
  return (
    String(base || 'HR_Letter')
      .replace(/[^A-Za-z0-9_-]+/g, '_')
      .replace(/_{2,}/g, '_')
      .replace(/^_|_$/g, '')
      .slice(0, 80) || 'HR_Letter'
  );
}

/**
 * Wraps the rendered report HTML inside a Word-compatible HTML envelope (with print
 * page-break styles so multi-page letters remain intact in Microsoft Word).
 * Note: callers pass safe already-rendered DOM innerHTML from our own React sheet
 * without untrusted external script tags.
 */
export function buildWordDocumentHtml(title: string, bodyInnerHtml: string): string {
  const safeTitle = escapeHtmlText(title);
  return `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office"
      xmlns:w="urn:schemas-microsoft-com:office:word"
      xmlns="http://www.w3.org/TR/REC-html40">
<head>
<meta charset="utf-8" />
<title>${safeTitle}</title>
<style>
  @page { size: A4 portrait; margin: 15mm 14mm; }
  body { font-family: Calibri, Arial, sans-serif; font-size: 11pt; color: #111827; line-height: 1.45; }
  table { border-collapse: collapse; width: 100%; margin: 8pt 0; }
  th, td { border: 1px solid #475569; padding: 5pt 7pt; font-size: 9.5pt; text-align: left; }
  th { background-color: #f1f5f9; font-weight: bold; }
  .pdf-avoid-break { page-break-inside: avoid; break-inside: avoid; }
  .pdf-page-break-before { page-break-before: always; break-before: page; }
  tr { page-break-inside: avoid; break-inside: avoid; }
  p { margin: 6pt 0; text-align: justify; }
</style>
</head>
<body>${bodyInnerHtml}</body>
</html>`;
}
