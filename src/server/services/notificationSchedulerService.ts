import { and, eq, sql } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  companies,
  employeeDocuments,
  employees,
} from '../../db/schema.ts';
import { NotificationService } from './notificationService.ts';
import { getCentralPendingApprovals } from '../workflowEngine.ts';

export class NotificationSchedulerService {
  /**
   * Run all daily scheduled checks (Birthdays, Anniversaries, Probation, Contract, Documents, Overdue Approvals).
   * Can be triggered by cron or manually through the Administration Dashboard.
   */
  public static async runDailyChecks(): Promise<{
    date: string;
    birthdaysTriggered: number;
    anniversariesTriggered: number;
    probationsTriggered: number;
    contractsTriggered: number;
    documentsTriggered: number;
    overdueApprovalsTriggered: number;
  }> {
    // Current date in Asia/Karachi (GMT+5)
    const now = new Date();
    const karachiDateStr = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Karachi',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(now);

    const [currentYearStr, currentMonthStr, currentDayStr] = karachiDateStr.split('-');
    const currentYear = parseInt(currentYearStr, 10);
    const currentMonth = parseInt(currentMonthStr, 10);
    const currentDay = parseInt(currentDayStr, 10);

    const isLeapYear = (year: number) => (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;

    let birthdaysTriggered = 0;
    let anniversariesTriggered = 0;
    let probationsTriggered = 0;
    let contractsTriggered = 0;
    let documentsTriggered = 0;
    let overdueApprovalsTriggered = 0;

    // 1. Fetch active employees
    const activeEmployees = await db
      .select({
        id: employees.id,
        employeeId: employees.employeeId,
        fullName: employees.fullName,
        companyId: employees.companyId,
        companyName: companies.companyName,
        dateOfBirth: employees.dateOfBirth,
        joiningDate: employees.joiningDate,
        confirmationDate: employees.confirmationDate,
        confirmationStatus: employees.confirmationStatus,
        employmentStatus: employees.employmentStatus,
        officialEmail: employees.officialEmail,
        personalEmail: employees.personalEmail,
        departmentId: employees.departmentId,
        designationId: employees.designationId,
        reportingToEmployeeId: employees.reportingToEmployeeId,
      })
      .from(employees)
      .leftJoin(companies, eq(employees.companyId, companies.id))
      .where(eq(employees.status, 'ACTIVE'));

    // Check each active employee
    for (const emp of activeEmployees) {
      // ---------------------------------------------------------
      // A. BIRTHDAY GREETINGS
      // ---------------------------------------------------------
      if (emp.dateOfBirth) {
        const [dobY, dobM, dobD] = emp.dateOfBirth.split('-').map((v) => parseInt(v, 10));
        let isBirthdayToday = dobM === currentMonth && dobD === currentDay;

        // Handle leap year February 29th for non-leap years (celebrate on Feb 28)
        if (!isBirthdayToday && dobM === 2 && dobD === 29 && !isLeapYear(currentYear)) {
          if (currentMonth === 2 && currentDay === 28) {
            isBirthdayToday = true;
          }
        }

        if (isBirthdayToday) {
          const idempotencyKey = `BIRTHDAY_${emp.id}_${currentYear}`;
          const result = await NotificationService.emitEvent({
            eventType: 'BIRTHDAY_GREETING',
            sourceModule: 'PERSONNEL',
            sourceTransactionRef: emp.id,
            companyId: emp.companyId,
            employeeId: emp.id,
            recipientType: 'EMPLOYEE',
            category: 'GREETING',
            priority: 'LOW',
            templateCode: 'BIRTHDAY_GREETING',
            payload: {
              employee_name: emp.fullName,
              company_name: emp.companyName || 'Indus Group',
              birth_year: dobY,
            },
            idempotencyKey,
            requiredChannels: ['IN_APP', 'EMAIL'],
          });

          if (result.success && !result.skipped) {
            birthdaysTriggered++;
          }
        }
      }

      // ---------------------------------------------------------
      // B. WORK ANNIVERSARY
      // ---------------------------------------------------------
      if (emp.joiningDate) {
        const [joinY, joinM, joinD] = emp.joiningDate.split('-').map((v) => parseInt(v, 10));
        const isAnniversaryToday = joinM === currentMonth && joinD === currentDay;

        if (isAnniversaryToday) {
          const yearsCompleted = currentYear - joinY;
          if (yearsCompleted >= 1) {
            const idempotencyKey = `ANNIVERSARY_${emp.id}_${yearsCompleted}_${currentYear}`;
            const result = await NotificationService.emitEvent({
              eventType: 'WORK_ANNIVERSARY',
              sourceModule: 'PERSONNEL',
              sourceTransactionRef: emp.id,
              companyId: emp.companyId,
              employeeId: emp.id,
              recipientType: 'EMPLOYEE',
              category: 'GREETING',
              priority: 'LOW',
              templateCode: 'WORK_ANNIVERSARY',
              payload: {
                employee_name: emp.fullName,
                years_completed: yearsCompleted,
                company_name: emp.companyName || 'Indus Group',
              },
              idempotencyKey,
              requiredChannels: ['IN_APP', 'EMAIL'],
            });

            if (result.success && !result.skipped) {
              anniversariesTriggered++;
            }
          }
        }
      }

      // ---------------------------------------------------------
      // C. PROBATION EXPIRY REMINDERS
      // ---------------------------------------------------------
      if (emp.employmentStatus === 'PROBATION' || emp.confirmationStatus === 'PENDING') {
        let probEndDateStr = emp.confirmationDate;

        // Fallback: 90 days after joining date
        if (!probEndDateStr && emp.joiningDate) {
          const jDate = new Date(emp.joiningDate);
          jDate.setDate(jDate.getDate() + 90);
          probEndDateStr = jDate.toISOString().split('T')[0];
        }

        if (probEndDateStr) {
          const diffMs = new Date(probEndDateStr).getTime() - new Date(karachiDateStr).getTime();
          const daysLeft = Math.ceil(diffMs / (1000 * 60 * 60 * 24));

          // Remind at 30, 15, 7, and 0 days
          if ([30, 15, 7, 0].includes(daysLeft)) {
            const idempotencyKey = `PROBATION_EXPIRY_${emp.id}_${daysLeft}_${currentYear}`;
            const result = await NotificationService.emitEvent({
              eventType: 'PROBATION_EXPIRY',
              sourceModule: 'PERSONNEL',
              sourceTransactionRef: emp.id,
              companyId: emp.companyId,
              employeeId: emp.id,
              recipientType: 'MANAGER',
              category: 'REMINDER',
              priority: 'HIGH',
              templateCode: 'PROBATION_EXPIRY',
              payload: {
                employee_name: emp.fullName,
                employee_id: emp.employeeId,
                department_name: 'Operations / General',
                probation_end_date: probEndDateStr,
                days_left: daysLeft === 0 ? 'Today (Final Day)' : `${daysLeft} day(s)`,
              },
              actionUrl: `/personnel/employees?id=${emp.id}`,
              idempotencyKey,
              requiredChannels: ['IN_APP', 'EMAIL'],
            });

            if (result.success && !result.skipped) {
              probationsTriggered++;
            }
          }
        }
      }
    }

    // ---------------------------------------------------------
    // D. DOCUMENT EXPIRY REMINDERS
    // ---------------------------------------------------------
    try {
      const expiringDocuments = await db
        .select({
          id: employeeDocuments.id,
          employeeId: employeeDocuments.employeeId,
          documentType: employeeDocuments.documentType,
          documentNumber: employeeDocuments.documentNumber,
          expiryDate: employeeDocuments.expiryDate,
          companyId: employees.companyId,
          fullName: employees.fullName,
        })
        .from(employeeDocuments)
        .leftJoin(employees, eq(employeeDocuments.employeeId, employees.id))
        .where(
          and(
            sql`${employeeDocuments.expiryDate} IS NOT NULL`,
            eq(employeeDocuments.verificationStatus, 'VERIFIED')
          )
        );

      for (const doc of expiringDocuments) {
        if (!doc.expiryDate) continue;

        const diffMs = new Date(doc.expiryDate).getTime() - new Date(karachiDateStr).getTime();
        const daysLeft = Math.ceil(diffMs / (1000 * 60 * 60 * 24));

        if ([30, 15, 7, 0].includes(daysLeft)) {
          const idempotencyKey = `DOC_EXPIRY_${doc.id}_${daysLeft}_${currentYear}`;
          const result = await NotificationService.emitEvent({
            eventType: 'DOCUMENT_EXPIRY',
            sourceModule: 'DOCUMENTS',
            sourceTransactionRef: doc.id,
            companyId: doc.companyId,
            employeeId: doc.employeeId,
            recipientType: 'EMPLOYEE',
            category: 'REMINDER',
            priority: daysLeft <= 7 ? 'HIGH' : 'MEDIUM',
            templateCode: 'DOCUMENT_EXPIRY',
            payload: {
              employee_name: doc.fullName || 'Employee',
              document_type: doc.documentType,
              document_number: doc.documentNumber || 'N/A',
              expiry_date: doc.expiryDate,
              days_left: daysLeft === 0 ? 'Expires Today' : `${daysLeft} day(s)`,
            },
            actionUrl: `/personnel/employees?id=${doc.employeeId}&tab=documents`,
            idempotencyKey,
            requiredChannels: ['IN_APP', 'EMAIL'],
          });

          if (result.success && !result.skipped) {
            documentsTriggered++;
          }
        }
      }
    } catch (docErr) {
      console.warn('[NotificationSchedulerService] Error evaluating document expiries:', docErr);
    }

    // ---------------------------------------------------------
    // E. OVERDUE APPROVAL SLA REMINDERS
    // ---------------------------------------------------------
    try {
      const centralPending = await getCentralPendingApprovals({ userId: '00000000-0000-0000-0000-000000000000', scopeType: 'all' });

      for (const item of centralPending) {
        if (item.slaBreached) {
          const idempotencyKey = `SLA_OVERDUE_${item.id}_${karachiDateStr}`;
          const result = await NotificationService.emitEvent({
            eventType: 'WORKFLOW_APPROVAL_REQUIRED',
            sourceModule: item.module || 'WORKFLOW',
            sourceTransactionRef: item.rawId || item.id,
            employeeId: item.employeeId,
            recipientType: 'MANAGER',
            category: 'APPROVAL',
            priority: 'URGENT',
            templateCode: 'WORKFLOW_APPROVAL_REQUIRED',
            payload: {
              approver_name: 'Authorized Approver',
              module_name: item.module || 'HR Request',
              request_reference: item.referenceNumber || item.id.slice(0, 8),
              employee_name: item.employeeName || 'Employee',
              department_name: item.departmentName || 'Department',
              tier_level: item.currentLevelOrder || 1,
              sla_deadline: 'OVERDUE',
            },
            actionUrl: '/approvals',
            idempotencyKey,
            requiredChannels: ['IN_APP', 'EMAIL'],
          });

          if (result.success && !result.skipped) {
            overdueApprovalsTriggered++;
          }
        }
      }
    } catch (wfErr) {
      console.warn('[NotificationSchedulerService] Error evaluating overdue approvals:', wfErr);
    }


    // Flush any pending queue events
    await NotificationService.processEventQueue();

    return {
      date: karachiDateStr,
      birthdaysTriggered,
      anniversariesTriggered,
      probationsTriggered,
      contractsTriggered,
      documentsTriggered,
      overdueApprovalsTriggered,
    };
  }
}
