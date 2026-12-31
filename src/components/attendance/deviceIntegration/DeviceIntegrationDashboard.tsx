import React, { useState, useEffect } from 'react';
import { useAuth } from '../../../context/AuthContext.tsx';
import { useCompany } from '../../../context/CompanyContext.tsx';
import {
  AttendanceDevice,
  SiteConnector,
  DeviceSyncLog,
  DeviceUnmatchedPunch,
} from '../../../types/attendance.ts';
import { DeviceModal } from './DeviceModal.tsx';
import { ConnectorModal } from './ConnectorModal.tsx';
import { ResolveUnmatchedModal } from './ResolveUnmatchedModal.tsx';
import { SimulateModal } from './SimulateModal.tsx';
import {
  Cpu,
  Server,
  Activity,
  RefreshCw,
  Plus,
  Play,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Wifi,
  WifiOff,
  Clock,
  ShieldCheck,
  ShieldAlert,
  Search,
  Download,
  Copy,
  ExternalLink,
  Layers,
  ChevronRight,
  Terminal,
  Settings,
  Database,
  MapPin,
  Check,
} from 'lucide-react';

type ActiveTab = 'overview' | 'devices' | 'connectors' | 'logs' | 'unmatched' | 'rollout';

export const DeviceIntegrationDashboard: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompany } = useCompany();

  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [devices, setDevices] = useState<AttendanceDevice[]>([]);
  const [connectors, setConnectors] = useState<SiteConnector[]>([]);
  const [logs, setLogs] = useState<DeviceSyncLog[]>([]);
  const [unmatched, setUnmatched] = useState<DeviceUnmatchedPunch[]>([]);
  const [locationsList, setLocationsList] = useState<{ id: string; locationName: string }[]>([]);
  const [employeesList, setEmployeesList] = useState<{ id: string; employeeId: string; fullName: string; departmentName?: string }[]>([]);
  
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [testingDeviceId, setTestingDeviceId] = useState<string | null>(null);
  const [syncingDeviceId, setSyncingDeviceId] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Modal States
  const [isDeviceModalOpen, setIsDeviceModalOpen] = useState(false);
  const [editingDevice, setEditingDevice] = useState<AttendanceDevice | null>(null);
  const [isConnectorModalOpen, setIsConnectorModalOpen] = useState(false);
  const [isSimulateModalOpen, setIsSimulateModalOpen] = useState(false);
  const [selectedUnmatched, setSelectedUnmatched] = useState<DeviceUnmatchedPunch | null>(null);

  // Search & Filter
  const [deviceSearch, setDeviceSearch] = useState('');
  const [copiedKeyId, setCopiedKeyId] = useState<string | null>(null);

  const fetchData = async () => {
    try {
      setLoading(true);
      const companyParam = selectedCompany ? `?companyId=${selectedCompany.id}` : '';

      const results = await Promise.allSettled([
        authFetch(`/api/attendance/devices${companyParam}`),
        authFetch(`/api/attendance/connectors${companyParam}`),
        authFetch(`/api/attendance/devices/sync-logs${companyParam}`),
        authFetch(`/api/attendance/devices/unmatched${companyParam}`),
        authFetch(`/api/locations${companyParam}`),
        authFetch(`/api/employees${companyParam}`),
      ]);

      const [devRes, connRes, logRes, unmatchRes, locRes, empRes] = results;

      if (devRes.status === 'fulfilled' && devRes.value.ok) setDevices(await devRes.value.json());
      if (connRes.status === 'fulfilled' && connRes.value.ok) setConnectors(await connRes.value.json());
      if (logRes.status === 'fulfilled' && logRes.value.ok) setLogs(await logRes.value.json());
      if (unmatchRes.status === 'fulfilled' && unmatchRes.value.ok) setUnmatched(await unmatchRes.value.json());
      if (locRes.status === 'fulfilled' && locRes.value.ok) {
        const locData = await locRes.value.json();
        setLocationsList(Array.isArray(locData) ? locData : (locData.locations || locData.data || locData.items || []));
      }
      if (empRes.status === 'fulfilled' && empRes.value.ok) {
        const empData = await empRes.value.json();
        let emps = Array.isArray(empData)
          ? empData
          : (empData.employees || empData.data || empData.items || []);

        if (emps.length === 0) {
          try {
            const allEmpRes = await authFetch('/api/employees');
            if (allEmpRes.ok) {
              const allData = await allEmpRes.json();
              emps = Array.isArray(allData) ? allData : (allData.employees || allData.data || allData.items || []);
            }
          } catch (e) {
            console.warn('Fallback fetch for all employees:', e);
          }
        }

        setEmployeesList(emps.map((e: any) => ({
          id: e.id,
          employeeId: e.employeeId || e.employeeCode || 'EMP',
          fullName: e.fullName || `${e.firstName || ''} ${e.lastName || ''}`.trim() || 'Employee',
          departmentName: e.departmentName || e.department?.name,
          companyId: e.companyId,
          companyName: e.companyName,
        })));
      } else {
        // Direct fallback to /api/employees without filter
        try {
          const fallbackRes = await authFetch('/api/employees');
          if (fallbackRes.ok) {
            const fbData = await fallbackRes.json();
            const emps = Array.isArray(fbData) ? fbData : (fbData.employees || fbData.data || fbData.items || []);
            setEmployeesList(emps.map((e: any) => ({
              id: e.id,
              employeeId: e.employeeId || e.employeeCode || 'EMP',
              fullName: e.fullName || `${e.firstName || ''} ${e.lastName || ''}`.trim() || 'Employee',
              departmentName: e.departmentName || e.department?.name,
              companyId: e.companyId,
              companyName: e.companyName,
            })));
          }
        } catch (e) {
          console.warn('Direct fallback for employees failed:', e);
        }
      }
    } catch (err: any) {
      console.error('Error fetching device integration data:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [selectedCompany]);

  // Test single device connection
  const handleTestConnection = async (dev: AttendanceDevice) => {
    try {
      setTestingDeviceId(dev.id);
      const res = await authFetch(`/api/attendance/devices/${dev.id}/test-connection`, {
        method: 'POST',
      });
      const data = await res.json();
      if (data.success) {
        setActionMessage({
          type: 'success',
          text: `Connection to ${dev.deviceName} successful! Handshake latency: ${data.latencyMs}ms. ${data.info?.firmwareVersion ? `Firmware: ${data.info.firmwareVersion}` : ''}`,
        });
      } else {
        setActionMessage({
          type: 'error',
          text: `Connection test failed for ${dev.deviceName}: ${data.error}`,
        });
      }
      fetchData();
    } catch (err: any) {
      setActionMessage({ type: 'error', text: `Test failed: ${err.message}` });
    } finally {
      setTestingDeviceId(null);
    }
  };

  // Trigger manual sync
  const handleSyncNow = async (dev: AttendanceDevice) => {
    try {
      setSyncingDeviceId(dev.id);
      const res = await authFetch(`/api/attendance/devices/${dev.id}/sync`, {
        method: 'POST',
      });
      const data = await res.json();
      if (res.ok) {
        setActionMessage({
          type: 'success',
          text: data.message || `Sync completed for ${dev.deviceName}.`,
        });
      } else {
        setActionMessage({
          type: 'error',
          text: data.error || `Sync failed for ${dev.deviceName}.`,
        });
      }
      fetchData();
    } catch (err: any) {
      setActionMessage({ type: 'error', text: `Sync trigger error: ${err.message}` });
    } finally {
      setSyncingDeviceId(null);
    }
  };

  // Save device
  const handleSaveDevice = async (formData: any) => {
    const isEdit = Boolean(editingDevice);
    const url = isEdit ? `/api/attendance/devices/${editingDevice!.id}` : '/api/attendance/devices';
    const method = isEdit ? 'PUT' : 'POST';

    const res = await authFetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(formData),
    });

    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Failed to save device');
    }

    setActionMessage({
      type: 'success',
      text: `Biometric terminal ${formData.deviceName} ${isEdit ? 'updated' : 'registered'} successfully.`,
    });
    fetchData();
  };

  // Delete device
  const handleDeleteDevice = async (id: string, name: string) => {
    if (!window.confirm(`Are you sure you want to remove device "${name}"?`)) return;
    try {
      const res = await authFetch(`/api/attendance/devices/${id}`, { method: 'DELETE' });
      if (res.ok) {
        setActionMessage({ type: 'success', text: `Device ${name} removed.` });
        fetchData();
      }
    } catch (err: any) {
      setActionMessage({ type: 'error', text: err.message });
    }
  };

  // Save connector
  const handleSaveConnector = async (formData: any) => {
    const res = await authFetch('/api/attendance/connectors', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(formData),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Failed to create connector');
    }
    const data = await res.json();
    fetchData();
    return data;
  };

  // Delete connector
  const handleDeleteConnector = async (id: string, name: string) => {
    if (!window.confirm(`Are you sure you want to remove connector "${name}"?`)) return;
    try {
      const res = await authFetch(`/api/attendance/connectors/${id}`, { method: 'DELETE' });
      if (res.ok) {
        setActionMessage({ type: 'success', text: `Connector ${name} removed.` });
        fetchData();
      }
    } catch (err: any) {
      setActionMessage({ type: 'error', text: err.message });
    }
  };

  // Resolve unmatched punch
  const handleResolveUnmatched = async (unmatchedId: string, employeeId: string, note: string) => {
    const res = await authFetch(`/api/attendance/devices/unmatched/${unmatchedId}/resolve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetEmployeeId: employeeId, note }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Failed to resolve unmatched punch');
    }
    setActionMessage({
      type: 'success',
      text: 'Punch mapped and assigned to employee successfully. Daily attendance ledger updated.',
    });
    fetchData();
  };

  // Simulate punches
  const handleSimulatePunches = async (params: any) => {
    const res = await authFetch('/api/attendance/devices/simulate-punches', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...params,
        companyId: selectedCompany?.id,
      }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Simulation failed');
    }
    const data = await res.json();
    fetchData();
    return data;
  };

  // Copy API key helper
  const copyConnectorKey = (id: string, key: string) => {
    navigator.clipboard.writeText(key);
    setCopiedKeyId(id);
    setTimeout(() => setCopiedKeyId(null), 2000);
  };

  // Aggregate stats
  const totalDevices = devices.length;
  const activeDevices = devices.filter((d) => d.status === 'ACTIVE' && d.healthStatus !== 'ERROR').length;
  const totalConnectors = connectors.length;
  const onlineConnectors = connectors.filter((c) => c.status === 'ONLINE').length;
  const pendingUnmatchedCount = unmatched.filter((u) => u.status === 'PENDING').length;
  const totalPunchesSynced = devices.reduce((acc, d) => acc + (d.totalPunchesSynced || 0), 0);

  return (
    <div className="space-y-6">
      {/* Top Header Banner */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2.5 bg-indigo-50 text-indigo-600 rounded-xl">
              <Cpu className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900 tracking-tight">
                ZKTeco Biometric Device Integration
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Centralized multi-location sync across CL2010A, CL4000A, MB460/ID, and V2011 systems
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => {
              setRefreshing(true);
              fetchData();
            }}
            disabled={refreshing}
            className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-xl transition-colors flex items-center gap-1.5 shadow-2xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            Refresh Status
          </button>

          <button
            onClick={() => setIsSimulateModalOpen(true)}
            className="px-3.5 py-2 text-xs font-medium text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-xl transition-colors flex items-center gap-1.5 shadow-2xs"
          >
            <Play className="w-3.5 h-3.5 fill-indigo-600" />
            Simulate & Test Punches
          </button>

          <button
            onClick={() => {
              setEditingDevice(null);
              setIsDeviceModalOpen(true);
            }}
            className="px-4 py-2 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-xs transition-colors flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Biometric Terminal
          </button>
        </div>
      </div>

      {/* Action Notification Banner */}
      {actionMessage && (
        <div
          className={`p-4 rounded-xl border text-xs flex items-center justify-between ${
            actionMessage.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {actionMessage.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{actionMessage.text}</span>
          </div>
          <button
            onClick={() => setActionMessage(null)}
            className="text-slate-400 hover:text-slate-600 ml-4"
          >
            &times;
          </button>
        </div>
      )}

      {/* Stats Cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3.5">
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
          <span className="text-[11px] font-medium text-slate-500 uppercase tracking-wider block">
            Biometric Terminals
          </span>
          <div className="flex items-baseline justify-between mt-2">
            <span className="text-2xl font-bold text-slate-900">{totalDevices}</span>
            <span className="text-xs font-medium text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full">
              {activeDevices} Active
            </span>
          </div>
          <span className="text-[10px] text-slate-400 mt-1 block">CL2010A, CL4000A, MB460</span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
          <span className="text-[11px] font-medium text-slate-500 uppercase tracking-wider block">
            Site Connectors
          </span>
          <div className="flex items-baseline justify-between mt-2">
            <span className="text-2xl font-bold text-slate-900">{totalConnectors}</span>
            <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${onlineConnectors > 0 ? 'text-emerald-600 bg-emerald-50' : 'text-slate-500 bg-slate-100'}`}>
              {onlineConnectors} Online
            </span>
          </div>
          <span className="text-[10px] text-slate-400 mt-1 block">Location 3 & edge agents</span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
          <span className="text-[11px] font-medium text-slate-500 uppercase tracking-wider block">
            Sync Cycle Interval
          </span>
          <div className="flex items-baseline justify-between mt-2">
            <span className="text-2xl font-bold text-slate-900">30 <span className="text-xs font-normal text-slate-500">min</span></span>
            <span className="text-xs font-medium text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-full">
              Automated
            </span>
          </div>
          <span className="text-[10px] text-slate-400 mt-1 block">Scheduler worker active</span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
          <span className="text-[11px] font-medium text-slate-500 uppercase tracking-wider block">
            Punches Processed
          </span>
          <div className="flex items-baseline justify-between mt-2">
            <span className="text-2xl font-bold text-slate-900">{totalPunchesSynced.toLocaleString()}</span>
            <span className="text-xs font-medium text-slate-600 bg-slate-100 px-2 py-0.5 rounded-full">
              Layer 1
            </span>
          </div>
          <span className="text-[10px] text-slate-400 mt-1 block">Direct to attendance_punches</span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
          <span className="text-[11px] font-medium text-slate-500 uppercase tracking-wider block">
            Quarantine (Unmatched)
          </span>
          <div className="flex items-baseline justify-between mt-2">
            <span className="text-2xl font-bold text-amber-600">{pendingUnmatchedCount}</span>
            {pendingUnmatchedCount > 0 ? (
              <span className="text-xs font-medium text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full animate-pulse">
                Needs Mapping
              </span>
            ) : (
              <span className="text-xs font-medium text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full">
                All Matched
              </span>
            )}
          </div>
          <span className="text-[10px] text-slate-400 mt-1 block">Unrecognized badge IDs</span>
        </div>
      </div>

      {/* Tabs Navigation */}
      <div className="border-b border-slate-200 flex items-center gap-6 overflow-x-auto text-xs font-medium">
        <button
          onClick={() => setActiveTab('overview')}
          className={`pb-3 border-b-2 transition-colors flex items-center gap-1.5 ${
            activeTab === 'overview'
              ? 'border-indigo-600 text-indigo-600 font-semibold'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Activity className="w-4 h-4" />
          Overview & Architecture
        </button>

        <button
          onClick={() => setActiveTab('devices')}
          className={`pb-3 border-b-2 transition-colors flex items-center gap-1.5 ${
            activeTab === 'devices'
              ? 'border-indigo-600 text-indigo-600 font-semibold'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Cpu className="w-4 h-4" />
          Biometric Terminals ({devices.length})
        </button>

        <button
          onClick={() => setActiveTab('connectors')}
          className={`pb-3 border-b-2 transition-colors flex items-center gap-1.5 ${
            activeTab === 'connectors'
              ? 'border-indigo-600 text-indigo-600 font-semibold'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Server className="w-4 h-4" />
          Site Connectors ({connectors.length})
        </button>

        <button
          onClick={() => setActiveTab('logs')}
          className={`pb-3 border-b-2 transition-colors flex items-center gap-1.5 ${
            activeTab === 'logs'
              ? 'border-indigo-600 text-indigo-600 font-semibold'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Clock className="w-4 h-4" />
          Sync Audit Logs
        </button>

        <button
          onClick={() => setActiveTab('unmatched')}
          className={`pb-3 border-b-2 transition-colors flex items-center gap-1.5 ${
            activeTab === 'unmatched'
              ? 'border-amber-600 text-amber-600 font-semibold'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <ShieldAlert className="w-4 h-4" />
          Quarantine ({pendingUnmatchedCount})
        </button>

        <button
          onClick={() => setActiveTab('rollout')}
          className={`pb-3 border-b-2 transition-colors flex items-center gap-1.5 ${
            activeTab === 'rollout'
              ? 'border-indigo-600 text-indigo-600 font-semibold'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Terminal className="w-4 h-4" />
          Connector Agent & Rollout Guide
        </button>
      </div>

      {/* TAB 1: OVERVIEW & ARCHITECTURE */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* 3-Location Network Arrangement Visual Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Location 1 */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs relative overflow-hidden">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-blue-50 text-blue-700">
                  Location 1: Main Head Office
                </span>
                <span className="flex items-center gap-1 text-[11px] text-emerald-600 font-medium">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                  Direct TCP / VPN
                </span>
              </div>
              <p className="text-xs text-slate-600 mt-2.5 leading-relaxed">
                Biometric machines have network-accessible static IP addresses over corporate LAN / site-to-site VPN.
              </p>
              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                <span>Protocol: TCP Port 4370</span>
                <span className="font-semibold text-slate-800">
                  {devices.filter(d => d.locationName?.includes('1') || d.connectionType === 'DIRECT_TCP').length || 1} Terminals
                </span>
              </div>
            </div>

            {/* Location 2 */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs relative overflow-hidden">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700">
                  Location 2: Production Facility
                </span>
                <span className="flex items-center gap-1 text-[11px] text-emerald-600 font-medium">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                  Direct TCP / VPN
                </span>
              </div>
              <p className="text-xs text-slate-600 mt-2.5 leading-relaxed">
                Biometric machines have reachable IP addresses. Polled every 30 minutes by the automated background scheduler.
              </p>
              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                <span>Protocol: TCP Port 4370</span>
                <span className="font-semibold text-slate-800">
                  {devices.filter(d => d.locationName?.includes('2')).length || 1} Terminals
                </span>
              </div>
            </div>

            {/* Location 3 */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs relative overflow-hidden">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700">
                  Location 3: Branch / Warehouse
                </span>
                <span className="flex items-center gap-1 text-[11px] text-indigo-600 font-medium">
                  <span className="w-2 h-2 rounded-full bg-indigo-500"></span>
                  PC Agent (No Public IP)
                </span>
              </div>
              <p className="text-xs text-slate-600 mt-2.5 leading-relaxed">
                Machines are on local LAN connected to a local Windows PC. The PC runs the <strong>Site Connector Agent</strong>, which reads logs and pushes them outbound over secure HTTPS.
              </p>
              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                <span>Offline Disk Buffering: Active</span>
                <span className="font-semibold text-slate-800">
                  {onlineConnectors > 0 ? 'Agent Online' : 'Agent Configured'}
                </span>
              </div>
            </div>
          </div>

          {/* Data Flow Architecture Diagram */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs">
            <h3 className="text-sm font-bold text-slate-900 mb-1">
              End-to-End Biometric Ingestion & Single-Source Architecture
            </h3>
            <p className="text-xs text-slate-500 mb-6">
              All raw punches from ZKTeco terminals flow directly into Layer 1 (<code>attendance_punches</code>), triggering the authoritative Attendance Processing Engine without creating duplicate ledgers.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
              <div className="p-4 bg-slate-50 rounded-xl border border-slate-200">
                <div className="font-semibold text-slate-900 flex items-center gap-1.5 mb-1.5">
                  <span className="w-5 h-5 rounded-full bg-indigo-600 text-white flex items-center justify-center text-[10px]">1</span>
                  ZKTeco Hardware
                </div>
                <p className="text-slate-600 leading-relaxed text-[11px]">
                  <strong>CL2010A, CL4000A, MB460/ID</strong> capture fingerprint, face, or RFID card punches and store them in memory.
                </p>
              </div>

              <div className="p-4 bg-slate-50 rounded-xl border border-slate-200">
                <div className="font-semibold text-slate-900 flex items-center gap-1.5 mb-1.5">
                  <span className="w-5 h-5 rounded-full bg-indigo-600 text-white flex items-center justify-center text-[10px]">2</span>
                  Transport & Sync
                </div>
                <p className="text-slate-600 leading-relaxed text-[11px]">
                  Direct TCP socket (Loc 1 & 2), Site Connector Agent (Loc 3), or V2011 <code>AttLog.dat</code> pushes punch batches every 30 minutes.
                </p>
              </div>

              <div className="p-4 bg-slate-50 rounded-xl border border-slate-200">
                <div className="font-semibold text-slate-900 flex items-center gap-1.5 mb-1.5">
                  <span className="w-5 h-5 rounded-full bg-indigo-600 text-white flex items-center justify-center text-[10px]">3</span>
                  Raw Ingestion Layer
                </div>
                <p className="text-slate-600 leading-relaxed text-[11px]">
                  Stored in <code>attendance_punches</code>. 60-second duplicate filter prevents bounce. Unmatched employee IDs are quarantined.
                </p>
              </div>

              <div className="p-4 bg-slate-50 rounded-xl border border-slate-200">
                <div className="font-semibold text-slate-900 flex items-center gap-1.5 mb-1.5">
                  <span className="w-5 h-5 rounded-full bg-indigo-600 text-white flex items-center justify-center text-[10px]">4</span>
                  Attendance Ledger
                </div>
                <p className="text-slate-600 leading-relaxed text-[11px]">
                  <code>attendanceEngine.ts</code> pairs IN/OUT, calculates work hours, late/early flags, and writes to <code>daily_attendance</code>.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: BIOMETRIC TERMINALS */}
      {activeTab === 'devices' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
          <div className="p-4 border-b border-slate-200 flex flex-col md:flex-row items-center justify-between gap-3">
            <div className="relative w-full md:w-80">
              <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder="Search terminals by code, name, model, IP..."
                value={deviceSearch}
                onChange={(e) => setDeviceSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
              />
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  setEditingDevice(null);
                  setIsDeviceModalOpen(true);
                }}
                className="px-3.5 py-2 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-xs transition-colors flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Terminal
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider text-[10px]">
                  <th className="py-3 px-4">Terminal & Code</th>
                  <th className="py-3 px-4">Model & Firmware</th>
                  <th className="py-3 px-4">Location</th>
                  <th className="py-3 px-4">Network / Transport</th>
                  <th className="py-3 px-4">Health Status</th>
                  <th className="py-3 px-4">Last Sync</th>
                  <th className="py-3 px-4">Punches</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {devices.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-400">
                      No biometric terminals configured yet. Click "Add Terminal" to get started.
                    </td>
                  </tr>
                ) : (
                  devices
                    .filter(
                      (d) =>
                        d.deviceName.toLowerCase().includes(deviceSearch.toLowerCase()) ||
                        d.deviceCode.toLowerCase().includes(deviceSearch.toLowerCase()) ||
                        (d.deviceIp && d.deviceIp.includes(deviceSearch)) ||
                        d.model?.toLowerCase().includes(deviceSearch.toLowerCase())
                    )
                    .map((dev) => {
                      const isTesting = testingDeviceId === dev.id;
                      const isSyncing = syncingDeviceId === dev.id;

                      return (
                        <tr key={dev.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-3 px-4">
                            <div className="font-semibold text-slate-900">{dev.deviceName}</div>
                            <div className="font-mono text-[11px] text-indigo-600">{dev.deviceCode}</div>
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-medium text-slate-800">{dev.model || 'CL4000A'}</div>
                            <div className="text-[10px] text-slate-400">
                              {dev.firmwareVersion || 'Firmware v6.2.5.7'}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-slate-700">
                            {dev.locationName || 'General'}
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-mono text-[11px] text-slate-700">
                              {dev.deviceIp ? `${dev.deviceIp}:${dev.port || 4370}` : 'No IP (Edge Push)'}
                            </div>
                            <div className="text-[10px] text-slate-400">
                              {dev.connectionType === 'SITE_CONNECTOR'
                                ? `Connector: ${dev.connectorName || 'Assigned'}`
                                : dev.connectionType}
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            {dev.healthStatus === 'HEALTHY' ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-700">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                                Healthy
                              </span>
                            ) : dev.healthStatus === 'ERROR' ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-rose-50 text-rose-700">
                                <XCircle className="w-3 h-3 text-rose-500" />
                                Error
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-700">
                                Standby
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-slate-600">
                            {dev.lastSyncAt ? new Date(dev.lastSyncAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Never'}
                          </td>
                          <td className="py-3 px-4 font-semibold text-slate-800">
                            {(dev.totalPunchesSynced || 0).toLocaleString()}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              {dev.deviceIp && (
                                <button
                                  onClick={() => handleTestConnection(dev)}
                                  disabled={isTesting}
                                  title="Test TCP Socket Handshake"
                                  className="p-1.5 text-slate-600 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors text-[11px] font-medium flex items-center gap-1"
                                >
                                  <Wifi className={`w-3.5 h-3.5 ${isTesting ? 'animate-pulse text-indigo-600' : ''}`} />
                                  Ping
                                </button>
                              )}

                              <button
                                onClick={() => handleSyncNow(dev)}
                                disabled={isSyncing}
                                title="Trigger Sync Pass"
                                className="p-1.5 text-slate-600 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors text-[11px] font-medium flex items-center gap-1"
                              >
                                <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin text-emerald-600' : ''}`} />
                                Sync
                              </button>

                              <button
                                onClick={() => {
                                  setEditingDevice(dev);
                                  setIsDeviceModalOpen(true);
                                }}
                                className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
                              >
                                <Settings className="w-3.5 h-3.5" />
                              </button>

                              <button
                                onClick={() => handleDeleteDevice(dev.id, dev.deviceName)}
                                className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                              >
                                &times;
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: SITE CONNECTORS */}
      {activeTab === 'connectors' && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Site Attendance Connectors (Edge Agents)
              </h3>
              <p className="text-xs text-slate-500">
                Outbound-only synchronization agents for locations where biometric terminals do not have public IP addresses (e.g. Location 3 PC).
              </p>
            </div>
            <button
              onClick={() => setIsConnectorModalOpen(true)}
              className="px-3.5 py-2 text-xs font-medium text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-xs transition-colors flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Site Connector
            </button>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider text-[10px]">
                  <th className="py-3 px-4">Connector Code & Name</th>
                  <th className="py-3 px-4">Location</th>
                  <th className="py-3 px-4">Host Machine & OS</th>
                  <th className="py-3 px-4">Status & Heartbeat</th>
                  <th className="py-3 px-4">Sync Interval</th>
                  <th className="py-3 px-4">Assigned Devices</th>
                  <th className="py-3 px-4">API Key Token</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {connectors.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-400">
                      No site connectors registered yet. Click "Add Site Connector" to register your Location 3 PC agent.
                    </td>
                  </tr>
                ) : (
                  connectors.map((c) => {
                    const isOnline = c.status === 'ONLINE';
                    return (
                      <tr key={c.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900">{c.connectorName}</div>
                          <div className="font-mono text-[11px] text-slate-500">{c.connectorCode}</div>
                        </td>
                        <td className="py-3 px-4 text-slate-700">
                          {c.locationName || 'Location 3'}
                        </td>
                        <td className="py-3 px-4">
                          <div className="text-slate-800">{c.hostName || 'Windows PC'}</div>
                          <div className="text-[10px] text-slate-400">{c.osInfo || 'v1.0.0'}</div>
                        </td>
                        <td className="py-3 px-4">
                          {isOnline ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-700">
                              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                              Online ({c.lastHeartbeatAt ? new Date(c.lastHeartbeatAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Active'})
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-600">
                              <span className="w-2 h-2 rounded-full bg-slate-400"></span>
                              Standby / Offline
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-slate-700">
                          {c.syncIntervalMinutes || 30} mins
                        </td>
                        <td className="py-3 px-4 font-semibold text-slate-800">
                          {c.assignedDevicesCount || 0}
                        </td>
                        <td className="py-3 px-4 font-mono text-[11px] text-slate-500">
                          <div className="flex items-center gap-1.5">
                            <span>{c.apiKey.substring(0, 12)}...</span>
                            <button
                              onClick={() => copyConnectorKey(c.id, c.apiKey)}
                              title="Copy API Key"
                              className="p-1 hover:bg-slate-100 rounded text-slate-500 hover:text-slate-800"
                            >
                              {copiedKeyId === c.id ? (
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            onClick={() => handleDeleteConnector(c.id, c.connectorName)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                          >
                            &times;
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: SYNC AUDIT LOGS */}
      {activeTab === 'logs' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
          <div className="p-4 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">
              Biometric Synchronization Audit Log
            </h3>
            <span className="text-xs text-slate-500">Latest 100 sync events</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider text-[10px]">
                  <th className="py-3 px-4">Timestamp</th>
                  <th className="py-3 px-4">Channel & Source</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Fetched</th>
                  <th className="py-3 px-4">Inserted</th>
                  <th className="py-3 px-4">Duplicates Skipped</th>
                  <th className="py-3 px-4">Quarantined</th>
                  <th className="py-3 px-4">Notes / Error</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-400">
                      No sync logs recorded yet. Run a simulation or trigger a sync pass to view logs.
                    </td>
                  </tr>
                ) : (
                  logs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                        {new Date(log.startTime).toLocaleString()}
                      </td>
                      <td className="py-3 px-4">
                        <span className="font-semibold text-slate-800 block">
                          {log.deviceName || log.connectorName || 'System Scheduler'}
                        </span>
                        <span className="text-[10px] text-slate-400">{log.syncType}</span>
                      </td>
                      <td className="py-3 px-4">
                        {log.status === 'SUCCESS' ? (
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-700">
                            SUCCESS
                          </span>
                        ) : log.status === 'PARTIAL' ? (
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-50 text-amber-700">
                            PARTIAL
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-rose-50 text-rose-700">
                            FAILED
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-slate-700">{log.recordsFetched}</td>
                      <td className="py-3 px-4 font-semibold text-emerald-700">{log.recordsInserted}</td>
                      <td className="py-3 px-4 text-slate-500">{log.duplicatesSkipped}</td>
                      <td className="py-3 px-4 font-semibold text-amber-700">{log.unmatchedCount}</td>
                      <td className="py-3 px-4 text-slate-500 text-[11px] max-w-xs truncate">
                        {log.errorMessage || 'All records synced without errors'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 5: UNMATCHED PUNCHES QUARANTINE */}
      {activeTab === 'unmatched' && (
        <div className="space-y-4">
          <div className="bg-amber-50/70 border border-amber-200 rounded-2xl p-4 flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="text-xs text-amber-900">
              <h4 className="font-semibold">Unmatched Punch Quarantine Queue</h4>
              <p className="mt-0.5 text-amber-700">
                Punches where the biometric device badge/PIN was not found in the HRMS employee master are held here safely. You can map them to an employee, which will automatically insert them into <code>attendance_punches</code> and compute daily attendance.
              </p>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider text-[10px]">
                  <th className="py-3 px-4">Raw Badge / PIN</th>
                  <th className="py-3 px-4">Punch Time</th>
                  <th className="py-3 px-4">Terminal</th>
                  <th className="py-3 px-4">State</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Mapped Employee</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {unmatched.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-400">
                      No quarantined punches! All incoming biometric punches have matched valid HRMS employees.
                    </td>
                  </tr>
                ) : (
                  unmatched.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 font-mono font-bold text-slate-900">
                        {item.rawEmployeeRef}
                      </td>
                      <td className="py-3 px-4 text-slate-700">
                        {new Date(item.punchTime).toLocaleString()}
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        {item.deviceName || 'Terminal'}
                      </td>
                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-slate-100 text-slate-700">
                          {item.punchType}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        {item.status === 'PENDING' ? (
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-50 text-amber-700">
                            PENDING
                          </span>
                        ) : item.status === 'RESOLVED' ? (
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-700">
                            RESOLVED
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-600">
                            IGNORED
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-slate-700">
                        {item.employeeName ? `${item.employeeCode} - ${item.employeeName}` : '—'}
                      </td>
                      <td className="py-3 px-4 text-right">
                        {item.status === 'PENDING' && (
                          <button
                            onClick={() => setSelectedUnmatched(item)}
                            className="px-3 py-1.5 text-xs font-medium text-white bg-amber-600 hover:bg-amber-700 rounded-lg shadow-2xs transition-colors"
                          >
                            Assign to Employee
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 6: CONNECTOR AGENT & ROLLOUT GUIDE */}
      {activeTab === 'rollout' && (
        <div className="space-y-6">
          {/* Quick Header */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Step-by-Step Implementation & Batch File Setup Guide
              </h3>
              <p className="text-xs text-slate-600 mt-1">
                Follow the 5 segments below to configure the ZKTeco machines, prepare the Windows batch files, and verify connectivity.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const cfg = JSON.stringify(
                    {
                      serverUrl: window.location.origin,
                      apiKey: connectors[0]?.apiKey || 'zk_sec_REPLACE_WITH_YOUR_KEY',
                      syncIntervalMinutes: 30,
                      heartbeatIntervalMinutes: 5,
                      localBufferFile: './punch_buffer.json',
                      v2011Sync: {
                        enabled: false,
                        attLogFilePath: 'C:\\Program Files (x86)\\ZKTeco\\Fingerprint Attendance System V2011\\AttLog.dat',
                      },
                      devices: devices.map((d) => ({
                        deviceCode: d.deviceCode,
                        deviceName: d.deviceName,
                        deviceIp: d.deviceIp || '192.168.1.201',
                        port: d.port || 4370,
                        model: d.model || 'CL4000A',
                        commPassword: d.commPassword || '0',
                      })),
                    },
                    null,
                    2
                  );
                  const blob = new Blob([cfg], { type: 'application/json' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = 'config.json';
                  a.click();
                  URL.revokeObjectURL(url);
                }}
                className="px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                Download config.json
              </button>

              <button
                type="button"
                onClick={() => {
                  const batContent = `@echo off\ntitle ZKTeco Connectivity Test & Diagnostic Tool\ncolor 0F\ncls\necho ==============================================================\necho Enterprise HRMS - ZKTeco Connectivity Verification\necho Step-by-Step Segment Verification\necho ==============================================================\necho.\n\nwhere node >nul 2>nul\nif %ERRORLEVEL% NEQ 0 (\n    echo [ERROR] Node.js is not installed or not in PATH!\n    echo Please install Node.js (v18+) from https://nodejs.org\n    echo After installing, restart this batch file.\n    echo.\n    pause\n    exit /b 1\n)\n\nnode diagnostic.js\n\necho.\necho ==============================================================\necho Test run complete. Press any key to close this window.\necho ==============================================================\npause >nul\n`;
                  const blob = new Blob([batContent], { type: 'text/plain' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = 'test-connectivity.bat';
                  a.click();
                  URL.revokeObjectURL(url);
                }}
                className="px-3 py-2 text-xs font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-xl transition-colors flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                Download test-connectivity.bat
              </button>

              <button
                type="button"
                onClick={() => {
                  const batContent = `@echo off\ntitle ZKTeco Site Attendance Connector Agent\necho ==============================================================\necho Enterprise HRMS - ZKTeco Site Attendance Connector\necho Supporting Models: CL2010A, CL4000A, MB460/ID, and V2011\necho ==============================================================\n\nif not exist config.json (\n    echo [NOTICE] config.json not found! Copying config.json.example to config.json...\n    copy config.json.example config.json\n    echo Please edit config.json to insert your Server URL and API Key before proceeding.\n    pause\n    notepad config.json\n)\n\necho Starting agent daemon...\nnode agent.js\npause\n`;
                  const blob = new Blob([batContent], { type: 'text/plain' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = 'run-agent.bat';
                  a.click();
                  URL.revokeObjectURL(url);
                }}
                className="px-3 py-2 text-xs font-medium text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-xl transition-colors flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                Download run-agent.bat
              </button>
            </div>
          </div>

          {/* 5-Step Segment Implementation Walkthrough */}
          <div className="space-y-4">
            {/* Step 1: Physical Machine IP & Comm Settings */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
              <div className="flex items-start gap-3">
                <span className="w-7 h-7 rounded-full bg-indigo-600 text-white font-bold text-xs flex items-center justify-center shrink-0">
                  1
                </span>
                <div className="space-y-2 flex-1">
                  <div className="flex items-center justify-between">
                    <h4 className="font-bold text-slate-900 text-sm">
                      Segment 1: Configure Network on the Physical ZKTeco Terminal
                    </h4>
                    <span className="text-[11px] font-medium text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-full">
                      Physical Terminal Setup
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    On the physical biometric machine keypad (CL2010A, CL4000A, or MB460/ID), press <strong>[Menu]</strong> &rarr; <strong>[Comm.]</strong> &rarr; <strong>[Ethernet]</strong> and configure the following exact settings:
                  </p>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 pt-1 text-xs">
                    <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-200">
                      <span className="text-slate-400 block text-[10px] uppercase font-bold">IP Address</span>
                      <span className="font-mono font-semibold text-slate-800">192.168.1.201</span>
                      <span className="text-[10px] text-slate-400 block">(Or local static LAN IP)</span>
                    </div>
                    <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-200">
                      <span className="text-slate-400 block text-[10px] uppercase font-bold">Subnet Mask</span>
                      <span className="font-mono font-semibold text-slate-800">255.255.255.0</span>
                    </div>
                    <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-200">
                      <span className="text-slate-400 block text-[10px] uppercase font-bold">TCP Port</span>
                      <span className="font-mono font-semibold text-slate-800">4370</span>
                      <span className="text-[10px] text-slate-400 block">(ZKTeco Default)</span>
                    </div>
                    <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-200">
                      <span className="text-slate-400 block text-[10px] uppercase font-bold">Comm Key / Password</span>
                      <span className="font-mono font-semibold text-slate-800">0</span>
                      <span className="text-[10px] text-slate-400 block">(Default: 0)</span>
                    </div>
                  </div>
                  <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl text-[11px] text-blue-900 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0" />
                    <span><strong>Checking Verification:</strong> Plug an ethernet cable into the machine. Open Command Prompt on your local PC and type <code>ping 192.168.1.201</code>. If you get 4 replies, Segment 1 is successful!</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Step 2: Register Terminal in HRMS */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
              <div className="flex items-start gap-3">
                <span className="w-7 h-7 rounded-full bg-indigo-600 text-white font-bold text-xs flex items-center justify-center shrink-0">
                  2
                </span>
                <div className="space-y-2 flex-1">
                  <div className="flex items-center justify-between">
                    <h4 className="font-bold text-slate-900 text-sm">
                      Segment 2: Register Terminal in HRMS Admin
                    </h4>
                    <span className="text-[11px] font-medium text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full">
                      HRMS Dashboard
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    In the HRMS menu, navigate to <strong>Attendance & Time &rarr; Device Integration (ZKTeco) &rarr; Biometric Terminals</strong> and click <strong>Add Terminal</strong>.
                  </p>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs">
                    <div className="p-2 bg-slate-50 rounded-lg"><strong>Device Code:</strong> ZK-LOC3-01</div>
                    <div className="p-2 bg-slate-50 rounded-lg"><strong>Model:</strong> CL2010A / CL4000A / MB460/ID</div>
                    <div className="p-2 bg-slate-50 rounded-lg"><strong>IP Address:</strong> 192.168.1.201</div>
                    <div className="p-2 bg-slate-50 rounded-lg"><strong>Connection Type:</strong> Site Connector</div>
                  </div>
                  <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl text-[11px] text-blue-900 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0" />
                    <span><strong>Checking Verification:</strong> Click the <strong>Ping</strong> button next to the device row. If the system reports latency (e.g. 15ms), the connection is confirmed!</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Step 3: Generate Site Connector API Key */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
              <div className="flex items-start gap-3">
                <span className="w-7 h-7 rounded-full bg-indigo-600 text-white font-bold text-xs flex items-center justify-center shrink-0">
                  3
                </span>
                <div className="space-y-2 flex-1">
                  <div className="flex items-center justify-between">
                    <h4 className="font-bold text-slate-900 text-sm">
                      Segment 3: Register Site Connector & Copy API Key
                    </h4>
                    <span className="text-[11px] font-medium text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full">
                      Site Security
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Click the <strong>Site Connectors</strong> tab &rarr; <strong>Add Site Connector</strong>. Name it (e.g. <em>Location 3 Windows PC Agent</em>). Copy the generated token starting with <code>zk_sec_...</code>.
                  </p>
                  <div className="p-3 bg-slate-50 rounded-xl font-mono text-xs text-slate-700 flex items-center justify-between border border-slate-200">
                    <span>Active Key: <strong>{connectors[0]?.apiKey || 'zk_sec_xxxxxxxxxxxxxxxxxxxxxxxx'}</strong></span>
                    {connectors[0] && (
                      <button
                        onClick={() => copyConnectorKey(connectors[0].id, connectors[0].apiKey)}
                        className="px-2.5 py-1 text-xs bg-slate-900 text-white rounded-lg flex items-center gap-1"
                      >
                        {copiedKeyId === connectors[0].id ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                        {copiedKeyId === connectors[0].id ? 'Copied' : 'Copy'}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Step 4: Batch File Preparation & Diagnostic Check */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
              <div className="flex items-start gap-3">
                <span className="w-7 h-7 rounded-full bg-indigo-600 text-white font-bold text-xs flex items-center justify-center shrink-0">
                  4
                </span>
                <div className="space-y-2 flex-1">
                  <div className="flex items-center justify-between">
                    <h4 className="font-bold text-slate-900 text-sm">
                      Segment 4: Prepare the Windows Batch Files on Location 3 PC
                    </h4>
                    <span className="text-[11px] font-medium text-amber-600 bg-amber-50 px-2 py-0.5 rounded-full">
                      Edge PC Setup
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    On the Windows PC at Location 3:
                  </p>
                  <ol className="list-decimal list-inside text-xs text-slate-700 space-y-1.5 pl-1">
                    <li>Create folder <code>C:\ZKTecoConnector</code></li>
                    <li>Copy <code>agent.js</code>, <code>diagnostic.js</code>, <code>run-agent.bat</code>, <code>test-connectivity.bat</code>, and <code>config.json</code> into that folder.</li>
                    <li>
                      <strong>Double-click <code>test-connectivity.bat</code></strong>. This runs the automated 5-point audit:
                      <div className="mt-1 p-2 bg-slate-900 text-emerald-400 font-mono text-[11px] rounded-lg">
                        ✔ [PASS] Segment 1: Node.js runtime valid (v20.x)<br />
                        ✔ [PASS] Segment 2: config.json validation passed<br />
                        ✔ [PASS] Segment 3: HRMS Cloud Server authenticated (200 OK)<br />
                        ✔ [PASS] Segment 4: Terminal MB460 (192.168.1.201:4370) reachable in 12ms<br />
                        ✔ [PASS] Segment 5: Attendance sync protocol ready
                      </div>
                    </li>
                    <li>
                      Once all segments pass, <strong>double-click <code>run-agent.bat</code></strong>. It will begin polling punches every 30 minutes and sending heartbeats every 5 minutes!
                    </li>
                  </ol>
                </div>
              </div>
            </div>

            {/* Step 5: Verification in Attendance Ledger */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
              <div className="flex items-start gap-3">
                <span className="w-7 h-7 rounded-full bg-emerald-600 text-white font-bold text-xs flex items-center justify-center shrink-0">
                  5
                </span>
                <div className="space-y-2 flex-1">
                  <div className="flex items-center justify-between">
                    <h4 className="font-bold text-slate-900 text-sm">
                      Segment 5: Verification & End-to-End Attendance Proof
                    </h4>
                    <span className="text-[11px] font-medium text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full">
                      Live Verification
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    To verify that punches are successfully reaching the HRMS:
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
                      <strong>Check 1: Raw Punches (Layer 1)</strong>
                      <p className="text-slate-500 mt-1">Go to Attendance &rarr; Raw Punches. Verify the punches show with source <code>BIOMETRIC</code>.</p>
                    </div>
                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
                      <strong>Check 2: Daily Attendance (Layer 3)</strong>
                      <p className="text-slate-500 mt-1">Go to Daily Attendance. Check that <code>actual_in</code> and <code>actual_out</code> and total worked hours are computed.</p>
                    </div>
                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
                      <strong>Check 3: Quarantine Queue</strong>
                      <p className="text-slate-500 mt-1">Check the Quarantine tab. If any unknown badge was punched, map it to an employee in 1 click.</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modals */}
      <DeviceModal
        isOpen={isDeviceModalOpen}
        onClose={() => {
          setIsDeviceModalOpen(false);
          setEditingDevice(null);
        }}
        onSave={handleSaveDevice}
        device={editingDevice}
        locationsList={locationsList}
        connectorsList={connectors}
        companyId={selectedCompany?.id || ''}
      />

      <ConnectorModal
        isOpen={isConnectorModalOpen}
        onClose={() => setIsConnectorModalOpen(false)}
        onSave={handleSaveConnector}
        locationsList={locationsList}
        companyId={selectedCompany?.id || ''}
      />

      <ResolveUnmatchedModal
        isOpen={Boolean(selectedUnmatched)}
        onClose={() => setSelectedUnmatched(null)}
        unmatchedRecord={selectedUnmatched}
        onResolve={handleResolveUnmatched}
        employeesList={employeesList}
      />

      <SimulateModal
        isOpen={isSimulateModalOpen}
        onClose={() => setIsSimulateModalOpen(false)}
        devicesList={devices.map(d => ({ id: d.id, deviceName: d.deviceName, model: d.model }))}
        onSimulate={handleSimulatePunches}
      />
    </div>
  );
};
