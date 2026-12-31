import { and, eq, lte, or, sql } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import { attendanceDevices, siteConnectors } from '../../db/schema.ts';
import { DeviceSyncService } from './deviceSyncService.ts';

let schedulerTimer: NodeJS.Timeout | null = null;
let isJobRunning = false;

export class DeviceSchedulerService {
  /**
   * Initializes periodic background synchronization (default 30 minutes)
   */
  public static start(intervalMinutes: number = 30) {
    if (schedulerTimer) {
      clearInterval(schedulerTimer);
    }

    const intervalMs = intervalMinutes * 60 * 1000;
    console.log(`[DeviceScheduler] Starting automated biometric sync worker (interval: ${intervalMinutes} minutes)...`);

    // Initial check after 15 seconds
    setTimeout(() => {
      this.runSyncCycle().catch((err) => {
        console.warn('[DeviceScheduler] Initial sync cycle warning (non-fatal):', err.message);
      });
    }, 15000);

    // Periodic interval
    schedulerTimer = setInterval(() => {
      this.runSyncCycle().catch((err) => {
        console.warn('[DeviceScheduler] Cycle warning (non-fatal):', err.message);
      });
    }, intervalMs);
  }

  /**
   * Executes one full synchronization pass with DIRECT_TCP guards and timeout protection
   */
  public static async runSyncCycle() {
    if (isJobRunning) {
      console.log('[DeviceScheduler] Sync cycle already in progress, skipping overlapping tick.');
      return;
    }

    isJobRunning = true;
    try {
      // 1. Mark stale Site Connectors as OFFLINE (no heartbeat for > 60 minutes)
      try {
        const staleThreshold = new Date(Date.now() - 60 * 60 * 1000);
        await db
          .update(siteConnectors)
          .set({ status: 'OFFLINE' })
          .where(
            and(
              eq(siteConnectors.status, 'ONLINE'),
              lte(siteConnectors.lastHeartbeatAt, staleThreshold)
            )
          );
      } catch (staleErr: any) {
        console.warn('[DeviceScheduler] Notice checking stale connectors:', staleErr.message);
      }

      // 2. Fetch active devices
      let candidateDevices: any[] = [];
      try {
        candidateDevices = await db
          .select()
          .from(attendanceDevices)
          .where(
            and(
              eq(attendanceDevices.status, 'ACTIVE'),
              or(
                eq(attendanceDevices.isActive, true),
                eq(attendanceDevices.isActive, sql`TRUE`)
              )
            )
          );
      } catch (fetchErr: any) {
        // Fallback query if isActive column has legacy values
        try {
          candidateDevices = await db
            .select()
            .from(attendanceDevices)
            .where(eq(attendanceDevices.status, 'ACTIVE'));
        } catch (innerFetchErr: any) {
          console.warn('[DeviceScheduler] Failed to query candidate devices:', innerFetchErr.message);
          return;
        }
      }

      // 3. Process candidate devices with strict DIRECT_TCP polling guards
      for (const dev of candidateDevices) {
        // Guard 1: Verify device is explicitly active
        if (dev.isActive === false) {
          continue;
        }

        // Guard 2: If device is assigned to an edge site connector agent, skip inbound direct TCP.
        // It reports via outbound connector push (CONNECTOR_ASSIGNED) rather than inbound WAN polling.
        const isConnectorAssigned =
          dev.connectionType === 'SITE_CONNECTOR' ||
          dev.transport === 'CONNECTOR_ASSIGNED' ||
          Boolean(dev.siteConnectorId);

        if (isConnectorAssigned) {
          // Device is serviced by edge connector; skip direct TCP handshake
          continue;
        }

        // Guard 3: Device must explicitly use DIRECT_TCP transport
        const isDirectTcp =
          dev.connectionType === 'DIRECT_TCP' &&
          (dev.transport === 'DIRECT_TCP' || !dev.transport);

        if (!isDirectTcp) {
          continue;
        }

        // Guard 4: Must have a valid configured IP
        const cleanIp = dev.deviceIp ? String(dev.deviceIp).trim() : null;
        if (!cleanIp) {
          continue;
        }

        // Guard 5: Safe execution with 5-second socket timeout guard
        const cycleStartTime = new Date();
        try {
          console.log(`[DeviceScheduler] Polling DIRECT_TCP device ${dev.deviceName} (${cleanIp}:${dev.port || 4370})...`);

          const pollPromise = DeviceSyncService.pollDirectDevice(dev.id, { timeoutMs: 5000 });
          const timeoutPromise = new Promise((_, reject) => {
            const timer = setTimeout(() => {
              reject(new Error(`DIRECT_TCP poll timed out after 5000ms for ${dev.deviceName} (${cleanIp})`));
            }, 5500);
            // Allow process to exit cleanly if needed
            if (typeof (timer as any).unref === 'function') (timer as any).unref();
          });

          await Promise.race([pollPromise, timeoutPromise]);
          console.log(`[DeviceScheduler] Successfully synced device ${dev.deviceName}`);
        } catch (pollErr: any) {
          const errDetail = pollErr?.cause?.message || pollErr?.message || 'Polling failed';
          console.warn(`[DeviceScheduler] Direct poll unreachable for ${dev.deviceName} (${cleanIp}): ${errDetail}`);

          // Ensure error audit log is saved with AUTO_SCHEDULE type without throwing
          await DeviceSyncService.recordSyncLog({
            companyId: dev.companyId,
            deviceId: dev.id,
            syncType: 'AUTO_SCHEDULE',
            startTime: cycleStartTime,
            endTime: new Date(),
            status: 'FAILED',
            recordsFetched: 0,
            recordsInserted: 0,
            duplicatesSkipped: 0,
            unmatchedCount: 0,
            errorMessage: errDetail,
            detailsJson: {
              deviceIp: cleanIp,
              port: dev.port || 4370,
              transport: dev.transport || 'DIRECT_TCP',
              reason: 'Unreachable WAN/NAT or socket timeout',
            },
          });
        }
      }
    } catch (cycleErr: any) {
      console.warn('[DeviceScheduler] Uncaught error in sync cycle (handled):', cycleErr.message);
    } finally {
      isJobRunning = false;
    }
  }

  public static stop() {
    if (schedulerTimer) {
      clearInterval(schedulerTimer);
      schedulerTimer = null;
      console.log('[DeviceScheduler] Biometric sync worker stopped.');
    }
  }
}
