export interface ZkPunchRecord {
  enrollNumber: string; // The badge number / user ID in device (e.g. "C-10100" or "10100")
  punchTime: string;    // ISO 8601 string or YYYY-MM-DD HH:mm:ss
  verifyMode: number;   // 1=Fingerprint, 2=PIN/Password, 3=Card, 4=Face, 15=Facial recognition
  inOutMode: number;    // 0=CheckIn, 1=CheckOut, 2=BreakOut, 3=BreakIn, 4=OT In, 5=OT Out, 255=Auto/Default
  workCode?: number;
  deviceSerialNumber?: string;
  deviceIp?: string;
  rawPayload?: any;
}

export interface ZkDeviceInfo {
  serialNumber?: string;
  deviceName?: string;
  firmwareVersion?: string;
  deviceTime?: string;
  platform?: string;
  userCount?: number;
  fingerCount?: number;
  faceCount?: number;
  recordCount?: number;
}

export interface ZkConnectionOptions {
  ip: string;
  port?: number;
  commKey?: number | string;
  timeoutMs?: number;
}
