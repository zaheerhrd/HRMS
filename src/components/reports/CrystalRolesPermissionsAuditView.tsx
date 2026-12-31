import React, { useState, useEffect, useRef } from 'react';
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
} from 'lucide-react';
import * as XLSX from '../../utils/excelAdapter.ts';
import { useAuth } from '../../context/AuthContext';
import { exportElementToPDF } from '../../utils/pdfExport';
import { formatDate } from '../../utils/dateUtils';

interface CrystalRolesPermissionsAuditViewProps {
  initialRole?: string;
  initialDepartment?: string;
  initialSearch?: string;
  initialShowKpiBand?: boolean;
  initialShowLegend?: boolean;
  initialShowSignatures?: boolean;
  initialShowWatermark?: boolean;
  onBack?: () => void;
}

export const CrystalRolesPermissionsAuditView: React.FC<CrystalRolesPermissionsAuditViewProps> = ({
  initialRole = 'ALL',
  initialDepartment = 'ALL',
  initialSearch = '',
  initialShowKpiBand = true,
  initialShowLegend = true,
  initialShowSignatures = true,
  initialShowWatermark = true,
  onBack,
}) => {
  const { authFetch, user } = useAuth();
  const printSheetRef = useRef<HTMLDivElement>(null);

  // Data states
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [matrixData, setMatrixData] = useState<any>(null);
  const [exportingPDF, setExportingPDF] = useState<boolean>(false);

  // Filters & Toggles
  const [selectedRole, setSelectedRole] = useState<string>(initialRole || 'ALL');
  const [selectedDepartment, setSelectedDepartment] = useState<string>(initialDepartment || 'ALL');
  const [searchTerm, setSearchTerm] = useState<string>(initialSearch);
  const [showKpiBand, setShowKpiBand] = useState<boolean>(initialShowKpiBand);
  const [showLegend, setShowLegend] = useState<boolean>(initialShowLegend);
  const [showSignatures, setShowSignatures] = useState<boolean>(initialShowSignatures);
  const [showWatermark, setShowWatermark] = useState<boolean>(initialShowWatermark);

  // Fetch complete audit matrix from backend
  const fetchAuditMatrix = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await (authFetch
        ? authFetch('/api/admin/security/permissions-audit-matrix')
        : fetch('/api/admin/security/permissions-audit-matrix'));

      if (res.ok) {
        const data = await res.json();
        setMatrixData(data);
      } else {
        const err = await res.json().catch(() => ({}));
        setError(err.error || 'Failed to retrieve permissions audit matrix from security subsystem.');
      }
    } catch (e: any) {
      console.error('Error fetching security audit matrix:', e);
      setError('Communication error while querying security audit ledger.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAuditMatrix();
  }, []);

  // Filtered dataset
  const filteredUsers = React.useMemo(() => {
    if (!matrixData?.users) return [];
    return matrixData.users.filter((u: any) => {
      // Role filter
      if (selectedRole !== 'ALL') {
        const hasRole = u.roles?.some((r: any) => r.roleCode === selectedRole || r.roleId === selectedRole);
        const matchesPrimary = u.primaryRoleCode === selectedRole;
        if (!hasRole && !matchesPrimary) return false;
      }
      // Department filter
      if (selectedDepartment !== 'ALL') {
        if (u.departmentName !== selectedDepartment) return false;
      }
      // Search filter
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase().trim();
        const matchesCode = (u.employeeCode || '').toLowerCase().includes(q);
        const matchesName = (u.employeeName || u.fullName || '').toLowerCase().includes(q);
        const matchesEmail = (u.email || '').toLowerCase().includes(q);
        const matchesRole = (u.primaryRoleName || '').toLowerCase().includes(q);
        const matchesDesig = (u.designationName || '').toLowerCase().includes(q);
        if (!matchesCode && !matchesName && !matchesEmail && !matchesRole && !matchesDesig) {
          return false;
        }
      }
      return true;
    });
  }, [matrixData, selectedRole, selectedDepartment, searchTerm]);

  // Unique departments for filter dropdown
  const departmentOptions = React.useMemo(() => {
    if (!matrixData?.users) return [];
    const depts = new Set<string>();
    matrixData.users.forEach((u: any) => {
      if (u.departmentName && u.departmentName !== 'N/A') depts.add(u.departmentName);
    });
    return Array.from(depts).sort();
  }, [matrixData]);

  // Print handler
  const handlePrint = () => {
    window.print();
  };

  // High-fidelity PDF Download
  const handleDownloadPDF = async () => {
    if (!printSheetRef.current || !matrixData) return;
    try {
      setExportingPDF(true);
      await exportElementToPDF({
        element: printSheetRef.current,
        title: 'Roles_Permissions_Audit_Matrix_SEC-AUD-01',
        filename: `CPI_Security_Permissions_Audit_Matrix_${new Date().toISOString().split('T')[0]}.pdf`,
        orientation: 'landscape',
        companyName: 'Continental Plastic Industries (Pvt) Ltd.',
        scale: 1.75,
        fitToPage: false,
      });
    } catch (err: any) {
      console.warn('PDF export encountered issue, opening print dialog:', err);
      window.print();
    } finally {
      setExportingPDF(false);
    }
  };

  // Excel Spreadsheet Export
  const handleExportExcel = () => {
    if (!matrixData?.users) return;

    const modules = matrixData.modules || [];
    const exportRows = filteredUsers.map((u: any, idx: number) => {
      const row: Record<string, any> = {
        'Sr #': idx + 1,
        'Employee ID': u.employeeCode || 'N/A',
        'Full Name': u.employeeName || u.fullName,
        'Official Email': u.email,
        'Designation': u.designationName || 'N/A',
        'Department': u.departmentName || 'N/A',
        'Primary Role': u.primaryRoleName,
        'Is Super Admin': u.isSuperAdmin ? 'YES' : 'NO',
        'Account Status': u.isActive ? 'Active' : 'Inactive',
        'Total Permissions': u.totalPermissions,
      };

      // Add each module's access
      for (const mod of modules) {
        const ma = u.moduleAccess?.[mod.key];
        if (u.isSuperAdmin) {
          row[`${mod.label} (Access)`] = 'FULL (Wildcard)';
        } else if (!ma || !ma.hasAccess) {
          row[`${mod.label} (Access)`] = 'NONE';
        } else {
          const perms = [];
          if (ma.canView) perms.push('View');
          if (ma.canCreate) perms.push('Create');
          if (ma.canEdit) perms.push('Edit');
          if (ma.canDelete) perms.push('Delete');
          row[`${mod.label} (Access)`] = perms.join(', ') || 'Partial';
        }
      }

      return row;
    });

    const worksheet = XLSX.utils.json_to_sheet(exportRows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Permissions_Audit');
    XLSX.writeFile(
      workbook,
      `CPI_Roles_Permissions_Audit_SEC-AUD-01_${new Date().toISOString().split('T')[0]}.xlsx`
    );
  };

  const stats = matrixData?.stats || {
    totalUsers: 0,
    superAdminsCount: 0,
    administrativeUsersCount: 0,
    activeUsersCount: 0,
    totalRolesCount: 0,
    totalSystemPermissions: 0,
  };

  const modulesList = matrixData?.modules || [];

  return (
    <div className="min-h-screen bg-slate-100/90 text-slate-800 pb-16 font-sans">
      {/* 1. CRYSTAL REPORTS STICKY TOOLBAR (Hidden in Print) */}
      <div className="sticky top-0 z-30 bg-slate-900 text-white shadow-md border-b border-slate-800 print:hidden">
        <div className="max-w-[1400px] mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          {/* Left: Navigation & Title */}
          <div className="flex items-center gap-3">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                title="Return to reports hub"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </button>
            )}
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded text-[10px] font-bold tracking-wider uppercase bg-emerald-600 text-white flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3" />
                  Crystal Security Engine
                </span>
                <h1 className="text-sm font-bold tracking-tight text-white">
                  Roles & Permissions Audit Matrix (SEC-AUD-01)
                </h1>
              </div>
              <p className="text-[11px] text-slate-400">
                Authoritative user-by-user module privilege & cyber access control audit ledger.
              </p>
            </div>
          </div>

          {/* Center: Search & Quick Filters */}
          <div className="flex items-center gap-2 flex-wrap">
            {/* Search */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search user / code / role..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-8 pr-3 py-1.5 bg-slate-800 border border-slate-700 rounded-lg text-xs text-white placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-indigo-400 w-44 sm:w-52"
              />
            </div>

            {/* Role Filter */}
            <select
              value={selectedRole}
              onChange={(e) => setSelectedRole(e.target.value)}
              className="px-2.5 py-1.5 bg-slate-800 border border-slate-700 rounded-lg text-xs text-white focus:outline-none focus:ring-1 focus:ring-indigo-400 cursor-pointer"
            >
              <option value="ALL">All Roles ({matrixData?.roles?.length || 0})</option>
              {matrixData?.roles?.map((r: any) => (
                <option key={r.id} value={r.roleCode}>
                  {r.roleName}
                </option>
              ))}
            </select>

            {/* Department Filter */}
            <select
              value={selectedDepartment}
              onChange={(e) => setSelectedDepartment(e.target.value)}
              className="px-2.5 py-1.5 bg-slate-800 border border-slate-700 rounded-lg text-xs text-white focus:outline-none focus:ring-1 focus:ring-indigo-400 cursor-pointer"
            >
              <option value="ALL">All Departments</option>
              {departmentOptions.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>
          </div>

          {/* Right: Customization Toggles & Output Actions */}
          <div className="flex items-center gap-2 flex-wrap">
            {/* Toggles */}
            <div className="flex items-center gap-1 bg-slate-800 p-1 rounded-lg border border-slate-700 text-[11px]">
              <button
                type="button"
                onClick={() => setShowKpiBand(!showKpiBand)}
                className={`px-2 py-1 rounded cursor-pointer transition-colors ${
                  showKpiBand ? 'bg-indigo-600 text-white font-medium' : 'text-slate-400 hover:text-white'
                }`}
                title="Toggle KPI Summary Cards"
              >
                <span>KPIs</span>
              </button>
              <button
                type="button"
                onClick={() => setShowLegend(!showLegend)}
                className={`px-2 py-1 rounded cursor-pointer transition-colors ${
                  showLegend ? 'bg-indigo-600 text-white font-medium' : 'text-slate-400 hover:text-white'
                }`}
                title="Toggle CRUD Badge Legend"
              >
                <span>Legend</span>
              </button>
              <button
                type="button"
                onClick={() => setShowSignatures(!showSignatures)}
                className={`px-2 py-1 rounded cursor-pointer transition-colors ${
                  showSignatures ? 'bg-indigo-600 text-white font-medium' : 'text-slate-400 hover:text-white'
                }`}
                title="Toggle 4-tier Signatures Ledger"
              >
                <span>Signatures</span>
              </button>
            </div>

            {/* Excel Export */}
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={loading || !matrixData}
              className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-600 disabled:opacity-50 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
              title="Download structured multi-column Excel spreadsheet"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Excel</span>
            </button>

            {/* Print Button */}
            <button
              type="button"
              onClick={handlePrint}
              disabled={loading || !matrixData}
              className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
              title="Open browser print dialog in Landscape A4"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print A4</span>
            </button>

            {/* Download PDF */}
            <button
              type="button"
              onClick={handleDownloadPDF}
              disabled={loading || !matrixData || exportingPDF}
              className="px-3 py-1.5 bg-white hover:bg-slate-100 disabled:opacity-50 text-slate-900 text-xs font-semibold rounded-lg flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
              title="Download pixel-perfect Landscape PDF document"
            >
              <Download className="w-3.5 h-3.5 text-indigo-600" />
              <span>{exportingPDF ? 'Rendering...' : 'Download PDF'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* 2. MAIN REPORT CANVAS AREA */}
      <div className="max-w-[1440px] mx-auto px-4 pt-6 pb-12 flex justify-center print:p-0 print:m-0 print:max-w-none">
        {loading ? (
          <div className="w-full bg-white p-16 rounded-xl border border-slate-200 shadow-sm text-center space-y-3 my-8">
            <RefreshCw className="w-8 h-8 text-indigo-600 animate-spin mx-auto" />
            <h3 className="text-sm font-bold text-slate-800">Compiling Security & Permissions Audit Ledger...</h3>
            <p className="text-xs text-slate-500">
              Querying role assignments, granular CRUD permissions, and effective privilege mappings.
            </p>
          </div>
        ) : error || !matrixData ? (
          <div className="w-full bg-white p-12 rounded-xl border border-rose-200 shadow-sm text-center space-y-3 my-8">
            <XCircle className="w-8 h-8 text-rose-600 mx-auto" />
            <h3 className="text-sm font-bold text-slate-800">Security Audit Matrix Unavailable</h3>
            <p className="text-xs text-slate-500">{error || 'Unable to connect to security subsystem.'}</p>
            <button
              onClick={fetchAuditMatrix}
              className="px-3 py-1.5 bg-indigo-600 text-white text-xs font-semibold rounded-lg shadow-sm cursor-pointer hover:bg-indigo-500"
            >
              Retry Query
            </button>
          </div>
        ) : (
          /* A4 LANDSCAPE CRYSTAL FORM SHEET (PRINT TARGET) */
          <div
            ref={printSheetRef}
            id="crystal-roles-permissions-sheet"
            className="w-full max-w-[297mm] bg-white shadow-2xl rounded-sm p-8 sm:p-10 border border-slate-300 relative print:shadow-none print:border-none print:p-0 print:m-0 print:w-full print:max-w-none"
            style={{
              fontFamily: '"Segoe UI", -apple-system, BlinkMacSystemFont, Roboto, "Helvetica Neue", Arial, sans-serif',
            }}
          >
            {/* Watermark */}
            {showWatermark && (
              <div
                className="absolute inset-0 pointer-events-none flex items-center justify-center opacity-[0.025] select-none overflow-hidden print:opacity-[0.02]"
                style={{ zIndex: 0 }}
              >
                <div className="transform -rotate-25 text-slate-900 font-black text-8xl uppercase tracking-widest text-center">
                  IT SECURITY AUDIT RECORD
                </div>
              </div>
            )}

            <div className="relative z-10 space-y-4">
              {/* ------------------------------------------------------------------ */}
              {/* REPORT HEADER BAND (CRYSTAL REPORT HEADER) */}
              {/* ------------------------------------------------------------------ */}
              <div className="border-b-2 border-slate-900 pb-3">
                <div className="flex items-start justify-between gap-4">
                  {/* Left: Corporate Title & Branding */}
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-lg bg-indigo-950 text-white flex items-center justify-center font-bold text-sm tracking-wider shadow-xs">
                        CPI
                      </div>
                      <div>
                        <h1 className="text-base font-black tracking-tight text-slate-950 uppercase leading-none">
                          CONTINENTAL PLASTIC INDUSTRIES (PVT) LTD.
                        </h1>
                        <span className="text-[10px] font-bold text-slate-600 uppercase tracking-wider block mt-0.5">
                          Enterprise Information Security Directorate • Cyber Governance & Compliance Division
                        </span>
                      </div>
                    </div>
                    <div className="pt-2">
                      <h2 className="text-sm font-extrabold uppercase tracking-wide text-indigo-950 flex items-center gap-2">
                        <Lock className="w-4 h-4 text-indigo-700" />
                        <span>EMPLOYEE ROLES & PERMISSIONS AUDIT MATRIX (A4 AUDIT EDITION)</span>
                      </h2>
                    </div>
                  </div>

                  {/* Right: Document Control Box */}
                  <div className="border border-slate-300 bg-slate-50/80 p-2 rounded text-[10px] text-right shrink-0 space-y-0.5 font-mono">
                    <div>
                      <span className="text-slate-500 uppercase mr-1">Form Ref:</span>
                      <strong className="text-slate-900 font-bold">SEC-AUD-01 (v1.0)</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 uppercase mr-1">Classification:</span>
                      <strong className="text-rose-700 font-bold">STRICTLY CONFIDENTIAL</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 uppercase mr-1">Audit Date:</span>
                      <span className="text-slate-700">
                        {formatDate(new Date())}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* ------------------------------------------------------------------ */}
              {/* SUMMARY KPI BAND */}
              {/* ------------------------------------------------------------------ */}
              {showKpiBand && (
                <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                  <div className="bg-slate-50 border border-slate-200 p-2.5 rounded text-center">
                    <span className="text-[9px] font-bold text-slate-500 uppercase block">Total System Users</span>
                    <strong className="text-base font-black text-slate-900">{stats.totalUsers}</strong>
                    <span className="text-[9px] text-slate-400 block">Registered Accounts</span>
                  </div>

                  <div className="bg-rose-50/70 border border-rose-200 p-2.5 rounded text-center">
                    <span className="text-[9px] font-bold text-rose-700 uppercase block">Super Administrators</span>
                    <strong className="text-base font-black text-rose-800">{stats.superAdminsCount}</strong>
                    <span className="text-[9px] text-rose-600/80 block">Wildcard (*) Privileges</span>
                  </div>

                  <div className="bg-indigo-50/70 border border-indigo-200 p-2.5 rounded text-center">
                    <span className="text-[9px] font-bold text-indigo-700 uppercase block">Admin Officers</span>
                    <strong className="text-base font-black text-indigo-900">{stats.administrativeUsersCount}</strong>
                    <span className="text-[9px] text-indigo-600/80 block">Sys / HR Managers</span>
                  </div>

                  <div className="bg-emerald-50/70 border border-emerald-200 p-2.5 rounded text-center">
                    <span className="text-[9px] font-bold text-emerald-700 uppercase block">Active Accounts</span>
                    <strong className="text-base font-black text-emerald-800">{stats.activeUsersCount}</strong>
                    <span className="text-[9px] text-emerald-600/80 block">Enabled Logins</span>
                  </div>

                  <div className="bg-slate-50 border border-slate-200 p-2.5 rounded text-center">
                    <span className="text-[9px] font-bold text-slate-500 uppercase block">Defined Roles</span>
                    <strong className="text-base font-black text-slate-800">{stats.totalRolesCount}</strong>
                    <span className="text-[9px] text-slate-400 block">RBAC Role Profiles</span>
                  </div>

                  <div className="bg-slate-50 border border-slate-200 p-2.5 rounded text-center">
                    <span className="text-[9px] font-bold text-slate-500 uppercase block">System Permissions</span>
                    <strong className="text-base font-black text-indigo-900">{stats.totalSystemPermissions}</strong>
                    <span className="text-[9px] text-slate-400 block">CRUD Granular Keys</span>
                  </div>
                </div>
              )}

              {/* ------------------------------------------------------------------ */}
              {/* LEGEND STRIP */}
              {/* ------------------------------------------------------------------ */}
              {showLegend && (
                <div className="bg-slate-50 border border-slate-200 px-3 py-1.5 rounded flex flex-wrap items-center justify-between text-[10px] gap-2">
                  <div className="flex items-center gap-1.5 font-bold text-slate-700">
                    <Key className="w-3 h-3 text-indigo-600" />
                    <span>PERMISSION NOTATION LEGEND:</span>
                  </div>
                  <div className="flex items-center gap-3 flex-wrap">
                    <div className="flex items-center gap-1">
                      <span className="px-1 py-0.2 rounded font-mono font-black text-[9px] bg-emerald-100 text-emerald-800 border border-emerald-300">
                        V
                      </span>
                      <span className="text-slate-600">View / Read</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <span className="px-1 py-0.2 rounded font-mono font-black text-[9px] bg-blue-100 text-blue-800 border border-blue-300">
                        C
                      </span>
                      <span className="text-slate-600">Create / Insert</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <span className="px-1 py-0.2 rounded font-mono font-black text-[9px] bg-amber-100 text-amber-800 border border-amber-300">
                        E
                      </span>
                      <span className="text-slate-600">Edit / Update</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <span className="px-1 py-0.2 rounded font-mono font-black text-[9px] bg-rose-100 text-rose-800 border border-rose-300">
                        D
                      </span>
                      <span className="text-slate-600">Delete / Purge</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <span className="px-1.5 py-0.2 rounded font-mono font-black text-[9px] bg-indigo-900 text-white shadow-2xs">
                        ★ FULL
                      </span>
                      <span className="text-slate-600 font-bold">Unrestricted Super Admin</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <span className="text-slate-400 font-mono font-bold">—</span>
                      <span className="text-slate-500">No Privilege</span>
                    </div>
                  </div>
                </div>
              )}

              {/* ------------------------------------------------------------------ */}
              {/* GRAND AUDIT MATRIX TABLE */}
              {/* ------------------------------------------------------------------ */}
              <div className="overflow-x-auto border border-slate-300 rounded">
                <table className="w-full text-left border-collapse text-[10px]">
                  <thead>
                    <tr className="bg-slate-900 text-white uppercase text-[9px] tracking-wider border-b border-slate-900">
                      <th className="py-2 px-2 text-center w-8">#</th>
                      <th className="py-2 px-2.5 min-w-[140px]">Employee / User Particulars</th>
                      <th className="py-2 px-2 min-w-[95px]">Department</th>
                      <th className="py-2 px-2 min-w-[105px]">Assigned Role(s)</th>
                      {/* Module columns */}
                      <th className="py-2 px-1 text-center min-w-[50px] bg-slate-800" title="Organization Structure">Org</th>
                      <th className="py-2 px-1 text-center min-w-[50px]" title="Personnel Bio-Data">Pers</th>
                      <th className="py-2 px-1 text-center min-w-[50px] bg-slate-800" title="Daily & Monthly Attendance">Attn</th>
                      <th className="py-2 px-1 text-center min-w-[50px]" title="Leaves & Absences">Leave</th>
                      <th className="py-2 px-1 text-center min-w-[50px] bg-slate-800" title="Payroll & Salary">Pay</th>
                      <th className="py-2 px-1 text-center min-w-[50px]" title="Recruitment & Hiring">Recr</th>
                      <th className="py-2 px-1 text-center min-w-[50px] bg-slate-800" title="Performance & Appraisals">Perf</th>
                      <th className="py-2 px-1 text-center min-w-[50px]" title="Asset Custody">Asset</th>
                      <th className="py-2 px-1 text-center min-w-[50px] bg-slate-800" title="Separation & Exit">Sep</th>
                      <th className="py-2 px-1 text-center min-w-[50px]" title="Reports Hub & Exports">Report</th>
                      <th className="py-2 px-1 text-center min-w-[50px] bg-slate-800" title="System Administration">Admin</th>
                      <th className="py-2 px-2 text-center min-w-[45px]">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {filteredUsers.length === 0 ? (
                      <tr>
                        <td colSpan={16} className="py-8 text-center text-slate-400">
                          No user or employee records match the selected filters.
                        </td>
                      </tr>
                    ) : (
                      filteredUsers.map((u: any, idx: number) => {
                        const isSuper = u.isSuperAdmin || u.primaryRoleCode === 'SUPER_ADMIN';

                        return (
                          <tr
                            key={u.userId}
                            className={`hover:bg-indigo-50/30 transition-colors ${
                              idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/60'
                            }`}
                          >
                            {/* Sr # */}
                            <td className="py-1.5 px-2 text-center text-slate-500 font-mono text-[9px]">
                              {idx + 1}
                            </td>

                            {/* Particulars */}
                            <td className="py-1.5 px-2.5 min-w-[150px]">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-mono font-bold text-[9px] text-indigo-900 bg-indigo-50 px-1 py-0.2 rounded border border-indigo-200 shrink-0">
                                  {u.employeeCode}
                                </span>
                                <strong className="text-slate-900 font-bold block leading-tight break-words">
                                  {u.employeeName || u.fullName}
                                </strong>
                              </div>
                              <div className="text-[9px] text-slate-500 leading-tight mt-0.5 break-words">
                                <span>{u.designationName || 'Staff'}</span>
                                <span className="mx-1">•</span>
                                <span className="font-mono text-[8.5px] text-slate-400">{u.email}</span>
                              </div>
                            </td>

                            {/* Department */}
                            <td className="py-1.5 px-2 text-slate-700 text-[9.5px] min-w-[90px] leading-tight">
                              <span className="font-medium block leading-tight break-words">{u.departmentName}</span>
                              <span className="text-[8px] text-slate-400 uppercase block">{u.companyName}</span>
                            </td>

                            {/* Assigned Role */}
                            <td className="py-1.5 px-2">
                              <span
                                className={`inline-block px-1.5 py-0.5 rounded text-[8.5px] font-bold uppercase tracking-wider ${
                                  isSuper
                                    ? 'bg-rose-100 text-rose-800 border border-rose-300'
                                    : u.primaryRoleCode === 'SYS_ADMIN'
                                    ? 'bg-purple-100 text-purple-800 border border-purple-300'
                                    : u.primaryRoleCode === 'HR_MANAGER'
                                    ? 'bg-indigo-100 text-indigo-800 border border-indigo-300'
                                    : 'bg-slate-200 text-slate-800'
                                }`}
                              >
                                {u.primaryRoleName}
                              </span>
                              {!u.isActive && (
                                <span className="ml-1 text-[8px] font-bold text-rose-600 bg-rose-50 px-1 rounded">
                                  Disabled
                                </span>
                              )}
                            </td>

                            {/* 11 Module Columns with CRUD badges */}
                            {modulesList.map((mod: any) => {
                              const ma = u.moduleAccess?.[mod.key];

                              if (isSuper) {
                                return (
                                  <td key={mod.key} className="py-1.5 px-1 text-center bg-indigo-50/20">
                                    <span className="inline-block px-1 py-0.2 rounded font-mono font-black text-[7.5px] bg-indigo-900 text-white">
                                      FULL
                                    </span>
                                  </td>
                                );
                              }

                              if (!ma || !ma.hasAccess) {
                                return (
                                  <td key={mod.key} className="py-1.5 px-1 text-center text-slate-300 font-mono">
                                    —
                                  </td>
                                );
                              }

                              return (
                                <td key={mod.key} className="py-1 px-1 text-center">
                                  <div className="flex items-center justify-center gap-0.5 flex-wrap">
                                    {ma.canView && (
                                      <span
                                        className="px-0.8 py-0.1 rounded font-mono font-black text-[7.5px] bg-emerald-100 text-emerald-800 border border-emerald-300"
                                        title={`${mod.label}: View Permission`}
                                      >
                                        V
                                      </span>
                                    )}
                                    {ma.canCreate && (
                                      <span
                                        className="px-0.8 py-0.1 rounded font-mono font-black text-[7.5px] bg-blue-100 text-blue-800 border border-blue-300"
                                        title={`${mod.label}: Create Permission`}
                                      >
                                        C
                                      </span>
                                    )}
                                    {ma.canEdit && (
                                      <span
                                        className="px-0.8 py-0.1 rounded font-mono font-black text-[7.5px] bg-amber-100 text-amber-800 border border-amber-300"
                                        title={`${mod.label}: Edit Permission`}
                                      >
                                        E
                                      </span>
                                    )}
                                    {ma.canDelete && (
                                      <span
                                        className="px-0.8 py-0.1 rounded font-mono font-black text-[7.5px] bg-rose-100 text-rose-800 border border-rose-300"
                                        title={`${mod.label}: Delete Permission`}
                                      >
                                        D
                                      </span>
                                    )}
                                  </div>
                                </td>
                              );
                            })}

                            {/* Total Permissions count */}
                            <td className="py-1.5 px-2 text-center font-mono font-bold text-slate-800 text-[9.5px]">
                              {isSuper ? 'ALL' : u.totalPermissions}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* ------------------------------------------------------------------ */}
              {/* 4-TIER INSTITUTIONAL ATTESTATION BAND */}
              {/* ------------------------------------------------------------------ */}
              {showSignatures && (
                <div className="border-t-2 border-slate-900 pt-3 mt-6 space-y-3">
                  <div className="text-[10px] text-slate-500 uppercase tracking-wider font-bold">
                    Institutional Governance & Cyber Audit Attestation Ledger
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                    {/* 1. IT Security Custodian */}
                    <div className="border border-slate-300 p-2.5 rounded bg-slate-50/50 flex flex-col justify-between h-22 text-[10px]">
                      <div>
                        <span className="font-bold text-slate-800 block uppercase">IT Systems Administrator</span>
                        <p className="text-[8px] text-slate-500 leading-tight">
                          Attested that user identity directory & roles mirror authoritative records.
                        </p>
                      </div>
                      <div className="border-t border-slate-400 pt-1 text-center">
                        <span className="text-slate-600 block">IT Officer Signature & Date</span>
                      </div>
                    </div>

                    {/* 2. HR Compliance */}
                    <div className="border border-slate-300 p-2.5 rounded bg-slate-50/50 flex flex-col justify-between h-22 text-[10px]">
                      <div>
                        <span className="font-bold text-slate-800 block uppercase">HR Directorate Custodian</span>
                        <p className="text-[8px] text-slate-500 leading-tight">
                          Verified that departmental placement & job designations are valid.
                        </p>
                      </div>
                      <div className="border-t border-slate-400 pt-1 text-center">
                        <span className="text-slate-600 block">Manager HR & Admin Signature</span>
                      </div>
                    </div>

                    {/* 3. Internal Audit */}
                    <div className="border border-slate-300 p-2.5 rounded bg-slate-50/50 flex flex-col justify-between h-22 text-[10px]">
                      <div>
                        <span className="font-bold text-slate-800 block uppercase">Internal Audit & Cyber Lead</span>
                        <p className="text-[8px] text-slate-500 leading-tight">
                          Certified that separation of duties & least-privilege standards are met.
                        </p>
                      </div>
                      <div className="border-t border-slate-400 pt-1 text-center">
                        <span className="text-slate-600 block">Chief Internal Auditor Signature</span>
                      </div>
                    </div>

                    {/* 4. Final Approval */}
                    <div className="border border-slate-300 p-2.5 rounded bg-slate-50/50 flex flex-col justify-between h-22 text-[10px]">
                      <div>
                        <span className="font-bold text-slate-800 block uppercase">Executive Board Approval</span>
                        <p className="text-[8px] text-slate-500 leading-tight">
                          Institutional authorization for system-wide access governance.
                        </p>
                      </div>
                      <div className="border-t border-slate-400 pt-1 text-center">
                        <span className="text-slate-600 block">Director / GM Operations Signature</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Crystal Document Footer */}
              <div className="pt-2 text-[9px] text-slate-400 flex flex-wrap justify-between items-center border-t border-slate-200 font-mono">
                <span>System: HRMS Enterprise Edition (Cyber Security Audit Matrix)</span>
                <span>Ref: SEC-AUD-01-CPI</span>
                <span>
                  Generated: {new Date().toLocaleString()} by {user?.firstName || 'Cyber Security Administrator'}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Print-specific style injection to guarantee A4 landscape perfection */}
      <style
        dangerouslySetInnerHTML={{
          __html: `
            @media print {
              body {
                background: #ffffff !important;
                color: #000000 !important;
                margin: 0 !important;
                padding: 0 !important;
              }
              @page {
                size: A4 landscape;
                margin: 6mm 6mm 6mm 6mm;
              }
              #crystal-roles-permissions-sheet {
                width: 100% !important;
                max-width: 100% !important;
                box-shadow: none !important;
                border: none !important;
                padding: 0 !important;
                margin: 0 !important;
              }
              .print\\:hidden {
                display: none !important;
              }
              .overflow-x-auto {
                overflow: visible !important;
              }
              table {
                width: 100% !important;
              }
              * {
                -webkit-print-color-adjust: exact !important;
                print-color-adjust: exact !important;
              }
            }
          `,
        }}
      />
    </div>
  );
};
