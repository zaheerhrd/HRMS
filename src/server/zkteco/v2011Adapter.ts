import { type ZkPunchRecord } from './zkTypes.ts';

/**
 * Adapter for parsing logs exported by ZKTeco Fingerprint Attendance System V2011 (4.8.0 Build 157)
 */
export class V2011Adapter {
  /**
   * Parses standard V2011 AttLog.dat or export text content.
   * Format usually: USERID \t CHECKTIME \t VERIFYCODE \t SENSORID \t WORKCODE \t RESERVED
   * Example: 10100 \t 2026-07-03 08:33:37 \t 1 \t 1 \t 0 \t 0
   */
  public static parseTextExport(fileContent: string, defaultDeviceIp?: string): ZkPunchRecord[] {
    const lines = fileContent.split(/\r?\n/);
    const records: ZkPunchRecord[] = [];

    for (let line of lines) {
      line = line.trim();
      if (!line || line.startsWith('#') || line.startsWith('USERID') || line.startsWith('Pin')) {
        continue; // skip empty lines and headers
      }

      // Supports tab-separated, comma-separated, or multi-space separated lines
      const parts = line.includes('\t') 
        ? line.split('\t').map(p => p.trim())
        : (line.includes(',') ? line.split(',').map(p => p.trim()) : line.split(/\s{2,}/).map(p => p.trim()));

      if (parts.length >= 2) {
        const enrollNumber = parts[0].replace(/"/g, '');
        const rawTime = parts[1].replace(/"/g, '');
        
        // Clean timestamp
        const parsedDate = new Date(rawTime.replace(' ', 'T'));
        if (isNaN(parsedDate.getTime())) {
          continue;
        }

        const verifyMode = parts.length > 2 && !isNaN(Number(parts[2])) ? Number(parts[2]) : 1;
        const inOutState = parts.length > 3 && !isNaN(Number(parts[3])) ? Number(parts[3]) : 0;
        const workCode = parts.length > 4 && !isNaN(Number(parts[4])) ? Number(parts[4]) : 0;

        records.push({
          enrollNumber,
          punchTime: parsedDate.toISOString(),
          verifyMode,
          inOutMode: inOutState,
          workCode,
          deviceIp: defaultDeviceIp,
          rawPayload: { rawLine: line },
        });
      }
    }

    return records;
  }

  /**
   * Parses JSON records exported by local V2011 synchronizer script
   */
  public static parseJsonPayload(payload: any[]): ZkPunchRecord[] {
    if (!Array.isArray(payload)) return [];
    const records: ZkPunchRecord[] = [];

    for (const item of payload) {
      const enrollNumber = String(item.userId || item.enrollNumber || item.badgenumber || item.pin || item.USERID || item.CHECKINOUT_USERID || '').trim();
      const rawTime = item.checkTime || item.punchTime || item.CHECKTIME || item.time;
      if (!enrollNumber || !rawTime) continue;

      const d = new Date(rawTime);
      if (isNaN(d.getTime())) continue;

      const verifyMode = Number(item.verifyCode || item.verifyMode || item.VERIFYCODE || 1);
      const inOutMode = Number(item.checkType === 'O' || item.checkType === '1' ? 1 : (item.inOutMode ?? 0));

      records.push({
        enrollNumber,
        punchTime: d.toISOString(),
        verifyMode,
        inOutMode,
        workCode: Number(item.workCode || 0),
        deviceSerialNumber: item.serialNumber || item.sn,
      });
    }

    return records;
  }
}
