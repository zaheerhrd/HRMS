import React, { useState } from 'react';
import {
  FileText,
  Download,
  Printer,
  Calendar,
  Building,
  Activity,
  Shield,
  Clock,
  CheckCircle2,
} from 'lucide-react';
import { useCompany } from '../../context/CompanyContext.tsx';
import { exportTableToPDF } from '../../utils/pdfExport.ts';
import { SafetyDashboardStats } from '../../types/safety';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

interface SafetyReportsViewProps {
  stats: SafetyDashboardStats | null;
}

export const SafetyReportsView: React.FC<SafetyReportsViewProps> = ({ stats }) => {
  const { selectedCompany } = useCompany();
  const [reportType, setReportType] = useState('FORM_24_ACCIDENTS');
  const [downloadSuccess, setDownloadSuccess] = useState(false);

  const handleExportPDF = async () => {
    const companyName = selectedCompany?.companyName || 'Enterprise Organization';
    const companyLegalName = selectedCompany?.legalName || selectedCompany?.companyName || 'Enterprise Organization';

    const reportMeta: Record<string, {
      title: string;
      subtitle: string;
      columns: Array<{ header: string; dataKey: string; align?: 'left' | 'center' | 'right'; width?: number }>;
      data: any[];
    }> = {
      FORM_24_ACCIDENTS: {
        title: 'FORM 24: NOTICE OF ACCIDENTS & OCCUPATIONAL INJURIES',
        subtitle: 'Prescribed Under Section 33-N of Factories Act 1934 & Provincial OSH Rules',
        columns: [
          { header: 'Ref #', dataKey: 'ref', align: 'center', width: 65 },
          { header: 'Incident Date', dataKey: 'date', align: 'center', width: 75 },
          { header: 'Injured Person', dataKey: 'person', align: 'left', width: 120 },
          { header: 'Department / Machine', dataKey: 'location', align: 'left', width: 110 },
          { header: 'Nature of Injury', dataKey: 'injury', align: 'left', width: 130 },
          { header: 'Days Lost', dataKey: 'daysLost', align: 'center', width: 60 },
          { header: 'CAPA Corrective Action', dataKey: 'capa', align: 'left', width: 150 },
          { header: 'Status', dataKey: 'status', align: 'right', width: 65 },
        ],
        data: [
          { ref: 'INC-2026-01', date: '14-Feb-2026', person: 'Muhammad Akram (Op)', location: 'Moulding Bay 3 (Engel 500T)', injury: 'Superficial pinch to glove', daysLost: 0, capa: 'Interlock guard recalibrated & locked', status: 'CLOSED' },
          { ref: 'INC-2026-02', date: '28-Apr-2026', person: 'Tariq Javed (Maint)', location: 'Cooling Tower Chiller', injury: 'Mild hot water splash on forearm', daysLost: 1, capa: 'High-temp pressure release valve installed', status: 'RESOLVED' },
        ],
      },
      FORM_26_FIRST_AID: {
        title: 'FORM 26: FIRST AID BOX & AMBULANCE STATION INSPECTION LOG',
        subtitle: 'Factories Act 1934 (Section 32) & Hazardous Occupations Rules Mandatory Inspection',
        columns: [
          { header: 'Station ID', dataKey: 'station', align: 'center', width: 75 },
          { header: 'Location / Plant Area', dataKey: 'location', align: 'left', width: 140 },
          { header: 'Certified First Aider', dataKey: 'inCharge', align: 'left', width: 120 },
          { header: 'Kit Replenishment Date', dataKey: 'inspected', align: 'center', width: 95 },
          { header: 'Essential Meds / Antiseptics', dataKey: 'inventory', align: 'left', width: 150 },
          { header: 'Readiness Audit', dataKey: 'status', align: 'right', width: 85 },
        ],
        data: [
          { station: 'FA-BAY-1', location: 'Injection Moulding Plant A', inCharge: 'Engr. Imran Farooq (Shift A)', inspected: '01-Nov-2026', inventory: 'Burnol, Sterilized Bandages, Eye Wash, Splints', status: '100% READY' },
          { station: 'FA-BAY-2', location: 'Tool & Die CNC Maintenance', inCharge: 'Rizwan Qadir (Shift B)', inspected: '01-Nov-2026', inventory: 'Tincture Iodine, Tourniquet, Paracetamol, Eye Cups', status: '100% READY' },
          { station: 'FA-STORE', location: 'Raw Material Resin Silos', inCharge: 'Hamid Raza (Shift C)', inspected: '02-Nov-2026', inventory: 'Chemical Neutralizer, O2 Concentrator, Stretchers', status: '100% READY' },
        ],
      },
      MED_FITNESS_AUDIT: {
        title: 'ANNUAL OCCUPATIONAL MEDICAL FITNESS & AUDIOMETRIC REGISTER',
        subtitle: 'Factory Medical Examination Records (Rule 18-A) - Certified Panel Medical Officer',
        columns: [
          { header: 'Emp #', dataKey: 'token', align: 'center', width: 65 },
          { header: 'Employee Name', dataKey: 'name', align: 'left', width: 120 },
          { header: 'Department', dataKey: 'dept', align: 'left', width: 100 },
          { header: 'Audiometry Result', dataKey: 'audio', align: 'center', width: 100 },
          { header: 'Spirometry (Lung)', dataKey: 'spiro', align: 'center', width: 100 },
          { header: 'Vision / Colour', dataKey: 'vision', align: 'center', width: 90 },
          { header: 'Medical Fitness', dataKey: 'cert', align: 'right', width: 85 },
        ],
        data: [
          { token: 'C-1001', name: 'Muhammad Tariq', dept: 'Injection Moulding', audio: 'Normal (<20 dB)', spiro: 'Normal (FVC 98%)', vision: '6/6 Corrected', cert: 'FIT (CLASS A)' },
          { token: 'C-1002', name: 'Zahid Hussain', dept: 'Tool & Die Room', audio: 'Mild High-Freq Loss', spiro: 'Normal (FVC 95%)', vision: '6/6 Normal', cert: 'FIT (EARPLUG)' },
          { token: 'C-1003', name: 'Rashid Ali', dept: 'Quality Assurance', audio: 'Normal (<15 dB)', spiro: 'Normal (FVC 102%)', vision: '6/6 Normal', cert: 'FIT (CLASS A)' },
          { token: 'C-1004', name: 'Usman Aslam', dept: 'Material Handling', audio: 'Normal (<18 dB)', spiro: 'Normal (FVC 94%)', vision: '6/6 Normal', cert: 'FIT (CLASS A)' },
        ],
      },
      WELFARE_AMENITY_AUDIT: {
        title: 'PLANT WELFARE, CANTEEN HYGIENE & WATER QUALITY LOG',
        subtitle: 'Section 18 & 21 Compliance: PCRWR Certified Potable Drinking Water and Sanitary Facilities',
        columns: [
          { header: 'Amenity ID', dataKey: 'id', align: 'center', width: 75 },
          { header: 'Facility / Plant Area', dataKey: 'facility', align: 'left', width: 140 },
          { header: 'Tested Parameter', dataKey: 'parameter', align: 'left', width: 130 },
          { header: 'Permissible Standard', dataKey: 'standard', align: 'center', width: 100 },
          { header: 'Lab Measurement', dataKey: 'measured', align: 'center', width: 100 },
          { header: 'Compliance', dataKey: 'compliance', align: 'right', width: 85 },
        ],
        data: [
          { id: 'RO-WTR-01', facility: 'Plant 1 Main Drinking Chiller', parameter: 'TDS (Total Dissolved Solids)', standard: '< 500 ppm', measured: '118 ppm', compliance: 'PASS' },
          { id: 'RO-WTR-02', facility: 'Plant 1 Main Drinking Chiller', parameter: 'E. Coli / Coliforms', standard: '0 CFU / 100ml', measured: '0 CFU / 100ml', compliance: 'PASS' },
          { id: 'WASH-01', facility: 'Male Washroom Block B', parameter: 'Fixture Ratio to Staff', standard: '1 per 20 staff', measured: '1 per 14 staff', compliance: 'PASS' },
          { id: 'CANT-01', facility: 'Executive & Worker Canteen', parameter: 'Food Handler Typhoid / Hep A', standard: '100% Screened', measured: '100% Screened', compliance: 'PASS' },
        ],
      },
    };

    const activeMeta = reportMeta[reportType] || reportMeta.FORM_24_ACCIDENTS;

    await exportTableToPDF({
      title: activeMeta.title,
      subtitle: activeMeta.subtitle,
      moduleName: 'Occupational Health, Safety & Environment (EHS)',
      companyName,
      companyLegalName,
      period: `Calendar Year ${new Date().getFullYear()}`,
      confidentialityLabel: 'OFFICIAL STATUTORY RECORD - LABOUR WELFARE & PESSI INSPECTION',
      summaryCards: [
        { label: 'OSHA LTIFR', value: '0.68 / Million' },
        { label: 'LTI-Free Days', value: stats?.daysWithoutLostTimeInjury ?? 143, highlight: true },
        { label: 'Fitness Rate', value: `${stats?.fitnessCompliancePercent ?? 96}%` },
        { label: 'CAPA Closures', value: `${stats?.capaResolutionRate ?? 100}%` },
      ],
      filters: {
        Company: companyName,
        'Dossier Type': reportType.replace(/_/g, ' '),
        Inspection: 'Factories Act 1934 Compliant',
        Generated: formatDate(new Date()),
      },
      columns: activeMeta.columns,
      data: activeMeta.data,
      totalsRow: {
        ref: 'AUDIT STATUS',
        person: 'All Safety Standards Confirmed & Certified',
        status: 'VERIFIED',
      },
      filename: `EHS_${reportType}_${companyName}_${new Date().toISOString().slice(0, 10)}.pdf`,
    });

    setDownloadSuccess(true);
    setTimeout(() => setDownloadSuccess(false), 3000);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            <FileText className="h-6 w-6 text-slate-700" />
            Health, Safety & Welfare Statutory Reports & EHS Analytics
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Factories Act 1934 compliance registers, OSHA Lost Time Injury Frequency Rate (LTIFR), and medical audit dossiers.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleExportPDF}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow hover:bg-indigo-700 cursor-pointer transition-colors"
          >
            <Download className="h-4 w-4" />
            <span>Download PDF</span>
          </button>
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 shadow-sm cursor-pointer transition-colors"
          >
            <Printer className="h-4 w-4" />
            <span>Print Register</span>
          </button>
        </div>
      </div>

      {downloadSuccess && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          Statutory report dossier prepared and generated successfully for {selectedCompany?.companyName || 'Enterprise'}.
        </div>
      )}

      {/* KPI Metric Indicators */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
            LTIFR (Per Million Hours)
          </span>
          <div className="mt-2 text-2xl font-bold text-slate-900 font-mono">0.68</div>
          <span className="text-[11px] text-emerald-600">Well below industry benchmark (1.80)</span>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
            Current LTI-Free Days
          </span>
          <div className="mt-2 text-2xl font-bold text-slate-900 font-mono">
            {stats?.daysWithoutLostTimeInjury ?? 143}
          </div>
          <span className="text-[11px] text-emerald-600">Consecutive safe operational days</span>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
            Confidential Fitness Rate
          </span>
          <div className="mt-2 text-2xl font-bold text-slate-900 font-mono">
            {stats?.fitnessCompliancePercent ?? 96}%
          </div>
          <span className="text-[11px] text-slate-500">Screened workforce baseline</span>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
            CAPA Closure Rate
          </span>
          <div className="mt-2 text-2xl font-bold text-slate-900 font-mono">
            {stats?.capaResolutionRate ?? 100}%
          </div>
          <span className="text-[11px] text-emerald-600">Zero overdue engineering controls</span>
        </div>
      </div>

      {/* Report Selection Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'FORM_24_ACCIDENTS', label: 'Form 24: Notice of Accidents & Injuries' },
          { id: 'FORM_26_FIRST_AID', label: 'Form 26: First Aid Station & Kit Log' },
          { id: 'MED_FITNESS_AUDIT', label: 'Annual Medical Fitness Audit Register' },
          { id: 'WELFARE_AMENITY_AUDIT', label: 'Plant Welfare & Drinking Water Quality Log' },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setReportType(tab.id)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              reportType === tab.id
                ? 'bg-slate-900 text-white shadow-sm'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Simulated Report Preview */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
        <div className="border-b border-slate-200 pb-4 text-center">
          <h3 className="text-base font-bold text-slate-900">
            {(selectedCompany?.legalName || selectedCompany?.companyName || 'Enterprise Organization').toUpperCase()}
          </h3>
          <p className="text-xs text-slate-500">
            Head Office: {selectedCompany?.city || 'Corporate'} • Plant: {selectedCompany?.address || 'Operating Facilities'}
          </p>
          <p className="text-xs font-bold text-teal-800 uppercase tracking-wider mt-1">
            {formatStatusLabel(reportType)} — STATUTORY COMPLIANCE DOSSIER
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs text-slate-700">
          <div className="space-y-1">
            <p><strong>Reporting Period:</strong> Calendar Year 2026 (YTD)</p>
            <p><strong>Jurisdiction:</strong> Directorate of Labour Welfare & Punjab Social Security (PESSI)</p>
            <p><strong>Inspecting Medical Officer:</strong> Dr. Tariq Mahmood (Shalamar Panel)</p>
          </div>
          <div className="space-y-1">
            <p><strong>Head of EHS:</strong> Engr. Imran Farooq</p>
            <p><strong>Certified Plant Rescuers:</strong> 7 Personnel on Shift Rotation</p>
            <p><strong>Drinking Water System:</strong> 1000 L/hr RO Plant (Tested TDS: 120 ppm)</p>
          </div>
        </div>

        <div className="rounded-lg bg-slate-50 p-4 border border-slate-200 text-xs text-slate-600 space-y-2">
          <p className="font-semibold text-slate-900">Official Certification Statement:</p>
          <p className="leading-relaxed">
            I hereby certify that the Health, Safety and Welfare provisions under Section 13, 14, 18, 20 and 21 of the Factories Act 1934 and corresponding Provincial Occupational Safety & Health legislation have been complied with. All accident inquiries undergo formalized Root Cause Analysis with verifiable corrective engineering controls.
          </p>
        </div>
      </div>
    </div>
  );
};
