import React, { useState, useEffect } from 'react';
import {
  BarChart3,
  Download,
  Filter,
  CheckCircle2,
  Users,
  Award,
  TrendingUp,
  FileSpreadsheet,
} from 'lucide-react';
import { useCompany } from '../../context/CompanyContext.tsx';

import { exportTableToPDF } from '../../utils/pdfExport.ts';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const PerformanceReportsView: React.FC = () => {
  const { selectedCompany } = useCompany();
  const [stats, setStats] = useState<any>({
    totalCycles: 0,
    totalReviews: 0,
    completedReviews: 0,
    averageScore: 0,
    activePips: 0,
    incrementRecommendations: 0,
    distribution: [],
  });
  const [reviews, setReviews] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!selectedCompany?.id) return;
    const fetchReportData = async () => {
      try {
        setLoading(true);
        const [statsRes, revRes] = await Promise.all([
          fetch(`/api/performance/dashboard/stats?companyId=${selectedCompany.id}`),
          fetch(`/api/performance/reviews?companyId=${selectedCompany.id}`),
        ]);
        if (statsRes.ok) setStats(await statsRes.json());
        if (revRes.ok) setReviews(await revRes.json());
      } catch (err) {
        console.error('Error fetching reports data:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchReportData();
  }, [selectedCompany?.id]);

  const handleExportPDF = async () => {
    if (reviews.length === 0) return;

    const dataRows = reviews.map((r) => ({
      employeeCode: r.employeeCode || '—',
      employeeName: r.employeeName || '—',
      departmentName: r.departmentName || '—',
      designationName: r.designationName || '—',
      selfScore: r.selfScore !== undefined && r.selfScore !== null ? Number(r.selfScore).toFixed(1) : '—',
      supervisorScore: r.supervisorScore !== undefined && r.supervisorScore !== null ? Number(r.supervisorScore).toFixed(1) : '—',
      calculatedFinalScore: r.calculatedFinalScore !== undefined && r.calculatedFinalScore !== null ? Number(r.calculatedFinalScore).toFixed(1) : '—',
      finalRating: r.finalRating || 'PENDING',
      status: r.status || 'DRAFT',
    }));

    const validScores = reviews.filter((r) => r.calculatedFinalScore !== undefined && r.calculatedFinalScore !== null);
    const avgScore = validScores.length > 0
      ? (validScores.reduce((acc, r) => acc + Number(r.calculatedFinalScore), 0) / validScores.length).toFixed(1)
      : '0.0';

    await exportTableToPDF({
      title: 'Performance Appraisal & Score Distribution Audit',
      subtitle: 'Comprehensive Performance Ledgers, Competency Evaluations & Merit Ratings',
      moduleName: 'Performance & Talent Development',
      companyName: selectedCompany?.companyName || 'Enterprise Organization',
      companyLegalName: selectedCompany?.legalName || selectedCompany?.companyName || 'Enterprise Organization',
      period: `Evaluation Cycle ${new Date().getFullYear()}`,
      confidentialityLabel: 'STRICTLY CONFIDENTIAL - EXECUTIVE APPRAISAL AUDIT',
      summaryCards: [
        { label: 'Total Reviews', value: stats.totalReviews || reviews.length },
        { label: 'Completed', value: stats.completedReviews || reviews.filter((r) => r.status === 'COMPLETED').length, highlight: true },
        { label: 'Average Score', value: `${stats.averageScore || avgScore} / 100` },
        { label: 'Active PIPs', value: stats.activePips || 0 },
      ],
      filters: {
        Company: selectedCompany?.name || 'All Entities',
        'Records Audited': reviews.length,
        Generated: formatDate(new Date()),
      },
      columns: [
        { header: 'Emp Code', dataKey: 'employeeCode', align: 'center', width: 70 },
        { header: 'Employee Name', dataKey: 'employeeName', align: 'left', width: 120 },
        { header: 'Department', dataKey: 'departmentName', align: 'left', width: 100 },
        { header: 'Designation', dataKey: 'designationName', align: 'left', width: 100 },
        { header: 'Self', dataKey: 'selfScore', align: 'center', width: 50 },
        { header: 'Manager', dataKey: 'supervisorScore', align: 'center', width: 55 },
        { header: 'Final Score', dataKey: 'calculatedFinalScore', align: 'center', width: 65 },
        { header: 'Rating Band', dataKey: 'finalRating', align: 'center', width: 80 },
        { header: 'Status', dataKey: 'status', align: 'right', width: 65 },
      ],
      data: dataRows,
      totalsRow: {
        employeeCode: 'CYCLE AVERAGE',
        employeeName: `${reviews.length} Employees Evaluated`,
        calculatedFinalScore: avgScore,
        finalRating: 'PORTFOLIO MEAN',
      },
      filename: `Performance_Report_${selectedCompany?.name || 'CPI'}_${new Date().toISOString().slice(0, 10)}.pdf`,
    });
  };

  const handleExportCSV = () => {
    if (reviews.length === 0) return;
    const headers = ['Employee Code', 'Employee Name', 'Department', 'Designation', 'Self Score', 'Supervisor Score', 'Final Score', 'Final Rating', 'Status'];
    const rows = reviews.map((r) => [
      `"${r.employeeCode || ''}"`,
      `"${r.employeeName || ''}"`,
      `"${r.departmentName || ''}"`,
      `"${r.designationName || ''}"`,
      `"${r.selfScore || ''}"`,
      `"${r.supervisorScore || ''}"`,
      `"${r.calculatedFinalScore || ''}"`,
      `"${r.finalRating || ''}"`,
      `"${r.status || ''}"`,
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Performance_Appraisal_Report_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-purple-600" />
            Performance Reports & Analytics
          </h2>
          <p className="text-xs text-slate-500">
            Download comprehensive performance ledgers, review completion audits, and score analyses
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleExportPDF}
            disabled={reviews.length === 0}
            className="px-3.5 py-1.5 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-2xs disabled:opacity-50 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Download PDF
          </button>
          <button
            onClick={handleExportCSV}
            disabled={reviews.length === 0}
            className="px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-2xs disabled:opacity-50 cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-slate-600" />
            Export CSV
          </button>
        </div>
      </div>

      {/* KPI Highlights */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
            Evaluations Initiated
          </span>
          <span className="text-2xl font-bold text-slate-900 mt-1 block">{stats.totalReviews}</span>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
            Completed Appraisals
          </span>
          <span className="text-2xl font-bold text-emerald-600 mt-1 block">{stats.completedReviews}</span>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
            Company Avg Score
          </span>
          <span className="text-2xl font-bold text-indigo-600 mt-1 block">{stats.averageScore}%</span>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
            PIPs Triggered
          </span>
          <span className="text-2xl font-bold text-rose-600 mt-1 block">{stats.activePips}</span>
        </div>
      </div>

      {/* Comprehensive Ledger Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-2xs">
        <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-purple-600" />
            Performance Appraisal Master Ledger
          </h3>
          <span className="text-xs text-slate-500 font-mono">
            {reviews.length} Total Records
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-600">
            <thead className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-200 uppercase tracking-wider text-[11px]">
              <tr>
                <th className="py-2.5 px-3">Employee Code</th>
                <th className="py-2.5 px-3">Full Name</th>
                <th className="py-2.5 px-3">Department</th>
                <th className="py-2.5 px-3">Self Rating</th>
                <th className="py-2.5 px-3">Supervisor Rating</th>
                <th className="py-2.5 px-3">Final Score</th>
                <th className="py-2.5 px-3">Grade Band</th>
                <th className="py-2.5 px-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400">
                    Loading appraisal master report...
                  </td>
                </tr>
              ) : reviews.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400">
                    No appraisal data found to generate reports.
                  </td>
                </tr>
              ) : (
                reviews.map((r) => (
                  <tr key={r.id} className="hover:bg-purple-50/20 transition-colors">
                    <td className="py-2.5 px-3 font-mono font-semibold text-purple-700">{r.employeeCode}</td>
                    <td className="py-2.5 px-3 font-bold text-slate-900">{r.employeeName}</td>
                    <td className="py-2.5 px-3 text-slate-600">{r.departmentName || '-'}</td>
                    <td className="py-2.5 px-3 font-mono">{r.selfScore ? `${r.selfScore}%` : '-'}</td>
                    <td className="py-2.5 px-3 font-mono">{r.supervisorScore ? `${r.supervisorScore}%` : '-'}</td>
                    <td className="py-2.5 px-3 font-mono font-bold text-slate-900">{r.calculatedFinalScore}%</td>
                    <td className="py-2.5 px-3">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-50 text-purple-700 border border-purple-200">
                        {r.finalRating || 'Meets Expectations'}
                      </span>
                    </td>
                    <td className="py-2.5 px-3">
                      <span className="text-[11px] font-semibold text-slate-700">{formatStatusLabel(r.status)}</span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
