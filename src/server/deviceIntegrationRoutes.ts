import { Router } from 'express';
import crypto from 'crypto';
import { and, desc, eq, ilike, inArray, isNull, lte, ne, or, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  attendanceDevices,
  attendancePunches,
  companies,
  deviceSyncLogs,
  deviceUnmatchedPunches,
  employees,
  locations,
  siteConnectors,
} from '../db/schema.ts';
import { type AuthRequest } from '../middleware/auth.ts';
import { DeviceSyncService } from './services/deviceSyncService.ts';
import { ZkTcpClient } from './zkteco/zkTcpClient.ts';
import { V2011Adapter } from './zkteco/v2011Adapter.ts';
import { normalizeDateStr } from './bulkImport/validationEngine.ts';

export const deviceIntegrationRouter = Router();

// ==========================================
// 1. BIOMETRIC DEVICES MANAGEMENT
// ==========================================

// List all devices
deviceIntegrationRouter.get('/devices', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string | undefined;

    const list = await db
      .select({
        id: attendanceDevices.id,
        companyId: attendanceDevices.companyId,
        locationId: attendanceDevices.locationId,
        deviceCode: attendanceDevices.deviceCode,
        deviceName: attendanceDevices.deviceName,
        deviceIp: attendanceDevices.deviceIp,
        port: attendanceDevices.port,
        deviceType: attendanceDevices.deviceType,
        model: attendanceDevices.model,
        serialNumber: attendanceDevices.serialNumber,
        commPassword: attendanceDevices.commPassword,
        connectionType: attendanceDevices.connectionType,
        siteConnectorId: attendanceDevices.siteConnectorId,
        syncIntervalMinutes: attendanceDevices.syncIntervalMinutes,
        firmwareVersion: attendanceDevices.firmwareVersion,
        deviceLocationNote: attendanceDevices.deviceLocationNote,
        healthStatus: attendanceDevices.healthStatus,
        lastErrorMessage: attendanceDevices.lastErrorMessage,
        lastSuccessSyncAt: attendanceDevices.lastSuccessSyncAt,
        totalPunchesSynced: attendanceDevices.totalPunchesSynced,
        status: attendanceDevices.status,
        lastSyncAt: attendanceDevices.lastSyncAt,
        createdAt: attendanceDevices.createdAt,
        locationName: locations.locationName,
        connectorName: siteConnectors.connectorName,
      })
      .from(attendanceDevices)
      .leftJoin(locations, eq(attendanceDevices.locationId, locations.id))
      .leftJoin(siteConnectors, eq(attendanceDevices.siteConnectorId, siteConnectors.id))
      .where(companyId ? eq(attendanceDevices.companyId, companyId) : sql`TRUE`)
      .orderBy(desc(attendanceDevices.createdAt));

    res.json(list);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Create new device
deviceIntegrationRouter.post('/devices', async (req: AuthRequest, res) => {
  try {
    const {
      companyId,
      locationId,
      deviceCode,
      deviceName,
      deviceIp,
      port = 4370,
      model = 'CL4000A',
      serialNumber,
      commPassword = '0',
      connectionType = 'SITE_CONNECTOR',
      siteConnectorId,
      syncIntervalMinutes = 30,
      deviceLocationNote,
    } = req.body;

    if (!companyId || !locationId || !deviceCode || !deviceName) {
      return res.status(400).json({ error: 'Missing required device fields (company, location, code, name).' });
    }

    const newDeviceId = crypto.randomUUID();
    const [device] = await db
      .insert(attendanceDevices)
      .values({
        id: newDeviceId,
        companyId,
        locationId,
        deviceCode: deviceCode.trim().toUpperCase(),
        deviceName: deviceName.trim(),
        deviceIp: deviceIp ? deviceIp.trim() : null,
        port: Number(port) || 4370,
        model,
        serialNumber: serialNumber ? serialNumber.trim() : null,
        commPassword: String(commPassword || '0'),
        connectionType,
        transport: req.body.transport || (connectionType === 'SITE_CONNECTOR' ? 'CONNECTOR_ASSIGNED' : 'DIRECT_TCP'),
        isActive: req.body.isActive !== undefined ? Boolean(req.body.isActive) : true,
        siteConnectorId: siteConnectorId || null,
        syncIntervalMinutes: Number(syncIntervalMinutes) || 30,
        deviceLocationNote: deviceLocationNote || null,
        status: 'ACTIVE',
        healthStatus: 'HEALTHY',
        totalPunchesSynced: 0,
        createdAt: new Date(),
      })
      .returning();

    res.status(201).json(device);
  } catch (err: any) {
    const errorDetail = (err as any).cause?.message || (err as any).detail || err.message;
    res.status(500).json({ error: errorDetail });
  }
});

// Update device
deviceIntegrationRouter.put('/devices/:id', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const {
      deviceName,
      deviceCode,
      locationId,
      deviceIp,
      port,
      model,
      serialNumber,
      commPassword,
      connectionType,
      transport,
      isActive,
      siteConnectorId,
      syncIntervalMinutes,
      deviceLocationNote,
      status,
    } = req.body;

    const [updated] = await db
      .update(attendanceDevices)
      .set({
        deviceName,
        deviceCode: deviceCode ? deviceCode.trim().toUpperCase() : undefined,
        locationId,
        deviceIp: deviceIp !== undefined ? (deviceIp ? deviceIp.trim() : null) : undefined,
        port: port ? Number(port) : undefined,
        model,
        serialNumber: serialNumber !== undefined ? (serialNumber ? serialNumber.trim() : null) : undefined,
        commPassword: commPassword !== undefined ? String(commPassword) : undefined,
        connectionType,
        transport: transport !== undefined ? transport : undefined,
        isActive: isActive !== undefined ? Boolean(isActive) : undefined,
        siteConnectorId: siteConnectorId !== undefined ? (siteConnectorId || null) : undefined,
        syncIntervalMinutes: syncIntervalMinutes ? Number(syncIntervalMinutes) : undefined,
        deviceLocationNote,
        status,
      })
      .where(eq(attendanceDevices.id, id))
      .returning();

    if (!updated) {
      return res.status(404).json({ error: 'Device not found' });
    }

    res.json(updated);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Delete device
deviceIntegrationRouter.delete('/devices/:id', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    await db.delete(attendanceDevices).where(eq(attendanceDevices.id, id));
    res.json({ message: 'Device deleted successfully' });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Test device socket connection
deviceIntegrationRouter.post('/devices/:id/test-connection', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const [dev] = await db.select().from(attendanceDevices).where(eq(attendanceDevices.id, id));
    if (!dev) {
      return res.status(404).json({ error: 'Device not found' });
    }

    if (!dev.deviceIp) {
      return res.status(400).json({ error: 'Device does not have an IP address configured.' });
    }

    const client = new ZkTcpClient({
      ip: dev.deviceIp,
      port: dev.port || 4370,
      commKey: dev.commPassword || 0,
      timeoutMs: 6000,
    });

    const testRes = await client.testConnection();
    
    // Update health status
    await db
      .update(attendanceDevices)
      .set({
        healthStatus: testRes.success ? 'HEALTHY' : 'OFFLINE',
        lastErrorMessage: testRes.error || null,
        firmwareVersion: testRes.info?.firmwareVersion || dev.firmwareVersion,
      })
      .where(eq(attendanceDevices.id, id));

    res.json(testRes);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Trigger manual device sync
deviceIntegrationRouter.post('/devices/:id/sync', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const [dev] = await db.select().from(attendanceDevices).where(eq(attendanceDevices.id, id));
    if (!dev) {
      return res.status(404).json({ error: 'Device not found' });
    }

    if (dev.connectionType === 'DIRECT_TCP' && dev.deviceIp) {
      const syncResult = await DeviceSyncService.pollDirectDevice(id);
      return res.json(syncResult);
    }

    // For SITE_CONNECTOR or ADMS, acknowledge trigger and update timestamp
    await db
      .update(attendanceDevices)
      .set({ lastSyncAt: new Date(), healthStatus: 'HEALTHY' })
      .where(eq(attendanceDevices.id, id));

    res.json({
      success: true,
      message: `Sync signal sent to ${dev.deviceName}. Terminal operates via ${dev.connectionType}.`,
      lastSyncAt: new Date().toISOString(),
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ==========================================
// 2. SITE CONNECTORS (Location 3 & Remote Agents)
// ==========================================

// List site connectors
deviceIntegrationRouter.get('/connectors', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string | undefined;

    const list = await db
      .select({
        id: siteConnectors.id,
        companyId: siteConnectors.companyId,
        locationId: siteConnectors.locationId,
        connectorCode: siteConnectors.connectorCode,
        connectorName: siteConnectors.connectorName,
        apiKey: siteConnectors.apiKey,
        hostName: siteConnectors.hostName,
        ipAddress: siteConnectors.ipAddress,
        osInfo: siteConnectors.osInfo,
        version: siteConnectors.version,
        status: siteConnectors.status,
        lastHeartbeatAt: siteConnectors.lastHeartbeatAt,
        syncIntervalMinutes: siteConnectors.syncIntervalMinutes,
        bufferCount: siteConnectors.bufferCount,
        isActive: siteConnectors.isActive,
        createdAt: siteConnectors.createdAt,
        updatedAt: siteConnectors.updatedAt,
        locationName: locations.locationName,
      })
      .from(siteConnectors)
      .leftJoin(locations, eq(siteConnectors.locationId, locations.id))
      .where(companyId ? eq(siteConnectors.companyId, companyId) : sql`TRUE`)
      .orderBy(desc(siteConnectors.createdAt));

    // Attach device count to each connector
    const enriched = await Promise.all(
      list.map(async (c) => {
        const [devCount] = await db
          .select({ count: sql<number>`count(*)` })
          .from(attendanceDevices)
          .where(eq(attendanceDevices.siteConnectorId, c.id));
        return {
          ...c,
          assignedDevicesCount: Number(devCount?.count || 0),
        };
      })
    );

    res.json(enriched);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Create site connector with generated API token
deviceIntegrationRouter.post('/connectors', async (req: AuthRequest, res) => {
  try {
    const {
      companyId,
      locationId,
      connectorCode,
      connectorName,
      syncIntervalMinutes = 30,
    } = req.body;

    if (!companyId || !connectorCode || !connectorName) {
      return res.status(400).json({ error: 'Missing required connector fields.' });
    }

    const cleanCode = connectorCode.trim().toUpperCase();

    // Check if connector code already exists for this company
    const [existing] = await db
      .select({ id: siteConnectors.id, connectorCode: siteConnectors.connectorCode })
      .from(siteConnectors)
      .where(and(eq(siteConnectors.companyId, companyId), eq(siteConnectors.connectorCode, cleanCode)));

    if (existing) {
      return res.status(400).json({
        error: `A Site Connector with code "${cleanCode}" already exists. Please choose a different code.`,
      });
    }

    // Verify locationId if provided
    let cleanLocationId: string | null = null;
    if (locationId && typeof locationId === 'string' && locationId.trim() !== '') {
      const [locExists] = await db
        .select({ id: locations.id })
        .from(locations)
        .where(eq(locations.id, locationId.trim()));
      if (locExists) {
        cleanLocationId = locExists.id;
      }
    }

    const connectorId = crypto.randomUUID();
    const generatedApiKey = `zk_sec_${crypto.randomBytes(24).toString('hex')}`;

    const [connector] = await db
      .insert(siteConnectors)
      .values({
        id: connectorId,
        companyId,
        locationId: cleanLocationId,
        connectorCode: cleanCode,
        connectorName: connectorName.trim(),
        apiKey: generatedApiKey,
        syncIntervalMinutes: Number(syncIntervalMinutes) || 30,
        status: 'STANDBY',
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      .returning();

    res.status(201).json(connector);
  } catch (err: any) {
    console.error('Error creating connector:', err);
    const pgMsg = (err as any).cause?.message || (err as any).detail || err.message;
    if (pgMsg?.includes('duplicate key') || pgMsg?.includes('unique constraint') || pgMsg?.includes('connector_code')) {
      return res.status(400).json({
        error: `A Site Connector with code "${req.body.connectorCode}" already exists. Please choose a unique code.`,
      });
    }
    res.status(500).json({ error: pgMsg || 'Failed to create connector' });
  }
});

// Regenerate connector API token
deviceIntegrationRouter.post('/connectors/:id/regenerate-key', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const newApiKey = `zk_sec_${crypto.randomBytes(24).toString('hex')}`;

    const [updated] = await db
      .update(siteConnectors)
      .set({
        apiKey: newApiKey,
        updatedAt: new Date(),
      })
      .where(eq(siteConnectors.id, id))
      .returning();

    if (!updated) {
      return res.status(404).json({ error: 'Connector not found' });
    }

    res.json({ apiKey: newApiKey });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Delete connector
deviceIntegrationRouter.delete('/connectors/:id', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    await db.delete(siteConnectors).where(eq(siteConnectors.id, id));
    res.json({ message: 'Connector removed successfully' });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Connector Heartbeat Endpoint (Called every 5 mins by local PC agent)
deviceIntegrationRouter.post('/connectors/heartbeat', async (req, res) => {
  try {
    const rawHeader = req.headers['x-connector-key'] || req.headers['x-api-key'] || req.headers['authorization'] || req.headers['api-key'];
    let apiKey = typeof rawHeader === 'string' ? rawHeader.replace(/^Bearer\s+/i, '').trim() : '';
    if (!apiKey && req.body && req.body.apiKey) {
      apiKey = String(req.body.apiKey).trim();
    }

    if (!apiKey) {
      return res.status(401).json({ error: 'Unauthorized: Missing connector API key header (x-connector-key, x-api-key, or Bearer token).' });
    }

    const [connector] = await db
      .select()
      .from(siteConnectors)
      .where(eq(siteConnectors.apiKey, apiKey));

    if (!connector) {
      return res.status(401).json({ error: 'Unauthorized: Invalid connector API key.' });
    }

    const { hostName, osInfo, version, bufferCount = 0 } = req.body;

    await db
      .update(siteConnectors)
      .set({
        hostName: hostName || connector.hostName,
        osInfo: osInfo || connector.osInfo,
        version: version || connector.version,
        bufferCount: Number(bufferCount) || 0,
        status: 'ONLINE',
        lastHeartbeatAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(siteConnectors.id, connector.id));

    // Fetch assigned devices for this connector to provide configuration back to the agent
    const assignedDevices = await db
      .select({
        id: attendanceDevices.id,
        deviceCode: attendanceDevices.deviceCode,
        deviceName: attendanceDevices.deviceName,
        deviceIp: attendanceDevices.deviceIp,
        port: attendanceDevices.port,
        model: attendanceDevices.model,
        commPassword: attendanceDevices.commPassword,
        connectionType: attendanceDevices.connectionType,
      })
      .from(attendanceDevices)
      .where(
        and(
          eq(attendanceDevices.siteConnectorId, connector.id),
          eq(attendanceDevices.status, 'ACTIVE')
        )
      );

    res.json({
      status: 'OK',
      serverTime: new Date().toISOString(),
      syncIntervalMinutes: connector.syncIntervalMinutes,
      devices: assignedDevices,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ==========================================
// 3. SECURE BATCH PUNCH INGESTION ENDPOINT
// ==========================================
// Called by Site Connector agent, V2011 synchronizer, or manual uploader
deviceIntegrationRouter.post('/devices/sync-batch', async (req: AuthRequest, res) => {
  try {
    // 1. Correct authentication header compatibility
    const rawHeader = req.headers['x-connector-key'] || req.headers['x-api-key'] || req.headers['authorization'] || req.headers['api-key'];
    let authKey = typeof rawHeader === 'string' ? rawHeader.replace(/^Bearer\s+/i, '').trim() : '';
    if (!authKey && req.body && req.body.apiKey) {
      authKey = String(req.body.apiKey).trim();
    }

    let resolvedCompanyId: string | null = req.body?.companyId || null;
    let resolvedConnectorId: string | null = null;
    let authenticatedConnector: any = null;

    if (authKey) {
      const [connector] = await db
        .select()
        .from(siteConnectors)
        .where(eq(siteConnectors.apiKey, authKey));

      if (!connector) {
        return res.status(401).json({ error: 'Unauthorized: Invalid connector API key.' });
      }

      authenticatedConnector = connector;
      resolvedConnectorId = connector.id;
      if (!resolvedCompanyId) {
        resolvedCompanyId = connector.companyId;
      }
    }

    // Authenticated active web user session fallback
    if (!resolvedCompanyId && req.dbUser) {
      resolvedCompanyId = (req.query.companyId as string) || req.body?.companyId || null;
    }

    // Allow resolution by companyCode (e.g. CPI, GPI, NEX) if provided
    if (!resolvedCompanyId && req.body?.companyCode) {
      const [comp] = await db
        .select({ id: companies.id })
        .from(companies)
        .where(eq(companies.companyCode, String(req.body.companyCode).trim().toUpperCase()))
        .limit(1);
      if (comp) {
        resolvedCompanyId = comp.id;
      }
    }

    // 2. Strict Authentication Requirement: Remove unauthenticated fallback
    if (!resolvedConnectorId && !req.dbUser) {
      return res.status(401).json({
        error: 'Unauthorized: Missing or invalid authentication credentials. A valid connector API key (via x-connector-key, x-api-key, or Bearer header) is required.'
      });
    }

    if (!resolvedCompanyId) {
      return res.status(400).json({ error: 'Unable to resolve target company for batch ingestion.' });
    }

    const { deviceId, syncType = 'CONNECTOR_PUSH', punches = [], rawContent } = req.body;

    let recordsToIngest = punches;

    // If raw text content from V2011 export was submitted
    if (typeof rawContent === 'string' && rawContent.trim()) {
      recordsToIngest = V2011Adapter.parseTextExport(rawContent);
    }

    if (!Array.isArray(recordsToIngest) || recordsToIngest.length === 0) {
      return res.status(400).json({ error: 'No punch records provided in batch.' });
    }

    const clientIp = req.headers['x-forwarded-for'] || req.socket.remoteAddress;
    const clientIpStr = typeof clientIp === 'string' ? clientIp.split(',')[0].trim() : undefined;

    // Device IP or UUID resolution
    const isUuid = (val: any) => typeof val === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(val.trim());
    let resolvedDeviceId: string | null = (deviceId && isUuid(deviceId)) ? deviceId.trim() : null;

    // If deviceId was passed as an IP address, device_code, or serial_number instead of a UUID
    if (!resolvedDeviceId && deviceId && typeof deviceId === 'string' && deviceId.trim()) {
      const candidate = deviceId.trim();
      try {
        const [foundDevice] = await db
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

        if (foundDevice) {
          resolvedDeviceId = foundDevice.id;
          if (!resolvedCompanyId && foundDevice.companyId) {
            resolvedCompanyId = foundDevice.companyId;
          }
        }
      } catch (lookupErr: any) {
        console.warn('[sync-batch] Device IP/code lookup warning:', lookupErr.message);
      }
    }

    // Fallback: If still unresolved, look up by client IP or first punch device IP
    const targetIp = clientIpStr || (recordsToIngest[0] && recordsToIngest[0].deviceIp);
    if (!resolvedDeviceId && targetIp) {
      try {
        const [foundDevice] = await db
          .select({ id: attendanceDevices.id, companyId: attendanceDevices.companyId })
          .from(attendanceDevices)
          .where(eq(attendanceDevices.deviceIp, targetIp))
          .limit(1);

        if (foundDevice) {
          resolvedDeviceId = foundDevice.id;
          if (!resolvedCompanyId && foundDevice.companyId) {
            resolvedCompanyId = foundDevice.companyId;
          }
        }
      } catch (ipLookupErr: any) {
        console.warn('[sync-batch] Device client IP lookup warning:', ipLookupErr.message);
      }
    }

    const ingestResult = await DeviceSyncService.ingestBatch({
      companyId: resolvedCompanyId,
      deviceId: resolvedDeviceId || null,
      connectorId: resolvedConnectorId,
      syncType,
      punches: recordsToIngest,
      ipAddress: clientIpStr,
    });

    const totalReceived = recordsToIngest.length;
    const insertedCount = ingestResult.recordsInserted;
    const skippedCount = Math.max(0, totalReceived - insertedCount);

    res.json({
      ...ingestResult,
      success: true,
      totalReceived,
      insertedCount,
      skippedCount,
      message: `Batch processed: ${insertedCount} inserted, ${skippedCount} skipped, ${ingestResult.unmatchedCount} quarantined.`,
    });
  } catch (err: any) {
    console.error('[sync-batch error]', err);
    res.status(500).json({ error: err.message });
  }
});

// ==========================================
// 4. SYNC AUDIT LOGS & MONITORING
// ==========================================

deviceIntegrationRouter.get('/devices/sync-logs', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string | undefined;

    const logs = await db
      .select({
        id: deviceSyncLogs.id,
        companyId: deviceSyncLogs.companyId,
        deviceId: deviceSyncLogs.deviceId,
        connectorId: deviceSyncLogs.connectorId,
        syncType: deviceSyncLogs.syncType,
        startTime: deviceSyncLogs.startTime,
        endTime: deviceSyncLogs.endTime,
        status: deviceSyncLogs.status,
        recordsFetched: deviceSyncLogs.recordsFetched,
        recordsInserted: deviceSyncLogs.recordsInserted,
        duplicatesSkipped: deviceSyncLogs.duplicatesSkipped,
        unmatchedCount: deviceSyncLogs.unmatchedCount,
        errorMessage: deviceSyncLogs.errorMessage,
        detailsJson: deviceSyncLogs.detailsJson,
        createdAt: deviceSyncLogs.createdAt,
        deviceName: attendanceDevices.deviceName,
        connectorName: siteConnectors.connectorName,
      })
      .from(deviceSyncLogs)
      .leftJoin(attendanceDevices, eq(deviceSyncLogs.deviceId, attendanceDevices.id))
      .leftJoin(siteConnectors, eq(deviceSyncLogs.connectorId, siteConnectors.id))
      .where(companyId ? eq(deviceSyncLogs.companyId, companyId) : sql`TRUE`)
      .orderBy(desc(deviceSyncLogs.createdAt))
      .limit(100);

    res.json(logs);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ==========================================
// 5. UNMATCHED PUNCHES QUARANTINE
// ==========================================

deviceIntegrationRouter.get('/devices/unmatched', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string | undefined;
    const status = (req.query.status as string) || 'PENDING';

    const list = await db
      .select({
        id: deviceUnmatchedPunches.id,
        companyId: deviceUnmatchedPunches.companyId,
        deviceId: deviceUnmatchedPunches.deviceId,
        rawEmployeeRef: deviceUnmatchedPunches.rawEmployeeRef,
        punchTime: deviceUnmatchedPunches.punchTime,
        punchType: deviceUnmatchedPunches.punchType,
        punchSource: deviceUnmatchedPunches.punchSource,
        status: deviceUnmatchedPunches.status,
        resolvedEmployeeId: deviceUnmatchedPunches.resolvedEmployeeId,
        resolutionNote: deviceUnmatchedPunches.resolutionNote,
        resolvedAt: deviceUnmatchedPunches.resolvedAt,
        resolvedBy: deviceUnmatchedPunches.resolvedBy,
        createdAt: deviceUnmatchedPunches.createdAt,
        deviceName: attendanceDevices.deviceName,
        employeeName: employees.fullName,
        employeeCode: employees.employeeId,
      })
      .from(deviceUnmatchedPunches)
      .leftJoin(attendanceDevices, eq(deviceUnmatchedPunches.deviceId, attendanceDevices.id))
      .leftJoin(employees, eq(deviceUnmatchedPunches.resolvedEmployeeId, employees.id))
      .where(
        and(
          companyId ? eq(deviceUnmatchedPunches.companyId, companyId) : sql`TRUE`,
          status !== 'ALL' ? eq(deviceUnmatchedPunches.status, status) : sql`TRUE`
        )
      )
      .orderBy(desc(deviceUnmatchedPunches.createdAt))
      .limit(200);

    res.json(list);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Resolve unmatched punch
deviceIntegrationRouter.post('/devices/unmatched/:id/resolve', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const { targetEmployeeId, note } = req.body;

    if (!targetEmployeeId) {
      return res.status(400).json({ error: 'targetEmployeeId is required' });
    }

    const resolvedPunch = await DeviceSyncService.resolveUnmatched(
      id,
      targetEmployeeId,
      req.dbUser?.id,
      note
    );

    res.json({
      message: 'Unmatched punch resolved and assigned to employee successfully.',
      punch: resolvedPunch,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Ignore unmatched punch
deviceIntegrationRouter.post('/devices/unmatched/:id/ignore', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    await db
      .update(deviceUnmatchedPunches)
      .set({
        status: 'IGNORED',
        resolutionNote: req.body.note || 'Ignored by HR Administrator',
      })
      .where(eq(deviceUnmatchedPunches.id, id));

    res.json({ message: 'Record ignored.' });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ==========================================
// 6. TEST & VERIFICATION HARNESS (SIMULATE BIOMETRIC LOGS)
// ==========================================
deviceIntegrationRouter.post('/devices/simulate-punches', async (req: AuthRequest, res) => {
  try {
    const { deviceId, count = 5, attendanceDate, companyId } = req.body;

    let targetDevice: any = null;
    if (deviceId && typeof deviceId === 'string' && deviceId.trim() !== '') {
      const [dev] = await db.select().from(attendanceDevices).where(eq(attendanceDevices.id, deviceId.trim()));
      targetDevice = dev || null;
    }

    const resolvedCompanyId = companyId || targetDevice?.companyId;

    // Fetch active employees belonging to the company first
    let emps = await db
      .select({
        id: employees.id,
        employeeId: employees.employeeId,
        companyId: employees.companyId,
      })
      .from(employees)
      .where(
        and(
          eq(employees.status, 'ACTIVE'),
          resolvedCompanyId ? eq(employees.companyId, resolvedCompanyId) : sql`TRUE`
        )
      )
      .limit(Number(count) || 5);

    // Fall back to any active employees if none in the selected company
    if (emps.length === 0) {
      emps = await db
        .select({
          id: employees.id,
          employeeId: employees.employeeId,
          companyId: employees.companyId,
        })
        .from(employees)
        .where(eq(employees.status, 'ACTIVE'))
        .limit(Number(count) || 5);
    }

    if (emps.length === 0) {
      return res.status(400).json({ error: 'No active employees found to simulate punches.' });
    }

    const targetDateStr = (attendanceDate ? normalizeDateStr(attendanceDate) : '') || new Date().toISOString().split('T')[0];
    const simulatedPunches: any[] = [];

    // Simulate morning check-in and evening check-out punches
    for (const emp of emps) {
      // In Punch (around 08:30)
      const inTime = new Date(`${targetDateStr}T08:30:00`);
      inTime.setMinutes(inTime.getMinutes() + Math.floor(Math.random() * 20));
      simulatedPunches.push({
        enrollNumber: emp.employeeId,
        punchTime: inTime.toISOString(),
        verifyMode: targetDevice?.model === 'MB460/ID' ? 15 : 1, // Face or Fingerprint
        inOutMode: 0, // CheckIn
        deviceSerialNumber: targetDevice?.serialNumber || 'SIM-ZK-001',
      });

      // Out Punch (around 17:30)
      const outTime = new Date(`${targetDateStr}T17:30:00`);
      outTime.setMinutes(outTime.getMinutes() + Math.floor(Math.random() * 30));
      simulatedPunches.push({
        enrollNumber: emp.employeeId,
        punchTime: outTime.toISOString(),
        verifyMode: targetDevice?.model === 'MB460/ID' ? 15 : 1,
        inOutMode: 1, // CheckOut
        deviceSerialNumber: targetDevice?.serialNumber || 'SIM-ZK-001',
      });
    }

    // Add 1 unmatched test punch to demonstrate quarantine
    simulatedPunches.push({
      enrollNumber: 'GUEST-9999',
      punchTime: new Date(`${targetDateStr}T11:45:00`).toISOString(),
      verifyMode: 3, // RFID Card
      inOutMode: 0,
    });

    const result = await DeviceSyncService.ingestBatch({
      companyId: resolvedCompanyId || emps[0].companyId,
      deviceId: targetDevice?.id || null,
      syncType: 'SIMULATION',
      punches: simulatedPunches,
      ipAddress: '127.0.0.1 (Simulator)',
    });

    res.json({
      message: `Simulation completed with ${simulatedPunches.length} punches (${emps.length} employees + 1 unmatched guest test).`,
      ...result,
    });
  } catch (err: any) {
    console.error('[simulate-punches error]:', err);
    const detail = (err as any).cause?.message || (err as any).detail || err.message;
    res.status(500).json({ error: detail || 'Simulation failed' });
  }
});
