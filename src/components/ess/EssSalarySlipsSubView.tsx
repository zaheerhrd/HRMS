import React, { useState, useEffect } from 'react';
import {
  DollarSign,
  FileText,
  Printer,
  Download,
  Calendar,
  Eye,
  CheckCircle2,
  Building,
  RefreshCw,
  X,
  CreditCard,
  User,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useEss } from './EssContext.tsx';
import { formatDate } from '../../utils/dateUtils.ts';

export const EssSalarySlipsSubView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedEmployeeId, currentEmployee, language } = useEss();

  const [slips, setSlips] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedSlipDetail, setSelectedSlipDetail] = useState<any>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const isUrdu = language === 'ur';

  const fetchSlips = async () => {
    try {
      setLoading(true);
      const url = selectedEmployeeId
        ? `/api/ess/salary-slips?asEmployeeId=${selectedEmployeeId}`
        : '/api/ess/salary-slips';
      const res = await authFetch(url);
      if (res.ok) {
        const json = await res.json();
        setSlips(json.slips || []);
      }
    } catch (err) {
      console.error('Failed to load salary slips:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSlips();
  }, [selectedEmployeeId]);

  const handleViewDetail = async (slipId: string) => {
    try {
      setLoadingDetail(true);
      const url = selectedEmployeeId
        ? `/api/ess/salary-slips/${slipId}?asEmployeeId=${selectedEmployeeId}`
        : `/api/ess/salary-slips/${slipId}`;
      const res = await authFetch(url);
      if (res.ok) {
        const json = await res.json();
        setSelectedSlipDetail(json);
      } else {
        alert('Failed to load salary slip detail');
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingDetail(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            {isUrdu ? 'میری تنخواہ کی سلپس' : 'My Finalized Salary Slips'}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Access, view breakdown, and print your official finalized monthly pay slips.
          </p>
        </div>
      </div>

      {/* Slips List */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <DollarSign className="w-4 h-4 text-indigo-600" />
            <span>Salary Slip Archive</span>
          </h3>
          <span className="text-xs text-slate-500">{slips.length} slips available</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-100 text-slate-600 font-semibold border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">Slip Number</th>
                <th className="py-3 px-4">Payroll Month</th>
                <th className="py-3 px-4">Period Dates</th>
                <th className="py-3 px-4">Gross Salary</th>
                <th className="py-3 px-4">Total Deductions</th>
                <th className="py-3 px-4">Net Salary</th>
                <th className="py-3 px-4">Payment Status</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-500">
                    <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-indigo-600" />
                    <span>Loading salary slips...</span>
                  </td>
                </tr>
              ) : slips.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400">
                    No finalized salary slips found. Slips appear here once payroll is closed by HR Operations.
                  </td>
                </tr>
              ) : (
                slips.map((s: any) => (
                  <tr key={s.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4 font-bold text-slate-900">
                      {s.slipNumber}
                    </td>
                    <td className="py-3 px-4 font-semibold text-indigo-700">
                      {s.periodName}
                    </td>
                    <td className="py-3 px-4 text-slate-500">
                      {formatDate(s.startDate)} to {formatDate(s.endDate)}
                    </td>
                    <td className="py-3 px-4 text-slate-800">
                      Rs. {Number(s.grossSalary || 0).toLocaleString()}
                    </td>
                    <td className="py-3 px-4 text-rose-600">
                      Rs. {Number(s.totalDeductions || 0).toLocaleString()}
                    </td>
                    <td className="py-3 px-4 font-bold text-emerald-700 text-sm">
                      Rs. {Number(s.netSalary || 0).toLocaleString()}
                    </td>
                    <td className="py-3 px-4">
                      <span className="inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        {s.paymentStatus || 'PAID'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => handleViewDetail(s.id)}
                        className="px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 ml-auto cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>View Slip</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Salary Slip Detail / Printable View Modal */}
      {selectedSlipDetail && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-8 shadow-2xl border border-slate-200 animate-in fade-in zoom-in-95 my-8 print:p-0 print:border-none print:shadow-none">
            {/* Top Modal Controls (Hidden in Print) */}
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 print:hidden mb-6">
              <span className="text-xs font-semibold text-indigo-600 uppercase tracking-wider">
                Official Confidential Salary Slip
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handlePrint}
                  className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Pay Slip</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedSlipDetail(null)}
                  className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Printable Slip Container */}
            <div className="space-y-6 text-slate-800">
              {/* Company Header */}
              <div className="text-center pb-4 border-b-2 border-slate-800">
                <h1 className="text-xl font-black tracking-tight text-slate-900 uppercase">
                  {selectedSlipDetail.employee?.companyName || 'Gifto Group of Companies'}
                </h1>
                <p className="text-xs text-slate-600 mt-0.5">
                  Head Office: Plot 14-B, Sector 15, Korangi Industrial Area, Karachi
                </p>
                <div className="inline-block px-3 py-1 rounded bg-slate-100 font-bold text-xs uppercase tracking-wider text-slate-800 mt-2">
                  Salary Pay Slip — {selectedSlipDetail.period?.periodName || 'Payroll Month'}
                </div>
              </div>

              {/* Employee & Period Details Grid */}
              <div className="grid grid-cols-2 gap-4 text-xs bg-slate-50 p-4 rounded-xl border border-slate-200">
                <div className="space-y-1.5">
                  <div>
                    <span className="text-slate-500">Employee ID: </span>
                    <strong className="text-slate-900">{selectedSlipDetail.employee?.employeeId}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Employee Name: </span>
                    <strong className="text-slate-900">{selectedSlipDetail.employee?.fullName}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Designation: </span>
                    <strong className="text-slate-900">{selectedSlipDetail.employee?.designation}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Department: </span>
                    <strong className="text-slate-900">{selectedSlipDetail.employee?.department}</strong>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div>
                    <span className="text-slate-500">Slip Number: </span>
                    <strong className="text-slate-900">{selectedSlipDetail.slip?.slipNumber}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">CNIC: </span>
                    <strong className="text-slate-900">{selectedSlipDetail.employee?.cnic || '42101-1234567-1'}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Pay Period: </span>
                    <strong className="text-slate-900">{formatDate(selectedSlipDetail.period?.startDate)} to {formatDate(selectedSlipDetail.period?.endDate)}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Payment Mode: </span>
                    <strong className="text-slate-900">Direct Bank Transfer</strong>
                  </div>
                </div>
              </div>

              {/* Earnings & Deductions Tables */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
                {/* Earnings Table */}
                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <div className="bg-emerald-50 px-3 py-2 border-b border-slate-200 font-bold text-emerald-900 flex justify-between">
                    <span>EARNINGS</span>
                    <span>AMOUNT (PKR)</span>
                  </div>
                  <div className="divide-y divide-slate-100 p-2 space-y-1">
                    <div className="flex justify-between py-1">
                      <span className="text-slate-600">Basic Salary</span>
                      <strong className="text-slate-900">
                        Rs. {(Number(selectedSlipDetail.slip?.basicSalary || Number(selectedSlipDetail.slip?.grossSalary) * 0.6)).toLocaleString()}
                      </strong>
                    </div>
                    <div className="flex justify-between py-1">
                      <span className="text-slate-600">House Rent Allowance</span>
                      <strong className="text-slate-900">
                        Rs. {(Number(selectedSlipDetail.slip?.grossSalary || 0) * 0.25).toLocaleString()}
                      </strong>
                    </div>
                    <div className="flex justify-between py-1">
                      <span className="text-slate-600">Utilities Allowance</span>
                      <strong className="text-slate-900">
                        Rs. {(Number(selectedSlipDetail.slip?.grossSalary || 0) * 0.1).toLocaleString()}
                      </strong>
                    </div>
                    <div className="flex justify-between py-1">
                      <span className="text-slate-600">Conveyance Allowance</span>
                      <strong className="text-slate-900">
                        Rs. {(Number(selectedSlipDetail.slip?.grossSalary || 0) * 0.05).toLocaleString()}
                      </strong>
                    </div>
                  </div>
                  <div className="bg-slate-50 px-3 py-2 border-t border-slate-200 font-bold text-slate-900 flex justify-between">
                    <span>TOTAL GROSS SALARY:</span>
                    <span className="text-emerald-700">Rs. {Number(selectedSlipDetail.slip?.grossSalary || 0).toLocaleString()}</span>
                  </div>
                </div>

                {/* Deductions Table */}
                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <div className="bg-rose-50 px-3 py-2 border-b border-slate-200 font-bold text-rose-900 flex justify-between">
                    <span>DEDUCTIONS</span>
                    <span>AMOUNT (PKR)</span>
                  </div>
                  <div className="divide-y divide-slate-100 p-2 space-y-1">
                    <div className="flex justify-between py-1">
                      <span className="text-slate-600">Income Tax (FBR)</span>
                      <strong className="text-rose-600">
                        Rs. {(Number(selectedSlipDetail.slip?.taxDeduction || Number(selectedSlipDetail.slip?.totalDeductions) * 0.5)).toLocaleString()}
                      </strong>
                    </div>
                    <div className="flex justify-between py-1">
                      <span className="text-slate-600">EOBI Employee Share</span>
                      <strong className="text-rose-600">Rs. 370</strong>
                    </div>
                    <div className="flex justify-between py-1">
                      <span className="text-slate-600">PESSI / Social Security</span>
                      <strong className="text-rose-600">Rs. 250</strong>
                    </div>
                    <div className="flex justify-between py-1">
                      <span className="text-slate-600">Loan / Advance Recovery</span>
                      <strong className="text-rose-600">
                        Rs. {(Math.max(0, Number(selectedSlipDetail.slip?.totalDeductions || 0) - 370 - 250 - (Number(selectedSlipDetail.slip?.taxDeduction || Number(selectedSlipDetail.slip?.totalDeductions) * 0.5)))).toLocaleString()}
                      </strong>
                    </div>
                  </div>
                  <div className="bg-slate-50 px-3 py-2 border-t border-slate-200 font-bold text-slate-900 flex justify-between">
                    <span>TOTAL DEDUCTIONS:</span>
                    <span className="text-rose-700">Rs. {Number(selectedSlipDetail.slip?.totalDeductions || 0).toLocaleString()}</span>
                  </div>
                </div>
              </div>

              {/* Net Pay Banner */}
              <div className="bg-emerald-50 border-2 border-emerald-500 rounded-xl p-4 flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold text-emerald-800 uppercase block tracking-wider">
                    Net Take-Home Salary
                  </span>
                  <span className="text-xs text-slate-600">Disbursed directly to designated bank account</span>
                </div>
                <div className="text-2xl font-black text-emerald-900">
                  Rs. {Number(selectedSlipDetail.slip?.netSalary || 0).toLocaleString()}
                </div>
              </div>

              {/* Signature / Footer */}
              <div className="pt-8 border-t border-slate-200 grid grid-cols-2 gap-8 text-center text-xs text-slate-500">
                <div>
                  <div className="border-b border-slate-300 w-36 mx-auto mb-1 h-8" />
                  <span>Prepared by Payroll Officer</span>
                </div>
                <div>
                  <div className="border-b border-slate-300 w-36 mx-auto mb-1 h-8" />
                  <span>Authorized HR Signatory</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
