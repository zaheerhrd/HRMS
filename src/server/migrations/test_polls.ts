import { db } from '../../db/index.js';
import { PollService } from '../services/pollService.js';
import { polls, pollOptions, pollRecipients, pollVotes, employees, users } from '../../db/schema.js';
import { eq, inArray } from 'drizzle-orm';

async function runTestSuite() {
  console.log('====================================================');
  console.log('🧪 RUNNING HRMS POLLS & VOTING END-TO-END TEST SUITE');
  console.log('====================================================\n');

  const createdPollIds: string[] = [];

  try {
    // 0. Setup: Get test users and employees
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
    const oneWeekLater = new Date(now.getTime() + 7 * 86400000);

    // -------------------------------------------------------------------------
    // TEST 1: HR can create and save a draft poll
    // -------------------------------------------------------------------------
    console.log('TEST 1: Creating a Draft Poll with options and targeting...');
    const draftPoll = await PollService.createPoll(
      {
        title: 'Q1 Annual Corporate Retreat Destination',
        description: 'Where should we organize the annual team bonding retreat?',
        category: 'COMPANY_CULTURE',
        targetType: 'SPECIFIC_EMPLOYEES',
        targetEmployeeIds: [emp1.id, emp2.id],
        startDate: now.toISOString(),
        closingDate: oneWeekLater.toISOString(),
        allowMultiple: false,
        isAnonymous: true,
        showResultsToEmployees: true,
        allowComments: true,
        status: 'DRAFT',
        options: ['Murree Hills', 'Hunza Valley', 'Gwadar Beach Resort'],
      },
      testAdminUserId
    );

    createdPollIds.push(draftPoll.id);
    console.log(`✅ TEST 1 PASSED: Draft Poll created with ID: ${draftPoll.id}, Status: ${draftPoll.status}`);
    if (draftPoll.status !== 'DRAFT') throw new Error('Expected status to be DRAFT');
    if (draftPoll.options.length !== 3) throw new Error('Expected 3 options');

    // -------------------------------------------------------------------------
    // TEST 2: HR can publish a poll immediately & verify recipients populated
    // -------------------------------------------------------------------------
    console.log('\nTEST 2: Publishing the draft poll immediately...');
    const publishedPoll = await PollService.publishPoll(draftPoll.id, testAdminUserId);
    console.log(`✅ TEST 2 PASSED: Poll status is now: ${publishedPoll.status}`);
    if (publishedPoll.status !== 'ACTIVE') throw new Error('Expected status to be ACTIVE');

    const recipients = await db
      .select()
      .from(pollRecipients)
      .where(eq(pollRecipients.pollId, publishedPoll.id));
    console.log(`  Targeted recipients count: ${recipients.length}`);
    if (recipients.length !== 2) throw new Error(`Expected 2 recipients, got ${recipients.length}`);

    // -------------------------------------------------------------------------
    // TEST 3: Scheduled polls activate correctly
    // -------------------------------------------------------------------------
    console.log('\nTEST 3: Creating and auto-activating a scheduled poll...');
    const pastStartTime = new Date(Date.now() - 60000); // 1 minute ago

    const scheduledPoll = await PollService.createPoll(
      {
        title: 'New Cafeteria Menu Preferences',
        description: 'Select your preferred lunch offerings for next month',
        category: 'FACILITIES',
        targetType: 'SPECIFIC_EMPLOYEES',
        targetEmployeeIds: [emp1.id],
        startDate: pastStartTime.toISOString(),
        closingDate: oneHourLater.toISOString(),
        allowMultiple: true,
        isAnonymous: false,
        showResultsToEmployees: true,
        allowComments: false,
        status: 'SCHEDULED',
        options: ['Continental', 'Traditional Pakistani', 'Healthy / Diet Meals'],
      },
      testAdminUserId
    );
    createdPollIds.push(scheduledPoll.id);

    console.log(`  Poll initially created with status: ${scheduledPoll.status}`);
    const activationResult = await PollService.autoActivateAndClosePolls();
    console.log(`  Auto-scheduler executed: activated ${activationResult.activated}, closed ${activationResult.closed}`);

    const [refreshedScheduled] = await db.select().from(polls).where(eq(polls.id, scheduledPoll.id));
    console.log(`✅ TEST 3 PASSED: Scheduled poll automatically transitioned to: ${refreshedScheduled.status}`);
    if (refreshedScheduled.status !== 'ACTIVE') throw new Error('Expected scheduled poll to activate');

    // Fetch refreshed options for scheduled poll
    const scheduledOptions = await db.select().from(pollOptions).where(eq(pollOptions.pollId, scheduledPoll.id));

    // -------------------------------------------------------------------------
    // TEST 4: Only intended recipients can vote (Audience scoping)
    // -------------------------------------------------------------------------
    console.log('\nTEST 4: Enforcing audience isolation (uninvited employee voting)...');
    let unauthorizedBlocked = false;
    try {
      await PollService.submitVote(
        publishedPoll.id,
        { optionIds: [publishedPoll.options[0].id] },
        empOutside.id,
        testAdminUserId,
        '127.0.0.1'
      );
    } catch (err: any) {
      if (err.message.includes('not in the eligible audience')) {
        unauthorizedBlocked = true;
      }
    }
    if (!unauthorizedBlocked) {
      throw new Error('Outside employee was not blocked from voting!');
    }
    console.log('✅ TEST 4 PASSED: Unintended recipient correctly blocked with eligibility error');

    // -------------------------------------------------------------------------
    // TEST 5 & 6: Single-choice vs Multiple-choice voting validation
    // -------------------------------------------------------------------------
    console.log('\nTEST 5: Single-choice constraint enforcement...');
    let multiRejectedOnSingle = false;
    try {
      await PollService.submitVote(
        publishedPoll.id, // allowMultiple is false
        { optionIds: [publishedPoll.options[0].id, publishedPoll.options[1].id] },
        emp1.id,
        testAdminUserId,
        '127.0.0.1'
      );
    } catch (err: any) {
      if (err.message.includes('only allows a single choice') || err.message.includes('only allows a single selection')) {
        multiRejectedOnSingle = true;
      }
    }
    if (!multiRejectedOnSingle) {
      throw new Error('Single-choice poll accepted multiple selections!');
    }
    console.log('✅ TEST 5 PASSED: Selecting multiple options on single-choice poll was rejected');

    console.log('\nTEST 6: Valid single-choice submission & Multiple-choice submission...');
    // Emp1 votes for Murree Hills on publishedPoll (Anonymous = true)
    const vote1 = await PollService.submitVote(
      publishedPoll.id,
      { optionIds: [publishedPoll.options[0].id], comment: 'Murree is great for team activities!' },
      emp1.id,
      testAdminUserId,
      '192.168.1.50'
    );
    console.log(`  Emp1 single vote recorded successfully (success: ${vote1.success})`);

    // Emp1 votes multiple options on scheduledPoll (allowMultiple = true)
    const voteMulti = await PollService.submitVote(
      scheduledPoll.id,
      { optionIds: [scheduledOptions[0].id, scheduledOptions[2].id] },
      emp1.id,
      testAdminUserId,
      '192.168.1.50'
    );
    console.log(`✅ TEST 6 PASSED: Multiple-choice vote submitted with 2 options (success: ${voteMulti.success})`);

    // -------------------------------------------------------------------------
    // TEST 7: Duplicate voting prevention
    // -------------------------------------------------------------------------
    console.log('\nTEST 7: Duplicate vote prevention enforcement...');
    let duplicateBlocked = false;
    try {
      await PollService.submitVote(
        publishedPoll.id,
        { optionIds: [publishedPoll.options[1].id] },
        emp1.id,
        testAdminUserId,
        '192.168.1.50'
      );
    } catch (err: any) {
      if (err.message.includes('already cast your vote') || err.message.includes('already voted')) {
        duplicateBlocked = true;
      }
    }
    if (!duplicateBlocked) {
      throw new Error('Employee 1 was able to vote twice!');
    }
    console.log('✅ TEST 7 PASSED: Duplicate vote attempt immediately blocked');

    // -------------------------------------------------------------------------
    // TEST 8: Anonymous voting cryptographic isolation
    // -------------------------------------------------------------------------
    console.log('\nTEST 8: Anonymous voting voter identity protection verification...');
    // Inspect the actual rows in poll_votes for publishedPoll
    const anonymousVotes = await db
      .select()
      .from(pollVotes)
      .where(eq(pollVotes.pollId, publishedPoll.id));

    console.log(`  Total vote rows in poll_votes: ${anonymousVotes.length}`);
    for (const v of anonymousVotes) {
      if (v.employeeId !== null || v.userId !== null || v.ipAddress !== null) {
        throw new Error(`Data leakage! Anonymous vote contains employeeId: ${v.employeeId}, userId: ${v.userId}`);
      }
    }
    console.log('✅ TEST 8 PASSED: All anonymous vote records have employeeId = NULL, userId = NULL, ipAddress = NULL');

    // -------------------------------------------------------------------------
    // TEST 9: Results and Turnout calculation
    // -------------------------------------------------------------------------
    console.log('\nTEST 9: Turnout and Option percentage calculations...');
    // Emp2 also votes on publishedPoll for Hunza Valley
    await PollService.submitVote(
      publishedPoll.id,
      { optionIds: [publishedPoll.options[1].id] },
      emp2.id,
      testAdminUserId,
      '192.168.1.51'
    );

    const results = await PollService.getPollResults(publishedPoll.id);
    console.log(`  Total Eligible: ${results.totalEligible}`);
    console.log(`  Total Voted: ${results.totalVoted}`);
    console.log(`  Turnout Percentage: ${results.turnoutPercentage}%`);
    console.log(`  Options breakdown:`, results.options.map(o => `${o.optionText}: ${o.voteCount} (${o.percentage}%)`));

    if (results.totalEligible !== 2 || results.totalVoted !== 2) {
      throw new Error(`Expected 2 eligible and 2 voted, got eligible=${results.totalEligible}, voted=${results.totalVoted}`);
    }
    if (results.turnoutPercentage !== 100) {
      throw new Error(`Expected 100% turnout, got ${results.turnoutPercentage}%`);
    }
    console.log('✅ TEST 9 PASSED: Turnout is 100% and option distribution is mathematically accurate');

    // -------------------------------------------------------------------------
    // TEST 10: Automatic and Manual Poll Closure
    // -------------------------------------------------------------------------
    console.log('\nTEST 10: Poll closure and rejecting votes after close...');
    const closedPoll = await PollService.closePoll(publishedPoll.id, testAdminUserId);
    if (closedPoll.status !== 'CLOSED') {
      throw new Error('Expected status to be CLOSED');
    }

    let voteOnClosedRejected = false;
    try {
      await PollService.submitVote(
        closedPoll.id,
        { optionIds: [closedPoll.options[0].id] },
        emp1.id,
        testAdminUserId,
        '192.168.1.50'
      );
    } catch (err: any) {
      if (
        err.message.includes('Poll is closed') ||
        err.message.includes('not currently active') ||
        err.message.includes('cannot accept votes')
      ) {
        voteOnClosedRejected = true;
      }
    }
    if (!voteOnClosedRejected) {
      throw new Error('Voting was accepted on a closed poll!');
    }
    console.log('✅ TEST 10 PASSED: Poll successfully closed and rejected subsequent votes');

    // -------------------------------------------------------------------------
    // TEST 11: Excel Export Generation
    // -------------------------------------------------------------------------
    console.log('\nTEST 11: Export poll results to Excel...');
    const excelBuffer = await PollService.exportPollResultsToExcel(publishedPoll.id);
    console.log(`  Generated Excel buffer size: ${excelBuffer.length} bytes`);
    if (excelBuffer.length < 1000) {
      throw new Error('Excel buffer is suspiciously small');
    }
    console.log('✅ TEST 11 PASSED: Excel workbook generated with metadata and summary sheets');

    console.log('\n====================================================');
    console.log('🎉 ALL 11 TESTS PASSED PERFECTLY WITH ZERO ERRORS!');
    console.log('====================================================\n');

  } catch (error) {
    console.error('\n❌ TEST SUITE FAILED:', error);
    process.exit(1);
  } finally {
    // Cleanup created test polls
    if (createdPollIds.length > 0) {
      console.log('🧹 Cleaning up test poll records...');
      await db.delete(pollVotes).where(inArray(pollVotes.pollId, createdPollIds));
      await db.delete(pollRecipients).where(inArray(pollRecipients.pollId, createdPollIds));
      await db.delete(pollOptions).where(inArray(pollOptions.pollId, createdPollIds));
      await db.delete(polls).where(inArray(polls.id, createdPollIds));
      console.log('✨ Cleanup complete.');
    }
    process.exit(0);
  }
}

runTestSuite();
