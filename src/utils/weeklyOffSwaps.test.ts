import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSwapExportRecords,
  classifySwapConflicts,
  computeSwapSummaryStats,
  formatSwapDayName,
  getSwapReasonLabel,
  isValidIsoDateString,
  validateSwapDatePair,
} from './weeklyOffSwaps.ts';

describe('weeklyOffSwaps pure helpers', () => {
  it('validates ISO date pairs and rejects identical or invalid dates', () => {
    assert.equal(isValidIsoDateString('2026-12-30'), true);
    assert.equal(isValidIsoDateString('2026-02-30'), false);
    assert.equal(isValidIsoDateString('30-12-2026'), false);

    assert.equal(validateSwapDatePair('2026-12-30', '2026-12-31').valid, true);
    assert.equal(validateSwapDatePair('2026-12-30', '2026-12-30').valid, false);
    assert.equal(validateSwapDatePair('bad', '2026-12-31').valid, false);
    assert.equal(formatSwapDayName('2026-12-30'), 'Wednesday');
    assert.equal(formatSwapDayName('2026-12-31'), 'Thursday');
    assert.equal(getSwapReasonLabel('POWER_CUT'), 'Power Cut / Load Shedding');
  });

  it('classifies clean swap as NONE and recommendedSelected = true', () => {
    const res = classifySwapConflicts({
      originalOffDate: '2026-12-30',
      substituteOffDate: '2026-12-31',
      isOriginalScheduledOff: true,
      isSubstituteScheduledOff: false,
      hasLeaveOnOriginal: false,
      hasLeaveOnSubstitute: false,
      hasHolidayOnOriginal: false,
      hasHolidayOnSubstitute: false,
      hasExistingSwapOnOriginal: false,
      hasExistingSwapOnSubstitute: false,
      isOriginalLocked: false,
      isSubstituteLocked: false,
    });

    assert.equal(res.hasConflict, false);
    assert.equal(res.conflictLevel, 'NONE');
    assert.equal(res.recommendedSelected, true);
    assert.deepEqual(res.conflicts, []);
  });

  it('flags active swap and locked period as BLOCKING, leave/schedule mismatch as WARNING', () => {
    const blocking = classifySwapConflicts({
      originalOffDate: '2026-12-30',
      substituteOffDate: '2026-12-31',
      isOriginalScheduledOff: true,
      isSubstituteScheduledOff: false,
      hasLeaveOnOriginal: false,
      hasLeaveOnSubstitute: false,
      hasHolidayOnOriginal: false,
      hasHolidayOnSubstitute: false,
      hasExistingSwapOnOriginal: true,
      hasExistingSwapOnSubstitute: false,
      isOriginalLocked: false,
      isSubstituteLocked: true,
    });

    assert.equal(blocking.conflictLevel, 'BLOCKING');
    assert.equal(blocking.recommendedSelected, false);
    assert.equal(blocking.conflicts.length, 2);

    const warning = classifySwapConflicts({
      originalOffDate: '2026-12-30',
      substituteOffDate: '2026-12-31',
      isOriginalScheduledOff: false,
      isSubstituteScheduledOff: false,
      hasLeaveOnOriginal: true,
      hasLeaveOnSubstitute: false,
      hasHolidayOnOriginal: false,
      hasHolidayOnSubstitute: false,
      hasExistingSwapOnOriginal: false,
      hasExistingSwapOnSubstitute: false,
      isOriginalLocked: false,
      isSubstituteLocked: false,
    });

    assert.equal(warning.conflictLevel, 'WARNING');
    assert.equal(warning.recommendedSelected, false);
    assert.equal(warning.conflicts.length, 2);
  });

  it('computes summary stats and Excel export records cleanly', () => {
    const rows = [
      { employeeId: 'e1', status: 'ACTIVE', originalOffDate: '2026-12-30', batchId: 'b1' },
      { employeeId: 'e2', status: 'ACTIVE', originalOffDate: '2026-12-30', batchId: 'b1' },
      { employeeId: 'e1', status: 'ACTIVE', originalOffDate: '2026-11-25', batchId: 'b2' },
      { employeeId: 'e3', status: 'CANCELLED', originalOffDate: '2026-12-23', batchId: 'b3' },
    ];
    const stats = computeSwapSummaryStats(rows, '2026-12');
    assert.deepEqual(stats, {
      activeSwaps: 3,
      activeEmployees: 2,
      thisMonthSwaps: 2,
      cancelledSwaps: 1,
      activeBatches: 2,
    });

    const exported = buildSwapExportRecords([
      {
        employeeCode: 'C-1001',
        employeeName: 'Ali Khan',
        departmentName: 'Production',
        originalOffDate: '2026-12-30',
        substituteOffDate: '2026-12-31',
        shiftName: null,
        reasonType: 'POWER_CUT',
        reason: 'Grid outage',
        status: 'ACTIVE',
        createdByName: 'HR Admin',
        createdAt: '2026-12-28T08:00:00Z',
        batchId: '12345678-aaaa-bbbb-cccc-1234567890ab',
      },
    ]);
    assert.equal(exported[0]['Emp ID'], 'C-1001');
    assert.equal(exported[0]['Original Off (Worked)'], '2026-12-30 (Wednesday)');
    assert.equal(exported[0]['Substitute Off (Rest)'], '2026-12-31 (Thursday)');
    assert.equal(exported[0]['Reason'], 'Power Cut / Load Shedding');
    assert.equal(exported[0]['Batch Ref'], '12345678');
  });
});
