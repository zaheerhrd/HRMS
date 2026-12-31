import { and, desc, eq, gte, ilike, inArray, isNull, lte, ne, or, sql } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  attendanceDevices,
  attendancePunches,
  deviceSyncLogs,
  deviceUnmatchedPunches,
  employees,
  locations,
  siteConnectors,
} from '../../db/schema.ts';
import { processEmployeeDailyAttendance } from '../attendanceEngine.ts';
import { isAttendanceDateLocked } from './integratedPeriodClosingService.ts';
import { ZkTcpClient } from '../zkteco/zkTcpClient.ts';
import { type ZkPunchRecord } from '../zkteco/zkTypes.ts';

export interface IngestBatchOptions {
  companyId: string;
  deviceId?: string | null;
  connectorId?: string | null;
  syncType: 'AUTO_SCHEDULE' | 'MANUAL_POLL' | 'CONNECTOR_PUSH' | 'ADMS_PUSH' | 'V2011_SYNC' | 'SIMULATION';
  punches: ZkPunchRecord[];
  ipAddress?: string;
}

export class DeviceSyncService {
  /**
   * Helper to normalize enroll number and resolve employee in HRMS
   */
  public static async resolveEmployee(enrollNumber: string, targetCompanyId?: string | null): Promise<{ id: string; companyId: string; employeeId: string; fullName: string } | null> {
    if (!enrollNumber) return null;
    const rawBadge = String(enrollNumber).trim();
    if (!rawBadge) return null;

    // 1. If targetCompanyId is specified, search within that company first
    if (targetCompanyId) {
      const scopedEmployee = await db.query.employees.findFirst({
        where: (employees, { and: dAnd, or: dOr, eq: dEq, sql: dSql }) => dAnd(
          dEq(employees.companyId, targetCompanyId),
          dOr(
            dEq(employees.employeeId, rawBadge),
            dEq(employees.employeeId, `C-${rawBadge}`),
            dEq(employees.employeeId, `CW-${rawBadge}`),
            dEq(employees.employeeId, `G-${rawBadge}`),
            dEq(employees.employeeId, `N-${rawBadge}`),
            dEq(employees.employeeId, `L-${rawBadge}`),
            dEq(employees.employeeId, `NEX-${rawBadge}`),
            dEq(employees.employeeId, `GPI-${rawBadge}`),
            dEq(employees.employeeId, `EMP-${rawBadge}`),
            dSql`regexp_replace(${employees.employeeId}, '^[^0-9]+', '') = ${rawBadge}`,
            dSql`trim(leading '0' from regexp_replace(${employees.employeeId}, '^[^0-9]+', '')) = ${rawBadge.replace(/^0+/, '') || rawBadge}`
          )
        ),
        columns: {
          id: true,
          companyId: true,
          employeeId: true,
          fullName: true,
        },
      });

      if (scopedEmployee && scopedEmployee.companyId) {
        return scopedEmployee;
      }
    }

    // 2. Global search across all companies
    const employee = await db.query.employees.findFirst({
      where: (employees, { or: dOr, eq: dEq, sql: dSql }) => dOr(
        dEq(employees.employeeId, rawBadge),
        dEq(employees.employeeId, `C-${rawBadge}`),
        dEq(employees.employeeId, `CW-${rawBadge}`),
        dEq(employees.employeeId, `G-${rawBadge}`),
        dEq(employees.employeeId, `N-${rawBadge}`),
        dEq(employees.employeeId, `L-${rawBadge}`),
        dEq(employees.employeeId, `NEX-${rawBadge}`),
        dEq(employees.employeeId, `GPI-${rawBadge}`),
        dEq(employees.employeeId, `C${rawBadge}`),
        dEq(employees.employeeId, `G${rawBadge}`),
        dEq(employees.employeeId, `N${rawBadge}`),
        dEq(employees.employeeId, `EMP-${rawBadge}`),
        dSql`regexp_replace(${employees.employeeId}, '^[^0-9]+', '') = ${rawBadge}`,
        dSql`trim(leading '0' from regexp_replace(${employees.employeeId}, '^[^0-9]+', '')) = ${rawBadge.replace(/^0+/, '') || rawBadge}`
      ),
      columns: {
        id: true,
        companyId: true,
        employeeId: true,
        fullName: true,
      },
    });

    if (employee && employee.companyId) {
      return {
        id: employee.id,
        companyId: employee.companyId,
        employeeId: employee.employeeId,
        fullName: employee.fullName,
      };
    }

    return null;
  }

  /**
   * Ingests a batch of biometric punches, handles deduplication, quarantines unmatched,
   * writes to attendance_punches, and triggers attendance processing engine.
   */
  public static async ingestBatch(opts: IngestBatchOptions): Promise<{
    batchLogId: string;
    recordsFetched: number;
    recordsInserted: number;
    duplicatesSkipped: number;
    unmatchedCount: number;
    affectedEmployeesCount: number;
  }> {
    const startTime = new Date();
    const { companyId, deviceId, connectorId, syncType, punches, ipAddress } = opts;
    const isUuid = (val: any) => typeof val === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(val.trim());

    let cleanDeviceId: string | null = (deviceId && isUuid(deviceId)) ? deviceId.trim() : null;
    let resolvedCompanyId = companyId;
    const cleanConnectorId = (connectorId && isUuid(connectorId)) ? connectorId.trim() : null;

    // If deviceId was passed as an IP address, device_code, or serial_number instead of UUID:
    if (!cleanDeviceId && deviceId && typeof deviceId === 'string' && deviceId.trim()) {
      const candidate = deviceId.trim();
      try {
        const [foundDev] = await db
          .select({ id: attendanceDevices.id, companyId: attendanceDevices.companyId })
          .from(attendanceDevices)
          .where(
            or(
              eq(attendanceDevices.deviceIp, candidate),
              eq(attendanceDevices.deviceCode, candidate),
              eq(attendanceDevices.serialNumber, candidate)
            )
          )
          .limit(1);

        if (foundDev) {
          cleanDeviceId = foundDev.id;
          if (!resolvedCompanyId && foundDev.companyId) {
            resolvedCompanyId = foundDev.companyId;
          }
        }
      } catch (devLookupErr: any) {
        console.warn('[DeviceSyncService] IP/code lookup warning:', devLookupErr?.message);
      }
    }

    // Fallback: If still unresolved and ipAddress is provided, look up by IP address
    if (!cleanDeviceId && ipAddress) {
      try {
        const [foundDev] = await db
          .select({ id: attendanceDevices.id, companyId: attendanceDevices.companyId })
          .from(attendanceDevices)
          .where(eq(attendanceDevices.deviceIp, ipAddress))
          .limit(1);

        if (foundDev) {
          cleanDeviceId = foundDev.id;
          if (!resolvedCompanyId && foundDev.companyId) {
            resolvedCompanyId = foundDev.companyId;
          }
        }
      } catch (ipErr: any) {
        console.warn('[DeviceSyncService] IP lookup warning:', ipErr?.message);
      }
    }

    let recordsInserted = 0;
    let duplicatesSkipped = 0;
    let unmatchedCount = 0;
    const affectedPairs = new Map<string, { employeeId: string; dateStr: string; companyId: string }>();
    const seenInBatchKeys = new Set<string>();

    // Pre-cache employees across ALL companies for high-performance in-memory lookups
    const activeEmployees = await db
      .select({
        id: employees.id,
        companyId: employees.companyId,
        employeeId: employees.employeeId,
        fullName: employees.fullName,
      })
      .from(employees);

    const empMapByExactCode = new Map<string, typeof activeEmployees[0]>();
    const companyEmpByDigits = new Map<string, Map<string, typeof activeEmployees[0]>>();
    const companyEmpByStripped = new Map<string, Map<string, typeof activeEmployees[0]>>();
    const globalEmpByDigits = new Map<string, typeof activeEmployees[0]>();
    const globalEmpByStripped = new Map<string, typeof activeEmployees[0]>();

    for (const emp of activeEmployees) {
      const code = emp.employeeId.toLowerCase().trim();
      empMapByExactCode.set(code, emp);

      const cId = emp.companyId;
      if (!companyEmpByDigits.has(cId)) companyEmpByDigits.set(cId, new Map());
      if (!companyEmpByStripped.has(cId)) companyEmpByStripped.set(cId, new Map());

      const stripped = emp.employeeId.replace(/^[^0-9]+/, '').trim();
      if (stripped) {
        const withoutZeros = stripped.replace(/^0+/, '');
        companyEmpByStripped.get(cId)!.set(stripped, emp);
        if (withoutZeros) companyEmpByStripped.get(cId)!.set(withoutZeros, emp);
        if (!globalEmpByStripped.has(stripped)) globalEmpByStripped.set(stripped, emp);
        if (withoutZeros && !globalEmpByStripped.has(withoutZeros)) globalEmpByStripped.set(withoutZeros, emp);
      }

      const digits = emp.employeeId.replace(/\D/g, '');
      if (digits) {
        const withoutZeros = digits.replace(/^0+/, '');
        companyEmpByDigits.get(cId)!.set(digits, emp);
        if (withoutZeros) companyEmpByDigits.get(cId)!.set(withoutZeros, emp);
        if (!globalEmpByDigits.has(digits)) globalEmpByDigits.set(digits, emp);
        if (withoutZeros && !globalEmpByDigits.has(withoutZeros)) globalEmpByDigits.set(withoutZeros, emp);
      }
    }

    for (const rawPunch of punches as any[]) {
      // Support raw_employee_ref, enrollNumber, and rawEmployeeRef
      const rawBadge = String(rawPunch.raw_employee_ref || rawPunch.enrollNumber || rawPunch.rawEmployeeRef || '').trim();
      if (!rawBadge) continue;

      const punchTimeVal = rawPunch.punch_time || rawPunch.punchTime;
      const punchDateObj = new Date(punchTimeVal);
      if (isNaN(punchDateObj.getTime())) continue;

      const dateStr = punchDateObj.toISOString().split('T')[0];

      // In-memory fast resolution prioritizing connector/device company
      const lowerBadge = rawBadge.toLowerCase();
      const strippedBadge = rawBadge.replace(/^[^0-9]+/, '');
      const digitsBadge = rawBadge.replace(/\D/g, '');
      const unpaddedBadge = rawBadge.replace(/^0+/, '') || rawBadge;

      let matchedEmp: { id: string; companyId: string; employeeId: string; fullName: string; } | null | undefined = null;

      // 1. Direct code or prefixed match (e.g. C-10098, CW-1021, G-30026, N-2011)
      matchedEmp = empMapByExactCode.get(lowerBadge) ||
                   empMapByExactCode.get(`c-${lowerBadge}`) ||
                   empMapByExactCode.get(`cw-${lowerBadge}`) ||
                   empMapByExactCode.get(`g-${lowerBadge}`) ||
                   empMapByExactCode.get(`n-${lowerBadge}`) ||
                   empMapByExactCode.get(`l-${lowerBadge}`) ||
                   empMapByExactCode.get(`nex-${lowerBadge}`) ||
                   empMapByExactCode.get(`gpi-${lowerBadge}`) ||
                   empMapByExactCode.get(`emp-${lowerBadge}`);

      // 2. Company-scoped match if resolvedCompanyId is known
      if (!matchedEmp && resolvedCompanyId) {
        const compDigits = companyEmpByDigits.get(resolvedCompanyId);
        const compStripped = companyEmpByStripped.get(resolvedCompanyId);
        matchedEmp = compDigits?.get(digitsBadge) ||
                     compDigits?.get(unpaddedBadge) ||
                     compStripped?.get(strippedBadge) ||
                     compStripped?.get(unpaddedBadge);
      }

      // 3. Global numeric / stripped match across all companies
      if (!matchedEmp) {
        matchedEmp = globalEmpByDigits.get(digitsBadge) ||
                     globalEmpByDigits.get(unpaddedBadge) ||
                     globalEmpByStripped.get(strippedBadge) ||
                     globalEmpByStripped.get(unpaddedBadge);
      }

      // 4. Fallback DB lookup prioritizing resolvedCompanyId
      if (!matchedEmp) {
        matchedEmp = await DeviceSyncService.resolveEmployee(rawBadge, resolvedCompanyId);
      }

      // Determine punch type
      // Support punch_type or inOutMode: 0=CheckIn, 1=CheckOut, 2=BreakOut, 3=BreakIn, 4=OT In, 5=OT Out
      const rawType = rawPunch.punch_type || rawPunch.punchType;
      const punchType = rawType
        ? String(rawType).toUpperCase()
        : (rawPunch.inOutMode === 1 ? 'CHECK_OUT' : 'CHECK_IN');

      if (!matchedEmp) {
        // Quarantine into device_unmatched_punches
        unmatchedCount++;
        await db.insert(deviceUnmatchedPunches).values({
          id: crypto.randomUUID(),
          companyId: companyId || null,
          deviceId: cleanDeviceId,
          rawEmployeeRef: rawBadge,
          punchTime: punchDateObj,
          punchType: punchType === 'CHECK_OUT' ? 'CHECK_OUT' : 'CHECK_IN',
          punchSource: 'BIOMETRIC',
          status: 'PENDING',
          createdAt: new Date(),
        });
        continue;
      }

      // Mutual exclusion check: If period is locked
      const lockCheck = await isAttendanceDateLocked(matchedEmp.companyId, dateStr);
      if (lockCheck.isLocked) {
        // Skip locked period punch insertion to protect closed payroll records
        duplicatesSkipped++;
        continue;
      }

      // In-batch deduplication: avoid inserting duplicate punches from the same payload
      const inBatchKey = `${matchedEmp.id}_${Math.floor(punchDateObj.getTime() / 60000)}`;
      if (seenInBatchKeys.has(inBatchKey)) {
        duplicatesSkipped++;
        continue;
      }

      // Deduplication check: punch within +/- 60 seconds for same employee
      let isDuplicate = false;
      try {
        const minWindow = new Date(punchDateObj.getTime() - 60 * 1000);
        const maxWindow = new Date(punchDateObj.getTime() + 60 * 1000);

        const [existingPunch] = await db
          .select({ id: attendancePunches.id })
          .from(attendancePunches)
          .where(
            and(
              eq(attendancePunches.employeeId, matchedEmp.id),
              gte(attendancePunches.punchTime, minWindow),
              lte(attendancePunches.punchTime, maxWindow)
            )
          )
          .limit(1);

        if (existingPunch) {
          isDuplicate = true;
        }
      } catch (dedupErr: any) {
        console.warn('[DeviceSyncService] Deduplication query warning (non-fatal):', dedupErr?.message || dedupErr);
      }

      if (isDuplicate) {
        duplicatesSkipped++;
        continue;
      }

      const insertedRows = await db.insert(attendancePunches).values({
        id: crypto.randomUUID(),
        companyId: matchedEmp.companyId, // Set to matched employee company (routes to Nextic, CPI, GPI)
        employeeId: matchedEmp.id,
        deviceId: cleanDeviceId,
        punchTime: punchDateObj,
        punchDate: dateStr,
        punchType,
        punchSource: 'BIOMETRIC',
        deviceEmployeeReference: rawBadge,
        ipAddress: rawPunch.deviceIp || rawPunch.ipAddress || ipAddress || null,
        rawReference: JSON.stringify({
          verifyMode: rawPunch.verifyMode,
          inOutMode: rawPunch.inOutMode,
          workCode: rawPunch.workCode,
          deviceSerialNumber: rawPunch.deviceSerialNumber,
          raw_employee_ref: rawBadge,
          punch_type: punchType,
        }),
        createdAt: new Date(),
      }).onConflictDoNothing().returning({ id: attendancePunches.id });

      if (!insertedRows || insertedRows.length === 0) {
        duplicatesSkipped++;
        continue;
      }

      seenInBatchKeys.add(inBatchKey);

      recordsInserted++;
      const pairKey = `${matchedEmp.id}_${dateStr}`;
      affectedPairs.set(pairKey, {
        employeeId: matchedEmp.id,
        dateStr,
        companyId: matchedEmp.companyId,
      });
    }

    // Trigger instant daily attendance calculation for affected employee-date pairs
    for (const [, pair] of affectedPairs) {
      try {
        await processEmployeeDailyAttendance(pair.employeeId, pair.dateStr);
      } catch (err) {
        console.error(`[DeviceSyncService] Error calculating daily attendance for ${pair.employeeId} on ${pair.dateStr}:`, err);
      }
    }

    // Update device stats if cleanDeviceId provided
    if (cleanDeviceId) {
      await db
        .update(attendanceDevices)
        .set({
          lastSyncAt: new Date(),
          lastSuccessSyncAt: new Date(),
          healthStatus: 'HEALTHY',
          status: 'ACTIVE',
          totalPunchesSynced: sql`${attendanceDevices.totalPunchesSynced} + ${recordsInserted}`,
          lastErrorMessage: null,
        })
        .where(eq(attendanceDevices.id, cleanDeviceId));
    }

    // Update site connector heartbeat if cleanConnectorId provided
    if (cleanConnectorId) {
      await db
        .update(siteConnectors)
        .set({
          lastHeartbeatAt: new Date(),
          status: 'ONLINE',
          bufferCount: 0,
        })
        .where(eq(siteConnectors.id, cleanConnectorId));
    }

    // Record audit sync log safely via recordSyncLog inside try/catch so logging failures NEVER fail punch ingestion
    let batchLogId: string | null = null;
    try {
      batchLogId = await DeviceSyncService.recordSyncLog({
        companyId: resolvedCompanyId,
        deviceId: cleanDeviceId,
        connectorId: cleanConnectorId,
        syncType,
        startTime,
        endTime: new Date(),
        status: unmatchedCount > 0 && recordsInserted === 0 ? 'PARTIAL' : 'SUCCESS',
        recordsFetched: punches.length,
        recordsInserted,
        duplicatesSkipped,
        unmatchedCount,
        detailsJson: {
          affectedEmployees: affectedPairs.size,
          deviceIp: ipAddress,
        },
      });
    } catch (logErr: any) {
      console.warn('[DeviceSyncService] device_sync_logs insertion warning (bypassed safely):', logErr?.message || logErr);
    }

    return {
      batchLogId: batchLogId || crypto.randomUUID(),
      totalReceived: punches.length,
      insertedCount: recordsInserted,
      skippedCount: duplicatesSkipped,
      recordsFetched: punches.length,
      recordsInserted,
      duplicatesSkipped,
      unmatchedCount,
      affectedEmployeesCount: affectedPairs.size,
    };
  }

  /**
   * Safely records an audit entry into device_sync_logs without throwing or crashing the scheduler/caller.
   * Handles Date casting, string conversion for errors, and foreign-key violation fallbacks.
   */
  public static async recordSyncLog(params: {
    companyId?: string | null;
    deviceId?: string | null;
    connectorId?: string | null;
    syncType?: string;
    startTime?: Date | string | number | null;
    endTime?: Date | string | number | null;
    status?: 'SUCCESS' | 'PARTIAL' | 'FAILED' | string;
    recordsFetched?: number;
    recordsInserted?: number;
    duplicatesSkipped?: number;
    unmatchedCount?: number;
    errorMessage?: any;
    detailsJson?: any;
  }): Promise<string | null> {
    try {
      // 1. Safe Date casting to concrete Date objects
      const parseDate = (d: any): Date => {
        if (!d) return new Date();
        const dateObj = d instanceof Date ? d : new Date(d);
        return isNaN(dateObj.getTime()) ? new Date() : dateObj;
      };

      const safeStartTime = parseDate(params.startTime);
      const safeEndTime = params.endTime ? parseDate(params.endTime) : new Date();

      // 2. Safe error message conversion without truncation crashes
      let safeErrorMessage: string | null = null;
      if (params.errorMessage) {
        if (typeof params.errorMessage === 'string') {
          safeErrorMessage = params.errorMessage;
        } else if (params.errorMessage instanceof Error) {
          safeErrorMessage = (params.errorMessage as any).cause?.message ||
                             params.errorMessage.message ||
                             String(params.errorMessage);
        } else {
          try {
            safeErrorMessage = JSON.stringify(params.errorMessage);
          } catch {
            safeErrorMessage = String(params.errorMessage);
          }
        }
      }

      // 3. Safe details JSON
      let safeDetailsJson: string | null = null;
      if (params.detailsJson) {
        safeDetailsJson = typeof params.detailsJson === 'string'
          ? params.detailsJson
          : JSON.stringify(params.detailsJson);
      }

      // 4. FK sanitization and UUID verification
      const isUuid = (val: any) => typeof val === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(val.trim());
      let cleanCompanyId = (params.companyId && isUuid(params.companyId))
        ? params.companyId.trim()
        : null;
      let cleanDeviceId = (params.deviceId && isUuid(params.deviceId))
        ? params.deviceId.trim()
        : null;
      const cleanConnectorId = (params.connectorId && isUuid(params.connectorId))
        ? params.connectorId.trim()
        : null;

      // If deviceId was passed as an IP address instead of UUID, look up in attendanceDevices
      if (!cleanDeviceId && params.deviceId && typeof params.deviceId === 'string' && params.deviceId.trim()) {
        const candidateIp = params.deviceId.trim();
        try {
          const [foundDev] = await db
            .select({ id: attendanceDevices.id, companyId: attendanceDevices.companyId })
            .from(attendanceDevices)
            .where(
              or(
                eq(attendanceDevices.deviceIp, candidateIp),
                eq(attendanceDevices.deviceCode, candidateIp),
                eq(attendanceDevices.serialNumber, candidateIp)
              )
            )
            .limit(1);

          if (foundDev) {
            cleanDeviceId = foundDev.id;
            if (!cleanCompanyId && foundDev.companyId && isUuid(foundDev.companyId)) {
              cleanCompanyId = foundDev.companyId;
            }
          }
        } catch (lookupErr: any) {
          console.warn('[DeviceSyncService.recordSyncLog] Device lookup warning:', lookupErr?.message);
        }
      }

      const logId = crypto.randomUUID();

      try {
        const [inserted] = await db
          .insert(deviceSyncLogs)
          .values({
            id: logId,
            companyId: cleanCompanyId,
            deviceId: cleanDeviceId,
            connectorId: cleanConnectorId,
            syncType: params.syncType || 'AUTO_SCHEDULE',
            startTime: safeStartTime,
            endTime: safeEndTime,
            status: params.status || 'SUCCESS',
            recordsFetched: Number(params.recordsFetched) || 0,
            recordsInserted: Number(params.recordsInserted) || 0,
            duplicatesSkipped: Number(params.duplicatesSkipped) || 0,
            unmatchedCount: Number(params.unmatchedCount) || 0,
            errorMessage: safeErrorMessage,
            detailsJson: safeDetailsJson,
            createdAt: new Date(),
          })
          .returning();
        return inserted?.id || logId;
      } catch (fkErr: any) {
        // If foreign key constraint failed (e.g. invalid or deleted mock company_id/device_id),
        // gracefully fall back to storing unlinked audit log so error trail is preserved without throwing.
        console.warn('[DeviceSyncService] FK constraint notice when logging sync pass, persisting unlinked audit record:', fkErr.message);
        try {
          const [fallbackLog] = await db
            .insert(deviceSyncLogs)
            .values({
              id: logId,
              companyId: null,
              deviceId: null,
              connectorId: null,
              syncType: params.syncType || 'AUTO_SCHEDULE',
              startTime: safeStartTime,
              endTime: safeEndTime,
              status: params.status || 'FAILED',
              recordsFetched: Number(params.recordsFetched) || 0,
              recordsInserted: Number(params.recordsInserted) || 0,
              duplicatesSkipped: Number(params.duplicatesSkipped) || 0,
              unmatchedCount: Number(params.unmatchedCount) || 0,
              errorMessage: `[Unlinked Log - Target Dev: ${cleanDeviceId || 'none'}] ${safeErrorMessage || ''}`.trim(),
              detailsJson: safeDetailsJson,
              createdAt: new Date(),
            })
            .returning();
          return fallbackLog?.id || logId;
        } catch (innerErr: any) {
          console.warn('[DeviceSyncService] Failed to record sync log in fallback attempt:', innerErr.message);
          return null;
        }
      }
    } catch (globalErr: any) {
      console.warn('[DeviceSyncService] Error recording sync log:', globalErr.message);
      return null;
    }
  }

  /**
   * Direct poll for network-accessible devices over TCP port 4370
   * Enforces 5-second timeout guard and resilient error logging.
   */
  public static async pollDirectDevice(deviceId: string, options?: { timeoutMs?: number }): Promise<any> {
    const [device] = await db
      .select()
      .from(attendanceDevices)
      .where(eq(attendanceDevices.id, deviceId));

    if (!device) {
      throw new Error('Device not found');
    }

    if (!device.deviceIp) {
      throw new Error(`Device ${device.deviceName} has no configured IP address.`);
    }

    const timeoutMs = options?.timeoutMs || 5000;
    const startTime = new Date();

    const client = new ZkTcpClient({
      ip: device.deviceIp,
      port: device.port || 4370,
      commKey: device.commPassword || 0,
      timeoutMs,
    });

    try {
      await client.connect();
      const logs = await client.readAttendanceLogs();
      await client.disconnect();

      const result = await this.ingestBatch({
        companyId: device.companyId,
        deviceId: device.id,
        syncType: 'MANUAL_POLL',
        punches: logs,
        ipAddress: device.deviceIp,
      });

      return {
        success: true,
        device: device.deviceName,
        ...result,
      };
    } catch (err: any) {
      const errMsg = (err as any).cause?.message || err?.message || 'Direct socket communication failed';
      
      // Mark device error state in database safely
      try {
        await db
          .update(attendanceDevices)
          .set({
            healthStatus: 'ERROR',
            lastErrorMessage: errMsg,
          })
          .where(eq(attendanceDevices.id, deviceId));
      } catch (devUpdateErr: any) {
        console.warn(`[DeviceSyncService] Could not update device health status:`, devUpdateErr.message);
      }

      // Safely record failed audit log via recordSyncLog without throwing
      await this.recordSyncLog({
        companyId: device.companyId,
        deviceId: device.id,
        syncType: 'MANUAL_POLL',
        startTime,
        endTime: new Date(),
        status: 'FAILED',
        recordsFetched: 0,
        recordsInserted: 0,
        duplicatesSkipped: 0,
        unmatchedCount: 0,
        errorMessage: errMsg,
        detailsJson: {
          deviceIp: device.deviceIp,
          port: device.port || 4370,
          timeoutMs,
          errorCode: (err as any).code,
        },
      });

      throw err;
    }
  }

  /**
   * Resolves a quarantined unmatched punch to a real employee
   */
  public static async resolveUnmatched(
    unmatchedId: string,
    targetEmployeeId: string,
    resolvedByUserId?: string,
    note?: string
  ): Promise<any> {
    const [unmatched] = await db
      .select()
      .from(deviceUnmatchedPunches)
      .where(eq(deviceUnmatchedPunches.id, unmatchedId));

    if (!unmatched) {
      throw new Error('Unmatched punch record not found');
    }

    const [emp] = await db
      .select()
      .from(employees)
      .where(eq(employees.id, targetEmployeeId));

    if (!emp) {
      throw new Error('Target employee not found');
    }

    const punchTime = unmatched.punchTime ? new Date(unmatched.punchTime) : new Date();
    const punchDateStr = punchTime.toISOString().split('T')[0];

    // Insert into attendance_punches
    const [punch] = await db
      .insert(attendancePunches)
      .values({
        companyId: emp.companyId,
        employeeId: emp.id,
        deviceId: unmatched.deviceId,
        punchTime: punchTime,
        punchDate: punchDateStr,
        punchType: (unmatched.punchType as any) || 'CHECK_IN',
        punchSource: 'BIOMETRIC',
        deviceEmployeeReference: unmatched.rawEmployeeRef,
        verifiedBy: resolvedByUserId || null,
        rawReference: JSON.stringify({
          resolvedFromUnmatchedId: unmatched.id,
          note: note || 'Resolved by HR administrator',
        }),
        createdAt: new Date(),
      })
      .returning();

    // Mark unmatched record as RESOLVED
    await db
      .update(deviceUnmatchedPunches)
      .set({
        status: 'RESOLVED',
        resolvedEmployeeId: emp.id,
        resolvedAt: new Date(),
        resolvedBy: resolvedByUserId || null,
        resolutionNote: note || `Mapped to ${emp.employeeId} (${emp.fullName})`,
      })
      .where(eq(deviceUnmatchedPunches.id, unmatchedId));

    // Trigger daily attendance calculation
    await processEmployeeDailyAttendance(emp.id, punchDateStr, resolvedByUserId);

    return punch;
  }
}
