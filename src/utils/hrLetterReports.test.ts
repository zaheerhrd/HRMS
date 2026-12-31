import test from 'node:test';
import assert from 'node:assert/strict';
import {
  HR_LETTER_DEFS,
  getHrLetterDef,
  isValidHrLetterType,
  formatLetterDate,
  formatShortLetterDate,
  formatCurrencyAmount,
  calculateServiceDuration,
  buildLetterRefNumber,
  resolvePronouns,
  escapeHtmlText,
  getAppointmentStandardClauses,
  buildWordDocumentHtml,
  resolveConfirmationSalaryRevision,
} from './hrLetterReports.ts';

test('HR_LETTER_DEFS registers all 10 requested certificates and letters with unique codes and view keys', () => {
  assert.equal(HR_LETTER_DEFS.length, 10);

  const ids = HR_LETTER_DEFS.map((d) => d.id);
  assert.deepEqual(ids, [
    'salary-certificate',
    'salary-verification-letter',
    'experience-certificate',
    'service-certificate',
    'employment-certificate',
    'appointment-letter',
    'confirmation-letter',
    'promotion-letter',
    'increment-letter',
    'transfer-letter',
  ]);

  assert.equal(new Set(HR_LETTER_DEFS.map((d) => d.formCode)).size, 10);
  assert.equal(new Set(HR_LETTER_DEFS.map((d) => d.viewKey)).size, 10);
  assert.equal(isValidHrLetterType('appointment-letter'), true);
  assert.equal(isValidHrLetterType('unknown-letter'), false);
  assert.equal(getHrLetterDef('salary-certificate')?.formCode, 'HR-LTR-01');
  assert.equal(getHrLetterDef('transfer-letter')?.formCode, 'HR-LTR-10');
});

test('date, currency, and reference formatting helpers produce clean executive output', () => {
  assert.equal(formatLetterDate('2026-12-26'), '26 December 2026');
  assert.equal(formatLetterDate('2025-01-05'), '5 January 2025');
  assert.equal(formatLetterDate(null), '—');
  assert.equal(formatShortLetterDate('2026-12-26'), '26-12-2026');
  assert.equal(formatCurrencyAmount(150000), 'PKR 150,000');
  assert.equal(formatCurrencyAmount(87500.5), 'PKR 87,500.5');
  assert.equal(
    buildLetterRefNumber('CPI', 'HR-LTR-01', '200800039', '2026-12-26'),
    'CPI/HR-LTR-01/2026/200800039'
  );
});

test('calculateServiceDuration computes exact years, months, and days', () => {
  const d1 = calculateServiceDuration('2022-01-10', '2025-06-22');
  assert.equal(d1.years, 3);
  assert.equal(d1.months, 5);
  assert.equal(d1.days, 12);
  assert.equal(d1.label, '3 Years, 5 Months, 12 Days');

  const d2 = calculateServiceDuration('2025-01-15', '2026-01-15');
  assert.equal(d2.label, '1 Year');

  const d3 = calculateServiceDuration('2026-05-10', '2026-05-01');
  assert.equal(d3.label, '0 Days');
});

test('resolvePronouns handles male, female, and neutral genders', () => {
  assert.equal(resolvePronouns('Male').salutation, 'Mr.');
  assert.equal(resolvePronouns('Male').childOf, 's/o');
  assert.equal(resolvePronouns('Female').salutation, 'Ms.');
  assert.equal(resolvePronouns('Female').childOf, 'd/o');
  assert.equal(resolvePronouns('Other').subject, 'they');
});

test('buildWordDocumentHtml escapes title and includes page-break safety CSS', () => {
  assert.equal(escapeHtmlText('<script>"x"</script>'), '&lt;script&gt;&quot;x&quot;&lt;/script&gt;');
  const html = buildWordDocumentHtml('Test <Letter>', '<p>Body</p>');
  assert.ok(html.includes('<title>Test &lt;Letter&gt;</title>'));
  assert.ok(html.includes('page-break-inside: avoid'));
  assert.ok(html.includes('page-break-before: always'));
  assert.equal(getAppointmentStandardClauses({ companyName: 'Acme', locationName: 'HQ' }).length, 10);
});

test('resolveConfirmationSalaryRevision handles manual override, saved record, and no-increase fallback', () => {
  const fromManual = resolveConfirmationSalaryRevision({
    currentGross: 50000,
    manualPrevious: '50,000',
    manualRevised: '60000',
  });
  assert.equal(fromManual.source, 'MANUAL');
  assert.equal(fromManual.previousSalary, 50000);
  assert.equal(fromManual.revisedSalary, 60000);
  assert.equal(fromManual.incrementAmount, 10000);
  assert.equal(fromManual.incrementPercentage, 20);
  assert.equal(fromManual.hasIncrease, true);

  const fromRecord = resolveConfirmationSalaryRevision({
    currentGross: 55000,
    record: {
      refNo: 'INC-001',
      effectiveDate: '2026-12-01',
      previousSalary: 50000,
      incrementAmount: 5000,
      incrementPercentage: 10,
      revisedSalary: 55000,
      reason: 'Confirmation Increment',
    },
  });
  assert.equal(fromRecord.source, 'RECORD');
  assert.equal(fromRecord.hasIncrease, true);
  assert.equal(fromRecord.incrementAmount, 5000);
  assert.equal(fromRecord.refNo, 'INC-001');

  const noIncrease = resolveConfirmationSalaryRevision({ currentGross: 50000 });
  assert.equal(noIncrease.source, 'CURRENT');
  assert.equal(noIncrease.hasIncrease, false);
  assert.equal(noIncrease.revisedSalary, 50000);
});
