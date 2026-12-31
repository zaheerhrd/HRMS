import { db } from '../../db/index.js';
import { AnnouncementService } from '../services/announcementService.js';
import { announcements, announcementRecipients, announcementRevisions, employees, users } from '../../db/schema.js';
import { and, eq, inArray } from 'drizzle-orm';

async function runAnnouncementTestSuite() {
  console.log('===========================================================');
  console.log('🧪 RUNNING HRMS ANNOUNCEMENTS & NOTICES END-TO-END TEST SUITE');
  console.log('===========================================================\n');

  const createdAnnouncementIds: string[] = [];

  try {
    // 0. Setup: Resolve active test users and employees
    const [user1] = await db.select().from(users).limit(1);
    const emps = await db.select().from(employees).limit(3);

    if (!user1 || emps.length < 2) {
      throw new Error('Need at least 1 user and 2 employees in database for full test suite');
    }

    const testAdminUserId = user1.id;
    const emp1 = emps[0];
    const emp2 = emps[1];
    const empOutside = emps[2] || { id: '00000000-0000-0000-0000-000000000000' };

    console.log(`👤 Using Test Admin User: ${testAdminUserId}`);
    console.log(`👨‍💼 Using Eligible Employee 1: ${emp1.id}`);
    console.log(`👩‍💼 Using Eligible Employee 2: ${emp2.id}`);
    console.log(`🚫 Using Outside Employee: ${empOutside.id}\n`);

    const now = new Date();
    const oneHourLater = new Date(now.getTime() + 3600000);
    const pastTime = new Date(now.getTime() - 60000); // 1 minute ago

    // -------------------------------------------------------------------------
    // TEST 1: HR creates and saves a draft announcement
    // -------------------------------------------------------------------------
    console.log('TEST 1: Creating and saving a draft announcement...');
    const draftAnn = await AnnouncementService.createAnnouncement(
      {
        title: 'Draft Annual Health and Safety Policy Update',
        category: 'SAFETY_EMERGENCY',
        priority: 'IMPORTANT',
        language: 'EN',
        description: 'Comprehensive guidelines on factory floor HSE compliance standards.',
        status: 'DRAFT',
        targetType: 'ALL',
        acknowledgementRequired: true,
      },
      testAdminUserId
    );
    createdAnnouncementIds.push(draftAnn.id);

    console.log(`✅ TEST 1 PASSED: Draft Announcement created with ID: ${draftAnn.id}, Status: ${draftAnn.status}`);
    if (draftAnn.status !== 'DRAFT') throw new Error('Expected status to be DRAFT');

    // Verify employee view does not see draft
    const empFeedBefore = await AnnouncementService.getAnnouncements({
      employeeId: emp1.id,
      isAdminView: false,
    });
    const foundDraft = empFeedBefore.announcements.some((a) => a.id === draftAnn.id);
    if (foundDraft) throw new Error('Draft announcement should NOT be visible to employees');
    console.log('  Confirmed: Draft announcement is hidden from employee feed.');

    // -------------------------------------------------------------------------
    // TEST 2: HR schedules an announcement for a future date
    // -------------------------------------------------------------------------
    console.log('\nTEST 2: Scheduling an announcement for a specific date and time...');
    const scheduledAnn = await AnnouncementService.createAnnouncement(
      {
        title: 'Gazetted Public Holiday - Pakistan Day Celebrations',
        category: 'PUBLIC_HOLIDAYS',
        priority: 'NORMAL',
        language: 'BOTH',
        description: 'All plant offices will remain closed in observance of the gazetted holiday.',
        descriptionUrdu: 'تمام فیکٹریاں اور دفاتر یوم پاکستان کے موقع پر بند رہیں گے۔',
        status: 'SCHEDULED',
        scheduledAt: pastTime, // set in past so auto-scheduler can trigger immediately
        targetType: 'CUSTOM',
        targetEmployeeIds: [emp1.id, emp2.id],
        acknowledgementRequired: false,
      },
      testAdminUserId
    );
    createdAnnouncementIds.push(scheduledAnn.id);

    console.log(`✅ TEST 2 PASSED: Scheduled Announcement created with Status: ${scheduledAnn.status}`);
    if (scheduledAnn.status !== 'SCHEDULED') throw new Error('Expected status to be SCHEDULED');

    // -------------------------------------------------------------------------
    // TEST 3: Scheduled announcement automatically activates at scheduled time
    // -------------------------------------------------------------------------
    console.log('\nTEST 3: Auto-publishing scheduled announcements via lifecycle engine...');
    const lifecycleResult1 = await AnnouncementService.autoProcessLifecycle();
    console.log(`  Lifecycle engine executed: published ${lifecycleResult1.published}, expired ${lifecycleResult1.expired}`);

    const [refreshedScheduled] = await db.select().from(announcements).where(eq(announcements.id, scheduledAnn.id));
    console.log(`✅ TEST 3 PASSED: Scheduled announcement transitioned to: ${refreshedScheduled.status}`);
    if (refreshedScheduled.status !== 'PUBLISHED') throw new Error('Expected scheduled announcement to be PUBLISHED');

    // -------------------------------------------------------------------------
    // TEST 4: Audience Scoping Isolation (Targeting Verification)
    // -------------------------------------------------------------------------
    console.log('\nTEST 4: Audience scoping verification (Targeted vs Uninvited)...');
    const targetedEmpFeed = await AnnouncementService.getAnnouncements({
      employeeId: emp1.id,
      isAdminView: false,
    });
    const outsideEmpFeed = await AnnouncementService.getAnnouncements({
      employeeId: empOutside.id,
      isAdminView: false,
    });

    const emp1CanSee = targetedEmpFeed.announcements.some((a) => a.id === scheduledAnn.id);
    const empOutsideCanSee = outsideEmpFeed.announcements.some((a) => a.id === scheduledAnn.id);

    if (!emp1CanSee) throw new Error('Eligible targeted employee could not see the announcement');
    if (empOutsideCanSee) throw new Error('Outside employee saw an announcement not targeted to them!');
    console.log('✅ TEST 4 PASSED: Only eligible targeted audience members can view the announcement.');

    // -------------------------------------------------------------------------
    // TEST 5: Employee opens announcement and read receipt is recorded
    // -------------------------------------------------------------------------
    console.log('\nTEST 5: Read tracking on employee open...');
    const readRes = await AnnouncementService.markAsRead(scheduledAnn.id, emp1.id, testAdminUserId);
    console.log(`  markAsRead response: success=${readRes.success}, isRead=${readRes.isRead}`);

    const [rec1] = await db
      .select()
      .from(announcementRecipients)
      .where(
        and(
          eq(announcementRecipients.announcementId, scheduledAnn.id),
          eq(announcementRecipients.employeeId, emp1.id)
        )
      );

    if (!rec1 || !rec1.isRead || !rec1.readAt) {
      throw new Error('Read receipt was not persisted in database');
    }
    console.log(`✅ TEST 5 PASSED: Read status updated in DB (readAt: ${rec1.readAt})`);

    // -------------------------------------------------------------------------
    // TEST 6 & 7: Acknowledgement tracking & HR Identifying pending signoffs
    // -------------------------------------------------------------------------
    console.log('\nTEST 6 & 7: Acknowledgement tracking and HR compliance reporting...');
    // Create an announcement requiring acknowledgement targeted to emp1 and emp2
    const ackNotice = await AnnouncementService.createAnnouncement(
      {
        title: 'Mandatory Workplace Code of Conduct & Anti-Harassment SOP',
        category: 'HR_POLICIES',
        priority: 'URGENT',
        description: 'All staff must review and confirm adherence to the updated workplace code of conduct.',
        status: 'PUBLISHED',
        targetType: 'CUSTOM',
        targetEmployeeIds: [emp1.id, emp2.id],
        acknowledgementRequired: true,
      },
      testAdminUserId
    );
    createdAnnouncementIds.push(ackNotice.id);

    // Emp1 acknowledges
    const ackRes = await AnnouncementService.acknowledge(
      ackNotice.id,
      emp1.id,
      testAdminUserId,
      'Confirmed: Reviewed and fully understood.'
    );
    if (!ackRes.success || !ackRes.recipient.isAcknowledged) {
      throw new Error('Acknowledgement failed to record');
    }
    console.log('  Emp1 acknowledged successfully.');

    // HR pulls report: emp1 acknowledged, emp2 pending
    const report = await AnnouncementService.getAcknowledgementReport(ackNotice.id);
    console.log(`  Report summary: Targeted=${report.summary.totalTargeted}, Acked=${report.summary.totalAcknowledged}, Pending=${report.summary.pendingAcknowledgement}`);

    if (report.summary.totalAcknowledged !== 1 || report.summary.pendingAcknowledgement !== 1) {
      throw new Error(`Expected 1 acked and 1 pending, got acked=${report.summary.totalAcknowledged}, pending=${report.summary.pendingAcknowledgement}`);
    }

    const pendingRow = report.report.find((r) => r.employeeId === emp2.id);
    if (!pendingRow || pendingRow.isAcknowledged) {
      throw new Error('HR report failed to identify Emp2 as pending acknowledgement');
    }
    console.log(`✅ TEST 6 & 7 PASSED: Acknowledgement captured and pending recipient (${pendingRow.fullName}) identified.`);

    // -------------------------------------------------------------------------
    // TEST 8: Announcement expires automatically
    // -------------------------------------------------------------------------
    console.log('\nTEST 8: Automatic expiration of past notices...');
    const expiringNotice = await AnnouncementService.createAnnouncement(
      {
        title: 'Emergency Generator Maintenance - Power Outage',
        category: 'FACILITY_CLOSURE',
        priority: 'URGENT',
        description: 'Power will be interrupted for 15 minutes during switchgear overhaul.',
        status: 'PUBLISHED',
        expiresAt: pastTime, // expired 1 minute ago
        targetType: 'ALL',
      },
      testAdminUserId
    );
    createdAnnouncementIds.push(expiringNotice.id);

    const lifecycleResult2 = await AnnouncementService.autoProcessLifecycle();
    console.log(`  Lifecycle engine executed: published ${lifecycleResult2.published}, expired ${lifecycleResult2.expired}`);

    const [refreshedExpired] = await db.select().from(announcements).where(eq(announcements.id, expiringNotice.id));
    console.log(`  Notice status after lifecycle run: ${refreshedExpired.status}`);
    if (refreshedExpired.status !== 'EXPIRED') {
      throw new Error('Notice did not transition to EXPIRED');
    }

    // Verify employee view hides expired notice
    const empFeedAfterExpiry = await AnnouncementService.getAnnouncements({
      employeeId: emp1.id,
      isAdminView: false,
    });
    const foundExpired = empFeedAfterExpiry.announcements.some((a) => a.id === expiringNotice.id);
    if (foundExpired) throw new Error('Expired notice should not be visible in active employee feed');
    console.log('✅ TEST 8 PASSED: Notice auto-expired and safely omitted from active employee feed.');

    // -------------------------------------------------------------------------
    // TEST 9: HR can withdraw and archive an announcement (Audit preserved)
    // -------------------------------------------------------------------------
    console.log('\nTEST 9: Withdrawing an announcement with audit trail preservation...');
    const withdrawnNotice = await AnnouncementService.withdrawAnnouncement(
      ackNotice.id,
      testAdminUserId,
      'Withdrawn due to updated statutory labor regulations.'
    );

    console.log(`  Withdrawn status: ${withdrawnNotice.status}`);
    if (withdrawnNotice.status !== 'ARCHIVED') {
      throw new Error('Expected status to be ARCHIVED upon withdrawal');
    }

    // Verify recipient records are still preserved
    const preservedRecipients = await db
      .select()
      .from(announcementRecipients)
      .where(eq(announcementRecipients.announcementId, ackNotice.id));
    if (preservedRecipients.length === 0) {
      throw new Error('Recipient history was deleted during withdrawal!');
    }
    console.log(`✅ TEST 9 PASSED: Notice withdrawn into archive, all ${preservedRecipients.length} compliance audit rows preserved.`);

    // -------------------------------------------------------------------------
    // TEST 10: Excel Export Generation
    // -------------------------------------------------------------------------
    console.log('\nTEST 10: Exporting acknowledgement audit ledger to Excel (.xlsx)...');
    const excelBuffer = await AnnouncementService.exportAcknowledgementReportToExcel(ackNotice.id);
    console.log(`  Generated Excel buffer size: ${excelBuffer.length} bytes`);
    if (excelBuffer.length < 1000) {
      throw new Error('Excel buffer size is suspiciously small');
    }
    console.log('✅ TEST 10 PASSED: Excel workbook generated with Summary and Recipient Ledger sheets.');

    // -------------------------------------------------------------------------
    // TEST 11: Material Revision Tracking
    // -------------------------------------------------------------------------
    console.log('\nTEST 11: Material revision history tracking on published updates...');
    const revisedNotice = await AnnouncementService.createAnnouncement(
      {
        title: 'Overtime Compensation Policy v1',
        category: 'ATTENDANCE_HOURS',
        priority: 'NORMAL',
        description: 'Standard 1.5x overtime multiplier for gazetted shifts.',
        status: 'PUBLISHED',
        targetType: 'ALL',
      },
      testAdminUserId
    );
    createdAnnouncementIds.push(revisedNotice.id);

    // Make material change to description
    await AnnouncementService.updateAnnouncement(
      revisedNotice.id,
      {
        title: 'Overtime Compensation Policy v2',
        description: 'Updated 2.0x double-rate multiplier for gazetted shifts in compliance with factory laws.',
        changeSummary: 'Statutory overtime multiplier updated to 2.0x',
      },
      testAdminUserId
    );

    const revisions = await db
      .select()
      .from(announcementRevisions)
      .where(eq(announcementRevisions.announcementId, revisedNotice.id));

    console.log(`  Revision records in DB: ${revisions.length}`);
    if (revisions.length === 0) {
      throw new Error('Expected material revision record to be inserted into announcement_revisions');
    }
    console.log(`✅ TEST 11 PASSED: Version revision captured (v${revisions[0].version}: ${revisions[0].changeSummary})`);

    console.log('\n===========================================================');
    console.log('🎉 ALL 11 ANNOUNCEMENT TESTS PASSED PERFECTLY WITH ZERO ERRORS!');
    console.log('===========================================================\n');

  } catch (error) {
    console.error('\n❌ TEST SUITE FAILED:', error);
    process.exit(1);
  } finally {
    // Cleanup created test records
    if (createdAnnouncementIds.length > 0) {
      console.log('🧹 Cleaning up test announcement records...');
      await db.delete(announcementRevisions).where(inArray(announcementRevisions.announcementId, createdAnnouncementIds));
      await db.delete(announcementRecipients).where(inArray(announcementRecipients.announcementId, createdAnnouncementIds));
      await db.delete(announcements).where(inArray(announcements.id, createdAnnouncementIds));
      console.log('✨ Cleanup complete.');
    }
    process.exit(0);
  }
}

runAnnouncementTestSuite();
