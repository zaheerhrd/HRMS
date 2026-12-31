import React, { useState, useEffect } from 'react';
import {
  FileText,
  Printer,
  Download,
  Search,
  Eye,
  CheckCircle2,
  Calendar,
  Building,
  User,
  DollarSign,
  Banknote,
  CreditCard,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { Modal } from '../common/Modal.tsx';
import { SalarySlip } from '../../types/payroll.ts';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatPaymentMethodLabel, formatSalarySlipDeductionLabel } from '../../utils/uiLabels.ts';
import { exportSalarySlipToPDF, numberToWordsPKR } from '../../utils/pdfExport.ts';
import { deduplicateSalarySlips } from '../../utils/salarySlipDedup.ts';

export const SalarySlipsView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompany } = useCompany();

  const [slips, setSlips] = useState<SalarySlip[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  // Selected slip for full printable modal view
  const [selectedSlipId, setSelectedSlipId] = useState<string | null>(null);
  const [slipDetail, setSlipDetail] = useState<any>(null);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [downloadingSlipId, setDownloadingSlipId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const fetchSlips = async () => {
    try {
      setLoading(true);
      const compParam = selectedCompany ? `?companyId=${selectedCompany.id}` : '';
      const res = await authFetch(`/api/payroll/slips${compParam}`);
      if (res.ok) {
        const raw: SalarySlip[] = await res.json();
        setSlips(
          deduplicateSalarySlips(
            Array.isArray(raw) ? raw : [],
            (s) => (s.payrollPeriodId && s.employeeId ? `${s.payrollPeriodId}::${s.employeeId}` : s.slipNumber),
            (s) => (s as any).publishedAt || (s as any).createdAt
          )
        );
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSlips();
  }, [selectedCompany]);

  const handleOpenSlip = async (id: string) => {
    setSelectedSlipId(id);
    setActionError(null);
    try {
      const res = await authFetch(`/api/payroll/slips/${id}/detail`);
      if (res.ok) {
        setSlipDetail(await res.json());
        setIsDetailModalOpen(true);
      } else {
        setActionError('Unable to load salary slip details. Please try again.');
      }
    } catch (e) {
      console.error(e);
      setActionError('Unable to load salary slip details. Please try again.');
    }
  };

  const handleDownloadSlipPDF = (detail: any) => {
    if (!detail?.slip) return;
    setActionError(null);
    try {
      setDownloadingSlipId(detail.slip.id || 'preview');
      exportSalarySlipToPDF({
        slipDetail: detail,
        fallbackCompanyName: selectedCompany?.companyName || 'Enterprise HRMS',
      });
    } catch (err) {
      console.error('Failed to download salary slip PDF:', err);
      setActionError('Unable to generate the salary slip PDF. Please try again.');
    } finally {
      setDownloadingSlipId(null);
    }
  };

  const handleQuickDownload = async (id: string) => {
    setActionError(null);
    setDownloadingSlipId(id);
    try {
      const res = await authFetch(`/api/payroll/slips/${id}/detail`);
      if (!res.ok) {
        setActionError('Unable to fetch salary slip details for download.');
        return;
      }
      const detail = await res.json();
      exportSalarySlipToPDF({
        slipDetail: detail,
        fallbackCompanyName: selectedCompany?.companyName || 'Enterprise HRMS',
      });
    } catch (err) {
      console.error('Failed to download salary slip PDF:', err);
      setActionError('Unable to download the salary slip PDF. Please try again.');
    } finally {
      setDownloadingSlipId(null);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-slate-200 pb-4">
        <div>
          <h2 className="text-xl font-bold text-slate-800">Employee Salary Slips & Payslips</h2>
          <p className="text-sm text-slate-500">
            Official published payslips with itemized earnings, deductions, and statutory funds
          </p>
        </div>

        <div className="relative max-w-xs w-full">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search employee or slip #..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-4 py-2 border border-slate-200 rounded-lg text-sm bg-white"
          />
        </div>
      </div>

      {actionError && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 px-4 py-2.5 rounded-lg text-xs font-medium">
          {actionError}
        </div>
      )}

      {/* Slips Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase tracking-wider">
              <th className="py-3 px-4">Slip Number</th>
              <th className="py-3 px-4">Period / Month</th>
              <th className="py-3 px-4">Employee</th>
              <th className="py-3 px-4 text-right">Gross Earnings</th>
              <th className="py-3 px-4 text-right">Final Net</th>
              <th className="py-3 px-4 text-right text-amber-800">Cash Payment</th>
              <th className="py-3 px-4 text-right text-indigo-800">Bank Transfer</th>
              <th className="py-3 px-4">Disbursement Method</th>
              <th className="py-3 px-4 text-right">Payslip</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {slips
              .filter(
                (s) =>
                  s.employeeName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
                  s.employeeCode?.toLowerCase().includes(searchTerm.toLowerCase()) ||
                  s.slipNumber?.toLowerCase().includes(searchTerm.toLowerCase())
              )
              .map((slip) => {
                const cashPay = Number(slip.cashPayment || 0);
                const bankPay = Number(slip.bankTransferPayment || slip.netSalary || 0);

                return (
                  <tr key={slip.id} className="hover:bg-slate-50/60">
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-700">{slip.slipNumber}</td>
                    <td className="py-3 px-4 text-xs text-slate-600">
                      <span className="font-semibold text-slate-800">{slip.periodName}</span>
                      <span className="block text-slate-400 font-mono">{slip.salaryMonth}</span>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{slip.employeeName}</div>
                      <div className="text-xs text-slate-400">
                        {slip.employeeCode} • {slip.departmentName}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-semibold text-slate-800 text-right font-mono">
                      Rs. {Number(slip.grossEarnings).toLocaleString()}
                    </td>
                    <td className="py-3 px-4 font-bold text-slate-900 text-right font-mono bg-slate-50/40">
                      Rs. {Number(slip.netSalary).toLocaleString()}
                    </td>
                    <td className="py-3 px-4 font-bold text-amber-800 text-right font-mono">
                      {cashPay > 0 ? `Rs. ${cashPay.toLocaleString()}` : 'Rs. 0'}
                    </td>
                    <td className="py-3 px-4 font-bold text-indigo-800 text-right font-mono">
                      Rs. {bankPay.toLocaleString()}
                    </td>
                    <td className="py-3 px-4">
                      {slip.paymentMethod === 'CROSS_CHEQUE' ? (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-purple-100 text-purple-800 border border-purple-200 flex items-center gap-1 w-max">
                          <CheckCircle2 className="w-3 h-3 text-purple-600" />
                          Cross Cheque
                        </span>
                      ) : slip.paymentMethod === 'CASH' || (cashPay > 0 && bankPay === 0) ? (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800 border border-amber-200 flex items-center gap-1 w-max">
                          <CheckCircle2 className="w-3 h-3 text-amber-600" />
                          Cash in Hand
                        </span>
                      ) : slip.paymentMethod === 'SPLIT' || (cashPay > 0 && bankPay > 0) ? (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-900 border border-amber-300 flex items-center gap-1 w-max">
                          <CheckCircle2 className="w-3 h-3 text-amber-700" />
                          Split (Cash + Bank)
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-blue-100 text-blue-800 border border-blue-200 flex items-center gap-1 w-max">
                          <CheckCircle2 className="w-3 h-3 text-blue-600" />
                          Bank Transfer
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          onClick={() => handleOpenSlip(slip.id)}
                          className="inline-flex items-center gap-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer shadow-2xs"
                        >
                          <Eye className="w-3.5 h-3.5 text-slate-600" /> View Payslip
                        </button>
                        <button
                          onClick={() => handleQuickDownload(slip.id)}
                          disabled={downloadingSlipId === slip.id}
                          title="Download PDF"
                          aria-label={`Download salary slip PDF for ${slip.employeeName || slip.slipNumber}`}
                          className="inline-flex items-center gap-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50"
                        >
                          <Download className="w-3.5 h-3.5 text-emerald-700" />
                          <span>{downloadingSlipId === slip.id ? '...' : 'PDF'}</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            {slips.length === 0 && (
              <tr>
                <td colSpan={9} className="py-8 text-center text-slate-400 text-sm">
                  No salary slips published yet. Finalizing a payroll period automatically generates employee salary slips.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* FULL PRINTABLE SALARY SLIP MODAL */}
      <Modal
        isOpen={isDetailModalOpen}
        onClose={() => setIsDetailModalOpen(false)}
        title="Official Salary Slip Preview"
        maxWidth="3xl"
      >
        {slipDetail && (
          <div className="space-y-6">
            {/* Action Bar for Download & Print */}
            <div className="flex justify-end gap-2 border-b border-slate-200 pb-3 print:hidden">
              <button
                onClick={() => handleDownloadSlipPDF(slipDetail)}
                disabled={downloadingSlipId === (slipDetail.slip?.id || 'preview')}
                className="flex items-center gap-1.5 bg-slate-900 hover:bg-slate-800 text-white px-3.5 py-1.5 rounded-lg text-xs font-semibold shadow-xs cursor-pointer disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                {downloadingSlipId === (slipDetail.slip?.id || 'preview') ? 'Generating PDF...' : 'Download PDF'}
              </button>
              <button
                onClick={handlePrint}
                className="flex items-center gap-1.5 bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" /> Print Payslip
              </button>
            </div>

            {/* Official Executive Print-Ready Slip Sheet */}
            <div
              id="official-salary-slip-sheet"
              className="bg-white border border-slate-300 p-6 sm:p-8 space-y-5 text-slate-900 font-sans"
            >
              {/* Formal Letterhead Header */}
              <div className="flex flex-col sm:flex-row print:flex-row justify-between items-start gap-4">
                <div>
                  <h3 className="text-xl font-bold text-slate-900 tracking-tight">
                    {slipDetail.company?.companyName || selectedCompany?.companyName || 'Enterprise HRMS'}
                  </h3>
                  <span className="text-xs text-slate-500 block mt-0.5">
                    {slipDetail.company?.address || 'Corporate Headquarters'}
                  </span>
                  <span className="text-[11px] font-bold text-slate-700 uppercase tracking-widest block mt-2">
                    Salary Slip &bull; Confidential
                  </span>
                </div>

                <div className="border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-xs shrink-0 whitespace-nowrap min-w-[235px] space-y-1">
                  <div className="flex justify-between items-center gap-5">
                    <span className="text-[10px] font-bold uppercase text-slate-500 whitespace-nowrap">Payslip No.</span>
                    <span className="font-mono font-bold text-slate-900 whitespace-nowrap">{slipDetail.slip?.slipNumber}</span>
                  </div>
                  <div className="flex justify-between items-center gap-5">
                    <span className="text-[10px] font-bold uppercase text-slate-500 whitespace-nowrap">Pay Period</span>
                    <span className="font-semibold text-slate-900 whitespace-nowrap">{slipDetail.period?.salaryMonth}</span>
                  </div>
                  <div className="flex justify-between items-center gap-5">
                    <span className="text-[10px] font-bold uppercase text-slate-500 whitespace-nowrap">Issue Date</span>
                    <span className="font-semibold text-slate-900 whitespace-nowrap">{formatDate(slipDetail.slip?.issueDate)}</span>
                  </div>
                </div>
              </div>

              {/* Classic Double-Rule Divider */}
              <div className="border-t-2 border-slate-900 pt-[2px]">
                <div className="border-t border-slate-400" />
              </div>

              {/* Employee Particulars Ledger */}
              <div className="grid grid-cols-2 sm:grid-cols-4 print:grid-cols-4 border border-slate-300 divide-y sm:divide-y-0 sm:divide-x print:divide-y-0 print:divide-x divide-slate-200 text-xs">
                <div className="bg-white">
                  <div className="bg-slate-50 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wide text-slate-500 border-b border-slate-200">
                    Employee Name
                  </div>
                  <div className="px-3 py-2 font-semibold text-slate-900">{slipDetail.employee?.fullName || '—'}</div>
                </div>
                <div className="bg-white">
                  <div className="bg-slate-50 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wide text-slate-500 border-b border-slate-200">
                    Employee Code
                  </div>
                  <div className="px-3 py-2 font-mono font-semibold text-slate-900">{slipDetail.employee?.employeeId || '—'}</div>
                </div>
                <div className="bg-white">
                  <div className="bg-slate-50 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wide text-slate-500 border-b border-slate-200">
                    Department
                  </div>
                  <div className="px-3 py-2 font-semibold text-slate-900">
                    {slipDetail.slip?.departmentName || slipDetail.employee?.departmentName || '—'}
                  </div>
                </div>
                <div className="bg-white">
                  <div className="bg-slate-50 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wide text-slate-500 border-b border-slate-200">
                    Designation
                  </div>
                  <div className="px-3 py-2 font-semibold text-slate-900">
                    {slipDetail.slip?.designationTitle || slipDetail.employee?.designationTitle || '—'}
                  </div>
                </div>
              </div>

              {/* Unified Side-by-Side Earnings & Deductions Accounting Table */}
              <div className="border border-slate-300 overflow-hidden">
                <div className="grid grid-cols-1 md:grid-cols-2 print:grid-cols-2 divide-y md:divide-y-0 md:divide-x print:divide-y-0 print:divide-x divide-slate-300">
                  {/* Earnings */}
                  <div className="flex flex-col">
                    <div className="flex justify-between items-center bg-slate-100 px-3 py-2 border-b border-slate-400 text-[11px] font-bold text-slate-900 uppercase tracking-wide">
                      <span>Earnings</span>
                      <span>Amount (PKR)</span>
                    </div>
                    <div className="divide-y divide-slate-200 text-xs flex-1">
                      {slipDetail.earnings?.map((e: any) => (
                        <div key={e.id} className="flex justify-between items-center gap-3 px-3 py-2">
                          <span className="text-slate-700">{e.componentName}</span>
                          <span className="font-mono font-semibold text-slate-900 whitespace-nowrap shrink-0 tabular-nums">
                            {Math.abs(Math.round(Number(e.amount || 0))).toLocaleString()}
                          </span>
                        </div>
                      ))}
                    </div>
                    <div className="flex justify-between items-center gap-3 px-3 py-2.5 bg-slate-50 font-bold text-xs text-slate-900 border-t border-slate-400">
                      <span>Total Earnings</span>
                      <span className="font-mono whitespace-nowrap shrink-0 tabular-nums">
                        {Math.abs(Math.round(Number(slipDetail.slip?.grossEarnings || 0))).toLocaleString()}
                      </span>
                    </div>
                  </div>

                  {/* Deductions (no minus sign) */}
                  <div className="flex flex-col">
                    <div className="flex justify-between items-center bg-slate-100 px-3 py-2 border-b border-slate-400 text-[11px] font-bold text-slate-900 uppercase tracking-wide">
                      <span>Deductions</span>
                      <span>Amount (PKR)</span>
                    </div>
                    <div className="divide-y divide-slate-200 text-xs flex-1">
                      {slipDetail.deductions?.map((d: any) => (
                        <div key={d.id} className="flex justify-between items-center gap-3 px-3 py-2">
                          <span className="text-slate-700">{formatSalarySlipDeductionLabel(d.componentName)}</span>
                          <span className="font-mono font-semibold text-slate-900 whitespace-nowrap shrink-0 tabular-nums">
                            {Math.abs(Math.round(Number(d.amount || 0))).toLocaleString()}
                          </span>
                        </div>
                      ))}
                    </div>
                    <div className="flex justify-between items-center gap-3 px-3 py-2.5 bg-slate-50 font-bold text-xs text-slate-900 border-t border-slate-400">
                      <span>Total Deductions</span>
                      <span className="font-mono whitespace-nowrap shrink-0 tabular-nums">
                        {Math.abs(Math.round(Number(slipDetail.slip?.totalDeductions || 0))).toLocaleString()}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Net Salary Payable Summary */}
              <div className="space-y-2.5">
                <div className="px-4 py-3 bg-slate-100 border border-slate-900 flex flex-col sm:flex-row print:flex-row sm:items-center print:items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wide text-slate-900">
                    Net Salary Payable
                  </span>
                  <div className="text-2xl font-bold tracking-tight font-mono text-slate-900 tabular-nums whitespace-nowrap">
                    Rs. {Math.abs(Math.round(Number(slipDetail.slip?.netSalary || 0))).toLocaleString()}
                  </div>
                </div>

                <div className="text-xs text-slate-600 px-0.5">
                  <strong className="text-slate-500 mr-1.5">Amount in Words:</strong>
                  <em className="text-slate-800">{numberToWordsPKR(slipDetail.slip?.netSalary)}</em>
                </div>
              </div>

              {/* Disbursement Breakdown */}
              <div className="space-y-1.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Disbursement Breakdown
                </div>
                {slipDetail.slip?.paymentMethod === 'CROSS_CHEQUE' ? (
                  <div className="px-3.5 py-2.5 bg-white border border-slate-300 flex items-center justify-between gap-3">
                    <span className="text-xs font-bold text-slate-900">Account Payee Cross Cheque</span>
                    <span className="text-sm sm:text-base font-mono font-bold text-slate-900 whitespace-nowrap shrink-0 tabular-nums">
                      Rs. {Math.abs(Math.round(Number(slipDetail.slip?.netSalary || 0))).toLocaleString()}
                    </span>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 border border-slate-300 divide-y sm:divide-y-0 sm:divide-x print:divide-y-0 print:divide-x divide-slate-300 bg-white">
                    <div className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                      <span className="text-xs font-bold text-slate-900 min-w-0">Cash Payment</span>
                      <span className="text-sm sm:text-base font-mono font-bold text-slate-900 whitespace-nowrap shrink-0 tabular-nums">
                        Rs. {Math.abs(Math.round(Number(slipDetail.slip?.cashPayment ?? slipDetail.result?.cashSalaryPayable ?? 0))).toLocaleString()}
                      </span>
                    </div>

                    <div className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                      <span className="text-xs font-bold text-slate-900 min-w-0">Online Bank Transfer</span>
                      <span className="text-sm sm:text-base font-mono font-bold text-slate-900 whitespace-nowrap shrink-0 tabular-nums">
                        Rs. {Math.abs(Math.round(Number(slipDetail.slip?.bankTransferPayment ?? slipDetail.result?.bankTransferPayable ?? slipDetail.slip?.netSalary ?? 0))).toLocaleString()}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* Tax & Reconciliation Disclosure */}
              <div className="px-3.5 py-2.5 bg-slate-50 border border-slate-200 text-xs space-y-1.5">
                <div className="flex flex-wrap justify-between items-center gap-2 text-slate-700 font-semibold">
                  <span>Tax Calculation Basis & Statutory Exemption</span>
                  <span className="font-mono text-slate-900 font-bold">
                    {Number(slipDetail.slip?.taxExemptAmount || slipDetail.result?.approvedTaxExemptAmount || 0) > 0
                      ? `Rs. ${Number(slipDetail.slip?.taxExemptAmount || slipDetail.result?.approvedTaxExemptAmount).toLocaleString()} Approved Exemption Applied`
                      : 'Standard Fully Taxable Basis'}
                  </span>
                </div>
                <div className="border-t border-slate-200 pt-1.5 flex flex-wrap justify-between gap-2 text-[11px] text-slate-500">
                  <span>
                    Final Taxable Basis:{' '}
                    <strong className="text-slate-700">
                      Rs. {Number(slipDetail.slip?.taxableIncome || slipDetail.result?.finalTaxableIncome || 0).toLocaleString()}
                    </strong>
                  </span>
                  <span>
                    Total Salary Paid Reconciliation:{' '}
                    <strong className="text-slate-700">
                      Rs. {Number(slipDetail.slip?.netSalary || 0).toLocaleString()} (Reconciled)
                    </strong>
                  </span>
                </div>
              </div>

              {/* Computer-Generated Footer */}
              <div className="text-[11px] text-slate-500 text-center border-t border-slate-300 pt-3">
                This is a computer-generated official salary slip issued by Enterprise HRMS and does not require a physical signature.
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
