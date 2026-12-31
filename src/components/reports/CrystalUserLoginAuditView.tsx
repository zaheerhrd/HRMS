import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Printer,
  Download,
  ArrowLeft,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Building2,
  Lock,
  Key,
  Users,
  CheckCircle2,
  XCircle,
  FileSpreadsheet,
  RefreshCw,
  Eye,
  FileCheck,
  Filter,
  Calendar,
  AlertTriangle,
  Laptop,
  Globe,
  Radio,
  Clock,
  UserCheck,
  UserX,
} from 'lucide-react';
import * as XLSX from '../../utils/excelAdapter.ts';
import { useAuth } from '../../context/AuthContext';
import { exportElementToPDF } from '../../utils/pdfExport';
import { formatDate } from '../../utils/dateUtils';
import { formatStatusLabel } from '../../utils/uiLabels';

interface CrystalUserLoginAuditViewProps {
  initialDatePreset?: 'ALL' | 'TODAY' | '7D' | '30D' | 'CUSTOM';
  initialStartDate?: string;
  initialEndDate?: string;
  initialStatus?: string;
  initialUserId?: string;
  initialSearch?: string;
  initialShowKpiBand?: boolean;
  initialShowSignatures?: boolean;
  initialShowWatermark?: boolean;
  onBack?: () => void;
}

export interface LoginAuditItem {
  id: string;
  userId: string | null;
  email: string;
  fullName: string;
  employeeCode: string;
  departmentName: string;
  designationName: string;
  roleName: string;
  status: string;
  failureReason: string | null;
  ipAddress: string;
  userAgent: string | null;
  deviceInfo: string;
  sessionRef: string | null;
  createdAt: string;
}

export interface LoginAuditReportResponse {
  timestamp: string;
  company: {
    id: string;
    name: string;
    code: string;
    legalName: string;
  };
  summary: {
    totalAttempts: number;
    successfulLogins: number;
    failedAttempts: number;
    lockedAccounts: number;
    passwordResets: number;
    uniqueUsersCount: number;
    uniqueIpsCount: number;
    activeSessionsCount: number;
  };
  usersList: Array<{
    id: string;
    email: string;
    fullName: string;
  }>;
  logs: LoginAuditItem[];
}

function resolveInitialLoginDates(preset: 'ALL' | 'TODAY' | '7D' | '30D' | 'CUSTOM'): { start: string; end: string } {
  const today = new Date().toISOString().split('T')[0];
  if (preset === 'TODAY') return { start: today, end: today };
  if (preset === '7D') {
    const d = new Date();
    d.setDate(d.getDate() - 7);
    return { start: d.toISOString().split('T')[0], end: today };
  }
  if (preset === '30D') {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return { start: d.toISOString().split('T')[0], end: today };
  }
  return { start: '', end: '' };
}

export const CrystalUserLoginAuditView: React.FC<CrystalUserLoginAuditViewProps> = ({
  initialDatePreset = '30D',
  initialStartDate,
  initialEndDate,
  initialStatus = 'ALL',
  initialUserId = 'ALL',
  initialSearch = '',
  initialShowKpiBand = true,
  initialShowSignatures = true,
  initialShowWatermark = true,
  onBack,
}) => {
  const { authFetch, currentUser } = useAuth();
  const printSheetRef = useRef<HTMLDivElement>(null);

  // Data states
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [reportData, setReportData] = useState<LoginAuditReportResponse | null>(null);
  const [exportingPDF, setExportingPDF] = useState<boolean>(false);

  const defaultDates = resolveInitialLoginDates(initialDatePreset);

  // Filters
  const [datePreset, setDatePreset] = useState<'ALL' | 'TODAY' | '7D' | '30D' | 'CUSTOM'>(initialDatePreset);
  const [startDate, setStartDate] = useState<string>(initialStartDate !== undefined ? initialStartDate : defaultDates.start);
  const [endDate, setEndDate] = useState<string>(initialEndDate !== undefined ? initialEndDate : defaultDates.end);
  const [selectedStatus, setSelectedStatus] = useState<string>(initialStatus || 'ALL');
  const [selectedUserId, setSelectedUserId] = useState<string>(initialUserId || 'ALL');
  const [searchTerm, setSearchTerm] = useState<string>(initialSearch);

  // Customization Toggles
  const [showKpiBand, setShowKpiBand] = useState<boolean>(initialShowKpiBand);
  const [showSignatures, setShowSignatures] = useState<boolean>(initialShowSignatures);
  const [showWatermark, setShowWatermark] = useState<boolean>(initialShowWatermark);

  // Handle Preset Change
  const handlePresetChange = (preset: 'ALL' | 'TODAY' | '7D' | '30D') => {
    setDatePreset(preset);
    const resolved = resolveInitialLoginDates(preset);
    setStartDate(resolved.start);
    setEndDate(resolved.end);
  };

  // Fetch report data from API
  const fetchReportData = async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (startDate) params.append('startDate', startDate);
      if (endDate) params.append('endDate', endDate);
      if (selectedStatus && selectedStatus !== 'ALL') params.append('status', selectedStatus);
      if (selectedUserId && selectedUserId !== 'ALL') params.append('userId', selectedUserId);
      if (searchTerm.trim()) params.append('search', searchTerm.trim());
      params.append('limit', '500');

      const url = `/api/admin/security/login-audit-register?${params.toString()}`;
      const res = await (authFetch ? authFetch(url) : fetch(url));

      if (res.ok) {
        const data = await res.json();
        setReportData(data);
      } else {
        const err = await res.json().catch(() => ({}));
        setError(err.error || 'Failed to retrieve login audit register from security subsystem.');
      }
    } catch (e: any) {
      console.error('Error fetching login audit register:', e);
      setError('Communication error while querying login audit ledger.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReportData();
  }, [startDate, endDate, selectedStatus, selectedUserId]);

  // Client-side quick filtering by search term
  const filteredLogs = useMemo(() => {
    if (!reportData?.logs) return [];
    if (!searchTerm.trim()) return reportData.logs;
    const q = searchTerm.toLowerCase().trim();
    return reportData.logs.filter((log) =>
      log.email.toLowerCase().includes(q) ||
      log.fullName.toLowerCase().includes(q) ||
      log.employeeCode.toLowerCase().includes(q) ||
      log.ipAddress.toLowerCase().includes(q) ||
      log.departmentName.toLowerCase().includes(q) ||
      log.roleName.toLowerCase().includes(q) ||
      (log.failureReason && log.failureReason.toLowerCase().includes(q))
    );
  }, [reportData?.logs, searchTerm]);

  // Summary counts based on filtered items
  const summary = useMemo(() => {
    const list = filteredLogs;
    const total = list.length;
    const success = list.filter((r) => r.status === 'SUCCESS').length;
    const failed = list.filter((r) => r.status === 'FAILED').length;
    const locked = list.filter((r) => r.status === 'LOCKED').length;
    const resets = list.filter((r) => r.status === 'PASSWORD_RESET').length;
    const uniqueUsers = new Set(list.map((r) => r.email.toLowerCase())).size;
    const uniqueIps = new Set(list.map((r) => r.ipAddress)).size;

    return {
      total,
      success,
      failed,
      locked,
      resets,
      uniqueUsers,
      uniqueIps,
      activeSessions: reportData?.summary?.activeSessionsCount || 0,
    };
  }, [filteredLogs, reportData?.summary?.activeSessionsCount]);

  // Handle PDF Export
  const handleExportPDF = async () => {
    const el = document.getElementById('crystal-login-audit-sheet');
    if (!el) return;
    setExportingPDF(true);
    try {
      const auditDate = new Date().toISOString().split('T')[0];
      await exportElementToPDF({
        title: 'User Login Audit Register (SEC-LOG-01)',
        element: el,
        filename: `CPI_User_Login_Audit_Register_SEC-LOG-01_${auditDate}.pdf`,
        orientation: 'landscape',
        companyName: reportData?.company?.name,
      });
    } catch (err) {
      console.error('Failed to export login audit PDF:', err);
    } finally {
      setExportingPDF(false);
    }
  };

  // Handle Excel Export
  const handleExportExcel = () => {
    if (!reportData || filteredLogs.length === 0) return;

    const rows = filteredLogs.map((log, index) => ({
      'Sr #': index + 1,
      'Timestamp (PKT)': new Date(log.createdAt).toLocaleString('en-US', {
        year: 'numeric',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true,
      }),
      'Employee Code': log.employeeCode,
      'Full Name': log.fullName,
      'User Email': log.email,
      'Department': log.departmentName,
      'Designation': log.designationName,
      'Assigned Role': log.roleName,
      'Login Status': log.status,
      'Client IP Address': log.ipAddress,
      'Platform & Device': log.deviceInfo,
      'Failure Reason / Remarks': log.failureReason || 'Normal Authentication',
      'Session Reference': log.sessionRef || 'N/A',
    }));

    const ws = XLSX.utils.json_to_sheet(rows);

    // Auto-fit column widths
    const colWidths = [
      { wch: 6 },
      { wch: 22 },
      { wch: 14 },
      { wch: 22 },
      { wch: 26 },
      { wch: 20 },
      { wch: 20 },
      { wch: 20 },
      { wch: 14 },
      { wch: 16 },
      { wch: 22 },
      { wch: 32 },
      { wch: 36 },
    ];
    ws['!cols'] = colWidths;

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Login Audit Register');
    const dateStr = new Date().toISOString().split('T')[0];
    XLSX.writeFile(wb, `CPI_User_Login_Audit_Register_${dateStr}.xlsx`);
  };

  return (
    <div className="space-y-4">
      {/* ======================================================== */}
      {/* 1. TOP INTERACTIVE TOOLBAR (Screen Only - Hidden in Print) */}
      {/* ======================================================== */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs print:hidden space-y-4">
        {/* Row 1: Breadcrumb, Title & Primary Actions */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {onBack && (
              <button
                onClick={onBack}
                className="p-2 hover:bg-slate-100 rounded-lg text-slate-600 transition-colors cursor-pointer"
                title="Return to Reports Hub"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
            )}
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-indigo-100 text-indigo-800 border border-indigo-200">
                  SEC-LOG-01
                </span>
                <span className="text-xs text-slate-400 font-mono">v2.4</span>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                  STRICTLY CONFIDENTIAL
                </span>
              </div>
              <h1 className="text-base font-bold text-slate-900 mt-0.5">
                Official User Login & System Access Audit Register
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() => fetchReportData()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>

            <button
              onClick={handleExportExcel}
              disabled={loading || filteredLogs.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg shadow-2xs transition-colors cursor-pointer disabled:opacity-50"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Export Excel</span>
            </button>

            <button
              onClick={handleExportPDF}
              disabled={loading || exportingPDF || filteredLogs.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold rounded-lg shadow-2xs transition-colors cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{exportingPDF ? 'Generating PDF...' : 'Download PDF'}</span>
            </button>

            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 hover:bg-black text-white text-xs font-semibold rounded-lg shadow-2xs transition-colors cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print A4</span>
            </button>
          </div>
        </div>

        {/* Row 2: Filtering Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-3 pt-3 border-t border-slate-100 items-center">
          {/* Preset Buttons */}
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
            {(['TODAY', '7D', '30D', 'ALL'] as const).map((preset) => (
              <button
                key={preset}
                onClick={() => handlePresetChange(preset)}
                className={`flex-1 py-1 text-[11px] font-bold rounded transition-colors cursor-pointer ${
                  datePreset === preset
                    ? 'bg-white text-indigo-700 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {preset}
              </button>
            ))}
          </div>

          {/* Date Range Inputs */}
          <div className="flex items-center gap-1.5">
            <input
              type="date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                setDatePreset('ALL');
              }}
              className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 text-slate-800"
            />
            <span className="text-slate-400 text-xs">to</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                setDatePreset('ALL');
              }}
              className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 text-slate-800"
            />
          </div>

          {/* Status Filter */}
          <div>
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-800"
            >
              <option value="ALL">All Statuses (Success & Failed)</option>
              <option value="SUCCESS">Success Logins Only</option>
              <option value="FAILED">Failed Attempts Only</option>
              <option value="LOCKED">Account Lockouts Only</option>
              <option value="PASSWORD_RESET">Password Resets Only</option>
            </select>
          </div>

          {/* User Filter Dropdown */}
          <div>
            <select
              value={selectedUserId}
              onChange={(e) => setSelectedUserId(e.target.value)}
              className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-800"
            >
              <option value="ALL">All System Accounts ({reportData?.usersList?.length || 0})</option>
              {reportData?.usersList?.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.fullName} ({u.email})
                </option>
              ))}
            </select>
          </div>

          {/* Quick Search */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-slate-400" />
            <input
              type="text"
              placeholder="Search user, code, IP, reason..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>
        </div>

        {/* Row 3: Customization Checkboxes */}
        <div className="flex items-center gap-4 text-xs text-slate-600 pt-1">
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={showKpiBand}
              onChange={(e) => setShowKpiBand(e.target.checked)}
              className="rounded text-indigo-600 focus:ring-0"
            />
            <span>Summary KPI Ribbon</span>
          </label>
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={showSignatures}
              onChange={(e) => setShowSignatures(e.target.checked)}
              className="rounded text-indigo-600 focus:ring-0"
            />
            <span>Institutional Sign-Off Ledger</span>
          </label>
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={showWatermark}
              onChange={(e) => setShowWatermark(e.target.checked)}
              className="rounded text-indigo-600 focus:ring-0"
            />
            <span>Confidential Watermark</span>
          </label>
        </div>
      </div>

      {/* Error Banner */}
      {error && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Loading Skeleton */}
      {loading && (
        <div className="bg-white p-12 rounded-xl border border-slate-200 text-center space-y-3">
          <RefreshCw className="w-8 h-8 text-indigo-600 animate-spin mx-auto" />
          <p className="text-xs text-slate-600 font-medium">
            Extracting immutable user login records and security audit logs...
          </p>
        </div>
      )}

      {/* ======================================================== */}
      {/* 2. CRYSTAL PRINTABLE SHEET CONTAINER (A4 Landscape Print)*/}
      {/* ======================================================== */}
      {!loading && reportData && (
        <div
          id="crystal-login-audit-sheet"
          ref={printSheetRef}
          className="bg-white p-6 rounded-xl border border-slate-300 shadow-sm print:p-0 print:border-none print:shadow-none space-y-5 relative overflow-hidden"
          style={{ minWidth: '950px' }}
        >
          {/* Watermark */}
          {showWatermark && (
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none opacity-[0.03] select-none">
              <span className="text-8xl font-black text-slate-900 tracking-widest uppercase rotate-[-25deg]">
                CONFIDENTIAL AUDIT
              </span>
            </div>
          )}

          {/* Letterhead & Institutional Document Control Box */}
          <div className="border-b-2 border-slate-900 pb-3 flex items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 bg-slate-900 text-white rounded flex items-center justify-center font-black text-xs tracking-wider">
                  CPI
                </div>
                <div>
                  <h1 className="text-base font-black text-slate-900 tracking-tight leading-tight">
                    CONTINENTAL PLASTIC INDUSTRIES (PVT) LTD.
                  </h1>
                  <p className="text-[10px] font-semibold tracking-wider text-slate-600 uppercase">
                    ENTERPRISE CYBER SECURITY & ACCESS GOVERNANCE • PERSONNEL SYSTEM MONITORING
                  </p>
                </div>
              </div>
              <h2 className="text-sm font-extrabold text-indigo-950 uppercase tracking-wide mt-2">
                OFFICIAL USER LOGIN & SYSTEM ACCESS AUDIT REGISTER
              </h2>
            </div>

            {/* Document Control Box */}
            <div className="border border-slate-800 rounded p-2 text-right bg-slate-50 min-w-[210px] shadow-2xs">
              <div className="text-[9px] font-mono text-slate-500 font-bold">
                DOC FORM: <span className="text-slate-900">SEC-LOG-01 (v2.4)</span>
              </div>
              <div className="text-[9px] font-mono text-rose-700 font-bold uppercase tracking-wider">
                CLASSIFICATION: STRICTLY CONFIDENTIAL
              </div>
              <div className="text-[9px] font-mono text-slate-600">
                AUDIT REF: <span className="text-slate-900 font-bold">SEC-LOG-{new Date().toISOString().slice(0, 10).replace(/-/g, '')}</span>
              </div>
              <div className="text-[9px] font-mono text-slate-500 mt-0.5">
                GENERATED: {new Date().toLocaleString('en-US', { hour12: true })}
              </div>
            </div>
          </div>

          {/* Scope & Date Range Metadata Strip */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-[11px] bg-slate-50 p-2.5 rounded border border-slate-200">
            <div>
              <span className="text-slate-500 font-medium block">Audit Period Scope:</span>
              <span className="font-bold text-slate-900">
                {startDate ? `${startDate} to ${endDate || 'Present'}` : 'All Recorded History'}
              </span>
            </div>
            <div>
              <span className="text-slate-500 font-medium block">Status Filter:</span>
              <span className="font-bold text-indigo-700 uppercase">
                {selectedStatus === 'ALL' ? 'All (Success & Failed)' : selectedStatus}
              </span>
            </div>
            <div>
              <span className="text-slate-500 font-medium block">Target Account Scope:</span>
              <span className="font-bold text-slate-900 truncate block">
                {selectedUserId === 'ALL'
                  ? `All Accounts (${reportData.usersList?.length || 0})`
                  : reportData.usersList?.find((u) => u.id === selectedUserId)?.fullName || 'Selected User'}
              </span>
            </div>
            <div className="text-right md:text-left">
              <span className="text-slate-500 font-medium block">Total Filtered Events:</span>
              <span className="font-extrabold text-slate-900 font-mono">
                {filteredLogs.length} Records Extracted
              </span>
            </div>
          </div>

          {/* ======================================================== */}
          {/* Summary KPI Ribbon                                       */}
          {/* ======================================================== */}
          {showKpiBand && (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2 text-center">
              <div className="p-2.5 bg-slate-50 border border-slate-200 rounded">
                <span className="text-[10px] text-slate-500 font-bold uppercase block tracking-wider">
                  Total Attempts
                </span>
                <span className="text-base font-black text-slate-900 font-mono">
                  {summary.total}
                </span>
              </div>

              <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded">
                <span className="text-[10px] text-emerald-800 font-bold uppercase block tracking-wider">
                  Successful
                </span>
                <span className="text-base font-black text-emerald-700 font-mono">
                  {summary.success}
                </span>
              </div>

              <div className="p-2.5 bg-rose-50 border border-rose-200 rounded">
                <span className="text-[10px] text-rose-800 font-bold uppercase block tracking-wider">
                  Failed Attempts
                </span>
                <span className="text-base font-black text-rose-700 font-mono">
                  {summary.failed}
                </span>
              </div>

              <div className="p-2.5 bg-amber-50 border border-amber-200 rounded">
                <span className="text-[10px] text-amber-800 font-bold uppercase block tracking-wider">
                  Account Locks
                </span>
                <span className="text-base font-black text-amber-700 font-mono">
                  {summary.locked}
                </span>
              </div>

              <div className="p-2.5 bg-indigo-50 border border-indigo-200 rounded">
                <span className="text-[10px] text-indigo-800 font-bold uppercase block tracking-wider">
                  Unique Users
                </span>
                <span className="text-base font-black text-indigo-700 font-mono">
                  {summary.uniqueUsers}
                </span>
              </div>

              <div className="p-2.5 bg-purple-50 border border-purple-200 rounded">
                <span className="text-[10px] text-purple-800 font-bold uppercase block tracking-wider">
                  Unique IP Sources
                </span>
                <span className="text-base font-black text-purple-700 font-mono">
                  {summary.uniqueIps}
                </span>
              </div>
            </div>
          )}

          {/* ======================================================== */}
          {/* Institutional Crystal Data Table                         */}
          {/* ======================================================== */}
          <div className="border border-slate-300 rounded overflow-hidden">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-900 text-white text-[10px] uppercase font-bold tracking-wider">
                  <th className="px-2 py-2 border-r border-slate-700 text-center w-10">Sr #</th>
                  <th className="px-2.5 py-2 border-r border-slate-700 w-36">Timestamp (PKT)</th>
                  <th className="px-3 py-2 border-r border-slate-700 w-52">User Identity & Code</th>
                  <th className="px-2.5 py-2 border-r border-slate-700 w-44">Department & Designation</th>
                  <th className="px-2.5 py-2 border-r border-slate-700 w-36">Assigned Role</th>
                  <th className="px-2 py-2 border-r border-slate-700 text-center w-24">Status</th>
                  <th className="px-2.5 py-2 border-r border-slate-700 text-center w-28">Client IP</th>
                  <th className="px-2.5 py-2 border-r border-slate-700 w-36">Platform / Device</th>
                  <th className="px-3 py-2">Security Diagnosis & Remarks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-[11px]">
                {filteredLogs.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="p-8 text-center text-slate-500 bg-slate-50">
                      No user login audit events match the specified date range and filter criteria.
                    </td>
                  </tr>
                ) : (
                  filteredLogs.map((log, index) => {
                    const isSuccess = log.status === 'SUCCESS';
                    const isFailed = log.status === 'FAILED';
                    const isLocked = log.status === 'LOCKED';
                    const isReset = log.status === 'PASSWORD_RESET';

                    return (
                      <tr
                        key={log.id}
                        className={`hover:bg-slate-50 transition-colors ${
                          index % 2 === 1 ? 'bg-slate-50/60' : 'bg-white'
                        }`}
                      >
                        {/* Sr # */}
                        <td className="px-2 py-1.5 border-r border-slate-200 text-center font-mono text-[10px] text-slate-500">
                          {index + 1}
                        </td>

                        {/* Timestamp */}
                        <td className="px-2.5 py-1.5 border-r border-slate-200 font-mono text-[10px] text-slate-700 whitespace-nowrap">
                          {formatDate(log.createdAt)}{' '}
                          <span className="text-slate-500">
                            {new Date(log.createdAt).toLocaleTimeString('en-US', {
                              hour: '2-digit',
                              minute: '2-digit',
                              second: '2-digit',
                              hour12: true,
                            })}
                          </span>
                        </td>

                        {/* User Identity */}
                        <td className="px-3 py-1.5 border-r border-slate-200">
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold text-slate-900 leading-tight">
                              {log.fullName}
                            </span>
                            {log.employeeCode && log.employeeCode !== 'SYS-USER' && (
                              <span className="px-1.5 py-0.2 bg-slate-200 text-slate-800 rounded text-[9px] font-mono font-bold">
                                {log.employeeCode}
                              </span>
                            )}
                          </div>
                          <span className="text-[10px] text-slate-500 font-mono block truncate">
                            {log.email}
                          </span>
                        </td>

                        {/* Department & Designation */}
                        <td className="px-2.5 py-1.5 border-r border-slate-200">
                          <span className="font-semibold text-slate-800 block truncate leading-tight">
                            {log.departmentName}
                          </span>
                          <span className="text-[10px] text-slate-500 block truncate">
                            {log.designationName}
                          </span>
                        </td>

                        {/* Assigned Role */}
                        <td className="px-2.5 py-1.5 border-r border-slate-200 text-[10px] text-slate-700">
                          <span className="font-medium">{log.roleName}</span>
                        </td>

                        {/* Status Badge */}
                        <td className="px-2 py-1.5 border-r border-slate-200 text-center whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 rounded text-[9px] font-extrabold uppercase tracking-wider inline-flex items-center gap-1 ${
                              isSuccess
                                ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                                : isFailed
                                ? 'bg-rose-100 text-rose-800 border border-rose-300'
                                : isLocked
                                ? 'bg-amber-100 text-amber-800 border border-amber-300'
                                : isReset
                                ? 'bg-blue-100 text-blue-800 border border-blue-300'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {isSuccess && <CheckCircle2 className="w-2.5 h-2.5 text-emerald-700" />}
                            {isFailed && <XCircle className="w-2.5 h-2.5 text-rose-700" />}
                            {isLocked && <Lock className="w-2.5 h-2.5 text-amber-700" />}
                            <span>{formatStatusLabel(log.status)}</span>
                          </span>
                        </td>

                        {/* IP Address */}
                        <td className="px-2.5 py-1.5 border-r border-slate-200 text-center font-mono text-[10px] text-indigo-900 font-semibold whitespace-nowrap">
                          {log.ipAddress}
                        </td>

                        {/* Device / Platform */}
                        <td className="px-2.5 py-1.5 border-r border-slate-200 text-[10px] text-slate-600 truncate">
                          {log.deviceInfo}
                        </td>

                        {/* Failure Reason / Remarks */}
                        <td className="px-3 py-1.5 text-[10px]">
                          {log.failureReason ? (
                            <span className="text-rose-700 font-medium">
                              {log.failureReason}
                            </span>
                          ) : isSuccess ? (
                            <span className="text-emerald-700 font-medium">
                              Authorized Session Established
                            </span>
                          ) : (
                            <span className="text-slate-500">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* ======================================================== */}
          {/* Institutional 4-Box Attestation & Sign-off Ledger        */}
          {/* ======================================================== */}
          {showSignatures && (
            <div className="pt-4 border-t-2 border-slate-800 mt-6 page-break-inside-avoid">
              <div className="text-[10px] font-bold text-slate-700 uppercase tracking-wider mb-2">
                INSTITUTIONAL CYBER SECURITY AUDIT VERIFICATION & FORMAL SIGN-OFF LEDGER:
              </div>
              <div className="grid grid-cols-4 gap-3 text-center">
                <div className="border border-slate-300 rounded p-2.5 bg-slate-50/50">
                  <div className="h-10 border-b border-dashed border-slate-300 flex items-end justify-center pb-1">
                    <span className="text-[9px] text-slate-400 italic">Signature & Date Stamp</span>
                  </div>
                  <div className="mt-1.5">
                    <span className="font-bold text-[10px] text-slate-900 block">
                      Security & Access Auditor
                    </span>
                    <span className="text-[9px] text-slate-500">Cyber Security Division</span>
                  </div>
                </div>

                <div className="border border-slate-300 rounded p-2.5 bg-slate-50/50">
                  <div className="h-10 border-b border-dashed border-slate-300 flex items-end justify-center pb-1">
                    <span className="text-[9px] text-slate-400 italic">Signature & Date Stamp</span>
                  </div>
                  <div className="mt-1.5">
                    <span className="font-bold text-[10px] text-slate-900 block">
                      IT Infrastructure Manager
                    </span>
                    <span className="text-[9px] text-slate-500">Systems & Network Directorate</span>
                  </div>
                </div>

                <div className="border border-slate-300 rounded p-2.5 bg-slate-50/50">
                  <div className="h-10 border-b border-dashed border-slate-300 flex items-end justify-center pb-1">
                    <span className="text-[9px] text-slate-400 italic">Signature & Date Stamp</span>
                  </div>
                  <div className="mt-1.5">
                    <span className="font-bold text-[10px] text-slate-900 block">
                      Compliance & HR Operations
                    </span>
                    <span className="text-[9px] text-slate-500">Corporate HR Directorate</span>
                  </div>
                </div>

                <div className="border border-slate-300 rounded p-2.5 bg-slate-50/50">
                  <div className="h-10 border-b border-dashed border-slate-300 flex items-end justify-center pb-1">
                    <span className="text-[9px] text-slate-400 italic">Signature & Official Seal</span>
                  </div>
                  <div className="mt-1.5">
                    <span className="font-bold text-[10px] text-slate-900 block">
                      Managing Director / CEO
                    </span>
                    <span className="text-[9px] text-slate-500">Executive Governance</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Footer Note */}
          <div className="text-[9px] text-slate-400 flex items-center justify-between pt-2 border-t border-slate-200">
            <span>
              CONTINENTAL PLASTIC INDUSTRIES (PVT) LTD. • SEC-LOG-01 (v2.4) • Generated via CPI HRMS Security Governance System
            </span>
            <span className="font-mono">
              Audit Page: 1 of 1 • System Integrity Verified
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
