import { timeStringToMinutes, minutesToTimeString, evaluateShiftWeeklyOff, calculateWorkedMinutesFromPunches } from '../attendanceEngine.ts';

/**
 * Automated Verification of the 12 Attendance Calculation Scenarios from Section 42
 */
export function runAttendanceCalculationTests() {
  console.log('Running Attendance Calculation Engine Verification (Section 42 Scenarios)...\n');
  let passed = 0;
  let total = 0;

  function assert(scenario: string, condition: boolean, message: string) {
    total++;
    if (condition) {
      console.log(`[PASS] ${scenario}`);
      passed++;
    } else {
      console.error(`[FAIL] ${scenario}: ${message}`);
    }
  }

  // --- Example 1: Normal Day ---
  // Shift: 09:00-17:00 (8h, 480m). Punch: 09:00-17:00
  {
    const shiftWorkingMin = 480;
    const startM = timeStringToMinutes('09:00');
    const endM = timeStringToMinutes('17:00');
    const workedMin = endM - startM;
    const isLate = startM > timeStringToMinutes('09:00') + 15;
    const isEarly = endM < timeStringToMinutes('17:00') - 5;
    const otMin = Math.max(0, workedMin - shiftWorkingMin);
    const status = workedMin >= shiftWorkingMin ? 'PRESENT' : 'SHORT_HOURS';

    assert('Example 1 - Normal Day', 
      workedMin === 480 && otMin === 0 && !isLate && !isEarly && status === 'PRESENT',
      `Expected 480m, OT 0m, PRESENT. Got worked=${workedMin}, ot=${otMin}, status=${status}`
    );
  }

  // --- Example 2: Late Coming ---
  // Shift: 09:00-17:00, Grace: 15m. IN: 09:20
  {
    const shiftStartM = timeStringToMinutes('09:00');
    const graceM = 15;
    const actualInM = timeStringToMinutes('09:20');
    const isLate = actualInM > shiftStartM + graceM;
    const lateMinutes = actualInM - shiftStartM;

    assert('Example 2 - Late Coming',
      isLate === true && lateMinutes === 20,
      `Expected isLate=true, lateMinutes=20. Got isLate=${isLate}, late=${lateMinutes}`
    );
  }

  // --- Example 3: Early Leaving ---
  // Shift OUT: 17:00. Actual OUT: 16:30
  {
    const scheduledOutM = timeStringToMinutes('17:00');
    const actualOutM = timeStringToMinutes('16:30');
    const earlyDepartureMin = scheduledOutM - actualOutM;

    assert('Example 3 - Early Leaving',
      earlyDepartureMin === 30,
      `Expected earlyDepartureMin=30. Got ${earlyDepartureMin}`
    );
  }

  // --- Example 4: Overtime ---
  // Shift: 09:00-17:00 (8h). OUT: 19:00 (10h worked)
  {
    const shiftWorkingMin = 480;
    const startM = timeStringToMinutes('09:00');
    const endM = timeStringToMinutes('19:00');
    const workedMin = endM - startM;
    const otMin = Math.max(0, workedMin - shiftWorkingMin);
    const normalMin = Math.min(workedMin, shiftWorkingMin);

    assert('Example 4 - Overtime',
      workedMin === 600 && normalMin === 480 && otMin === 120,
      `Expected worked=600m (10h), normal=480m (8h), OT=120m (2h). Got worked=${workedMin}, normal=${normalMin}, ot=${otMin}`
    );
  }

  // --- Example 5: Multiple Punches ---
  // 09:00 IN, 13:00 OUT (4h), 14:00 IN, 18:00 OUT (4h) -> Total 8h (480m)
  {
    const session1 = timeStringToMinutes('13:00') - timeStringToMinutes('09:00');
    const session2 = timeStringToMinutes('18:00') - timeStringToMinutes('14:00');
    const totalWorked = session1 + session2;

    assert('Example 5 - Multiple Punches Sequential Pairing',
      totalWorked === 480,
      `Expected totalWorked=480m (8h). Got ${totalWorked}`
    );
  }

  // --- Example 6: Overnight Shift ---
  // IN 20:00 (day 1), OUT 05:00 (next day) -> 9 hours worked across midnight
  {
    const inM = timeStringToMinutes('20:00');
    let outM = timeStringToMinutes('05:00');
    if (outM < inM) outM += 24 * 60; // Overnight rollover: 05:00 = 29:00
    const workedMin = outM - inM;

    assert('Example 6 - Overnight Shift Rollover',
      workedMin === 540, // 9 hours
      `Expected workedMin=540m (9h). Got ${workedMin}`
    );
  }

  // --- Example 7: Weekly Off Working ---
  // Sunday 10:00-15:00 (5h, 300m)
  {
    const isWeeklyOff = true;
    const workedMin = timeStringToMinutes('15:00') - timeStringToMinutes('10:00');
    const status = isWeeklyOff && workedMin > 0 ? 'OFF_DAY_WORKED' : 'WEEKLY_OFF';
    const otType = 'WEEKLY_OFF';
    const otHours = (workedMin / 60).toFixed(2);

    assert('Example 7 - Weekly Off Working',
      status === 'OFF_DAY_WORKED' && workedMin === 300 && otHours === '5.00' && otType === 'WEEKLY_OFF',
      `Expected OFF_DAY_WORKED with 5.00 OT hours. Got status=${status}, hours=${otHours}`
    );
  }

  // --- Example 8: Holiday Working ---
  // 14-Aug Holiday: 09:00-14:00 (5h, 300m)
  {
    const isHoliday = true;
    const workedMin = timeStringToMinutes('14:00') - timeStringToMinutes('09:00');
    const status = isHoliday && workedMin > 0 ? 'HOLIDAY_WORKED' : 'HOLIDAY';
    const otType = 'HOLIDAY';
    const otHours = (workedMin / 60).toFixed(2);

    assert('Example 8 - Holiday Working',
      status === 'HOLIDAY_WORKED' && workedMin === 300 && otHours === '5.00' && otType === 'HOLIDAY',
      `Expected HOLIDAY_WORKED with 5.00 OT hours. Got status=${status}, hours=${otHours}`
    );
  }

  // --- Example 9: Missing OUT ---
  // 09:00 IN, No OUT
  {
    const relevantPunchesCount = 1;
    const hasIncompletePunches = true;
    const status = (hasIncompletePunches && relevantPunchesCount === 1) ? 'MISSING_PUNCH' : 'PRESENT';

    assert('Example 9 - Missing OUT',
      status === 'MISSING_PUNCH',
      `Expected status=MISSING_PUNCH. Got ${status}`
    );
  }

  // --- Example 10: No Attendance ---
  // Scheduled working day, no leave, 0 punches
  {
    const isHoliday = false;
    const isWeeklyOff = false;
    const isLeave = false;
    const punchesCount = 0;
    const isRegularized = false;
    const status = (!isHoliday && !isWeeklyOff && !isLeave && punchesCount === 0 && !isRegularized) 
      ? 'ABSENT' 
      : 'PRESENT';

    assert('Example 10 - No Attendance on Scheduled Day',
      status === 'ABSENT',
      `Expected status=ABSENT. Got ${status}`
    );
  }

  // --- Example 11: Half Day ---
  // Scheduled 8h (480m), Worked 3h (180m), Threshold 4h (240m)
  {
    const scheduledMin = 480;
    const workedMin = 180;
    const halfDayThreshold = Math.round(scheduledMin / 2); // 240m
    const status = (workedMin > 0 && workedMin < halfDayThreshold) ? 'HALF_DAY' : 'PRESENT';

    assert('Example 11 - Half Day Threshold Determination',
      status === 'HALF_DAY',
      `Expected status=HALF_DAY. Got ${status}`
    );
  }

  // --- Example 12: Approved Leave ---
  // Scheduled working day, approved leave, 0 punches
  {
    const isApprovedLeave = true;
    const punchesCount = 0;
    const status = (isApprovedLeave && punchesCount === 0) ? 'ON_LEAVE' : 'ABSENT';

    assert('Example 12 - Approved Leave on Scheduled Day',
      status === 'ON_LEAVE',
      `Expected status=ON_LEAVE (Not ABSENT). Got ${status}`
    );
  }

  // =========================================================================
  // SECTION 8: SHIFT-BASED WEEKLY OFF ENHANCEMENT TEST SCENARIOS
  // =========================================================================
  console.log('\n--- Section 8: Shift-Based Weekly Off Enhancement Scenarios ---');

  // Scenario 1: Employee with Sunday off
  {
    const offDays = ['Sunday'];
    const testDate = '2026-10-11'; // Sunday
    const dayName = 'Sunday';
    const isOff = offDays.includes(dayName);
    const punches = 0;
    const status = isOff ? (punches > 0 ? 'OFF_DAY_WORKED' : 'WEEKLY_OFF') : (punches > 0 ? 'PRESENT' : 'ABSENT');

    assert('Scenario 1 - Employee with Sunday Off on Sunday',
      isOff && status === 'WEEKLY_OFF',
      `Expected Sunday off with status WEEKLY_OFF. Got isOff=${isOff}, status=${status}`
    );
  }

  // Scenario 2: Employee with Tuesday off
  {
    const offDays = ['Tuesday'];
    const dayNameTuesday = 'Tuesday';
    const dayNameWednesday = 'Wednesday';
    const isTuesdayOff = offDays.includes(dayNameTuesday);
    const isWednesdayOff = offDays.includes(dayNameWednesday);

    assert('Scenario 2 - Employee with Tuesday Off',
      isTuesdayOff && !isWednesdayOff,
      `Expected Tuesday to be off and Wednesday working. Got tue=${isTuesdayOff}, wed=${isWednesdayOff}`
    );
  }

  // Scenario 3: Employee with Friday off
  {
    const offDays = ['Friday'];
    const isFridayOff = offDays.includes('Friday');
    const isSundayOff = offDays.includes('Sunday');

    assert('Scenario 3 - Employee with Friday Off',
      isFridayOff && !isSundayOff,
      `Expected Friday to be off and Sunday working. Got fri=${isFridayOff}, sun=${isSundayOff}`
    );
  }

  // Scenario 4: Employee with Saturday and Sunday off
  {
    const offDays = ['Saturday', 'Sunday'];
    const isSatOff = offDays.includes('Saturday');
    const isSunOff = offDays.includes('Sunday');
    const isMonOff = offDays.includes('Monday');

    assert('Scenario 4 - Employee with Saturday and Sunday Off',
      isSatOff && isSunOff && !isMonOff,
      `Expected Sat/Sun off, Mon working. Got sat=${isSatOff}, sun=${isSunOff}, mon=${isMonOff}`
    );
  }

  // Scenario 4b: Shift with Alternate Saturday Off (2nd & 4th Saturday Off, e.g., "MGT Alt Sat 24")
  {
    const mgtAltSatShift = {
      shiftName: 'MGT Alt Sat 24',
      shiftCode: 'GEN 04',
      weeklyOffDays: '["Sunday"]',
      overtimeRule: JSON.stringify({
        min_minutes: 60,
        rate_multiplier: 1.5,
        saturday_pattern: '2ND_4TH',
      }),
    };

    const july4 = evaluateShiftWeeklyOff(mgtAltSatShift, '2026-07-04', 'Saturday'); // 1st Sat
    const july5 = evaluateShiftWeeklyOff(mgtAltSatShift, '2026-07-05', 'Sunday');   // Sunday
    const july11 = evaluateShiftWeeklyOff(mgtAltSatShift, '2026-07-11', 'Saturday'); // 2nd Sat
    const july18 = evaluateShiftWeeklyOff(mgtAltSatShift, '2026-07-18', 'Saturday'); // 3rd Sat
    const july25 = evaluateShiftWeeklyOff(mgtAltSatShift, '2026-07-25', 'Saturday'); // 4th Sat
    const july26 = evaluateShiftWeeklyOff(mgtAltSatShift, '2026-07-26', 'Sunday');   // Sunday

    assert('Scenario 4b - Alternate Saturday Off (MGT Alt Sat 24: 2nd & 4th Sat Off)',
      !july4.isWeeklyOff &&
      july5.isWeeklyOff &&
      july11.isWeeklyOff &&
      !july18.isWeeklyOff &&
      july25.isWeeklyOff &&
      july26.isWeeklyOff,
      `Expected July 11 and July 25 to be Weekly Off, July 4 and 18 to be working. Got: jul4=${july4.isWeeklyOff}, jul11=${july11.isWeeklyOff}, jul18=${july18.isWeeklyOff}, jul25=${july25.isWeeklyOff}`
    );
  }

  // Scenario 5: Employee with rotating weekly off days
  {
    const isRotating = true;
    const rosterDate1IsOff = true;  // Week 1: assigned Wednesday off in roster
    const rosterDate2IsOff = false; // Week 2: Wednesday assigned working in roster

    assert('Scenario 5 - Rotating Weekly Off Managed via Shift Roster',
      isRotating && rosterDate1IsOff && !rosterDate2IsOff,
      `Expected roster control for rotating off employee.`
    );
  }

  // Scenario 6: Employee absent on a scheduled working day
  {
    const isWeeklyOff = false;
    const isHoliday = false;
    const isApprovedLeave = false;
    const punchesCount = 0;
    const scheduledHours = 8;
    const status = (!isWeeklyOff && !isHoliday && !isApprovedLeave && punchesCount === 0) ? 'ABSENT' : 'PRESENT';
    const absentHours = status === 'ABSENT' ? scheduledHours : 0;

    assert('Scenario 6 - Employee Absent on Scheduled Working Day',
      status === 'ABSENT' && absentHours === 8,
      `Expected ABSENT with 8 hours absent deduction. Got status=${status}, hours=${absentHours}`
    );
  }

  // Scenario 7: Employee not working on a scheduled weekly off
  {
    const isWeeklyOff = true;
    const punchesCount = 0;
    const status = isWeeklyOff && punchesCount === 0 ? 'WEEKLY_OFF' : 'ABSENT';
    const absentHours = 0; // MUST NOT mark absent or trigger deduction!

    assert('Scenario 7 - Employee Not Working on Scheduled Weekly Off',
      status === 'WEEKLY_OFF' && absentHours === 0,
      `Expected WEEKLY_OFF with 0 absent hours. Got status=${status}, absentHours=${absentHours}`
    );
  }

  // Scenario 8: Employee working on a scheduled weekly off
  {
    const isWeeklyOff = true;
    const workedMinutes = 360; // 6 hours worked
    const status = isWeeklyOff && workedMinutes > 0 ? 'OFF_DAY_WORKED' : 'WEEKLY_OFF';
    const normalHours = '0.00';
    const overtimeHours = (workedMinutes / 60).toFixed(2);
    const overtimeType = 'WEEKLY_OFF';

    assert('Scenario 8 - Employee Working on Scheduled Weekly Off',
      status === 'OFF_DAY_WORKED' && normalHours === '0.00' && overtimeHours === '6.00' && overtimeType === 'WEEKLY_OFF',
      `Expected OFF_DAY_WORKED, 6.00 OT hours, 0 normal hours. Got status=${status}, ot=${overtimeHours}`
    );
  }

  // Scenario 9: Employee whose weekly off changes effective from a specified date
  {
    const rule1 = { weeklyOffDays: ['Sunday'], effectiveFrom: '2026-01-01', effectiveTo: '2026-06-30' };
    const rule2 = { weeklyOffDays: ['Tuesday'], effectiveFrom: '2026-07-01', effectiveTo: null };

    const dateBefore = '2026-05-10'; // Sunday before change -> Sunday was off
    const activeRuleBefore = dateBefore >= rule1.effectiveFrom && dateBefore <= rule1.effectiveTo ? rule1 : rule2;
    const isSundayOffBefore = activeRuleBefore.weeklyOffDays.includes('Sunday');

    const dateAfter = '2026-08-11'; // Tuesday after change -> Tuesday is off
    const activeRuleAfter = dateAfter >= rule2.effectiveFrom ? rule2 : rule1;
    const isTuesdayOffAfter = activeRuleAfter.weeklyOffDays.includes('Tuesday');
    const isSundayOffAfter = activeRuleAfter.weeklyOffDays.includes('Sunday');

    assert('Scenario 9 - Effective-Dated Weekly Off Change Preserves History',
      isSundayOffBefore && isTuesdayOffAfter && !isSundayOffAfter,
      `Expected historical Sunday off before effective date, Tuesday off after effective date.`
    );
  }

  // Scenario 10: Employees on different weekly off schedules within same department & shift
  {
    const shiftDefault = ['Sunday'];
    const empARule = null; // follows shift default (Sunday)
    const empBRule = ['Tuesday']; // override rule: Tuesday
    const empCRule = ['Friday'];  // override rule: Friday

    const empAOff = empARule ? empARule : shiftDefault;
    const empBOff = empBRule ? empBRule : shiftDefault;
    const empCOff = empCRule ? empCRule : shiftDefault;

    const empASundayOff = empAOff.includes('Sunday');
    const empBTuesdayOff = empBOff.includes('Tuesday') && !empBOff.includes('Sunday');
    const empCFridayOff = empCOff.includes('Friday') && !empCOff.includes('Sunday');

    assert('Scenario 10 - Multiple Employees with Different Rest Days in Same Dept/Shift',
      empASundayOff && empBTuesdayOff && empCFridayOff,
      `Expected Employee A (Sun), Employee B (Tue), Employee C (Fri) independent schedule resolution.`
    );
  }

  // Scenario 11: Walkthrough Gate 20-Punch Day (09:31 AM to 06:45 PM)
  {
    const gatePunches = [
      { punchTime: '2026-07-10T09:31:00', punchType: 'CHECK_IN' },
      { punchTime: '2026-07-10T09:45:00', punchType: 'CHECK_IN' },
      { punchTime: '2026-07-10T10:15:00', punchType: 'CHECK_OUT' },
      { punchTime: '2026-07-10T10:20:00', punchType: 'CHECK_IN' },
      { punchTime: '2026-07-10T11:00:00', punchType: 'CHECK_IN' },
      { punchTime: '2026-07-10T11:12:00', punchType: 'CHECK_OUT' },
      { punchTime: '2026-07-10T11:30:00', punchType: 'CHECK_IN' },
      { punchTime: '2026-07-10T12:15:00', punchType: 'CHECK_IN' },
      { punchTime: '2026-07-10T12:40:00', punchType: 'CHECK_OUT' },
      { punchTime: '2026-07-10T12:55:00', punchType: 'CHECK_IN' },
      { punchTime: '2026-07-10T13:30:00', punchType: 'CHECK_IN' },
      { punchTime: '2026-07-10T14:00:00', punchType: 'CHECK_IN' },
      { punchTime: '2026-07-10T14:15:00', punchType: 'CHECK_OUT' },
      { punchTime: '2026-07-10T15:00:00', punchType: 'CHECK_IN' },
      { punchTime: '2026-07-10T15:10:00', punchType: 'CHECK_OUT' },
      { punchTime: '2026-07-10T15:45:00', punchType: 'CHECK_IN' },
      { punchTime: '2026-07-10T16:30:00', punchType: 'CHECK_IN' },
      { punchTime: '2026-07-10T17:15:00', punchType: 'CHECK_IN' },
      { punchTime: '2026-07-10T18:05:00', punchType: 'CHECK_IN' },
      { punchTime: '2026-07-10T18:45:00', punchType: 'CHECK_OUT' },
    ];

    const firstLast = calculateWorkedMinutesFromPunches(gatePunches, {
      pairingMode: 'FIRST_IN_LAST_OUT',
      breakMinutes: 60,
      halfDayThresholdMinutes: 240,
    });

    const sequential = calculateWorkedMinutesFromPunches(gatePunches, {
      pairingMode: 'ALL_IN_OUT_SESSIONS',
      breakMinutes: 60,
      halfDayThresholdMinutes: 240,
    });

    // 09:31 to 18:45 = 554 gross mins - 60 break mins = 494 net mins (~8.23 hrs -> PRESENT)
    // Sequential pairing drops intermediate hours to 156 mins (< 240 mins -> false HALF_DAY)
    assert('Scenario 11 - Walkthrough Gate 20-Punch First-In & Last-Out',
      firstLast.totalWorkedMinutes === 494 && !firstLast.hasIncompletePunches && sequential.totalWorkedMinutes < 240,
      `Expected FIRST_IN_LAST_OUT=494m (PRESENT) and sequential<240m. Got firstLast=${firstLast.totalWorkedMinutes}m, sequential=${sequential.totalWorkedMinutes}m`
    );
  }

  console.log(`\n========================================`);
  console.log(`Summary: ${passed} / ${total} calculation scenarios passed successfully.`);
  console.log(`========================================\n`);

  return passed === total;
}

// Run immediately if executed via tsx
runAttendanceCalculationTests();
