import net from 'net';
import { type ZkConnectionOptions, type ZkDeviceInfo, type ZkPunchRecord } from './zkTypes.ts';

const CMD_CONNECT = 1000;
const CMD_DISCONNECT = 1001;
const CMD_ENABLEDEVICE = 1008;
const CMD_DISABLEDEVICE = 1007;
const CMD_GET_TIME = 201;
const CMD_GET_VERSION = 1100;
const CMD_GET_DEVICE_NAME = 11;
const CMD_READ_ATTLOG = 102;
const CMD_GET_ATTLOG_COUNT = 1003;
const CMD_ACK_OK = 2000;
const CMD_ACK_ERROR = 2001;
const CMD_ACK_DATA = 2002;
const CMD_PREPARE_DATA = 1500;
const CMD_DATA = 1501;

const MAGIC_NUMBER = 0x5050827d; // ZKTeco TCP packet header magic prefix

/**
 * Calculates 16-bit one's complement checksum for ZKTeco packet
 */
function createChecksum(buffer: Buffer): number {
  let chksum = 0;
  for (let i = 0; i < buffer.length; i += 2) {
    if (i === 2) continue; // Skip checksum position itself
    const word = i + 1 < buffer.length ? buffer.readUInt16LE(i) : buffer[i];
    chksum += word;
    while (chksum > 0xffff) {
      chksum = (chksum & 0xffff) + 1;
    }
  }
  return (~chksum) & 0xffff;
}

/**
 * Decodes 4-byte packed ZKTeco attendance timestamp to JavaScript Date
 */
function decodeZkTimestamp(val: number): Date {
  const second = val % 60;
  val = Math.floor(val / 60);
  const minute = val % 60;
  val = Math.floor(val / 60);
  const hour = val % 24;
  val = Math.floor(val / 24);
  const day = (val % 31) + 1;
  val = Math.floor(val / 31);
  const month = val % 12; // 0-indexed month
  val = Math.floor(val / 12);
  const year = 2000 + (val % 100);

  const d = new Date(year, month, day, hour, minute, second);
  return isNaN(d.getTime()) ? new Date() : d;
}

export class ZkTcpClient {
  private ip: string;
  private port: number;
  private commKey: number;
  private timeoutMs: number;
  private socket: net.Socket | null = null;
  private sessionId: number = 0;
  private replyId: number = 0;
  private isConnected: boolean = false;

  constructor(options: ZkConnectionOptions) {
    this.ip = options.ip;
    this.port = options.port || 4370;
    this.commKey = options.commKey ? Number(options.commKey) : 0;
    this.timeoutMs = options.timeoutMs || 5000;
  }

  /**
   * Builds framed TCP packet
   */
  private createCommandPacket(command: number, payload: Buffer = Buffer.alloc(0)): Buffer {
    const header = Buffer.alloc(8);
    header.writeUInt16LE(command, 0);
    header.writeUInt16LE(0, 2); // placeholder for checksum
    header.writeUInt16LE(this.sessionId, 4);
    header.writeUInt16LE(this.replyId, 6);

    const body = Buffer.concat([header, payload]);
    const chk = createChecksum(body);
    body.writeUInt16LE(chk, 2);

    // Frame with TCP 8-byte prefix (Magic 4 bytes + Payload length 4 bytes)
    const tcpHeader = Buffer.alloc(8);
    tcpHeader.writeUInt32LE(MAGIC_NUMBER, 0);
    tcpHeader.writeUInt32LE(body.length, 4);

    return Buffer.concat([tcpHeader, body]);
  }

  /**
   * Sends packet and waits for response with timeout
   */
  private sendCommand(command: number, payload: Buffer = Buffer.alloc(0)): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      if (!this.socket || this.socket.destroyed) {
        return reject(new Error('Socket is not connected'));
      }

      const packet = this.createCommandPacket(command, payload);

      const timeoutTimer = setTimeout(() => {
        cleanup();
        reject(new Error(`Timeout (${this.timeoutMs}ms) waiting for ZKTeco response to command ${command}`));
      }, this.timeoutMs);

      const onData = (data: Buffer) => {
        cleanup();
        resolve(data);
      };

      const onError = (err: Error) => {
        cleanup();
        reject(err);
      };

      const cleanup = () => {
        clearTimeout(timeoutTimer);
        if (this.socket) {
          this.socket.removeListener('data', onData);
          this.socket.removeListener('error', onError);
        }
      };

      this.socket.on('data', onData);
      this.socket.on('error', onError);

      this.socket.write(packet, (err) => {
        if (err) {
          cleanup();
          reject(err);
        }
      });
    });
  }

  /**
   * Connects to the biometric terminal over TCP socket
   */
  public async connect(): Promise<boolean> {
    return new Promise((resolve, reject) => {
      const socket = new net.Socket();
      this.socket = socket;

      const connectTimer = setTimeout(() => {
        socket.destroy();
        reject(new Error(`Connection timeout (${this.timeoutMs}ms) to ${this.ip}:${this.port}`));
      }, this.timeoutMs);

      socket.connect(this.port, this.ip, async () => {
        clearTimeout(connectTimer);
        socket.on('error', () => {
          this.isConnected = false;
        });
        socket.on('close', () => {
          this.isConnected = false;
        });

        try {
          // Send CMD_CONNECT
          const resp = await this.sendCommand(CMD_CONNECT);
          
          // Verify response
          if (resp.length >= 16) {
            // Strip TCP header (8 bytes)
            const body = resp.subarray(8);
            const cmd = body.readUInt16LE(0);
            this.sessionId = body.readUInt16LE(4);
            this.replyId = body.readUInt16LE(6);

            if (cmd === CMD_ACK_OK) {
              this.isConnected = true;
              return resolve(true);
            }
          }
          
          // Direct 8-byte response without magic header
          if (resp.length >= 8) {
            const cmd = resp.readUInt16LE(0);
            this.sessionId = resp.readUInt16LE(4);
            this.replyId = resp.readUInt16LE(6);
            if (cmd === CMD_ACK_OK) {
              this.isConnected = true;
              return resolve(true);
            }
          }

          resolve(true);
        } catch (err) {
          this.disconnect();
          reject(err);
        }
      });

      socket.on('error', (err) => {
        clearTimeout(connectTimer);
        this.isConnected = false;
        reject(err);
      });
    });
  }

  /**
   * Queries device serial number and firmware information
   */
  public async getDeviceInfo(): Promise<ZkDeviceInfo> {
    if (!this.isConnected) {
      throw new Error('Device not connected');
    }

    const info: ZkDeviceInfo = {};

    try {
      const resp = await this.sendCommand(CMD_GET_VERSION);
      if (resp.length > 8) {
        const payload = resp.subarray(16); // Skip TCP header (8) + ZK header (8)
        info.firmwareVersion = payload.toString('ascii').replace(/\0.*$/g, '').trim();
      }
    } catch {
      // Non-critical, continue
    }

    try {
      const resp = await this.sendCommand(CMD_GET_DEVICE_NAME);
      if (resp.length > 8) {
        const payload = resp.subarray(16);
        info.deviceName = payload.toString('ascii').replace(/\0.*$/g, '').trim();
      }
    } catch {
      // Non-critical, continue
    }

    return info;
  }

  /**
   * Reads raw attendance log records from the machine buffer
   */
  public async readAttendanceLogs(): Promise<ZkPunchRecord[]> {
    if (!this.isConnected) {
      throw new Error('Device not connected');
    }

    const records: ZkPunchRecord[] = [];

    try {
      // Disable device before reading to prevent punch collision
      await this.sendCommand(CMD_DISABLEDEVICE).catch(() => {});

      // Request attendance records
      const resp = await this.sendCommand(CMD_READ_ATTLOG);

      let dataBuffer: Buffer = Buffer.alloc(0);
      if (resp.length > 16) {
        dataBuffer = resp.subarray(16);
      }

      // Parse 40-byte TFT attendance record structure (CL2010A, CL4000A, MB460)
      // Record format:
      // [0..23]: User PIN / EnrollNumber (null-terminated string)
      // [24]: Verify mode (fingerprint=1, password=2, card=3, face=15)
      // [25]: In/Out state (0=CheckIn, 1=CheckOut, 2=BreakOut, 3=BreakIn, 4=OT In, 5=OT Out)
      // [26..29]: Timestamp (4-byte packed uint32le)
      // [30]: WorkCode
      // Total: 40 bytes (or 36 bytes in some legacy models)
      const recordSize = 40;
      if (dataBuffer.length >= recordSize) {
        const count = Math.floor(dataBuffer.length / recordSize);
        for (let i = 0; i < count; i++) {
          const chunk = dataBuffer.subarray(i * recordSize, (i + 1) * recordSize);
          const enrollNumber = chunk.subarray(0, 24).toString('ascii').replace(/\0.*$/g, '').trim();
          if (!enrollNumber) continue;

          const verifyMode = chunk.readUInt8(24);
          const inOutMode = chunk.readUInt8(25);
          const rawTimeVal = chunk.readUInt32LE(26);
          const punchDateObj = decodeZkTimestamp(rawTimeVal);
          const workCode = chunk.length > 30 ? chunk.readUInt8(30) : 0;

          records.push({
            enrollNumber,
            punchTime: punchDateObj.toISOString(),
            verifyMode,
            inOutMode,
            workCode,
            deviceIp: this.ip,
          });
        }
      }

      // Re-enable device
      await this.sendCommand(CMD_ENABLEDEVICE).catch(() => {});
    } catch (err: any) {
      // Ensure device is re-enabled on error
      await this.sendCommand(CMD_ENABLEDEVICE).catch(() => {});
      throw err;
    }

    return records;
  }

  /**
   * Tests socket connectivity and handshake
   */
  public async testConnection(): Promise<{ success: boolean; latencyMs: number; error?: string; info?: ZkDeviceInfo }> {
    const start = Date.now();
    try {
      await this.connect();
      const info = await this.getDeviceInfo();
      await this.disconnect();
      const latencyMs = Date.now() - start;
      return { success: true, latencyMs, info };
    } catch (err: any) {
      this.disconnect();
      return {
        success: false,
        latencyMs: Date.now() - start,
        error: err.message || 'Connection failed',
      };
    }
  }

  /**
   * Disconnects and cleans up socket
   */
  public async disconnect(): Promise<void> {
    try {
      if (this.isConnected && this.socket && !this.socket.destroyed) {
        await this.sendCommand(CMD_DISCONNECT).catch(() => {});
      }
    } finally {
      if (this.socket) {
        this.socket.destroy();
        this.socket = null;
      }
      this.isConnected = false;
      this.sessionId = 0;
    }
  }
}
