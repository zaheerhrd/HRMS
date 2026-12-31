export type BenefitCategoryCode =
  | 'MEDICAL'
  | 'HEALTH_INSURANCE'
  | 'LIFE_INSURANCE'
  | 'PROVIDENT_FUND'
  | 'GRATUITY'
  | 'BONUS'
  | 'INCENTIVE'
  | 'FUEL_ALLOWANCE'
  | 'MOBILE_ALLOWANCE'
  | 'TRAVEL_ALLOWANCE'
  | 'WELFARE_OTHER';

export type TaxTreatmentType = 'TAXABLE' | 'EXEMPT' | 'PARTIALLY_TAXABLE' | 'REQUIRES_REVIEW';

export type BenefitPaymentFrequency =
  | 'MONTHLY'
  | 'ANNUAL'
  | 'BI_ANNUAL'
  | 'PER_CLAIM'
  | 'UPON_SEPARATION'
  | 'ONE_TIME';

export type BenefitCalculationMethod =
  | 'FIXED_AMOUNT'
  | 'PERCENTAGE_OF_BASIC'
  | 'PERCENTAGE_OF_GROSS'
  | 'REIMBURSEMENT_CAP'
  | 'FORMULA'
  | 'NON_MONETARY';

export type InsuranceType =
  | 'GROUP_HEALTH'
  | 'HOSPITALIZATION'
  | 'ACCIDENT'
  | 'LIFE'
  | 'OPD_SPECIAL';

export type BenefitClaimStatus =
  | 'SUBMITTED'
  | 'VERIFIED'
  | 'APPROVED'
  | 'PARTIALLY_APPROVED'
  | 'REJECTED'
  | 'PAYROLL_POSTED'
  | 'PAID';

export type BenefitSubView =
  | 'dashboard'
  | 'categories'
  | 'policies'
  | 'eligibility'
  | 'enrolments'
  | 'medical'
  | 'insurance'
  | 'life-insurance'
  | 'provident-fund'
  | 'gratuity'
  | 'bonus'
  | 'incentives'
  | 'fuel'
  | 'mobile'
  | 'travel'
  | 'welfare-other'
  | 'claims'
  | 'approvals'
  | 'payments'
  | 'history'
  | 'reports'
  | 'settings';

export interface BenefitCategory {
  id: string;
  companyId?: string | null;
  categoryCode: BenefitCategoryCode | string;
  categoryName: string;
  description?: string | null;
  isTaxableDefault: boolean;
  taxTreatment: TaxTreatmentType | string;
  payrollIntegrationType: 'EARNING' | 'DEDUCTION' | 'REIMBURSEMENT' | 'STATUTORY' | 'NON_MONETARY' | 'OFF_CYCLE';
  salaryComponentCode?: string | null;
  isActive: boolean;
  displayOrder: number;
  policyCount?: number;
  enrolmentCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface BenefitPolicy {
  id: string;
  companyId?: string | null;
  categoryId?: string | null;
  categoryCode: BenefitCategoryCode | string;
  policyCode: string;
  policyName: string;
  description?: string | null;
  eligibilityCriteria?: string | null;
  eligibleGrades: string;
  eligibleDepartments: string;
  eligibleEmployeeCategories: string;
  eligibleEmploymentTypes: string;
  minServiceMonths: number;
  requiresConfirmation: boolean;
  calculationMethod: BenefitCalculationMethod;
  monetaryValue: number;
  percentage: number;
  annualLimit: number;
  employerContributionRate: number;
  employeeContributionRate: number;
  employerContributionFixed: number;
  employeeContributionFixed: number;
  paymentFrequency: BenefitPaymentFrequency;
  taxTreatment: TaxTreatmentType;
  taxExemptionLimit: number;
  effectiveStartDate: string;
  effectiveEndDate?: string | null;
  requiresApproval: boolean;
  supportingDocsRequired?: string | null;
  status: 'ACTIVE' | 'INACTIVE' | 'DRAFT' | 'SUPERSEDED' | string;
  remarks?: string | null;
  enrolledCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface EmployeeBenefitEligibility {
  id: string;
  companyId?: string | null;
  employeeId: string;
  employeeCode?: string;
  employeeName?: string;
  departmentName?: string;
  designationName?: string;
  gradeName?: string;
  policyId: string;
  policyCode?: string;
  policyName?: string;
  categoryCode: BenefitCategoryCode | string;
  isEligible: boolean;
  isEnrolled?: boolean;
  serviceMonths?: number;
  minServiceMonthsRequired?: number;
  eligibilityReason?: string | null;
  ineligibilityReason?: string | null;
  calculatedEntitlement: number;
  effectiveFrom: string;
  effectiveTo?: string | null;
  lastEvaluatedAt?: string;
  status: string;
  createdAt: string;
}

export interface EmployeeBenefitEnrolment {
  id: string;
  companyId?: string | null;
  employeeId: string;
  employeeCode?: string;
  employeeName?: string;
  departmentName?: string;
  designationName?: string;
  policyId: string;
  policyCode?: string;
  policyName?: string;
  categoryCode?: string;
  enrolmentNumber: string;
  enrolmentDate: string;
  coverageStartDate: string;
  coverageEndDate?: string | null;
  optedAmount: number;
  employeeContribution: number;
  employerContribution: number;
  dependantCount: number;
  status: 'ACTIVE' | 'PENDING_APPROVAL' | 'SUSPENDED' | 'TERMINATED' | string;
  approvedBy?: string | null;
  approvedByName?: string | null;
  approvedAt?: string | null;
  remarks?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface InsurancePolicy {
  id: string;
  companyId?: string | null;
  policyNumber: string;
  insuranceProvider: string;
  insuranceType: InsuranceType | string;
  policyName: string;
  startDate: string;
  endDate: string;
  totalCoverageAmount?: number | null;
  coveragePerEmployee?: number | null;
  annualPremiumPerEmployee?: number | null;
  employerContributionPercent: number;
  employeeContributionPercent: number;
  exclusions?: string | null;
  renewalDate?: string | null;
  policyDocUrl?: string | null;
  contactPerson?: string | null;
  contactPhone?: string | null;
  contactEmail?: string | null;
  status: 'ACTIVE' | 'EXPIRED' | 'RENEWED' | string;
  isActive?: boolean;
  enrolledCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface EmployeeInsuranceEnrolment {
  id: string;
  insurancePolicyId: string;
  policyNumber?: string;
  policyName?: string;
  insuranceProvider?: string;
  insuranceType?: string;
  employeeId: string;
  employeeCode?: string;
  employeeName?: string;
  departmentName?: string;
  certificateNumber?: string | null;
  enrolmentDate: string;
  sumInsured: number;
  premiumEmployeeShare: number;
  premiumEmployerShare: number;
  coverageStatus: 'ACTIVE' | 'SUSPENDED' | 'CANCELLED' | 'CLAIMED' | string;
  status?: string;
  healthCardNumber?: string | null;
  insuranceCardNumber?: string | null;
  cardIssuanceDate?: string | null;
  cardExpiryDate?: string | null;
  dependants?: InsuranceDependant[];
  createdAt: string;
  updatedAt: string;
}

export interface InsuranceDependant {
  id: string;
  enrolmentId: string;
  employeeId: string;
  dependantName: string;
  fullName?: string;
  relationship: 'SPOUSE' | 'CHILD' | 'PARENT' | string;
  gender?: string | null;
  dateOfBirth?: string | null;
  cnicOrBForm?: string | null;
  coverageLimit?: number | null;
  status: string;
  createdAt: string;
}

export interface InsuranceNominee {
  id: string;
  employeeId: string;
  employeeCode?: string;
  employeeName?: string;
  policyType: 'LIFE_INSURANCE' | 'PROVIDENT_FUND' | 'GRATUITY' | string;
  nomineeName: string;
  relationship: string;
  cnicNumber: string;
  nomineeCnic?: string;
  sharePercentage: number;
  dateOfBirth?: string | null;
  isMinor: boolean;
  guardianName?: string | null;
  contactNumber?: string | null;
  address?: string | null;
  isVerified: boolean;
  status: string;
  createdAt: string;
}

export interface ProvidentFundPolicy {
  id: string;
  companyId?: string | null;
  schemeName: string;
  schemeCode: string;
  registrationNumber?: string | null;
  employeeContributionRate: number;
  employerContributionRate: number;
  salaryBasis: 'BASIC_SALARY' | 'GROSS_SALARY' | string;
  minServiceMonthsForEmployerShare: number;
  vestingScheduleJson?: string | null;
  annualInterestRate: number;
  allowLoanAgainstPf: boolean;
  maxLoanPercentOfEmployeeBalance: number;
  effectiveDate: string;
  status: string;
  createdAt: string;
}

export interface ProvidentFundEnrolment {
  id: string;
  companyId?: string | null;
  employeeId: string;
  employeeCode?: string;
  employeeName?: string;
  departmentName?: string;
  designationName?: string;
  pfAccountNumber: string;
  membershipNumber?: string;
  enrolmentDate: string;
  currentEmployeeBalance: number;
  employeeBalance?: number;
  currentEmployerBalance: number;
  employerBalance?: number;
  currentInterestBalance: number;
  profitAccrued?: number;
  totalPfBalance: number;
  vestedPercentage?: number;
  status: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProvidentFundLedger {
  id: string;
  enrolmentId: string;
  employeeId: string;
  employeeCode?: string;
  employeeName?: string;
  transactionDate: string;
  transactionType:
    | 'MONTHLY_CONTRIBUTION'
    | 'INTEREST_CREDIT'
    | 'WITHDRAWAL_ADVANCE'
    | 'LOAN_REPAYMENT'
    | 'FINAL_SETTLEMENT'
    | 'OPENING_BALANCE'
    | 'MANUAL_ADJUSTMENT'
    | string;
  payrollPeriodId?: string | null;
  payrollBatchCode?: string | null;
  salaryMonth?: string | null;
  basicSalarySubjectToPf?: number;
  employeeContribution: number;
  employerContribution: number;
  totalTransactionAmount?: number;
  interestAmount: number;
  withdrawalAmount: number;
  balanceAfterTransaction: number;
  cumulativeBalanceAfter?: number;
  remarks?: string | null;
  referenceNumber?: string | null;
  createdAt: string;
}

export interface ProvidentFundWithdrawalRequest {
  id: string;
  enrolmentId: string;
  employeeId: string;
  employeeCode?: string;
  employeeName?: string;
  departmentName?: string;
  requestNumber?: string;
  requestType: 'NON_REFUNDABLE_WITHDRAWAL' | 'REFUNDABLE_LOAN' | 'FINAL_SETTLEMENT' | string;
  withdrawalType?: string;
  requestedAmount: number;
  approvedAmount: number;
  repaymentInstallments?: number;
  monthlyDeductionAmount?: number;
  reason?: string | null;
  status: 'SUBMITTED' | 'UNDER_REVIEW' | 'APPROVED' | 'REJECTED' | 'DISBURSED' | string;
  approvedBy?: string | null;
  approvedByName?: string | null;
  approvedAt?: string | null;
  disbursedDate?: string | null;
  remarks?: string | null;
  createdAt: string;
}

export interface GratuityPolicy {
  id: string;
  companyId?: string | null;
  policyCode: string;
  policyName: string;
  applicableJurisdiction: string;
  minServiceYears: number;
  daysPerYearOfService: number;
  wageCalculationBasis: 'LAST_DRAWN_BASIC' | 'LAST_DRAWN_GROSS' | string;
  proratePartialYears: boolean;
  effectiveStartDate: string;
  status: string;
  remarks?: string | null;
  createdAt: string;
}

export interface GratuityCalculation {
  id: string;
  companyId?: string | null;
  employeeId: string;
  employeeCode?: string;
  employeeName?: string;
  departmentName?: string;
  designationName?: string;
  policyId?: string | null;
  policyName?: string;
  calculationType: 'PERIODIC_LIABILITY_ESTIMATE' | 'SEPARATION_FINAL_SETTLEMENT' | string;
  joiningDate: string;
  calculationDate: string;
  completedYears: number;
  fractionalMonths?: number;
  totalServiceDays?: number;
  taxExemptPortion?: number;
  lastDrawnBasicSalary: number;
  dailyWageRate: number;
  formulaApplied?: string | null;
  estimatedGratuityAmount: number;
  approvedGratuityAmount?: number | null;
  status: 'ACCRUED_LIABILITY' | 'PENDING_APPROVAL' | 'APPROVED_ENTITLEMENT' | 'SETTLED_IN_SEPARATION' | 'PAID' | string;
  settledDate?: string | null;
  remarks?: string | null;
  createdAt: string;
}

export interface IncentiveScheme {
  id: string;
  companyId?: string | null;
  schemeCode: string;
  schemeName: string;
  schemeType: 'PRODUCTION_TARGET' | 'QUALITY_YIELD' | 'SALES_TARGET' | 'ATTENDANCE_PUNCTUALITY' | 'KPI_PERFORMANCE' | string;
  frequency?: string;
  description?: string | null;
  targetDepartment?: string | null;
  departmentName?: string;
  metricName: string;
  targetValue: number;
  baseTargetValue?: number;
  unitOfMeasure?: string;
  thresholdPercent: number;
  ratePerUnitAboveTarget?: number | null;
  rewardRatePerUnit?: number | null;
  fixedBonusAtTarget?: number | null;
  maxIncentiveCap?: number | null;
  effectiveStartDate: string;
  effectiveEndDate?: string | null;
  status: string;
  createdAt: string;
}

export interface EmployeeIncentiveResult {
  id: string;
  schemeId: string;
  schemeName?: string;
  schemeType?: string;
  employeeId: string;
  employeeCode?: string;
  employeeName?: string;
  departmentName?: string;
  periodMonth: string;
  payrollMonth?: string;
  targetValue: number;
  actualValue: number;
  achievementPercent: number;
  achievementPercentage?: number;
  calculatedIncentive: number;
  calculatedIncentiveAmount?: number;
  approvedIncentive: number;
  status: 'PENDING_APPROVAL' | 'APPROVED' | 'PROCESSED_IN_PAYROLL' | 'REJECTED' | string;
  approvedBy?: string | null;
  approvedByName?: string | null;
  remarks?: string | null;
  createdAt: string;
}

export interface BenefitClaim {
  id: string;
  companyId?: string | null;
  employeeId: string;
  employeeCode?: string;
  employeeName?: string;
  departmentName?: string;
  designationName?: string;
  claimReference: string;
  categoryCode: BenefitCategoryCode | string;
  policyId?: string | null;
  policyName?: string;
  claimDate: string;
  claimedAmount: number;
  approvedAmount: number;
  rejectedAmount: number;
  patientOrBeneficiaryName?: string | null;
  serviceProvider?: string | null;
  invoiceNumber?: string | null;
  payrollBatchId?: string | null;
  expenseDate: string;
  expenseDescription: string;
  diagnosisOrReason?: string | null;
  receiptNumbers?: string | null;
  receiptDocsUrl?: string | null;
  paymentMethod: 'PAYROLL_REIMBURSEMENT' | 'DIRECT_BANK_TRANSFER' | 'CASH_VOUCHER' | string;
  status: BenefitClaimStatus | string;
  verifiedBy?: string | null;
  verifiedByName?: string | null;
  verifiedAt?: string | null;
  approvedBy?: string | null;
  approvedByName?: string | null;
  approvedAt?: string | null;
  paymentDate?: string | null;
  remarks?: string | null;
  travelDetails?: TravelClaim | null;
  createdAt: string;
  updatedAt: string;
}

export interface TravelClaim {
  id?: string;
  claimId?: string;
  claimReference?: string;
  employeeId?: string;
  employeeCode?: string;
  employeeName?: string;
  travelPurpose?: string;
  travelType?: 'LOCAL_CONVEYANCE' | 'OUTSTATION_DOMESTIC' | 'INTERNATIONAL_BUSINESS' | string;
  travelMode?: string;
  originCity?: string;
  destinationCity?: string;
  departureDate?: string;
  returnDate?: string | null;
  distanceKm?: number | null;
  modeOfTransport?: string | null;
  hotelExpenses?: number;
  dailyAllowanceDiem?: number;
  conveyanceExpenses?: number;
  mealExpenses?: number;
  totalClaimAmount?: number;
  approvedAmount?: number;
  status?: string;
  createdAt?: string;
}

export interface EmployeeBenefitHistoryItem {
  id: string;
  employeeId: string;
  employeeCode?: string;
  employeeName?: string;
  benefitName: string;
  categoryCode: string;
  eventType: string;
  eventDate: string;
  amount?: number | null;
  previousState?: string | null;
  newState?: string | null;
  notes?: string | null;
  referenceCode?: string | null;
  actionByUserName?: string | null;
  createdAt: string;
}

export interface BenefitsDashboardStats {
  totalActivePolicies: number;
  totalEnrolledEmployees: number;
  totalActiveBenefitsMonthlyCost: number;
  pendingClaimsCount: number;
  pendingClaimsAmount: number;
  totalProvidentFundLiability: number;
  totalGratuityAccruedLiability: number;
  insuranceCoveredCount: number;
  activeProvidentFundMembers?: number;
  categorySummary: {
    categoryCode: string;
    categoryName: string;
    policyCount: number;
    enrolmentCount: number;
    monthlyCost: number;
  }[];
  recentClaims: BenefitClaim[];
  urgentApprovals: {
    id: string;
    type: 'CLAIM' | 'ENROLMENT' | 'PF_WITHDRAWAL' | 'INCENTIVE' | 'GRATUITY';
    title: string;
    employeeName: string;
    amount: number;
    date: string;
  }[];
}
