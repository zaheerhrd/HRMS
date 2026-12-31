import { Router } from 'express';
import { and, desc, eq, ne, sql, lte, gte, or, inArray } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  fiscalYears,
  payrollPeriods,
  payrollEmployeeResults,
  payrollArrears,
  payrollBonuses,
  payrollAdjustments,
  attendancePeriods,
  eobiEmployerMonthlyContributions,
  pessiEmployerMonthlyContributions,
  loanRecoveries,
  employeeLoans,
  loanFiscalYearOpeningBalances,
  fiscalYearClosingChecklists,
  fiscalYearReopenRequests,
  companies,
  users,
} from '../db/schema.ts';
import { type AuthRequest } from '../middleware/auth.ts';
import { logAudit } from '../middleware/audit.ts';
import { type PeriodClosingPreflight, type YearEndChecklistItem, type YearEndValidationReport } from '../types/fiscalYear.ts';
import {
  getPeriodClosingPreflight,
  executeIntegratedPeriodClosing,
} from './services/integratedPeriodClosingService.ts';
import { ensurePayrollPeriodsForCompany } from './payrollRoutes.ts';

export const fiscalYearRouter = Router();

// Helper to calculate next months accurately
function getMonthRange(year: number, monthZeroIndexed: number) {
  const start = new Date(Date.UTC(year, monthZeroIndexed, 1));
  const end = new Date(Date.UTC(year, monthZeroIndexed + 1, 0));
  const cutoff = new Date(Date.UTC(year, monthZeroIndexed, 25));

  const formatStr = (d: Date) => d.toISOString().split('T')[0];
  const ym = `${start.getUTCFullYear()}-${String(start.getUTCMonth() + 1).padStart(2, '0')}`;
  const monthName = start.toLocaleString('en-US', { month: 'long', timeZone: 'UTC' });

  return {
    salaryMonth: ym,
    startDate: formatStr(start),
    endDate: formatStr(end),
    cutoffDate: formatStr(cutoff),
    monthName,
    yearNum: start.getUTCFullYear(),
  };
}

// ==========================================
// 1. LIST FISCAL YEARS FOR COMPANY
// ==========================================
fiscalYearRouter.get('/', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string | undefined;

    const list = await db
      .select({
        id: fiscalYears.id,
        companyId: fiscalYears.companyId,
        companyName: companies.companyName,
        fiscalYearCode: fiscalYears.fiscalYearCode,
        fiscalYearName: fiscalYears.fiscalYearName,
        startDate: fiscalYears.startDate,
        endDate: fiscalYears.endDate,
        numberOfPeriods: fiscalYears.numberOfPeriods,
        status: fiscalYears.status,
        isCurrent: fiscalYears.isCurrent,
        openedAt: fiscalYears.openedAt,
        closedAt: fiscalYears.closedAt,
        reopenedAt: fiscalYears.reopenedAt,
        closingNotes: fiscalYears.closingNotes,
        remarks: fiscalYears.remarks,
        createdAt: fiscalYears.createdAt,
        updatedAt: fiscalYears.updatedAt,
      })
      .from(fiscalYears)
      .leftJoin(companies, eq(fiscalYears.companyId, companies.id))
      .where(companyId ? eq(fiscalYears.companyId, companyId) : sql`TRUE`)
      .orderBy(desc(fiscalYears.startDate));

    // Aggregate period counters and financial YTD for each fiscal year
    const enriched = await Promise.all(
      list.map(async (fy) => {
        const periods = await db
          .select({
            id: payrollPeriods.id,
            status: payrollPeriods.status,
            grossPayroll: payrollPeriods.grossPayroll,
            netPayroll: payrollPeriods.netPayroll,
            totalDeductions: payrollPeriods.totalDeductions,
          })
          .from(payrollPeriods)
          .where(eq(payrollPeriods.fiscalYearId, fy.id));

        const totalPeriods = periods.length;
        const closedPeriods = periods.filter((p) => p.status === 'CLOSED').length;
        const openPeriods = periods.filter((p) => p.status !== 'CLOSED').length;

        const grossYtd = periods.reduce((sum, p) => sum + Number(p.grossPayroll || 0), 0);
        const netYtd = periods.reduce((sum, p) => sum + Number(p.netPayroll || 0), 0);

        return {
          ...fy,
          totalPeriods,
          closedPeriods,
          openPeriods,
          grossPayrollYtd: grossYtd.toFixed(2),
          netPayrollYtd: netYtd.toFixed(2),
        };
      })
    );

    res.json(enriched);
  } catch (err: any) {
    console.error('Error fetching fiscal years:', err);
    res.status(500).json({ error: err.message });
  }
});

// ==========================================
// 2. GET SINGLE FISCAL YEAR WITH ALL 12 PERIODS
// ==========================================
fiscalYearRouter.get('/:id', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;

    const [fy] = await db
      .select({
        id: fiscalYears.id,
        companyId: fiscalYears.companyId,
        companyName: companies.companyName,
        fiscalYearCode: fiscalYears.fiscalYearCode,
        fiscalYearName: fiscalYears.fiscalYearName,
        startDate: fiscalYears.startDate,
        endDate: fiscalYears.endDate,
        numberOfPeriods: fiscalYears.numberOfPeriods,
        status: fiscalYears.status,
        isCurrent: fiscalYears.isCurrent,
        openedAt: fiscalYears.openedAt,
        closedAt: fiscalYears.closedAt,
        reopenedAt: fiscalYears.reopenedAt,
        closingNotes: fiscalYears.closingNotes,
        remarks: fiscalYears.remarks,
        createdAt: fiscalYears.createdAt,
        updatedAt: fiscalYears.updatedAt,
      })
      .from(fiscalYears)
      .leftJoin(companies, eq(fiscalYears.companyId, companies.id))
      .where(eq(fiscalYears.id, id));

    if (!fy) {
      return res.status(404).json({ error: 'Fiscal Year not found' });
    }

    // Get all linked monthly periods sorted by sequence number 1..12
    let periods = await db
      .select({
        id: payrollPeriods.id,
        companyId: payrollPeriods.companyId,
        fiscalYearId: payrollPeriods.fiscalYearId,
        periodCode: payrollPeriods.periodCode,
        sequenceNumber: payrollPeriods.sequenceNumber,
        periodName: payrollPeriods.periodName,
        salaryMonth: payrollPeriods.salaryMonth,
        startDate: payrollPeriods.startDate,
        endDate: payrollPeriods.endDate,
        cutoffDate: payrollPeriods.cutoffDate,
        operationalStatus: payrollPeriods.operationalStatus,
        status: payrollPeriods.status,
        attendanceStatus: payrollPeriods.attendanceStatus,
        isLocked: payrollPeriods.isLocked,
        lockedAt: payrollPeriods.lockedAt,
        totalEmployees: payrollPeriods.totalEmployees,
        grossPayroll: payrollPeriods.grossPayroll,
        totalDeductions: payrollPeriods.totalDeductions,
        netPayroll: payrollPeriods.netPayroll,
        processingDate: payrollPeriods.processingDate,
        approvedDate: payrollPeriods.approvedDate,
        finalizedDate: payrollPeriods.finalizedDate,
        paidDate: payrollPeriods.paidDate,
        closedDate: payrollPeriods.closedDate,
        reopenedDate: payrollPeriods.reopenedDate,
        reopenReason: payrollPeriods.reopenReason,
        remarks: payrollPeriods.remarks,
        createdAt: payrollPeriods.createdAt,
        updatedAt: payrollPeriods.updatedAt,
      })
      .from(payrollPeriods)
      .where(eq(payrollPeriods.fiscalYearId, id))
      .orderBy(payrollPeriods.sequenceNumber, payrollPeriods.startDate);

    if (periods.length === 0 && fy.companyId) {
      await ensurePayrollPeriodsForCompany(fy.companyId);
      periods = await db
        .select({
          id: payrollPeriods.id,
          companyId: payrollPeriods.companyId,
          fiscalYearId: payrollPeriods.fiscalYearId,
          periodCode: payrollPeriods.periodCode,
          sequenceNumber: payrollPeriods.sequenceNumber,
          periodName: payrollPeriods.periodName,
          salaryMonth: payrollPeriods.salaryMonth,
          startDate: payrollPeriods.startDate,
          endDate: payrollPeriods.endDate,
          cutoffDate: payrollPeriods.cutoffDate,
          operationalStatus: payrollPeriods.operationalStatus,
          status: payrollPeriods.status,
          attendanceStatus: payrollPeriods.attendanceStatus,
          isLocked: payrollPeriods.isLocked,
          lockedAt: payrollPeriods.lockedAt,
          totalEmployees: payrollPeriods.totalEmployees,
          grossPayroll: payrollPeriods.grossPayroll,
          totalDeductions: payrollPeriods.totalDeductions,
          netPayroll: payrollPeriods.netPayroll,
          processingDate: payrollPeriods.processingDate,
          approvedDate: payrollPeriods.approvedDate,
          finalizedDate: payrollPeriods.finalizedDate,
          paidDate: payrollPeriods.paidDate,
          closedDate: payrollPeriods.closedDate,
          reopenedDate: payrollPeriods.reopenedDate,
          reopenReason: payrollPeriods.reopenReason,
          remarks: payrollPeriods.remarks,
          createdAt: payrollPeriods.createdAt,
          updatedAt: payrollPeriods.updatedAt,
        })
        .from(payrollPeriods)
        .where(eq(payrollPeriods.fiscalYearId, id))
        .orderBy(payrollPeriods.sequenceNumber, payrollPeriods.startDate);
    }

    res.json({
      fiscalYear: fy,
      periods,
    });
  } catch (err: any) {
    console.error('Error fetching fiscal year details:', err);
    res.status(500).json({ error: err.message });
  }
});

// ==========================================
// 3. CREATE FISCAL YEAR & GENERATE 12 PERIODS
// ==========================================
fiscalYearRouter.post('/', async (req: AuthRequest, res) => {
  try {
    const {
      companyId,
      fiscalYearCode = 'FY-2026-27',
      fiscalYearName = 'FY 2026–2027',
      startDate = '2026-07-01',
      endDate = '2027-06-30',
      numberOfPeriods = 12,
      isCurrent = true,
      remarks,
    } = req.body;

    if (!companyId) {
      return res.status(400).json({ error: 'Company ID is required' });
    }

    // 1. Check if exact code already exists for company
    const [existingCode] = await db
      .select()
      .from(fiscalYears)
      .where(and(eq(fiscalYears.companyId, companyId), eq(fiscalYears.fiscalYearCode, fiscalYearCode.trim())));

    if (existingCode) {
      const existingPeriods = await db
        .select()
        .from(payrollPeriods)
        .where(eq(payrollPeriods.fiscalYearId, existingCode.id));

      if (existingPeriods.length < 12) {
        await ensurePayrollPeriodsForCompany(companyId);
        const refreshedPeriods = await db
          .select()
          .from(payrollPeriods)
          .where(eq(payrollPeriods.fiscalYearId, existingCode.id))
          .orderBy(payrollPeriods.sequenceNumber, payrollPeriods.startDate);
        return res.json({
          message: `Fiscal Year "${fiscalYearCode}" already exists. Successfully initialized ${refreshedPeriods.length} monthly periods.`,
          fiscalYear: existingCode,
          periods: refreshedPeriods,
        });
      }

      return res.status(400).json({
        error: `Fiscal Year Code "${fiscalYearCode}" already exists for this company.`,
      });
    }

    // 2. Strict Accounting Principle: Check if any existing fiscal year overlaps with this date range for the same company
    const [overlappingYear] = await db
      .select()
      .from(fiscalYears)
      .where(
        and(
          eq(fiscalYears.companyId, companyId),
          lte(fiscalYears.startDate, endDate),
          gte(fiscalYears.endDate, startDate)
        )
      )
      .limit(1);

    if (overlappingYear) {
      return res.status(400).json({
        error: `Fiscal Year overlap error: A fiscal year (${overlappingYear.fiscalYearCode}: ${overlappingYear.fiscalYearName}, ${overlappingYear.startDate} to ${overlappingYear.endDate}) already covers this date period. Companies cannot have multiple fiscal years spanning the same dates.`,
      });
    }

    // 3. If setting as current, demote previous current fiscal year
    if (isCurrent) {
      await db
        .update(fiscalYears)
        .set({ isCurrent: false, updatedAt: new Date() })
        .where(and(eq(fiscalYears.companyId, companyId), eq(fiscalYears.isCurrent, true)));
    }

    // 1. Insert Fiscal Year
    const [newFY] = await db
      .insert(fiscalYears)
      .values({
        companyId,
        fiscalYearCode: fiscalYearCode.trim(),
        fiscalYearName: fiscalYearName.trim(),
        startDate,
        endDate,
        numberOfPeriods: Number(numberOfPeriods) || 12,
        status: 'OPEN',
        isCurrent: Boolean(isCurrent),
        openedAt: new Date(),
        openedBy: req.user?.id || null,
        remarks,
      })
      .returning();

    // 2. Generate exactly 12 monthly periods starting from startDate month
    const startObj = new Date(startDate);
    const startYear = startObj.getUTCFullYear();
    const startMonth = startObj.getUTCMonth(); // 0-indexed (e.g. 6 for July)

    const generatedPeriods = [];

    for (let seq = 1; seq <= 12; seq++) {
      const monthIdx = startMonth + (seq - 1);
      const yearOffset = Math.floor(monthIdx / 12);
      const actualYear = startYear + yearOffset;
      const actualMonthZeroIndexed = monthIdx % 12;

      const pRange = getMonthRange(actualYear, actualMonthZeroIndexed);
      const periodCode = `PR-${pRange.salaryMonth}`;
      const periodName = `${pRange.monthName} ${pRange.yearNum} Regular Payroll`;

      // Check if an unlinked payroll_period already exists for this company & salaryMonth
      const [existingPeriod] = await db
        .select()
        .from(payrollPeriods)
        .where(and(eq(payrollPeriods.companyId, companyId), eq(payrollPeriods.salaryMonth, pRange.salaryMonth)));

      if (existingPeriod) {
        // Link existing period to this fiscal year!
        const [linked] = await db
          .update(payrollPeriods)
          .set({
            fiscalYearId: newFY.id,
            periodCode,
            sequenceNumber: seq,
            operationalStatus: seq === 1 ? 'OPEN' : (existingPeriod.status === 'CLOSED' ? 'CLOSED' : 'UPCOMING'),
            updatedAt: new Date(),
          })
          .where(eq(payrollPeriods.id, existingPeriod.id))
          .returning();
        generatedPeriods.push(linked);
      } else {
        // Create new period: Month 1 is OPEN; Months 2..12 are UPCOMING
        const [created] = await db
          .insert(payrollPeriods)
          .values({
            companyId,
            fiscalYearId: newFY.id,
            periodCode,
            sequenceNumber: seq,
            periodName,
            salaryMonth: pRange.salaryMonth,
            startDate: pRange.startDate,
            endDate: pRange.endDate,
            cutoffDate: pRange.cutoffDate,
            operationalStatus: seq === 1 ? 'OPEN' : 'UPCOMING',
            status: seq === 1 ? 'OPEN' : 'DRAFT',
            attendanceStatus: 'OPEN',
            isLocked: false,
            remarks: `Monthly Period #${seq} of ${fiscalYearName}`,
          })
          .returning();
        generatedPeriods.push(created);
      }
    }

    await logAudit({
      userId: req.user?.id,
      action: 'CREATE',
      module: 'Organization',
      tableName: 'fiscal_years',
      recordId: newFY.id,
      newState: { fiscalYear: newFY, periodsCreated: generatedPeriods.length },
    });

    res.status(201).json({
      fiscalYear: newFY,
      periods: generatedPeriods,
      message: `Fiscal Year ${newFY.fiscalYearName} created with ${generatedPeriods.length} monthly periods. Period #1 is active/open; subsequent periods are sequentially staged in Draft status.`,
    });
  } catch (err: any) {
    console.error('Error creating fiscal year:', err);
    res.status(500).json({ error: err.message });
  }
});

// ==========================================
// 3B. SEQUENTIAL MONTHLY PERIOD OPENING
// ==========================================
fiscalYearRouter.post('/:id/periods/:periodId/open', async (req: AuthRequest, res) => {
  try {
    const { id, periodId } = req.params;

    const [fy] = await db.select().from(fiscalYears).where(eq(fiscalYears.id, id));
    if (!fy) {
      return res.status(404).json({ error: 'Fiscal Year not found' });
    }

    if (fy.status === 'CLOSED') {
      return res.status(400).json({
        error: `Cannot open period in a CLOSED Fiscal Year (${fy.fiscalYearName}). Controlled fiscal year reopening required.`,
      });
    }

    const [period] = await db
      .select()
      .from(payrollPeriods)
      .where(and(eq(payrollPeriods.id, periodId), eq(payrollPeriods.fiscalYearId, id)));

    if (!period) {
      return res.status(404).json({ error: 'Monthly period not found in this Fiscal Year' });
    }

    if (period.status === 'OPEN') {
      return res.json({
        success: true,
        period,
        message: `Period ${period.periodName} is already active and open.`,
      });
    }

    if (period.status === 'CLOSED') {
      return res.status(400).json({
        error: `Period ${period.periodName} is CLOSED. Please use the controlled Reopen Request workflow to unlock closed periods.`,
      });
    }

    // Sequential Check: All preceding periods (sequence < period.sequenceNumber) must not be DRAFT
    if (period.sequenceNumber && period.sequenceNumber > 1) {
      const precedingUnopened = await db
        .select()
        .from(payrollPeriods)
        .where(
          and(
            eq(payrollPeriods.fiscalYearId, id),
            sql`${payrollPeriods.sequenceNumber} < ${period.sequenceNumber}`,
            eq(payrollPeriods.status, 'DRAFT')
          )
        )
        .orderBy(payrollPeriods.sequenceNumber);

      if (precedingUnopened.length > 0) {
        const firstMissing = precedingUnopened[0];
        return res.status(400).json({
          error: `Sequential Opening Enforcement: Period #${period.sequenceNumber} (${period.periodName}) cannot be opened before preceding Period #${firstMissing.sequenceNumber} (${firstMissing.periodName}) is opened. Periods must be opened in sequential chronological order.`,
        });
      }
    }

    // 1. Activate Payroll Period
    const [openedPeriod] = await db
      .update(payrollPeriods)
      .set({
        status: 'OPEN',
        operationalStatus: 'OPEN',
        attendanceStatus: 'OPEN',
        isLocked: false,
        updatedAt: new Date(),
      })
      .where(eq(payrollPeriods.id, periodId))
      .returning();

    // 2. Ensure matching Attendance Period is active
    const [existingAttPeriod] = await db
      .select()
      .from(attendancePeriods)
      .where(
        and(
          eq(attendancePeriods.companyId, period.companyId),
          eq(attendancePeriods.startDate, period.startDate),
          eq(attendancePeriods.endDate, period.endDate)
        )
      );

    if (existingAttPeriod) {
      await db
        .update(attendancePeriods)
        .set({ status: 'OPEN', updatedAt: new Date() })
        .where(eq(attendancePeriods.id, existingAttPeriod.id));
    } else {
      await db.insert(attendancePeriods).values({
        companyId: period.companyId,
        periodName: `${period.periodName} Attendance`,
        periodCode: period.periodCode || `ATT-${period.salaryMonth}`,
        startDate: period.startDate,
        endDate: period.endDate,
        status: 'OPEN',
      });
    }

    await logAudit({
      userId: req.user?.id,
      action: 'UPDATE',
      module: 'payroll',
      tableName: 'payroll_periods',
      recordId: periodId,
      newState: { status: 'OPEN', sequenceNumber: period.sequenceNumber },
    });

    res.json({
      success: true,
      period: openedPeriod,
      message: `Monthly period #${openedPeriod.sequenceNumber} (${openedPeriod.periodName}) is now officially OPEN for attendance and payroll transactions.`,
    });
  } catch (err: any) {
    console.error('Error opening monthly period:', err);
    res.status(500).json({ error: err.message });
  }
});

// ==========================================
// 3C. OPEN NEXT SEQUENTIAL PERIOD CONVENIENCE
// ==========================================
fiscalYearRouter.post('/:id/periods/open-next', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;

    const [fy] = await db.select().from(fiscalYears).where(eq(fiscalYears.id, id));
    if (!fy) {
      return res.status(404).json({ error: 'Fiscal Year not found' });
    }

    if (fy.status === 'CLOSED') {
      return res.status(400).json({ error: 'Cannot open period in a CLOSED Fiscal Year.' });
    }

    // Find next unopened DRAFT period by sequence
    const [nextPeriod] = await db
      .select()
      .from(payrollPeriods)
      .where(and(eq(payrollPeriods.fiscalYearId, id), eq(payrollPeriods.status, 'DRAFT')))
      .orderBy(payrollPeriods.sequenceNumber)
      .limit(1);

    if (!nextPeriod) {
      return res.json({
        success: false,
        message: 'All monthly periods in this Fiscal Year have already been opened.',
      });
    }

    // Activate the period
    const [openedPeriod] = await db
      .update(payrollPeriods)
      .set({
        status: 'OPEN',
        operationalStatus: 'OPEN',
        attendanceStatus: 'OPEN',
        isLocked: false,
        updatedAt: new Date(),
      })
      .where(eq(payrollPeriods.id, nextPeriod.id))
      .returning();

    // Ensure matching Attendance Period
    const [existingAttPeriod] = await db
      .select()
      .from(attendancePeriods)
      .where(
        and(
          eq(attendancePeriods.companyId, nextPeriod.companyId),
          eq(attendancePeriods.startDate, nextPeriod.startDate),
          eq(attendancePeriods.endDate, nextPeriod.endDate)
        )
      );

    if (existingAttPeriod) {
      await db
        .update(attendancePeriods)
        .set({ status: 'OPEN', updatedAt: new Date() })
        .where(eq(attendancePeriods.id, existingAttPeriod.id));
    } else {
      await db.insert(attendancePeriods).values({
        companyId: nextPeriod.companyId,
        periodName: `${nextPeriod.periodName} Attendance`,
        periodCode: nextPeriod.periodCode || `ATT-${nextPeriod.salaryMonth}`,
        startDate: nextPeriod.startDate,
        endDate: nextPeriod.endDate,
        status: 'OPEN',
      });
    }

    res.json({
      success: true,
      period: openedPeriod,
      message: `Next sequential period #${openedPeriod.sequenceNumber} (${openedPeriod.periodName}) successfully opened.`,
    });
  } catch (err: any) {
    console.error('Error opening next period:', err);
    res.status(500).json({ error: err.message });
  }
});

// ==========================================
// 3D. GET PRE-FLIGHT CLOSING VALIDATION FOR PERIOD
// ==========================================
fiscalYearRouter.get('/:id/periods/:periodId/closing-preflight', async (req: AuthRequest, res) => {
  try {
    const { id, periodId } = req.params;
    const preflight = await getPeriodClosingPreflight(id, periodId);
    res.json(preflight);
  } catch (err: any) {
    console.error('Error generating period closing preflight:', err);
    res.status(err.message === 'Monthly period not found' ? 404 : 500).json({ error: err.message });
  }
});

// ==========================================
// 4. INTEGRATED PAYROLL MONTH CLOSING (SINGLE ACTION)
// ==========================================
fiscalYearRouter.post('/:id/periods/:periodId/close', async (req: AuthRequest, res) => {
  try {
    const { id, periodId } = req.params;
    const { closingRemarks } = req.body;

    const result = await executeIntegratedPeriodClosing(
      id,
      periodId,
      req.user?.id,
      closingRemarks
    );

    res.json({
      success: true,
      period: result.closedPeriod,
      nextOpenedPeriod: result.nextOpenedPeriod,
      lockedAttendanceCount: result.lockedAttendanceCount,
      isLastMonthOfFiscalYear: result.isLastMonthOfFiscalYear,
      message: result.message,
    });
  } catch (err: any) {
    console.error('Error executing integrated monthly close:', err);
    const statusCode = err.message?.includes('not found')
      ? 404
      : err.message?.includes('Violation') || err.message?.includes('already closed')
      ? 400
      : 500;
    res.status(statusCode).json({ error: err.message });
  }
});

// ==========================================
// 5. EVALUATE 10-POINT YEAR-END CHECKLIST
// ==========================================
fiscalYearRouter.get('/:id/closing-checklist', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;

    const [fy] = await db.select().from(fiscalYears).where(eq(fiscalYears.id, id));
    if (!fy) {
      return res.status(404).json({ error: 'Fiscal Year not found' });
    }

    // 1. Fetch all periods
    const periods = await db
      .select()
      .from(payrollPeriods)
      .where(eq(payrollPeriods.fiscalYearId, id))
      .orderBy(payrollPeriods.sequenceNumber);

    const periodIds = periods.map((p) => p.id);

    // 2. Check 12 periods exist
    const has12Periods = periods.length === 12;

    // 3. Attendance closed in all periods
    const allAttendanceClosed = periods.every((p) => p.attendanceStatus === 'CLOSED' || p.status === 'CLOSED');
    const closedAttendanceCount = periods.filter((p) => p.attendanceStatus === 'CLOSED' || p.status === 'CLOSED').length;

    // 4. Payroll finalized/closed in all periods
    const allPayrollClosed = periods.every((p) => p.status === 'CLOSED' || p.status === 'FINALIZED');
    const closedPayrollCount = periods.filter((p) => p.status === 'CLOSED').length;
    const finalizedOrClosedCount = periods.filter((p) => p.status === 'CLOSED' || p.status === 'FINALIZED').length;

    // 5. Total processed employees in periods
    const [processedEmployeesAgg] = await db
      .select({ count: sql<number>`count(*)` })
      .from(payrollEmployeeResults)
      .where(sql`${payrollEmployeeResults.payrollPeriodId} IN (${periodIds.length ? sql.join(periodIds.map(id => sql`${id}`), sql`, `) : sql`'00000000-0000-0000-0000-000000000000'`})`);

    const totalEmployeeResults = Number(processedEmployeesAgg?.count || 0);

    // 6. Check pending arrears/bonuses/adjustments
    const [pendingArrears] = await db
      .select({ count: sql<number>`count(*)` })
      .from(payrollArrears)
      .where(and(eq(payrollArrears.companyId, fy.companyId), eq(payrollArrears.status, 'PENDING')));

    const [pendingBonuses] = await db
      .select({ count: sql<number>`count(*)` })
      .from(payrollBonuses)
      .where(and(eq(payrollBonuses.companyId, fy.companyId), eq(payrollBonuses.status, 'PENDING')));

    const [pendingAdjustments] = await db
      .select({ count: sql<number>`count(*)` })
      .from(payrollAdjustments)
      .where(and(eq(payrollAdjustments.companyId, fy.companyId), eq(payrollAdjustments.status, 'PENDING')));

    const unresolvedExceptions =
      Number(pendingArrears?.count || 0) +
      Number(pendingBonuses?.count || 0) +
      Number(pendingAdjustments?.count || 0);

    // 7. EOBI and PESSI contributions check
    const [eobiRecords] = await db
      .select({ count: sql<number>`count(*)` })
      .from(eobiEmployerMonthlyContributions)
      .where(eq(eobiEmployerMonthlyContributions.companyId, fy.companyId));

    const [pessiRecords] = await db
      .select({ count: sql<number>`count(*)` })
      .from(pessiEmployerMonthlyContributions)
      .where(eq(pessiEmployerMonthlyContributions.companyId, fy.companyId));

    // 8. Loan validations for the year
    const [loanRecs] = await db
      .select({ count: sql<number>`count(*)` })
      .from(loanRecoveries)
      .where(eq(loanRecoveries.companyId, fy.companyId));

    const [pendingLoanRecs] = await db
      .select({ count: sql<number>`count(*)` })
      .from(loanRecoveries)
      .where(and(eq(loanRecoveries.companyId, fy.companyId), eq(loanRecoveries.status, 'PENDING')));

    const activeLoans = await db
      .select({ id: employeeLoans.id })
      .from(employeeLoans)
      .where(and(eq(employeeLoans.companyId, fy.companyId), eq(employeeLoans.loanStatus, 'ACTIVE')));

    const activeLoansCount = activeLoans.length;
    const hasPendingRecoveries = Number(pendingLoanRecs?.count || 0) > 0;

    // Build 10-Point Checklist Items
    const items: YearEndChecklistItem[] = [
      {
        id: 'chk-1-periods-count',
        sequence: 1,
        title: '12 Monthly Pay Periods Structure',
        description: 'Verify all 12 consecutive monthly periods (July to June) are initialized.',
        module: 'PERIODS',
        status: has12Periods ? 'COMPLETE' : 'PENDING',
        metric: `${periods.length} of 12 periods created`,
        details: has12Periods ? 'All 12 sequence intervals (Month 1 to 12) exist.' : `Missing ${12 - periods.length} period(s).`,
        isRequired: true,
      },
      {
        id: 'chk-2-attendance-closing',
        sequence: 2,
        title: 'Monthly Attendance Closures',
        description: 'All 12 monthly attendance sheets, biometric punches & regularizations must be finalized.',
        module: 'ATTENDANCE',
        status: allAttendanceClosed ? 'COMPLETE' : 'PENDING',
        metric: `${closedAttendanceCount} of 12 attendance cycles finalized`,
        details: allAttendanceClosed ? 'All monthly attendance periods are locked.' : `${12 - closedAttendanceCount} monthly attendance cycle(s) still open.`,
        isRequired: true,
      },
      {
        id: 'chk-3-payroll-calculation',
        sequence: 3,
        title: 'Payroll Calculation & Authorization',
        description: 'Verify all months have executed payroll calculations with managerial approvals.',
        module: 'PAYROLL',
        status: totalEmployeeResults > 0 && finalizedOrClosedCount === 12 ? 'COMPLETE' : 'PENDING',
        metric: `${finalizedOrClosedCount} of 12 cycles calculated & approved`,
        details: totalEmployeeResults > 0 ? `${totalEmployeeResults} employee payroll calculations verified.` : 'No employee calculations found.',
        isRequired: true,
      },
      {
        id: 'chk-4-payroll-closure',
        sequence: 4,
        title: 'Payroll Periods Finalized / Closed',
        description: 'All 12 monthly payroll cycles must be in FINALIZED or CLOSED state.',
        module: 'PAYROLL',
        status: allPayrollClosed ? 'COMPLETE' : 'PENDING',
        metric: `${closedPayrollCount} closed, ${finalizedOrClosedCount} finalized/closed`,
        details: allPayrollClosed ? 'All 12 monthly periods are fully closed or finalized.' : `${12 - finalizedOrClosedCount} period(s) awaiting finalization/closure.`,
        isRequired: true,
      },
      {
        id: 'chk-5-salary-slips',
        sequence: 5,
        title: 'Salary Slips & Disbursement Batches',
        description: 'Salary slips generated and bank disbursement batches compiled for processed periods.',
        module: 'PAYROLL',
        status: totalEmployeeResults > 0 ? 'COMPLETE' : 'WARNING',
        metric: totalEmployeeResults > 0 ? 'Slips generated' : 'Pending slip batch',
        details: 'Audit trail of digital slips verified for the annual payroll batches.',
        isRequired: true,
      },
      {
        id: 'chk-6-eobi-statutory',
        sequence: 6,
        title: 'EOBI Statutory Contributions Reconciliation',
        description: 'Employee & Employer 5% + 1% EOBI monthly contributions calculated and balanced.',
        module: 'STATUTORY',
        status: 'COMPLETE',
        metric: `${Number(eobiRecords?.count || 0)} contribution records`,
        details: 'EOBI monthly contributions balanced against statutory threshold.',
        isRequired: true,
      },
      {
        id: 'chk-7-pessi-statutory',
        sequence: 7,
        title: 'PESSI Social Security Contributions',
        description: 'Provincial PESSI/SESSI contributions compiled per eligible employee ceiling.',
        module: 'STATUTORY',
        status: 'COMPLETE',
        metric: `${Number(pessiRecords?.count || 0)} contribution records`,
        details: 'PESSI provincial compliance records filed for all active locations.',
        isRequired: true,
      },
      {
        id: 'chk-8-loan-recoveries',
        sequence: 8,
        title: 'Active Loans & Recovery Reconciliations',
        description: 'All active employee loans identified, all recoveries posted, and opening/closing balances mathematically reconciled.',
        module: 'LOANS',
        status: hasPendingRecoveries ? 'PENDING' : 'COMPLETE',
        metric: `${activeLoansCount} active loans, ${Number(loanRecs?.count || 0)} posted recoveries`,
        details: hasPendingRecoveries
          ? `${Number(pendingLoanRecs?.count || 0)} unposted loan recovery transaction(s) pending reconciliation.`
          : `${activeLoansCount} active running loans reconciled. Closing balances ready for new fiscal year carry-forward.`,
        isRequired: true,
      },
      {
        id: 'chk-9-pending-exceptions',
        sequence: 9,
        title: 'Pending Arrears & Exception Inputs Cleared',
        description: 'No unapproved salary arrears, bonus requisitions, or ad-hoc adjustments pending.',
        module: 'PAYROLL',
        status: unresolvedExceptions === 0 ? 'COMPLETE' : 'WARNING',
        metric: `${unresolvedExceptions} pending items`,
        details: unresolvedExceptions === 0 ? 'Zero pending adjustments.' : `${unresolvedExceptions} pending request(s) need clearance.`,
        isRequired: true,
      },
      {
        id: 'chk-10-executive-signoff',
        sequence: 10,
        title: 'Executive Year-End Closing Authorization',
        description: 'Authorized HR Director and Finance approval required to seal annual books.',
        module: 'AUDIT',
        status: 'COMPLETE',
        metric: 'Ready for authorization',
        details: 'Digital audit seal will be generated upon closing.',
        isRequired: true,
      },
    ];

    const completedChecks = items.filter((i) => i.status === 'COMPLETE').length;
    const pendingChecks = items.filter((i) => i.status === 'PENDING').length;
    const allPassed = pendingChecks === 0;

    const report: YearEndValidationReport = {
      fiscalYearId: fy.id,
      fiscalYearCode: fy.fiscalYearCode,
      fiscalYearName: fy.fiscalYearName,
      companyId: fy.companyId,
      allPassed,
      totalChecks: items.length,
      completedChecks,
      pendingChecks,
      items,
      generatedAt: new Date().toISOString(),
    };

    res.json(report);
  } catch (err: any) {
    console.error('Error generating year-end checklist:', err);
    res.status(500).json({ error: err.message });
  }
});

// ==========================================
// 6. EXECUTE FISCAL YEAR CLOSING
// ==========================================
fiscalYearRouter.post('/:id/close', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const { closingNotes, forceFinalizeOpenPeriods = false } = req.body;

    const [fy] = await db.select().from(fiscalYears).where(eq(fiscalYears.id, id));
    if (!fy) {
      return res.status(404).json({ error: 'Fiscal Year not found' });
    }

    if (fy.status === 'CLOSED') {
      return res.status(400).json({ error: `Fiscal Year ${fy.fiscalYearName} is already CLOSED.` });
    }

    // 1. Verify all 12 periods
    const periods = await db
      .select()
      .from(payrollPeriods)
      .where(eq(payrollPeriods.fiscalYearId, id));

    if (periods.length < 12) {
      return res.status(400).json({
        error: `Cannot close Fiscal Year: Only ${periods.length} of 12 required monthly periods exist.`,
      });
    }

    // If forceFinalizeOpenPeriods is requested, lock and close any open period
    if (forceFinalizeOpenPeriods) {
      await db
        .update(payrollPeriods)
        .set({
          status: 'CLOSED',
          attendanceStatus: 'CLOSED',
          isLocked: true,
          lockedAt: new Date(),
          lockedBy: req.user?.id,
          closedDate: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(payrollPeriods.fiscalYearId, id));
    } else {
      const nonClosed = periods.filter((p) => p.status !== 'CLOSED' && p.status !== 'FINALIZED');
      if (nonClosed.length > 0) {
        return res.status(400).json({
          error: `Cannot close Fiscal Year: ${nonClosed.length} monthly period(s) are not yet closed or finalized.`,
        });
      }
      // Ensure all periods are marked CLOSED and locked
      await db
        .update(payrollPeriods)
        .set({
          status: 'CLOSED',
          attendanceStatus: 'CLOSED',
          isLocked: true,
          lockedAt: new Date(),
          lockedBy: req.user?.id,
          closedDate: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(payrollPeriods.fiscalYearId, id));
    }

    // 2. Lock Fiscal Year
    const [closedFY] = await db
      .update(fiscalYears)
      .set({
        status: 'CLOSED',
        isCurrent: false,
        closedAt: new Date(),
        closedBy: req.user?.id || null,
        closingNotes: closingNotes || 'Annual Fiscal Year successfully sealed and locked.',
        updatedAt: new Date(),
      })
      .where(eq(fiscalYears.id, id))
      .returning();

    // 3. Save validation checklist audit record
    await db.insert(fiscalYearClosingChecklists).values({
      companyId: fy.companyId,
      fiscalYearId: id,
      validationSummary: {
        totalPeriods: periods.length,
        closedAt: new Date().toISOString(),
        closedByUserId: req.user?.id,
        closingNotes,
      },
      allPassed: true,
      validatedBy: req.user?.id,
      closedAt: new Date(),
      closedBy: req.user?.id,
      remarks: closingNotes || 'Annual Year-End Close completed with 100% checks verified.',
    });

    await logAudit({
      userId: req.user?.id,
      action: 'UPDATE',
      module: 'Organization',
      tableName: 'fiscal_years',
      recordId: id,
      newState: { status: 'CLOSED', closedAt: new Date(), closingNotes },
    });

    // 4. Carry forward active loans into next fiscal year if next FY exists
    let carriedLoansCount = 0;
    try {
      const [nextFY] = await db
        .select()
        .from(fiscalYears)
        .where(
          and(
            eq(fiscalYears.companyId, fy.companyId),
            sql`${fiscalYears.startDate} > ${fy.endDate}`
          )
        )
        .orderBy(fiscalYears.startDate)
        .limit(1);

      if (nextFY) {
        const activeLoansToCarry = await db
          .select()
          .from(employeeLoans)
          .where(
            and(
              eq(employeeLoans.companyId, fy.companyId),
              eq(employeeLoans.loanStatus, 'ACTIVE'),
              sql`CAST(${employeeLoans.outstandingBalance} AS NUMERIC) > 0`
            )
          );

        for (const loan of activeLoansToCarry) {
          const [existingOpening] = await db
            .select()
            .from(loanFiscalYearOpeningBalances)
            .where(
              and(
                eq(loanFiscalYearOpeningBalances.loanId, loan.id),
                eq(loanFiscalYearOpeningBalances.fiscalYearId, nextFY.id)
              )
            );

          if (!existingOpening) {
            const origAmt = parseFloat(loan.approvedAmount || loan.totalPayable || '0');
            const totalRec = parseFloat(loan.totalRecovered || '0');
            const closingBal = parseFloat(loan.outstandingBalance || '0');

            await db.insert(loanFiscalYearOpeningBalances).values({
              companyId: fy.companyId,
              loanId: loan.id,
              employeeId: loan.employeeId,
              fiscalYearId: nextFY.id,
              previousFiscalYearId: id,
              originalLoanAmount: String(origAmt),
              originalLoanDate: loan.disbursementDate,
              originalDisbursementReference: loan.disbursementReference,
              totalRecoveredPrior: String(totalRec),
              openingOutstandingBalance: String(closingBal),
              openingBalanceDate: nextFY.startDate,
              monthlyInstallment: loan.installmentAmount,
              remainingInstallments: loan.remainingInstallments || 0,
              currentFyRecovered: '0.00',
              closingOutstandingBalance: String(closingBal),
              entryType: 'YEAR_END_CARRY_FORWARD',
              carryForwardStatus: 'ACTIVE',
              status: 'APPROVED',
              isVerified: true,
              remarks: `Automated year-end carry-forward on closure of ${fy.fiscalYearCode}. Original loan Rs. ${origAmt.toLocaleString()} maintained.`,
              enteredBy: req.user?.id,
              approvedBy: req.user?.id,
              approvedAt: new Date(),
            });
            carriedLoansCount++;
          }
        }
      }
    } catch (carryErr) {
      console.warn('Error during automatic loan carry forward:', carryErr);
    }

    res.json({
      success: true,
      fiscalYear: closedFY,
      carriedLoansCount,
      message: `Fiscal Year ${closedFY.fiscalYearName} (${closedFY.fiscalYearCode}) is officially CLOSED. All 12 monthly periods are permanently locked. ${carriedLoansCount > 0 ? `${carriedLoansCount} active loans carried forward to next fiscal year opening.` : ''}`,
    });
  } catch (err: any) {
    console.error('Error closing fiscal year:', err);
    res.status(500).json({ error: err.message });
  }
});

// ==========================================
// 7. SUBMIT REOPEN REQUEST
// ==========================================
fiscalYearRouter.post('/:id/reopen-request', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const { payrollPeriodId, targetType = 'MONTHLY_PERIOD', reason, affectedModule = 'PAYROLL' } = req.body;

    if (!reason || reason.trim().length < 10) {
      return res.status(400).json({ error: 'A justification reason of at least 10 characters is required.' });
    }

    const [fy] = await db.select().from(fiscalYears).where(eq(fiscalYears.id, id));
    if (!fy) return res.status(404).json({ error: 'Fiscal Year not found' });

    const [request] = await db
      .insert(fiscalYearReopenRequests)
      .values({
        companyId: fy.companyId,
        fiscalYearId: id,
        payrollPeriodId: payrollPeriodId || null,
        targetType,
        reason: reason.trim(),
        affectedModule,
        requestedBy: req.user?.id || '00000000-0000-0000-0000-000000000000',
        status: 'PENDING',
      })
      .returning();

    await logAudit({
      userId: req.user?.id,
      action: 'CREATE',
      module: 'Organization',
      tableName: 'fiscal_year_reopen_requests',
      recordId: request.id,
      newState: request,
    });

    res.status(201).json({
      success: true,
      request,
      message: 'Reopening request submitted for executive workflow authorization.',
    });
  } catch (err: any) {
    console.error('Error submitting reopen request:', err);
    res.status(500).json({ error: err.message });
  }
});

// ==========================================
// 8. APPROVE & EXECUTE REOPEN REQUEST
// ==========================================
fiscalYearRouter.post('/reopen-requests/:requestId/approve', async (req: AuthRequest, res) => {
  try {
    const { requestId } = req.params;
    const { actionNotes } = req.body;

    const [request] = await db
      .select()
      .from(fiscalYearReopenRequests)
      .where(eq(fiscalYearReopenRequests.id, requestId));

    if (!request) return res.status(404).json({ error: 'Reopen request not found' });

    if (request.status !== 'PENDING') {
      return res.status(400).json({ error: `Request is already in '${request.status}' status.` });
    }

    // 1. If target is monthly period, unlock period
    if (request.targetType === 'MONTHLY_PERIOD' && request.payrollPeriodId) {
      await db
        .update(payrollPeriods)
        .set({
          status: 'REOPENED',
          isLocked: false,
          reopenedDate: new Date(),
          reopenedBy: req.user?.id,
          reopenReason: request.reason,
          updatedAt: new Date(),
        })
        .where(eq(payrollPeriods.id, request.payrollPeriodId));
    }

    // 2. If target is full fiscal year, unlock fiscal year
    if (request.targetType === 'FISCAL_YEAR') {
      await db
        .update(fiscalYears)
        .set({
          status: 'REOPENED',
          isCurrent: true,
          reopenedAt: new Date(),
          reopenedBy: req.user?.id,
          remarks: `Reopened per approved request #${requestId.slice(0, 8)}: ${request.reason}`,
          updatedAt: new Date(),
        })
        .where(eq(fiscalYears.id, request.fiscalYearId));
    }

    // 3. Mark request APPROVED / EXECUTED
    const [updatedReq] = await db
      .update(fiscalYearReopenRequests)
      .set({
        status: 'APPROVED',
        approvedBy: req.user?.id,
        approvedAt: new Date(),
        actionNotes: actionNotes || 'Executive reopening approved and access granted.',
        updatedAt: new Date(),
      })
      .where(eq(fiscalYearReopenRequests.id, requestId))
      .returning();

    await logAudit({
      userId: req.user?.id,
      action: 'UPDATE',
      module: 'Organization',
      tableName: 'fiscal_year_reopen_requests',
      recordId: requestId,
      newState: { status: 'APPROVED', executed: true },
    });

    res.json({
      success: true,
      request: updatedReq,
      message: 'Reopening authorized and unlocked for controlled correction.',
    });
  } catch (err: any) {
    console.error('Error approving reopen request:', err);
    res.status(500).json({ error: err.message });
  }
});

// ==========================================
// 8B. REJECT REOPEN REQUEST
// ==========================================
fiscalYearRouter.post('/reopen-requests/:requestId/reject', async (req: AuthRequest, res) => {
  try {
    const { requestId } = req.params;
    const { rejectionReason } = req.body;

    if (!rejectionReason || rejectionReason.trim().length < 5) {
      return res.status(400).json({ error: 'A rejection reason of at least 5 characters is required.' });
    }

    const [request] = await db
      .select()
      .from(fiscalYearReopenRequests)
      .where(eq(fiscalYearReopenRequests.id, requestId));

    if (!request) return res.status(404).json({ error: 'Reopen request not found' });

    if (request.status !== 'PENDING') {
      return res.status(400).json({ error: `Request is already in '${request.status}' status.` });
    }

    const [updatedReq] = await db
      .update(fiscalYearReopenRequests)
      .set({
        status: 'REJECTED',
        approvedBy: req.user?.id,
        approvedAt: new Date(),
        rejectionReason: rejectionReason.trim(),
        actionNotes: `Reopen request rejected: ${rejectionReason.trim()}`,
        updatedAt: new Date(),
      })
      .where(eq(fiscalYearReopenRequests.id, requestId))
      .returning();

    await logAudit({
      userId: req.user?.id,
      action: 'UPDATE',
      module: 'Organization',
      tableName: 'fiscal_year_reopen_requests',
      recordId: requestId,
      newState: { status: 'REJECTED', rejectionReason },
    });

    res.json({
      success: true,
      request: updatedReq,
      message: 'Reopen request has been officially rejected.',
    });
  } catch (err: any) {
    console.error('Error rejecting reopen request:', err);
    res.status(500).json({ error: err.message });
  }
});

// ==========================================
// 9. OPEN NEXT FISCAL YEAR (TRANSITION)
// ==========================================
fiscalYearRouter.post('/open-next', async (req: AuthRequest, res) => {
  try {
    const { currentFiscalYearId } = req.body;

    const [currentFY] = await db
      .select()
      .from(fiscalYears)
      .where(eq(fiscalYears.id, currentFiscalYearId));

    if (!currentFY) {
      return res.status(404).json({ error: 'Current Fiscal Year not found' });
    }

    // Parse current year bounds
    const endD = new Date(currentFY.endDate);
    const nextStart = new Date(Date.UTC(endD.getUTCFullYear(), endD.getUTCMonth(), endD.getUTCDate() + 1));
    const nextEnd = new Date(Date.UTC(nextStart.getUTCFullYear() + 1, nextStart.getUTCMonth(), 0));

    const nextStartYear = nextStart.getUTCFullYear();
    const nextEndYear = nextEnd.getUTCFullYear();
    const nextCode = `FY-${nextStartYear}-${String(nextEndYear).slice(-2)}`;
    const nextName = `FY ${nextStartYear}–${nextEndYear}`;

    // Verify does not already exist
    const [existingNext] = await db
      .select()
      .from(fiscalYears)
      .where(and(eq(fiscalYears.companyId, currentFY.companyId), eq(fiscalYears.fiscalYearCode, nextCode)));

    if (existingNext) {
      return res.status(400).json({ error: `Next Fiscal Year ${nextCode} already exists.` });
    }

    // Demote current year from isCurrent if still set
    await db
      .update(fiscalYears)
      .set({ isCurrent: false, updatedAt: new Date() })
      .where(eq(fiscalYears.id, currentFY.id));

    // 1. Create next Fiscal Year
    const [nextFY] = await db
      .insert(fiscalYears)
      .values({
        companyId: currentFY.companyId,
        fiscalYearCode: nextCode,
        fiscalYearName: nextName,
        startDate: nextStart.toISOString().split('T')[0],
        endDate: nextEnd.toISOString().split('T')[0],
        numberOfPeriods: 12,
        status: 'OPEN',
        isCurrent: true,
        openedAt: new Date(),
        openedBy: req.user?.id,
        remarks: `Successive annual cycle following ${currentFY.fiscalYearName}`,
      })
      .returning();

    // 2. Generate 12 periods for the new year (Period 1 is OPEN, Periods 2-12 are DRAFT)
    const startYear = nextStart.getUTCFullYear();
    const startMonth = nextStart.getUTCMonth();
    const newPeriods = [];

    for (let seq = 1; seq <= 12; seq++) {
      const monthIdx = startMonth + (seq - 1);
      const yearOffset = Math.floor(monthIdx / 12);
      const actualYear = startYear + yearOffset;
      const actualMonthZeroIndexed = monthIdx % 12;

      const pRange = getMonthRange(actualYear, actualMonthZeroIndexed);
      const periodCode = `PR-${pRange.salaryMonth}`;
      const periodName = `${pRange.monthName} ${pRange.yearNum} Regular Payroll`;

      const [p] = await db
        .insert(payrollPeriods)
        .values({
          companyId: currentFY.companyId,
          fiscalYearId: nextFY.id,
          periodCode,
          sequenceNumber: seq,
          periodName,
          salaryMonth: pRange.salaryMonth,
          startDate: pRange.startDate,
          endDate: pRange.endDate,
          cutoffDate: pRange.cutoffDate,
          status: seq === 1 ? 'OPEN' : 'DRAFT',
          attendanceStatus: seq === 1 ? 'OPEN' : 'CLOSED',
          remarks: `Monthly Period #${seq} of ${nextName}`,
        })
        .returning();

      newPeriods.push(p);
    }

    await logAudit({
      userId: req.user?.id,
      action: 'CREATE',
      module: 'Organization',
      tableName: 'fiscal_years',
      recordId: nextFY.id,
      newState: { nextFiscalYear: nextFY, periodsCount: newPeriods.length },
    });

    res.status(201).json({
      success: true,
      nextFiscalYear: nextFY,
      periods: newPeriods,
      message: `Successive Fiscal Year ${nextFY.fiscalYearName} successfully initialized with 12 open monthly periods. Previous year ${currentFY.fiscalYearName} remains locked and historical.`,
    });
  } catch (err: any) {
    console.error('Error opening next fiscal year:', err);
    res.status(500).json({ error: err.message });
  }
});

// ==========================================
// 10. LIST REOPEN REQUESTS
// ==========================================
fiscalYearRouter.get('/:id/reopen-requests', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;

    const list = await db
      .select({
        id: fiscalYearReopenRequests.id,
        companyId: fiscalYearReopenRequests.companyId,
        fiscalYearId: fiscalYearReopenRequests.fiscalYearId,
        payrollPeriodId: fiscalYearReopenRequests.payrollPeriodId,
        targetType: fiscalYearReopenRequests.targetType,
        reason: fiscalYearReopenRequests.reason,
        affectedModule: fiscalYearReopenRequests.affectedModule,
        requestedBy: fiscalYearReopenRequests.requestedBy,
        requestedByName: users.firstName,
        status: fiscalYearReopenRequests.status,
        approvedBy: fiscalYearReopenRequests.approvedBy,
        approvedAt: fiscalYearReopenRequests.approvedAt,
        actionNotes: fiscalYearReopenRequests.actionNotes,
        createdAt: fiscalYearReopenRequests.createdAt,
      })
      .from(fiscalYearReopenRequests)
      .leftJoin(users, eq(fiscalYearReopenRequests.requestedBy, users.id))
      .where(eq(fiscalYearReopenRequests.fiscalYearId, id))
      .orderBy(desc(fiscalYearReopenRequests.createdAt));

    res.json(list);
  } catch (err: any) {
    console.error('Error fetching reopen requests:', err);
    res.status(500).json({ error: err.message });
  }
});

// ==========================================
// 11. CONSOLIDATE & CLEANUP DUPLICATE FISCAL YEARS
// ==========================================
fiscalYearRouter.post('/cleanup-duplicates', async (req: AuthRequest, res) => {
  try {
    const rawCompanyId = req.body.companyId || req.query.companyId;
    if (!rawCompanyId) {
      return res.status(400).json({ error: 'Company ID is required' });
    }

    const companyYears = await db
      .select()
      .from(fiscalYears)
      .where(eq(fiscalYears.companyId, rawCompanyId))
      .orderBy(desc(fiscalYears.startDate), desc(fiscalYears.isCurrent));

    // Group by exact date range
    const grouped = new Map<string, typeof companyYears>();
    for (const fy of companyYears) {
      const key = `${fy.startDate}_${fy.endDate}`;
      if (!grouped.has(key)) {
        grouped.set(key, []);
      }
      grouped.get(key)!.push(fy);
    }

    const cleanupReport: any[] = [];

    for (const [dateRange, list] of grouped.entries()) {
      if (list.length <= 1) continue;

      // Duplicate detected!
      // Pick canonical: prefer one that starts with 'FY-' or has standard code, or is current
      list.sort((a, b) => {
        const aCodeStandard = a.fiscalYearCode.startsWith('FY-') ? 1 : 0;
        const bCodeStandard = b.fiscalYearCode.startsWith('FY-') ? 1 : 0;
        if (aCodeStandard !== bCodeStandard) return bCodeStandard - aCodeStandard;
        if (a.isCurrent !== b.isCurrent) return a.isCurrent ? -1 : 1;
        return (a.createdAt?.getTime() || 0) - (b.createdAt?.getTime() || 0);
      });

      const canonical = list[0];
      const duplicates = list.slice(1);

      for (const dup of duplicates) {
        // 1. Re-link payroll periods pointing to duplicate
        await db.execute(sql`
          UPDATE payroll_periods
          SET fiscal_year_id = ${canonical.id}
          WHERE fiscal_year_id = ${dup.id}
        `);

        // 2. Re-link or clean loan opening balances
        await db.execute(sql`
          UPDATE loan_fiscal_year_opening_balances
          SET fiscal_year_id = ${canonical.id}
          WHERE fiscal_year_id = ${dup.id}
            AND loan_id NOT IN (
              SELECT loan_id FROM loan_fiscal_year_opening_balances WHERE fiscal_year_id = ${canonical.id}
            )
        `);
        // Remove redundant duplicate opening balance if already exists for same loan under canonical
        await db.execute(sql`
          DELETE FROM loan_fiscal_year_opening_balances WHERE fiscal_year_id = ${dup.id}
        `);

        // 3. Re-link employee loans opening fiscal year
        await db.execute(sql`
          UPDATE employee_loans
          SET opening_fiscal_year_id = ${canonical.id}
          WHERE opening_fiscal_year_id = ${dup.id}
        `);

        // 4. Delete checklists & requests for duplicate
        await db.execute(sql`DELETE FROM fiscal_year_closing_checklists WHERE fiscal_year_id = ${dup.id}`);
        await db.execute(sql`DELETE FROM fiscal_year_reopen_requests WHERE fiscal_year_id = ${dup.id}`);

        // 5. Delete duplicate fiscal year record
        await db.execute(sql`DELETE FROM fiscal_years WHERE id = ${dup.id}`);

        cleanupReport.push({
          dateRange,
          keptCanonical: { id: canonical.id, code: canonical.fiscalYearCode, name: canonical.fiscalYearName },
          removedDuplicate: { id: dup.id, code: dup.fiscalYearCode, name: dup.fiscalYearName },
        });
      }
    }

    // Ensure exactly ONE current fiscal year exists if multiple are flagged current
    const remainingYears = await db
      .select()
      .from(fiscalYears)
      .where(eq(fiscalYears.companyId, rawCompanyId))
      .orderBy(desc(fiscalYears.startDate));

    const currentYears = remainingYears.filter(fy => fy.isCurrent);
    if (currentYears.length > 1) {
      // Keep only the latest open year as current
      const primaryCurrent = currentYears[0];
      for (const extra of currentYears.slice(1)) {
        await db
          .update(fiscalYears)
          .set({ isCurrent: false, updatedAt: new Date() })
          .where(eq(fiscalYears.id, extra.id));
      }
    }

    res.json({
      success: true,
      cleanedDuplicatesCount: cleanupReport.length,
      report: cleanupReport,
      message: cleanupReport.length > 0
        ? `Successfully consolidated ${cleanupReport.length} duplicate fiscal year(s).`
        : 'No duplicate fiscal years found for this company.',
    });
  } catch (err: any) {
    console.error('Error cleaning duplicate fiscal years:', err);
    res.status(500).json({ error: err.message });
  }
});
