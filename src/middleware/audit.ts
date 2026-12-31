import { randomUUID } from 'crypto';
import { db } from '../db/index.ts';
import { auditLogs } from '../db/schema.ts';

export interface AuditParams {
  userId?: string;
  action:
    | 'CREATE'
    | 'UPDATE'
    | 'DELETE'
    | 'ACTIVATE'
    | 'DEACTIVATE'
    | 'LOGIN'
    | 'PERMISSION_CHANGE'
    | 'ASSIGN'
    | 'TRANSFER'
    | 'RETURN'
    | 'INCIDENT_REPORT'
    | (string & {});
  module: string;
  tableName: string;
  recordId: string;
  previousState?: any;
  newState?: any;
  ipAddress?: string;
  userAgent?: string;
}

export async function logAudit(params: AuditParams) {
  try {
    await db.insert(auditLogs).values({
      id: randomUUID(),
      userId: params.userId || null,
      action: params.action,
      module: params.module,
      tableName: params.tableName,
      recordId: params.recordId,
      previousState: params.previousState ? JSON.parse(JSON.stringify(params.previousState)) : null,
      newState: params.newState ? JSON.parse(JSON.stringify(params.newState)) : null,
      ipAddress: params.ipAddress || null,
      userAgent: params.userAgent || null,
      performedAt: new Date(),
    });
  } catch (error) {
    console.error('Failed to write audit log:', error);
  }
}
