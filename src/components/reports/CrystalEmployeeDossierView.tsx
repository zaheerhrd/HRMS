import React, { useState, useEffect, useRef } from 'react';
import {
  Printer,
  Download,
  ArrowLeft,
  Search,
  CheckCircle2,
  AlertCircle,
  Building2,
  Briefcase,
  User,
  Shield,
  Phone,
  Mail,
  MapPin,
  CreditCard,
  HeartHandshake,
  Calendar,
  FileCheck,
  Eye,
  EyeOff,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { exportElementToPDF, exportDossierToPDF } from '../../utils/pdfExport';
import { formatDate } from '../../utils/dateUtils';

interface CrystalEmployeeDossierViewProps {
  initialEmployeeId?: string;
  initialShowBankDetails?: boolean;
  initialShowSignatures?: boolean;
  initialShowWatermark?: boolean;
  initialScalePreset?: '100' | '90' | '80';
  onBack?: () => void;
}

export const CrystalEmployeeDossierView: React.FC<CrystalEmployeeDossierViewProps> = ({
  initialEmployeeId = 'C-10007',
  initialShowBankDetails = true,
  initialShowSignatures = true,
  initialShowWatermark = true,
  initialScalePreset = '100',
  onBack,
}) => {
  const { authFetch, user } = useAuth();
  const dossierPrintRef = useRef<HTMLDivElement>(null);

  // Search & Loading State
  const [employeeCodeInput, setEmployeeCodeInput] = useState<string>(initialEmployeeId);
  const [activeEmployeeId, setActiveEmployeeId] = useState<string>(initialEmployeeId);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [profileData, setProfileData] = useState<any>(null);
  const [exportingPDF, setExportingPDF] = useState<boolean>(false);

  // Crystal Customization Toggles
  const [showBankDetails, setShowBankDetails] = useState<boolean>(initialShowBankDetails);
  const [showSignatures, setShowSignatures] = useState<boolean>(initialShowSignatures);
  const [showWatermark, setShowWatermark] = useState<boolean>(initialShowWatermark);
  const [scalePreset, setScalePreset] = useState<'100' | '90' | '80'>(initialScalePreset);

  // Fetch complete profile by code or id
  const loadEmployeeDossier = async (targetIdOrCode: string) => {
    if (!targetIdOrCode.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const res = await (authFetch
        ? authFetch(`/api/employees/${encodeURIComponent(targetIdOrCode.trim())}`)
        : fetch(`/api/employees/${encodeURIComponent(targetIdOrCode.trim())}`));

      if (res.ok) {
        const data = await res.json();
        setProfileData(data);
        setActiveEmployeeId(data.employeeId || targetIdOrCode);
      } else {
        const err = await res.json().catch(() => ({}));
        setError(err.error || `Employee "${targetIdOrCode}" not found.`);
      }
    } catch (e: any) {
      console.error('Error loading employee dossier:', e);
      setError('Network communication error while fetching dossier record.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialEmployeeId) {
      loadEmployeeDossier(initialEmployeeId);
    }
  }, [initialEmployeeId]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (employeeCodeInput.trim()) {
      loadEmployeeDossier(employeeCodeInput.trim());
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPDF = async () => {
    if (!profileData) return;
    try {
      setExportingPDF(true);
      if (dossierPrintRef.current) {
        // High-fidelity pixel-perfect capture powered by html2canvas-pro (preserves 100% of on-screen formatting)
        await exportElementToPDF({
          element: dossierPrintRef.current,
          title: `Employee_Dossier_${profileData.employeeId || 'Record'}`,
          filename: `Dossier_${profileData.employeeId}_${(profileData.fullName || 'Employee').replace(/\s+/g, '_')}.pdf`,
          orientation: 'portrait',
          companyName: profileData.companyName || 'Continental Plastic Industries (Pvt) Ltd.',
          scale: 1.75,
          fitToPage: true,
        });
      } else {
        exportDossierToPDF({
          profile: profileData,
          showBankDetails,
          showSignatures,
          companyName: profileData.companyName || 'Continental Plastic Industries (Pvt) Ltd.',
          filename: `Dossier_${profileData.employeeId || 'Record'}_${(profileData.fullName || 'Employee').replace(/\s+/g, '_')}.pdf`,
        });
      }
    } catch (err: any) {
      console.warn('DOM PDF generation encountered issue, falling back to vector generator:', err);
      try {
        exportDossierToPDF({
          profile: profileData,
          showBankDetails,
          showSignatures,
          companyName: profileData.companyName || 'Continental Plastic Industries (Pvt) Ltd.',
          filename: `Dossier_${profileData.employeeId || 'Record'}_${(profileData.fullName || 'Employee').replace(/\s+/g, '_')}.pdf`,
        });
      } catch (fallbackErr) {
        console.error('All PDF engines failed, opening print dialog:', fallbackErr);
        window.print();
      }
    } finally {
      setExportingPDF(false);
    }
  };

  // Helper formatting calculations
  const calculateTenure = (joiningDateStr?: string) => {
    if (!joiningDateStr) return 'N/A';
    const jDate = new Date(joiningDateStr);
    const now = new Date();
    if (isNaN(jDate.getTime())) return joiningDateStr;
    const diffMonths = (now.getFullYear() - jDate.getFullYear()) * 12 + (now.getMonth() - jDate.getMonth());
    const years = Math.floor(diffMonths / 12);
    const months = diffMonths % 12;
    if (years === 0) return `${months} Months`;
    return `${years} Years${months > 0 ? `, ${months} Months` : ''}`;
  };

  const calculateAge = (dobStr?: string) => {
    if (!dobStr) return 'N/A';
    const bDate = new Date(dobStr);
    const now = new Date();
    if (isNaN(bDate.getTime())) return dobStr;
    let age = now.getFullYear() - bDate.getFullYear();
    const m = now.getMonth() - bDate.getMonth();
    if (m < 0 || (m === 0 && now.getDate() < bDate.getDate())) age--;
    return `${age} Years`;
  };

  const p = profileData;
  const primaryCnic = p?.identityDocuments?.find((d: any) => d.documentType === 'CNIC') || p?.identityDocuments?.[0];
  const primaryBank = p?.bankAccounts?.find((b: any) => b.isPrimary) || p?.bankAccounts?.[0];
  const primaryTax = p?.taxInfo?.[0];
  const primaryEobi = p?.eobi?.[0];
  const primaryPessi = p?.pessi?.[0];
  const currentAddress = p?.addresses?.find((a: any) => a.addressType === 'Current' || a.isCurrent);
  const permanentAddress = p?.addresses?.find((a: any) => a.addressType === 'Permanent');
  const emergencyContact = p?.emergencyContacts?.find((e: any) => e.isPrimary) || p?.emergencyContacts?.[0];

  return (
    <div className="min-h-screen bg-slate-100/90 text-slate-800 pb-16 font-sans">
      {/* 1. CRYSTAL REPORTS TOOLBAR (Hidden in Print) */}
      <div className="sticky top-0 z-30 bg-slate-900 text-white shadow-md border-b border-slate-800 print:hidden">
        <div className="max-w-7xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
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
                <span className="px-2 py-0.5 rounded text-[10px] font-bold tracking-wider uppercase bg-emerald-600 text-white">
                  Crystal Report Engine
                </span>
                <h1 className="text-sm font-bold tracking-tight text-white">Employee Dossier Form (A4 Form Edition)</h1>
              </div>
              <p className="text-[11px] text-slate-400">
                Official single-source-of-truth bio-data document with institutional sign-off bands.
              </p>
            </div>
          </div>

          {/* Center: Quick Employee Code Search */}
          <form onSubmit={handleSearchSubmit} className="flex items-center gap-1.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Employee Code (e.g. C-10007)"
                value={employeeCodeInput}
                onChange={(e) => setEmployeeCodeInput(e.target.value)}
                className="pl-8 pr-3 py-1.5 bg-slate-800 border border-slate-700 rounded-lg text-xs text-white placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-indigo-400 w-48 sm:w-56"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-medium rounded-lg flex items-center gap-1 cursor-pointer transition-colors"
            >
              {loading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : 'Load Dossier'}
            </button>
          </form>

          {/* Right: Customization Toggles & Output Actions */}
          <div className="flex items-center gap-2 flex-wrap">
            {/* Toggles Dropdown or Pills */}
            <div className="flex items-center gap-1 bg-slate-800 p-1 rounded-lg border border-slate-700 text-[11px]">
              <button
                type="button"
                onClick={() => setShowBankDetails(!showBankDetails)}
                className={`px-2 py-1 rounded cursor-pointer transition-colors flex items-center gap-1 ${
                  showBankDetails ? 'bg-indigo-600 text-white font-medium' : 'text-slate-400 hover:text-white'
                }`}
                title="Toggle banking credentials in dossier"
              >
                <CreditCard className="w-3 h-3" />
                <span>Bank Info</span>
              </button>
              <button
                type="button"
                onClick={() => setShowSignatures(!showSignatures)}
                className={`px-2 py-1 rounded cursor-pointer transition-colors flex items-center gap-1 ${
                  showSignatures ? 'bg-indigo-600 text-white font-medium' : 'text-slate-400 hover:text-white'
                }`}
                title="Toggle signature blocks band"
              >
                <FileCheck className="w-3 h-3" />
                <span>Signatures</span>
              </button>
            </div>

            {/* Print & PDF Buttons */}
            <button
              type="button"
              onClick={handlePrint}
              disabled={loading || !profileData}
              className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print A4 Dossier</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadPDF}
              disabled={loading || !profileData || exportingPDF}
              className="px-3 py-1.5 bg-white hover:bg-slate-100 disabled:opacity-50 text-slate-900 text-xs font-semibold rounded-lg flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-indigo-600" />
              <span>{exportingPDF ? 'Rendering PDF...' : 'Download PDF'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* 2. MAIN REPORT CANVAS AREA */}
      <div className="max-w-5xl mx-auto px-4 pt-6 pb-12 flex justify-center print:p-0 print:m-0 print:max-w-none">
        {loading ? (
          <div className="w-full bg-white p-16 rounded-xl border border-slate-200 shadow-sm text-center space-y-3 my-8">
            <RefreshCw className="w-8 h-8 text-indigo-600 animate-spin mx-auto" />
            <h3 className="text-sm font-bold text-slate-800">Generating Crystal Dossier Record...</h3>
            <p className="text-xs text-slate-500">Compiling biometric, organizational, statutory, and banking data.</p>
          </div>
        ) : error || !profileData ? (
          <div className="w-full bg-white p-12 rounded-xl border border-rose-200 shadow-sm text-center space-y-3 my-8">
            <AlertCircle className="w-8 h-8 text-rose-600 mx-auto" />
            <h3 className="text-sm font-bold text-slate-800">Dossier Unavailable</h3>
            <p className="text-xs text-slate-500">{error || 'Please enter a valid employee code.'}</p>
          </div>
        ) : (
          /* A4 CRYSTAL FORM SHEET (PRINT TARGET) */
          <div
            ref={dossierPrintRef}
            id="crystal-dossier-print-sheet"
            className="w-full max-w-[210mm] bg-white shadow-2xl rounded-sm p-8 sm:p-10 border border-slate-300 relative print:shadow-none print:border-none print:p-0 print:m-0 print:w-full print:max-w-none"
            style={{
              fontFamily: '"Segoe UI", -apple-system, BlinkMacSystemFont, Roboto, "Helvetica Neue", Arial, sans-serif',
              ...(scalePreset !== '100' ? { zoom: Number(scalePreset) / 100 } : {}),
            }}
          >
            {/* Watermark for confidential document */}
            {showWatermark && (
              <div
                className="absolute inset-0 pointer-events-none flex items-center justify-center opacity-[0.03] select-none overflow-hidden print:opacity-[0.02]"
                style={{ zIndex: 0 }}
              >
                <div className="transform -rotate-45 text-slate-900 font-black text-7xl uppercase tracking-widest text-center">
                  CONFIDENTIAL HR RECORD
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
                          {p.companyName || 'CONTINENTAL PLASTIC INDUSTRIES (PVT) LTD.'}
                        </h1>
                        <span className="text-[10px] font-bold text-slate-600 uppercase tracking-wider block mt-0.5">
                          Enterprise Human Resource Directorate • Personnel Master Foundation
                        </span>
                      </div>
                    </div>
                    <div className="pt-2">
                      <h2 className="text-sm font-extrabold uppercase tracking-wide text-indigo-950 flex items-center gap-2">
                        <span>OFFICIAL EMPLOYEE DOSSIER & COMPREHENSIVE SERVICE RECORD</span>
                      </h2>
                    </div>
                  </div>

                  {/* Right: Document Control Box (Crystal Style) */}
                  <div className="border border-slate-300 bg-slate-50/80 p-2 rounded text-[10px] text-right shrink-0 space-y-0.5 font-mono">
                    <div>
                      <span className="text-slate-500 uppercase mr-1">Doc Form:</span>
                      <strong className="text-slate-900 font-bold">HR-DOS-01 (v2.4)</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 uppercase mr-1">Classification:</span>
                      <strong className="text-rose-700 font-bold">STRICTLY CONFIDENTIAL</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 uppercase mr-1">Generated:</span>
                      <span className="text-slate-700">
                        {formatDate(new Date())}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* ------------------------------------------------------------------ */}
              {/* EMPLOYEE BANNER WITH PASSPORT PHOTO BOX */}
              {/* ------------------------------------------------------------------ */}
              <div className="p-4 bg-slate-50 border border-slate-300 rounded-lg flex flex-col sm:flex-row items-center gap-4">
                {/* 35mm x 45mm Passport Photo Box */}
                <div className="w-24 h-32 bg-white border-2 border-dashed border-slate-300 rounded flex flex-col items-center justify-center text-center p-1 shrink-0 overflow-hidden shadow-2xs relative">
                  {p.profilePhotoUrl ? (
                    <img
                      src={p.profilePhotoUrl}
                      alt={p.fullName}
                      className="w-full h-full object-cover rounded"
                    />
                  ) : (
                    <div className="flex flex-col items-center justify-center text-slate-400 space-y-1">
                      <User className="w-7 h-7 text-slate-300 stroke-[1.5]" />
                      <span className="text-[8px] font-bold tracking-wider text-slate-400 uppercase leading-tight px-1">
                        Affix Passport Photograph
                      </span>
                      <span className="text-[9px] font-mono font-bold text-indigo-700 bg-indigo-50 px-1 py-0.2 rounded">
                        {p.employeeId}
                      </span>
                    </div>
                  )}
                </div>

                {/* Core Particulars */}
                <div className="flex-1 space-y-1 text-center sm:text-left">
                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                    <h3 className="text-lg font-black text-slate-950 uppercase tracking-tight">
                      {p.fullName || 'Employee Name'}
                    </h3>
                    <span className="px-2 py-0.5 rounded font-mono font-bold text-xs bg-indigo-900 text-white shadow-2xs">
                      {p.employeeId}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-extrabold uppercase tracking-wider ${
                        p.employmentStatus === 'CONFIRMED' || p.employmentStatus === 'ACTIVE'
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                          : 'bg-amber-100 text-amber-800 border border-amber-300'
                      }`}
                    >
                      {p.employmentStatus || 'PROBATION'}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        p.isOvertimeEligible
                          ? 'bg-blue-100 text-blue-800 border border-blue-300'
                          : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {p.isOvertimeEligible ? 'Overtime Entitled' : 'No Overtime (Excluded)'}
                    </span>
                  </div>

                  <p className="text-xs font-bold text-indigo-950">
                    <span>{p.designationName || 'Designation Not Assigned'}</span>
                    <span className="text-slate-400 mx-1.5">•</span>
                    <span className="text-slate-700">{p.departmentName || 'Department'}</span>
                    {p.sectionName && (
                      <>
                        <span className="text-slate-400 mx-1.5">•</span>
                        <span className="text-slate-600 font-medium">{p.sectionName}</span>
                      </>
                    )}
                  </p>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 text-[11px] text-slate-600 border-t border-slate-200/80">
                    <div>
                      <span className="text-slate-400 block text-[9px] uppercase font-semibold">Location / Plant</span>
                      <strong className="text-slate-800">{p.locationName || 'Main Plant'}</strong>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[9px] uppercase font-semibold">Joining Date</span>
                      <strong className="text-slate-800">{p.joiningDate ? formatDate(p.joiningDate) : 'N/A'}</strong>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[9px] uppercase font-semibold">Total Service Tenure</span>
                      <strong className="text-indigo-900">{calculateTenure(p.joiningDate)}</strong>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[9px] uppercase font-semibold">Grade / Level</span>
                      <strong className="text-slate-800">{p.gradeName || 'Standard'}</strong>
                    </div>
                  </div>
                </div>
              </div>

              {/* ------------------------------------------------------------------ */}
              {/* BAND 1: ORGANIZATIONAL PLACEMENT & REPORTING LINE */}
              {/* ------------------------------------------------------------------ */}
              <div className="border border-slate-300 rounded overflow-hidden">
                <div className="bg-slate-800 px-3 py-1.5 flex items-center justify-between text-white">
                  <span className="text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-indigo-400" />
                    <span>1. Current Career Placement & Organizational Hierarchy</span>
                  </span>
                  <span className="text-[10px] text-slate-300 font-mono">Assignment Master</span>
                </div>
                <div className="p-3 bg-white grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-2 text-xs">
                  <div>
                    <span className="text-slate-500 text-[10px] uppercase font-medium block">Position Slot</span>
                    <span className="font-semibold text-slate-900">{p.positionTitle || 'Unassigned'}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 text-[10px] uppercase font-medium block">Cost Centre</span>
                    <span className="font-semibold text-slate-900">{p.costCentreName || 'Corporate'}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 text-[10px] uppercase font-medium block">Assigned Work Shift</span>
                    <span className="font-semibold text-slate-900">{p.shiftName || 'General Office Shift'}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 text-[10px] uppercase font-medium block">Employment Type</span>
                    <span className="font-semibold text-slate-900">{p.employmentTypeName || 'Permanent'}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 text-[10px] uppercase font-medium block">Confirmation Date</span>
                    <span className="font-semibold text-slate-900">{p.confirmationDate ? formatDate(p.confirmationDate) : 'Pending Confirmation'}</span>
                  </div>
                  <div className="sm:col-span-1 bg-slate-50 p-1.5 rounded border border-slate-200">
                    <span className="text-indigo-950 text-[10px] uppercase font-bold block">Reporting Line Manager</span>
                    <span className="font-bold text-slate-900 text-xs">
                      {p.reportingManagerName ? `${p.reportingManagerName}` : 'Direct to Executive Board / CEO'}
                    </span>
                    {p.reportingManagerEmployeeId && (
                      <span className="text-[10px] font-mono text-indigo-700 block">
                        [{p.reportingManagerEmployeeId}]
                      </span>
                    )}
                  </div>
                  <div className="col-span-2 sm:col-span-3 pt-2 mt-1 border-t border-slate-200 grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div>
                      <span className="text-slate-500 text-[10px] uppercase font-medium block">Web Check-In Allowed</span>
                      <span
                        className={`inline-block mt-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                          (p.attendanceSettings?.webInAllowed ?? p.webInAllowed) === false
                            ? 'bg-rose-100 text-rose-800 border border-rose-200'
                            : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                        }`}
                      >
                        {(p.attendanceSettings?.webInAllowed ?? p.webInAllowed) === false ? 'Blocked' : 'Allowed'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 text-[10px] uppercase font-medium block">Web Check-Out Allowed</span>
                      <span
                        className={`inline-block mt-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                          (p.attendanceSettings?.webOutAllowed ?? p.webOutAllowed) === false
                            ? 'bg-rose-100 text-rose-800 border border-rose-200'
                            : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                        }`}
                      >
                        {(p.attendanceSettings?.webOutAllowed ?? p.webOutAllowed) === false ? 'Blocked' : 'Allowed'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 text-[10px] uppercase font-medium block">Mobile GPS Punch Allowed</span>
                      <span
                        className={`inline-block mt-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                          (p.attendanceSettings?.mobileInAllowed ?? p.mobileInAllowed) === true
                            ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                            : 'bg-slate-200 text-slate-700 border border-slate-300'
                        }`}
                      >
                        {(p.attendanceSettings?.mobileInAllowed ?? p.mobileInAllowed) === true ? 'Allowed' : 'Restricted'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 text-[10px] uppercase font-medium block">Biometric Machine ID</span>
                      <span className="font-mono font-bold text-slate-900">
                        {p.attendanceSettings?.attendanceMachineId || p.attendanceMachineId || 'N/A'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* ------------------------------------------------------------------ */}
              {/* BAND 2: PERSONAL DEMOGRAPHICS & PROFILE */}
              {/* ------------------------------------------------------------------ */}
              <div className="border border-slate-300 rounded overflow-hidden">
                <div className="bg-slate-800 px-3 py-1.5 flex items-center justify-between text-white">
                  <span className="text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-indigo-400" />
                    <span>2. Personal Demographics & Family Background</span>
                  </span>
                  <span className="text-[10px] text-slate-300 font-mono">Biographical Ledger</span>
                </div>
                <div className="p-3 bg-white grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-2 text-xs">
                  <div>
                    <span className="text-slate-500 text-[10px] uppercase font-medium block">Father / Husband Name</span>
                    <span className="font-semibold text-slate-900">{p.fatherName || 'N/A'}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 text-[10px] uppercase font-medium block">Date of Birth & Age</span>
                    <span className="font-semibold text-slate-900">
                      {p.dateOfBirth ? formatDate(p.dateOfBirth) : 'N/A'} ({calculateAge(p.dateOfBirth)})
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 text-[10px] uppercase font-medium block">Gender & Marital Status</span>
                    <span className="font-semibold text-slate-900">
                      {p.gender || 'N/A'} • {p.maritalStatus || 'Single'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 text-[10px] uppercase font-medium block">Blood Group</span>
                    <span className="font-bold text-red-700">{p.bloodGroup || 'Not Specified'}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 text-[10px] uppercase font-medium block">Nationality</span>
                    <span className="font-semibold text-slate-900">{p.nationality || 'Pakistani'}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 text-[10px] uppercase font-medium block">Religion</span>
                    <span className="font-semibold text-slate-900">{p.religion || 'Islam'}</span>
                  </div>
                </div>
              </div>

              {/* ------------------------------------------------------------------ */}
              {/* BAND 3: STATUTORY COMPLIANCE & NATIONAL IDENTIFIERS */}
              {/* ------------------------------------------------------------------ */}
              <div className="border border-slate-300 rounded overflow-hidden">
                <div className="bg-slate-800 px-3 py-1.5 flex items-center justify-between text-white">
                  <span className="text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5">
                    <Shield className="w-3.5 h-3.5 text-indigo-400" />
                    <span>3. Statutory Compliance & National Identity Documents</span>
                  </span>
                  <span className="text-[10px] text-slate-300 font-mono">Government Regulatory</span>
                </div>
                <div className="p-3 bg-white grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-2 text-xs">
                  <div className="bg-slate-50 p-2 rounded border border-slate-200">
                    <span className="text-slate-500 text-[10px] uppercase font-bold block">CNIC / National ID</span>
                    <span className="font-mono font-bold text-slate-950 text-xs">
                      {primaryCnic?.documentNumber || 'No CNIC Recorded'}
                    </span>
                    <span className="text-[9px] font-semibold text-emerald-700 bg-emerald-50 px-1 py-0.5 rounded border border-emerald-200 inline-block mt-0.5">
                      {primaryCnic?.verificationStatus || 'Verified'}
                    </span>
                  </div>
                  <div className="bg-slate-50 p-2 rounded border border-slate-200">
                    <span className="text-slate-500 text-[10px] uppercase font-bold block">National Tax Number (NTN)</span>
                    <span className="font-mono font-bold text-slate-900 text-xs">
                      {primaryTax?.ntn || 'N/A'}
                    </span>
                    <span className="text-[9px] text-slate-500 block mt-0.5">FBR Withholding Tax Status</span>
                  </div>
                  <div className="bg-slate-50 p-2 rounded border border-slate-200">
                    <span className="text-slate-500 text-[10px] uppercase font-bold block">EOBI Registration #</span>
                    <span className="font-mono font-bold text-slate-900 text-xs">
                      {primaryEobi?.eobiRegistrationNumber || 'N/A'}
                    </span>
                    <span className="text-[9px] text-slate-500 block mt-0.5">
                      Status: {primaryEobi?.eobiStatus || 'Active'}
                    </span>
                  </div>
                  <div className="bg-slate-50 p-2 rounded border border-slate-200">
                    <span className="text-slate-500 text-[10px] uppercase font-bold block">PESSI / Social Security #</span>
                    <span className="font-mono font-bold text-slate-900 text-xs">
                      {primaryPessi?.pessiRegistrationNumber || 'N/A'}
                    </span>
                    <span className="text-[9px] text-slate-500 block mt-0.5">
                      Status: {primaryPessi?.status || 'Active'}
                    </span>
                  </div>
                </div>
              </div>

              {/* ------------------------------------------------------------------ */}
              {/* BAND 4: CONTACTS & RESIDENTIAL ADDRESSES */}
              {/* ------------------------------------------------------------------ */}
              <div className="border border-slate-300 rounded overflow-hidden">
                <div className="bg-slate-800 px-3 py-1.5 flex items-center justify-between text-white">
                  <span className="text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-indigo-400" />
                    <span>4. Contacts & Residential Addresses</span>
                  </span>
                  <span className="text-[10px] text-slate-300 font-mono">Location & Communication</span>
                </div>
                <div className="p-3 bg-white grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  {/* Communications */}
                  <div className="space-y-1.5 border-b sm:border-b-0 sm:border-r border-slate-200 pb-2 sm:pb-0 sm:pr-4">
                    <span className="text-[10px] font-bold uppercase text-slate-500 block">Communication Channels</span>
                    <div className="flex items-center gap-2 text-slate-800">
                      <Phone className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                      <span><strong>Primary Mobile:</strong> {p.mobileNumber || 'N/A'}</span>
                    </div>
                    {p.alternateMobileNumber && (
                      <div className="flex items-center gap-2 text-slate-700">
                        <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span><strong>Alternate Mobile:</strong> {p.alternateMobileNumber}</span>
                      </div>
                    )}
                    <div className="flex items-center gap-2 text-slate-800 truncate">
                      <Mail className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                      <span className="truncate"><strong>Official Email:</strong> {p.officialEmail || 'N/A'}</span>
                    </div>
                    {p.personalEmail && (
                      <div className="flex items-center gap-2 text-slate-700 truncate">
                        <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="truncate"><strong>Personal Email:</strong> {p.personalEmail}</span>
                      </div>
                    )}
                  </div>

                  {/* Addresses */}
                  <div className="space-y-2">
                    <span className="text-[10px] font-bold uppercase text-slate-500 block">Residential Addresses</span>
                    <div>
                      <span className="text-[10px] font-bold text-indigo-900 block uppercase">
                        Current Residential Address:
                      </span>
                      <p className="text-slate-800 leading-snug">
                        {currentAddress
                          ? `${currentAddress.addressLine1}${currentAddress.city ? `, ${currentAddress.city}` : ''}${
                              currentAddress.province ? `, ${currentAddress.province}` : ''
                            }`
                          : 'No current residential address recorded'}
                      </p>
                    </div>
                    <div>
                      <span className="text-[10px] font-bold text-slate-700 block uppercase">
                        Permanent Address:
                      </span>
                      <p className="text-slate-700 leading-snug">
                        {permanentAddress
                          ? `${permanentAddress.addressLine1}${permanentAddress.city ? `, ${permanentAddress.city}` : ''}${
                              permanentAddress.province ? `, ${permanentAddress.province}` : ''
                            }`
                          : currentAddress
                          ? 'Same as Current Address'
                          : 'No permanent address recorded'}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* ------------------------------------------------------------------ */}
              {/* BAND 5: EMERGENCY CONTACT & NEXT OF KIN */}
              {/* ------------------------------------------------------------------ */}
              <div className="border border-slate-300 rounded overflow-hidden">
                <div className="bg-slate-800 px-3 py-1.5 flex items-center justify-between text-white">
                  <span className="text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5">
                    <HeartHandshake className="w-3.5 h-3.5 text-rose-400" />
                    <span>5. Emergency Contact & Next of Kin</span>
                  </span>
                  <span className="text-[10px] text-slate-300 font-mono">Immediate Notification</span>
                </div>
                <div className="p-3 bg-white grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div>
                    <span className="text-slate-500 text-[10px] uppercase font-medium block">Contact Person Name</span>
                    <strong className="text-slate-900 font-bold">
                      {emergencyContact?.contactName || 'No emergency contact registered'}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500 text-[10px] uppercase font-medium block">Relationship</span>
                    <span className="font-semibold text-slate-800">
                      {emergencyContact?.relationship || 'Next of Kin'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 text-[10px] uppercase font-medium block">Emergency Contact Phone</span>
                    <span className="font-mono font-bold text-rose-900">
                      {emergencyContact?.mobile || 'N/A'}
                    </span>
                  </div>
                </div>
              </div>

              {/* ------------------------------------------------------------------ */}
              {/* BAND 6: SALARY DISBURSEMENT & BANKING DETAILS */}
              {/* ------------------------------------------------------------------ */}
              {showBankDetails && (
                <div className="border border-slate-300 rounded overflow-hidden">
                  <div className="bg-slate-800 px-3 py-1.5 flex items-center justify-between text-white">
                    <span className="text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5">
                      <CreditCard className="w-3.5 h-3.5 text-emerald-400" />
                      <span>6. Salary Disbursement & Banking Credentials</span>
                    </span>
                    <span className="text-[10px] text-slate-300 font-mono">Financial Clearance</span>
                  </div>
                  <div className="p-3 bg-white grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    <div>
                      <span className="text-slate-500 text-[10px] uppercase font-medium block">Disbursement Method</span>
                      <strong className="text-emerald-800 font-bold">
                        {p.salaryPaymentMethod === 'CASH'
                          ? 'Cash in Hand'
                          : p.salaryPaymentMethod === 'CROSS_CHEQUE'
                          ? 'Account Payee Cross Cheque'
                          : 'Automated Bank Advice Transfer'}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-500 text-[10px] uppercase font-medium block">Primary Bank Name</span>
                      <span className="font-semibold text-slate-900">
                        {primaryBank?.bankName || 'Askari Bank Limited'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 text-[10px] uppercase font-medium block">Bank Account Title</span>
                      <span className="font-semibold text-slate-900">
                        {primaryBank?.accountTitle || p.fullName}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 text-[10px] uppercase font-medium block">Account / IBAN Number</span>
                      <span className="font-mono font-bold text-slate-950">
                        {primaryBank?.iban || primaryBank?.accountNumber || '0000000000'}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* ------------------------------------------------------------------ */}
              {/* BAND 7: INSTITUTIONAL SIGN-OFF & ATTESTATION (CRYSTAL FOOTER) */}
              {/* ------------------------------------------------------------------ */}
              {showSignatures && (
                <div className="border-t-2 border-slate-900 pt-3 mt-6 space-y-3">
                  <div className="text-[10px] text-slate-500 uppercase tracking-wider font-bold">
                    7. Institutional Attestation & Formal Sign-Off Ledger
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
                    {/* 1. Employee Signature */}
                    <div className="border border-slate-300 p-2.5 rounded bg-slate-50/50 flex flex-col justify-between h-24 text-[10px]">
                      <div>
                        <span className="font-bold text-slate-800 block uppercase">Employee Declaration</span>
                        <p className="text-[8px] text-slate-500 leading-tight">
                          Attested that personal & residential record is authentic.
                        </p>
                      </div>
                      <div className="border-t border-slate-400 pt-1 text-center">
                        <span className="text-slate-600 block">Signature & Date</span>
                      </div>
                    </div>

                    {/* 2. HR Operations */}
                    <div className="border border-slate-300 p-2.5 rounded bg-slate-50/50 flex flex-col justify-between h-24 text-[10px]">
                      <div>
                        <span className="font-bold text-slate-800 block uppercase">Prepared By</span>
                        <p className="text-[8px] text-slate-500 leading-tight">HR Personnel Operations</p>
                      </div>
                      <div className="border-t border-slate-400 pt-1 text-center">
                        <span className="text-slate-600 block">HR Executive Signature</span>
                      </div>
                    </div>

                    {/* 3. Verified by Audit / HOD */}
                    <div className="border border-slate-300 p-2.5 rounded bg-slate-50/50 flex flex-col justify-between h-24 text-[10px]">
                      <div>
                        <span className="font-bold text-slate-800 block uppercase">Verified By</span>
                        <p className="text-[8px] text-slate-500 leading-tight">Department Head / HR Audit</p>
                      </div>
                      <div className="border-t border-slate-400 pt-1 text-center">
                        <span className="text-slate-600 block">Manager HR & Admin</span>
                      </div>
                    </div>

                    {/* 4. Approved By GM / Board */}
                    <div className="border border-slate-300 p-2.5 rounded bg-slate-50/50 flex flex-col justify-between h-24 text-[10px]">
                      <div>
                        <span className="font-bold text-slate-800 block uppercase">Final Approval</span>
                        <p className="text-[8px] text-slate-500 leading-tight">Institutional Authorization</p>
                      </div>
                      <div className="border-t border-slate-400 pt-1 text-center">
                        <span className="text-slate-600 block">Director / GM Operations</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Crystal Document Footer line */}
              <div className="pt-2 text-[9px] text-slate-400 flex flex-wrap justify-between items-center border-t border-slate-200 font-mono">
                <span>System: HRMS Enterprise Edition (Dossier Engine)</span>
                <span>Ref: CPI-HR-DOS-{p.employeeId}</span>
                <span>Printed: {new Date().toLocaleString()} by {user?.firstName || 'HR Administrator'}</span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Print-specific style injection to guarantee A4 portrait perfection */}
      <style dangerouslySetInnerHTML={{
        __html: `
          @media print {
            body {
              background: #ffffff !important;
              color: #000000 !important;
              margin: 0 !important;
              padding: 0 !important;
            }
            @page {
              size: A4 portrait;
              margin: 8mm 8mm 8mm 8mm;
            }
            #crystal-dossier-print-sheet {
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
            * {
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
          }
        `,
      }} />
    </div>
  );
};
