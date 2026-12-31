import { db } from '../../db/index.ts';
import {
  employees,
  departments,
  shifts,
  workCalendars,
  holidays,
  dailyAttendance,
  leaveApplications,
  leaveTypes,
  leaveYears,
  teamAvailabilitySettings,
} from '../../db/schema.ts';
import { eq, inArray } from 'drizzle-orm';
import { TeamAvailabilityService } from '../services/teamAvailabilityService.ts';

export async function runTeamAvailabilityTests() {
  console.log('===========================================================');
  console.log('🧪 RUNNING TEAM AVAILABILITY CALENDAR INTEGRATION SUITE');
  console.log('===========================================================');

  // 1. Find active test manager & subordinates
  const [manager] = await db
    .select()
    .from(employees)
    .where(eq(employees.status, 'ACTIVE'))
    .limit(1);

  if (!manager) {
    throw new Error('No active employees found to run tests');
  }

  // Find 2 other active employees
  const subordinates = await db
    .select()
    .from(employees)
    .where(eq(employees.status, 'ACTIVE'))
    .offset(1)
    .limit(2);

  if (subordinates.length < 2) {
    throw new Error('Need at least 3 active employees for testing');
  }

  const sub1 = subordinates[0];
  const sub2 = subordinates[1];
  const teamIds = [sub1.id, sub2.id];

  console.log(`👤 Test Manager: ${manager.fullName} (${manager.id})`);
  console.log(`👥 Subordinates: ${sub1.fullName} (${sub1.id}), ${sub2.fullName} (${sub2.id})`);

  // IDs to clean up
  let createdHolidayId: string | null = null;
  let createdCalendarId: string | null = null;
  let createdLeaveApprovedId: string | null = null;
  let createdLeavePendingId: string | null = null;
  let createdAttRecordId: string | null = null;

  try {
    // -------------------------------------------------------------
    // Test 1: Staffing Threshold Settings Retrieval & Update
    // -------------------------------------------------------------
    console.log('\n--- Test 1: Staffing Threshold Settings ---');
    const initialSettings = await TeamAvailabilityService.getStaffingThresholdSettings(manager.id);
    console.log('Initial Threshold:', initialSettings);

    const updatedSettings = await TeamAvailabilityService.updateStaffingThresholdSettings(
      manager.id,
      {
        minimumStaffCount: 4,
        minimumStaffPercentage: 80,
        alertEnabled: true,
      },
    );
    if (
      updatedSettings.minimumStaffCount !== 4 ||
      updatedSettings.minimumStaffPercentage !== 80 ||
      updatedSettings.isEnabled !== true
    ) {
      throw new Error('Staffing threshold settings update failed verification');
    }
    console.log('✅ Staffing threshold settings successfully saved and retrieved.');

    // -------------------------------------------------------------
    // Test 2: Leave Differentiation (Approved vs Pending)
    // -------------------------------------------------------------
    console.log('\n--- Test 2: Leave Differentiation (Approved vs Pending) ---');
    const [leaveType] = await db.select().from(leaveTypes).limit(1);
    const [leaveYear] = await db.select().from(leaveYears).limit(1);

    if (leaveType && leaveYear) {
      // Future date 1: 15 days ahead
      const futureDate1 = new Date(Date.now() + 15 * 86400000).toISOString().slice(0, 10);
      const futureDate2 = new Date(Date.now() + 16 * 86400000).toISOString().slice(0, 10);

      // Sub1 has APPROVED leave
      const [approvedLeave] = await db
        .insert(leaveApplications)
        .values({
          applicationNumber: `TEST-LEAVE-APP-${Date.now()}`,
          employeeId: sub1.id,
          leaveTypeId: leaveType.id,
          leaveYearId: leaveYear.id,
          fromDate: futureDate1,
          toDate: futureDate1,
          totalCalendarDays: 1,
          reason: 'Test Approved Leave for Availability Calendar',
          status: 'APPROVED',
        })
        .returning();
      createdLeaveApprovedId = approvedLeave.id;

      // Sub2 has PENDING leave on same date
      const [pendingLeave] = await db
        .insert(leaveApplications)
        .values({
          applicationNumber: `TEST-LEAVE-PND-${Date.now()}`,
          employeeId: sub2.id,
          leaveTypeId: leaveType.id,
          leaveYearId: leaveYear.id,
          fromDate: futureDate1,
          toDate: futureDate1,
          totalCalendarDays: 1,
          reason: 'Test Pending Leave for Availability Calendar',
          status: 'PENDING_APPROVAL',
        })
        .returning();
      createdLeavePendingId = pendingLeave.id;

      const avail = await TeamAvailabilityService.getTeamAvailability(manager.id, teamIds, {
        startDate: futureDate1,
        endDate: futureDate2,
      });

      const sub1Day = avail.members.find((m) => m.employeeId === sub1.id)?.days[futureDate1];
      const sub2Day = avail.members.find((m) => m.employeeId === sub2.id)?.days[futureDate1];

      if (!sub1Day || sub1Day.status !== 'ON_LEAVE_APPROVED') {
        throw new Error(
          `Expected sub1 to be ON_LEAVE_APPROVED on ${futureDate1}, got: ${sub1Day?.status}`,
        );
      }
      if (!sub2Day || sub2Day.status !== 'LEAVE_PENDING') {
        throw new Error(
          `Expected sub2 to be LEAVE_PENDING on ${futureDate1}, got: ${sub2Day?.status}`,
        );
      }

      console.log('✅ Approved Leave correctly mapped as ON_LEAVE_APPROVED.');
      console.log('✅ Pending Leave correctly mapped as LEAVE_PENDING.');
    }

    // -------------------------------------------------------------
    // Test 3: Zero Synthetic Future Statuses
    // -------------------------------------------------------------
    console.log('\n--- Test 3: Zero Synthetic Future Statuses Verification ---');
    const futureDate3 = new Date(Date.now() + 20 * 86400000).toISOString().slice(0, 10);
    const futureAvail = await TeamAvailabilityService.getTeamAvailability(manager.id, teamIds, {
      startDate: futureDate3,
      endDate: futureDate3,
    });

    for (const member of futureAvail.members) {
      const day = member.days[futureDate3];
      if (day.status === 'PRESENT' || day.status === 'ABSENT') {
        throw new Error(
          `VIOLATION: Future date ${futureDate3} has synthetic ${day.status} for ${member.employeeName}!`,
        );
      }
      if (
        !['SHIFT_ASSIGNED', 'NOT_SCHEDULED', 'WEEKLY_OFF', 'PUBLIC_HOLIDAY', 'ON_LEAVE_APPROVED', 'LEAVE_PENDING'].includes(
          day.status,
        )
      ) {
        throw new Error(`Unexpected status on future date: ${day.status}`);
      }
    }
    console.log('✅ Zero synthetic future statuses verified (no false Present/Absent on future dates).');

    // -------------------------------------------------------------
    // Test 4: Public Holiday Resolution
    // -------------------------------------------------------------
    console.log('\n--- Test 4: Public Holiday Mapping ---');
    let [calendar] = await db.select().from(workCalendars).limit(1);
    if (!calendar) {
      const [newCal] = await db
        .insert(workCalendars)
        .values({
          companyId: manager.companyId,
          calendarCode: `TEST-CAL-${Date.now()}`,
          calendarName: 'Test Work Calendar',
          calendarYear: new Date().getFullYear(),
          status: 'ACTIVE',
          effectiveFrom: '2026-01-01',
          effectiveTo: '2026-12-31',
        })
        .returning();
      calendar = newCal;
      createdCalendarId = newCal.id;
    }

    if (calendar) {
      const holidayDate = new Date(Date.now() + 25 * 86400000).toISOString().slice(0, 10);
      const [newHoliday] = await db
        .insert(holidays)
        .values({
          calendarId: calendar.id,
          holidayName: 'Test Company Founder Day',
          holidayType: 'Public',
          holidayDate: holidayDate,
        })
        .returning();
      createdHolidayId = newHoliday.id;

      const holidayAvail = await TeamAvailabilityService.getTeamAvailability(manager.id, teamIds, {
        startDate: holidayDate,
        endDate: holidayDate,
      });

      const daySummary = holidayAvail.dailySummaries[holidayDate];
      if (!daySummary || daySummary.publicHolidayCount === 0) {
        throw new Error('Public holiday was not reflected in daily coverage summary');
      }

      console.log(`✅ Public holiday ${newHoliday.holidayName} accurately reflected across team.`);
    }

    // -------------------------------------------------------------
    // Test 5: Understaffing Warning & Staffing Threshold
    // -------------------------------------------------------------
    console.log('\n--- Test 5: Staffing Threshold & Understaffing Alert ---');
    // Set threshold higher than team size (e.g. 5 when team has 2)
    await TeamAvailabilityService.updateStaffingThresholdSettings(manager.id, {
      minimumStaffCount: 5,
      alertEnabled: true,
    });

    const checkCoverage = await TeamAvailabilityService.getTeamAvailability(manager.id, teamIds, {
      startDate: new Date().toISOString().slice(0, 10),
      endDate: new Date().toISOString().slice(0, 10),
    });

    const todayDate = checkCoverage.today;
    const todaySummary = checkCoverage.dailySummaries[todayDate];
    if (!todaySummary.isUnderstaffed) {
      throw new Error('Expected isUnderstaffed to be true when available staff < threshold 5');
    }
    console.log(
      `✅ Understaffing alert triggered properly (available: ${todaySummary.availableStaffCount}, required: 5, understaffed by: ${todaySummary.understaffedBy}).`,
    );

    // -------------------------------------------------------------
    // Test 6: Team Isolation / Data Scoping
    // -------------------------------------------------------------
    console.log('\n--- Test 6: Team Isolation & Manager Scope Enforcement ---');
    // Query with only sub1 in scope
    const isolated = await TeamAvailabilityService.getTeamAvailability(manager.id, [sub1.id], {
      startDate: new Date().toISOString().slice(0, 10),
      endDate: new Date().toISOString().slice(0, 10),
    });
    if (isolated.members.some((m) => m.employeeId === sub2.id)) {
      throw new Error('Data isolation violation: Sub2 appeared in Sub1 isolated query');
    }
    console.log('✅ Scope enforcement verified: only authorized team members returned.');

    // -------------------------------------------------------------
    // Test 7: Excel Export Generation
    // -------------------------------------------------------------
    console.log('\n--- Test 7: Excel Export Generation ---');
    const buffer = await TeamAvailabilityService.exportTeamAvailabilityToExcel(
      manager.id,
      teamIds,
      {
        startDate: new Date().toISOString().slice(0, 10),
        endDate: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
      },
    );

    if (!buffer || buffer.length === 0) {
      throw new Error('Excel workbook buffer is empty');
    }
    console.log(`✅ Excel report successfully generated (${buffer.length} bytes).`);

    console.log('\n===========================================================');
    console.log('🎉 ALL TEAM AVAILABILITY CALENDAR INTEGRATION TESTS PASSED!');
    console.log('===========================================================');
  } finally {
    // Cleanup test records
    console.log('\n🧹 Cleaning up test artifacts...');
    if (createdLeaveApprovedId) {
      await db.delete(leaveApplications).where(eq(leaveApplications.id, createdLeaveApprovedId));
      console.log('Cleaned up approved leave');
    }
    if (createdLeavePendingId) {
      await db.delete(leaveApplications).where(eq(leaveApplications.id, createdLeavePendingId));
      console.log('Cleaned up pending leave');
    }
    if (createdHolidayId) {
      await db.delete(holidays).where(eq(holidays.id, createdHolidayId));
      console.log('Cleaned up test holiday');
    }
    if (createdCalendarId) {
      await db.delete(workCalendars).where(eq(workCalendars.id, createdCalendarId));
      console.log('Cleaned up test calendar');
    }
  }
}

if (process.argv[1]?.endsWith('test_team_availability.ts')) {
  runTeamAvailabilityTests()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Test suite failed:', err);
      process.exit(1);
    });
}
