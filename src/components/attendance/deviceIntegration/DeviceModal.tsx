import React, { useState, useEffect } from 'react';
import { AttendanceDevice, BiometricModel, DeviceConnectionType } from '../../../types/attendance.ts';
import { X, Cpu, Server, MapPin, Key, Wifi, HelpCircle } from 'lucide-react';

interface DeviceModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (deviceData: any) => Promise<void>;
  device?: AttendanceDevice | null;
  locationsList: { id: string; locationName: string }[];
  connectorsList: { id: string; connectorName: string; locationId?: string | null }[];
  companyId: string;
}

export const DeviceModal: React.FC<DeviceModalProps> = ({
  isOpen,
  onClose,
  onSave,
  device,
  locationsList,
  connectorsList,
  companyId,
}) => {
  const [formData, setFormData] = useState({
    deviceCode: '',
    deviceName: '',
    locationId: '',
    model: 'CL4000A' as BiometricModel,
    deviceIp: '',
    port: 4370,
    commPassword: '0',
    connectionType: 'SITE_CONNECTOR' as DeviceConnectionType,
    siteConnectorId: '',
    syncIntervalMinutes: 30,
    serialNumber: '',
    deviceLocationNote: '',
  });

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (device) {
      setFormData({
        deviceCode: device.deviceCode,
        deviceName: device.deviceName,
        locationId: device.locationId,
        model: device.model || 'CL4000A',
        deviceIp: device.deviceIp || '',
        port: device.port || 4370,
        commPassword: device.commPassword || '0',
        connectionType: device.connectionType || 'SITE_CONNECTOR',
        siteConnectorId: device.siteConnectorId || '',
        syncIntervalMinutes: device.syncIntervalMinutes || 30,
        serialNumber: device.serialNumber || '',
        deviceLocationNote: device.deviceLocationNote || '',
      });
    } else {
      setFormData({
        deviceCode: `ZK-${Math.floor(1000 + Math.random() * 9000)}`,
        deviceName: '',
        locationId: locationsList[0]?.id || '',
        model: 'CL4000A',
        deviceIp: '',
        port: 4370,
        commPassword: '0',
        connectionType: 'SITE_CONNECTOR',
        siteConnectorId: connectorsList[0]?.id || '',
        syncIntervalMinutes: 30,
        serialNumber: '',
        deviceLocationNote: '',
      });
    }
    setError(null);
  }, [device, isOpen, locationsList, connectorsList]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.deviceCode || !formData.deviceName || !formData.locationId) {
      setError('Please fill in all required fields (Device Code, Name, Location).');
      return;
    }

    try {
      setSaving(true);
      setError(null);
      await onSave({
        ...formData,
        companyId,
        port: Number(formData.port),
        syncIntervalMinutes: Number(formData.syncIntervalMinutes),
        siteConnectorId: formData.siteConnectorId || null,
        deviceIp: formData.deviceIp ? formData.deviceIp.trim() : null,
      });
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to save device');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-xl w-full overflow-hidden my-8 animate-in fade-in zoom-in-95 duration-150">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-indigo-50 text-indigo-600 rounded-xl">
              <Cpu className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-semibold text-slate-800 text-lg">
                {device ? 'Edit Biometric Terminal' : 'Add Biometric Terminal'}
              </h3>
              <p className="text-xs text-slate-500">
                Configure ZKTeco device parameters and communication channels
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-xl">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Device Code <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={formData.deviceCode}
                onChange={(e) => setFormData({ ...formData, deviceCode: e.target.value.toUpperCase() })}
                placeholder="e.g. ZK-LOC1-01"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Device Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={formData.deviceName}
                onChange={(e) => setFormData({ ...formData, deviceName: e.target.value })}
                placeholder="e.g. Main Gate Turnstile 1"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Biometric Model <span className="text-rose-500">*</span>
              </label>
              <select
                value={formData.model}
                onChange={(e) => setFormData({ ...formData, model: e.target.value as BiometricModel })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-hidden bg-white"
              >
                <option value="CL4000A">ZKTeco CL4000A (Color Fingerprint / RFID)</option>
                <option value="CL2010A">ZKTeco CL2010A (Classic Fingerprint)</option>
                <option value="MB460/ID">ZKTeco MB460/ID (Multi-Biometric Face / Finger)</option>
                <option value="GENERIC_ZK">Generic ZKTeco Standalone Device</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Assigned Location <span className="text-rose-500">*</span>
              </label>
              <select
                required
                value={formData.locationId}
                onChange={(e) => setFormData({ ...formData, locationId: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-hidden bg-white"
              >
                <option value="">Select Location</option>
                {locationsList.map((loc) => (
                  <option key={loc.id} value={loc.id}>
                    {loc.locationName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Connection Channel <span className="text-rose-500">*</span>
              </label>
              <select
                value={formData.connectionType}
                onChange={(e) => setFormData({ ...formData, connectionType: e.target.value as DeviceConnectionType })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-hidden bg-white"
              >
                <option value="SITE_CONNECTOR">Site Connector Agent (Recommended for Loc 3 & Remote)</option>
                <option value="DIRECT_TCP">Direct Socket Poll (For Loc 1 & 2 Accessible IP)</option>
                <option value="ADMS_PUSH">ADMS Cloud Push (MB460/ID Direct HTTP)</option>
                <option value="V2011_SYNC">V2011 Software Sync (att2000.mdb / AttLog.dat)</option>
              </select>
            </div>

            {formData.connectionType === 'SITE_CONNECTOR' && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Assign to Site Connector
                </label>
                <select
                  value={formData.siteConnectorId}
                  onChange={(e) => setFormData({ ...formData, siteConnectorId: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-hidden bg-white"
                >
                  <option value="">Select Connector Agent</option>
                  {connectorsList.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.connectorName}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Device IP Address (LAN)
              </label>
              <input
                type="text"
                value={formData.deviceIp}
                onChange={(e) => setFormData({ ...formData, deviceIp: e.target.value })}
                placeholder="192.168.1.201"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                TCP Port (Default: 4370)
              </label>
              <input
                type="number"
                value={formData.port}
                onChange={(e) => setFormData({ ...formData, port: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Comm Password / Key
              </label>
              <input
                type="text"
                value={formData.commPassword}
                onChange={(e) => setFormData({ ...formData, commPassword: e.target.value })}
                placeholder="0"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
              />
              <p className="text-[10px] text-slate-400 mt-0.5">ZKTeco default is 0</p>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Sync Interval (Minutes)
              </label>
              <input
                type="number"
                min={5}
                max={120}
                value={formData.syncIntervalMinutes}
                onChange={(e) => setFormData({ ...formData, syncIntervalMinutes: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Terminal Serial Number (Optional)
            </label>
            <input
              type="text"
              value={formData.serialNumber}
              onChange={(e) => setFormData({ ...formData, serialNumber: e.target.value })}
              placeholder="e.g. BKE4190827103"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Installation Notes / Location Description
            </label>
            <input
              type="text"
              value={formData.deviceLocationNote}
              onChange={(e) => setFormData({ ...formData, deviceLocationNote: e.target.value })}
              placeholder="e.g. Wall mounted next to Production Floor entrance turnstile"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
            />
          </div>

          <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-xl transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-xs transition-colors flex items-center gap-2 disabled:opacity-50"
            >
              {saving ? 'Saving...' : device ? 'Update Terminal' : 'Register Terminal'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
