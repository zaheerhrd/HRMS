import React, { useState, useEffect } from 'react';
import {
  BarChart3,
  Download,
  Calendar,
  FileText,
  PieChart,
  Users,
  Clock,
  DollarSign,
  Award,
  Filter,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';

import { exportTableToPDF, formatPKR, formatNumber } from '../../utils/pdfExport.ts';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const TrainingReportsView: React.FC = () => {
  const { authFetch } = useAuth();
  const { currentCompany } = useCompany();

  const [summaryData, setSummaryData] = useState<{
    programsByCategory: Array<{ category: string; count: number; totalDuration: string }>;
    sessionsByStatus: Array<{ status: string; count: number }>;
    costsByCategory: Array<{ costCategory: string; total: string }>;
  } | null>(null);

  const [isLoading, setIsLoading] = useState(true);

  const loadReports = async () => {
    setIsLoading(true);
    try {
      const compParam = currentCompany ? `?companyId=${currentCompany.id}` : '';
      const res = await authFetch(`/api/training/reports/summary${compParam}`);
      if (res.ok) {
        setSummaryData(await res.json());
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadReports();
  }, [currentCompany]);

  const handleExportPDF = async () => {
    if (!summaryData) return;

    const programs = summaryData.programsByCategory || [];
    const costs = summaryData.costsByCategory || [];
    const sessions = summaryData.sessionsByStatus || [];

    const totalPrograms = programs.reduce((acc, p) => acc + (p.count || 0), 0);
    const totalDuration = programs.reduce((acc, p) => acc + (parseFloat(p.totalDuration) || 0), 0);
    const totalCost = costs.reduce((acc, c) => acc + (parseFloat(c.total) || 0), 0);
    const totalSessions = sessions.reduce((acc, s) => acc + (s.count || 0), 0);

    const rows = programs.map((p, index) => {
      const costItem = costs[index];
      const sessionItem = sessions[index];
      return {
        category: p.category.replace(/_/g, ' '),
        programsCount: p.count,
        durationHours: `${p.totalDuration || 0} hrs`,
        batchStatus: sessionItem ? `${sessionItem.status}: ${sessionItem.count}` : '—',
        costCategory: costItem ? costItem.costCategory.replace(/_/g, ' ') : '—',
        costPKR: costItem ? formatPKR(costItem.total) : '—',
      };
    });

    await exportTableToPDF({
      title: 'Training & Development Executive Audit Report',
      subtitle: 'Curriculum Distribution, Cohort Statuses, Hours Logged & Training Budget Allocation',
      moduleName: 'Learning & Development',
      companyName: currentCompany?.companyName || 'Enterprise Organization',
      companyLegalName: currentCompany?.legalName || currentCompany?.companyName || 'Enterprise Organization',
      period: `Calendar Year ${new Date().getFullYear()}`,
      confidentialityLabel: 'CONFIDENTIAL - CORPORATE L&D AUDIT',
      summaryCards: [
        { label: 'Active Curriculums', value: totalPrograms },
        { label: 'Training Hours', value: `${totalDuration} hrs`, highlight: true },
        { label: 'Cohorts / Batches', value: totalSessions },
        { label: 'Total L&D Spend', value: formatPKR(totalCost) },
      ],
      filters: {
        Company: currentCompany?.name || 'All Entities',
        Generated: formatDate(new Date()),
      },
      columns: [
        { header: 'Training Category', dataKey: 'category', align: 'left', width: 140 },
        { header: 'Programs', dataKey: 'programsCount', align: 'center', width: 65 },
        { header: 'Logged Duration', dataKey: 'durationHours', align: 'center', width: 85 },
        { header: 'Session Cohorts', dataKey: 'batchStatus', align: 'left', width: 100 },
        { header: 'Cost Head', dataKey: 'costCategory', align: 'left', width: 100 },
        { header: 'Budget Allocated', dataKey: 'costPKR', align: 'right', width: 90 },
      ],
      data: rows,
      totalsRow: {
        category: 'TOTAL L&D PORTFOLIO',
        programsCount: totalPrograms,
        durationHours: `${totalDuration} hrs`,
        batchStatus: `${totalSessions} Batches`,
        costCategory: 'Total Investment',
        costPKR: formatPKR(totalCost),
      },
      filename: `Training_Analytics_${currentCompany?.name || 'CPI'}_${new Date().toISOString().slice(0, 10)}.pdf`,
    });
  };

  const handleExportCSV = () => {
    if (!summaryData) return;

    let csvContent = 'data:text/csv;charset=utf-8,Category,Program Count,Total Duration (Hours)\n';
    summaryData.programsByCategory.forEach((row) => {
      csvContent += `${row.category},${row.count},${row.totalDuration || 0}\n`;
    });

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Training_Curriculum_Summary_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-2xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-indigo-600" />
            Training Reports & Compliance Analytics
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Aggregated metrics on curriculum distribution, session statuses, cost breakdowns, and audit exports.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleExportPDF}
            disabled={!summaryData}
            className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg flex items-center gap-1.5 transition-colors shadow-2xs cursor-pointer disabled:opacity-50"
          >
            <Download className="w-4 h-4" />
            Download PDF
          </button>
          <button
            onClick={handleExportCSV}
            disabled={!summaryData}
            className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg flex items-center gap-1.5 transition-colors shadow-2xs cursor-pointer disabled:opacity-50"
          >
            <FileText className="w-4 h-4 text-slate-600" />
            Export CSV
          </button>
        </div>
      </div>

      {isLoading ? (
        <div className="py-12 text-center text-xs text-slate-400">Loading training analytics...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Programs by Category */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-2xs space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <PieChart className="w-4 h-4 text-indigo-600" />
                Curriculum by Category
              </h3>
            </div>

            <div className="space-y-3">
              {summaryData?.programsByCategory.map((c) => (
                <div key={c.category} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-700">{c.category.replace('_', ' ')}</span>
                    <span className="text-slate-500 font-bold">{c.count} programs ({c.totalDuration || 0}h)</span>
                  </div>
                  <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                    <div
                      className="bg-indigo-600 h-full rounded-full"
                      style={{ width: `${Math.min(100, Number(c.count) * 20)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Sessions by Status */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-2xs space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Calendar className="w-4 h-4 text-blue-600" />
                Batch Cohort Statuses
              </h3>
            </div>

            <div className="space-y-3">
              {summaryData?.sessionsByStatus.map((s) => (
                <div key={s.status} className="p-3 bg-slate-50 rounded-xl flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-700 uppercase">{formatStatusLabel(s.status)}</span>
                  <span className="font-bold text-blue-700 bg-blue-100/70 px-2 py-0.5 rounded">
                    {s.count} Batches
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Costs by Category */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-2xs space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <DollarSign className="w-4 h-4 text-emerald-600" />
                Expense Breakdown
              </h3>
            </div>

            <div className="space-y-3">
              {summaryData?.costsByCategory.map((cost) => (
                <div key={cost.costCategory} className="p-3 bg-slate-50 rounded-xl flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-700">{cost.costCategory.replace('_', ' ')}</span>
                  <span className="font-bold text-slate-900">
                    ${Number(cost.total || 0).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
