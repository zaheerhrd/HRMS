import React, { useState, useEffect } from 'react';
import {
  FileCheck,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Search,
  Download,
  Filter,
  RefreshCw,
  Building,
  ShieldAlert,
} from 'lucide-react';

import { useCompany } from '../../context/CompanyContext.tsx';
import { exportTableToPDF } from '../../utils/pdfExport.ts';
import { formatDate } from '../../utils/dateUtils.ts';

export const DocumentReportsView: React.FC = () => {
  const { selectedCompany } = useCompany();
  const [reports, setReports] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const fetchReports = () => {
    setLoading(true);
    fetch('/api/documents/reports/completeness')
      .then((res) => res.json())
      .then((data) => {
        setReports(Array.isArray(data) ? data : []);
      })
      .catch((err) => console.error('Error fetching completeness report:', err))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchReports();
  }, []);

  const filtered = reports.filter((row) => {
    if (statusFilter && row.status !== statusFilter) return false;
    if (!search) return true;
    const term = search.toLowerCase();
    return (
      row.employeeName?.toLowerCase().includes(term) ||
      row.employeeCode?.toLowerCase().includes(term) ||
      row.departmentName?.toLowerCase().includes(term)
    );
  });

  const completeCount = reports.filter((r) => r.status === 'COMPLETE').length;
  const partialCount = reports.filter((r) => r.status === 'PARTIAL').length;
  const criticalCount = reports.filter((r) => r.status === 'CRITICAL_MISSING').length;
  const overallAvg = reports.length > 0 ? Math.round(reports.reduce((acc, r) => acc + r.completenessPercentage, 0) / reports.length) : 0;

  const handleExportPDF = async () => {
    if (filtered.length === 0) return;

    const companyName = selectedCompany?.companyName || 'Enterprise Organization';
    const companyLegalName = selectedCompany?.legalName || selectedCompany?.companyName || 'Enterprise Organization';

    const dataRows = filtered.map((r) => ({
      code: r.employeeCode || '—',
      name: r.employeeName || '—',
      dept: r.departmentName || '—',
      desig: r.designationName || '—',
      cnic: r.hasCnic ? 'VERIFIED' : 'MISSING',
      contract: r.hasContract ? 'ON FILE' : 'MISSING',
      education: r.hasEducation ? 'VERIFIED' : 'PENDING',
      medical: r.hasMedicalFitness ? 'CLEARED' : 'PENDING',
      files: r.totalFilesUploaded || 0,
      pct: `${r.completenessPercentage}%`,
      status: r.status === 'COMPLETE' ? '100% OK' : r.status === 'PARTIAL' ? 'PARTIAL' : 'CRITICAL GAP',
    }));

    await exportTableToPDF({
      title: 'Employee Document Completeness & Personnel File Audit',
      subtitle: 'Mandatory Compliance Matrix: NADRA CNIC, Employment Contract, Degrees & Medical Fitness',
      moduleName: 'Document & Personnel Records Management',
      companyName,
      companyLegalName,
      period: `Audit Cycle ${new Date().getFullYear()}`,
      confidentialityLabel: 'CONFIDENTIAL - PERSONNEL DOSSIER & COMPLIANCE MATRIX',
      summaryCards: [
        { label: 'Overall Compliance', value: `${overallAvg}%`, highlight: true },
        { label: '100% Complete', value: completeCount },
        { label: 'Partial Files', value: partialCount },
        { label: 'Critical Gaps', value: criticalCount },
      ],
      filters: {
        Company: companyName,
        Status: statusFilter || 'All Audit Statuses',
        'Records Audited': filtered.length,
        Generated: formatDate(new Date()),
      },
      columns: [
        { header: 'Emp #', dataKey: 'code', align: 'center', width: 60 },
        { header: 'Employee Name', dataKey: 'name', align: 'left', width: 105 },
        { header: 'Department', dataKey: 'dept', align: 'left', width: 95 },
        { header: 'NADRA CNIC', dataKey: 'cnic', align: 'center', width: 75 },
        { header: 'Contract', dataKey: 'contract', align: 'center', width: 70 },
        { header: 'Degrees', dataKey: 'education', align: 'center', width: 65 },
        { header: 'Medical', dataKey: 'medical', align: 'center', width: 65 },
        { header: 'Files', dataKey: 'files', align: 'center', width: 45 },
        { header: 'Score', dataKey: 'pct', align: 'center', width: 50 },
        { header: 'Audit Status', dataKey: 'status', align: 'right', width: 75 },
      ],
      data: dataRows,
      totalsRow: {
        code: 'AUDIT MEAN',
        name: `${filtered.length} Personnel Audited`,
        pct: `${overallAvg}%`,
        status: `${completeCount} Full Compliant`,
      },
      filename: `Document_Completeness_Audit_${companyName}_${new Date().toISOString().slice(0, 10)}.pdf`,
    });
  };

  const handleExportCSV = () => {
    if (filtered.length === 0) return;
    const headers = ['Employee Code', 'Employee Name', 'Department', 'Designation', 'CNIC', 'Contract', 'Education', 'Medical', 'Total Files', 'Completeness %', 'Audit Status'];
    const rows = filtered.map((r) => [
      `"${r.employeeCode || ''}"`,
      `"${r.employeeName || ''}"`,
      `"${r.departmentName || ''}"`,
      `"${r.designationName || ''}"`,
      r.hasCnic ? 'YES' : 'NO',
      r.hasContract ? 'YES' : 'NO',
      r.hasEducation ? 'YES' : 'NO',
      r.hasMedicalFitness ? 'YES' : 'NO',
      r.totalFilesUploaded || 0,
      `${r.completenessPercentage}%`,
      r.status,
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Document_Completeness_Report_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-indigo-50 text-indigo-800 border border-indigo-200">
              Audit & Compliance
            </span>
            <span className="text-xs text-slate-500">Statutory Mandatory Document Matrix</span>
          </div>
          <h2 className="text-lg font-bold text-slate-900">Employee Document Completeness Audit</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Audit compliance against mandatory employment records: National Identity (CNIC), Legal Contract / Appointment, Academic Degrees, and Medical Fitness.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleExportPDF}
            disabled={filtered.length === 0}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg shadow-xs transition-colors cursor-pointer disabled:opacity-50"
          >
            <Download className="w-4 h-4" />
            <span>Download PDF</span>
          </button>
          <button
            onClick={handleExportCSV}
            disabled={filtered.length === 0}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-50"
          >
            <Download className="w-4 h-4 text-slate-500" />
            <span>CSV</span>
          </button>
          <button
            onClick={fetchReports}
            className="p-2 border border-slate-300 hover:bg-slate-100 rounded-lg text-slate-600 transition-colors cursor-pointer"
            title="Refresh Audit Matrix"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Summary Scorecards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <span className="text-[11px] font-bold uppercase text-slate-500 block">Overall Completeness</span>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900">{overallAvg}%</span>
            <span className="text-xs text-slate-500">average compliance</span>
          </div>
          <div className="w-full bg-slate-100 rounded-full h-1.5 mt-2">
            <div className="bg-sky-600 h-1.5 rounded-full" style={{ width: `${overallAvg}%` }} />
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <span className="text-[11px] font-bold uppercase text-emerald-600 block">100% Compliant</span>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-emerald-700">{completeCount}</span>
            <span className="text-xs text-slate-500">employees complete</span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1">All mandatory documents verified</p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <span className="text-[11px] font-bold uppercase text-amber-600 block">Partial Records</span>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-amber-700">{partialCount}</span>
            <span className="text-xs text-slate-500">missing 1-2 items</span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1">Follow-up requested via ESS</p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <span className="text-[11px] font-bold uppercase text-rose-600 block">Critical Gaps</span>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-rose-700">{criticalCount}</span>
            <span className="text-xs text-slate-500">missing CNIC/Contract</span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1">Urgent audit remediation</p>
        </div>
      </div>

      {/* Filters and Search */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="relative w-full sm:max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search employee or department in matrix..."
            className="w-full pl-9 pr-4 py-2 text-xs rounded-lg border border-slate-300 focus:outline-sky-600 bg-white"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="text-xs rounded-lg border border-slate-300 p-2 bg-white text-slate-700"
          >
            <option value="">All Audit Statuses</option>
            <option value="COMPLETE">100% Complete</option>
            <option value="PARTIAL">Partial Records</option>
            <option value="CRITICAL_MISSING">Critical Missing Gaps</option>
          </select>
        </div>
      </div>

      {/* Matrix Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200">
                <th className="py-3 px-4">Employee</th>
                <th className="py-3 px-4">Department</th>
                <th className="py-3 px-4 text-center">NADRA CNIC</th>
                <th className="py-3 px-4 text-center">Contract / Appt</th>
                <th className="py-3 px-4 text-center">Education Degree</th>
                <th className="py-3 px-4 text-center">Medical Fitness</th>
                <th className="py-3 px-4 text-center">Total Files</th>
                <th className="py-3 px-4 text-center">Completeness</th>
                <th className="py-3 px-4 text-right">Audit Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-400">
                    <RefreshCw className="w-6 h-6 animate-spin mx-auto text-sky-600 mb-2" />
                    Running employee completeness audit...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-400">
                    No employee records match the filter criteria.
                  </td>
                </tr>
              ) : (
                filtered.map((row) => (
                  <tr key={row.employeeId} className="hover:bg-slate-50 transition-colors">
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-900">{row.employeeName}</p>
                      <p className="text-[11px] text-slate-500 font-mono">{row.employeeCode}</p>
                    </td>
                    <td className="py-3 px-4">
                      <p className="text-slate-800">{row.departmentName}</p>
                      <p className="text-[11px] text-slate-400">{row.designationName}</p>
                    </td>

                    {/* CNIC Check */}
                    <td className="py-3 px-4 text-center">
                      {row.hasCnic ? (
                        <span className="inline-flex items-center text-emerald-600 font-bold" title="CNIC verified on record">
                          <CheckCircle2 className="w-4 h-4 mx-auto" />
                        </span>
                      ) : (
                        <span className="inline-flex items-center text-rose-500 font-medium" title="Missing mandatory CNIC">
                          <XCircle className="w-4 h-4 mx-auto" />
                        </span>
                      )}
                    </td>

                    {/* Contract Check */}
                    <td className="py-3 px-4 text-center">
                      {row.hasContract ? (
                        <span className="inline-flex items-center text-emerald-600 font-bold" title="Contract on file">
                          <CheckCircle2 className="w-4 h-4 mx-auto" />
                        </span>
                      ) : (
                        <span className="inline-flex items-center text-rose-500 font-medium" title="Missing Contract/Appointment">
                          <XCircle className="w-4 h-4 mx-auto" />
                        </span>
                      )}
                    </td>

                    {/* Education Degree */}
                    <td className="py-3 px-4 text-center">
                      {row.hasEducation ? (
                        <span className="inline-flex items-center text-emerald-600 font-bold" title="Degree verified">
                          <CheckCircle2 className="w-4 h-4 mx-auto" />
                        </span>
                      ) : (
                        <span className="inline-flex items-center text-amber-500 font-medium" title="Educational doc missing">
                          <XCircle className="w-4 h-4 mx-auto" />
                        </span>
                      )}
                    </td>

                    {/* Medical Fitness */}
                    <td className="py-3 px-4 text-center">
                      {row.hasMedical ? (
                        <span className="inline-flex items-center text-emerald-600 font-bold" title="Medical Clearance on file">
                          <CheckCircle2 className="w-4 h-4 mx-auto" />
                        </span>
                      ) : (
                        <span className="inline-flex items-center text-slate-300">
                          —
                        </span>
                      )}
                    </td>

                    {/* Total Files */}
                    <td className="py-3 px-4 text-center font-mono">
                      <span className="text-slate-800 font-semibold">{row.totalDocuments}</span>
                      <span className="text-[10px] text-slate-400 block">({row.verifiedCount} ver.)</span>
                    </td>

                    {/* Completeness Bar */}
                    <td className="py-3 px-4 text-center">
                      <div className="w-24 mx-auto">
                        <div className="flex items-center justify-between text-[10px] font-bold text-slate-600 mb-1">
                          <span>{row.completenessPercentage}%</span>
                        </div>
                        <div className="w-full bg-slate-100 rounded-full h-1.5">
                          <div
                            className={`h-1.5 rounded-full ${
                              row.completenessPercentage === 100
                                ? 'bg-emerald-500'
                                : row.completenessPercentage >= 66
                                ? 'bg-amber-500'
                                : 'bg-rose-500'
                            }`}
                            style={{ width: `${row.completenessPercentage}%` }}
                          />
                        </div>
                      </div>
                    </td>

                    {/* Status Badge */}
                    <td className="py-3 px-4 text-right">
                      {row.status === 'COMPLETE' ? (
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-emerald-50 text-emerald-700 border border-emerald-200">
                          Complete
                        </span>
                      ) : row.status === 'PARTIAL' ? (
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-amber-50 text-amber-700 border border-amber-200">
                          Partial
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-rose-50 text-rose-700 border border-rose-200">
                          Critical Gap
                        </span>
                      )}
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
