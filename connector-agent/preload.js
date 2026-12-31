const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  pingDevice: (args) => ipcRenderer.invoke('ping-device', args),
  getConfig: () => ipcRenderer.invoke('get-config'),
  saveConfig: (cfg) => ipcRenderer.invoke('save-config', cfg),
  startLiveSync: () => ipcRenderer.send('start-live-sync'),
  stopLiveSync: () => ipcRenderer.send('stop-live-sync'),
  forceSyncNow: () => ipcRenderer.send('force-sync-now'),
  runRangeSync: (args) => ipcRenderer.send('run-range-sync', args),
  onLogMessage: (cb) => ipcRenderer.on('log-message', (event, val) => cb(event, val)),
  onSyncStatusChanged: (cb) => ipcRenderer.on('sync-status-changed', (event, val) => cb(event, val)),
  onSyncProgressUpdate: (cb) => ipcRenderer.on('sync-progress-update', (event, val) => cb(event, val)),
  onSyncSummaryUpdated: (cb) => ipcRenderer.on('sync-summary-updated', (event, val) => cb(event, val)),
});
