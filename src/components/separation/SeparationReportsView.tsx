import React from 'react';
import {
  BarChart3,
  Download,
  Calendar,
  Building2,
  TrendingDown,
  FileSpreadsheet,
  PieChart,
} from 'lucide-react';
import { useCompany } from '../../context/CompanyContext.tsx';
import { exportTableToPDF } from '../../utils/pdfExport.ts';
import type { SeparationCase, SeparationDashboardStats } from '../../types/separation.ts';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

interface SeparationReportsViewProps {
  stats: SeparationDashboardStats | null;
  cases: SeparationCase[];
}

export const SeparationReportsView: React.FC<SeparationReportsViewProps> = ({ stats, cases }) => {
  const { selectedCompany } = useCompany();

  const handleExportPDF = async () => {
    if (cases.length === 0) return;

    const completed = cases.filter((c) => c.status === 'COMPLETED').length;
    const inProgress = cases.filter((c) => c.status !== 'COMPLETED' && c.status !== 'REJECTED').length;
    const voluntary = cases.filter((c) => c.separationType === 'RESIGNATION' || c.separationType === 'RETIREMENT').length;

    const dataRows = cases.map((c) => ({
      caseNumber: c.caseNumber,
      employeeCode: c.employeeCode || '—',
      employeeName: c.employeeName || '—',
      department: c.departmentName || '—',
      separationType: formatStatusLabel(c.separationType, 'Resignation'),
      currentStage: formatStatusLabel(c.currentStage),
      initiationDate: formatDate(c.initiationDate, '—'),
      approvedLwd: formatDate(c.approvedLastWorkingDate || c.proposedLastWorkingDate, '—'),
      reasonCategory: formatStatusLabel(c.reasonCategory, 'Personal'),
      status: formatStatusLabel(c.status),
    }));

    await exportTableToPDF({
      title: 'Employee Separation & Attrition Register Audit',
      subtitle: 'Exit Interviews, Clearance Department Sign-offs & Full and Final Settlement Records',
      moduleName: 'Employee Separation & Offboarding',
      companyName: selectedCompany?.companyName || 'Enterprise Organization',
      companyLegalName: selectedCompany?.legalName || selectedCompany?.companyName || 'Enterprise Organization',
      period: `Calendar Year ${new Date().getFullYear()}`,
      confidentialityLabel: 'CONFIDENTIAL - HUMAN CAPITAL ATTRITION AUDIT',
      summaryCards: [
        { label: 'Total Historical Exits', value: cases.length },
        { label: 'Cleared & Settled', value: completed, highlight: true },
        { label: 'In-Flight Clearances', value: inProgress },
        { label: 'Voluntary Exits', value: voluntary },
      ],
      filters: {
        Company: selectedCompany?.name || 'All Entities',
        'Separations Logged': cases.length,
        Generated: formatDate(new Date()),
      },
      columns: [
        { header: 'Case #', dataKey: 'caseNumber', align: 'left', width: 75 },
        { header: 'Emp Code', dataKey: 'employeeCode', align: 'center', width: 65 },
        { header: 'Employee Name', dataKey: 'employeeName', align: 'left', width: 110 },
        { header: 'Department', dataKey: 'department', align: 'left', width: 100 },
        { header: 'Exit Type', dataKey: 'separationType', align: 'center', width: 75 },
        { header: 'Stage', dataKey: 'currentStage', align: 'left', width: 85 },
        { header: 'Initiated', dataKey: 'initiationDate', align: 'center', width: 65 },
        { header: 'Last Working Day', dataKey: 'approvedLwd', align: 'center', width: 75 },
        { header: 'Reason', dataKey: 'reasonCategory', align: 'left', width: 90 },
        { header: 'Status', dataKey: 'status', align: 'right', width: 65 },
      ],
      data: dataRows,
      totalsRow: {
        caseNumber: `TOTAL: ${cases.length} SEPARATION DOSSIERS`,
      },
      filename: `Separation_Report_${selectedCompany?.name || 'CPI'}_${new Date().toISOString().slice(0, 10)}.pdf`,
    });
  };

  const handleExportCsv = () => {
    if (cases.length === 0) {
      alert('No separation records to export.');
      return;
    }

    const headers = [
      'Case Number',
      'Employee Name',
      'Employee Code',
      'Department',
      'Separation Type',
      'Current Stage',
      'Initiation Date',
      'Proposed LWD',
      'Approved LWD',
      'Notice Days',
      'Reason Category',
      'Status',
    ];

    const rows = cases.map((c) => [
      c.caseNumber,
      `"${c.employeeName || ''}"`,
      c.employeeCode || '',
      `"${c.departmentName || ''}"`,
      formatStatusLabel(c.separationType, ''),
      formatStatusLabel(c.currentStage, ''),
      formatDate(c.initiationDate, ''),
      formatDate(c.proposedLastWorkingDate, ''),
      formatDate(c.approvedLastWorkingDate, ''),
      c.contractualNoticeDays,
      formatStatusLabel(c.reasonCategory, ''),
      formatStatusLabel(c.status, ''),
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Separation_Report_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-150">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
        <div>
          <h3 className="font-bold text-slate-800 text-sm">Separation & Attrition Reports</h3>
          <p className="text-xs text-slate-500">
            Export comprehensive turnover records and analyze separation distribution across business units
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportPDF}
            disabled={cases.length === 0}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold flex items-center gap-2 shadow-xs cursor-pointer shrink-0 disabled:opacity-50"
          >
            <Download className="w-4 h-4" />
            <span>Download PDF</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={cases.length === 0}
            className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold flex items-center gap-2 shadow-xs cursor-pointer shrink-0 disabled:opacity-50"
          >
            <FileSpreadsheet className="w-4 h-4 text-slate-600" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="p-4 bg-white rounded-xl border border-slate-200 space-y-2">
          <span className="text-slate-500 text-xs font-medium">Total Historical Exits</span>
          <div className="text-2xl font-bold text-slate-900">{cases.length}</div>
          <span className="text-[11px] text-slate-400">All registered separation files</span>
        </div>

        <div className="p-4 bg-white rounded-xl border border-slate-200 space-y-2">
          <span className="text-slate-500 text-xs font-medium">Completed / Closed Cases</span>
          <div className="text-2xl font-bold text-emerald-700">
            {cases.filter((c) => c.status === 'COMPLETED').length}
          </div>
          <span className="text-[11px] text-emerald-600">Full clearance and settlements settled</span>
        </div>

        <div className="p-4 bg-white rounded-xl border border-slate-200 space-y-2">
          <span className="text-slate-500 text-xs font-medium">Voluntary vs Involuntary</span>
          <div className="flex items-center gap-3 text-xs font-bold text-slate-800 mt-1">
            <span>Voluntary (Resignations): {stats?.byType?.RESIGNATION ?? 0}</span>
            <span>•</span>
            <span>Involuntary: {(stats?.byType?.TERMINATION ?? 0) + (stats?.byType?.DISMISSAL ?? 0)}</span>
          </div>
          <span className="text-[11px] text-slate-400">Attrition category breakdown</span>
        </div>
      </div>
    </div>
  );
};
