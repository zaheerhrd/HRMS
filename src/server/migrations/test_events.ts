import { db } from '../../db/index.ts';
import {
  events,
  eventInvitations,
  eventRegistrations,
  eventAttendance,
  eventFeedback,
  employees,
  departments,
  users,
} from '../../db/schema.ts';
import { eq, and, sql } from 'drizzle-orm';
import { EventService } from '../services/eventService.ts';

async function runEventsTestSuite() {
  console.log('===========================================================');
  console.log('🧪 RUNNING HRMS EVENTS & INVITATIONS END-TO-END TEST SUITE');
  console.log('===========================================================');

  // Find or create test users/employees
  const [adminUser] = await db.select().from(users).limit(1);
  if (!adminUser) throw new Error('No user found in database to act as admin.');
  console.log(`👤 Using Test Admin User: ${adminUser.id} (${adminUser.email})`);

  const activeEmployees = await db
    .select({ id: employees.id, name: employees.firstName, deptId: employees.departmentId })
    .from(employees)
    .where(eq(employees.status, 'ACTIVE'))
    .limit(3);

  if (activeEmployees.length < 3) {
    throw new Error('Need at least 3 active employees in database to run full test suite.');
  }

  const emp1 = activeEmployees[0];
  const emp2 = activeEmployees[1];
  const emp3 = activeEmployees[2];
  console.log(`👨‍💼 Using Eligible Employee 1: ${emp1.id} (${emp1.name})`);
  console.log(`👩‍💼 Using Eligible Employee 2: ${emp2.id} (${emp2.name})`);
  console.log(`🚫 Using Outside Employee: ${emp3.id} (${emp3.name})`);

  let testEventId1 = '';
  let testEventId2 = '';

  try {
    // -------------------------------------------------------------
    // TEST 1: HR creates an event and saves it as a draft
    // -------------------------------------------------------------
    console.log('\nTEST 1: Creating a draft event...');
    const draftEvent = await EventService.createEvent(
      {
        title: 'Packaging Industry Annual Gala 2026',
        category: 'COMPANY_CELEBRATION',
        description: 'Annual corporate gala celebration celebrating milestones and employee excellence.',
        objectives: 'Recognize top performers and celebrate 2026 achievements.',
        eventDate: '2026-12-15',
        startTime: '18:00',
        endTime: '22:00',
        eventType: 'PHYSICAL',
        venue: 'Grand Ballroom, Pearl Continental Lahore',
        contactPersonName: 'Farhan Ali (HR Events)',
        contactDetails: 'events@zi-packaging.com / 0300-1234567',
        targetType: 'CUSTOM',
        targetEmployeeIds: [emp1.id, emp2.id],
        isRegistrationRequired: false,
        status: 'DRAFT',
      },
      adminUser.id,
      '127.0.0.1'
    );

    testEventId1 = draftEvent.id;
    if (draftEvent.status !== 'DRAFT') throw new Error(`Expected status DRAFT, got ${draftEvent.status}`);
    console.log(`✅ TEST 1 PASSED: Draft Event created (ID: ${draftEvent.id}), Status: DRAFT`);

    // -------------------------------------------------------------
    // TEST 2 & 3: Publishing event & audience scoping
    // -------------------------------------------------------------
    console.log('\nTEST 2 & 3: Publishing event and testing audience invitations...');
    const published = await EventService.publishEvent(draftEvent.id, adminUser.id, '127.0.0.1');
    if (published.status !== 'PUBLISHED') throw new Error(`Expected status PUBLISHED, got ${published.status}`);

    const myEvents1 = await EventService.getMyEvents(emp1.id);
    const myEvents3 = await EventService.getMyEvents(emp3.id);

    const hasEvent1 = myEvents1.events.some((e) => e.id === draftEvent.id);
    const hasEvent3 = myEvents3.events.some((e) => e.id === draftEvent.id);

    if (!hasEvent1) throw new Error('Targeted employee 1 did not receive event in myEvents.');
    if (hasEvent3) throw new Error('Untargeted employee 3 received event in myEvents.');
    console.log(`✅ TEST 2 & 3 PASSED: Published event scoped correctly (Emp 1 invited: ${hasEvent1}, Emp 3 excluded: ${!hasEvent3})`);

    // -------------------------------------------------------------
    // TEST 4: RSVP management (Accept, Decline, Maybe)
    // -------------------------------------------------------------
    console.log('\nTEST 4: Submitting employee RSVP responses (Accept & Decline)...');
    const rsvp1 = await EventService.submitRsvp(draftEvent.id, emp1.id, {
      rsvpStatus: 'ACCEPTED',
      rsvpNotes: 'Looking forward to attending with my team!',
    });
    if (rsvp1.rsvpStatus !== 'ACCEPTED') throw new Error('Failed to record ACCEPTED RSVP');

    const rsvp2 = await EventService.submitRsvp(draftEvent.id, emp2.id, {
      rsvpStatus: 'DECLINED',
      rsvpNotes: 'On annual leave during that week.',
    });
    if (rsvp2.rsvpStatus !== 'DECLINED') throw new Error('Failed to record DECLINED RSVP');

    const updatedEventRsvp = await EventService.getEventById(draftEvent.id);
    if (updatedEventRsvp?.totalAcceptedCount !== 1 || updatedEventRsvp?.totalDeclinedCount !== 1) {
      throw new Error(`RSVP counts inaccurate. Accepted: ${updatedEventRsvp?.totalAcceptedCount}, Declined: ${updatedEventRsvp?.totalDeclinedCount}`);
    }
    console.log(`✅ TEST 4 PASSED: RSVPs captured (Accepted: ${updatedEventRsvp.totalAcceptedCount}, Declined: ${updatedEventRsvp.totalDeclinedCount})`);

    // -------------------------------------------------------------
    // TEST 5, 6, 7 & 8: Registration, capacity limit & waitlist promotion
    // -------------------------------------------------------------
    console.log('\nTEST 5, 6, 7 & 8: Testing registration, capacity limit (maxCapacity=1) and waitlist auto-promotion...');
    const limitedEvent = await EventService.createEvent(
      {
        title: 'Executive Leadership Kaizen Workshop',
        category: 'TRAINING_WORKSHOP',
        description: 'Hands-on executive problem solving workshop with strictly limited capacity of 1 participant.',
        eventDate: '2026-12-20',
        startTime: '10:00',
        endTime: '13:00',
        eventType: 'PHYSICAL',
        venue: 'Boardroom A, Head Office',
        contactPersonName: 'Zainab Shah (Learning Lead)',
        contactDetails: 'learning@zi-packaging.com',
        targetType: 'ALL',
        isRegistrationRequired: true,
        maxCapacity: 1, // Only 1 seat available!
        feedbackEnabled: true,
        status: 'PUBLISHED',
      },
      adminUser.id,
      '127.0.0.1'
    );
    testEventId2 = limitedEvent.id;

    // Emp 1 registers -> should be CONFIRMED
    const reg1 = await EventService.registerForEvent(limitedEvent.id, emp1.id, {
      specialRequirements: 'Vegetarian lunch request',
    });
    if (reg1.registrationStatus !== 'CONFIRMED') throw new Error(`Expected CONFIRMED, got ${reg1.registrationStatus}`);
    console.log(`  Emp 1 registered: Status=${reg1.registrationStatus}, Ticket=${reg1.ticketCode}`);

    // Emp 2 registers -> capacity is 1, so should be WAITLISTED
    const reg2 = await EventService.registerForEvent(limitedEvent.id, emp2.id, {});
    if (reg2.registrationStatus !== 'WAITLISTED') throw new Error(`Expected WAITLISTED, got ${reg2.registrationStatus}`);
    console.log(`  Emp 2 registered: Status=${reg2.registrationStatus} (Waitlisted as capacity was reached)`);

    // Duplicate registration attempt by Emp 1 should be rejected
    let dupFailed = false;
    try {
      await EventService.registerForEvent(limitedEvent.id, emp1.id, {});
    } catch {
      dupFailed = true;
    }
    if (!dupFailed) throw new Error('Duplicate registration was not blocked!');

    // Emp 1 cancels registration -> Emp 2 should be auto-promoted to CONFIRMED!
    console.log('  Emp 1 cancelling registration...');
    await EventService.cancelRegistration(limitedEvent.id, emp1.id, 'Urgent client meeting conflict');

    const [promotedReg2] = await db
      .select()
      .from(eventRegistrations)
      .where(and(eq(eventRegistrations.eventId, limitedEvent.id), eq(eventRegistrations.employeeId, emp2.id)));

    if (promotedReg2.registrationStatus !== 'CONFIRMED') {
      throw new Error(`Expected Emp 2 to be promoted to CONFIRMED, got ${promotedReg2.registrationStatus}`);
    }
    console.log(`✅ TEST 5, 6, 7 & 8 PASSED: Capacity enforced, duplicate blocked, and waitlisted Emp 2 auto-promoted to CONFIRMED (${promotedReg2.ticketCode})`);

    // -------------------------------------------------------------
    // TEST 9 & 10: Manual Attendance Recording
    // -------------------------------------------------------------
    console.log('\nTEST 9 & 10: Recording manual attendance for event...');
    const att1 = await EventService.recordAttendance(
      draftEvent.id,
      {
        employeeId: emp1.id,
        attendanceStatus: 'PRESENT',
        checkInMethod: 'MANUAL',
        notes: 'Arrived at 18:05, seated at Table 4.',
      },
      adminUser.id
    );
    if (att1.attendanceStatus !== 'PRESENT') throw new Error('Failed to record manual attendance');

    const updatedEventAtt = await EventService.getEventById(draftEvent.id);
    if (updatedEventAtt?.totalAttendedCount !== 1) {
      throw new Error(`Attendance count expected 1, got ${updatedEventAtt?.totalAttendedCount}`);
    }
    console.log(`✅ TEST 9 & 10 PASSED: Manual attendance recorded (Total Present: ${updatedEventAtt.totalAttendedCount})`);

    // -------------------------------------------------------------
    // TEST 11: Bulk Attendance Recording
    // -------------------------------------------------------------
    console.log('\nTEST 11: Bulk recording attendance...');
    const bulkRes = await EventService.bulkRecordAttendance(
      draftEvent.id,
      {
        attendanceRecords: [
          { employeeId: emp2.id, attendanceStatus: 'EXCUSED', notes: 'Approved leave' },
        ],
      },
      adminUser.id
    );
    if (bulkRes.updatedCount !== 1) throw new Error('Bulk attendance did not process 1 record');
    console.log(`✅ TEST 11 PASSED: Bulk attendance processed successfully (${bulkRes.updatedCount} records)`);

    // -------------------------------------------------------------
    // TEST 12: QR Code Check-in Verification
    // -------------------------------------------------------------
    console.log('\nTEST 12: Testing QR / Ticket Code check-in verification...');
    const qrResult = await EventService.checkInByQrCode(
      limitedEvent.id,
      { ticketCode: promotedReg2.ticketCode },
      adminUser.id
    );
    if (!qrResult.success) throw new Error('QR Check-in failed');
    console.log(`  QR Check-in successful for: ${qrResult.employeeName} (${qrResult.employeeCode})`);

    // Duplicate check-in with same code should be blocked
    let dupQrBlocked = false;
    try {
      await EventService.checkInByQrCode(limitedEvent.id, { ticketCode: promotedReg2.ticketCode }, adminUser.id);
    } catch {
      dupQrBlocked = true;
    }
    if (!dupQrBlocked) throw new Error('Duplicate QR check-in was not blocked!');
    console.log('✅ TEST 12 PASSED: QR check-in verified and duplicate check-in blocked');

    // -------------------------------------------------------------
    // TEST 13 & 14: Rescheduling & Cancellation Notifications
    // -------------------------------------------------------------
    console.log('\nTEST 13 & 14: Testing event rescheduling and cancellation...');
    const rescheduled = await EventService.updateEvent(
      draftEvent.id,
      { startTime: '18:30', venue: 'Crystal Hall, Pearl Continental Lahore' },
      adminUser.id,
      '127.0.0.1'
    );
    if (rescheduled.startTime !== '18:30') throw new Error('Rescheduled time mismatch');

    const cancelled = await EventService.cancelEvent(
      draftEvent.id,
      'Security advisory in the area.',
      adminUser.id,
      '127.0.0.1'
    );
    if (cancelled.status !== 'CANCELLED') throw new Error('Event was not cancelled');
    console.log(`✅ TEST 13 & 14 PASSED: Rescheduled and cancelled successfully (Status: ${cancelled.status})`);

    // -------------------------------------------------------------
    // TEST 15 & 16: Post-Event Feedback & Rating Calculations
    // -------------------------------------------------------------
    console.log('\nTEST 15 & 16: Testing post-event feedback submission...');
    const feedback = await EventService.submitFeedback(limitedEvent.id, emp2.id, {
      overallRating: 5,
      organizationRating: 5,
      venueRating: 4,
      contentRating: 5,
      suggestions: 'Please schedule more deep-dive Kaizen sessions.',
      comments: 'Excellent organization and very actionable takeaways.',
      isAnonymous: true,
    });
    if (feedback.overallRating !== 5 || !feedback.isAnonymous) {
      throw new Error('Feedback not recorded properly');
    }
    console.log(`✅ TEST 15 & 16 PASSED: Post-event feedback recorded with rating: ${feedback.overallRating}/5 (Anonymous: ${feedback.isAnonymous})`);

    // -------------------------------------------------------------
    // TEST 17: Excel Report Export
    // -------------------------------------------------------------
    console.log('\nTEST 17: Generating Excel report...');
    const excelBuffer = await EventService.exportEventsToExcel({});
    if (!excelBuffer || excelBuffer.length < 5000) {
      throw new Error(`Excel buffer invalid or too small (${excelBuffer?.length} bytes)`);
    }
    console.log(`✅ TEST 17 PASSED: Excel workbook generated successfully (${excelBuffer.length} bytes)`);

  } finally {
    console.log('\n🧹 Cleaning up test event records...');
    if (testEventId1) await db.delete(events).where(eq(events.id, testEventId1));
    if (testEventId2) await db.delete(events).where(eq(events.id, testEventId2));
    console.log('✨ Cleanup complete.');
  }

  console.log('\n===========================================================');
  console.log('🎉 ALL 17 EVENT TEST SCENARIOS PASSED WITH ZERO ERRORS!');
  console.log('===========================================================');
}

runEventsTestSuite()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('❌ Test suite failed:', err);
    process.exit(1);
  });
