export type ComplianceSubView =
  | 'dashboard'
  | 'overview'
  | 'legal-register'
  | 'applicability-matrix'
  | 'eobi'
  | 'social-security'
  | 'income-tax'
  | 'professional-tax'
  | 'labour-laws'
  | 'minimum-wage'
  | 'working-hours-overtime'
  | 'leave-compliance'
  | 'child-labour'
  | 'contracts-compliance'
  | 'statutory-registers'
  | 'government-notices'
  | 'labour-inspections'
  | 'legal-cases'
  | 'compliance-calendar'
  | 'documents'
  | 'reports'
  | 'settings';

export interface ComplianceJurisdiction {
  id: string;
  code: string;
  name: string;
  country: string;
  description?: string | null;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface ComplianceEstablishment {
  id: string;
  companyId: string;
  companyName?: string;
  locationId?: string | null;
  locationName?: string | null;
  establishmentCode: string;
  establishmentName: string;
  establishmentType: 'MANUFACTURING_PLANT' | 'COMMERCIAL_ESTABLISHMENT' | 'RETAIL_SHOP' | 'OFFICE' | 'WAREHOUSE' | 'OTHER';
  jurisdictionCode: string;
  businessActivity?: string | null;
  factoryRegistrationNo?: string | null;
  labourDeptRegNo?: string | null;
  eobiRegNo?: string | null;
  socialSecurityRegNo?: string | null;
  socialSecurityInstitution: string;
  professionalTaxRegNo?: string | null;
  fbrNtn?: string | null;
  fbrStrn?: string | null;
  standingOrdersApplicable: boolean;
  factoryActApplicable: boolean;
  shopsActApplicable: boolean;
  effectiveDate?: string | null;
  status: string;
  notes?: string | null;
}

export interface ComplianceLegalRegisterItem {
  id: string;
  lawActName: string;
  rulesRegulations?: string | null;
  category: string;
  issuingAuthority: string;
  jurisdictionCode: string;
  relevantSectionRule?: string | null;
  gazetteReference?: string | null;
  publicationDate?: string | null;
  commencementDate?: string | null;
  effectiveDate: string;
  expiryDate?: string | null;
  complianceRequirement: string;
  responsibleDepartment: string;
  complianceFrequency: string;
  verificationStatus: string;
  lastReviewedDate?: string | null;
  reviewedByUserId?: string | null;
  documentUrl?: string | null;
  notes?: string | null;
}

export interface ComplianceApplicabilityRule {
  id: string;
  ruleName: string;
  legalRegisterId?: string | null;
  lawActName?: string | null;
  category?: string | null;
  companyId?: string | null;
  companyName?: string | null;
  establishmentType: string;
  jurisdictionCode: string;
  employeeCategory: string;
  complianceTest: string;
  thresholdValue?: string | null;
  thresholdUnit?: string | null;
  effectiveFrom: string;
  effectiveTo?: string | null;
  severity: string;
  isExempted: boolean;
  exemptionReason?: string | null;
  isActive: boolean;
}

export interface CompliancePaymentReference {
  id: string;
  companyId: string;
  companyName?: string;
  establishmentId?: string | null;
  establishmentName?: string | null;
  statutoryCategory: 'EOBI' | 'SOCIAL_SECURITY' | 'INCOME_TAX' | 'PROFESSIONAL_TAX';
  fiscalYear?: string | null;
  periodMonth: string;
  bankName?: string | null;
  challanNumber?: string | null;
  cprOrRefNumber?: string | null;
  paymentDate?: string | null;
  dueDate?: string | null;
  calculatedLiability: string;
  amountPaid: string;
  varianceAmount: string;
  paymentEvidenceUrl?: string | null;
  reconciliationStatus: 'RECONCILED' | 'VARIANCE_DETECTED' | 'PENDING_VERIFICATION' | 'UNPAID' | 'PARTIAL';
  notes?: string | null;
}

export interface ComplianceGovernmentNotice {
  id: string;
  noticeReferenceNo: string;
  issuingAuthority: string;
  companyId: string;
  companyName?: string;
  establishmentId?: string | null;
  establishmentName?: string | null;
  noticeType: string;
  dateIssued?: string | null;
  dateReceived: string;
  responseDueDate: string;
  subject: string;
  relevantLaw?: string | null;
  noticeDescription: string;
  responsibleDepartment: string;
  status: 'RECEIVED' | 'UNDER_REVIEW' | 'RESPONSE_DRAFTED' | 'RESPONSE_SUBMITTED' | 'ACKNOWLEDGEMENT_RECEIVED' | 'RESOLVED' | 'CLOSED' | 'ESCALATED';
  responseDetails?: string | null;
  responseSubmissionDate?: string | null;
  submissionReference?: string | null;
  acknowledgementProofUrl?: string | null;
  noticeDocumentUrl?: string | null;
  closureDate?: string | null;
}

export interface ComplianceLabourInspection {
  id: string;
  inspectionReference: string;
  inspectingAuthority: string;
  inspectorName?: string | null;
  inspectorDesignation?: string | null;
  inspectionDate: string;
  companyId?: string;
  companyName?: string;
  establishmentId?: string | null;
  establishmentName?: string | null;
  inspectionType: string;
  areasInspected?: string | null;
  observations?: string | null;
  nonComplianceFindings?: string | null;
  targetCompletionDate?: string | null;
  status: 'SCHEDULED' | 'IN_PROGRESS' | 'FINDINGS_ISSUED' | 'ACTION_PLAN_SUBMITTED' | 'CLEARED' | 'CLOSED';
  reportDocumentUrl?: string | null;
}

export interface ComplianceCorrectiveAction {
  id: string;
  inspectionId?: string | null;
  noticeId?: string | null;
  companyId?: string;
  companyName?: string;
  findingDescription: string;
  riskSeverity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  requiredAction: string;
  targetDate: string;
  completionDate?: string | null;
  status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'VERIFIED' | 'OVERDUE';
  evidenceOfCorrection?: string | null;
  evidenceDocumentUrl?: string | null;
}

export interface ComplianceLegalCase {
  id: string;
  caseReference: string;
  caseTitle: string;
  caseType: string;
  courtAuthority: string;
  jurisdiction: string;
  legalCounsel?: string | null;
  filingDate: string;
  caseSubject: string;
  financialExposure: string;
  currentStatus: string;
  nextHearingDate?: string | null;
  ordersJudgmentsSummary?: string | null;
  requiredActions?: string | null;
  companyName?: string;
  employeeName?: string | null;
}

export interface ComplianceCalendarEvent {
  id: string;
  obligationTitle: string;
  statutoryCategory: string;
  applicableLaw?: string | null;
  companyName?: string;
  frequency: string;
  periodIdentifier?: string | null;
  dueDate: string;
  responsibleDepartment: string;
  status: 'UPCOMING' | 'DUE_SOON' | 'DUE' | 'IN_PROGRESS' | 'SUBMITTED' | 'PAID' | 'COMPLETED' | 'OVERDUE' | 'EXEMPTED';
  submissionReference?: string | null;
  paymentReference?: string | null;
  amount?: string | null;
  completionDate?: string | null;
  notes?: string | null;
}

export interface ComplianceDashboardStats {
  complianceScore: number;
  riskLevel: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  totalEstablishments: number;
  totalJurisdictions: number;
  totalLaws: number;
  totalApplicableRules: number;
  pendingNotices: number;
  openInspections: number;
  pendingCapas: number;
  overdueCapas: number;
  openLegalCases: number;
  totalFinancialExposure: number;
  overdueObligations: number;
  upcomingDeadlines: number;
  reconciledPayments: number;
  unreconciledPayments: number;
  totalStatutoryDeposits: number;
  underAgeEmployeesCount: number;
  adolescentEmployeesCount: number;
  categoryCounts: Record<string, number>;
}

export interface ComplianceSettings {
  id?: string;
  companyId?: string | null;
  defaultMinimumWagePunjab: number | string;
  defaultMinimumWageKp: number | string;
  defaultMinimumWageIct: number | string;
  maxDailyWorkingHoursFactory: number;
  maxWeeklyWorkingHoursFactory: number;
  maxDailyWorkingHoursCommercial: number;
  maxWeeklyWorkingHoursCommercial: number;
  minimumEmploymentAge: number;
  hazardousWorkMinimumAge: number;
  overtimeMultiplierStandard: number | string;
  calendarAlertDaysJson?: string;
}
