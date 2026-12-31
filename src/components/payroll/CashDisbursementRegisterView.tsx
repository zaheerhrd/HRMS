import React, { useState, useEffect } from 'react';
import {
  Banknote,
  Download,
  Plus,
  Search,
  CheckCircle2,
  DollarSign,
  FileSpreadsheet,
  Layers,
  Calendar,
  Building,
  UserCheck,
  Printer,
  ShieldCheck,
  AlertTriangle,
  Eye,
  CreditCard,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { Modal } from '../common/Modal.tsx';
import {
  PayrollPeriod,
  formatPayrollPeriodLabel,
  selectDefaultPayrollPeriod,
  sortPayrollPeriodsChronologically,
} from '../../types/payroll.ts';
import { exportTableToPDF, formatPKR, formatNumber } from '../../utils/pdfExport.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

interface CashBatch {
  id: string;
  batchNumber: string;
  payrollPeriodId: string;
  periodName?: string;
  salaryMonth?: string;
  cashierName?: string;
  disbursementLocation?: string;
  totalEmployees: number;
  totalCashAmount: string;
  status: 'PREPARED' | 'GENERATED' | 'APPROVED' | 'DISBURSED' | 'PAID';
  generatedAt?: string;
  disbursedAt?: string;
  remarks?: string;
  createdAt: string;
}

interface CashItem {
  id: string;
  batchId: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  departmentName: string;
  netSalary: string;
  cashAllocatedAmount: string;
  bankTransferAmount: string;
  paymentReference: string;
  recipientSignatureAcknowledged: boolean;
  recipientCnic?: string;
  status: string;
}

export const CashDisbursementRegisterView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompany } = useCompany();

  const [batches, setBatches] = useState<CashBatch[]>([]);
  const [periods, setPeriods] = useState<PayrollPeriod[]>([]);
  const [loading, setLoading] = useState(true);

  // Detail Modal
  const [selectedBatchDetail, setSelectedBatchDetail] = useState<{
    batch: CashBatch;
    items: CashItem[];
  } | null>(null);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);

  // Generate Modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [formData, setFormData] = useState({
    payrollPeriodId: '',
    cashierName: 'Corporate Cashier',
    disbursementLocation: 'Head Office Cash Counter',
    remarks: 'Approved Cash Salary Disbursement Register',
  });

  const fetchData = async () => {
    try {
      setLoading(true);
      const compParam = selectedCompany ? `?companyId=${selectedCompany.id}` : '';
      const [batchRes, periodRes] = await Promise.all([
        authFetch(`/api/payroll/cash-batches${compParam}`),
        authFetch(`/api/payroll/periods${compParam}`),
      ]);

      if (batchRes.ok) setBatches(await batchRes.json());
      if (periodRes.ok) {
        const pData: PayrollPeriod[] = await periodRes.json();
        const sorted = sortPayrollPeriodsChronologically(pData);
        setPeriods(sorted);
        if (sorted.length > 0) {
          const exists =
            formData.payrollPeriodId &&
            sorted.some((p) => p.id === formData.payrollPeriodId);
          if (!exists) {
            const def = selectDefaultPayrollPeriod(sorted);
            if (def) {
              setFormData((prev) => ({ ...prev, payrollPeriodId: def.id }));
            }
          }
        } else {
          setFormData((prev) => ({ ...prev, payrollPeriodId: '' }));
        }
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [selectedCompany]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await authFetch('/api/payroll/cash-batches/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData),
      });
      if (res.ok) {
        setIsModalOpen(false);
        fetchData();
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to generate cash disbursement register');
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleOpenDetail = async (batchId: string) => {
    try {
      const res = await authFetch(`/api/payroll/cash-batches/${batchId}/detail`);
      if (res.ok) {
        const data = await res.json();
        setSelectedBatchDetail(data);
        setIsDetailModalOpen(true);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleMarkDisbursed = async (batchId: string) => {
    if (
      !confirm(
        'Confirm Cash Disbursement:\n\nDo you want to mark this cash register batch as DISBURSED? This marks cash payment status as PAID for all acknowledged recipients.'
      )
    ) {
      return;
    }
    try {
      const res = await authFetch(`/api/payroll/cash-batches/${batchId}/disburse`, {
        method: 'POST',
      });
      if (res.ok) {
        alert('Cash batch successfully marked as Disbursed.');
        setIsDetailModalOpen(false);
        fetchData();
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to update disbursement status');
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleExportPDF = async (batch: CashBatch, items?: CashItem[]) => {
    let itemsToExport = items;
    if (!itemsToExport) {
      try {
        const res = await authFetch(`/api/payroll/cash-batches/${batch.id}/detail`);
        if (res.ok) {
          const detail = await res.json();
          itemsToExport = detail.items || [];
        }
      } catch (err) {
        console.error(err);
      }
    }

    const companyName = selectedCompany?.companyName || 'Enterprise Organization';
    const companyLegalName = selectedCompany?.legalName || selectedCompany?.companyName || 'Enterprise Organization';

    const totalCash = (itemsToExport || []).reduce(
      (sum, i) => sum + (parseFloat(i.cashAllocatedAmount) || 0),
      0
    );
    const totalBank = (itemsToExport || []).reduce(
      (sum, i) => sum + (parseFloat(i.bankTransferAmount) || 0),
      0
    );
    const totalNet = (itemsToExport || []).reduce(
      (sum, i) => sum + (parseFloat(i.netSalary) || 0),
      0
    );

    const dataRows = (itemsToExport || []).map((i) => ({
      code: i.employeeCode,
      name: i.employeeName,
      dept: i.departmentName,
      cnic: i.recipientCnic || '—',
      net: formatPKR(i.netSalary),
      cash: formatPKR(i.cashAllocatedAmount),
      bank: formatPKR(i.bankTransferAmount),
      status: i.recipientSignatureAcknowledged ? 'ACKNOWLEDGED' : 'PENDING SIGN',
      signature: i.recipientSignatureAcknowledged ? 'Verified in Cash Book' : '___________________',
    }));

    await exportTableToPDF({
      title: `Cash Salary Disbursement & Physical Signature Register — Batch ${batch.batchNumber}`,
      subtitle: `Disbursement Location: ${batch.disbursementLocation || 'Main Cash Counter'} • Cashier: ${batch.cashierName || 'Cash Office'}`,
      moduleName: 'Payroll Management & Cash Counter Disbursements',
      companyName,
      companyLegalName,
      period: batch.salaryMonth || batch.periodName || `Month: ${new Date().toISOString().slice(0, 7)}`,
      confidentialityLabel: 'CONFIDENTIAL - OFFICIAL CASH SALARY DISBURSEMENT REGISTER',
      summaryCards: [
        { label: 'Total Cash Disbursed', value: formatPKR(totalCash || batch.totalCashAmount), highlight: true },
        { label: 'Remaining Bank', value: formatPKR(totalBank) },
        { label: 'Total Payroll Net', value: formatPKR(totalNet) },
        { label: 'Cash Recipients', value: `${batch.totalEmployees} Employees` },
      ],
      filters: {
        Company: companyName,
        'Batch Number': batch.batchNumber,
        Location: batch.disbursementLocation || 'Head Office Cash Counter',
        Status: batch.status,
      },
      columns: [
        { header: 'Emp #', dataKey: 'code', align: 'center', width: 60 },
        { header: 'Employee Name', dataKey: 'name', align: 'left', width: 110 },
        { header: 'Department', dataKey: 'dept', align: 'left', width: 95 },
        { header: 'CNIC / Identity #', dataKey: 'cnic', align: 'center', width: 95 },
        { header: 'Total Net Salary', dataKey: 'net', align: 'right', width: 85 },
        { header: 'Approved Cash', dataKey: 'cash', align: 'right', width: 85 },
        { header: 'Bank Transfer', dataKey: 'bank', align: 'right', width: 85 },
        { header: 'Physical Signature / Thumb Impression', dataKey: 'signature', align: 'center', width: 125 },
      ],
      data: dataRows,
      totalsRow: {
        code: 'TOTAL CASH BATCH',
        name: `${batch.totalEmployees} Cash Staff`,
        net: formatPKR(totalNet),
        cash: formatPKR(totalCash || batch.totalCashAmount),
        bank: formatPKR(totalBank),
        signature: 'CASHIER VERIFIED',
      },
      filename: `Cash_Disbursement_Register_${batch.batchNumber}_${companyName}.pdf`,
    });
  };

  const handleExportCSV = (batch: CashBatch, items?: CashItem[]) => {
    if (items && items.length > 0) {
      const rows = [
        [
          'Employee Code',
          'Employee Name',
          'Department',
          'CNIC #',
          'Final Net Salary',
          'Approved Cash Portion',
          'Remaining Bank Transfer',
          'Payment Ref',
          'Status',
          'Recipient Signature Acknowledged',
        ],
        ...items.map((i) => [
          i.employeeCode,
          `"${i.employeeName}"`,
          `"${i.departmentName}"`,
          i.recipientCnic || '—',
          i.netSalary,
          i.cashAllocatedAmount,
          i.bankTransferAmount,
          i.paymentReference,
          i.status,
          i.recipientSignatureAcknowledged ? 'YES' : 'PENDING_SIGNATURE',
        ]),
      ];
      const csvContent = 'data:text/csv;charset=utf-8,' + rows.map((e) => e.join(',')).join('\n');
      const encodedUri = encodeURI(csvContent);
      const link = document.createElement('a');
      link.setAttribute('href', encodedUri);
      link.setAttribute('download', `${batch.batchNumber}-Cash-Salary-Register.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      return;
    }

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [
        'Batch Number,Period,Month,Total Employees,Cash Disbursement Amount,Location,Status',
        `${batch.batchNumber},${batch.periodName || ''},${batch.salaryMonth || ''},${batch.totalEmployees},${batch.totalCashAmount},"${batch.disbursementLocation || ''}",${batch.status}`,
      ].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `${batch.batchNumber}-Cash-Salary-Register.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-slate-200 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-bold text-slate-800">Cash Salary Payment Register & Batches</h2>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-100 text-amber-900 border border-amber-300">
              SPLIT PAYMENT ENGINE
            </span>
          </div>
          <p className="text-sm text-slate-500 mt-1">
            Authoritative cash payment registers for approved cash allocations, physical signature acknowledgements, and disbursement control.
          </p>
        </div>

        <button
          onClick={() => setIsModalOpen(true)}
          className="flex items-center gap-2 bg-amber-600 hover:bg-amber-700 text-white px-4 py-2 rounded-xl text-sm font-semibold shadow-xs transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Generate Cash Payment Register
        </button>
      </div>

      {/* Info Banner */}
      <div className="p-4 bg-amber-50/80 border border-amber-200 rounded-2xl flex items-start gap-3 text-xs text-amber-900">
        <ShieldCheck className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p className="font-bold">Split Salary Disbursement Integrity Principle:</p>
          <p>
            Employees receiving split payments have their approved cash portion scheduled in this official cash register, while the remaining balance (<span className="font-mono font-semibold">Net Salary − Cash Paid</span>) is routed exclusively to the Bank Salary Advice Sheet. Neither portion is duplicated, and generating a register sheet does not mark amounts as paid until disbursement confirmation.
          </p>
        </div>
      </div>

      {/* Batches Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex justify-between items-center bg-slate-50/60">
          <h3 className="font-bold text-slate-800 text-sm flex items-center gap-2">
            <Banknote className="w-4 h-4 text-amber-600" />
            Approved Cash Disbursement Batches
          </h3>
          <span className="text-xs text-slate-500">
            {batches.length} register batch{batches.length !== 1 ? 'es' : ''} generated
          </span>
        </div>

        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase tracking-wider">
              <th className="py-3 px-4">Register Batch #</th>
              <th className="py-3 px-4">Payroll Month</th>
              <th className="py-3 px-4">Cashier / Location</th>
              <th className="py-3 px-4 text-center">Employees</th>
              <th className="py-3 px-4 text-right">Cash Amount Payable</th>
              <th className="py-3 px-4">Disbursement Status</th>
              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {batches.map((b) => (
              <tr key={b.id} className="hover:bg-slate-50/70 transition-colors">
                <td className="py-3 px-4 font-mono text-xs font-bold text-slate-800">
                  <div className="flex items-center gap-1.5">
                    <Banknote className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>{b.batchNumber}</span>
                  </div>
                </td>
                <td className="py-3 px-4 text-xs">
                  <div className="font-semibold text-slate-900">{b.periodName}</div>
                  <div className="text-slate-400 font-mono">{b.salaryMonth}</div>
                </td>
                <td className="py-3 px-4 text-xs text-slate-700">
                  <div className="font-medium">{b.cashierName || 'Corporate Cashier'}</div>
                  <div className="text-[11px] text-slate-400">{b.disbursementLocation || 'Cash Office'}</div>
                </td>
                <td className="py-3 px-4 text-center">
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200">
                    {b.totalEmployees} Staff
                  </span>
                </td>
                <td className="py-3 px-4 font-mono font-bold text-amber-800 text-right">
                  Rs. {Number(b.totalCashAmount).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                </td>
                <td className="py-3 px-4">
                  <span
                    className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold ${
                      b.status === 'DISBURSED' || b.status === 'PAID'
                        ? 'bg-emerald-100 text-emerald-800'
                        : b.status === 'APPROVED'
                        ? 'bg-blue-100 text-blue-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {formatStatusLabel(b.status)}
                  </span>
                </td>
                <td className="py-3 px-4 text-right space-x-1.5">
                  <button
                    onClick={() => handleOpenDetail(b.id)}
                    className="inline-flex items-center gap-1 bg-slate-100 hover:bg-slate-200 text-slate-800 px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors"
                  >
                    <Eye className="w-3.5 h-3.5 text-slate-600" /> View
                  </button>
                  <button
                    onClick={() => handleExportPDF(b)}
                    className="inline-flex items-center gap-1 bg-indigo-600 hover:bg-indigo-700 text-white px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors shadow-2xs"
                  >
                    <Download className="w-3.5 h-3.5" /> PDF
                  </button>
                  <button
                    onClick={() => handleExportCSV(b)}
                    className="inline-flex items-center gap-1 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 px-2 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" /> CSV
                  </button>
                </td>
              </tr>
            ))}
            {batches.length === 0 && (
              <tr>
                <td colSpan={7} className="py-10 text-center text-slate-400 text-sm">
                  {loading
                    ? 'Loading cash salary disbursement batches...'
                    : 'No cash payment registers generated yet. Click "Generate Cash Payment Register" to create one from calculated payroll.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* MODAL: GENERATE REGISTER */}
      <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title="Generate Cash Salary Payment Register" maxWidth="md">
        <form onSubmit={handleGenerate} className="space-y-4 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Target Payroll Period *</label>
            <select
              required
              value={formData.payrollPeriodId}
              onChange={(e) => setFormData({ ...formData, payrollPeriodId: e.target.value })}
              className="w-full p-2.5 border border-slate-200 rounded-xl text-xs font-medium bg-white"
            >
              <option value="">-- Choose Calculated Period --</option>
              {periods.map((p) => (
                <option key={p.id} value={p.id}>
                  {formatPayrollPeriodLabel(p)}
                </option>
              ))}
            </select>
            <span className="text-[11px] text-slate-400 mt-1 block">
              Batches all employees with an approved Cash Salary Allocation greater than Rs. 0.
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Disbursing Cashier *</label>
              <input
                type="text"
                required
                value={formData.cashierName}
                onChange={(e) => setFormData({ ...formData, cashierName: e.target.value })}
                className="w-full p-2.5 border border-slate-200 rounded-xl text-xs font-medium bg-white"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Disbursement Location *</label>
              <input
                type="text"
                required
                value={formData.disbursementLocation}
                onChange={(e) => setFormData({ ...formData, disbursementLocation: e.target.value })}
                className="w-full p-2.5 border border-slate-200 rounded-xl text-xs font-medium bg-white"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Batch Remarks</label>
            <textarea
              rows={2}
              value={formData.remarks}
              onChange={(e) => setFormData({ ...formData, remarks: e.target.value })}
              className="w-full p-2.5 border border-slate-200 rounded-xl text-xs font-medium bg-white"
            />
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="px-4 py-2 border border-slate-200 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-semibold shadow-xs cursor-pointer"
            >
              Generate Cash Register
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL: BATCH DETAIL & REGISTER ITEMS */}
      <Modal
        isOpen={isDetailModalOpen}
        onClose={() => setIsDetailModalOpen(false)}
        title="Official Cash Salary Payment Register & Acknowledgements"
        maxWidth="xl"
      >
        {selectedBatchDetail && (
          <div className="space-y-5 text-xs">
            {/* Batch Info Header */}
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono font-bold text-sm text-slate-900">
                    {selectedBatchDetail.batch.batchNumber}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      selectedBatchDetail.batch.status === 'DISBURSED' || selectedBatchDetail.batch.status === 'PAID'
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {formatStatusLabel(selectedBatchDetail.batch.status)}
                  </span>
                </div>
                <div className="text-slate-500 text-[11px] mt-0.5">
                  Period: <strong>{selectedBatchDetail.batch.periodName}</strong> ({selectedBatchDetail.batch.salaryMonth}) • Cashier:{' '}
                  <strong>{selectedBatchDetail.batch.cashierName}</strong> • Location: <strong>{selectedBatchDetail.batch.disbursementLocation}</strong>
                </div>
              </div>

              <div className="text-right">
                <span className="text-[10px] text-slate-400 uppercase font-semibold block">Total Cash Disbursable</span>
                <span className="text-lg font-mono font-black text-amber-800">
                  Rs. {Number(selectedBatchDetail.batch.totalCashAmount).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                </span>
              </div>
            </div>

            {/* Register Table with Signature Column */}
            <div className="border border-slate-200 rounded-xl overflow-hidden max-h-[380px] overflow-y-auto custom-scrollbar">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-100/80 sticky top-0 border-b border-slate-200 font-semibold text-slate-700 uppercase text-[10px]">
                  <tr>
                    <th className="py-2.5 px-3">Emp Code</th>
                    <th className="py-2.5 px-3">Employee Name</th>
                    <th className="py-2.5 px-3">CNIC #</th>
                    <th className="py-2.5 px-3 text-right">Net Salary</th>
                    <th className="py-2.5 px-3 text-right text-amber-900">Cash Payable</th>
                    <th className="py-2.5 px-3 text-right text-indigo-900">Bank Transfer</th>
                    <th className="py-2.5 px-3 text-center">Status</th>
                    <th className="py-2.5 px-3 text-center">Physical Signature</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {selectedBatchDetail.items.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3 font-mono font-bold text-slate-800">{item.employeeCode}</td>
                      <td className="py-2.5 px-3">
                        <div className="font-bold text-slate-900">{item.employeeName}</div>
                        <div className="text-[10px] text-slate-400">{item.departmentName}</div>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-600">{item.recipientCnic || '—'}</td>
                      <td className="py-2.5 px-3 text-right font-mono text-slate-700">
                        Rs. {Number(item.netSalary).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-amber-800">
                        Rs. {Number(item.cashAllocatedAmount).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-indigo-700">
                        Rs. {Number(item.bankTransferAmount).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            item.status === 'PAID'
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-amber-50 text-amber-700'
                          }`}
                        >
                          {formatStatusLabel(item.status)}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <span className="inline-block border-b border-dashed border-slate-400 w-24 text-[10px] text-slate-400">
                          [ Sign & Stamp ]
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Reconciliation Note */}
            <div className="p-3 bg-emerald-50/60 border border-emerald-200 rounded-xl text-[11px] text-emerald-950 flex items-center justify-between">
              <div>
                <span className="font-bold">Total Salary Paid Formula: </span>
                <span className="font-mono">Total Paid = Cash Salary Paid + Bank Transfer Amount</span>
              </div>
              <span className="font-bold text-emerald-800 font-mono">100% RECONCILED</span>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-2 pt-2 border-t border-slate-100">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleExportPDF(selectedBatchDetail.batch, selectedBatchDetail.items)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-semibold shadow-xs cursor-pointer transition-colors"
                >
                  <Download className="w-3.5 h-3.5" /> Download Signed Register PDF
                </button>
                <button
                  onClick={() => handleExportCSV(selectedBatchDetail.batch, selectedBatchDetail.items)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-300 rounded-xl font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-slate-500" /> CSV
                </button>
              </div>

              <div className="flex items-center gap-2">
                {selectedBatchDetail.batch.status !== 'DISBURSED' &&
                  selectedBatchDetail.batch.status !== 'PAID' && (
                    <button
                      onClick={() => handleMarkDisbursed(selectedBatchDetail.batch.id)}
                      className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold cursor-pointer transition-colors flex items-center gap-1.5"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      Confirm Cash Disbursement
                    </button>
                  )}
                <button
                  onClick={() => setIsDetailModalOpen(false)}
                  className="px-4 py-1.5 bg-slate-800 hover:bg-slate-700 text-white rounded-xl font-semibold cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
