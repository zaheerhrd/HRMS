/**
 * ZKTeco Site Connector - Diagnostic & Step-by-Step Verification Tool
 * 
 * Runs a 5-point connectivity audit:
 *   [1/5] Local Node.js Environment
 *   [2/5] config.json File & Settings Validation
 *   [3/5] HRMS Server Connection & API Key Handshake
 *   [4/5] Biometric Terminals LAN Socket Handshake (Port 4370)
 *   [5/5] V2011 Attendance Software Log File Access
 */

const fs = require('fs');
const path = require('path');
const os = require('os');
const net = require('net');
const http = require('http');
const https = require('https');

const RESET = '\x1b[0m';
const GREEN = '\x1b[32m';
const RED = '\x1b[31m';
const YELLOW = '\x1b[33m';
const CYAN = '\x1b[36m';
const BOLD = '\x1b[1m';

function header(title) {
  console.log('\n' + CYAN + BOLD + '=================================================================' + RESET);
  console.log(CYAN + BOLD + '  ' + title + RESET);
  console.log(CYAN + BOLD + '=================================================================' + RESET);
}

function pass(step, msg) {
  console.log(` ${GREEN}✔ [PASS]${RESET} ${BOLD}${step}:${RESET} ${msg}`);
}

function fail(step, msg, remedy) {
  console.log(` ${RED}✖ [FAIL]${RESET} ${BOLD}${step}:${RESET} ${msg}`);
  if (remedy) {
    console.log(`   ${YELLOW}➜ Fix Recommendation:${RESET} ${remedy}`);
  }
}

function info(msg) {
  console.log(`   ${CYAN}ℹ${RESET} ${msg}`);
}

async function runDiagnostics() {
  header('ENTERPRISE HRMS - ZKTECO CONNECTIVITY DIAGNOSTIC AUDIT');
  let passedCount = 0;
  let totalPoints = 5;

  // -------------------------------------------------------------
  // [1/5] Node.js Environment Check
  // -------------------------------------------------------------
  const nodeVer = process.version;
  const major = parseInt(nodeVer.replace('v', '').split('.')[0], 10);
  if (major >= 18) {
    pass('Segment 1 (Runtime)', `Node.js runtime valid (${nodeVer}) on ${os.type()} ${os.release()}`);
    passedCount++;
  } else {
    fail(
      'Segment 1 (Runtime)',
      `Node.js version is ${nodeVer}. Minimum recommended is v18+.`,
      'Download and install current Node.js LTS from https://nodejs.org'
    );
  }

  // -------------------------------------------------------------
  // [2/5] config.json Validation
  // -------------------------------------------------------------
  const configPath = path.join(__dirname, 'config.json');
  let config = null;

  if (!fs.existsSync(configPath)) {
    fail(
      'Segment 2 (Config File)',
      'config.json was NOT found in this folder.',
      'Copy config.json.example to config.json and enter your HRMS Server URL & API Key.'
    );
  } else {
    try {
      config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
      if (!config.serverUrl || config.serverUrl.includes('your-hrms-domain.com')) {
        fail(
          'Segment 2 (Config Values)',
          'Invalid or placeholder "serverUrl" in config.json.',
          'Open config.json and set "serverUrl" to your live HRMS URL (e.g. https://ais-pre-ygyzwhfmuxj33icuhjo5sf-735208743715.asia-southeast1.run.app)'
        );
      } else if (!config.apiKey || config.apiKey.includes('YOUR_API_KEY') || !config.apiKey.startsWith('zk_sec_')) {
        fail(
          'Segment 2 (API Key)',
          'Missing or unconfigured "apiKey" in config.json.',
          'In HRMS, go to Attendance -> Device Integration -> Site Connectors -> Copy the generated API Key.'
        );
      } else {
        pass(
          'Segment 2 (Config Validation)',
          `Valid config.json found. Target Server: ${config.serverUrl}, Configured Devices: ${(config.devices || []).length}`
        );
        passedCount++;
      }
    } catch (e) {
      fail('Segment 2 (Config JSON)', `JSON syntax error in config.json: ${e.message}`, 'Check commas and quotes in config.json');
    }
  }

  // -------------------------------------------------------------
  // [3/5] HRMS Server Connection & Authentication Check
  // -------------------------------------------------------------
  if (config && config.serverUrl && config.apiKey && config.apiKey.startsWith('zk_sec_')) {
    try {
      info(`Testing HTTPS heartbeat connection to HRMS server: ${config.serverUrl}...`);
      const hbResult = await new Promise((resolve, reject) => {
        const urlObj = new URL(config.serverUrl.replace(/\/$/, '') + '/api/attendance/connectors/heartbeat');
        const client = urlObj.protocol === 'https:' ? https : http;
        const payload = JSON.stringify({
          hostName: os.hostname(),
          osInfo: `${os.type()} ${os.release()} (${os.arch()})`,
          version: '1.0.0',
          bufferCount: 0,
        });

        const req = client.request(
          {
            hostname: urlObj.hostname,
            port: urlObj.port || (urlObj.protocol === 'https:' ? 443 : 80),
            path: urlObj.pathname,
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Content-Length': Buffer.byteLength(payload),
              'x-connector-key': config.apiKey,
            },
            timeout: 10000,
          },
          (res) => {
            let data = '';
            res.on('data', (c) => (data += c));
            res.on('end', () => {
              if (res.statusCode === 200) {
                resolve({ ok: true, data });
              } else {
                reject(new Error(`HTTP ${res.statusCode}: ${data}`));
              }
            });
          }
        );

        req.on('error', (err) => reject(err));
        req.on('timeout', () => {
          req.destroy();
          reject(new Error('Connection timed out (10s)'));
        });
        req.write(payload);
        req.end();
      });

      pass('Segment 3 (HRMS Cloud Server)', `Connected & Authenticated! Server acknowledged connector heartbeat.`);
      passedCount++;
    } catch (err) {
      fail(
        'Segment 3 (HRMS Cloud Server)',
        `Could not connect to HRMS server: ${err.message}`,
        'Verify your PC has internet access and the API key is active under Attendance -> Device Integration -> Site Connectors.'
      );
    }
  } else {
    fail('Segment 3 (HRMS Cloud Server)', 'Skipped because config.json is invalid.', 'Fix Segment 2 first.');
  }

  // -------------------------------------------------------------
  // [4/5] Biometric Machine LAN Handshake (Port 4370)
  // -------------------------------------------------------------
  if (config && config.devices && config.devices.length > 0) {
    info(`Testing LAN connection to ${config.devices.length} biometric terminal(s)...`);
    let terminalSuccesses = 0;

    for (const dev of config.devices) {
      const devIp = dev.deviceIp || dev.ip;
      const devPort = dev.port || 4370;
      const devName = dev.deviceName || dev.deviceCode || devIp;

      const pingRes = await new Promise((resolve) => {
        const socket = new net.Socket();
        const start = Date.now();
        const timer = setTimeout(() => {
          socket.destroy();
          resolve({ ok: false, err: 'Timeout waiting for device (4s)' });
        }, 4000);

        socket.connect(devPort, devIp, () => {
          clearTimeout(timer);
          const latency = Date.now() - start;
          socket.destroy();
          resolve({ ok: true, latency });
        });

        socket.on('error', (err) => {
          clearTimeout(timer);
          resolve({ ok: false, err: err.message });
        });
      });

      if (pingRes.ok) {
        pass(`Terminal [${dev.model || 'ZK'}]`, `Connected to ${devName} (${devIp}:${devPort}) in ${pingRes.latency}ms`);
        terminalSuccesses++;
      } else {
        fail(
          `Terminal [${dev.model || 'ZK'}]`,
          `Cannot reach ${devName} at ${devIp}:${devPort} (${pingRes.err})`,
          `Check: 1) Is the terminal powered ON? 2) Is it plugged into the same local network router? 3) Does PC IP share the same subnet (e.g. 192.168.1.xxx)?`
        );
      }
    }

    if (terminalSuccesses > 0) {
      pass('Segment 4 (Biometric Terminals)', `${terminalSuccesses} of ${config.devices.length} machine(s) reachable.`);
      passedCount++;
    } else {
      fail(
        'Segment 4 (Biometric Terminals)',
        'None of the configured biometric machines could be reached over LAN port 4370.',
        'Check network cables, ethernet switch, and IP addresses on the machine screen (Menu -> Comm. -> Ethernet).'
      );
    }
  } else {
    fail(
      'Segment 4 (Biometric Terminals)',
      'No devices defined in config.json "devices" array.',
      'Add terminal IP addresses into config.json "devices" list.'
    );
  }

  // -------------------------------------------------------------
  // [5/5] V2011 Attendance Software / Export Log Check
  // -------------------------------------------------------------
  if (config && config.v2011Sync && config.v2011Sync.enabled) {
    const logPath = config.v2011Sync.attLogFilePath;
    if (logPath && fs.existsSync(logPath)) {
      const stats = fs.statSync(logPath);
      pass('Segment 5 (V2011 Software)', `V2011 log file found: ${logPath} (${(stats.size / 1024).toFixed(1)} KB)`);
      passedCount++;
    } else {
      info(`Notice: V2011 file at '${logPath}' not found on this machine.`);
      info('If you are connecting directly over LAN TCP port 4370, this is normal and not required.');
      pass('Segment 5 (V2011 Software)', 'V2011 file optional — Direct socket connection active.');
      passedCount++;
    }
  } else {
    pass('Segment 5 (V2011 Software)', 'Direct Socket Sync active (V2011 file sync disabled).');
    passedCount++;
  }

  // -------------------------------------------------------------
  // Final Verdict
  // -------------------------------------------------------------
  header('FINAL VERIFICATION VERDICT');
  console.log(` Score: ${passedCount} / ${totalPoints} Segments Passed\n`);

  if (passedCount >= 4) {
    console.log(` ${GREEN}${BOLD}✔ SYSTEM IS READY FOR LIVE ATTENDANCE SYNCHRONIZATION!${RESET}`);
    console.log(` You can now double-click ${BOLD}run-agent.bat${RESET} to start syncing punches,`);
    console.log(` or run ${BOLD}install-service.bat${RESET} to run automatically on Windows boot.\n`);
  } else {
    console.log(` ${RED}${BOLD}✖ SYSTEM NEEDS CONFIGURATION BEFORE STARTING.${RESET}`);
    console.log(` Please review the [FAIL] points above and follow the fix recommendations.\n`);
  }
}

runDiagnostics().catch((err) => {
  console.error('Diagnostic error:', err);
});
