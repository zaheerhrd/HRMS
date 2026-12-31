/**
 * Enterprise HRMS - Standalone Site Attendance Connector Agent
 * For ZKTeco CL2010A, CL4000A, MB460/ID, and Fingerprint Attendance System V2011
 * 
 * Works on Windows, Linux, and macOS without external dependencies.
 */

const fs = require('fs');
const path = require('path');
const os = require('os');
const net = require('net');
const http = require('http');
const https = require('https');

// Read configuration
const configPath = path.join(__dirname, 'config.json');
const examplePath = path.join(__dirname, 'config.json.example');

if (!fs.existsSync(configPath)) {
  if (fs.existsSync(examplePath)) {
    console.log('[Connector] Creating initial config.json from config.json.example...');
    fs.copyFileSync(examplePath, configPath);
  } else {
    console.error('[Connector Error] Missing config.json! Please create one based on documentation.');
    process.exit(1);
  }
}

let config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
const bufferFilePath = path.resolve(__dirname, config.localBufferFile || './punch_buffer.json');

// Logging helper
function log(msg, ...args) {
  const ts = new Date().toISOString().replace('T', ' ').substring(0, 19);
  console.log(`[${ts}] [ZKTeco-Agent] ${msg}`, ...args);
}

// -------------------------------------------------------------
// Local Disk Buffer Management (Offline Protection)
// -------------------------------------------------------------
function readBuffer() {
  try {
    if (fs.existsSync(bufferFilePath)) {
      const data = fs.readFileSync(bufferFilePath, 'utf8');
      return JSON.parse(data) || [];
    }
  } catch (err) {
    log('Warning: could not read buffer file:', err.message);
  }
  return [];
}

function writeBuffer(records) {
  try {
    const dir = path.dirname(bufferFilePath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(bufferFilePath, JSON.stringify(records, null, 2), 'utf8');
  } catch (err) {
    log('Error saving punch buffer to disk:', err.message);
  }
}

function appendToBuffer(newRecords) {
  if (!newRecords || newRecords.length === 0) return;
  const current = readBuffer();
  // Deduplicate against existing buffer items
  const set = new Set(current.map(r => `${r.enrollNumber}_${r.punchTime}`));
  for (const rec of newRecords) {
    const key = `${rec.enrollNumber}_${rec.punchTime}`;
    if (!set.has(key)) {
      current.push(rec);
      set.add(key);
    }
  }
  writeBuffer(current);
  log(`Offline punch buffer updated. Current stored: ${current.length} records.`);
}

// -------------------------------------------------------------
// HTTP Client for HRMS Server Communication
// -------------------------------------------------------------
function sendServerRequest(endpoint, payload) {
  return new Promise((resolve, reject) => {
    const urlObj = new URL(config.serverUrl.replace(/\/$/, '') + endpoint);
    const isHttps = urlObj.protocol === 'https:';
    const client = isHttps ? https : http;

    const data = JSON.stringify(payload);
    const options = {
      hostname: urlObj.hostname,
      port: urlObj.port || (isHttps ? 443 : 80),
      path: urlObj.pathname + urlObj.search,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(data),
        'x-connector-key': config.apiKey,
      },
      timeout: 15000,
    };

    const req = client.request(options, (res) => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => {
        try {
          const parsed = JSON.parse(body);
          if (res.statusCode >= 200 && res.statusCode < 300) {
            resolve(parsed);
          } else {
            reject(new Error(parsed.error || `HTTP ${res.statusCode}: ${body}`));
          }
        } catch {
          if (res.statusCode >= 200 && res.statusCode < 300) {
            resolve({ raw: body });
          } else {
            reject(new Error(`HTTP ${res.statusCode}: ${body}`));
          }
        }
      });
    });

    req.on('error', (err) => reject(err));
    req.on('timeout', () => {
      req.destroy();
      reject(new Error('Connection timed out'));
    });

    req.write(data);
    req.end();
  });
}

// -------------------------------------------------------------
// Heartbeat Service
// -------------------------------------------------------------
async function sendHeartbeat() {
  const buffered = readBuffer();
  try {
    const res = await sendServerRequest('/api/attendance/connectors/heartbeat', {
      hostName: os.hostname(),
      osInfo: `${os.type()} ${os.release()} (${os.arch()})`,
      version: '1.0.0',
      bufferCount: buffered.length,
    });
    log('Heartbeat accepted by HRMS server. Status: ONLINE.');

    // If server returned updated device list for this connector, update memory
    if (res.devices && Array.isArray(res.devices) && res.devices.length > 0) {
      config.devices = res.devices;
    }
  } catch (err) {
    log('Heartbeat notice (HRMS unreachable):', err.message);
  }
}

// -------------------------------------------------------------
// ZKTeco Binary Protocol Socket Helper
// -------------------------------------------------------------
const CMD_CONNECT = 1000;
const CMD_DISCONNECT = 1001;
const CMD_ENABLEDEVICE = 1008;
const CMD_DISABLEDEVICE = 1007;
const CMD_READ_ATTLOG = 102;
const CMD_ACK_OK = 2000;
const MAGIC_NUMBER = 0x5050827d;

function createChecksum(buf) {
  let chksum = 0;
  for (let i = 0; i < buf.length; i += 2) {
    if (i === 2) continue;
    const word = i + 1 < buf.length ? buf.readUInt16LE(i) : buf[i];
    chksum += word;
    while (chksum > 0xffff) chksum = (chksum & 0xffff) + 1;
  }
  return (~chksum) & 0xffff;
}

function decodeTimestamp(val) {
  const second = val % 60;
  val = Math.floor(val / 60);
  const minute = val % 60;
  val = Math.floor(val / 60);
  const hour = val % 24;
  val = Math.floor(val / 24);
  const day = (val % 31) + 1;
  val = Math.floor(val / 31);
  const month = val % 12;
  val = Math.floor(val / 12);
  const year = 2000 + (val % 100);
  return new Date(year, month, day, hour, minute, second);
}

function pollZkDevice(dev) {
  return new Promise((resolve) => {
    const records = [];
    const socket = new net.Socket();
    let sessionId = 0;
    let replyId = 0;

    const timeout = setTimeout(() => {
      socket.destroy();
      log(`Timeout connecting to ${dev.deviceName || dev.ip}:${dev.port || 4370}`);
      resolve([]);
    }, 8000);

    socket.connect(dev.port || 4370, dev.ip || dev.deviceIp, () => {
      // Build connect packet
      const header = Buffer.alloc(8);
      header.writeUInt16LE(CMD_CONNECT, 0);
      header.writeUInt16LE(0, 2);
      header.writeUInt16LE(0, 4);
      header.writeUInt16LE(0, 6);
      const chk = createChecksum(header);
      header.writeUInt16LE(chk, 2);

      const tcpHeader = Buffer.alloc(8);
      tcpHeader.writeUInt32LE(MAGIC_NUMBER, 0);
      tcpHeader.writeUInt32LE(header.length, 4);
      socket.write(Buffer.concat([tcpHeader, header]));
    });

    socket.on('data', (data) => {
      clearTimeout(timeout);
      try {
        let body = data;
        if (data.length >= 16 && data.readUInt32LE(0) === MAGIC_NUMBER) {
          body = data.subarray(8);
        }

        const cmd = body.readUInt16LE(0);
        sessionId = body.readUInt16LE(4);
        replyId = body.readUInt16LE(6);

        if (cmd === CMD_ACK_OK) {
          // Send CMD_READ_ATTLOG
          const req = Buffer.alloc(8);
          req.writeUInt16LE(CMD_READ_ATTLOG, 0);
          req.writeUInt16LE(0, 2);
          req.writeUInt16LE(sessionId, 4);
          req.writeUInt16LE(replyId, 6);
          const chk2 = createChecksum(req);
          req.writeUInt16LE(chk2, 2);

          const tcp = Buffer.alloc(8);
          tcp.writeUInt32LE(MAGIC_NUMBER, 0);
          tcp.writeUInt32LE(req.length, 4);
          socket.write(Buffer.concat([tcp, req]));
          return;
        }

        // Parse records from body (40 bytes each)
        const payload = body.subarray(8);
        if (payload.length >= 40) {
          const count = Math.floor(payload.length / 40);
          for (let i = 0; i < count; i++) {
            const chunk = payload.subarray(i * 40, (i + 1) * 40);
            const enroll = chunk.subarray(0, 24).toString('ascii').replace(/\0.*$/g, '').trim();
            if (!enroll) continue;
            const inOut = chunk.readUInt8(25);
            const tsVal = chunk.readUInt32LE(26);
            const d = decodeTimestamp(tsVal);
            records.push({
              enrollNumber: enroll,
              punchTime: d.toISOString(),
              verifyMode: chunk.readUInt8(24),
              inOutMode: inOut,
              deviceSerialNumber: dev.deviceCode || dev.serialNumber,
              deviceIp: dev.ip || dev.deviceIp,
            });
          }
        }
      } catch (err) {
        log('Notice during socket parsing:', err.message);
      } finally {
        socket.destroy();
        resolve(records);
      }
    });

    socket.on('error', (err) => {
      clearTimeout(timeout);
      log(`Socket error with ${dev.deviceName || dev.ip}:`, err.message);
      resolve([]);
    });
  });
}

// -------------------------------------------------------------
// V2011 AttLog.dat File Watcher / Reader
// -------------------------------------------------------------
function readV2011LogFile() {
  if (!config.v2011Sync || !config.v2011Sync.enabled) return [];
  const filePath = config.v2011Sync.attLogFilePath;
  if (!filePath || !fs.existsSync(filePath)) return [];

  const records = [];
  try {
    const content = fs.readFileSync(filePath, 'utf8');
    const lines = content.split(/\r?\n/);
    for (const l of lines) {
      const line = l.trim();
      if (!line || line.startsWith('#') || line.startsWith('USERID')) continue;
      const parts = line.includes('\t') ? line.split('\t') : line.split(/\s{2,}/);
      if (parts.length >= 2) {
        const enrollNumber = parts[0].trim();
        const punchTime = new Date(parts[1].trim().replace(' ', 'T'));
        if (!isNaN(punchTime.getTime())) {
          records.push({
            enrollNumber,
            punchTime: punchTime.toISOString(),
            verifyMode: Number(parts[2] || 1),
            inOutMode: Number(parts[3] || 0),
            workCode: Number(parts[4] || 0),
          });
        }
      }
    }
  } catch (err) {
    log('Notice reading V2011 log file:', err.message);
  }
  return records;
}

// -------------------------------------------------------------
// Master Sync Cycle
// -------------------------------------------------------------
async function runSyncCycle() {
  log('Starting attendance sync pass...');
  const collected = [];

  // 1. Poll LAN devices over TCP 4370
  if (config.devices && Array.isArray(config.devices)) {
    for (const dev of config.devices) {
      if (!dev.ip && !dev.deviceIp) continue;
      log(`Polling device ${dev.deviceName || dev.deviceCode} (${dev.ip || dev.deviceIp})...`);
      const logs = await pollZkDevice(dev);
      log(`Retrieved ${logs.length} punches from ${dev.deviceName || dev.deviceCode}.`);
      collected.push(...logs);
    }
  }

  // 2. Read V2011 log file if configured
  const v2011Logs = readV2011LogFile();
  if (v2011Logs.length > 0) {
    log(`Retrieved ${v2011Logs.length} punches from V2011 log file.`);
    collected.push(...v2011Logs);
  }

  // Add freshly collected records to buffer
  if (collected.length > 0) {
    appendToBuffer(collected);
  }

  // 3. Flush buffer to HRMS Server
  const pending = readBuffer();
  if (pending.length === 0) {
    log('No punches to send to HRMS server.');
    return;
  }

  log(`Attempting to upload batch of ${pending.length} punches to HRMS server...`);
  try {
    // Send in batches of 200
    const batchSize = 200;
    while (pending.length > 0) {
      const chunk = pending.splice(0, batchSize);
      const res = await sendServerRequest('/api/attendance/devices/sync-batch', {
        syncType: 'CONNECTOR_PUSH',
        punches: chunk,
      });
      log(`Batch uploaded successfully: ${res.recordsInserted} inserted, ${res.duplicatesSkipped} duplicates skipped, ${res.unmatchedCount} quarantined.`);
    }
    // All batches succeeded, clear buffer
    writeBuffer([]);
    log('Offline punch buffer cleared.');
  } catch (err) {
    log('Failed to push punch batch to HRMS server (will retry next cycle):', err.message);
    // Restore remaining items back to buffer
    writeBuffer(pending);
  }
}

// -------------------------------------------------------------
// Agent Startup & Timers
// -------------------------------------------------------------
function startAgent() {
  log(`Site Connector starting for location host ${os.hostname()}...`);
  log(`Target HRMS Server: ${config.serverUrl}`);
  log(`Sync Interval: ${config.syncIntervalMinutes || 30} minutes`);
  log(`Configured Devices: ${(config.devices || []).length}`);

  // Send initial heartbeat and sync
  sendHeartbeat();
  runSyncCycle();

  // Heartbeat timer (every 5 minutes)
  const hbInterval = (config.heartbeatIntervalMinutes || 5) * 60 * 1000;
  setInterval(sendHeartbeat, hbInterval);

  // Sync timer (every 30 minutes)
  const syncInterval = (config.syncIntervalMinutes || 30) * 60 * 1000;
  setInterval(runSyncCycle, syncInterval);
}

startAgent();
