import React, { useState, useEffect, useMemo } from 'react';
import {
  Building,
  Download,
  Plus,
  Search,
  CheckCircle2,
  FileSpreadsheet,
  Eye,
  AlertCircle,
  Loader2,
  Send,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { Modal } from '../common/Modal.tsx';
import {
  BankSalaryBatch,
  PayrollPeriod,
  formatPayrollPeriodLabel,
  selectDefaultPayrollPeriod,
  sortPayrollPeriodsChronologically,
} from '../../types/payroll.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';
import {
  BankSalaryItemRow,
  buildBankTransferCsv,
  computeBankTransferTotal,
} from '../../utils/bankSalarySheetHelper.ts';

export const BankSalarySheetView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompany } = useCompany();

  const [batches, setBatches] = useState<BankSalaryBatch[]>([]);
  const [periods, setPeriods] = useState<PayrollPeriod[]>([]);
  const [banksList, setBanksList] = useState<
    { id: string; bankName: string; bankCode: string; shortName?: string | null; isPrimarySalaryBank?: boolean }[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Generate modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [formData, setFormData] = useState({
    payrollPeriodId: '',
    bankName: 'Habib Bank Limited (HBL)',
    companyAccountNumber: '0123-4567890123-01',
    formatType: 'STANDARD_EXCEL',
  });

  // Batch detail / employee transfer advice modal
  const [selectedBatchDetail, setSelectedBatchDetail] = useState<{
    batch: BankSalaryBatch & { companyName?: string };
    items: BankSalaryItemRow[];
  } | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailSearch, setDetailSearch] = useState('');
  const [exportingBatchId, setExportingBatchId] = useState<string | null>(null);
  const [disbursingBatchId, setDisbursingBatchId] = useState<string | null>(null);

  const fetchData = async () => {
    try {
      setLoading(true);
      const compParam = selectedCompany ? `?companyId=${selectedCompany.id}` : '';
      const [batchRes, periodRes, banksRes] = await Promise.all([
        authFetch(`/api/payroll/bank-batches${compParam}`),
        authFetch(`/api/payroll/periods${compParam}`),
        authFetch('/api/banks'),
      ]);

      if (batchRes.ok) setBatches(await batchRes.json());
      if (banksRes.ok) {
        const bList = await banksRes.json();
        if (Array.isArray(bList) && bList.length > 0) {
          setBanksList(bList);
          const primary = bList.find((b: any) => b.isPrimarySalaryBank);
          if (primary) {
            setFormData((prev) => ({
              ...prev,
              bankName:
                prev.bankName && prev.bankName !== 'Habib Bank Limited (HBL)'
                  ? prev.bankName
                  : primary.bankName,
            }));
          }
        }
      }
      if (periodRes.ok) {
        const pData: PayrollPeriod[] = await periodRes.json();
        const sorted = sortPayrollPeriodsChronologically(pData);
        setPeriods(sorted);
        if (sorted.length > 0) {
          const exists =
            formData.payrollPeriodId && sorted.some((p) => p.id === formData.payrollPeriodId);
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
      setGenerating(true);
      setBanner(null);
      const res = await authFetch('/api/payroll/bank-batches/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData),
      });
      if (res.ok) {
        const created = await res.json();
        setIsModalOpen(false);
        setBanner({
          type: 'success',
          message: `Generated Bank Advice Batch ${created.batchNumber} for ${created.totalEmployees} employees.`,
        });
        await fetchData();
        if (created?.id) {
          handleOpenBatchDetail(created);
        }
      } else {
        const err = await res.json().catch(() => ({}));
        setBanner({ type: 'error', message: err.error || 'Failed to generate bank batch' });
      }
    } catch (err: any) {
      console.error(err);
      setBanner({ type: 'error', message: err?.message || 'Failed to generate bank batch' });
    } finally {
      setGenerating(false);
    }
  };

  const fetchBatchDetail = async (batchId: string) => {
    const res = await authFetch(`/api/payroll/bank-batches/${batchId}/detail`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to load bank batch employee details');
    }
    return (await res.json()) as {
      batch: BankSalaryBatch & { companyName?: string };
      items: BankSalaryItemRow[];
    };
  };

  const handleOpenBatchDetail = async (batch: BankSalaryBatch) => {
    try {
      setDetailLoading(true);
      setDetailSearch('');
      setBanner(null);
      const detail = await fetchBatchDetail(batch.id);
      setSelectedBatchDetail(detail);
    } catch (err: any) {
      console.error(err);
      setBanner({ type: 'error', message: err?.message || 'Failed to open bank transfer sheet' });
    } finally {
      setDetailLoading(false);
    }
  };

  const triggerBlobDownload = (blob: Blob, filename: string) => {
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    window.setTimeout(() => {
      link.remove();
      window.URL.revokeObjectURL(url);
    }, 1500);
  };

  // Export employee-level CSV (always fetches itemized employee bank rows)
  const handleExportCSV = async (batch: BankSalaryBatch, preloadedItems?: BankSalaryItemRow[]) => {
    try {
      setExportingBatchId(batch.id);
      setBanner(null);
      let detailBatch = batch;
      let items = preloadedItems;
      if (!items) {
        const detail = await fetchBatchDetail(batch.id);
        detailBatch = detail.batch;
        items = detail.items;
      }
      const csvBody = buildBankTransferCsv(detailBatch, items);
      const blob = new Blob(['\uFEFF' + csvBody], { type: 'text/csv;charset=utf-8;' });
      triggerBlobDownload(blob, `${batch.batchNumber}-Bank-Transfer-Sheet.csv`);
    } catch (err: any) {
      console.error(err);
      setBanner({ type: 'error', message: err?.message || 'Failed to export Bank CSV' });
    } finally {
      setExportingBatchId(null);
    }
  };

  // Export employee-level Excel (.xlsx) workbook
  const handleExportExcel = async (batch: BankSalaryBatch) => {
    try {
      setExportingBatchId(batch.id);
      setBanner(null);
      const res = await authFetch(`/api/payroll/bank-batches/${batch.id}/excel`);
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to export Bank Transfer Excel');
      }
      const blob = await res.blob();
      triggerBlobDownload(blob, `${batch.batchNumber}-Bank-Transfer-Advice.xlsx`);
    } catch (err: any) {
      console.error(err);
      setBanner({ type: 'error', message: err?.message || 'Failed to export Bank Transfer Excel' });
    } finally {
      setExportingBatchId(null);
    }
  };

  const handleMarkDisbursed = async (batch: BankSalaryBatch) => {
    try {
      setDisbursingBatchId(batch.id);
      setBanner(null);
      const res = await authFetch(`/api/payroll/bank-batches/${batch.id}/disburse`, {
        method: 'POST',
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to confirm bank disbursement');
      }
      setBanner({
        type: 'success',
        message: `Bank batch ${batch.batchNumber} marked as Paid / Disbursed.`,
      });
      await fetchData();
      if (selectedBatchDetail?.batch.id === batch.id) {
        const updatedDetail = await fetchBatchDetail(batch.id);
        setSelectedBatchDetail(updatedDetail);
      }
    } catch (err: any) {
      console.error(err);
      setBanner({ type: 'error', message: err?.message || 'Failed to mark batch disbursed' });
    } finally {
      setDisbursingBatchId(null);
    }
  };

  const filteredDetailItems = useMemo(() => {
    if (!selectedBatchDetail?.items) return [];
    const q = detailSearch.trim().toLowerCase();
    if (!q) return selectedBatchDetail.items;
    return selectedBatchDetail.items.filter(
      (i) =>
        (i.employeeCode || '').toLowerCase().includes(q) ||
        (i.employeeName || '').toLowerCase().includes(q) ||
        (i.accountNumber || '').toLowerCase().includes(q) ||
        (i.iban || '').toLowerCase().includes(q) ||
        (i.bankName || '').toLowerCase().includes(q) ||
        (i.departmentName || '').toLowerCase().includes(q)
    );
  }, [selectedBatchDetail, detailSearch]);

  const filteredDetailTotal = useMemo(
    () => computeBankTransferTotal(filteredDetailItems),
    [filteredDetailItems]
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-slate-200 pb-4">
        <div>
          <h2 className="text-xl font-bold text-slate-800">Bank Salary Disbursement Sheets</h2>
          <p className="text-sm text-slate-500">
            Complete employee-by-employee bank transfer advice sheets with Employee ID, Name, Account Number, IBAN, and exact salary payable
          </p>
        </div>

        <button
          onClick={() => setIsModalOpen(true)}
          className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg text-sm font-medium shadow-xs cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Generate Bank Advice Batch
        </button>
      </div>

      {banner && (
        <div
          className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 text-xs ${
            banner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <div className="flex items-center gap-2 font-medium">
            {banner.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{banner.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="text-slate-500 hover:text-slate-800 font-semibold"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Payment Method Flow Guidance */}
      <div className="p-3.5 bg-blue-50/80 border border-blue-200 rounded-xl flex items-start gap-3 text-xs text-blue-900">
        <Building className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
        <div>
          <span className="font-bold">Automated Banking Filter:</span> Only employees designated with{' '}
          <strong className="underline">Online Bank Transfer</strong> (or the remaining bank-transfer portion of Split salaries) are compiled into these corporate bank disbursement batches. Click{' '}
          <strong>View Transfer Sheet</strong> on any batch to inspect or export the full employee list (Employee ID, Employee Name, Account Number, IBAN, Transfer Amount).
        </div>
      </div>

      {/* Batches Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-x-auto">
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase tracking-wider">
              <th className="py-3 px-4">Batch Number</th>
              <th className="py-3 px-4">Corporate Bank</th>
              <th className="py-3 px-4">Period / Month</th>
              <th className="py-3 px-4">Account Number</th>
              <th className="py-3 px-4">Employees</th>
              <th className="py-3 px-4">Total Net Payable</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4 text-right">Transfer Sheet &amp; Export</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading && batches.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-8 text-center text-slate-400 text-sm">
                  Loading bank disbursement batches...
                </td>
              </tr>
            ) : (
              batches.map((b) => {
                const isExporting = exportingBatchId === b.id;
                const isDisbursing = disbursingBatchId === b.id;
                return (
                  <tr
                    key={b.id}
                    onClick={() => handleOpenBatchDetail(b)}
                    className="hover:bg-slate-50/80 cursor-pointer transition-colors"
                  >
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-700">
                      {b.batchNumber}
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-900">
                      <div className="flex items-center gap-2">
                        <Building className="w-4 h-4 text-slate-400 shrink-0" />
                        <span>{b.bankName}</span>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">
                      <span className="font-semibold text-slate-800">{b.periodName}</span>
                      <span className="block text-slate-400 font-mono">{b.salaryMonth}</span>
                    </td>
                    <td className="py-3 px-4 text-xs font-mono text-slate-600">
                      {b.companyAccountNumber}
                    </td>
                    <td className="py-3 px-4 font-semibold text-slate-700">{b.totalEmployees} Staff</td>
                    <td className="py-3 px-4 font-bold text-emerald-700">
                      Rs. {Number(b.totalNetAmount).toLocaleString()}
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800">
                        {formatStatusLabel(b.status)}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                      <div className="inline-flex items-center gap-1.5 flex-wrap justify-end">
                        <button
                          type="button"
                          onClick={() => handleOpenBatchDetail(b)}
                          className="inline-flex items-center gap-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                          title="View employee-by-employee bank transfer details"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>View Sheet</span>
                        </button>
                        <button
                          type="button"
                          disabled={isExporting}
                          onClick={() => handleExportExcel(b)}
                          className="inline-flex items-center gap-1 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                          title="Download Excel (.xlsx) bank advice with Employee ID, Name, Account Number & Amount"
                        >
                          {isExporting ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <FileSpreadsheet className="w-3.5 h-3.5" />
                          )}
                          <span>Excel</span>
                        </button>
                        <button
                          type="button"
                          disabled={isExporting}
                          onClick={() => handleExportCSV(b)}
                          className="inline-flex items-center gap-1 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-700 px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                          title="Download CSV bank transfer file with Employee ID, Name, Account Number & Amount"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>CSV</span>
                        </button>
                        {b.status !== 'PAID' && (
                          <button
                            type="button"
                            disabled={isDisbursing}
                            onClick={() => handleMarkDisbursed(b)}
                            className="inline-flex items-center gap-1 bg-slate-900 hover:bg-black disabled:opacity-50 text-white px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                            title="Confirm bank transfer completed"
                          >
                            <Send className="w-3 h-3" />
                            <span>{isDisbursing ? 'Saving...' : 'Mark Paid'}</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
            {!loading && batches.length === 0 && (
              <tr>
                <td colSpan={8} className="py-8 text-center text-slate-400 text-sm">
                  No bank disbursement advice batches generated yet. Click 'Generate Bank Advice Batch' to compile from calculated payroll.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Employee-Level Bank Transfer Sheet Modal */}
      <Modal
        isOpen={Boolean(selectedBatchDetail || detailLoading)}
        onClose={() => setSelectedBatchDetail(null)}
        title={
          selectedBatchDetail
            ? `Bank Transfer Sheet: ${selectedBatchDetail.batch.batchNumber}`
            : 'Loading Bank Transfer Sheet...'
        }
        maxWidth="6xl"
      >
        {detailLoading && !selectedBatchDetail ? (
          <div className="py-12 flex items-center justify-center gap-2 text-slate-500 text-sm">
            <Loader2 className="w-5 h-5 animate-spin text-emerald-600" />
            <span>Loading employee bank transfer schedule...</span>
          </div>
        ) : (
          selectedBatchDetail && (
            <div className="space-y-4">
              {/* Batch Header Summary */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-xs">
                <div>
                  <div className="text-slate-500 font-semibold uppercase text-[10px]">Corporate Bank</div>
                  <div className="font-bold text-slate-900 mt-0.5">{selectedBatchDetail.batch.bankName}</div>
                  <div className="font-mono text-slate-500 text-[11px]">
                    Ac #: {selectedBatchDetail.batch.companyAccountNumber || '—'}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500 font-semibold uppercase text-[10px]">Payroll Period</div>
                  <div className="font-bold text-slate-900 mt-0.5">
                    {selectedBatchDetail.batch.periodName || selectedBatchDetail.batch.salaryMonth}
                  </div>
                  <div className="text-slate-500 text-[11px]">
                    Format: {selectedBatchDetail.batch.formatType || 'STANDARD_EXCEL'}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500 font-semibold uppercase text-[10px]">Total Recipients</div>
                  <div className="font-bold text-slate-900 text-base mt-0.5">
                    {filteredDetailItems.length} Employees
                  </div>
                </div>
                <div>
                  <div className="text-slate-500 font-semibold uppercase text-[10px]">Total Transfer Amount</div>
                  <div className="font-mono font-extrabold text-emerald-700 text-base mt-0.5">
                    Rs. {filteredDetailTotal.toLocaleString('en-PK', { minimumFractionDigits: 2 })}
                  </div>
                </div>
              </div>

              {/* Filter & Export Bar */}
              <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3">
                <div className="relative flex-1 max-w-sm">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={detailSearch}
                    onChange={(e) => setDetailSearch(e.target.value)}
                    placeholder="Search Employee ID, Name, Account #, IBAN..."
                    className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-lg text-xs focus:outline-hidden focus:ring-1 focus:ring-emerald-500"
                  />
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => handleExportExcel(selectedBatchDetail.batch)}
                    className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 rounded-lg text-xs font-semibold shadow-xs cursor-pointer"
                  >
                    <FileSpreadsheet className="w-4 h-4" />
                    <span>Download Excel (.xlsx)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleExportCSV(selectedBatchDetail.batch, selectedBatchDetail.items)
                    }
                    className="inline-flex items-center gap-1.5 bg-slate-800 hover:bg-black text-white px-3.5 py-2 rounded-lg text-xs font-semibold shadow-xs cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    <span>Download CSV</span>
                  </button>
                </div>
              </div>

              {/* Employee Transfer Schedule Table */}
              <div className="border border-slate-200 rounded-xl overflow-x-auto max-h-[58vh]">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 bg-slate-100 border-b border-slate-200 text-[11px] font-bold text-slate-600 uppercase">
                    <tr>
                      <th className="py-2.5 px-3">Sr.</th>
                      <th className="py-2.5 px-3">Employee ID</th>
                      <th className="py-2.5 px-3">Employee Name</th>
                      <th className="py-2.5 px-3">Department</th>
                      <th className="py-2.5 px-3">Bank Name</th>
                      <th className="py-2.5 px-3">Account Title</th>
                      <th className="py-2.5 px-3">Bank Account Number</th>
                      <th className="py-2.5 px-3">IBAN</th>
                      <th className="py-2.5 px-3 text-right">Amount to Transfer (PKR)</th>
                      <th className="py-2.5 px-3">Payment Ref</th>
                      <th className="py-2.5 px-3 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {filteredDetailItems.map((item, idx) => (
                      <tr key={item.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3 text-slate-400 font-mono">{idx + 1}</td>
                        <td className="py-2.5 px-3 font-mono font-semibold text-slate-800">
                          {item.employeeCode}
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-slate-900">
                          {item.employeeName}
                        </td>
                        <td className="py-2.5 px-3 text-slate-600">{item.departmentName || '—'}</td>
                        <td className="py-2.5 px-3 text-slate-700">{item.bankName}</td>
                        <td className="py-2.5 px-3 text-slate-700">{item.accountTitle}</td>
                        <td className="py-2.5 px-3 font-mono font-semibold text-indigo-900">
                          {item.accountNumber}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-slate-600">
                          {item.iban || '—'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-700">
                          Rs. {Number(item.netSalary || 0).toLocaleString('en-PK', { minimumFractionDigits: 2 })}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-[11px] text-slate-500">
                          {item.paymentReference || '—'}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 text-emerald-800">
                            {formatStatusLabel(item.status)}
                          </span>
                        </td>
                      </tr>
                    ))}
                    {filteredDetailItems.length === 0 && (
                      <tr>
                        <td colSpan={11} className="py-8 text-center text-slate-400">
                          No matching employees in this bank transfer sheet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                  <tfoot className="bg-slate-100 border-t-2 border-slate-300 font-bold text-slate-900">
                    <tr>
                      <td colSpan={8} className="py-2.5 px-3 text-right">
                        TOTAL SALARY TRANSFER ({filteredDetailItems.length} EMPLOYEES):
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-emerald-800">
                        Rs. {filteredDetailTotal.toLocaleString('en-PK', { minimumFractionDigits: 2 })}
                      </td>
                      <td colSpan={2} />
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          )
        )}
      </Modal>

      {/* Generate Batch Modal */}
      <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title="Generate Bank Salary Batch">
        <form onSubmit={handleGenerate} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Payroll Period *</label>
            <select
              value={formData.payrollPeriodId}
              onChange={(e) => setFormData({ ...formData, payrollPeriodId: e.target.value })}
              required
              className="w-full p-2.5 border border-slate-200 rounded-lg text-sm bg-white"
            >
              {periods.map((p) => (
                <option key={p.id} value={p.id}>
                  {formatPayrollPeriodLabel(p)}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Corporate Bank *</label>
              <select
                value={formData.bankName}
                onChange={(e) => setFormData({ ...formData, bankName: e.target.value })}
                className="w-full p-2.5 border border-slate-200 rounded-lg text-sm bg-white"
              >
                {banksList.length > 0 ? (
                  banksList.map((b) => (
                    <option key={b.id} value={b.bankName}>
                      {b.bankName} {b.bankCode ? `(${b.bankCode})` : ''} {b.isPrimarySalaryBank ? '⭐ Primary' : ''}
                    </option>
                  ))
                ) : (
                  <>
                    <option value="Bank AL Habib Limited">Bank AL Habib Limited (BAHL)</option>
                    <option value="Habib Bank Limited (HBL)">Habib Bank Limited (HBL)</option>
                    <option value="Meezan Bank Limited">Meezan Bank Limited</option>
                    <option value="MCB Bank Limited">MCB Bank Limited</option>
                  </>
                )}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Company Account # *</label>
              <input
                type="text"
                required
                value={formData.companyAccountNumber}
                onChange={(e) => setFormData({ ...formData, companyAccountNumber: e.target.value })}
                className="w-full p-2.5 border border-slate-200 rounded-lg text-sm bg-white font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Disbursement Format</label>
            <select
              value={formData.formatType}
              onChange={(e) => setFormData({ ...formData, formatType: e.target.value })}
              className="w-full p-2.5 border border-slate-200 rounded-lg text-sm bg-white"
            >
              <option value="STANDARD_EXCEL">Standard Excel / CSV Advice Sheet</option>
              <option value="HBL_BULK_PAYMENT">HBL Connect Bulk Format</option>
              <option value="MEEZAN_CORPORATE">Meezan Corporate Banking Batch</option>
            </select>
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="px-4 py-2 border border-slate-200 rounded-lg text-sm font-medium text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={generating}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-lg text-sm font-medium shadow-xs"
            >
              {generating ? 'Generating...' : 'Generate Batch'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
