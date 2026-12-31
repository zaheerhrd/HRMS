const { app, BrowserWindow, ipcMain, Tray, Menu, safeStorage } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const ZKLib = require('node-zklib');
const axios = require('axios');

let mainWindow;
let tray = null;
let isSyncRunning = false;
let isSyncCycleExecuting = false;
let syncTimer = null;
let nextSyncTimestamp = null;

const configPath = path.join(app.getPath('userData'), 'config.json');
const statePath = path.join(app.getPath('userData'), 'sync_state.json');

const KNOWN_COMPANY_KEYS = {
    'CPI': 'zk_sec_c887451f1c69f7a4842508266b87d5b5df296d9f9787fc01',
    'GPI': 'zk_sec_34467743dc49aaab48c1c696c32359de0ac69eb4e6998617',
    'NEX': 'zk_sec_a36bdf8df0145f4633f75dae15a64a03dd9e68c3ebad9c4f',
};

function getMachineSecret() {
    const salt = process.env.COMPUTERNAME || 'HRMS-ZKTECO-CONNECTOR-SALT';
    return crypto.createHash('sha256').update('ZK-SECRET-KEY:' + salt).digest();
}

function encryptSecret(str) {
    if (!str || typeof str !== 'string') return '';
    try {
        if (safeStorage && safeStorage.isEncryptionAvailable()) {
            return 'enc:' + safeStorage.encryptString(str).toString('hex');
        }
    } catch (_) {}
    try {
        const key = getMachineSecret();
        const iv = crypto.randomBytes(12);
        const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
        let enc = cipher.update(str, 'utf8', 'hex');
        enc += cipher.final('hex');
        const tag = cipher.getAuthTag().toString('hex');
        return 'aes:' + iv.toString('hex') + ':' + tag + ':' + enc;
    } catch (_) {}
    return str;
}

function decryptSecret(str) {
    if (!str || typeof str !== 'string') return '';
    if (str.startsWith('enc:')) {
        try {
            if (safeStorage && safeStorage.isEncryptionAvailable()) {
                const buf = Buffer.from(str.slice(4), 'hex');
                return safeStorage.decryptString(buf);
            }
        } catch (_) {}
    } else if (str.startsWith('aes:')) {
        try {
            const parts = str.split(':');
            if (parts.length === 4) {
                const iv = Buffer.from(parts[1], 'hex');
                const tag = Buffer.from(parts[2], 'hex');
                const enc = parts[3];
                const key = getMachineSecret();
                const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
                decipher.setAuthTag(tag);
                let dec = decipher.update(enc, 'hex', 'utf8');
                dec += decipher.final('utf8');
                return dec;
            }
        } catch (_) {}
    }
    return str;
}

function loadConfig() {
    let cfg = {
        serverUrl: 'http://localhost:3000',
        apiKey: KNOWN_COMPANY_KEYS['CPI'],
        pollIntervalMinutes: 15,
        companies: [
            {
                code: 'CPI',
                name: 'Continental Plastic Industries (Pvt) Ltd.',
                apiKey: KNOWN_COMPANY_KEYS['CPI']
            },
            {
                code: 'GPI',
                name: 'Gifto Plastic Industries (SMC-Pvt) Ltd.',
                apiKey: KNOWN_COMPANY_KEYS['GPI']
            },
            {
                code: 'NEX',
                name: 'Nextic Industries (SMC-Pvt) Ltd.',
                apiKey: KNOWN_COMPANY_KEYS['NEX']
            }
        ],
        devices: [
            { deviceName: 'Plant In', deviceIp: '192.168.1.14', port: 4370, companyCode: 'CPI' },
            { deviceName: 'Plant Out', deviceIp: '192.168.1.16', port: 4370, companyCode: 'CPI' },
            { deviceName: 'Security In', deviceIp: '192.168.1.3', port: 4370, companyCode: 'CPI' },
            { deviceName: 'Security Out', deviceIp: '192.168.1.7', port: 4370, companyCode: 'CPI' }
        ]
    };

    if (fs.existsSync(configPath)) {
        try { 
            const loaded = JSON.parse(fs.readFileSync(configPath, 'utf8')); 
            cfg = { ...cfg, ...loaded };
        } catch (_) {}
    }

    if (!cfg.serverUrl || cfg.serverUrl.includes('192.168.2.') || cfg.serverUrl.trim() === '') {
        cfg.serverUrl = 'http://localhost:3000';
    }

    if (cfg.apiKey) {
        if (cfg.apiKey.startsWith('enc:') || cfg.apiKey.startsWith('aes:')) {
            cfg.apiKey = decryptSecret(cfg.apiKey);
        }
    }
    if (!cfg.apiKey || cfg.apiKey.startsWith('enc:') || cfg.apiKey.startsWith('aes:') || cfg.apiKey.trim() === '') {
        cfg.apiKey = KNOWN_COMPANY_KEYS['CPI'];
    }

    if (Array.isArray(cfg.companies) && cfg.companies.length > 0) {
        cfg.companies = cfg.companies.map(c => {
            let k = c.apiKey;
            if (k && (k.startsWith('enc:') || k.startsWith('aes:'))) {
                k = decryptSecret(k);
            }
            if (!k || k.startsWith('enc:') || k.startsWith('aes:') || k.trim() === '') {
                k = KNOWN_COMPANY_KEYS[c.code] || KNOWN_COMPANY_KEYS['CPI'];
            }
            return { ...c, apiKey: k };
        });
    } else {
        cfg.companies = [
            { code: 'CPI', name: 'Continental Plastic Industries (Pvt) Ltd.', apiKey: KNOWN_COMPANY_KEYS['CPI'] },
            { code: 'GPI', name: 'Gifto Plastic Industries (SMC-Pvt) Ltd.', apiKey: KNOWN_COMPANY_KEYS['GPI'] },
            { code: 'NEX', name: 'Nextic Industries (SMC-Pvt) Ltd.', apiKey: KNOWN_COMPANY_KEYS['NEX'] }
        ];
    }

    if (Array.isArray(cfg.devices) && cfg.devices.length > 0) {
        cfg.devices = cfg.devices.map(d => ({
            ...d,
            companyCode: (d.companyCode || 'CPI').trim().toUpperCase()
        }));
    } else {
        cfg.devices = [
            { deviceName: 'Plant In', deviceIp: '192.168.1.14', port: 4370, companyCode: 'CPI' },
            { deviceName: 'Plant Out', deviceIp: '192.168.1.16', port: 4370, companyCode: 'CPI' },
            { deviceName: 'Security In', deviceIp: '192.168.1.3', port: 4370, companyCode: 'CPI' },
            { deviceName: 'Security Out', deviceIp: '192.168.1.7', port: 4370, companyCode: 'CPI' }
        ];
    }

    return cfg;
}

function saveConfig(cfg) {
    const toSave = JSON.parse(JSON.stringify(cfg));
    fs.writeFileSync(configPath, JSON.stringify(toSave, null, 2));
}

function loadSyncState() {
    if (fs.existsSync(statePath)) {
        try { return JSON.parse(fs.readFileSync(statePath, 'utf8')); } catch (_) {}
    }
    return {};
}

function saveSyncState(state) {
    try { fs.writeFileSync(statePath, JSON.stringify(state, null, 2)); } catch (_) {}
}

function logToUI(msg, type = 'info') {
    if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('log-message', { msg, type, time: new Date().toLocaleTimeString() });
    }
}

function emitProgress(progressPercent, statusText) {
    if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('sync-progress-update', { progressPercent, statusText });
    }
}

function formatToLocalISO(dt) {
    const pad = (n) => String(n).padStart(2, '0');
    const d = (dt instanceof Date && !isNaN(dt.getTime())) ? dt : new Date(dt);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}+05:00`;
}

// Resolve the exact API key mapped to the device's Company Code (CPI, GPI, NEX, etc.)
function resolveCompanyApiKey(config, companyCode) {
    const normalizedCode = (companyCode || '').trim().toUpperCase();
    if (normalizedCode && Array.isArray(config.companies)) {
        const matchedCompany = config.companies.find(
            c => (c.code || '').trim().toUpperCase() === normalizedCode
        );
        if (matchedCompany && matchedCompany.apiKey && matchedCompany.apiKey.trim() !== '' && !matchedCompany.apiKey.startsWith('enc:') && !matchedCompany.apiKey.startsWith('aes:')) {
            return matchedCompany.apiKey.trim();
        }
    }
    if (normalizedCode && KNOWN_COMPANY_KEYS[normalizedCode]) {
        return KNOWN_COMPANY_KEYS[normalizedCode];
    }
    if (config.apiKey && config.apiKey.trim() !== '' && !config.apiKey.startsWith('enc:') && !config.apiKey.startsWith('aes:')) {
        return config.apiKey.trim();
    }
    if (Array.isArray(config.companies)) {
        const anyCompWithKey = config.companies.find(c => c.apiKey && c.apiKey.trim() !== '' && !c.apiKey.startsWith('enc:') && !c.apiKey.startsWith('aes:'));
        if (anyCompWithKey) {
            return anyCompWithKey.apiKey.trim();
        }
    }
    return KNOWN_COMPANY_KEYS['CPI'];
}

function buildAuthHeaders(config, companyCode) {
    const headers = { 'Content-Type': 'application/json' };
    const resolvedKey = resolveCompanyApiKey(config, companyCode);
    if (resolvedKey) {
        headers['x-connector-key'] = resolvedKey;
        headers['x-api-key'] = resolvedKey;
        headers['Authorization'] = `Bearer ${resolvedKey}`;
    }
    return { headers, resolvedKey };
}

function extractErrorMessage(err) {
    if (!err) return 'Unknown error / connection timed out';
    if (typeof err === 'string') return err;
    if (typeof err.toast === 'function') {
        const toastMsg = err.toast();
        if (toastMsg) return toastMsg;
    }
    if (err.err) {
        const inner = err.err;
        if (inner.message) return inner.message;
        if (inner.code) return inner.code;
        return String(inner);
    }
    if (err.message) return err.message;
    if (err.code) return `Network error (${err.code})`;
    try {
        return JSON.stringify(err);
    } catch (_) {
        return String(err);
    }
}

async function postWithRetry(url, data, reqConfig, maxRetries = 3) {
    let attempt = 0;
    while (true) {
        try {
            return await axios.post(url, data, reqConfig);
        } catch (err) {
            attempt++;
            const isRetryable = !err.response || (err.response.status >= 500 && err.response.status !== 501) || err.code === 'ECONNRESET' || err.code === 'ETIMEDOUT';
            if (attempt >= maxRetries || !isRetryable) {
                throw err;
            }
            const backoffMs = Math.min(6000, 1000 * Math.pow(2, attempt));
            logToUI(`⚠️ Network notice: ${extractErrorMessage(err)}. Retrying batch attempt ${attempt}/${maxRetries} in ${backoffMs}ms...`, 'warn');
            await new Promise(r => setTimeout(r, backoffMs));
        }
    }
}

async function syncSingleDevice(device, config, dateFilter = null, targetEmployeeId = null, targetCompanyCode = null) {
    const ip = device.deviceIp;
    const port = parseInt(device.port, 10) || 4370;
    const effectiveCompanyCode = (targetCompanyCode || device.companyCode || 'CPI').trim().toUpperCase();
    const zk = new ZKLib(ip, port, 30000, 12000);
    const endpoint = `${config.serverUrl.replace(/\/$/, '')}/api/attendance/devices/sync-batch`;

    const { headers: authHeaders, resolvedKey } = buildAuthHeaders(config, effectiveCompanyCode);
    const keyPreview = resolvedKey ? `${resolvedKey.slice(0, 12)}...` : 'NO_KEY';

    const result = {
        deviceName: device.deviceName,
        deviceIp: ip,
        port: port,
        companyCode: effectiveCompanyCode,
        hasKey: Boolean(resolvedKey),
        status: 'OFFLINE',
        latencyMs: 0,
        punchesPushed: 0,
        insertedCount: 0,
        skippedCount: 0,
        totalDeviceLogs: 0,
        maxCapacity: 100000,
        capacityPercent: 0,
        lastChecked: new Date().toLocaleTimeString(),
        pushedPunchesList: [],
        serverReachable: true
    };

    logToUI(`Connecting to ${device.deviceName} [${effectiveCompanyCode || 'UNASSIGNED'} | ${keyPreview}] (${ip}:${port})...`);
    const connStart = Date.now();

    try {
        await zk.createSocket();
        result.latencyMs = Math.max(1, Date.now() - connStart);
        result.status = 'ONLINE';
        logToUI(`Connected to ${device.deviceName} in ${result.latencyMs}ms. Reading logs...`, 'success');

        try {
            const devTime = await zk.getTime();
            if (devTime && !isNaN(new Date(devTime).getTime())) {
                const diffSec = Math.abs((Date.now() - new Date(devTime).getTime()) / 1000);
                if (diffSec > 60) {
                    await zk.setTime(new Date());
                    logToUI(`[Clock Sync] Calibrated ${device.deviceName} clock (drift was ${Math.round(diffSec)}s).`, 'warn');
                }
            }
        } catch (_) {}

        let logs = null;
        try {
            logs = await zk.getAttendances();
        } catch (firstReadErr) {
            logToUI(`⚠️ [${device.deviceName}] First read attempt interrupted: ${extractErrorMessage(firstReadErr)}. Retrying in 2s...`, 'warn');
            await new Promise(r => setTimeout(r, 2000));
            logs = await zk.getAttendances();
        }

        const records = logs && logs.data ? logs.data : (Array.isArray(logs) ? logs : []);
        result.totalDeviceLogs = records.length;
        result.capacityPercent = Math.min(100, Math.round((records.length / result.maxCapacity) * 100));

        logToUI(`Retrieved ${records.length} records on ${device.deviceName} (Memory load: ${result.capacityPercent}%).`);

        if (records.length === 0) {
            try { await zk.disconnect(); } catch (_) {}
            return result;
        }

        let recordsToPush = [];
        const syncState = loadSyncState();

        if (dateFilter) {
            recordsToPush = records.filter(att => {
                const recDate = new Date(att.recordTime);
                const inRange = recDate >= dateFilter.start && recDate <= dateFilter.end;
                if (targetEmployeeId) {
                    const userId = String(att.deviceUserId || att.userSn || att.enrollNumber || '').trim();
                    return inRange && (userId === targetEmployeeId);
                }
                return inRange;
            }).sort((a, b) => new Date(a.recordTime) - new Date(b.recordTime));

            logToUI(`Filtered ${recordsToPush.length} punches in range for ${device.deviceName}.`);
        } else {
            const overlapThreshold = new Date(Date.now() - 48 * 60 * 60 * 1000);
            recordsToPush = records
                .filter(att => new Date(att.recordTime) >= overlapThreshold)
                .sort((a, b) => new Date(a.recordTime) - new Date(b.recordTime));

            logToUI(`[${device.deviceName}] Sliding window (past 48 hrs): ${recordsToPush.length} punches to verify.`);
        }

        if (recordsToPush.length === 0) {
            try { await zk.disconnect(); } catch (_) {}
            return result;
        }

        const formatted = recordsToPush.map(att => ({
            enrollNumber: String(att.deviceUserId || att.userSn || '').trim(),
            deviceUserId: String(att.deviceUserId || att.userSn || '').trim(),
            punchTime: formatToLocalISO(att.recordTime),
            recordTime: formatToLocalISO(att.recordTime),
            deviceIp: ip,
            deviceSerialNumber: ip,
            deviceName: device.deviceName,
            companyCode: effectiveCompanyCode || null,
            inOutMode: att.inOutMode !== undefined ? att.inOutMode : 0,
            verifyMode: att.verifyMode || 1
        }));

        const BATCH_SIZE = 100;
        let successfulBatches = 0;
        const totalBatches = Math.ceil(formatted.length / BATCH_SIZE);

        for (let i = 0; i < formatted.length; i += BATCH_SIZE) {
            const chunk = formatted.slice(i, i + BATCH_SIZE);
            const batchNum = Math.floor(i / BATCH_SIZE) + 1;

            const progress = Math.round((batchNum / totalBatches) * 100);
            emitProgress(progress, `Pushing ${device.deviceName} [${effectiveCompanyCode}] batch ${batchNum}/${totalBatches}...`);

            logToUI(`Pushing batch ${batchNum}/${totalBatches} (${chunk.length} punches) for [${effectiveCompanyCode}] from ${device.deviceName}...`);
            
            const res = await postWithRetry(endpoint, {
                apiKey: resolvedKey,
                deviceId: null,
                deviceIp: ip,
                deviceName: device.deviceName,
                companyCode: effectiveCompanyCode || 'CPI',
                punches: chunk
            }, { 
                timeout: 35000,
                headers: authHeaders
            });

            if (res.status === 200 || res.status === 201) {
                successfulBatches++;
                const newIns = res.data && typeof res.data.insertedCount === 'number' ? res.data.insertedCount : 0;
                const skipped = res.data && typeof res.data.skippedCount === 'number' ? res.data.skippedCount : (chunk.length - newIns);
                
                result.insertedCount += newIns;
                result.skippedCount += skipped;

                logToUI(`Batch ${batchNum} [${effectiveCompanyCode}] pushed. (+${newIns} new, ${skipped} duplicate skipped)`, 'success');
            } else {
                throw new Error(`Server returned HTTP ${res.status}`);
            }
        }

        if (successfulBatches === totalBatches && recordsToPush.length > 0) {
            const newest = recordsToPush[recordsToPush.length - 1];
            syncState[ip] = new Date(newest.recordTime).toISOString();
            saveSyncState(syncState);
            result.punchesPushed = formatted.length;
            result.pushedPunchesList = formatted;
        }

        try { await zk.disconnect(); } catch (_) {}
        return result;
    } catch (err) {
        const errMsg = extractErrorMessage(err);
        if (result.status !== 'ONLINE') {
            result.status = 'OFFLINE';
        }
        if (err.response && err.response.status === 401) {
            logToUI(`✖ [401 UNAUTHORIZED on ${device.deviceName} (${effectiveCompanyCode})]: Missing or invalid API Key for company ${effectiveCompanyCode}.`, 'error');
            result.serverReachable = false;
        } else if (err.code === 'ECONNREFUSED' || (err.message && err.message.includes('ECONNREFUSED'))) {
            logToUI(`✖ [HRMS OFFLINE] Could not reach HRMS server at ${config.serverUrl}.`, 'error');
            result.serverReachable = false;
        } else if (err.response && err.response.status >= 500) {
            logToUI(`✖ [HRMS SERVER ERROR ${err.response.status} on ${device.deviceName}]: ${errMsg}`, 'error');
            result.serverReachable = false;
        } else {
            logToUI(`✖ [ERROR on ${device.deviceName}]: ${errMsg}`, 'error');
        }
        try { await zk.disconnect(); } catch (_) {}
        return result;
    }
}

async function executeFullSyncCycle(dateFilter = null, targetEmployeeId = null, targetCompanyCode = null, isForce = false) {
    if (isSyncCycleExecuting) {
        logToUI(`⏳ Sync cycle is currently active. Please wait for current cycle to complete...`, 'warn');
        return;
    }
    isSyncCycleExecuting = true;

    try {
        const config = loadConfig();
        const intervalMin = config.pollIntervalMinutes || 15;
        
        emitProgress(5, 'Starting multi-company synchronizer cycle...');
        logToUI(`Starting multi-company synchronizer cycle...`, 'info');

        const deviceSummaries = [];
        let allPunches = [];
        let totalPushedAcrossAll = 0;
        let totalInsertedAcrossAll = 0;
        let totalSkippedAcrossAll = 0;
        let serverOk = true;

        // Health check HRMS server proactively
        try {
            const healthUrl = `${config.serverUrl.replace(/\/$/, '')}/api/health`;
            await axios.get(healthUrl, { timeout: 4000 });
            serverOk = true;
        } catch (healthErr) {
            serverOk = false;
            logToUI(`⚠️ Notice: HRMS health check failed at ${config.serverUrl} (${healthErr.message})`, 'warn');
        }

        let devList = config.devices || [];

        if (targetCompanyCode) {
            const normTarget = targetCompanyCode.trim().toUpperCase();
            const matchingDevices = devList.filter(
                d => (d.companyCode || '').trim().toUpperCase() === normTarget
            );
            if (matchingDevices.length > 0) {
                devList = matchingDevices;
            }
        }

        for (let dIdx = 0; dIdx < devList.length; dIdx++) {
            if (!isSyncRunning && !dateFilter && !isForce) break;
            const dev = devList[dIdx];

            const baseProg = Math.round((dIdx / devList.length) * 85);
            emitProgress(baseProg, `Contacting ${dev.deviceName} [${dev.companyCode || 'ALL'}]...`);

            const res = await syncSingleDevice(dev, config, dateFilter, targetEmployeeId, targetCompanyCode);
            deviceSummaries.push(res);

            if (res.pushedPunchesList && res.pushedPunchesList.length > 0) {
                allPunches = allPunches.concat(res.pushedPunchesList);
                totalPushedAcrossAll += res.punchesPushed;
                totalInsertedAcrossAll += res.insertedCount;
                totalSkippedAcrossAll += res.skippedCount;
            }
            if (res.serverReachable === false) {
                serverOk = false;
            }
        }

    emitProgress(100, 'Cycle completed.');
    setTimeout(() => emitProgress(0, 'Idle'), 2000);

    const uniqueEmployees = new Set(allPunches.map(p => p.deviceUserId)).size;
    const sortedDates = allPunches.map(p => new Date(p.recordTime)).sort((a, b) => a - b);
    
    const earliest = sortedDates.length ? sortedDates[0] : null;
    const latest = sortedDates.length ? sortedDates[sortedDates.length - 1] : null;
    
    const formatTime = (d) => d ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '--:--';
    const formatDate = (d) => d ? d.toLocaleDateString() : '';

    const recentFeed = allPunches
        .sort((a, b) => new Date(b.recordTime) - new Date(a.recordTime))
        .slice(0, 15);

    nextSyncTimestamp = Date.now() + intervalMin * 60 * 1000;

    if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('sync-summary-updated', {
            totalPushed: totalPushedAcrossAll,
            totalInserted: totalInsertedAcrossAll,
            totalSkipped: totalSkippedAcrossAll,
            batchCount: Math.ceil(totalPushedAcrossAll / 100),
            uniqueEmployees: uniqueEmployees,
            earliestTime: formatTime(earliest),
            latestTime: formatTime(latest),
            activeDate: earliest ? formatDate(earliest) : 'Last 48 Hours',
            lastCompletedAt: new Date().toLocaleTimeString(),
            serverOk: serverOk,
            devices: deviceSummaries,
            recentFeed: recentFeed,
            nextSyncTime: nextSyncTimestamp
        });
    }

    logToUI(`═══════════════════════════════════════════════`, 'info');
    logToUI(`📊 SUMMARY: ${totalPushedAcrossAll} verified (+${totalInsertedAcrossAll} new, ${totalSkippedAcrossAll} duplicate) | ${uniqueEmployees} staff active.`, 'success');
    logToUI(`═══════════════════════════════════════════════`, 'info');
    logToUI(`Cycle finished. Next auto-run in ${intervalMin} min.`, 'info');
    } finally {
        isSyncCycleExecuting = false;
    }
}

function startSyncLoop() {
    if (isSyncRunning) return;
    isSyncRunning = true;
    if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('sync-status-changed', true);
    }
    const config = loadConfig();
    const intervalMin = config.pollIntervalMinutes || 15;
    
    logToUI(`[AUTO-START] Multi-company sync loop active (Every ${intervalMin} min).`, 'success');

    executeFullSyncCycle(null, null, null, true);
    if (syncTimer) clearInterval(syncTimer);
    syncTimer = setInterval(() => executeFullSyncCycle(), intervalMin * 60 * 1000);
}

function createWindow() {
    mainWindow = new BrowserWindow({
        width: 1100,
        height: 840,
        minWidth: 940,
        minHeight: 680,
        title: 'Enterprise HRMS - Multi-Company ZKTeco Synchronizer',
        autoHideMenuBar: true,
        webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
            sandbox: true,
            webSecurity: true,
            allowRunningInsecureContent: false,
            preload: path.join(__dirname, 'preload.js')
        }
    });

    // Electron Security Navigation & Window Open Guards
    mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    mainWindow.webContents.on('will-navigate', (event, navigationUrl) => {
        try {
            const parsed = new URL(navigationUrl);
            if (parsed.protocol !== 'file:') {
                event.preventDefault();
            }
        } catch (_) {
            event.preventDefault();
        }
    });

    mainWindow.loadFile('index.html');

    mainWindow.webContents.once('did-finish-load', () => {
        startSyncLoop();
        mainWindow.webContents.send('sync-status-changed', true);
    });

    mainWindow.on('close', (event) => {
        if (!app.isQuitting) {
            event.preventDefault();
            mainWindow.hide();
        }
    });
}

function createTray() {
    const iconPath = path.join(__dirname, 'icon.png');
    try {
        tray = new Tray(fs.existsSync(iconPath) ? iconPath : process.execPath);
        const contextMenu = Menu.buildFromTemplate([
            { label: 'Open HRMS Synchronizer', click: () => { mainWindow.show(); mainWindow.focus(); } },
            { label: 'Sync Now (Force)', click: () => executeFullSyncCycle(null, null, null, true) },
            { type: 'separator' },
            { label: 'Exit Application', click: () => { app.isQuitting = true; app.quit(); } }
        ]);
        tray.setToolTip('ZKTeco Multi-Company HRMS Synchronizer');
        tray.setContextMenu(contextMenu);
        tray.on('double-click', () => { mainWindow.show(); mainWindow.focus(); });
    } catch (_) {}
}

app.whenReady().then(() => {
    createWindow();
    createTray();
});

ipcMain.handle('ping-device', async (event, { ip, port }) => {
    const p = parseInt(port, 10) || 4370;
    const zk = new ZKLib(ip, p, 10000, 5000);
    const start = Date.now();
    try {
        await zk.createSocket();
        const latency = Math.max(1, Date.now() - start);
        const logs = await zk.getAttendances();
        const count = logs && logs.data ? logs.data.length : (Array.isArray(logs) ? logs.length : 0);
        await zk.disconnect();
        return { success: true, count, latency, message: `Connected in ${latency}ms! Machine holds ${count} logs.` };
    } catch (err) {
        try { await zk.disconnect(); } catch (_) {}
        return { success: false, latency: 0, message: extractErrorMessage(err) };
    }
});

ipcMain.handle('get-config', () => loadConfig());
ipcMain.handle('save-config', (event, cfg) => {
    saveConfig(cfg);
    if (isSyncRunning) {
        isSyncRunning = false;
        clearInterval(syncTimer);
        startSyncLoop();
    }
    return true;
});

ipcMain.on('start-live-sync', () => startSyncLoop());

ipcMain.on('stop-live-sync', () => {
    isSyncRunning = false;
    if (syncTimer) clearInterval(syncTimer);
    if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('sync-status-changed', false);
    }
    logToUI('Live background sync paused.', 'warn');
});

ipcMain.on('force-sync-now', () => {
    if (isSyncCycleExecuting) {
        logToUI('⏳ Sync cycle is currently active. Please wait for current cycle to complete...', 'warn');
        return;
    }
    logToUI('Manual sync triggered via Sync Now button.', 'info');
    if (!isSyncRunning) {
        isSyncRunning = true;
        if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('sync-status-changed', true);
        }
    }
    executeFullSyncCycle(null, null, null, true);
});

ipcMain.on('run-range-sync', async (event, { start, end, employeeId, companyCode }) => {
    if (isSyncCycleExecuting) {
        logToUI('⏳ Sync cycle is currently active. Please wait for current cycle to complete...', 'warn');
        return;
    }
    const empTarget = employeeId ? employeeId.trim() : null;
    const compTarget = companyCode ? companyCode.trim() : null;
    const compDesc = compTarget ? `for Company [${compTarget}]` : `for ALL Companies`;
    const filterDesc = empTarget ? `Employee #${empTarget} (${compDesc})` : `ALL employees (${compDesc})`;
    
    logToUI(`Starting historical sync from ${start} to ${end} — ${filterDesc}...`, 'info');
    
    const filter = {
        start: new Date(`${start}T00:00:00+05:00`),
        end: new Date(`${end}T23:59:59+05:00`)
    };

    await executeFullSyncCycle(filter, empTarget, compTarget, true);
});