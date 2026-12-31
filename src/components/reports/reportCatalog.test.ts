import test from 'node:test';
import assert from 'node:assert/strict';
import {
  REPORT_CATEGORIES,
  REPORTS,
  getReport,
  buildFilterWindowUrl,
  buildViewerWindowUrl,
  estimateFilterWindowHeight,
  getReportWindowName,
  savedReportToReportDef,
} from './reportCatalog.ts';

test('REPORT_CATEGORIES defines 9 categories in expected order with HR Letters head and Recruitment & Settlements empty', () => {
  assert.deepEqual(
    REPORT_CATEGORIES.map((c) => c.key),
    ['recruitment', 'payroll', 'attendance', 'leaves', 'settlements', 'loans', 'workforce', 'hr-letters', 'security']
  );
  assert.equal(REPORT_CATEGORIES.find((c) => c.key === 'hr-letters')?.label, 'HR Letters');
  assert.equal(REPORTS.filter((r) => r.category === 'recruitment').length, 0);
  assert.equal(REPORTS.filter((r) => r.category === 'settlements').length, 0);
  assert.equal(REPORTS.filter((r) => r.category === 'leaves').length, 8);
  assert.equal(REPORTS.filter((r) => r.category === 'hr-letters').length, 10);
  assert.equal(REPORTS.filter((r) => r.category === 'loans').length, 8);
});

test('REPORTS registers all 59 Crystal reports with full filters matching their report views', () => {
  assert.equal(REPORTS.length, 59);

  const daily = getReport('daily-attendance');
  assert.ok(daily);
  assert.equal(daily.category, 'attendance');
  assert.equal(daily.viewKey, 'reports-crystal-daily');
  assert.equal(daily.params[0].key, 'date');
  assert.equal(daily.params[0].required, true);
  assert.ok(daily.params.some((p) => p.key === 'company'));
  assert.ok(daily.params.some((p) => p.key === 'department'));
  assert.ok(daily.params.some((p) => p.key === 'shift'));
  assert.ok(daily.params.some((p) => p.key === 'status'));

  const tax = getReport('yearly-tax');
  assert.ok(tax);
  assert.equal(tax.formCode, 'HR-TAX-01');
  assert.equal(tax.viewKey, 'reports-crystal-yearly-tax');
  for (const expectedKey of ['fiscalYear', 'company', 'station', 'department', 'group', 'employee', 'includeDraft', 'onlyTaxable', 'showKpi', 'showSignatures']) {
    assert.ok(tax.params.some((p) => p.key === expectedKey), `yearly-tax missing filter: ${expectedKey}`);
  }

  const eobi = getReport('monthly-eobi');
  assert.ok(eobi);
  assert.equal(eobi.category, 'payroll');
  assert.equal(eobi.formCode, 'HR-EOB-01');
  assert.equal(eobi.viewKey, 'reports-crystal-monthly-eobi');
  for (const expectedKey of ['period', 'company', 'department', 'employee', 'onlyWithEobi', 'includeDraft']) {
    assert.ok(eobi.params.some((p) => p.key === expectedKey), `monthly-eobi missing filter: ${expectedKey}`);
  }

  const pessi = getReport('monthly-pessi');
  assert.ok(pessi);
  assert.equal(pessi.category, 'payroll');
  assert.equal(pessi.formCode, 'HR-PES-01');
  assert.equal(pessi.viewKey, 'reports-crystal-monthly-pessi');
  for (const expectedKey of ['period', 'company', 'department', 'employee', 'onlyWithPessi', 'includeDraft']) {
    assert.ok(pessi.params.some((p) => p.key === expectedKey), `monthly-pessi missing filter: ${expectedKey}`);
  }

  const history = getReport('eobi-pessi-history');
  assert.ok(history);
  assert.equal(history.category, 'payroll');
  assert.equal(history.formCode, 'HR-EPH-01');
  assert.equal(history.viewKey, 'reports-crystal-eobi-pessi-history');
  for (const expectedKey of ['fromDate', 'toDate', 'company', 'department', 'contributionType', 'employee', 'onlyWithContributions', 'includeDraft']) {
    assert.ok(history.params.some((p) => p.key === expectedKey), `eobi-pessi-history missing filter: ${expectedKey}`);
  }
  assert.equal(history.params.find((p) => p.key === 'fromDate')?.required, true);
  assert.equal(history.params.find((p) => p.key === 'toDate')?.required, true);

  const mss = getReport('monthly-salary-summary');
  assert.ok(mss);
  assert.equal(mss.category, 'payroll');
  assert.equal(mss.formCode, 'HR-MSS-01');
  assert.equal(mss.viewKey, 'reports-crystal-monthly-salary-summary');

  const msr = getReport('monthly-salary-report');
  assert.ok(msr);
  assert.equal(msr.category, 'payroll');
  assert.equal(msr.formCode, 'HR-MSR-01');
  assert.equal(msr.viewKey, 'reports-crystal-monthly-salary-report');

  const ssr = getReport('salary-structure');
  assert.ok(ssr);
  assert.equal(ssr.category, 'payroll');
  assert.equal(ssr.formCode, 'HR-SSR-01');
  assert.equal(ssr.viewKey, 'reports-crystal-salary-structure');

  const far = getReport('monthly-fuel-allowance');
  assert.ok(far);
  assert.equal(far.category, 'payroll');
  assert.equal(far.formCode, 'HR-FAR-01');
  assert.equal(far.viewKey, 'reports-crystal-monthly-fuel-allowance');

  const far2 = getReport('fuel-allocation-report');
  assert.ok(far2);
  assert.equal(far2.category, 'payroll');
  assert.equal(far2.formCode, 'HR-FAR-02');
  assert.equal(far2.viewKey, 'reports-crystal-fuel-allocation');

  const asc = getReport('annual-salary-certificate');
  assert.ok(asc);
  assert.equal(asc.category, 'payroll');
  assert.equal(asc.formCode, 'HR-ASC-01');
  assert.equal(asc.viewKey, 'reports-crystal-annual-salary-certificate');
  assert.equal(asc.params.find((p) => p.key === 'employee')?.required, true);

  const annualSalary = getReport('employee-annual-salary');
  assert.ok(annualSalary);
  assert.equal(annualSalary.category, 'payroll');
  assert.equal(annualSalary.formCode, 'HR-ANS-01');
  assert.equal(annualSalary.viewKey, 'reports-crystal-employee-annual-salary');
  for (const expectedKey of ['fiscalYear', 'salaryBasis', 'company', 'department', 'employee', 'monthsDisplay', 'includeDraft']) {
    assert.ok(annualSalary.params.some((p) => p.key === expectedKey), `employee-annual-salary missing filter: ${expectedKey}`);
  }
  const basisParam = annualSalary.params.find((p) => p.key === 'salaryBasis');
  assert.deepEqual(
    basisParam?.options?.map((o) => o.value),
    ['GROSS', 'NET']
  );

  const loans = getReport('loan-recovery-ledger');
  assert.ok(loans);
  for (const expectedKey of ['period', 'company', 'department', 'type', 'status', 'employee']) {
    assert.ok(loans.params.some((p) => p.key === expectedKey), `loan-recovery-ledger missing filter: ${expectedKey}`);
  }

  const empLoanLedger = getReport('employee-loan-ledger');
  assert.ok(empLoanLedger);
  assert.equal(empLoanLedger.category, 'loans');
  assert.equal(empLoanLedger.formCode, 'HR-LON-03');
  assert.equal(empLoanLedger.viewKey, 'reports-crystal-employee-loan-ledger');
  for (const expectedKey of ['fiscalYear', 'company', 'department', 'type', 'status', 'deductionMode', 'employee', 'includeDraft', 'showKpi', 'showSignatures']) {
    assert.ok(empLoanLedger.params.some((p) => p.key === expectedKey), `employee-loan-ledger missing filter: ${expectedKey}`);
  }

  const dossier = getReport('employee-dossier');
  assert.ok(dossier);
  assert.ok(dossier.params.some((p) => p.key === 'company'));
  assert.ok(dossier.params.some((p) => p.key === 'department'));
  assert.equal(dossier.params.find((p) => p.key === 'employee')?.required, true);
  assert.ok(dossier.params.some((p) => p.key === 'showBank'));

  const newJoiners = getReport('new-joiners');
  assert.ok(newJoiners);
  assert.equal(newJoiners.category, 'workforce');
  assert.equal(newJoiners.formCode, 'HR-NJR-01');
  assert.equal(newJoiners.viewKey, 'reports-crystal-new-joiners');
  for (const expectedKey of [
    'fromDate',
    'toDate',
    'company',
    'location',
    'department',
    'grade',
    'employmentStatus',
    'gender',
    'search',
    'showSalary',
    'showKpi',
    'showSignatures',
  ]) {
    assert.ok(newJoiners.params.some((p) => p.key === expectedKey), `new-joiners missing filter: ${expectedKey}`);
  }
  assert.equal(newJoiners.params.find((p) => p.key === 'fromDate')?.required, true);
  assert.equal(newJoiners.params.find((p) => p.key === 'toDate')?.required, true);

  const rolesAudit = getReport('roles-permissions-audit');
  assert.ok(rolesAudit);
  assert.ok(rolesAudit.params.some((p) => p.key === 'role'));
  assert.ok(rolesAudit.params.some((p) => p.key === 'department'));

  const loginAudit = getReport('user-login-audit');
  assert.ok(loginAudit);
  assert.ok(loginAudit.params.some((p) => p.key === 'datePreset'));
  assert.ok(loginAudit.params.some((p) => p.key === 'status'));
  assert.ok(loginAudit.params.some((p) => p.key === 'userId'));

  for (const [id, category, formCode, viewKey] of [
    ['cnic-expiry', 'workforce', 'HR-CNI-01', 'reports-crystal-cnic-expiry'],
    ['blood-group', 'workforce', 'HR-BLD-01', 'reports-crystal-blood-group'],
    ['department-employee-list', 'workforce', 'HR-DEL-01', 'reports-crystal-department-employee-list'],
    ['designation-employee-list', 'workforce', 'HR-DGL-01', 'reports-crystal-designation-employee-list'],
    ['location-employee-list', 'workforce', 'HR-LEL-01', 'reports-crystal-location-employee-list'],
    ['company-employee-list', 'workforce', 'HR-CEL-01', 'reports-crystal-company-employee-list'],
    ['employee-attendance-statement', 'attendance', 'HR-EAS-01', 'reports-crystal-employee-attendance-statement'],
    ['late-coming', 'attendance', 'HR-LAT-01', 'reports-crystal-late-coming'],
    ['early-leaving', 'attendance', 'HR-ERL-01', 'reports-crystal-early-leaving'],
    ['missing-punch', 'attendance', 'HR-MSP-01', 'reports-crystal-missing-punch'],
    ['employee-leave-history', 'leaves', 'HR-LVH-01', 'reports-crystal-employee-leave-history'],
    ['monthly-leave-summary', 'leaves', 'HR-MLV-01', 'reports-crystal-monthly-leave-summary'],
    ['department-leave-summary', 'leaves', 'HR-DLV-01', 'reports-crystal-department-leave-summary'],
    ['leave-type-summary', 'leaves', 'HR-TLV-01', 'reports-crystal-leave-type-summary'],
    ['leave-balance', 'leaves', 'HR-LBR-01', 'reports-crystal-leave-balance'],
    ['attendance-machine-sync', 'attendance', 'HR-MSY-01', 'reports-crystal-attendance-machine-sync'],
    ['shift-change-history', 'attendance', 'HR-SCH-01', 'reports-crystal-shift-change-history'],
    ['shift-assignment-register', 'attendance', 'HR-SAR-01', 'reports-crystal-shift-assignment-register'],
    ['half-day-leave', 'leaves', 'HR-HDL-01', 'reports-crystal-half-day-leave'],
    ['consecutive-leave', 'leaves', 'HR-CLR-01', 'reports-crystal-consecutive-leave'],
    ['leave-calendar', 'leaves', 'HR-LCR-01', 'reports-crystal-leave-calendar'],
    ['allowances-register', 'payroll', 'HR-ALR-01', 'reports-crystal-allowances-register'],
    ['deduction-register', 'payroll', 'HR-DDR-01', 'reports-crystal-deduction-register'],
    ['salary-certificate', 'hr-letters', 'HR-LTR-01', 'reports-crystal-salary-certificate'],
    ['salary-verification-letter', 'hr-letters', 'HR-LTR-02', 'reports-crystal-salary-verification-letter'],
    ['experience-certificate', 'hr-letters', 'HR-LTR-03', 'reports-crystal-experience-certificate'],
    ['service-certificate', 'hr-letters', 'HR-LTR-04', 'reports-crystal-service-certificate'],
    ['employment-certificate', 'hr-letters', 'HR-LTR-05', 'reports-crystal-employment-certificate'],
    ['appointment-letter', 'hr-letters', 'HR-LTR-06', 'reports-crystal-appointment-letter'],
    ['confirmation-letter', 'hr-letters', 'HR-LTR-07', 'reports-crystal-confirmation-letter'],
    ['promotion-letter', 'hr-letters', 'HR-LTR-08', 'reports-crystal-promotion-letter'],
    ['increment-letter', 'hr-letters', 'HR-LTR-09', 'reports-crystal-increment-letter'],
    ['transfer-letter', 'hr-letters', 'HR-LTR-10', 'reports-crystal-transfer-letter'],
    ['salary-advance-register', 'loans', 'HR-LON-04', 'reports-crystal-salary-advance-register'],
    ['salary-advance-recovery', 'loans', 'HR-LON-05', 'reports-crystal-salary-advance-recovery'],
    ['loan-settlement-report', 'loans', 'HR-LON-06', 'reports-crystal-loan-settlement'],
    ['loan-adjustment-report', 'loans', 'HR-LON-07', 'reports-crystal-loan-adjustment'],
    ['skipped-instalment-report', 'loans', 'HR-LON-08', 'reports-crystal-skipped-instalment'],
    ['loan-closure-register', 'loans', 'HR-LON-09', 'reports-crystal-loan-closure-register'],
  ] as const) {
    const r = getReport(id);
    assert.ok(r, `missing report ${id}`);
    assert.equal(r.category, category);
    assert.equal(r.formCode, formCode);
    assert.equal(r.viewKey, viewKey);
  }

  assert.equal(getReport('unknown-report-id'), undefined);
});

test('savedReportToReportDef maps custom Employee Detail Report with Date Period, Company, Department & Employee filters', () => {
  const def = savedReportToReportDef({
    id: 'rep-emp-detail',
    reportName: 'Employee Detail Report',
    dataset: 'employees',
    category: 'EMPLOYEE_INFO',
    selectedColumns: ['employeeId', 'fullName', 'webInAllowed', 'attendanceMachineId'],
    filters: {},
    isShared: true,
    isOwner: true,
  } as any);

  assert.equal(def.id, 'custom:rep-emp-detail');
  assert.equal(def.category, 'workforce');
  assert.equal(def.viewKey, 'reports-workforce');
  assert.deepEqual(
    def.params.map((p) => p.key),
    ['datePreset', 'companies', 'departments', 'employee']
  );
});

test('buildFilterWindowUrl and buildViewerWindowUrl format URLs cleanly and omit empty params', () => {
  const filterUrl = buildFilterWindowUrl('https://hrms.local', 'daily-attendance');
  assert.equal(filterUrl, 'https://hrms.local/?rw=filter&report=daily-attendance');

  const viewerUrl = buildViewerWindowUrl('https://hrms.local', 'yearly-tax', {
    fiscalYear: '2025',
    employee: '',
    includeDraft: 'yes',
    onlyTaxable: 'no',
  });
  const parsed = new URL(viewerUrl);
  assert.equal(parsed.searchParams.get('rw'), 'view');
  assert.equal(parsed.searchParams.get('report'), 'yearly-tax');
  assert.equal(parsed.searchParams.get('fiscalYear'), '2025');
  assert.equal(parsed.searchParams.has('employee'), false);
  assert.equal(parsed.searchParams.get('includeDraft'), 'yes');
  assert.equal(parsed.searchParams.get('onlyTaxable'), 'no');
});

test('estimateFilterWindowHeight computes bounded heights scaled to parameter count', () => {
  const emptyDef = { ...REPORTS[0], params: [] };
  const dossierHeight = estimateFilterWindowHeight(getReport('employee-dossier'));
  const taxHeight = estimateFilterWindowHeight(getReport('yearly-tax'));
  assert.ok(estimateFilterWindowHeight(emptyDef) >= 240);
  assert.ok(dossierHeight > 320 && dossierHeight <= 780);
  assert.ok(taxHeight >= dossierHeight && taxHeight <= 780);
});

test('getReportWindowName isolates different reports so multiple windows stay open simultaneously', () => {
  assert.notEqual(
    getReportWindowName('viewer', 'daily-attendance'),
    getReportWindowName('viewer', 'service-certificate')
  );
  assert.notEqual(
    getReportWindowName('filter', 'daily-attendance'),
    getReportWindowName('filter', 'service-certificate')
  );
  assert.equal(
    getReportWindowName('viewer', 'custom:rep-123'),
    'hrms-report-viewer-custom_rep-123'
  );
  assert.equal(
    getReportWindowName('viewer', 'service-certificate'),
    getReportWindowName('viewer', 'service-certificate')
  );
});
