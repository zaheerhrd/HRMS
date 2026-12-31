import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import {
  AlertCircle,
  Download,
  Calendar,
  User,
  Building2,
  Search,
  FileSpreadsheet,
} from 'lucide-react';
import { formatDate } from '../../utils/dateUtils.ts';

export const LeaveWithoutPayView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompany } = useCompany();

  const [records, setRecords] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  const fetchLwpRecords = async () => {
    setLoading(true);
    try {
      const compParam = selectedCompany ? `?companyId=${selectedCompany.id}` : '';
      const res = await authFetch(`/api/leave/reports/lwp${compParam}`);
      if (res.ok) {
        const data = await res.json();
        setRecords(data.lwpRecords || []);
      }
    } catch (err) {
      console.error('Error fetching LWP records:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLwpRecords();
  }, [selectedCompany]);

  const filtered = records.filter(
    (r) =>
      r.applicationNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.employeeName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.employeeCode.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (r.departmentName || '').toLowerCase().includes(searchTerm.toLowerCase())
  );

  const totalUnpaidDays = filtered.reduce((acc, r) => acc + Number(r.unpaidDays || 0), 0);

  const exportCSV = () => {
    const headers = ['Application #', 'Employee Code', 'Employee Name', 'Department', 'From Date', 'To Date', 'Unpaid Days', 'Reason'];
    const rows = filtered.map((r) => [
      `"${r.applicationNumber}"`,
      `"${r.employeeCode}"`,
      `"${r.employeeName}"`,
      `"${r.departmentName}"`,
      r.fromDate,
      r.toDate,
      r.unpaidDays,
      `"${(r.reason || '').replace(/"/g, '""')}"`,
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `LWP_Payroll_Deductions_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Leave Without Pay (LWP) Registry</h2>
          <p className="text-xs text-slate-500">
            Approved unpaid absences that do not consume paid leave balance. Communicated to Attendance and downstream Payroll for salary deductions.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search employee or app #..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9 pr-4 py-2 border border-slate-300 rounded-xl text-xs bg-white focus:ring-2 focus:ring-blue-500 w-56"
            />
          </div>

          <button
            onClick={exportCSV}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold shadow-sm flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4" /> Export for Payroll
          </button>
        </div>
      </div>

      {/* KPI Highlight Card */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-[11px] font-semibold uppercase text-slate-400">Total Unpaid Absences</span>
            <div className="text-2xl font-bold text-slate-900">{filtered.length} Requests</div>
          </div>
          <div className="p-3 bg-slate-100 text-slate-600 rounded-xl">
            <Calendar className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-[11px] font-semibold uppercase text-rose-500">Total Unpaid Days</span>
            <div className="text-2xl font-bold text-rose-600">{totalUnpaidDays.toFixed(1)} Days</div>
          </div>
          <div className="p-3 bg-rose-50 text-rose-600 rounded-xl">
            <AlertCircle className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-[11px] font-semibold uppercase text-slate-400">Payroll Sync Status</span>
            <div className="text-sm font-bold text-emerald-700 mt-1">Ready for Export</div>
          </div>
          <div className="p-3 bg-emerald-50 text-emerald-600 rounded-xl">
            <FileSpreadsheet className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <table className="w-full text-left text-xs text-slate-600">
          <thead className="bg-slate-50 text-slate-500 border-b border-slate-200 font-semibold uppercase text-[10px]">
            <tr>
              <th className="px-4 py-3">Application #</th>
              <th className="px-4 py-3">Employee</th>
              <th className="px-4 py-3">Department</th>
              <th className="px-4 py-3">Period</th>
              <th className="px-4 py-3 text-center">Unpaid Days</th>
              <th className="px-4 py-3">Approved Reason</th>
              <th className="px-4 py-3 text-right">Approval Date</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                  Loading LWP records...
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                  No Leave Without Pay records found.
                </td>
              </tr>
            ) : (
              filtered.map((r) => (
                <tr key={r.applicationId} className="hover:bg-slate-50/80 transition-colors">
                  <td className="px-4 py-3 font-mono font-bold text-slate-800">{r.applicationNumber}</td>
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-900">{r.employeeName}</div>
                    <div className="text-[11px] text-slate-400 font-mono">{r.employeeCode}</div>
                  </td>
                  <td className="px-4 py-3 text-slate-700">{r.departmentName}</td>
                  <td className="px-4 py-3 font-medium text-slate-800">
                    {formatDate(r.fromDate)} → {formatDate(r.toDate)}
                  </td>
                  <td className="px-4 py-3 text-center font-bold text-rose-600 text-sm">
                    {r.unpaidDays} d
                  </td>
                  <td className="px-4 py-3 text-slate-600 max-w-xs truncate" title={r.reason}>
                    {r.reason}
                  </td>
                  <td className="px-4 py-3 text-right text-slate-400">
                    {r.approvedAt ? formatDate(r.approvedAt) : '—'}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
