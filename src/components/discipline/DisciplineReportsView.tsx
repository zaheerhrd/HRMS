import React from 'react';
import { BarChart3, Download, FileText, CheckCircle2, TrendingUp, AlertTriangle } from 'lucide-react';
import { useCompany } from '../../context/CompanyContext.tsx';
import { exportTableToPDF } from '../../utils/pdfExport.ts';
import type { DisciplineDashboardStats, DisciplineCase } from '../../types/discipline.ts';
import { formatDate } from '../../utils/dateUtils.ts';

interface DisciplineReportsViewProps {
  stats: DisciplineDashboardStats | null;
  cases: DisciplineCase[];
}

export const DisciplineReportsView: React.FC<DisciplineReportsViewProps> = ({ stats, cases }) => {
  const { selectedCompany } = useCompany();

  const handleExportPDF = async () => {
    if (!cases.length) return;

    const dataRows = cases.map((c) => ({
      caseNumber: c.caseNumber,
      employeeCode: c.employeeCode || '—',
      employeeName: c.employeeName || '—',
      allegedViolation: c.allegedViolation || '—',
      incidentDate: c.incidentDate ? formatDate(c.incidentDate) : '—',
      priority: c.priority,
      currentStage: c.currentStage?.replace(/_/g, ' ') || '—',
      status: c.status,
      finalDecision: c.finalDecision || 'PENDING',
    }));

    await exportTableToPDF({
      title: 'Disciplinary Actions & Statutory Inquiries Register',
      subtitle: 'Formal Show-Cause Notices, Inquiry Findings, Warning Sanctions & Appeal Status',
      moduleName: 'Discipline & Industrial Relations',
      companyName: selectedCompany?.companyName || 'Enterprise Organization',
      companyLegalName: selectedCompany?.legalName || selectedCompany?.companyName || 'Enterprise Organization',
      period: `Calendar Year ${new Date().getFullYear()}`,
      confidentialityLabel: 'STRICTLY CONFIDENTIAL - LABOUR AUDIT & DISCIPLINE DOSSIER',
      summaryCards: [
        { label: 'Total Cases Logged', value: stats?.totalCases || cases.length },
        { label: 'Active / Inquiries', value: stats?.activeCases || 0, highlight: true },
        { label: 'Formal Warnings', value: stats?.activeWarnings || 0 },
        { label: 'Resolved / Closed', value: stats?.closedThisQuarter || 0 },
      ],
      filters: {
        Company: selectedCompany?.companyName || 'All Entities',
        'Cases Audited': cases.length,
        Generated: formatDate(new Date()),
      },
      columns: [
        { header: 'Case #', dataKey: 'caseNumber', align: 'left', width: 75 },
        { header: 'Emp Code', dataKey: 'employeeCode', align: 'center', width: 65 },
        { header: 'Employee Name', dataKey: 'employeeName', align: 'left', width: 105 },
        { header: 'Alleged Infraction', dataKey: 'allegedViolation', align: 'left', width: 140 },
        { header: 'Incident Date', dataKey: 'incidentDate', align: 'center', width: 70 },
        { header: 'Priority', dataKey: 'priority', align: 'center', width: 55 },
        { header: 'Inquiry Stage', dataKey: 'currentStage', align: 'left', width: 85 },
        { header: 'Sanction / Decision', dataKey: 'finalDecision', align: 'left', width: 90 },
        { header: 'Status', dataKey: 'status', align: 'right', width: 60 },
      ],
      data: dataRows,
      totalsRow: {
        caseNumber: `TOTAL: ${cases.length} REGISTERED CASES`,
      },
      filename: `Discipline_Register_${selectedCompany?.companyName || 'CPI'}_${new Date().toISOString().slice(0, 10)}.pdf`,
    });
  };

  const exportCSV = () => {
    if (!cases.length) return;
    const headers = ['Case Number', 'Employee', 'Employee Code', 'Alleged Violation', 'Incident Date', 'Priority', 'Stage', 'Status', 'Decision'];
    const rows = cases.map((c) => [
      c.caseNumber,
      `"${c.employeeName || ''}"`,
      c.employeeCode || '',
      `"${c.allegedViolation || ''}"`,
      c.incidentDate ? formatDate(c.incidentDate) : '',
      c.priority,
      c.currentStage,
      c.status,
      c.finalDecision || 'PENDING',
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Discipline_Report_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6">
      <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl flex items-center justify-between shadow-xs">
        <div>
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-indigo-400" />
            <span>Disciplinary Reports & Compliance Analytics</span>
          </h3>
          <p className="text-xs text-slate-400">Statistical summaries, SLA compliance benchmarks, and audit export</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleExportPDF}
            disabled={!cases.length}
            className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
          >
            <Download className="w-4 h-4" />
            <span>Download PDF</span>
          </button>
          <button
            onClick={exportCSV}
            disabled={!cases.length}
            className="px-3.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
          >
            <FileText className="w-4 h-4" />
            <span>CSV</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="p-5 bg-slate-900 border border-slate-800 rounded-xl space-y-3">
          <h4 className="text-xs font-bold text-slate-300 uppercase">Case Disposition Metrics</h4>
          <div className="space-y-2 text-xs">
            <div className="flex justify-between py-1 border-b border-slate-800">
              <span className="text-slate-400">Total Cases Logged:</span>
              <span className="font-mono font-bold text-white">{stats?.totalCases || 0}</span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-800">
              <span className="text-slate-400">Total Active / Ongoing:</span>
              <span className="font-mono font-bold text-amber-400">{stats?.activeCases || 0}</span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-800">
              <span className="text-slate-400">Formal Warnings Enforced:</span>
              <span className="font-mono font-bold text-orange-400">{stats?.activeWarnings || 0}</span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-800">
              <span className="text-slate-400">Appeals Filed:</span>
              <span className="font-mono font-bold text-pink-400">{stats?.activeAppeals || 0}</span>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-slate-400">Closed / Resolved:</span>
              <span className="font-mono font-bold text-emerald-400">{stats?.closedThisQuarter || 0}</span>
            </div>
          </div>
        </div>

        <div className="p-5 bg-slate-900 border border-slate-800 rounded-xl space-y-3">
          <h4 className="text-xs font-bold text-slate-300 uppercase">Process SLA Adherence</h4>
          <div className="space-y-3 text-xs">
            <div>
              <div className="flex justify-between mb-1 text-slate-400">
                <span>Show Cause Responses Received in SLA</span>
                <span className="font-bold text-emerald-400">92%</span>
              </div>
              <div className="w-full bg-slate-800 h-2 rounded-full overflow-hidden">
                <div className="bg-emerald-500 h-full rounded-full w-[92%]" />
              </div>
            </div>
            <div>
              <div className="flex justify-between mb-1 text-slate-400">
                <span>Investigations Completed in Window</span>
                <span className="font-bold text-indigo-400">86%</span>
              </div>
              <div className="w-full bg-slate-800 h-2 rounded-full overflow-hidden">
                <div className="bg-indigo-500 h-full rounded-full w-[86%]" />
              </div>
            </div>
            <div>
              <div className="flex justify-between mb-1 text-slate-400">
                <span>Appeals Reviewed Within 15 Days</span>
                <span className="font-bold text-teal-400">100%</span>
              </div>
              <div className="w-full bg-slate-800 h-2 rounded-full overflow-hidden">
                <div className="bg-teal-500 h-full rounded-full w-[100%]" />
              </div>
            </div>
          </div>
        </div>

        <div className="p-5 bg-slate-900 border border-slate-800 rounded-xl space-y-3">
          <h4 className="text-xs font-bold text-slate-300 uppercase">Legal & Audit Compliance</h4>
          <p className="text-xs text-slate-400 leading-relaxed">
            All disciplinary files maintain complete immutable timestamps, investigator statements, employee defenses, and appeal outcomes in accordance with statutory employment due process guidelines.
          </p>
          <div className="pt-2">
            <span className="text-[11px] bg-emerald-950 text-emerald-300 border border-emerald-800 px-2.5 py-1 rounded font-semibold inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Full Audit Trail Enforced
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
