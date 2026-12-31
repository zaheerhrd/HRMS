import test from 'node:test';
import assert from 'node:assert/strict';
import { buildReportPdfFilename } from './pdfExport.ts';

test('buildReportPdfFilename produces clean sanitized PDF filenames', () => {
  assert.equal(
    buildReportPdfFilename('Early Leaving Report', '2026-12-01_to_2026-12-21'),
    'Early_Leaving_Report_2026-12-01_to_2026-12-21.pdf'
  );
  assert.equal(
    buildReportPdfFilename('Monthly Fuel Allowance Report', '2026-07'),
    'Monthly_Fuel_Allowance_Report_2026-07.pdf'
  );
  assert.equal(
    buildReportPdfFilename('Annual Salary Certificate', 'CPI-101 2025-2026'),
    'Annual_Salary_Certificate_CPI-101_2025-2026.pdf'
  );
  assert.equal(
    buildReportPdfFilename('  ///  ', ''),
    'HRMS_Report.pdf'
  );
});
