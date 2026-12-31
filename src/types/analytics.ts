export type AnalyticsSubView =
  | 'hr-analytics'
  | 'management-dashboard'
  | 'kpi-dashboard'
  | 'employee-headcount'
  | 'dept-headcount'
  | 'manpower-cost'
  | 'attendance'
  | 'absenteeism'
  | 'overtime'
  | 'leave'
  | 'payroll'
  | 'turnover'
  | 'recruitment'
  | 'training'
  | 'performance'
  | 'disciplinary'
  | 'movement'
  | 'statutory'
  | 'report-builder'
  | 'scheduled-reports'
  | 'report-history'
  | 'analytics-settings';

export interface GlobalReportFilters {
  companyId?: string;
  locationId?: string;
  departmentId?: string;
  fiscalYearId?: string;
  payrollPeriodId?: string;
  fromDate?: string;
  toDate?: string;
  employmentType?: string;
  status?: string;
}

export interface ManagementDashboardData {
  workforce: {
    totalEmployees: number;
    activeEmployees: number;
    inactiveEmployees: number;
    probationEmployees: number;
    confirmedEmployees: number;
    permanentEmployees: number;
    contractEmployees: number;
    temporaryEmployees: number;
    newJoiners: number;
    totalSeparations: number;
    netChange: number;
  };
  attendance: {
    scheduledToday: number;
    presentToday: number;
    absentToday: number;
    lateToday: number;
    onLeaveToday: number;
    weeklyOffToday: number;
    attendanceRate: number;
    unplannedAbsenceRate: number;
    monthlyOTHours: number;
    monthlyOTCost: number;
  };
  financial: {
    grossPayroll: number;
    netPayroll: number;
    employerManpowerCost: number;
    totalAllowances: number;
    fuelAllowanceCost: number;
    overtimeCost: number;
    employerContributions: number;
    averageCostPerEmployee: number;
    costPerHead: number;
  };
  recruitment: {
    openVacancies: number;
    pendingRequisitions: number;
    activeCandidates: number;
    offersIssued: number;
    joinedCandidates: number;
    offerAcceptanceRate: number;
    avgTimeToFillDays: number;
  };
  development: {
    appraisalCompletionRate: number;
    activeCyclesCount: number;
    openPIPs: number;
    totalTrainingsConducted: number;
    employeesTrained: number;
    totalTrainingHours: number;
    mandatoryTrainingCompletionRate: number;
  };
  erAndDiscipline: {
    openERCases: number;
    openDisciplinaryCases: number;
    pendingShowCauses: number;
    pendingHearings: number;
    warningLettersIssued: number;
    avgResolutionDays: number;
  };
  compliance: {
    overallStatus: 'COMPLIANT' | 'NEEDS_ATTENTION' | 'CRITICAL_NON_COMPLIANT';
    compliancePercentage: number;
    activeObligationsCount: number;
    overdueObligationsCount: number;
    upcomingDeadlinesCount: number;
  };
  alerts: Array<{
    id: string;
    level: 'CRITICAL' | 'WARNING' | 'INFO';
    title: string;
    message: string;
    module: string;
    actionLink?: string;
    timestamp: string;
  }>;
}

export interface HRKpiDefinition {
  id: string;
  kpiCode: string;
  kpiName: string;
  description?: string | null;
  category: 'WORKFORCE' | 'ATTENDANCE' | 'PAYROLL' | 'TURNOVER' | 'RECRUITMENT' | 'TRAINING' | 'PERFORMANCE' | 'COMPLIANCE';
  formula: string;
  dataSource: string;
  frequency: 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'QUARTERLY' | 'ANNUALLY';
  targetValue: number;
  minimumAcceptable?: number | null;
  maximumValue?: number | null;
  measurementUnit: string;
  direction: 'HIGHER_IS_BETTER' | 'LOWER_IS_BETTER';
  responsibleDept?: string | null;
  responsiblePerson?: string | null;
  status: 'ACTIVE' | 'INACTIVE' | 'DRAFT';
  actualValue?: number | null;
  variance?: number | null;
  achievementPercentage?: number | null;
  previousPeriodValue?: number | null;
  ytdValue?: number | null;
  trend?: 'UP' | 'DOWN' | 'STABLE';
  performanceStatus?: 'ON_TARGET' | 'ABOVE_TARGET' | 'BELOW_TARGET' | 'CRITICAL' | 'DATA_UNAVAILABLE';
}

export interface HeadcountAnalyticsData {
  asOfDate: string;
  totalHeadcount: number;
  activeCount: number;
  inactiveCount: number;
  probationCount: number;
  confirmedCount: number;
  permanentCount: number;
  contractCount: number;
  temporaryCount: number;
  newJoinersCount: number;
  separationsCount: number;
  approachingRetirementCount: number;
  expiringContractsCount: number;
  byDepartment: Array<{
    departmentId: string;
    departmentName: string;
    count: number;
    active: number;
    probation: number;
    confirmed: number;
  }>;
  byLocation: Array<{
    locationId: string;
    locationName: string;
    count: number;
    active: number;
  }>;
  byGender: Array<{
    gender: string;
    count: number;
    percentage: number;
  }>;
  byEmploymentType: Array<{
    type: string;
    count: number;
    percentage: number;
  }>;
  byGrade: Array<{
    gradeName: string;
    count: number;
  }>;
  byTenure: Array<{
    bracket: string;
    count: number;
    percentage: number;
  }>;
}

export interface DepartmentHeadcountItem {
  departmentId: string;
  departmentName: string;
  locationName: string;
  hodName: string;
  actualHeadcount: number;
  budgetedHeadcount: number | null;
  variance: number | null;
  vacantPositions: number;
  staffingStatus: 'ON_BUDGET' | 'UNDERSTAFFED' | 'OVERSTAFFED' | 'NO_BUDGET_CONFIGURED';
  newJoiners: number;
  separations: number;
  sections: Array<{ sectionName: string; count: number }>;
  designations: Array<{ designationName: string; count: number }>;
  employees: Array<{
    id: string;
    employeeCode: string;
    fullName: string;
    designationName: string;
    gradeName: string;
    employmentStatus: string;
    joiningDate: string;
  }>;
}

export interface ManpowerCostData {
  currency: string;
  periodLabel: string;
  totalGrossSalary: number;
  totalNetSalaryPayable: number;
  totalBasicSalary: number;
  totalAllowances: number;
  totalFuelAllowance: number;
  totalOvertimePayment: number;
  totalBonuses: number;
  totalEmployerEOBI: number;
  totalEmployerSocialSecurity: number;
  totalEmployerProvidentFund: number;
  totalInsuranceCost: number;
  totalEmployerContributions: number;
  totalEmployerManpowerCost: number;
  totalEmployeeCount: number;
  averageCostPerEmployee: number;
  reconciliation: {
    grossPayroll: number;
    plusEmployerContributions: number;
    equalsTotalManpowerCost: number;
    netPayableReconciled: number;
  };
  byDepartmentCost: Array<{
    departmentId?: string;
    departmentName: string;
    employeeCount: number;
    grossSalary: number;
    netSalary: number;
    fuelAllowance: number;
    overtime: number;
    employerCost: number;
    costSharePercentage: number;
  }>;
  monthlyTrend: Array<{
    month: string;
    gross: number;
    net: number;
    employerCost: number;
    headcount: number;
  }>;
}

export interface AttendanceAnalyticsSummary {
  periodStart: string;
  periodEnd: string;
  totalScheduled: number;
  presentCount: number;
  absentCount: number;
  lateCount: number;
  halfDayCount: number;
  leaveCount: number;
  weeklyOffCount: number;
  holidayCount: number;
  missingPunchesCount: number;
  offDayWorkedCount?: number;
  totalWorkedHours?: number;
  avgWorkedHours?: number;
  totalLateMinutes?: number;
  attendanceRate: number;
  unplannedAbsenceRate: number;
  lateRate: number;
  departmentBreakdown: Array<{
    departmentId?: string;
    departmentName: string;
    scheduled: number;
    present: number;
    absent: number;
    late: number;
    halfDay?: number;
    missingPunches?: number;
    attendanceRate: number;
    unplannedAbsenceRate: number;
  }>;
  shiftBreakdown: Array<{
    shiftName: string;
    scheduled: number;
    present: number;
    absent: number;
    late: number;
    halfDay?: number;
  }>;
  frequentExceptions?: Array<{
    employeeId: string;
    employeeCode: string;
    fullName: string;
    departmentName: string;
    lateDays: number;
    avgLateMinutes: number;
    missingPunches: number;
    halfDays: number;
  }>;
  repeatedAbsenteeism: Array<{
    employeeId: string;
    employeeCode: string;
    fullName: string;
    departmentName: string;
    absentDays: number;
    consecutiveDays: number;
    unapprovedDays: number;
  }>;
}

export interface OvertimeAnalyticsSummary {
  totalOTHours: number;
  approvedOTHours: number;
  pendingOTHours: number;
  rejectedOTHours: number;
  normalDayOTHours: number;
  weeklyOffOTHours: number;
  holidayOTHours: number;
  totalOTCost: number;
  employeesWithOTCount: number;
  averageOTPerEmployee: number;
  repeatedHighOTEmployees: Array<{
    employeeId: string;
    employeeCode: string;
    fullName: string;
    departmentName: string;
    otHours: number;
    otCost: number;
    exceedsCap: boolean;
  }>;
  departmentOT: Array<{
    departmentId?: string;
    departmentName: string;
    employeeCount: number;
    otHours: number;
    otCost: number;
    avgHoursPerPerson: number;
  }>;
  monthlyOTTrend: Array<{
    month: string;
    hours: number;
    cost: number;
  }>;
}

export interface LeaveAnalyticsSummary {
  totalApplications: number;
  approvedLeaves: number;
  pendingLeaves: number;
  rejectedLeaves: number;
  cancelledLeaves: number;
  leaveDaysTaken: number;
  leaveWithoutPayDays: number;
  averageLeaveDaysPerEmployee: number;
  leaveUtilizationRate: number;
  byLeaveType: Array<{
    leaveTypeName: string;
    daysTaken: number;
    percentage: number;
  }>;
  byDepartment: Array<{
    departmentId?: string;
    departmentName: string;
    daysTaken: number;
    utilizationRate: number;
  }>;
  highUtilizationEmployees: Array<{
    employeeId: string;
    employeeCode: string;
    fullName: string;
    departmentName: string;
    allocatedDays: number;
    usedDays: number;
    remainingDays: number;
    utilizationPct: number;
  }>;
  monthlyTrend: Array<{
    month: string;
    daysTaken: number;
  }>;
}

export interface PayrollAnalyticsSummary {
  payrollPeriodLabel: string;
  status: string;
  totalGrossSalary: number;
  totalNetSalary: number;
  totalEarnings: number;
  totalDeductions: number;
  totalIncomeTax: number;
  totalEmployeeEOBI: number;
  totalEmployerEOBI: number;
  totalEmployeeSocialSecurity: number;
  totalEmployerSocialSecurity: number;
  totalLoanRecoveries: number;
  totalFuelAllowance: number;
  totalOvertimePayment: number;
  paymentModeBreakdown: {
    bankTransfer: number;
    cash: number;
    crossCheque: number;
  };
  byDepartmentPayroll: Array<{
    departmentId?: string;
    departmentName: string;
    employeeCount: number;
    grossSalary: number;
    netSalary: number;
    taxWithheld: number;
  }>;
  monthOnMonthComparison: Array<{
    periodName: string;
    grossPayroll: number;
    netPayroll: number;
    taxWithheld: number;
    headcount: number;
  }>;
}

export interface TurnoverAnalyticsSummary {
  openingHeadcount: number;
  newJoiners: number;
  totalSeparations: number;
  closingHeadcount: number;
  averageHeadcount: number;
  turnoverRate: number;
  voluntaryResignations: number;
  terminations: number;
  dismissals: number;
  retirements: number;
  contractExpiries: number;
  otherSeparations: number;
  departmentTurnover: Array<{
    departmentId?: string;
    departmentName: string;
    headcount: number;
    separations: number;
    turnoverRate: number;
  }>;
  tenureBreakdown: Array<{
    tenureBracket: string;
    count: number;
    percentage: number;
  }>;
  reasonsBreakdown: Array<{
    reason: string;
    count: number;
    percentage: number;
  }>;
  monthlyTurnoverTrend: Array<{
    month: string;
    separations: number;
    turnoverRate: number;
  }>;
}

export interface RecruitmentAnalyticsSummary {
  totalRequisitions: number;
  pendingRequisitions: number;
  approvedRequisitions: number;
  openVacancies: number;
  filledPositions: number;
  cancelledRequisitions: number;
  totalCandidates: number;
  totalApplications: number;
  shortlistedCandidates: number;
  interviewedCandidates: number;
  selectedCandidates: number;
  offersIssued: number;
  offersAccepted: number;
  offersRejected: number;
  joinedCandidates: number;
  offerAcceptanceRate: number;
  candidateConversionRate: number;
  averageTimeToFillDays: number;
  averageTimeToHireDays: number;
  recruitmentSources: Array<{
    source: string;
    count: number;
    hires: number;
  }>;
  departmentRecruitment: Array<{
    departmentName: string;
    vacancies: number;
    hires: number;
    pending: number;
  }>;
}

export interface TrainingAnalyticsSummary {
  totalPrograms: number;
  totalSessions: number;
  totalRequests: number;
  approvedRequests: number;
  employeesTrained: number;
  totalTrainingHours: number;
  averageHoursPerEmployee: number;
  totalTrainingCost: number;
  mandatoryTrainingCompletionRate: number;
  internalTrainingCount: number;
  externalTrainingCount: number;
  averageEvaluationScore: number;
  byDepartmentTraining: Array<{
    departmentName: string;
    trainedCount: number;
    hoursCount: number;
  }>;
  categoryBreakdown: Array<{
    category: string;
    sessionsCount: number;
    attendeesCount: number;
  }>;
}

export interface PerformanceAnalyticsSummary {
  cycleName: string;
  totalEligibleEmployees: number;
  reviewsCompleted: number;
  completionRate: number;
  pendingSelfAppraisals: number;
  pendingSupervisorReviews: number;
  pendingHODReviews: number;
  ratingDistribution: Array<{
    ratingLabel: string;
    scoreRange: string;
    count: number;
    percentage: number;
  }>;
  departmentPerformance: Array<{
    departmentName: string;
    averageScore: number;
    completedCount: number;
    pendingCount: number;
  }>;
  openPIPsCount: number;
  completedPIPsCount: number;
  incrementRecommendedCount: number;
  promotionRecommendedCount: number;
}

export interface DisciplinaryAnalyticsSummary {
  totalCases: number;
  openCases: number;
  underInvestigation: number;
  pendingShowCauseResponses: number;
  pendingHearings: number;
  awaitingDecision: number;
  closedCases: number;
  averageResolutionDays: number;
  warningLettersIssued: number;
  terminationsDisciplinary: number;
  byMisconductCategory: Array<{
    category: string;
    count: number;
    percentage: number;
  }>;
  byDepartment: Array<{
    departmentName: string;
    caseCount: number;
    openCount: number;
  }>;
}

export interface MovementAnalyticsSummary {
  totalMovements: number;
  departmentTransfers: number;
  locationTransfers: number;
  promotions: number;
  demotions: number;
  designationChanges: number;
  gradeChanges: number;
  pendingMovements: number;
  approvedMovements: number;
  implementedMovements: number;
  salaryRevisionRecommendations: number;
  byDepartmentMovements: Array<{
    departmentName: string;
    transfersIn: number;
    transfersOut: number;
    promotions: number;
  }>;
}

export interface StatutoryComplianceSummary {
  overallStatus: 'COMPLIANT' | 'NEEDS_ATTENTION' | 'CRITICAL_NON_COMPLIANT';
  overallScore: number;
  totalObligations: number;
  compliantCount: number;
  partiallyCompliantCount: number;
  overdueCount: number;
  upcomingDeadlines: Array<{
    id: string;
    title: string;
    agency: string;
    dueDate: string;
    daysRemaining: number;
    status: string;
  }>;
  eobiStatus: {
    lastFilingPeriod: string;
    registeredEmployees: number;
    totalContributionAmount: number;
    status: string;
  };
  pessiStatus: {
    lastFilingPeriod: string;
    registeredEmployees: number;
    totalContributionAmount: number;
    status: string;
  };
  taxStatus: {
    withholdingFiled: boolean;
    totalWithheldAmount: number;
    lastFilingDate: string;
  };
  minimumWageCompliance: {
    compliantCount: number;
    nonCompliantCount: number;
    configuredMinWage: number;
  };
}

export interface SavedReportConfig {
  id: string;
  companyId?: string | null;
  reportName: string;
  description?: string | null;
  category: string;
  dataset: string;
  selectedColumns: string[];
  columnAliases?: Record<string, string>;
  columnOrder?: string[];
  filters?: {
    matchType?: 'AND' | 'OR';
    conditions: ReportFilterItem[];
  } | Record<string, any>;
  dateRangeConfig?: {
    preset?: string;
    startDate?: string;
    endDate?: string;
  };
  groupBy?: string | null;
  sortBy?: string | null;
  sortDirection?: 'ASC' | 'DESC';
  summaryCalculations?: Array<{ field: string; type: 'COUNT' | 'SUM' | 'AVG' | 'MIN' | 'MAX' }>;
  isShared: boolean;
  sharingScope?: 'PRIVATE' | 'ALL_AUTHORIZED' | 'SPECIFIC_ROLES' | 'SPECIFIC_USERS';
  sharedRoles?: string[];
  lastRunAt?: string | null;
  runCount?: number;
  createdAt: string;
  updatedAt: string;
  createdBy?: string | null;
  createdByName?: string;
  isOwner?: boolean;
}

export interface ReportFilterItem {
  id?: string;
  field: string;
  operator:
    | 'EQUALS'
    | 'NOT_EQUALS'
    | 'IN'
    | 'NOT_IN'
    | 'CONTAINS'
    | 'NOT_CONTAINS'
    | 'GREATER_THAN'
    | 'LESS_THAN'
    | 'BETWEEN'
    | 'BEFORE'
    | 'AFTER'
    | 'IS_EMPTY'
    | 'IS_NOT_EMPTY';
  value?: any;
  value2?: any;
}

export interface ReportDatasetFieldMeta {
  key: string;
  label: string;
  type: 'string' | 'number' | 'date' | 'boolean';
  category: string;
  isSensitive?: boolean;
  filterable: boolean;
  sortable: boolean;
  groupable: boolean;
  aggregatable: boolean;
  options?: Array<{ value: string; label: string }>;
}

export interface ReportDatasetMeta {
  id: string;
  label: string;
  category: string;
  description: string;
  fields: ReportDatasetFieldMeta[];
}

export interface ReportPreviewRequest {
  dataset: string;
  selectedColumns: string[];
  columnAliases?: Record<string, string>;
  columnOrder?: string[];
  filters?: {
    matchType?: 'AND' | 'OR';
    conditions: ReportFilterItem[];
  };
  dateRangeConfig?: {
    preset?: string;
    startDate?: string;
    endDate?: string;
  };
  groupBy?: string | null;
  sortBy?: string | null;
  sortDirection?: 'ASC' | 'DESC';
  summaryCalculations?: Array<{ field: string; type: 'COUNT' | 'SUM' | 'AVG' | 'MIN' | 'MAX' }>;
  page?: number;
  pageSize?: number;
}

export interface ReportPreviewResult {
  dataset: string;
  recordCount: number;
  totalRecords: number;
  page: number;
  pageSize: number;
  totalPages: number;
  executionDurationMs: number;
  columns: Array<{ key: string; label: string; type: string }>;
  rows: Record<string, any>[];
  groups?: Array<{
    groupKey: string;
    groupValue: any;
    recordCount: number;
    rows: Record<string, any>[];
    subtotals?: Record<string, number>;
  }>;
  summaryTotals?: Record<string, { type: string; value: number }>;
}

export interface ScheduledReportConfig {
  id: string;
  scheduleName: string;
  reportType: string;
  savedReportId?: string | null;
  frequency: 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'QUARTERLY';
  deliveryFormat: 'XLSX' | 'CSV' | 'PDF' | 'SUMMARY_EMAIL';
  recipients: string[];
  runTime?: string | null;
  dayOfWeek?: number | null;
  dayOfMonth?: number | null;
  status: 'ACTIVE' | 'PAUSED';
  lastRunAt?: string | null;
  nextRunAt?: string | null;
  lastStatus?: string | null;
  createdAt: string;
}

export interface ReportingExecutionHistoryItem {
  id: string;
  reportTitle: string;
  category: string;
  format: string;
  filtersApplied?: Record<string, any>;
  recordCount: number;
  status: string;
  executionDurationMs: number;
  generatedBy: string;
  createdAt: string;
}
