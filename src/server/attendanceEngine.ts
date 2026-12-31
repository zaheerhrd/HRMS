import { and, desc, eq, gte, inArray, isNull, lte, ne, or, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  attendanceAdjustments,
  attendanceDevices,
  attendanceLocations,
  attendanceOvertimeRecords,
  attendancePeriods,
  attendanceProcessingBatches,
  attendancePunches,
  attendanceRegularizations,
  companies,
  dailyAttendance,
  departments,
  employeeAssignments,
  employees,
  holidays,
  locations,
  sections,
  separationCases,
  shiftRosters,
  shifts,
  weeklyOffRules,
  workCalendars,
  leaveApplications,
  leaveApplicationDays,
  leaveTypes,
  employeeWeeklyOffRules,
  weeklyOffSwaps,
} from '../db/schema.ts';
import { toTimeString, safeToTimestampDate, extractTimeString, formatTime } from './bulkImport/validationEngine.ts';
import { isAttendanceDateLocked } from './services/integratedPeriodClosingService.ts';
import { classifyWorkedMinutesStatus, resolveHalfDayThresholds } from './attendanceHalfDayHelper.ts';
import { getSwapReasonLabel } from '../utils/weeklyOffSwaps.ts';

export interface CalculationResult {
  dailyAttendanceId: string;
  employeeId: string;
  attendanceDate: string;
  attendanceStatus: string;
  weeklyOffSource?: string | null;
  scheduledIn: string | null;
  scheduledOut: string | null;
  actualIn: string | null;
  actualOut: string | null;
  workedMinutes: number;
  workedHours: number;
  normalHours: number;
  overtimeMinutes: number;
  overtimeHours: number;
  lateMinutes: number;
  earlyDepartureMinutes: number;
  shortHours: number;
  isLate: boolean;
  isHalfDay: boolean;
  isOvertime: boolean;
  isLeave: boolean;
  overtimeType: 'NORMAL_DAY' | 'WEEKLY_OFF' | 'HOLIDAY' | null;
  remarks: string | null;
}

/**
 * Converts "HH:MM" string to minutes from midnight
 */
export function timeStringToMinutes(timeStr: string | null | undefined): number {
  if (!timeStr) return 0;
  const raw = String(timeStr).trim();
  const clean = raw.includes('T') ? raw.split('T')[1] : (raw.includes(' ') && raw.includes(':') ? raw.split(/\s+/)[1] : raw);
  const parts = clean.trim().split(':');
  const hours = (parseInt(parts[0], 10) || 0) % 24;
  const minutes = (parseInt(parts[1], 10) || 0) % 60;
  return hours * 60 + minutes;
}

/**
 * Converts minutes from midnight to "HH:MM" 24h string
 */
export function minutesToTimeString(minutes: number): string {
  const normalized = Math.max(0, minutes);
  const h = Math.floor(normalized / 60) % 24;
  const m = Math.floor(normalized % 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export type PunchPairingMode = 'FIRST_IN_LAST_OUT' | 'ALL_IN_OUT_SESSIONS';

export function calculateWorkedMinutesFromPunches(
  punches: Array<{ punchTime: Date | string; punchType?: string | null }>,
  options: {
    pairingMode?: PunchPairingMode;
    breakMinutes?: number;
    halfDayThresholdMinutes?: number;
  } = {}
): { totalWorkedMinutes: number; hasIncompletePunches: boolean } {
  if (punches.length < 2) {
    return { totalWorkedMinutes: 0, hasIncompletePunches: punches.length === 1 };
  }

  const pairingMode = options.pairingMode === 'ALL_IN_OUT_SESSIONS' ? 'ALL_IN_OUT_SESSIONS' : 'FIRST_IN_LAST_OUT';
  const shiftBreakMinutes = Math.max(0, options.breakMinutes ?? 0);
  const halfDayCutoff = Math.max(60, options.halfDayThresholdMinutes ?? 240);

  const firstPunch = punches[0];
  const lastPunch = punches[punches.length - 1];
  const startMs = new Date(firstPunch.punchTime).getTime();
  const endMs = new Date(lastPunch.punchTime).getTime();
  const grossMinutes = Math.max(0, Math.round((endMs - startMs) / (1000 * 60)));

  if (pairingMode === 'ALL_IN_OUT_SESSIONS') {
    let totalWorkedMinutes = 0;
    let hasIncompletePunches = false;
    let currentInTime: Date | null = null;

    for (const p of punches) {
      const pType = String(p.punchType || '').toUpperCase();
      if (pType === 'CHECK_IN' || pType === 'IN') {
        currentInTime = new Date(p.punchTime);
      } else if (pType === 'CHECK_OUT' || pType === 'OUT') {
        if (currentInTime) {
          const diffMs = new Date(p.punchTime).getTime() - currentInTime.getTime();
          if (diffMs > 0) {
            totalWorkedMinutes += Math.round(diffMs / (1000 * 60));
          }
          currentInTime = null;
        } else {
          hasIncompletePunches = true;
        }
      }
    }

    if (totalWorkedMinutes === 0 && grossMinutes > 0) {
      const breakToDeduct =
        shiftBreakMinutes > 0 && grossMinutes >= halfDayCutoff + shiftBreakMinutes
          ? shiftBreakMinutes
          : 0;
      totalWorkedMinutes = Math.max(0, grossMinutes - breakToDeduct);
    }

    return { totalWorkedMinutes, hasIncompletePunches };
  }

  // FIRST_IN_LAST_OUT (Standard for walkthrough gates & payroll):
  // Always use the earliest punch of the shift as IN and latest punch as OUT,
  // ignoring all intermediate gate crossings / redundant scans.
  if (grossMinutes === 0) {
    return { totalWorkedMinutes: 0, hasIncompletePunches: true };
  }

  const breakToDeduct =
    shiftBreakMinutes > 0 && grossMinutes >= halfDayCutoff + shiftBreakMinutes
      ? shiftBreakMinutes
      : 0;

  return {
    totalWorkedMinutes: Math.max(0, grossMinutes - breakToDeduct),
    hasIncompletePunches: false,
  };
}

export function normalizeDayName(raw: string): string {
  if (!raw) return '';
  const s = String(raw).trim().toLowerCase();
  if (s.startsWith('sun') || s === '0') return 'Sunday';
  if (s.startsWith('mon') || s === '1') return 'Monday';
  if (s.startsWith('tue') || s === '2') return 'Tuesday';
  if (s.startsWith('wed') || s === '3') return 'Wednesday';
  if (s.startsWith('thu') || s === '4') return 'Thursday';
  if (s.startsWith('fri') || s === '5') return 'Friday';
  if (s.startsWith('sat') || s === '6') return 'Saturday';
  return raw.trim();
}

/**
 * Normalizes weekly off days from json array, string, or comma-separated list into string array
 */
export function parseWeeklyOffDays(raw: any): string[] {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw.map(d => normalizeDayName(String(d))).filter(Boolean);
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) return parsed.map(d => normalizeDayName(String(d))).filter(Boolean);
      } catch {}
    }
    return trimmed.split(',').map(s => normalizeDayName(s.trim().replace(/^["']|["']$/g, ''))).filter(Boolean);
  }
  return [];
}

export interface WeeklyOffResolution {
  isWeeklyOff: boolean;
  weeklyOffSource: 'OFF_SWAP' | 'ROSTER' | 'EMPLOYEE_RULE' | 'SHIFT_DEFAULT' | 'CALENDAR' | 'NONE';
  isMissingSchedule: boolean;
  explanation: string;
  configuredDays: string[];
}

/**
 * Calculates which Saturday of the month a given date is (1 = 1st, 2 = 2nd, etc.)
 */
export function getSaturdayOccurrenceInMonth(dateStr: string): number {
  const d = new Date(dateStr + 'T00:00:00Z');
  const dayOfMonth = d.getUTCDate();
  return Math.floor((dayOfMonth - 1) / 7) + 1;
}

export function getOrdinalSuffix(n: number): string {
  if (n === 1) return '1st';
  if (n === 2) return '2nd';
  if (n === 3) return '3rd';
  if (n === 4) return '4th';
  if (n === 5) return '5th';
  return `${n}th`;
}

/**
 * Extracts the Saturday working/off pattern from a shift record.
 * Supports:
 * - 'NONE': Follows standard weeklyOffDays.
 * - 'ALL': All Saturdays are off.
 * - '2ND_4TH' / 'ALTERNATE': 2nd and 4th Saturday of the month are off; 1st, 3rd, and 5th are working.
 * - '1ST_3RD_5TH': 1st, 3rd, and 5th Saturday of the month are off; 2nd and 4th are working.
 */
export function extractSaturdayPattern(shiftRec: any): 'NONE' | 'ALL' | '2ND_4TH' | '1ST_3RD_5TH' | 'ALTERNATE' {
  if (!shiftRec) return 'NONE';

  // 1. Check explicit column if present on shift
  if (shiftRec.saturdayPattern && shiftRec.saturdayPattern !== 'NONE') {
    return shiftRec.saturdayPattern;
  }
  if (shiftRec.saturday_pattern && shiftRec.saturday_pattern !== 'NONE') {
    return shiftRec.saturday_pattern;
  }

  // 2. Parse from overtimeRule JSON
  if (shiftRec.overtimeRule) {
    try {
      const otConfig = typeof shiftRec.overtimeRule === 'string'
        ? JSON.parse(shiftRec.overtimeRule)
        : shiftRec.overtimeRule;
      if (otConfig && otConfig.saturday_pattern && otConfig.saturday_pattern !== 'NONE') {
        return otConfig.saturday_pattern;
      }
    } catch {}
  }

  // 3. Fallback heuristic from shift name / code
  const sName = String(shiftRec.shiftName || '').toLowerCase();
  const sCode = String(shiftRec.shiftCode || '').toLowerCase();
  if (sName.includes('alt sat') || sCode.includes('alt sat') || sName.includes('2nd & 4th') || sName.includes('2nd and 4th')) {
    return '2ND_4TH';
  }
  if (sName.includes('1st, 3rd') || sName.includes('1st & 3rd')) {
    return '1ST_3RD_5TH';
  }

  return 'NONE';
}

/**
 * Evaluates whether a specific attendance date is a weekly off under a shift's schedule,
 * honoring both the standard weeklyOffDays and any Saturday pattern overrides (e.g. 2nd & 4th Sat off).
 */
export function evaluateShiftWeeklyOff(
  shiftRec: any,
  attendanceDateStr: string,
  dayName: string
): { isWeeklyOff: boolean; explanationReason: string; configuredDays: string[] } {
  const shiftOffDays = parseWeeklyOffDays(shiftRec.weeklyOffDays);
  const satPattern = extractSaturdayPattern(shiftRec);
  const isSaturday = dayName.toLowerCase() === 'saturday';

  // Build the list of configured days for display
  const configuredDays = [...shiftOffDays];
  if (satPattern === '2ND_4TH' || satPattern === 'ALTERNATE') {
    const filtered = configuredDays.filter(d => d.toLowerCase() !== 'saturday');
    configuredDays.length = 0;
    configuredDays.push(...filtered, '2nd & 4th Saturday');
  } else if (satPattern === '1ST_3RD_5TH') {
    const filtered = configuredDays.filter(d => d.toLowerCase() !== 'saturday');
    configuredDays.length = 0;
    configuredDays.push(...filtered, '1st, 3rd & 5th Saturday');
  } else if (satPattern === 'ALL') {
    if (!configuredDays.some(d => d.toLowerCase() === 'saturday')) {
      configuredDays.push('Saturday');
    }
  }

  // Evaluate Saturday pattern override
  if (isSaturday && satPattern !== 'NONE') {
    const satIndex = getSaturdayOccurrenceInMonth(attendanceDateStr);
    const ordinal = getOrdinalSuffix(satIndex);

    if (satPattern === '2ND_4TH' || satPattern === 'ALTERNATE') {
      const isOff = satIndex === 2 || satIndex === 4;
      return {
        isWeeklyOff: isOff,
        explanationReason: isOff
          ? `Alternate Saturday schedule: ${ordinal} Saturday of the month is an approved Weekly Off (2nd & 4th Sat Off)`
          : `Alternate Saturday schedule: ${ordinal} Saturday of the month is a Scheduled Working Day (1st, 3rd, 5th Sat are working)`,
        configuredDays,
      };
    }

    if (satPattern === '1ST_3RD_5TH') {
      const isOff = satIndex === 1 || satIndex === 3 || satIndex === 5;
      return {
        isWeeklyOff: isOff,
        explanationReason: isOff
          ? `Alternate Saturday schedule: ${ordinal} Saturday of the month is an approved Weekly Off (1st, 3rd, 5th Sat Off)`
          : `Alternate Saturday schedule: ${ordinal} Saturday of the month is a Scheduled Working Day (2nd & 4th Sat are working)`,
        configuredDays,
      };
    }

    if (satPattern === 'ALL') {
      return {
        isWeeklyOff: true,
        explanationReason: `All Saturdays Off schedule: ${ordinal} Saturday is an approved Weekly Off`,
        configuredDays,
      };
    }
  }

  // For all other weekdays (or if satPattern is 'NONE'):
  const isShiftOff = shiftOffDays.some(d => d.toLowerCase() === dayName.toLowerCase());
  return {
    isWeeklyOff: isShiftOff,
    explanationReason: isShiftOff
      ? `Assigned shift "${shiftRec.shiftName}" designates ${dayName} as Weekly Off [${configuredDays.join(', ')}]`
      : `Assigned shift "${shiftRec.shiftName}" designates ${dayName} as a working day [Weekly Off: ${configuredDays.join(', ')}]`,
    configuredDays,
  };
}

const DAY_NAMES_UTC = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;

interface ScheduleEvaluationContext {
  offSwaps?: any[];
  rosters: any[];
  empRules: any[];
  shiftMap: Map<string, any>;
  calendarOffDayNumbers: Set<number>;
}

/**
 * Pure 5-tier weekly-off evaluator shared across single-day resolution and period batch sweeps:
 * 0. Active Weekly Off Swap -> 1. Shift Roster -> 2. Employee Weekly Off Rule -> 3. Assigned Shift Default -> 4. Work Calendar
 */
function evaluateWeeklyOffFromContext(
  ctx: ScheduleEvaluationContext,
  attendanceDateStr: string,
  assignedShiftId?: string | null
): WeeklyOffResolution {
  const attDateObj = new Date(attendanceDateStr + 'T00:00:00Z');
  const dayOfWeekIndex = attDateObj.getUTCDay();
  const dayName = DAY_NAMES_UTC[dayOfWeekIndex];

  // Tier 0: Active Paired Weekly Off Swap (highest priority; preserves 15-day roster untouched)
  if (ctx.offSwaps && ctx.offSwaps.length > 0) {
    const subSwap = ctx.offSwaps.find(
      (s) => s.status === 'ACTIVE' && String(s.substituteOffDate).slice(0, 10) === attendanceDateStr
    );
    if (subSwap) {
      return {
        isWeeklyOff: true,
        weeklyOffSource: 'OFF_SWAP',
        isMissingSchedule: false,
        explanation: `Tier 0: Weekly Off Swap moved rest day from ${String(subSwap.originalOffDate).slice(0, 10)} to ${attendanceDateStr} (${getSwapReasonLabel(subSwap.reasonType)})`,
        configuredDays: [dayName],
      };
    }
    const origSwap = ctx.offSwaps.find(
      (s) => s.status === 'ACTIVE' && String(s.originalOffDate).slice(0, 10) === attendanceDateStr
    );
    if (origSwap) {
      return {
        isWeeklyOff: false,
        weeklyOffSource: 'OFF_SWAP',
        isMissingSchedule: false,
        explanation: `Tier 0: Weekly Off Swap converted ${attendanceDateStr} to Working Day; substitute off on ${String(origSwap.substituteOffDate).slice(0, 10)} (${getSwapReasonLabel(origSwap.reasonType)})`,
        configuredDays: [],
      };
    }
  }

  // Tier 1: Matching Approved Shift Roster (most recent effective startDate/createdAt first)
  const roster = ctx.rosters.find(
    (r) =>
      r.status !== 'CANCELLED' &&
      ((r.startDate && r.startDate <= attendanceDateStr && (!r.endDate || r.endDate >= attendanceDateStr)) ||
        r.rosterDate === attendanceDateStr)
  );

  if (roster) {
    if (roster.isWeeklyOff) {
      return {
        isWeeklyOff: true,
        weeklyOffSource: 'ROSTER',
        isMissingSchedule: false,
        explanation: `Tier 1: Approved shift roster specifies Weekly Off / Rest Period for ${attendanceDateStr} (${dayName})`,
        configuredDays: [dayName],
      };
    }

    const effectiveShiftId = roster.shiftId || assignedShiftId || null;
    const rosterOffDays = parseWeeklyOffDays(roster.weeklyOffDays);

    if (rosterOffDays.length > 0) {
      if (effectiveShiftId && dayName.toLowerCase() === 'saturday') {
        const shiftRec = ctx.shiftMap.get(effectiveShiftId);
        if (shiftRec) {
          const satPattern = extractSaturdayPattern(shiftRec);
          if (satPattern !== 'NONE') {
            const shiftEval = evaluateShiftWeeklyOff(shiftRec, attendanceDateStr, dayName);
            return {
              isWeeklyOff: shiftEval.isWeeklyOff,
              weeklyOffSource: 'ROSTER',
              isMissingSchedule: false,
              explanation: `Tier 1: Shift roster with shift "${shiftRec.shiftName}" - ${shiftEval.explanationReason}`,
              configuredDays: shiftEval.configuredDays,
            };
          }
        }
      }

      const isOff = rosterOffDays.some((d) => d.toLowerCase() === dayName.toLowerCase());
      return {
        isWeeklyOff: isOff,
        weeklyOffSource: 'ROSTER',
        isMissingSchedule: false,
        explanation: isOff
          ? `Tier 1: Approved shift roster designates ${dayName} as Weekly Off [${rosterOffDays.join(', ')}] for ${attendanceDateStr}`
          : `Tier 1: Approved shift roster designates working shift for ${attendanceDateStr} (${dayName}) [Off: ${rosterOffDays.join(', ')}]`,
        configuredDays: rosterOffDays,
      };
    }

    if (effectiveShiftId) {
      const shiftRec = ctx.shiftMap.get(effectiveShiftId);
      if (shiftRec) {
        if (shiftRec.isVariableWeeklyOff) {
          return {
            isWeeklyOff: false,
            weeklyOffSource: 'ROSTER',
            isMissingSchedule: true,
            explanation: `Tier 1: Shift roster assigned to "${shiftRec.shiftName}" has variable/rotating offs, and no specific off days designated for ${attendanceDateStr}. Flagged for HR review.`,
            configuredDays: ['Variable/Rotating'],
          };
        }

        const shiftEval = evaluateShiftWeeklyOff(shiftRec, attendanceDateStr, dayName);
        return {
          isWeeklyOff: shiftEval.isWeeklyOff,
          weeklyOffSource: 'ROSTER',
          isMissingSchedule: false,
          explanation: `Tier 1: Shift roster assigned to "${shiftRec.shiftName}" - ${shiftEval.explanationReason}`,
          configuredDays: shiftEval.configuredDays,
        };
      }
    }

    return {
      isWeeklyOff: false,
      weeklyOffSource: 'ROSTER',
      isMissingSchedule: false,
      explanation: `Tier 1: Approved shift roster designates working shift for ${attendanceDateStr} (${dayName})`,
      configuredDays: [],
    };
  }

  // Tier 2: Effective-Dated Employee-Specific Weekly Off Rule
  const activeEmpRule = ctx.empRules.find(
    (r) =>
      r.status === 'ACTIVE' &&
      r.effectiveFrom <= attendanceDateStr &&
      (!r.effectiveTo || r.effectiveTo >= attendanceDateStr)
  );

  if (activeEmpRule) {
    if (activeEmpRule.isRotating) {
      return {
        isWeeklyOff: false,
        weeklyOffSource: 'EMPLOYEE_RULE',
        isMissingSchedule: true,
        explanation: `Tier 2: Employee has rotating weekly off rule active from ${activeEmpRule.effectiveFrom}, but no shift roster assigned for ${attendanceDateStr}. Flagged for HR review.`,
        configuredDays: ['Rotating'],
      };
    }

    const empOffDays = parseWeeklyOffDays(activeEmpRule.weeklyOffDays);
    const isEmpOff = empOffDays.some((d) => d.toLowerCase() === dayName.toLowerCase());
    return {
      isWeeklyOff: isEmpOff,
      weeklyOffSource: 'EMPLOYEE_RULE',
      isMissingSchedule: false,
      explanation: isEmpOff
        ? `Tier 2: Employee-specific rule (${activeEmpRule.effectiveFrom}) designates ${dayName} as Weekly Off [${empOffDays.join(', ')}]`
        : `Tier 2: Employee-specific rule (${activeEmpRule.effectiveFrom}) designates ${dayName} as working day [Weekly Off: ${empOffDays.join(', ')}]`,
      configuredDays: empOffDays,
    };
  }

  // Tier 3: Assigned Shift Default Weekly Off Configuration
  if (assignedShiftId) {
    const shiftRec = ctx.shiftMap.get(assignedShiftId);
    if (shiftRec) {
      if (shiftRec.isVariableWeeklyOff) {
        return {
          isWeeklyOff: false,
          weeklyOffSource: 'NONE',
          isMissingSchedule: true,
          explanation: `Tier 3: Shift "${shiftRec.shiftName}" has variable/rotating weekly offs. Employee-specific schedule or roster required but missing for ${attendanceDateStr}. Flagged for HR review.`,
          configuredDays: ['Variable/Rotating'],
        };
      }

      const shiftEval = evaluateShiftWeeklyOff(shiftRec, attendanceDateStr, dayName);
      return {
        isWeeklyOff: shiftEval.isWeeklyOff,
        weeklyOffSource: 'SHIFT_DEFAULT',
        isMissingSchedule: false,
        explanation: `Tier 3: ${shiftEval.explanationReason}`,
        configuredDays: shiftEval.configuredDays,
      };
    }
  }

  // Tier 4: Company or Global Shared Work Calendar Weekly Off Rule
  if (ctx.calendarOffDayNumbers.has(dayOfWeekIndex)) {
    return {
      isWeeklyOff: true,
      weeklyOffSource: 'CALENDAR',
      isMissingSchedule: false,
      explanation: `Tier 4: Company work calendar designates ${dayName} as Weekly Off`,
      configuredDays: [dayName],
    };
  }

  return {
    isWeeklyOff: false,
    weeklyOffSource: 'NONE',
    isMissingSchedule: true,
    explanation: `Tier 4: No valid shift, employee rule, or calendar weekly off configuration found for employee on ${attendanceDateStr}. Flagged for HR review.`,
    configuredDays: [],
  };
}

/**
 * Loads all holiday dates applicable to a company (company-specific, shared global calendar, or companyless)
 * within [startDateStr, endDateStr].
 */
export async function loadCompanyPeriodHolidayDates(
  companyId: string,
  startDateStr: string,
  endDateStr: string
): Promise<Set<string>> {
  const holidayRows = await db
    .select({ holidayDate: holidays.holidayDate })
    .from(holidays)
    .leftJoin(workCalendars, eq(holidays.calendarId, workCalendars.id))
    .where(
      and(
        gte(holidays.holidayDate, startDateStr),
        lte(holidays.holidayDate, endDateStr),
        or(
          eq(workCalendars.companyId, companyId),
          sql`${workCalendars.companyId} IS NULL`,
          sql`${holidays.calendarId} IS NULL`
        )
      )
    );

  return new Set(
    holidayRows
      .map((h) => String(h.holidayDate).substring(0, 10))
      .filter(Boolean)
  );
}

/**
 * Resolves the authoritative Last Working Day (YYYY-MM-DD) for an employee.
 * Checks employees.lastWorkingDate first, then falls back to any active/approved/completed separation case.
 */
export async function resolveEmployeeLastWorkingDate(
  employeeId: string,
  employeeLastWorkingDate?: string | Date | null
): Promise<string | null> {
  if (employeeLastWorkingDate) {
    return String(employeeLastWorkingDate).substring(0, 10);
  }

  const [sepCase] = await db
    .select({
      actualLastWorkingDate: separationCases.actualLastWorkingDate,
      approvedLastWorkingDate: separationCases.approvedLastWorkingDate,
      proposedLastWorkingDate: separationCases.proposedLastWorkingDate,
    })
    .from(separationCases)
    .where(
      and(
        eq(separationCases.employeeId, employeeId),
        inArray(separationCases.status, [
          'APPROVED',
          'NOTICE_PERIOD',
          'CLEARANCE_PENDING',
          'SETTLEMENT_PENDING',
          'COMPLETED',
        ])
      )
    )
    .orderBy(desc(separationCases.createdAt), desc(separationCases.caseNumber))
    .limit(1);

  if (sepCase) {
    const lwd =
      sepCase.actualLastWorkingDate ||
      sepCase.approvedLastWorkingDate ||
      sepCase.proposedLastWorkingDate;
    if (lwd) return String(lwd).substring(0, 10);
  }

  return null;
}

/**
 * Resolves unlogged calendar days inside [startDateStr, endDateStr] that are Scheduled Weekly Offs
 * or Public Holidays so Payroll and Fuel Engines never misclassify weekly rest days or public holidays as ABSENT.
 */
export async function resolveUnloggedPeriodOffAndHolidays(options: {
  employeeId: string;
  companyId: string;
  assignedShiftId?: string | null;
  startDateStr: string;
  endDateStr: string;
  lastWorkingDate?: string | null;
  recordedDates: Set<string>;
  holidayDates?: Set<string>;
}): Promise<{
  unloggedWeeklyOffDays: number;
  unloggedHolidayDays: number;
  weeklyOffDates: string[];
  holidayDates: string[];
}> {
  const { employeeId, companyId, assignedShiftId, startDateStr, recordedDates, lastWorkingDate } = options;
  const endDateStr =
    lastWorkingDate && lastWorkingDate < options.endDateStr ? lastWorkingDate : options.endDateStr;
  if (endDateStr < startDateStr) {
    return { unloggedWeeklyOffDays: 0, unloggedHolidayDays: 0, weeklyOffDates: [], holidayDates: [] };
  }

  // Fast exit if every date in the window is already present in dailyAttendance
  const missingDates: string[] = [];
  const [sY, sM, sD] = startDateStr.split('-').map(Number);
  const [eY, eM, eD] = endDateStr.split('-').map(Number);
  let curMs = Date.UTC(sY, sM - 1, sD);
  const endMs = Date.UTC(eY, eM - 1, eD);
  while (curMs <= endMs) {
    const dStr = new Date(curMs).toISOString().substring(0, 10);
    if (!recordedDates.has(dStr)) {
      missingDates.push(dStr);
    }
    curMs += 86400000;
  }

  if (missingDates.length === 0) {
    return { unloggedWeeklyOffDays: 0, unloggedHolidayDays: 0, weeklyOffDates: [], holidayDates: [] };
  }

  const holidaySet = options.holidayDates || await loadCompanyPeriodHolidayDates(companyId, startDateStr, endDateStr);

  const rosters = await db
    .select()
    .from(shiftRosters)
    .where(
      and(
        eq(shiftRosters.employeeId, employeeId),
        ne(shiftRosters.status, 'CANCELLED'),
        or(
          and(
            sql`${shiftRosters.startDate} <= ${endDateStr}`,
            or(sql`${shiftRosters.endDate} >= ${startDateStr}`, isNull(shiftRosters.endDate))
          ),
          and(
            gte(shiftRosters.rosterDate, startDateStr),
            lte(shiftRosters.rosterDate, endDateStr)
          )
        )
      )
    )
    .orderBy(desc(shiftRosters.startDate), desc(shiftRosters.createdAt));

  const empRules = await db
    .select()
    .from(employeeWeeklyOffRules)
    .where(
      and(
        eq(employeeWeeklyOffRules.employeeId, employeeId),
        eq(employeeWeeklyOffRules.status, 'ACTIVE'),
        lte(employeeWeeklyOffRules.effectiveFrom, endDateStr)
      )
    )
    .orderBy(desc(employeeWeeklyOffRules.effectiveFrom), desc(employeeWeeklyOffRules.createdAt));

  const shiftIdsToLoad = new Set<string>();
  if (assignedShiftId) shiftIdsToLoad.add(assignedShiftId);
  for (const r of rosters) {
    if (r.shiftId) shiftIdsToLoad.add(r.shiftId);
  }

  const shiftMap = new Map<string, any>();
  if (shiftIdsToLoad.size > 0) {
    const shiftRows = await db
      .select()
      .from(shifts)
      .where(inArray(shifts.id, Array.from(shiftIdsToLoad)));
    for (const s of shiftRows) {
      shiftMap.set(s.id, s);
    }
  }

  const calendarOffDayNumbers = new Set<number>();
  if (companyId) {
    const [cal] = await db
      .select()
      .from(workCalendars)
      .where(
        and(
          or(eq(workCalendars.companyId, companyId), isNull(workCalendars.companyId)),
          eq(workCalendars.status, 'ACTIVE')
        )
      )
      .orderBy(sql`${workCalendars.companyId} DESC NULLS LAST`)
      .limit(1);

    if (cal) {
      const calRules = await db
        .select({ dayOfWeek: weeklyOffRules.dayOfWeek })
        .from(weeklyOffRules)
        .where(eq(weeklyOffRules.calendarId, cal.id));
      for (const cr of calRules) {
        calendarOffDayNumbers.add(cr.dayOfWeek);
      }
    }
  }

  let offSwaps: any[] = [];
  try {
    offSwaps = await db
      .select()
      .from(weeklyOffSwaps)
      .where(
        and(
          eq(weeklyOffSwaps.employeeId, employeeId),
          eq(weeklyOffSwaps.status, 'ACTIVE'),
          or(
            and(gte(weeklyOffSwaps.originalOffDate, startDateStr), lte(weeklyOffSwaps.originalOffDate, endDateStr)),
            and(gte(weeklyOffSwaps.substituteOffDate, startDateStr), lte(weeklyOffSwaps.substituteOffDate, endDateStr))
          )
        )
      )
      .orderBy(desc(weeklyOffSwaps.createdAt));
  } catch {
    offSwaps = [];
  }

  const ctx: ScheduleEvaluationContext = {
    offSwaps,
    rosters,
    empRules,
    shiftMap,
    calendarOffDayNumbers,
  };

  let unloggedHolidayDays = 0;
  let unloggedWeeklyOffDays = 0;
  const holidayDates: string[] = [];
  const weeklyOffDates: string[] = [];

  for (const dStr of missingDates) {
    if (holidaySet.has(dStr)) {
      unloggedHolidayDays += 1;
      holidayDates.push(dStr);
      continue;
    }

    const res = evaluateWeeklyOffFromContext(ctx, dStr, assignedShiftId);
    if (res.isWeeklyOff) {
      unloggedWeeklyOffDays += 1;
      weeklyOffDates.push(dStr);
    }
  }

  return {
    unloggedWeeklyOffDays,
    unloggedHolidayDays,
    weeklyOffDates,
    holidayDates,
  };
}

/**
 * Resolves Scheduled Weekly Off according to the strict 4-Tier Precedence:
 * 1. Approved employee-specific shift roster (shiftRosters)
 * 2. Effective-dated employee-specific weekly off rule (employeeWeeklyOffRules)
 * 3. Assigned shift's default weekly off configuration (shifts.weeklyOffDays)
 * 4. Work Calendar / Flag missing schedule for HR review rather than silently assuming Sunday
 */
export async function resolveEmployeeWeeklyOff(
  employeeId: string,
  attendanceDateStr: string,
  assignedShiftId?: string | null,
  companyId?: string
): Promise<WeeklyOffResolution> {
  const attDateObj = new Date(attendanceDateStr + 'T00:00:00Z');
  const dayOfWeekIndex = attDateObj.getUTCDay(); // 0 = Sunday, 6 = Saturday
  const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const dayName = dayNames[dayOfWeekIndex];

  // Tier 0: Check Active Paired Weekly Off Swap (highest priority; preserves 15-day rosters untouched)
  try {
    const activeSwaps = await db
      .select()
      .from(weeklyOffSwaps)
      .where(
        and(
          eq(weeklyOffSwaps.employeeId, employeeId),
          eq(weeklyOffSwaps.status, 'ACTIVE'),
          or(
            eq(weeklyOffSwaps.originalOffDate, attendanceDateStr),
            eq(weeklyOffSwaps.substituteOffDate, attendanceDateStr)
          )
        )
      )
      .orderBy(desc(weeklyOffSwaps.createdAt));

    const subSwap = activeSwaps.find(
      (s) => String(s.substituteOffDate).slice(0, 10) === attendanceDateStr
    );
    if (subSwap) {
      return {
        isWeeklyOff: true,
        weeklyOffSource: 'OFF_SWAP',
        isMissingSchedule: false,
        explanation: `Tier 0: Weekly Off Swap moved rest day from ${String(subSwap.originalOffDate).slice(0, 10)} to ${attendanceDateStr} (${getSwapReasonLabel(subSwap.reasonType)})`,
        configuredDays: [dayName],
      };
    }

    const origSwap = activeSwaps.find(
      (s) => String(s.originalOffDate).slice(0, 10) === attendanceDateStr
    );
    if (origSwap) {
      return {
        isWeeklyOff: false,
        weeklyOffSource: 'OFF_SWAP',
        isMissingSchedule: false,
        explanation: `Tier 0: Weekly Off Swap converted ${attendanceDateStr} to Working Day; substitute off on ${String(origSwap.substituteOffDate).slice(0, 10)} (${getSwapReasonLabel(origSwap.reasonType)})`,
        configuredDays: [],
      };
    }
  } catch {
    // Table not yet initialized on legacy database; fall through cleanly to Tier 1
  }

  // Tier 1: Check Approved Employee-Specific Shift Roster (Effective-Dated Date Range)
  const [roster] = await db
    .select()
    .from(shiftRosters)
    .where(
      and(
        eq(shiftRosters.employeeId, employeeId),
        ne(shiftRosters.status, 'CANCELLED'),
        or(
          and(
            sql`${shiftRosters.startDate} <= ${attendanceDateStr}`,
            or(
              sql`${shiftRosters.endDate} >= ${attendanceDateStr}`,
              isNull(shiftRosters.endDate)
            )
          ),
          eq(shiftRosters.rosterDate, attendanceDateStr)
        )
      )
    )
    .orderBy(desc(shiftRosters.startDate), desc(shiftRosters.createdAt));

  if (roster && roster.status !== 'CANCELLED') {
    if (roster.isWeeklyOff) {
      return {
        isWeeklyOff: true,
        weeklyOffSource: 'ROSTER',
        isMissingSchedule: false,
        explanation: `Tier 1: Approved shift roster specifies Weekly Off / Rest Period for ${attendanceDateStr} (${dayName})`,
        configuredDays: [dayName],
      };
    }

    const effectiveShiftId = roster.shiftId || assignedShiftId;

    // 1. Check if roster has specific custom weeklyOffDays configured (e.g. ["Sunday"])
    const rosterOffDays = parseWeeklyOffDays(roster.weeklyOffDays);
    if (rosterOffDays.length > 0) {
      // If roster has an assigned shift and today is Saturday, honor shift's Saturday pattern
      if (effectiveShiftId && dayName.toLowerCase() === 'saturday') {
        const [shiftRec] = await db.select().from(shifts).where(eq(shifts.id, effectiveShiftId));
        if (shiftRec) {
          const satPattern = extractSaturdayPattern(shiftRec);
          if (satPattern !== 'NONE') {
            const shiftEval = evaluateShiftWeeklyOff(shiftRec, attendanceDateStr, dayName);
            return {
              isWeeklyOff: shiftEval.isWeeklyOff,
              weeklyOffSource: 'ROSTER',
              isMissingSchedule: false,
              explanation: `Tier 1: Shift roster with shift "${shiftRec.shiftName}" - ${shiftEval.explanationReason}`,
              configuredDays: shiftEval.configuredDays,
            };
          }
        }
      }

      const isOff = rosterOffDays.some(d => d.toLowerCase() === dayName.toLowerCase());
      return {
        isWeeklyOff: isOff,
        weeklyOffSource: 'ROSTER',
        isMissingSchedule: false,
        explanation: isOff
          ? `Tier 1: Approved shift roster designates ${dayName} as Weekly Off [${rosterOffDays.join(', ')}] for ${attendanceDateStr}`
          : `Tier 1: Approved shift roster designates working shift for ${attendanceDateStr} (${dayName}) [Off: ${rosterOffDays.join(', ')}]`,
        configuredDays: rosterOffDays,
      };
    }

    // 2. Roster has working shift without custom off override -> Inherit from the assigned Shift's weekly off configuration!
    if (effectiveShiftId) {
      const [shiftRec] = await db.select().from(shifts).where(eq(shifts.id, effectiveShiftId));
      if (shiftRec) {
        if (shiftRec.isVariableWeeklyOff) {
          return {
            isWeeklyOff: false,
            weeklyOffSource: 'ROSTER',
            isMissingSchedule: true,
            explanation: `Tier 1: Shift roster assigned to "${shiftRec.shiftName}" has variable/rotating offs, and no specific off days designated for ${attendanceDateStr}. Flagged for HR review.`,
            configuredDays: ['Variable/Rotating'],
          };
        }

        const shiftEval = evaluateShiftWeeklyOff(shiftRec, attendanceDateStr, dayName);
        return {
          isWeeklyOff: shiftEval.isWeeklyOff,
          weeklyOffSource: 'ROSTER',
          isMissingSchedule: false,
          explanation: `Tier 1: Shift roster assigned to "${shiftRec.shiftName}" - ${shiftEval.explanationReason}`,
          configuredDays: shiftEval.configuredDays,
        };
      }
    }

    // Roster is a working shift assignment for this date with no off days configured
    return {
      isWeeklyOff: false,
      weeklyOffSource: 'ROSTER',
      isMissingSchedule: false,
      explanation: `Tier 1: Approved shift roster designates working shift for ${attendanceDateStr} (${dayName})`,
      configuredDays: [],
    };
  }

  // Tier 2: Check Effective-Dated Employee-Specific Weekly Off Rule
  const empRules = await db
    .select()
    .from(employeeWeeklyOffRules)
    .where(
      and(
        eq(employeeWeeklyOffRules.employeeId, employeeId),
        eq(employeeWeeklyOffRules.status, 'ACTIVE'),
        lte(employeeWeeklyOffRules.effectiveFrom, attendanceDateStr)
      )
    )
    .orderBy(desc(employeeWeeklyOffRules.effectiveFrom), desc(employeeWeeklyOffRules.createdAt));

  const activeEmpRule = empRules.find(r => !r.effectiveTo || r.effectiveTo >= attendanceDateStr);

  if (activeEmpRule) {
    if (activeEmpRule.isRotating) {
      // Rotating rule requires active shift roster entry
      return {
        isWeeklyOff: false,
        weeklyOffSource: 'EMPLOYEE_RULE',
        isMissingSchedule: true,
        explanation: `Tier 2: Employee has rotating weekly off rule active from ${activeEmpRule.effectiveFrom}, but no shift roster assigned for ${attendanceDateStr}. Flagged for HR review.`,
        configuredDays: ['Rotating'],
      };
    }

    const empOffDays = parseWeeklyOffDays(activeEmpRule.weeklyOffDays);
    const isEmpOff = empOffDays.some(d => d.toLowerCase() === dayName.toLowerCase());

    return {
      isWeeklyOff: isEmpOff,
      weeklyOffSource: 'EMPLOYEE_RULE',
      isMissingSchedule: false,
      explanation: isEmpOff
        ? `Tier 2: Employee-specific rule (${activeEmpRule.effectiveFrom}) designates ${dayName} as Weekly Off [${empOffDays.join(', ')}]`
        : `Tier 2: Employee-specific rule (${activeEmpRule.effectiveFrom}) designates ${dayName} as working day [Weekly Off: ${empOffDays.join(', ')}]`,
      configuredDays: empOffDays,
    };
  }

  // Tier 3: Assigned Shift Default Weekly Off Configuration
  if (assignedShiftId) {
    const [shiftRec] = await db
      .select()
      .from(shifts)
      .where(eq(shifts.id, assignedShiftId));

    if (shiftRec) {
      if (shiftRec.isVariableWeeklyOff) {
        // Variable/rotating shift without employee-specific rule or roster
        return {
          isWeeklyOff: false,
          weeklyOffSource: 'NONE',
          isMissingSchedule: true,
          explanation: `Tier 3: Shift "${shiftRec.shiftName}" has variable/rotating weekly offs. Employee-specific schedule or roster required but missing for ${attendanceDateStr}. Flagged for HR review.`,
          configuredDays: ['Variable/Rotating'],
        };
      }

      const shiftEval = evaluateShiftWeeklyOff(shiftRec, attendanceDateStr, dayName);
      return {
        isWeeklyOff: shiftEval.isWeeklyOff,
        weeklyOffSource: 'SHIFT_DEFAULT',
        isMissingSchedule: false,
        explanation: `Tier 3: ${shiftEval.explanationReason}`,
        configuredDays: shiftEval.configuredDays,
      };
    }
  }

  // Tier 4: Work Calendar (Company-specific or Shared Global) or Flag Missing Schedule for HR Review
  if (companyId) {
    const [cal] = await db
      .select()
      .from(workCalendars)
      .where(
        and(
          or(eq(workCalendars.companyId, companyId), isNull(workCalendars.companyId)),
          eq(workCalendars.status, 'ACTIVE')
        )
      )
      .orderBy(sql`${workCalendars.companyId} DESC NULLS LAST`)
      .limit(1);

    if (cal) {
      const calRules = await db
        .select()
        .from(weeklyOffRules)
        .where(
          and(
            eq(weeklyOffRules.calendarId, cal.id),
            eq(weeklyOffRules.dayOfWeek, dayOfWeekIndex)
          )
        );

      if (calRules.length > 0) {
        return {
          isWeeklyOff: true,
          weeklyOffSource: 'CALENDAR',
          isMissingSchedule: false,
          explanation: `Tier 4: Company work calendar designates ${dayName} as Weekly Off`,
          configuredDays: [dayName],
        };
      }
    }
  }

  // No valid configuration exists -> flag missing schedule for HR review rather than silently assuming Sunday!
  return {
    isWeeklyOff: false,
    weeklyOffSource: 'NONE',
    isMissingSchedule: true,
    explanation: `Tier 4: No valid shift, employee rule, or calendar weekly off configuration found for employee on ${attendanceDateStr}. Flagged for HR review.`,
    configuredDays: [],
  };
}

/**
 * Core Authoritative Attendance Calculation Engine
 * Interprets Layer 1 Raw Punches against Shift, Roster, Holiday, Calendar, and Regularization
 * Produces Layer 3 authoritative daily attendance record
 */
export async function processEmployeeDailyAttendance(
  employeeId: string,
  attendanceDateStr: string,
  processedByUserId?: string
): Promise<CalculationResult> {
  // 1. Fetch Employee Profile & Active Assignment
  const [employee] = await db
    .select()
    .from(employees)
    .where(eq(employees.id, employeeId));

  if (!employee) {
    throw new Error(`Employee ${employeeId} not found`);
  }

  const companyId = employee.companyId;
  const locationId = employee.locationId;
  const departmentId = employee.departmentId;
  const sectionId = employee.sectionId;

  // Fetch existing dailyAttendance record first so explicit HR manual status overrides are preserved
  const [existingDailyRecord] = await db
    .select()
    .from(dailyAttendance)
    .where(
      and(
        eq(dailyAttendance.employeeId, employeeId),
        eq(dailyAttendance.attendanceDate, attendanceDateStr)
      )
    )
    .limit(1);

  if (
    existingDailyRecord &&
    existingDailyRecord.attendanceSource === 'MANUAL' &&
    existingDailyRecord.actualIn === null &&
    !existingDailyRecord.isRegularized
  ) {
    const manualDatePunches = await db
      .select({ id: attendancePunches.id })
      .from(attendancePunches)
      .where(
        and(
          eq(attendancePunches.employeeId, employeeId),
          eq(attendancePunches.punchDate, attendanceDateStr)
        )
      )
      .limit(1);

    if (manualDatePunches.length === 0) {
      return {
        dailyAttendanceId: existingDailyRecord.id,
        employeeId,
        attendanceDate: attendanceDateStr,
        attendanceStatus: existingDailyRecord.attendanceStatus,
        weeklyOffSource: existingDailyRecord.weeklyOffSource || 'NONE',
        scheduledIn: existingDailyRecord.scheduledIn,
        scheduledOut: existingDailyRecord.scheduledOut,
        actualIn: existingDailyRecord.actualIn,
        actualOut: existingDailyRecord.actualOut,
        workedMinutes: existingDailyRecord.actualWorkMinutes || 0,
        workedHours: parseFloat(existingDailyRecord.workedHours || '0'),
        normalHours: parseFloat(existingDailyRecord.normalHours || '0'),
        overtimeMinutes: existingDailyRecord.overtimeMinutes || 0,
        overtimeHours: parseFloat(existingDailyRecord.overtimeHours || '0'),
        lateMinutes: existingDailyRecord.lateMinutes || 0,
        earlyDepartureMinutes: existingDailyRecord.earlyDepartureMinutes || 0,
        shortHours: parseFloat(existingDailyRecord.shortHours || '0'),
        isLate: existingDailyRecord.isLate,
        isHalfDay: existingDailyRecord.isHalfDay,
        isOvertime: existingDailyRecord.isOvertime,
        isLeave: existingDailyRecord.isLeave,
        overtimeType: existingDailyRecord.isOvertime ? 'NORMAL_DAY' : null,
        remarks: existingDailyRecord.remarks || null,
      };
    }
  }

  // Verify employee joining date and last working day (exit cutoff)
  const lastWorkingDateStr = await resolveEmployeeLastWorkingDate(employeeId, employee.lastWorkingDate);
  let notScheduledReason: string | null = null;
  if (employee.joiningDate && attendanceDateStr < employee.joiningDate) {
    notScheduledReason = 'Prior to employee formal joining date';
  } else if (lastWorkingDateStr && attendanceDateStr > lastWorkingDateStr) {
    notScheduledReason = `After employee last working day (${lastWorkingDateStr})`;
  }

  if (notScheduledReason) {
    return await saveDailyRecord({
      employeeId,
      companyId,
      locationId,
      departmentId,
      sectionId,
      attendanceDate: attendanceDateStr,
      attendanceStatus: 'NOT_SCHEDULED',
      weeklyOffSource: 'NONE',
      scheduledIn: null,
      scheduledOut: null,
      actualIn: null,
      actualOut: null,
      actualWorkMinutes: 0,
      breakMinutes: 0,
      lateMinutes: 0,
      earlyDepartureMinutes: 0,
      overtimeMinutes: 0,
      scheduledHours: '0.00',
      workedHours: '0.00',
      normalHours: '0.00',
      overtimeHours: '0.00',
      shortHours: '0.00',
      absentHours: '0.00',
      isLate: false,
      isHalfDay: false,
      isOvertime: false,
      isLeave: false,
      isRegularized: false,
      attendanceSource: 'AUTO',
      remarks: notScheduledReason,
      processedByUserId,
    });
  }

  // 2. Check Shift Roster or Assigned Shift (Effective-Dated Date Range)
  let assignedShiftId = employee.shiftId;
  let isRosterHoliday = false;

  const [roster] = await db
    .select()
    .from(shiftRosters)
    .where(
      and(
        eq(shiftRosters.employeeId, employeeId),
        ne(shiftRosters.status, 'CANCELLED'),
        or(
          and(
            sql`${shiftRosters.startDate} <= ${attendanceDateStr}`,
            or(
              sql`${shiftRosters.endDate} >= ${attendanceDateStr}`,
              isNull(shiftRosters.endDate)
            )
          ),
          eq(shiftRosters.rosterDate, attendanceDateStr)
        )
      )
    )
    .orderBy(desc(shiftRosters.startDate), desc(shiftRosters.createdAt));

  if (roster && roster.status !== 'CANCELLED') {
    if (roster.shiftId) assignedShiftId = roster.shiftId;
    isRosterHoliday = roster.isHoliday;
  }

  // Tier 0 optional shift override when working on an original weekly off day via swap
  try {
    const [origSwap] = await db
      .select({ shiftId: weeklyOffSwaps.shiftId })
      .from(weeklyOffSwaps)
      .where(
        and(
          eq(weeklyOffSwaps.employeeId, employeeId),
          eq(weeklyOffSwaps.status, 'ACTIVE'),
          eq(weeklyOffSwaps.originalOffDate, attendanceDateStr)
        )
      )
      .orderBy(desc(weeklyOffSwaps.createdAt))
      .limit(1);
    if (origSwap?.shiftId) {
      assignedShiftId = origSwap.shiftId;
    }
  } catch {
    // Ignore if table does not exist yet
  }

  // Fetch Shift Details
  let shiftDetails: any = null;
  if (assignedShiftId) {
    const [s] = await db
      .select()
      .from(shifts)
      .where(eq(shifts.id, assignedShiftId));
    shiftDetails = s;
  }

  const shiftStartStr = shiftDetails?.startTime || '09:00';
  const shiftEndStr = shiftDetails?.endTime || '18:00';
  const shiftGraceMinutes = shiftDetails?.graceMinutes ?? 15;
  const shiftBreakMinutes = shiftDetails?.breakMinutes ?? 60;
  const shiftWorkingMinutes = shiftDetails?.workingMinutes ?? 480; // 8 hours
  const isOvernight = shiftDetails?.isOvernight ?? false;

  let shiftOtConfig: any = {};
  if (shiftDetails?.overtimeRule) {
    try {
      shiftOtConfig =
        typeof shiftDetails.overtimeRule === 'string'
          ? JSON.parse(shiftDetails.overtimeRule)
          : shiftDetails.overtimeRule;
    } catch {}
  }

  const punchPairingMode: PunchPairingMode =
    shiftOtConfig?.punch_pairing_mode === 'ALL_IN_OUT_SESSIONS'
      ? 'ALL_IN_OUT_SESSIONS'
      : 'FIRST_IN_LAST_OUT';

  const halfDayConfig = resolveHalfDayThresholds({
    shiftWorkingMinutes,
    overtimeRuleJson: shiftDetails?.overtimeRule,
    dateStr: attendanceDateStr,
  });
  const halfDayThresholdMinutes = halfDayConfig.halfDayThresholdMinutes;
  const effectiveShiftWorkingMinutes = halfDayConfig.effectiveShiftWorkingMinutes;

  // 3. Check Holiday Master
  let isHoliday = isRosterHoliday;
  if (!isHoliday) {
    const holidayRecords = await db
      .select({ id: holidays.id, holidayName: holidays.holidayName })
      .from(holidays)
      .leftJoin(workCalendars, eq(holidays.calendarId, workCalendars.id))
      .where(
        and(
          or(
            eq(holidays.holidayDate, attendanceDateStr),
            sql`DATE(${holidays.holidayDate}) = DATE(${attendanceDateStr})`
          ),
          or(
            eq(workCalendars.companyId, companyId),
            sql`${workCalendars.companyId} IS NULL`,
            sql`${holidays.calendarId} IS NULL`
          )
        )
      );
    if (holidayRecords.length > 0) {
      isHoliday = true;
    }
  }

  // Also preserve holiday status if existing record was already recorded as holiday
  if (!isHoliday && (existingDailyRecord?.attendanceStatus === 'HOLIDAY' || existingDailyRecord?.attendanceStatus === 'HOLIDAY_WORKED')) {
    isHoliday = true;
  }

  // 4. Resolve Scheduled Weekly Off via Authoritative 4-Tier Precedence
  const weeklyOffRes = await resolveEmployeeWeeklyOff(
    employeeId,
    attendanceDateStr,
    assignedShiftId,
    companyId
  );
  const isWeeklyOff = !isHoliday && weeklyOffRes.isWeeklyOff;
  const isMissingSchedule = weeklyOffRes.isMissingSchedule;
  const weeklyOffSource = isHoliday ? 'NONE' : weeklyOffRes.weeklyOffSource;

  // 4b. Check Approved Leave Integration
  let isApprovedLeave = false;
  let isHalfDayLeave = false;
  let approvedLeaveTypeCode: string | null = null;
  let leaveNoticeText: string | null = null;

  try {
    const [leaveDay] = await db
      .select({
        day: leaveApplicationDays,
        app: leaveApplications,
        lt: leaveTypes,
      })
      .from(leaveApplicationDays)
      .innerJoin(leaveApplications, eq(leaveApplicationDays.applicationId, leaveApplications.id))
      .leftJoin(leaveTypes, eq(leaveApplications.leaveTypeId, leaveTypes.id))
      .where(
        and(
          eq(leaveApplications.employeeId, employeeId),
          eq(leaveApplicationDays.leaveDate, attendanceDateStr),
          eq(leaveApplications.status, 'APPROVED')
        )
      )
      .limit(1);

    if (leaveDay) {
      isApprovedLeave = true;
      isHalfDayLeave = leaveDay.app.isHalfDay || leaveDay.day.dayType.includes('HALF');
      approvedLeaveTypeCode = leaveDay.lt?.leaveCode || null;
      const leaveLabel = leaveDay.lt?.leaveName || 'Approved Leave';
      leaveNoticeText = `${leaveLabel}${leaveDay.app.reason ? `: ${leaveDay.app.reason}` : ''}`.trim();
    }
  } catch (err) {
    // If leave tables query fails gracefully continue
  }

  // 5. Fetch Raw Punches for this Employee
  // For overnight shifts (e.g. 20:00 -> 05:00 next day), we also check punches up to next day noon
  let dateQueryEnd = attendanceDateStr;
  if (isOvernight) {
    const nextDay = new Date(attendanceDateStr);
    nextDay.setDate(nextDay.getDate() + 1);
    dateQueryEnd = nextDay.toISOString().split('T')[0];
  }

  const rawPunches = await db
    .select()
    .from(attendancePunches)
    .where(
      and(
        eq(attendancePunches.employeeId, employeeId),
        gte(attendancePunches.punchDate, attendanceDateStr),
        lte(attendancePunches.punchDate, dateQueryEnd)
      )
    )
    .orderBy(attendancePunches.punchTime);

  // Filter punches relevant to this shift window
  const relevantPunches = rawPunches.filter((p) => {
    let pDate = p.punchDate;
    if (!pDate && p.punchTime) {
      const dt = p.punchTime instanceof Date ? p.punchTime : new Date(p.punchTime);
      pDate = !isNaN(dt.getTime()) ? dt.toISOString().split('T')[0] : '';
    }
    if (!isOvernight) {
      return pDate === attendanceDateStr;
    }
    // Overnight: keep attendanceDate evening or nextDay morning punches
    const pTime = p.punchTime instanceof Date ? p.punchTime : new Date(p.punchTime);
    const pHour = !isNaN(pTime.getTime()) ? pTime.getHours() : 0;
    if (pDate === attendanceDateStr) return pHour >= 14;
    return pHour < 14;
  });

  const hasExistingActualData = Boolean(
    existingDailyRecord &&
      (existingDailyRecord.actualIn !== null ||
        existingDailyRecord.attendanceSource === 'MANUAL' ||
        (existingDailyRecord.workedHours && Number(existingDailyRecord.workedHours) > 0))
  );

  // 6. Chronological Punch Pairing Engine
  let actualInStr: string | null = null;
  let actualOutStr: string | null = null;
  let totalWorkedMinutes = 0;
  let hasIncompletePunches = false;

  if (relevantPunches.length === 1) {
    const single = relevantPunches[0];
    const timeFormatted = minutesToTimeString(
      new Date(single.punchTime).getHours() * 60 + new Date(single.punchTime).getMinutes()
    );
    if (single.punchType === 'CHECK_IN' || single.punchType === 'IN') {
      actualInStr = timeFormatted;
      // If existing record had manual/uploaded out-time, preserve it
      if (existingDailyRecord?.actualOut) {
        actualOutStr = existingDailyRecord.actualOut;
      }
    } else {
      actualOutStr = timeFormatted;
      // If existing record had manual/uploaded in-time, preserve it
      if (existingDailyRecord?.actualIn) {
        actualInStr = existingDailyRecord.actualIn;
      }
    }
    hasIncompletePunches = Boolean(!actualInStr || !actualOutStr);
    if (actualInStr && actualOutStr) {
      const inM = timeStringToMinutes(actualInStr);
      let outM = timeStringToMinutes(actualOutStr);
      if (isOvernight && outM < inM) outM += 24 * 60;
      const grossM = Math.max(0, outM - inM);
      const breakToDeduct =
        shiftBreakMinutes > 0 && grossM >= halfDayThresholdMinutes + shiftBreakMinutes
          ? shiftBreakMinutes
          : 0;
      totalWorkedMinutes = Math.max(0, grossM - breakToDeduct);
    }
  } else if (relevantPunches.length >= 2) {
    const firstPunch = relevantPunches[0];
    const lastPunch = relevantPunches[relevantPunches.length - 1];

    actualInStr = minutesToTimeString(
      new Date(firstPunch.punchTime).getHours() * 60 + new Date(firstPunch.punchTime).getMinutes()
    );
    actualOutStr = minutesToTimeString(
      new Date(lastPunch.punchTime).getHours() * 60 + new Date(lastPunch.punchTime).getMinutes()
    );

    const punchCalc = calculateWorkedMinutesFromPunches(relevantPunches, {
      pairingMode: punchPairingMode,
      breakMinutes: shiftBreakMinutes,
      halfDayThresholdMinutes,
    });
    totalWorkedMinutes = punchCalc.totalWorkedMinutes;
    hasIncompletePunches = punchCalc.hasIncompletePunches;
  } else if (hasExistingActualData && existingDailyRecord) {
    // PROTECT ACTUAL DATA: When no raw punches exist in attendance_punches (e.g. attendance was
    // uploaded via CSV, Excel, bulk import, or manual timecard), retain existing actual times & hours
    actualInStr = existingDailyRecord.actualIn;
    actualOutStr = existingDailyRecord.actualOut;
    if (existingDailyRecord.actualWorkMinutes && existingDailyRecord.actualWorkMinutes > 0) {
      totalWorkedMinutes = existingDailyRecord.actualWorkMinutes;
    } else if (existingDailyRecord.workedHours && Number(existingDailyRecord.workedHours) > 0) {
      totalWorkedMinutes = Math.round(Number(existingDailyRecord.workedHours) * 60);
    } else if (actualInStr && actualOutStr) {
      const inM = timeStringToMinutes(actualInStr);
      let outM = timeStringToMinutes(actualOutStr);
      if (isOvernight && outM < inM) outM += 24 * 60;
      const grossM = Math.max(0, outM - inM);
      const breakToDeduct =
        shiftBreakMinutes > 0 && grossM >= halfDayThresholdMinutes + shiftBreakMinutes
          ? shiftBreakMinutes
          : 0;
      totalWorkedMinutes = Math.max(0, grossM - breakToDeduct);
    }
    hasIncompletePunches = Boolean(actualInStr && !actualOutStr);
  }

  // 7. Check for Approved Regularization Overrides
  const [approvedRegularization] = await db
    .select()
    .from(attendanceRegularizations)
    .where(
      and(
        eq(attendanceRegularizations.employeeId, employeeId),
        eq(attendanceRegularizations.attendanceDate, attendanceDateStr),
        eq(attendanceRegularizations.status, 'APPROVED')
      )
    );

  let isRegularized = false;
  let regularizationReason: string | null = null;
  if (approvedRegularization) {
    isRegularized = true;
    regularizationReason = approvedRegularization.reason;
    if (approvedRegularization.requestedIn) {
      actualInStr = approvedRegularization.requestedIn;
    }
    if (approvedRegularization.requestedOut) {
      actualOutStr = approvedRegularization.requestedOut;
    }
    // Recalculate duration if regularized in/out are present
    if (actualInStr && actualOutStr) {
      const inM = timeStringToMinutes(actualInStr);
      let outM = timeStringToMinutes(actualOutStr);
      if (isOvernight && outM < inM) outM += 24 * 60;
      const grossM = Math.max(0, outM - inM);
      const breakToDeduct =
        shiftBreakMinutes > 0 && grossM >= halfDayThresholdMinutes + shiftBreakMinutes
          ? shiftBreakMinutes
          : 0;
      totalWorkedMinutes = Math.max(0, grossM - breakToDeduct);
      hasIncompletePunches = false;
    }
  }

  // 8. Calculations: Late, Early Departure, Short Hours, Overtime, Status
  const scheduledInM = timeStringToMinutes(shiftStartStr);
  const scheduledOutM = timeStringToMinutes(shiftEndStr);
  const actualInM = actualInStr ? timeStringToMinutes(actualInStr) : null;
  const actualOutM = actualOutStr ? timeStringToMinutes(actualOutStr) : null;

  let lateMinutes = 0;
  let earlyDepartureMinutes = 0;
  let isLate = false;
  let isLeave = false;
  let isHalfDay = false;
  let isOvertime = false;
  let overtimeMinutes = 0;
  let overtimeType: 'NORMAL_DAY' | 'WEEKLY_OFF' | 'HOLIDAY' | null = null;
  let attendanceStatus = 'PRESENT';

  const scheduledHoursNum = (effectiveShiftWorkingMinutes / 60).toFixed(2);
  let workedHoursNum = (totalWorkedMinutes / 60).toFixed(2);
  let normalHoursNum = workedHoursNum;
  let overtimeHoursNum = '0.00';
  let shortHoursNum = '0.00';
  let absentHoursNum = '0.00';

  // Determine if this day genuinely has actual attendance (punches, regularizations, uploaded/manual data)
  const hasActualAttendance =
    relevantPunches.length > 0 ||
    isRegularized ||
    actualInStr !== null ||
    (existingDailyRecord !== undefined && existingDailyRecord.actualIn !== null);

  const isOvertimeEligible = Boolean(employee.isOvertimeEligible);

  if (isHoliday) {
    // Zero out any late or absence penalties immediately - it is a scheduled holiday!
    // Deduction against holiday is absolutely not possible.
    lateMinutes = 0;
    earlyDepartureMinutes = 0;
    isLate = false;
    isHalfDay = false;
    shortHoursNum = '0.00';
    absentHoursNum = '0.00';

    if (totalWorkedMinutes > 0 || hasActualAttendance) {
      attendanceStatus = 'HOLIDAY_WORKED';
      const effectiveMinutes = totalWorkedMinutes > 0 ? totalWorkedMinutes : (actualInStr ? 240 : 0);
      normalHoursNum = (effectiveMinutes / 60).toFixed(2);
      if (isOvertimeEligible) {
        isOvertime = true;
        overtimeMinutes = effectiveMinutes;
        overtimeType = 'HOLIDAY';
        overtimeHoursNum = (effectiveMinutes / 60).toFixed(2);
      } else {
        isOvertime = false;
        overtimeMinutes = 0;
        overtimeType = null;
        overtimeHoursNum = '0.00';
      }
    } else {
      attendanceStatus = 'HOLIDAY';
      normalHoursNum = '0.00';
      overtimeHoursNum = '0.00';
      isOvertime = false;
    }
  } else if (isWeeklyOff) {
    // Zero out any late or absence penalties immediately - it is a scheduled weekly off!
    // Deduction against scheduled rest day is absolutely not possible.
    lateMinutes = 0;
    earlyDepartureMinutes = 0;
    isLate = false;
    isHalfDay = false;
    shortHoursNum = '0.00';
    absentHoursNum = '0.00';

    if (totalWorkedMinutes > 0 || hasActualAttendance) {
      attendanceStatus = 'OFF_DAY_WORKED';
      const effectiveMinutes = totalWorkedMinutes > 0 ? totalWorkedMinutes : (actualInStr ? 240 : 0);
      normalHoursNum = (effectiveMinutes / 60).toFixed(2);
      if (isOvertimeEligible) {
        isOvertime = true;
        overtimeMinutes = effectiveMinutes;
        overtimeType = 'WEEKLY_OFF';
        overtimeHoursNum = (effectiveMinutes / 60).toFixed(2);
      } else {
        isOvertime = false;
        overtimeMinutes = 0;
        overtimeType = null;
        overtimeHoursNum = '0.00';
      }
    } else {
      attendanceStatus = 'WEEKLY_OFF';
      normalHoursNum = '0.00';
      overtimeHoursNum = '0.00';
      isOvertime = false;
    }
  } else if (isApprovedLeave) {
    isLeave = true;
    lateMinutes = 0;
    earlyDepartureMinutes = 0;
    isLate = false;
    shortHoursNum = '0.00';
    if (isHalfDayLeave) {
      isHalfDay = true;
      attendanceStatus = 'HALF_DAY';
      absentHoursNum = '0.00';
      normalHoursNum = workedHoursNum;
    } else {
      // Full-day approved leave: attendance should NOT be marked.
      // Leave strictly takes precedence over any device punches or stray records.
      attendanceStatus = 'ON_LEAVE';
      absentHoursNum = '0.00';
      normalHoursNum = '0.00';
      overtimeHoursNum = '0.00';
      workedHoursNum = '0.00';
      totalWorkedMinutes = 0;
      isOvertime = false;
      overtimeMinutes = 0;
      overtimeType = null;
    }
  } else {
    // Normal Working Day or Unscheduled Day
    if (!hasActualAttendance) {
      // Check if existing record was manual entry (e.g. marked present/leave without explicit punch)
      if (
        existingDailyRecord?.attendanceSource === 'MANUAL' &&
        existingDailyRecord.attendanceStatus &&
        existingDailyRecord.attendanceStatus !== 'ABSENT'
      ) {
        attendanceStatus = existingDailyRecord.attendanceStatus;
        normalHoursNum = existingDailyRecord.normalHours || existingDailyRecord.workedHours || '0.00';
        absentHoursNum = '0.00';
      } else if (isMissingSchedule) {
        // Flagged missing schedule for HR review rather than penalizing employee with absent deduction
        attendanceStatus = 'NOT_SCHEDULED';
        absentHoursNum = '0.00';
        normalHoursNum = '0.00';
      } else {
        // Scheduled working day with truly NO punches, NO uploaded data, and NO approved leave
        attendanceStatus = 'ABSENT';
        absentHoursNum = scheduledHoursNum;
        normalHoursNum = '0.00';
      }
    } else if (hasIncompletePunches && totalWorkedMinutes === 0) {
      attendanceStatus = 'MISSING_PUNCH';
    } else {
      // Employee has actual attendance! RECALCULATE against the NEW shift schedule:

      // Calculate Late Coming against newly assigned shift start time + grace minutes
      if (actualInM !== null && actualInM > scheduledInM + shiftGraceMinutes) {
        lateMinutes = actualInM - scheduledInM;
        isLate = true;
      }

      // Calculate Early Departure against newly assigned shift end time
      let effectiveActualOutM = actualOutM ?? scheduledOutM;
      if (isOvernight && effectiveActualOutM < (actualInM ?? 0)) {
        effectiveActualOutM += 24 * 60;
      }
      let effectiveScheduledOutM = scheduledOutM;
      if (isOvernight && effectiveScheduledOutM < scheduledInM) {
        effectiveScheduledOutM += 24 * 60;
      }

      if (actualOutM !== null && effectiveActualOutM < effectiveScheduledOutM - 5) {
        earlyDepartureMinutes = effectiveScheduledOutM - effectiveActualOutM;
      }

      const classified = classifyWorkedMinutesStatus({
        totalWorkedMinutes,
        isLate,
        isOvertimeEligible,
        thresholds: halfDayConfig,
      });

      attendanceStatus = classified.attendanceStatus;
      isHalfDay = classified.isHalfDay;
      isLate = classified.isLate;
      absentHoursNum = classified.absentHoursNum;
      shortHoursNum = classified.shortHoursNum;
      overtimeMinutes = classified.overtimeMinutes;
      isOvertime = classified.isOvertime;
      overtimeType = classified.isOvertime ? 'NORMAL_DAY' : null;
      overtimeHoursNum = classified.overtimeHoursNum;
      normalHoursNum = classified.normalHoursNum;
    }
  }

  // 9. Save Daily Attendance Ledger
  const effectiveRemarks = isRegularized
    ? `Regularized: ${regularizationReason}`
    : (leaveNoticeText || (isMissingSchedule ? weeklyOffRes.explanation : null));

  const resolvedSource = isRegularized
    ? 'MANUAL'
    : (existingDailyRecord?.attendanceSource === 'MANUAL'
        ? 'MANUAL'
        : (relevantPunches[0]?.punchSource || existingDailyRecord?.attendanceSource || 'AUTO'));

  const savedRecord = await saveDailyRecord({
    employeeId,
    companyId,
    locationId,
    departmentId,
    sectionId,
    shiftId: assignedShiftId,
    rosterId: roster?.id || null,
    attendanceDate: attendanceDateStr,
    firstPunchIn: formatTime(relevantPunches[0]?.punchTime) || formatTime(existingDailyRecord?.firstPunchIn) || null,
    lastPunchOut: formatTime(relevantPunches[relevantPunches.length - 1]?.punchTime) || formatTime(existingDailyRecord?.lastPunchOut) || null,
    scheduledIn: formatTime(shiftStartStr),
    scheduledOut: formatTime(shiftEndStr),
    actualIn: formatTime(actualInStr),
    actualOut: formatTime(actualOutStr),
    actualWorkMinutes: totalWorkedMinutes,
    breakMinutes: shiftBreakMinutes,
    lateMinutes,
    earlyDepartureMinutes,
    overtimeMinutes,
    scheduledHours: scheduledHoursNum,
    workedHours: workedHoursNum,
    normalHours: normalHoursNum,
    overtimeHours: overtimeHoursNum,
    shortHours: shortHoursNum,
    absentHours: absentHoursNum,
    attendanceStatus,
    attendanceSource: resolvedSource,
    weeklyOffSource,
    isLeave: isLeave || isApprovedLeave,
    leaveTypeCode: approvedLeaveTypeCode,
    isLate,
    isHalfDay,
    isOvertime,
    isRegularized,
    regularizationStatus: isRegularized ? 'APPROVED' : 'NONE',
    regularizationReason,
    regularizedBy: approvedRegularization?.approvedBy || null,
    remarks: effectiveRemarks,
    processedByUserId,
  });

  // 10. Record Overtime Ledger if applicable (only for overtime eligible employees)
  if (isOvertime && overtimeMinutes > 0 && isOvertimeEligible) {
    const existingOt = await db
      .select()
      .from(attendanceOvertimeRecords)
      .where(
        and(
          eq(attendanceOvertimeRecords.employeeId, employeeId),
          eq(attendanceOvertimeRecords.overtimeDate, attendanceDateStr)
        )
      );

    if (existingOt.length === 0) {
      await db.insert(attendanceOvertimeRecords).values({
        companyId,
        employeeId,
        dailyAttendanceId: savedRecord.dailyAttendanceId,
        overtimeDate: attendanceDateStr,
        overtimeType: overtimeType || 'NORMAL_DAY',
        eligibleMinutes: overtimeMinutes,
        eligibleHours: overtimeHoursNum,
        requestedHours: overtimeHoursNum,
        approvedHours: overtimeHoursNum,
        status: 'CALCULATED',
      });
    }
  }

  return savedRecord;
}

/**
 * Upserts Daily Attendance Record
 */
async function saveDailyRecord(data: {
  employeeId: string;
  companyId: string;
  locationId: string;
  departmentId: string | null;
  sectionId: string | null;
  shiftId?: string | null;
  rosterId?: string | null;
  attendanceDate: string;
  firstPunchIn?: Date | string | null;
  lastPunchOut?: Date | string | null;
  scheduledIn: string | null;
  scheduledOut: string | null;
  actualIn: string | null;
  actualOut: string | null;
  actualWorkMinutes: number;
  breakMinutes: number;
  lateMinutes: number;
  earlyDepartureMinutes: number;
  overtimeMinutes: number;
  scheduledHours: string;
  workedHours: string;
  normalHours: string;
  overtimeHours: string;
  shortHours: string;
  absentHours: string;
  attendanceStatus: string;
  attendanceSource: string;
  weeklyOffSource?: string | null;
  isLeave: boolean;
  leaveTypeCode?: string | null;
  isLate: boolean;
  isHalfDay: boolean;
  isOvertime: boolean;
  isRegularized: boolean;
  regularizationStatus?: string;
  regularizationReason?: string | null;
  regularizedBy?: string | null;
  remarks?: string | null;
  processedByUserId?: string;
}): Promise<CalculationResult> {
  const existing = await db
    .select()
    .from(dailyAttendance)
    .where(
      and(
        eq(dailyAttendance.employeeId, data.employeeId),
        eq(dailyAttendance.attendanceDate, data.attendanceDate)
      )
    );

  let recordId: string;

  if (existing.length > 0) {
    const existingRow = existing[0];
    recordId = existingRow.id;

    // Strict Guard: Never overwrite actual in/out or wipe out worked hours when actuals or manual entries already exist
    const hasExistingActuals = existingRow.actualIn !== null || existingRow.attendanceSource === 'MANUAL';

    const finalActualIn = (data.actualIn !== null && data.actualIn !== undefined)
      ? formatTime(data.actualIn)
      : formatTime(existingRow.actualIn);

    const finalActualOut = (data.actualOut !== null && data.actualOut !== undefined)
      ? formatTime(data.actualOut)
      : formatTime(existingRow.actualOut);

    const finalFirstPunchIn = formatTime(data.firstPunchIn || existingRow.firstPunchIn);
    const finalLastPunchOut = formatTime(data.lastPunchOut || existingRow.lastPunchOut);

    const finalWorkMinutes = data.actualWorkMinutes > 0
      ? data.actualWorkMinutes
      : (hasExistingActuals ? (existingRow.actualWorkMinutes || 0) : data.actualWorkMinutes);

    const finalWorkedHours = (data.workedHours && Number(data.workedHours) > 0)
      ? data.workedHours
      : (hasExistingActuals ? (existingRow.workedHours || '0.00') : data.workedHours);

    let finalStatus = data.attendanceStatus;
    // Strict Guard: If actual clock-in or positive worked hours exist, NEVER reset status to ABSENT!
    if ((finalActualIn !== null || Number(finalWorkedHours) > 0) && finalStatus === 'ABSENT') {
      finalStatus = (existingRow.attendanceStatus && existingRow.attendanceStatus !== 'ABSENT')
        ? existingRow.attendanceStatus
        : (data.isLate ? 'LATE' : 'PRESENT');
    }

    const finalSource = existingRow.attendanceSource === 'MANUAL'
      ? 'MANUAL'
      : (data.attendanceSource || existingRow.attendanceSource || 'AUTO');

    await db
      .update(dailyAttendance)
      .set({
        locationId: data.locationId,
        departmentId: data.departmentId,
        sectionId: data.sectionId,
        shiftId: data.shiftId || null,
        rosterId: data.rosterId || null,
        firstPunchIn: formatTime(finalFirstPunchIn) as any,
        lastPunchOut: formatTime(finalLastPunchOut) as any,
        scheduledIn: formatTime(data.scheduledIn),
        scheduledOut: formatTime(data.scheduledOut),
        actualIn: formatTime(finalActualIn),
        actualOut: formatTime(finalActualOut),
        actualWorkMinutes: finalWorkMinutes,
        breakMinutes: data.breakMinutes,
        lateMinutes: data.lateMinutes,
        earlyDepartureMinutes: data.earlyDepartureMinutes,
        overtimeMinutes: data.overtimeMinutes,
        scheduledHours: data.scheduledHours,
        workedHours: finalWorkedHours,
        normalHours: data.normalHours,
        overtimeHours: data.overtimeHours,
        shortHours: data.shortHours,
        absentHours:
          finalActualIn && finalStatus !== 'HALF_DAY' && finalStatus !== 'ABSENT'
            ? '0.00'
            : data.absentHours,
        attendanceStatus: finalStatus,
        attendanceSource: finalSource,
        weeklyOffSource: data.weeklyOffSource || 'NONE',
        isLeave: data.isLeave,
        leaveTypeCode: data.isLeave ? (data.leaveTypeCode ?? existingRow.leaveTypeCode ?? null) : null,
        isLate: data.isLate,
        isHalfDay: data.isHalfDay,
        isOvertime: data.isOvertime,
        isRegularized: data.isRegularized || existingRow.isRegularized,
        regularizationStatus: data.regularizationStatus || existingRow.regularizationStatus || 'NONE',
        regularizationReason: data.regularizationReason || existingRow.regularizationReason || null,
        regularizedBy: data.regularizedBy || existingRow.regularizedBy || null,
        remarks: data.remarks || existingRow.remarks || null,
        processedAt: sql`NOW()`,
        processedBy: data.processedByUserId || null,
        updatedAt: sql`NOW()`,
      })
      .where(eq(dailyAttendance.id, recordId));
  } else {
    const [inserted] = await db
      .insert(dailyAttendance)
      .values({
        employeeId: data.employeeId,
        companyId: data.companyId,
        locationId: data.locationId,
        departmentId: data.departmentId,
        sectionId: data.sectionId,
        shiftId: data.shiftId || null,
        rosterId: data.rosterId || null,
        attendanceDate: data.attendanceDate,
        firstPunchIn: formatTime(data.firstPunchIn),
        lastPunchOut: formatTime(data.lastPunchOut),
        scheduledIn: formatTime(data.scheduledIn),
        scheduledOut: formatTime(data.scheduledOut),
        actualIn: formatTime(data.actualIn),
        actualOut: formatTime(data.actualOut),
        actualWorkMinutes: data.actualWorkMinutes,
        breakMinutes: data.breakMinutes,
        lateMinutes: data.lateMinutes,
        earlyDepartureMinutes: data.earlyDepartureMinutes,
        overtimeMinutes: data.overtimeMinutes,
        scheduledHours: data.scheduledHours,
        workedHours: data.workedHours,
        normalHours: data.normalHours,
        overtimeHours: data.overtimeHours,
        shortHours: data.shortHours,
        absentHours: data.absentHours,
        attendanceStatus: data.attendanceStatus,
        attendanceSource: data.attendanceSource,
        weeklyOffSource: data.weeklyOffSource || 'NONE',
        isLeave: data.isLeave,
        leaveTypeCode: data.isLeave ? (data.leaveTypeCode || null) : null,
        isLate: data.isLate,
        isHalfDay: data.isHalfDay,
        isOvertime: data.isOvertime,
        isRegularized: data.isRegularized,
        regularizationStatus: data.regularizationStatus || 'NONE',
        regularizationReason: data.regularizationReason || null,
        regularizedBy: data.regularizedBy || null,
        remarks: data.remarks || null,
        processedAt: new Date(),
        processedBy: data.processedByUserId || null,
      })
      .returning();
    recordId = inserted.id;
  }

  return {
    dailyAttendanceId: recordId,
    employeeId: data.employeeId,
    attendanceDate: data.attendanceDate,
    attendanceStatus: data.attendanceStatus,
    weeklyOffSource: data.weeklyOffSource || 'NONE',
    scheduledIn: data.scheduledIn,
    scheduledOut: data.scheduledOut,
    actualIn: data.actualIn,
    actualOut: data.actualOut,
    workedMinutes: data.actualWorkMinutes,
    workedHours: parseFloat(data.workedHours),
    normalHours: parseFloat(data.normalHours),
    overtimeMinutes: data.overtimeMinutes,
    overtimeHours: parseFloat(data.overtimeHours),
    lateMinutes: data.lateMinutes,
    earlyDepartureMinutes: data.earlyDepartureMinutes,
    shortHours: parseFloat(data.shortHours),
    isLate: data.isLate,
    isHalfDay: data.isHalfDay,
    isOvertime: data.isOvertime,
    isLeave: data.isLeave,
    overtimeType: data.isOvertime ? 'NORMAL_DAY' : null,
    remarks: data.remarks || null,
  };
}

/**
 * Batch Attendance Processor
 * Processes date range for location/department/company and logs audit batch
 */
export async function runBatchAttendanceProcessing(params: {
  companyId: string;
  dateFrom: string;
  dateTo: string;
  locationId?: string;
  departmentId?: string;
  processedByUserId?: string;
}) {
  const { companyId, dateFrom, dateTo, locationId, departmentId, processedByUserId } = params;

  // Find eligible active employees
  const whereConditions = [
    eq(employees.companyId, companyId),
    eq(employees.status, 'ACTIVE'),
  ];

  if (locationId) {
    whereConditions.push(eq(employees.locationId, locationId));
  }
  if (departmentId) {
    whereConditions.push(eq(employees.departmentId, departmentId));
  }

  const employeeList = await db
    .select({ id: employees.id })
    .from(employees)
    .where(and(...whereConditions));

  // Generate date array
  const dates: string[] = [];
  const cur = new Date(dateFrom);
  const end = new Date(dateTo);
  while (cur <= end) {
    dates.push(cur.toISOString().split('T')[0]);
    cur.setDate(cur.getDate() + 1);
  }

  const lockByDateCache = new Map<string, boolean>();
  const unlockedDates: string[] = [];
  let skippedLockedDates = 0;

  for (const d of dates) {
    const monthKey = d.slice(0, 7);
    let isLocked = lockByDateCache.get(monthKey);
    if (isLocked === undefined) {
      const check = await isAttendanceDateLocked(companyId, d);
      isLocked = check.isLocked;
      lockByDateCache.set(monthKey, isLocked);
    }
    if (isLocked) {
      skippedLockedDates++;
    } else {
      unlockedDates.push(d);
    }
  }

  let totalProcessed = 0;
  let totalPresent = 0;
  let totalAbsent = 0;
  let totalLate = 0;
  let totalOtHours = 0;

  for (const emp of employeeList) {
    for (const d of unlockedDates) {
      try {
        const res = await processEmployeeDailyAttendance(emp.id, d, processedByUserId);
        totalProcessed++;
        if (res.attendanceStatus === 'PRESENT') totalPresent++;
        else if (res.attendanceStatus === 'ABSENT') totalAbsent++;
        else if (res.attendanceStatus === 'LATE') totalLate++;
        totalOtHours += res.overtimeHours;
      } catch (err) {
        console.error(`Error processing attendance for ${emp.id} on ${d}:`, err);
      }
    }
  }

  // Create Batch Record
  const batchNumber = `BATCH-${new Date().getFullYear()}-${Date.now().toString().slice(-6)}`;
  const [batch] = await db
    .insert(attendanceProcessingBatches)
    .values({
      companyId,
      batchNumber,
      dateFrom,
      dateTo,
      locationId: locationId || null,
      departmentId: departmentId || null,
      employeesProcessed: totalProcessed,
      totalPresent,
      totalAbsent,
      totalLate,
      totalOvertimeHours: totalOtHours.toFixed(2),
      status: 'COMPLETED',
      processedBy: processedByUserId || null,
    })
    .returning();

  return {
    batch,
    totalProcessed,
    totalPresent,
    totalAbsent,
    totalLate,
    totalOvertimeHours: totalOtHours,
  };
}
