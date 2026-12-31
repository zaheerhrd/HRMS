import React, { useState, useEffect } from 'react';
import {
  Clock,
  AlertTriangle,
  CalendarCheck,
  CheckCircle2,
  Search,
  Filter,
  ArrowRight,
  TrendingDown,
  Info,
  DollarSign,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

interface AttendancePayrollViewProps {
  initialTab?: 'overtime' | 'attendanceDeductions' | 'lwp';
}

export const AttendancePayrollView: React.FC<AttendancePayrollViewProps> = ({
  initialTab = 'overtime',
}) => {
  const { authFetch } = useAuth();
  const { selectedCompany } = useCompany();

  const [activeTab, setActiveTab] = useState<'overtime' | 'attendanceDeductions' | 'lwp'>(initialTab);
  const [overtimeRecords, setOvertimeRecords] = useState<any[]>([]);
  const [deductions, setDeductions] = useState<any[]>([]);
  const [lwpRecords, setLwpRecords] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  const fetchData = async () => {
    try {
      setLoading(true);
      const compParam = selectedCompany ? `?companyId=${selectedCompany.id}` : '';
      const [otRes, dedRes, lwpRes] = await Promise.all([
        authFetch(`/api/payroll/overtime-records${compParam}`),
        authFetch(`/api/payroll/attendance-deductions${compParam}`),
        authFetch(`/api/payroll/lwp-records${compParam}`),
      ]);

      if (otRes.ok) setOvertimeRecords(await otRes.json());
      if (dedRes.ok) setDeductions(await dedRes.json());
      if (lwpRes.ok) setLwpRecords(await lwpRes.json());
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [selectedCompany]);

  useEffect(() => {
    if (initialTab) setActiveTab(initialTab);
  }, [initialTab]);

  const handleApproveOvertime = async (id: string, hours: string) => {
    try {
      const res = await authFetch(`/api/payroll/overtime-records/${id}/approve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ approvedHours: hours, remarks: 'Verified by Payroll Officer' }),
      });
      if (res.ok) fetchData();
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header and Sub Tabs */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-slate-200 pb-4">
        <div>
          <h2 className="text-xl font-bold text-slate-800">Time & Attendance Payroll Inputs</h2>
          <p className="text-sm text-slate-500">
            Authoritative data consumed from Attendance & Time Management and Leave Management
          </p>
        </div>

        {/* Sub-tabs */}
        <div className="flex bg-slate-100 p-1 rounded-lg border border-slate-200 text-xs font-semibold">
          <button
            onClick={() => setActiveTab('overtime')}
            className={`px-3 py-1.5 rounded-md transition-all ${
              activeTab === 'overtime' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Overtime Payment ({overtimeRecords.length})
          </button>
          <button
            onClick={() => setActiveTab('attendanceDeductions')}
            className={`px-3 py-1.5 rounded-md transition-all ${
              activeTab === 'attendanceDeductions' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Attendance Deductions ({deductions.length})
          </button>
          <button
            onClick={() => setActiveTab('lwp')}
            className={`px-3 py-1.5 rounded-md transition-all ${
              activeTab === 'lwp' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Leave Without Pay (LWP) ({lwpRecords.length})
          </button>
        </div>
      </div>

      {/* Info notice about integration integrity */}
      <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-4 flex items-start gap-3">
        <Info className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
        <div className="text-xs text-emerald-900 leading-relaxed">
          <strong className="font-semibold text-emerald-950">Zero Duplicate Calculation Policy:</strong> Attendance hours, late minutes,
          unauthorized absences, and approved LWP applications are fetched directly from Attendance Engine and Leave Management.
          Payroll calculates the monetary compensation or penalty according to configured wage divisor and multiplier rules without rewriting attendance logs.
        </div>
      </div>

      {/* Search Filter */}
      <div className="flex justify-between items-center">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search by employee name or code..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-4 py-2 border border-slate-200 rounded-lg text-sm bg-white focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
          />
        </div>
      </div>

      {/* TAB 1: OVERTIME PAYMENT */}
      {activeTab === 'overtime' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase tracking-wider">
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Employee</th>
                <th className="py-3 px-4">Overtime Type</th>
                <th className="py-3 px-4">Eligible / Approved Hrs</th>
                <th className="py-3 px-4">Rate & Multiplier</th>
                <th className="py-3 px-4">Monetary Value</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {overtimeRecords
                .filter(
                  (o) =>
                    o.employeeName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
                    o.employeeCode?.toLowerCase().includes(searchTerm.toLowerCase())
                )
                .map((ot) => {
                  const isApproved = ot.status === 'APPROVED' || ot.status === 'PROCESSED';
                  return (
                    <tr key={ot.id} className="hover:bg-slate-50/60">
                      <td className="py-3 px-4 font-mono text-xs text-slate-600">{ot.overtimeDate}</td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">{ot.employeeName}</div>
                        <div className="text-xs text-slate-400">
                          {ot.employeeCode} • {ot.departmentName}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 rounded text-xs font-semibold bg-amber-50 text-amber-700">
                          {formatStatusLabel(ot.overtimeType)}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-700">
                        <span className="font-semibold">{ot.approvedHours || ot.eligibleHours} hrs</span>
                        {Number(ot.approvedHours) !== Number(ot.eligibleHours) && (
                          <span className="text-xs text-slate-400 block">(Requested: {ot.eligibleHours} hrs)</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">
                        Rs. {ot.hourlyRate}/hr × {ot.rateMultiplier}x
                      </td>
                      <td className="py-3 px-4 font-bold text-emerald-700">Rs. {Number(ot.calculatedAmount).toLocaleString()}</td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                            isApproved ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {formatStatusLabel(ot.status)}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        {!isApproved ? (
                          <button
                            onClick={() => handleApproveOvertime(ot.id, ot.eligibleHours)}
                            className="bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1 rounded text-xs font-medium"
                          >
                            Approve for Pay
                          </button>
                        ) : (
                          <span className="text-xs text-slate-400 flex items-center justify-end gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> Authorized
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              {overtimeRecords.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400 text-sm">
                    No pending overtime payment records from Attendance.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 2: ATTENDANCE DEDUCTIONS */}
      {activeTab === 'attendanceDeductions' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase tracking-wider">
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Employee</th>
                <th className="py-3 px-4">Attendance Status</th>
                <th className="py-3 px-4">Deduction Nature</th>
                <th className="py-3 px-4">Late / Early Duration</th>
                <th className="py-3 px-4">Estimated Deduction</th>
                <th className="py-3 px-4">Policy Rule</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {deductions
                .filter(
                  (d) =>
                    d.employeeName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
                    d.employeeCode?.toLowerCase().includes(searchTerm.toLowerCase())
                )
                .map((ded) => (
                  <tr key={ded.id} className="hover:bg-slate-50/60">
                    <td className="py-3 px-4 font-mono text-xs text-slate-600">{ded.attendanceDate}</td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{ded.employeeName}</div>
                      <div className="text-xs text-slate-400">
                        {ded.employeeCode} • {ded.departmentName}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded text-xs font-semibold ${
                          ded.status === 'ABSENT'
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {formatStatusLabel(ded.status)}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-800">{formatStatusLabel(ded.deductionType)}</td>
                    <td className="py-3 px-4 text-xs text-slate-600">
                      {ded.lateMinutes > 0 ? `${ded.lateMinutes} mins late` : ''}
                      {ded.earlyMinutes > 0 ? `${ded.earlyMinutes} mins early` : ''}
                      {ded.status === 'ABSENT' ? 'Full Day (8 hrs)' : ''}
                    </td>
                    <td className="py-3 px-4 font-bold text-rose-700">- Rs. {Number(ded.estimatedDeduction).toLocaleString()}</td>
                    <td className="py-3 px-4 text-xs text-slate-500">
                      {ded.status === 'ABSENT' ? 'Gross / 30 Days' : 'Pro-rata Short Work Policy'}
                    </td>
                  </tr>
                ))}
              {deductions.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400 text-sm">
                    No active attendance deduction events.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 3: LEAVE WITHOUT PAY */}
      {activeTab === 'lwp' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase tracking-wider">
                <th className="py-3 px-4">Application #</th>
                <th className="py-3 px-4">Employee</th>
                <th className="py-3 px-4">Leave Duration</th>
                <th className="py-3 px-4">Total Days</th>
                <th className="py-3 px-4">Gross Salary</th>
                <th className="py-3 px-4">Fixed 30 Days Formula</th>
                <th className="py-3 px-4">Working 26 Days Formula</th>
                <th className="py-3 px-4">Approval Source</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {lwpRecords
                .filter(
                  (l) =>
                    l.employeeName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
                    l.employeeCode?.toLowerCase().includes(searchTerm.toLowerCase())
                )
                .map((lwp) => (
                  <tr key={lwp.id} className="hover:bg-slate-50/60">
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-700">{lwp.applicationNumber}</td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{lwp.employeeName}</div>
                      <div className="text-xs text-slate-400">{lwp.employeeCode} • {lwp.departmentName}</div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">
                      {formatDate(lwp.startDate)} to {formatDate(lwp.endDate)}
                    </td>
                    <td className="py-3 px-4 font-bold text-slate-800">{lwp.totalDays} Days</td>
                    <td className="py-3 px-4 text-slate-700">Rs. {Number(lwp.grossSalary).toLocaleString()}</td>
                    <td className="py-3 px-4 font-semibold text-rose-700">
                      - Rs. {Number(lwp.deductionFixed30).toLocaleString()}
                      <span className="block text-[10px] text-slate-400 font-normal">(Gross / 30 × {lwp.totalDays})</span>
                    </td>
                    <td className="py-3 px-4 font-semibold text-rose-600">
                      - Rs. {Number(lwp.deductionWorking26).toLocaleString()}
                      <span className="block text-[10px] text-slate-400 font-normal">(Gross / 26 × {lwp.totalDays})</span>
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-emerald-100 text-emerald-800">
                        Leave Module Approved
                      </span>
                    </td>
                  </tr>
                ))}
              {lwpRecords.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400 text-sm">
                    No approved Leave Without Pay applications recorded for this period.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
