import React, { useState, useEffect } from 'react';
import { Download, FileText, BarChart3, Clock, CheckCircle2, Filter } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { ERCase } from '../../types/er.ts';

import { exportTableToPDF } from '../../utils/pdfExport.ts';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const ERReportsView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompanyId, selectedCompany } = useCompany();

  const [reportType, setReportType] = useState<'REGISTER' | 'AGING' | 'RESOLUTIONS'>('REGISTER');
  const [cases, setCases] = useState<ERCase[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadReportData();
  }, [selectedCompanyId, reportType]);

  const loadReportData = async () => {
    setLoading(true);
    try {
      const compParam = selectedCompanyId ? `?companyId=${selectedCompanyId}` : '';
      const res = await authFetch(`/api/er/cases${compParam}`);
      if (res.ok) {
        setCases(await res.json());
      }
    } catch (err: any) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleExportPDF = async () => {
    if (cases.length === 0) return;

    const titles: Record<string, { title: string; subtitle: string }> = {
      REGISTER: {
        title: 'Employee Relations & Grievance Register Audit',
        subtitle: 'Formal Workplace Grievances, Discrimination & Harassment Case Dossier',
      },
      AGING: {
        title: 'Employee Relations Case Aging & SLA Adherence',
        subtitle: 'Unresolved Complaints, Investigation Latency & Escalation Tracking',
      },
      RESOLUTIONS: {
        title: 'Employee Relations Settlement & Resolution Register',
        subtitle: 'Formal Mediation Outcomes, Settlements & Disciplinary Actions',
      },
    };

    const currentMeta = titles[reportType] || titles.REGISTER;

    const dataRows = cases.map((c) => ({
      caseNumber: c.caseNumber,
      caseType: c.caseType?.replace(/_/g, ' ') || 'General',
      subject: c.subject || '—',
      complainant: c.employeeName || 'Confidential / Anon',
      respondent: c.respondentEmployeeName || c.respondentName || '—',
      priority: c.priority,
      status: c.status?.replace(/_/g, ' '),
      targetSla: c.targetResolutionDate ? formatDate(c.targetResolutionDate) : '—',
      loggedDate: formatDate(c.createdAt),
    }));

    const resolvedCount = cases.filter((c) => c.status === 'RESOLVED' || c.status === 'CLOSED').length;
    const highPriorityCount = cases.filter((c) => c.priority === 'HIGH' || c.priority === 'URGENT').length;
    const activeCount = cases.filter((c) => c.status !== 'RESOLVED' && c.status !== 'CLOSED').length;

    await exportTableToPDF({
      title: currentMeta.title,
      subtitle: currentMeta.subtitle,
      moduleName: 'Employee Relations & Workplace Harmony',
      companyName: selectedCompany?.companyName || 'Enterprise Organization',
      companyLegalName: selectedCompany?.legalName || selectedCompany?.companyName || 'Enterprise Organization',
      period: `Calendar Year ${new Date().getFullYear()}`,
      confidentialityLabel: 'STRICTLY CONFIDENTIAL - WORKPLACE RELATIONS AUDIT',
      summaryCards: [
        { label: 'Total Grievances', value: cases.length },
        { label: 'Active Inquiries', value: activeCount, highlight: true },
        { label: 'Urgent / High Priority', value: highPriorityCount },
        { label: 'Settled / Closed', value: resolvedCount },
      ],
      filters: {
        Company: selectedCompany?.name || 'All Entities',
        Category: reportType,
        'Cases Logged': cases.length,
        Generated: formatDate(new Date()),
      },
      columns: [
        { header: 'Case #', dataKey: 'caseNumber', align: 'left', width: 75 },
        { header: 'Type', dataKey: 'caseType', align: 'center', width: 75 },
        { header: 'Subject / Complaint', dataKey: 'subject', align: 'left', width: 140 },
        { header: 'Complainant', dataKey: 'complainant', align: 'left', width: 95 },
        { header: 'Respondent', dataKey: 'respondent', align: 'left', width: 95 },
        { header: 'Priority', dataKey: 'priority', align: 'center', width: 55 },
        { header: 'Status', dataKey: 'status', align: 'center', width: 65 },
        { header: 'SLA Date', dataKey: 'targetSla', align: 'center', width: 65 },
        { header: 'Logged', dataKey: 'loggedDate', align: 'right', width: 65 },
      ],
      data: dataRows,
      totalsRow: {
        caseNumber: `TOTAL: ${cases.length} GRIEVANCE FILES`,
      },
      filename: `ER_${reportType}_${selectedCompany?.name || 'CPI'}_${new Date().toISOString().slice(0, 10)}.pdf`,
    });
  };

  const handleExportCSV = () => {
    if (cases.length === 0) {
      alert('No data available to export');
      return;
    }

    const headers = ['Case #', 'Type', 'Subject', 'Complainant', 'Respondent', 'Priority', 'Status', 'Target SLA', 'Logged Date'];
    const rows = cases.map((c) => [
      c.caseNumber,
      c.caseType,
      `"${(c.subject || '').replace(/"/g, '""')}"`,
      `"${(c.employeeName || 'Anonymous').replace(/"/g, '""')}"`,
      `"${(c.respondentEmployeeName || c.respondentName || '').replace(/"/g, '""')}"`,
      c.priority,
      c.status,
      c.targetResolutionDate ? formatDate(c.targetResolutionDate) : '',
      formatDate(c.createdAt),
    ]);

    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `ER_Report_${reportType}_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-4">
      {/* Top Filter and Export Bar */}
      <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-xs flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Employee Relations Reports & Registers</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Audit-grade complaint registers, case aging analytics, and resolution compliance logs
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(['REGISTER', 'AGING', 'RESOLUTIONS'] as const).map((t) => (
              <button
                key={t}
                onClick={() => setReportType(t)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                  reportType === t ? 'bg-white text-slate-900 shadow-xs font-semibold' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t === 'REGISTER' ? 'Register' : t === 'AGING' ? 'Case Aging' : 'Resolutions'}
              </button>
            ))}
          </div>

          <button
            onClick={handleExportPDF}
            disabled={cases.length === 0}
            className="px-3.5 py-1.5 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors flex items-center gap-1.5 shrink-0 shadow-xs cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download PDF</span>
          </button>
          <button
            onClick={handleExportCSV}
            disabled={cases.length === 0}
            className="px-3.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-50"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>
        </div>
      </div>

      {/* Report Data Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        {loading ? (
          <div className="py-16 text-center text-slate-400 text-xs">Generating report data...</div>
        ) : cases.length === 0 ? (
          <div className="py-16 text-center text-slate-400 text-xs">No records available for this report.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <th className="py-3 px-4">Case #</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Subject</th>
                  <th className="py-3 px-4">Parties Involved</th>
                  <th className="py-3 px-4">Logged Date</th>
                  <th className="py-3 px-4">Target SLA</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Aging (Days)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {cases.map((c) => {
                  const created = new Date(c.createdAt).getTime();
                  const end = c.closureDate ? new Date(c.closureDate).getTime() : Date.now();
                  const daysOpen = Math.max(0, Math.round((end - created) / (1000 * 60 * 60 * 24)));
                  const isOverdue = c.targetResolutionDate && new Date(c.targetResolutionDate).getTime() < Date.now() && !['RESOLVED', 'CLOSED'].includes(c.status);

                  return (
                    <tr key={c.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4 font-mono font-bold text-slate-900 whitespace-nowrap">
                        {c.caseNumber}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap font-medium text-slate-700">
                        {formatStatusLabel(c.caseType)}
                      </td>
                      <td className="py-3 px-4 max-w-xs truncate text-slate-800">
                        {c.subject}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-slate-600">
                        {c.employeeName || 'Anonymous'} vs {c.respondentEmployeeName || c.respondentName || '—'}
                      </td>
                      <td className="py-3 px-4 font-mono whitespace-nowrap text-slate-500">
                        {formatDate(c.createdAt)}
                      </td>
                      <td className="py-3 px-4 font-mono whitespace-nowrap text-slate-500">
                        {c.targetResolutionDate || '—'}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap font-medium text-slate-800">
                        {formatStatusLabel(c.status)}
                      </td>
                      <td className="py-3 px-4 font-mono whitespace-nowrap">
                        <span className={isOverdue ? 'text-rose-600 font-bold' : 'text-slate-700'}>
                          {daysOpen} days
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
