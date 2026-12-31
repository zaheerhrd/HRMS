import React, { useState, useEffect } from 'react';
import {
  FileText,
  Download,
  Filter,
  Calendar,
  CheckCircle2,
  TrendingUp,
  ArrowRightLeft,
  Shield,
  Layers,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import type { EmployeeMovementRequest } from '../../types/movement.ts';

import { exportTableToPDF } from '../../utils/pdfExport.ts';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const MovementReportsView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompanyId, selectedCompany } = useCompany();

  const [reportType, setReportType] = useState<string>('ALL');
  const [requests, setRequests] = useState<EmployeeMovementRequest[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!selectedCompanyId) return;
    const fetchReportData = async () => {
      try {
        setLoading(true);
        const res = await authFetch(`/api/movement/requests?companyId=${selectedCompanyId}`);
        if (res.ok) {
          setRequests(await res.json());
        }
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    fetchReportData();
  }, [selectedCompanyId]);

  const filtered = requests.filter((r) => {
    if (reportType === 'ALL') return true;
    if (reportType === 'TRANSFERS') return r.movementType === 'DEPARTMENT_TRANSFER' || r.movementType === 'PLANT_TRANSFER';
    if (reportType === 'PROMOTIONS') return r.movementType === 'PROMOTION';
    if (reportType === 'DEMOTIONS') return r.movementType === 'DEMOTION';
    if (reportType === 'TEMPORARY') return r.isTemporary;
    return true;
  });

  const handleExportPDF = async () => {
    if (filtered.length === 0) return;

    const transfersCount = requests.filter((r) => r.movementType === 'DEPARTMENT_TRANSFER' || r.movementType === 'PLANT_TRANSFER').length;
    const promotionsCount = requests.filter((r) => r.movementType === 'PROMOTION').length;
    const completedCount = requests.filter((r) => r.status === 'APPLIED' || r.status === 'COMPLETED').length;

    const dataRows = filtered.map((r) => ({
      requestNumber: r.requestNumber,
      employeeCode: r.employeeCode || '—',
      employeeName: r.employeeName || '—',
      movementType: r.movementType.replace(/_/g, ' '),
      currentDept: r.currentDepartmentName || '—',
      proposedDept: r.proposedDepartmentName || '—',
      currentDesig: r.currentDesignationName || '—',
      proposedDesig: r.proposedDesignationName || '—',
      effectiveDate: formatDate(r.effectiveDate, '—'),
      status: r.status,
    }));

    await exportTableToPDF({
      title: 'Employee Movement & Transfer Register Audit',
      subtitle: 'Departmental Transfers, Plant Relocations, Promotion Ladders & Career Mobility Records',
      moduleName: 'Career Progression & Employee Movement',
      companyName: selectedCompany?.companyName || 'Enterprise Organization',
      companyLegalName: selectedCompany?.legalName || selectedCompany?.companyName || 'Enterprise Organization',
      period: `Reporting Year ${new Date().getFullYear()}`,
      confidentialityLabel: 'CONFIDENTIAL - CAREER PROGRESSION AUDIT',
      summaryCards: [
        { label: 'Total Requests', value: requests.length },
        { label: 'Transfers Executed', value: transfersCount },
        { label: 'Promotions Awarded', value: promotionsCount, highlight: true },
        { label: 'Implemented', value: completedCount },
      ],
      filters: {
        Company: selectedCompany?.name || 'All Entities',
        Category: reportType,
        'Records Included': filtered.length,
        Generated: formatDate(new Date()),
      },
      columns: [
        { header: 'Request #', dataKey: 'requestNumber', align: 'left', width: 75 },
        { header: 'Emp Code', dataKey: 'employeeCode', align: 'center', width: 65 },
        { header: 'Employee Name', dataKey: 'employeeName', align: 'left', width: 105 },
        { header: 'Movement Type', dataKey: 'movementType', align: 'center', width: 85 },
        { header: 'Current Dept', dataKey: 'currentDept', align: 'left', width: 90 },
        { header: 'Proposed Dept', dataKey: 'proposedDept', align: 'left', width: 90 },
        { header: 'New Designation', dataKey: 'proposedDesig', align: 'left', width: 95 },
        { header: 'Effective', dataKey: 'effectiveDate', align: 'center', width: 65 },
        { header: 'Status', dataKey: 'status', align: 'right', width: 65 },
      ],
      data: dataRows,
      totalsRow: {
        requestNumber: `TOTAL: ${filtered.length} RECORDS`,
      },
      filename: `Movement_Report_${reportType.toLowerCase()}_${selectedCompany?.name || 'CPI'}_${new Date().toISOString().slice(0, 10)}.pdf`,
    });
  };

  const exportCSV = () => {
    if (filtered.length === 0) return;
    const headers = [
      'Request Number',
      'Employee Code',
      'Employee Name',
      'Movement Type',
      'Current Dept',
      'Proposed Dept',
      'Current Location',
      'Proposed Location',
      'Current Designation',
      'Proposed Designation',
      'Effective Date',
      'Status',
      'Reason',
    ];

    const rows = filtered.map((r) => [
      `"${r.requestNumber}"`,
      `"${r.employeeCode || ''}"`,
      `"${r.employeeName || ''}"`,
      `"${r.movementType}"`,
      `"${r.currentDepartmentName || ''}"`,
      `"${r.proposedDepartmentName || ''}"`,
      `"${r.currentLocationName || ''}"`,
      `"${r.proposedLocationName || ''}"`,
      `"${r.currentDesignationName || ''}"`,
      `"${r.proposedDesignationName || ''}"`,
      `"${formatDate(r.effectiveDate, '')}"`,
      `"${r.status}"`,
      `"${r.reason.replace(/"/g, '""')}"`,
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `movement_report_${reportType.toLowerCase()}_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Movement & Career Analytics Reports</h2>
          <p className="text-xs text-slate-500">
            Generate and export departmental mobility, promotion velocity, and succession readiness reports
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleExportPDF}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl shadow-xs transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Download PDF</span>
          </button>
          <button
            onClick={exportCSV}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-700 text-xs font-bold rounded-xl shadow-xs transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4 text-slate-500" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Report Selector Pills */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs">
        <button
          onClick={() => setReportType('ALL')}
          className={`px-3 py-1.5 rounded-xl font-semibold transition-colors cursor-pointer shrink-0 ${
            reportType === 'ALL' ? 'bg-indigo-600 text-white font-bold shadow-2xs' : 'bg-white border text-slate-600'
          }`}
        >
          All Movement Records
        </button>
        <button
          onClick={() => setReportType('TRANSFERS')}
          className={`px-3 py-1.5 rounded-xl font-semibold transition-colors cursor-pointer shrink-0 ${
            reportType === 'TRANSFERS' ? 'bg-indigo-600 text-white font-bold shadow-2xs' : 'bg-white border text-slate-600'
          }`}
        >
          Department & Plant Transfers
        </button>
        <button
          onClick={() => setReportType('PROMOTIONS')}
          className={`px-3 py-1.5 rounded-xl font-semibold transition-colors cursor-pointer shrink-0 ${
            reportType === 'PROMOTIONS' ? 'bg-indigo-600 text-white font-bold shadow-2xs' : 'bg-white border text-slate-600'
          }`}
        >
          Promotions & Scale Progressions
        </button>
        <button
          onClick={() => setReportType('DEMOTIONS')}
          className={`px-3 py-1.5 rounded-xl font-semibold transition-colors cursor-pointer shrink-0 ${
            reportType === 'DEMOTIONS' ? 'bg-indigo-600 text-white font-bold shadow-2xs' : 'bg-white border text-slate-600'
          }`}
        >
          Demotions & Reassignments
        </button>
        <button
          onClick={() => setReportType('TEMPORARY')}
          className={`px-3 py-1.5 rounded-xl font-semibold transition-colors cursor-pointer shrink-0 ${
            reportType === 'TEMPORARY' ? 'bg-indigo-600 text-white font-bold shadow-2xs' : 'bg-white border text-slate-600'
          }`}
        >
          Temporary Duty & Secondments
        </button>
      </div>

      {/* Report Table Preview */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex items-center justify-between text-xs">
          <span className="font-bold text-slate-800">
            {filtered.length} Record{filtered.length === 1 ? '' : 's'} Matched
          </span>
          <span className="text-slate-400">Previewing live organizational data</span>
        </div>

        {loading ? (
          <div className="p-12 text-center text-slate-400 text-xs">Loading report dataset...</div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center text-slate-500 text-sm">No records match the selected report filter.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] font-bold border-b border-slate-100">
                <tr>
                  <th className="py-3 px-4">Req #</th>
                  <th className="py-3 px-4">Employee</th>
                  <th className="py-3 px-4">Movement Type</th>
                  <th className="py-3 px-4">Current Department</th>
                  <th className="py-3 px-4">Proposed Department</th>
                  <th className="py-3 px-4">Current Location</th>
                  <th className="py-3 px-4">Proposed Location</th>
                  <th className="py-3 px-4">Effective Date</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 font-mono font-bold text-indigo-600">{r.requestNumber}</td>
                    <td className="py-2.5 px-4 font-semibold text-slate-900">{r.employeeName}</td>
                    <td className="py-2.5 px-4 font-bold text-slate-700">{formatStatusLabel(r.movementType)}</td>
                    <td className="py-2.5 px-4 text-slate-600">{r.currentDepartmentName || '—'}</td>
                    <td className="py-2.5 px-4 font-semibold text-indigo-900">{r.proposedDepartmentName || '—'}</td>
                    <td className="py-2.5 px-4 text-slate-600">{r.currentLocationName || '—'}</td>
                    <td className="py-2.5 px-4 font-semibold text-indigo-900">{r.proposedLocationName || '—'}</td>
                    <td className="py-2.5 px-4 text-slate-600 font-medium">{formatDate(r.effectiveDate)}</td>
                    <td className="py-2.5 px-4">
                      <span className="px-2 py-0.5 text-[10px] font-bold bg-slate-100 rounded text-slate-700">
                        {formatStatusLabel(r.status)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
