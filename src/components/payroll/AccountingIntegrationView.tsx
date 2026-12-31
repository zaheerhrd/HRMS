import React, { useState, useEffect } from 'react';
import {
  FileSpreadsheet,
  Send,
  CheckCircle2,
  AlertCircle,
  Clock,
  Building2,
  Settings,
  Plus,
  RefreshCw,
  Search,
  ExternalLink,
  ShieldCheck,
  DollarSign,
  Download,
  Key,
  Layers,
  ArrowRightLeft,
  Server,
  Copy,
  Check,
  Edit2,
  Trash2,
  FileText,
  Lock,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { Modal } from '../common/Modal.tsx';
import { formatStatusLabel, formatComponentTypeLabel } from '../../utils/uiLabels.ts';

interface GlAccount {
  id: string;
  companyId: string;
  accountCode: string;
  accountName: string;
  accountType: string;
  category?: string | null;
  description?: string | null;
  status: string;
}

interface GlMapping {
  id?: string;
  mappingKey: string;
  mappingLabel: string;
  componentType: string;
  postingSide: 'DEBIT' | 'CREDIT';
  glAccountId?: string | null;
  costCentreId?: string | null;
  accountCode?: string | null;
  accountName?: string | null;
  costCentreCode?: string | null;
  costCentreName?: string | null;
  description?: string | null;
}

interface JournalVoucherLine {
  lineNumber: number;
  costCentreCode: string;
  costCentreName: string;
  departmentName: string;
  accountCode: string;
  accountName: string;
  postingSide: 'DEBIT' | 'CREDIT';
  debit: number;
  credit: number;
  narration: string;
}

interface JournalVoucherData {
  periodId: string;
  periodName: string;
  salaryMonth: string;
  companyName: string;
  companyCode: string;
  voucherNumber: string;
  voucherDate: string;
  totalDebit: number;
  totalCredit: number;
  variance: number;
  isBalanced: boolean;
  totalEmployees: number;
  grossPayroll: number;
  totalDeductions: number;
  netPayroll: number;
  bankDisbursementTotal: number;
  cashDisbursementTotal: number;
  eobiEmployerTotal: number;
  pessiEmployerTotal: number;
  lines: JournalVoucherLine[];
}

export const AccountingIntegrationView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompany } = useCompany();

  const [activeTab, setActiveTab] = useState<'voucher' | 'coa' | 'mappings' | 'settings'>('voucher');

  // Period state
  const [periods, setPeriods] = useState<any[]>([]);
  const [selectedPeriodId, setSelectedPeriodId] = useState<string>('');

  // Voucher state
  const [voucherData, setVoucherData] = useState<JournalVoucherData | null>(null);
  const [loadingVoucher, setLoadingVoucher] = useState(false);
  const [pushingToErp, setPushingToErp] = useState(false);
  const [downloadingExcel, setDownloadingExcel] = useState(false);
  const [pushFeedback, setPushFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Accounts & Mappings state
  const [glAccountsList, setGlAccountsList] = useState<GlAccount[]>([]);
  const [glMappingsList, setGlMappingsList] = useState<GlMapping[]>([]);
  const [costCentresList, setCostCentresList] = useState<any[]>([]);
  const [loadingAccounts, setLoadingAccounts] = useState(false);
  const [savingMappings, setSavingMappings] = useState(false);

  // Account Modal
  const [isAccountModalOpen, setIsAccountModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<GlAccount | null>(null);
  const [accountFormData, setAccountFormData] = useState({
    accountCode: '',
    accountName: '',
    accountType: 'EXPENSE',
    category: 'DIRECT_LABOUR',
    description: '',
  });

  // ERP Settings state
  const [erpConfig, setErpConfig] = useState<any>(null);
  const [syncLogs, setSyncLogs] = useState<any[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);
  const [copiedKey, setCopiedKey] = useState(false);

  // Payload viewer modal
  const [payloadModal, setPayloadModal] = useState<{ title: string; content: any } | null>(null);

  // Fetch Payroll Periods
  const fetchPeriods = async () => {
    if (!selectedCompany) return;
    try {
      const res = await authFetch(`/api/payroll/periods?companyId=${selectedCompany.id}`);
      if (res.ok) {
        const raw = await res.json();
        const data = Array.isArray(raw) ? raw : [];
        const seenMonths = new Set<string>();
        const uniquePeriods = [...data]
          .sort((a: any, b: any) =>
            String(a.salaryMonth || '').localeCompare(String(b.salaryMonth || ''))
          )
          .filter((p: any) => {
            const k = p.salaryMonth || p.periodName || p.id;
            if (seenMonths.has(k)) return false;
            seenMonths.add(k);
            return true;
          });
        setPeriods(uniquePeriods);
        if (uniquePeriods.length > 0) {
          const currentStillExists =
            selectedPeriodId && uniquePeriods.some((p: any) => p.id === selectedPeriodId);
          if (!currentStillExists) {
            // Select latest finalized/paid period by default, else latest period
            const defaultPeriod =
              [...uniquePeriods].reverse().find((p: any) => p.status === 'FINALIZED' || p.status === 'PAID') ||
              uniquePeriods[uniquePeriods.length - 1];
            setSelectedPeriodId(defaultPeriod.id);
          }
        } else {
          setSelectedPeriodId('');
          setVoucherData(null);
        }
      }
    } catch (err) {
      console.error('Error fetching periods:', err);
    }
  };

  // Fetch Journal Voucher Data
  const fetchVoucher = async (periodId: string) => {
    if (!periodId) return;
    try {
      setLoadingVoucher(true);
      setPushFeedback(null);
      const res = await authFetch(`/api/accounting/journal-voucher/${periodId}`);
      if (res.ok) {
        const data = await res.json();
        setVoucherData(data);
      }
    } catch (err) {
      console.error('Error fetching journal voucher:', err);
    } finally {
      setLoadingVoucher(false);
    }
  };

  // Fetch Chart of Accounts & Mappings
  const fetchAccountsAndMappings = async () => {
    if (!selectedCompany) return;
    try {
      setLoadingAccounts(true);
      const [accRes, mapRes, ccRes] = await Promise.all([
        authFetch(`/api/accounting/gl-accounts?companyId=${selectedCompany.id}`),
        authFetch(`/api/accounting/gl-mappings?companyId=${selectedCompany.id}`),
        authFetch(`/api/cost-centres?companyId=${selectedCompany.id}`),
      ]);

      if (accRes.ok) setGlAccountsList(await accRes.json());
      if (mapRes.ok) setGlMappingsList(await mapRes.json());
      if (ccRes.ok) setCostCentresList(await ccRes.json());
    } catch (err) {
      console.error('Error fetching COA/mappings:', err);
    } finally {
      setLoadingAccounts(false);
    }
  };

  // Fetch ERP Config & Logs
  const fetchErpConfigAndLogs = async () => {
    if (!selectedCompany) return;
    try {
      setLoadingLogs(true);
      const [cfgRes, logRes] = await Promise.all([
        authFetch(`/api/accounting/integration/config?companyId=${selectedCompany.id}`),
        authFetch(`/api/accounting/integration/logs?companyId=${selectedCompany.id}`),
      ]);

      if (cfgRes.ok) setErpConfig(await cfgRes.json());
      if (logRes.ok) setSyncLogs(await logRes.json());
    } catch (err) {
      console.error('Error fetching ERP config/logs:', err);
    } finally {
      setLoadingLogs(false);
    }
  };

  useEffect(() => {
    fetchPeriods();
    fetchAccountsAndMappings();
    fetchErpConfigAndLogs();
  }, [selectedCompany]);

  useEffect(() => {
    if (selectedPeriodId) {
      fetchVoucher(selectedPeriodId);
    }
  }, [selectedPeriodId]);

  // Option B: Download Monthly Excel Voucher
  const handleDownloadExcel = async () => {
    if (!selectedPeriodId) {
      setPushFeedback({ type: 'error', message: 'Please select a payroll period before exporting the JV Excel.' });
      return;
    }
    try {
      setDownloadingExcel(true);
      setPushFeedback(null);
      const res = await authFetch(`/api/accounting/journal-voucher/${selectedPeriodId}/excel`);
      if (res.ok) {
        const blob = await res.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        const currentPeriod = periods.find((p) => p.id === selectedPeriodId);
        const safeCode = String(selectedCompany?.companyCode || 'CPI').replace(/[^A-Za-z0-9_-]/g, '_');
        const safeMonth = String(currentPeriod?.salaryMonth || 'Period').replace(/[^A-Za-z0-9_-]/g, '_');
        a.download = `Payroll_Accounting_JV_${safeCode}_${safeMonth}.xlsx`;
        document.body.appendChild(a);
        a.click();
        window.setTimeout(() => {
          a.remove();
          window.URL.revokeObjectURL(url);
        }, 1500);
      } else {
        const errData = await res.json().catch(() => ({}));
        setPushFeedback({
          type: 'error',
          message: errData.error || 'Failed to generate Excel voucher.',
        });
      }
    } catch (err: any) {
      console.error('Download error:', err);
      setPushFeedback({
        type: 'error',
        message: err?.message || 'Error downloading Excel file.',
      });
    } finally {
      setDownloadingExcel(false);
    }
  };

  // Option A: Push to NetSol / Accounting ERP
  const handlePushToErp = async () => {
    if (!selectedPeriodId) return;
    try {
      setPushingToErp(true);
      setPushFeedback(null);
      const res = await authFetch(`/api/accounting/integration/push/${selectedPeriodId}`, {
        method: 'POST',
      });
      const data = await res.json();
      if (res.ok) {
        setPushFeedback({
          type: 'success',
          message: data.message || 'Successfully transmitted payroll voucher to Accounting ERP!',
        });
        fetchErpConfigAndLogs();
      } else {
        setPushFeedback({
          type: 'error',
          message: data.error || 'ERP push failed. Please check endpoint configuration and error logs.',
        });
      }
    } catch (err: any) {
      setPushFeedback({
        type: 'error',
        message: err.message || 'Network error while attempting to push to ERP.',
      });
    } finally {
      setPushingToErp(false);
    }
  };

  // Seed Standard Pakistan COA
  const handleSeedPakistanCoa = async () => {
    if (!selectedCompany) return;
    if (!confirm('This will seed 19 standard Pakistan manufacturing Chart of Accounts (COA) for Continental Packaging Industries and configure default payroll component mappings. Proceed?')) {
      return;
    }
    try {
      setLoadingAccounts(true);
      const res = await authFetch('/api/accounting/gl-accounts/seed-pakistan-coa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ companyId: selectedCompany.id }),
      });
      if (res.ok) {
        const data = await res.json();
        alert(data.message || 'Standard Pakistan COA seeded successfully!');
        await fetchAccountsAndMappings();
        if (selectedPeriodId) fetchVoucher(selectedPeriodId);
      }
    } catch (err) {
      console.error('Error seeding COA:', err);
    } finally {
      setLoadingAccounts(false);
    }
  };

  // Save Account
  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCompany) return;
    try {
      if (editingAccount) {
        await authFetch(`/api/accounting/gl-accounts/${editingAccount.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(accountFormData),
        });
      } else {
        await authFetch('/api/accounting/gl-accounts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...accountFormData, companyId: selectedCompany.id }),
        });
      }
      setIsAccountModalOpen(false);
      setEditingAccount(null);
      fetchAccountsAndMappings();
    } catch (err) {
      console.error('Error saving account:', err);
    }
  };

  // Save Mappings
  const handleSaveMappings = async () => {
    if (!selectedCompany) return;
    try {
      setSavingMappings(true);
      const res = await authFetch('/api/accounting/gl-mappings/save-batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyId: selectedCompany.id,
          mappings: glMappingsList.map((m) => ({
            id: m.id,
            mappingKey: m.mappingKey,
            mappingLabel: m.mappingLabel,
            componentType: m.componentType,
            postingSide: m.postingSide,
            glAccountId: m.glAccountId,
            costCentreId: m.costCentreId,
            description: m.description,
          })),
        }),
      });
      if (res.ok) {
        alert('Payroll component mappings saved successfully!');
        if (selectedPeriodId) fetchVoucher(selectedPeriodId);
      }
    } catch (err) {
      console.error('Error saving mappings:', err);
    } finally {
      setSavingMappings(false);
    }
  };

  // Save ERP Settings
  const handleSaveErpConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCompany || !erpConfig) return;
    try {
      setSavingConfig(true);
      const res = await authFetch('/api/accounting/integration/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...erpConfig, companyId: selectedCompany.id }),
      });
      if (res.ok) {
        alert('ERP Integration configuration saved successfully!');
      }
    } catch (err) {
      console.error('Error saving ERP config:', err);
    } finally {
      setSavingConfig(false);
    }
  };

  const copyInboundKey = () => {
    if (erpConfig?.inboundApiKey) {
      navigator.clipboard.writeText(erpConfig.inboundApiKey);
      setCopiedKey(true);
      setTimeout(() => setCopiedKey(false), 2000);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner / Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-slate-900">Financial Accounting & ERP Integration</h1>
            <span className="px-2.5 py-0.5 text-[11px] font-bold rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
              NetSol & Universal ERP
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            General Ledger (GL) journal voucher generation, automated API synchronization for NetSol Financials, and monthly Excel voucher exports.
          </p>
        </div>

        {/* Global Period Selector */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 bg-slate-50 p-2 rounded-xl border border-slate-200 text-xs">
            <Clock className="w-4 h-4 text-slate-500" />
            <span className="font-semibold text-slate-600">Payroll Month:</span>
            <select
              value={selectedPeriodId}
              onChange={(e) => setSelectedPeriodId(e.target.value)}
              className="bg-white px-3 py-1.5 border border-slate-200 rounded-lg font-bold text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
            >
              {periods.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.periodName} ({p.salaryMonth}) — {formatStatusLabel(p.status)}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
        <button
          onClick={() => setActiveTab('voucher')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeTab === 'voucher'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
          }`}
        >
          <FileText className="w-4 h-4" />
          <span>Monthly Journal Voucher (JV)</span>
        </button>

        <button
          onClick={() => setActiveTab('coa')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeTab === 'coa'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
          }`}
        >
          <Layers className="w-4 h-4" />
          <span>Chart of Accounts (COA)</span>
        </button>

        <button
          onClick={() => setActiveTab('mappings')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeTab === 'mappings'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
          }`}
        >
          <ArrowRightLeft className="w-4 h-4" />
          <span>Payroll $\leftrightarrow$ GL Mapping Matrix</span>
        </button>

        <button
          onClick={() => setActiveTab('settings')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeTab === 'settings'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
          }`}
        >
          <Server className="w-4 h-4" />
          <span>Software Integration & Sync Logs</span>
        </button>
      </div>

      {/* ========================================================================= */}
      {/* TAB 1: MONTHLY JOURNAL VOUCHER (JV) */}
      {/* ========================================================================= */}
      {activeTab === 'voucher' && (
        <div className="space-y-6">
          {/* Action Feedback Banner */}
          {pushFeedback && (
            <div
              className={`p-4 rounded-xl text-xs flex items-center justify-between border ${
                pushFeedback.type === 'success'
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-rose-50 text-rose-800 border-rose-200'
              }`}
            >
              <div className="flex items-center gap-2">
                {pushFeedback.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                )}
                <span>{pushFeedback.message}</span>
              </div>
              <button
                onClick={() => setPushFeedback(null)}
                className="text-xs font-bold hover:underline opacity-80"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* 4 Summary KPI Cards */}
          {voucherData && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                  Total Voucher Debits (Expenses)
                </span>
                <div className="text-xl font-extrabold text-emerald-700 font-mono">
                  PKR {voucherData.totalDebit.toLocaleString()}
                </div>
                <span className="text-[10px] text-slate-500 mt-0.5 block">
                  Direct wages, overtime, allowances & statutory contributions
                </span>
              </div>

              <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                  Total Voucher Credits (Liabilities & Net)
                </span>
                <div className="text-xl font-extrabold text-blue-700 font-mono">
                  PKR {voucherData.totalCredit.toLocaleString()}
                </div>
                <span className="text-[10px] text-slate-500 mt-0.5 block">
                  Tax, EOBI, PESSI, Loan recoveries & Bank clearing
                </span>
              </div>

              <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                  Accounting Balance Check
                </span>
                <div className="flex items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-extrabold ${
                      voucherData.isBalanced
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-rose-100 text-rose-800'
                    }`}
                  >
                    {voucherData.isBalanced ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertCircle className="w-3.5 h-3.5" />}
                    {voucherData.isBalanced ? 'BALANCED' : 'VARIANCE DETECTED'}
                  </span>
                  <span className="text-xs font-mono font-bold text-slate-600">
                    Rs. {voucherData.variance.toFixed(2)}
                  </span>
                </div>
                <span className="text-[10px] text-slate-500 mt-0.5 block">
                  Strict requirement: $\sum Debits - \sum Credits = 0.00$
                </span>
              </div>

              <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                  Net Salary Payout Distribution
                </span>
                <div className="text-base font-extrabold text-slate-800 font-mono">
                  PKR {voucherData.netPayroll.toLocaleString()}
                </div>
                <div className="flex items-center justify-between text-[10px] text-slate-500 mt-1">
                  <span>Bank: PKR {voucherData.bankDisbursementTotal.toLocaleString()}</span>
                  <span>Cash: PKR {voucherData.cashDisbursementTotal.toLocaleString()}</span>
                </div>
              </div>
            </div>
          )}

          {/* Action Toolbar */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-slate-700">Voucher Ref:</span>
              <span className="px-2.5 py-1 bg-slate-100 text-slate-800 font-mono font-bold rounded-lg text-xs border border-slate-200">
                {voucherData?.voucherNumber || '—'}
              </span>
              <span className="text-xs text-slate-400">•</span>
              <span className="text-xs text-slate-500">{voucherData?.lines.length || 0} GL line items</span>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {/* Option B: Download Monthly Excel */}
              <button
                type="button"
                onClick={handleDownloadExcel}
                disabled={downloadingExcel || !voucherData}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow-xs flex items-center gap-2 transition cursor-pointer"
                title="Download monthly Excel workbook with Universal JV, NetSol batch table, and Cost Centre summaries"
              >
                {downloadingExcel ? <RefreshCw className="w-4 h-4 animate-spin" /> : <FileSpreadsheet className="w-4 h-4" />}
                <span>Download Monthly Excel (NetSol & Universal JV)</span>
              </button>

              {/* Option A: Push to NetSol / Accounting ERP */}
              <button
                type="button"
                onClick={handlePushToErp}
                disabled={pushingToErp || !voucherData}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow-xs flex items-center gap-2 transition cursor-pointer"
                title="Send JSON journal voucher directly to NetSol or configured external ERP endpoint"
              >
                {pushingToErp ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                <span>Push to NetSol / Accounting ERP</span>
              </button>
            </div>
          </div>

          {/* Journal Voucher Table */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <FileText className="w-4 h-4 text-emerald-600" />
                <span>Journal Voucher Entries</span>
              </h3>
              <span className="text-xs text-slate-500 font-mono">
                {voucherData?.isBalanced ? '✓ Zero Variance Balance Verified' : '⚠ Balance Mismatch'}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-100 text-slate-600 font-semibold border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-3 text-center">#</th>
                    <th className="py-3 px-3">Cost Centre</th>
                    <th className="py-3 px-3">Department</th>
                    <th className="py-3 px-3">GL Code</th>
                    <th className="py-3 px-4">Account Title</th>
                    <th className="py-3 px-3 text-center">Type</th>
                    <th className="py-3 px-3 text-right">Debit (PKR)</th>
                    <th className="py-3 px-3 text-right">Credit (PKR)</th>
                    <th className="py-3 px-4">Narration</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loadingVoucher ? (
                    <tr>
                      <td colSpan={9} className="py-12 text-center text-slate-500">
                        <RefreshCw className="w-6 h-6 animate-spin text-emerald-600 mx-auto mb-2" />
                        <span>Calculating balanced accounting voucher lines...</span>
                      </td>
                    </tr>
                  ) : !voucherData || voucherData.lines.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-12 text-center text-slate-400">
                        No voucher figures available for this period. Ensure payroll has been calculated.
                      </td>
                    </tr>
                  ) : (
                    voucherData.lines.map((line) => (
                      <tr key={line.lineNumber} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-2.5 px-3 text-center font-mono text-slate-400">
                          {line.lineNumber}
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-slate-800">
                          {line.costCentreCode !== '—' ? (
                            <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[11px] font-mono">
                              {line.costCentreCode}
                            </span>
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-slate-600">
                          {line.departmentName}
                        </td>
                        <td className="py-2.5 px-3 font-mono font-bold text-slate-900">
                          {line.accountCode}
                        </td>
                        <td className="py-2.5 px-4 font-semibold text-slate-800">
                          {line.accountName}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-extrabold ${
                              line.postingSide === 'DEBIT'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-blue-100 text-blue-800'
                            }`}
                          >
                            {line.postingSide}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-700">
                          {line.debit > 0 ? line.debit.toLocaleString(undefined, { minimumFractionDigits: 2 }) : '—'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold text-blue-700">
                          {line.credit > 0 ? line.credit.toLocaleString(undefined, { minimumFractionDigits: 2 }) : '—'}
                        </td>
                        <td className="py-2.5 px-4 text-slate-600 truncate max-w-xs" title={line.narration}>
                          {line.narration}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
                {voucherData && (
                  <tfoot className="bg-slate-100 font-bold border-t-2 border-slate-300 text-slate-900">
                    <tr>
                      <td colSpan={6} className="py-3 px-4 text-right uppercase tracking-wider text-xs">
                        Voucher Balance Verification
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-emerald-800 text-sm">
                        PKR {voucherData.totalDebit.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-blue-800 text-sm">
                        PKR {voucherData.totalCredit.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-[11px] font-bold ${
                            voucherData.isBalanced ? 'bg-emerald-200 text-emerald-900' : 'bg-rose-200 text-rose-900'
                          }`}
                        >
                          {voucherData.isBalanced ? '✓ 0.00 Variance' : `⚠ Variance: Rs. ${voucherData.variance}`}
                        </span>
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>

          {/* 4-Box Sign-Off Matrix */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
            <h4 className="text-xs font-bold uppercase text-slate-500 tracking-wider mb-4">
              Audit & Financial Sign-Offs
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-center">
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl">
                <span className="text-[11px] text-slate-400 block mb-6">Prepared By</span>
                <div className="border-b border-slate-300 w-3/4 mx-auto mb-2"></div>
                <strong className="text-xs text-slate-700 block">Payroll Accountant</strong>
              </div>

              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl">
                <span className="text-[11px] text-slate-400 block mb-6">Verified By</span>
                <div className="border-b border-slate-300 w-3/4 mx-auto mb-2"></div>
                <strong className="text-xs text-slate-700 block">Manager HR & Admin</strong>
              </div>

              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl">
                <span className="text-[11px] text-slate-400 block mb-6">Audited By</span>
                <div className="border-b border-slate-300 w-3/4 mx-auto mb-2"></div>
                <strong className="text-xs text-slate-700 block">Head of Internal Audit</strong>
              </div>

              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl">
                <span className="text-[11px] text-slate-400 block mb-6">Approved For ERP Posting</span>
                <div className="border-b border-slate-300 w-3/4 mx-auto mb-2"></div>
                <strong className="text-xs text-slate-700 block">Chief Financial Officer (CFO)</strong>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 2: CHART OF ACCOUNTS (COA) */}
      {/* ========================================================================= */}
      {activeTab === 'coa' && (
        <div className="space-y-6">
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900">General Ledger Accounts Catalog</h3>
              <p className="text-xs text-slate-500">
                Manage financial account codes to match your NetSol or corporate Chart of Accounts.
              </p>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleSeedPakistanCoa}
                className="px-3.5 py-2 border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
              >
                <Layers className="w-4 h-4 text-indigo-600" />
                <span>Seed Pakistan Manufacturing COA</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setEditingAccount(null);
                  setAccountFormData({
                    accountCode: '',
                    accountName: '',
                    accountType: 'EXPENSE',
                    category: 'DIRECT_LABOUR',
                    description: '',
                  });
                  setIsAccountModalOpen(true);
                }}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer shadow-xs"
              >
                <Plus className="w-4 h-4" />
                <span>Add GL Account</span>
              </button>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-100 text-slate-600 font-semibold border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4">Account Code</th>
                    <th className="py-3 px-4">Account Name</th>
                    <th className="py-3 px-3">Account Type</th>
                    <th className="py-3 px-3">Category</th>
                    <th className="py-3 px-4">Description</th>
                    <th className="py-3 px-3 text-center">Status</th>
                    <th className="py-3 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {glAccountsList.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-slate-400">
                        No GL accounts configured yet. Click "Seed Pakistan Manufacturing COA" to generate standard accounts.
                      </td>
                    </tr>
                  ) : (
                    glAccountsList.map((acc) => (
                      <tr key={acc.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3 px-4 font-mono font-bold text-slate-900">
                          {acc.accountCode}
                        </td>
                        <td className="py-3 px-4 font-semibold text-slate-800">
                          {acc.accountName}
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              acc.accountType === 'EXPENSE'
                                ? 'bg-rose-100 text-rose-800'
                                : acc.accountType === 'LIABILITY'
                                ? 'bg-amber-100 text-amber-800'
                                : acc.accountType === 'ASSET'
                                ? 'bg-sky-100 text-sky-800'
                                : 'bg-emerald-100 text-emerald-800'
                            }`}
                          >
                            {acc.accountType}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-slate-600 font-mono text-[11px]">
                          {acc.category || '—'}
                        </td>
                        <td className="py-3 px-4 text-slate-500 truncate max-w-xs">
                          {acc.description || '—'}
                        </td>
                        <td className="py-3 px-3 text-center">
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            {formatStatusLabel(acc.status)}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingAccount(acc);
                                setAccountFormData({
                                  accountCode: acc.accountCode,
                                  accountName: acc.accountName,
                                  accountType: acc.accountType,
                                  category: acc.category || 'DIRECT_LABOUR',
                                  description: acc.description || '',
                                });
                                setIsAccountModalOpen(true);
                              }}
                              className="p-1 text-slate-400 hover:text-indigo-600 rounded transition"
                              title="Edit Account"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 3: PAYROLL COMPONENT <-> GL MAPPINGS */}
      {/* ========================================================================= */}
      {activeTab === 'mappings' && (
        <div className="space-y-6">
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Payroll Component to General Ledger Mapping</h3>
              <p className="text-xs text-slate-500">
                Bind every earning, deduction, statutory contribution, and net pay clearing line to its corresponding GL code.
              </p>
            </div>

            <button
              type="button"
              onClick={handleSaveMappings}
              disabled={savingMappings}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer shadow-xs"
            >
              {savingMappings ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
              <span>Save Mappings Matrix</span>
            </button>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-100 text-slate-600 font-semibold border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4">Component / Payroll Item</th>
                    <th className="py-3 px-3">Classification</th>
                    <th className="py-3 px-3 text-center">Posting Side</th>
                    <th className="py-3 px-4">Assigned GL Account</th>
                    <th className="py-3 px-4">Cost Centre Segment</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {glMappingsList.map((m, idx) => (
                    <tr key={m.mappingKey || idx} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4">
                        <strong className="text-slate-900 block">{m.mappingLabel}</strong>
                        <span className="text-[10px] font-mono text-slate-400">{m.mappingKey}</span>
                      </td>
                      <td className="py-3 px-3">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                          {formatComponentTypeLabel(m.componentType)}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-center">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-extrabold ${
                            m.postingSide === 'DEBIT' ? 'bg-emerald-100 text-emerald-800' : 'bg-blue-100 text-blue-800'
                          }`}
                        >
                          {m.postingSide}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <select
                          value={m.glAccountId || ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            setGlMappingsList((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, glAccountId: val } : item))
                            );
                          }}
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white text-xs font-semibold focus:ring-2 focus:ring-emerald-500"
                        >
                          <option value="">Select GL Account...</option>
                          {glAccountsList.map((acc) => (
                            <option key={acc.id} value={acc.id}>
                              {acc.accountCode} - {acc.accountName} ({acc.accountType})
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3 px-4">
                        <select
                          value={m.costCentreId || ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            setGlMappingsList((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, costCentreId: val } : item))
                            );
                          }}
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white text-xs focus:ring-2 focus:ring-emerald-500"
                        >
                          <option value="">Company General (Inherit from Employee)</option>
                          {costCentresList.map((cc) => (
                            <option key={cc.id} value={cc.id}>
                              {cc.costCentreCode} - {cc.costCentreName}
                            </option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 4: SOFTWARE INTEGRATION SETTINGS & SYNC LOGS */}
      {/* ========================================================================= */}
      {activeTab === 'settings' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Outbound Integration Settings (HRMS -> NetSol / ERP) */}
            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs">
              <div className="flex items-center gap-2 mb-4 pb-3 border-b border-slate-100">
                <Send className="w-5 h-5 text-indigo-600" />
                <h3 className="text-sm font-bold text-slate-900">
                  Outbound Direct Integration (Push to NetSol / ERP)
                </h3>
              </div>

              {erpConfig && (
                <form onSubmit={handleSaveErpConfig} className="space-y-4 text-xs">
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Target Software Name *</label>
                    <input
                      type="text"
                      required
                      value={erpConfig.softwareName || ''}
                      onChange={(e) => setErpConfig({ ...erpConfig, softwareName: e.target.value })}
                      placeholder="e.g. NetSol Financials / SAP B1 / Custom ERP"
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>

                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Target API Endpoint URL *</label>
                    <input
                      type="url"
                      required
                      value={erpConfig.targetUrl || ''}
                      onChange={(e) => setErpConfig({ ...erpConfig, targetUrl: e.target.value })}
                      placeholder="https://erp.netsol.com/api/v1/gl/vouchers/import"
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="font-semibold text-slate-700 block mb-1">Authentication Type</label>
                      <select
                        value={erpConfig.authType || 'BEARER_TOKEN'}
                        onChange={(e) => setErpConfig({ ...erpConfig, authType: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="BEARER_TOKEN">Bearer Token</option>
                        <option value="API_KEY">API Key (x-api-key)</option>
                        <option value="BASIC_AUTH">Basic Auth (User & Pass)</option>
                        <option value="NONE">None / Open LAN Endpoint</option>
                      </select>
                    </div>

                    <div>
                      <label className="font-semibold text-slate-700 block mb-1">Export Payload Format</label>
                      <select
                        value={erpConfig.exportFormat || 'NETSOL_STANDARD_JSON'}
                        onChange={(e) => setErpConfig({ ...erpConfig, exportFormat: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="NETSOL_STANDARD_JSON">NetSol Standard JSON</option>
                        <option value="UNIVERSAL_STANDARD_JV">Universal Journal Voucher JSON</option>
                        <option value="SAP_B1">SAP Business One Service Layer</option>
                        <option value="QUICKBOOKS">QuickBooks JournalEntry</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">API Key / Token</label>
                    <input
                      type="password"
                      value={erpConfig.apiKey || ''}
                      onChange={(e) => setErpConfig({ ...erpConfig, apiKey: e.target.value })}
                      placeholder="Enter external ERP auth key or token..."
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                    />
                  </div>

                  <div className="pt-2">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={erpConfig.autoPushOnFinalize || false}
                        onChange={(e) => setErpConfig({ ...erpConfig, autoPushOnFinalize: e.target.checked })}
                        className="w-4 h-4 text-indigo-600 rounded"
                      />
                      <span className="font-semibold text-slate-800">
                        Automatically dispatch to ERP whenever a payroll period is Finalized
                      </span>
                    </label>
                  </div>

                  <div className="pt-2 flex justify-end">
                    <button
                      type="submit"
                      disabled={savingConfig}
                      className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-xl font-bold transition flex items-center gap-1.5 cursor-pointer shadow-xs"
                    >
                      {savingConfig ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                      <span>Save Integration Settings</span>
                    </button>
                  </div>
                </form>
              )}
            </div>

            {/* Inbound Integration API (NetSol -> HRMS Pull) */}
            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-2 mb-4 pb-3 border-b border-slate-100">
                  <Server className="w-5 h-5 text-emerald-600" />
                  <h3 className="text-sm font-bold text-slate-900">
                    Inbound REST API (External Software Pulls from HRMS)
                  </h3>
                </div>

                <p className="text-xs text-slate-600 leading-relaxed mb-4">
                  External applications (such as NetSol ERP, BI dashboards, or corporate finance tools) can query the HRMS directly over HTTP+JSON to fetch approved monthly payroll vouchers.
                </p>

                <div className="space-y-3 text-xs">
                  <div>
                    <span className="font-semibold text-slate-500 block mb-1">Inbound REST Endpoint:</span>
                    <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg font-mono text-[11px] text-slate-800 select-all">
                      GET /api/accounting/v1/pull-voucher?salaryMonth=2026-11
                    </div>
                  </div>

                  <div>
                    <span className="font-semibold text-slate-500 block mb-1">Authentication Header:</span>
                    <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg font-mono text-[11px] text-slate-800 flex items-center justify-between">
                      <span>x-api-key: {erpConfig?.inboundApiKey || '—'}</span>
                      <button
                        type="button"
                        onClick={copyInboundKey}
                        className="p-1 hover:bg-slate-200 rounded text-slate-500 transition"
                        title="Copy Key"
                      >
                        {copiedKey ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-900 mt-4">
                <strong>Zero Polling Burden:</strong> External NetSol automated scheduler can fetch figures once a month on closing night without manual intervention.
              </div>
            </div>
          </div>

          {/* Sync Audit Logs Table */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Clock className="w-4 h-4 text-indigo-600" />
                <span>Integration Sync Audit Ledger</span>
              </h3>
              <span className="text-xs text-slate-500">{syncLogs.length} audit records</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-100 text-slate-600 font-semibold border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4">Timestamp</th>
                    <th className="py-3 px-3">Voucher #</th>
                    <th className="py-3 px-3">Period</th>
                    <th className="py-3 px-3">Sync Type</th>
                    <th className="py-3 px-3">Target Software</th>
                    <th className="py-3 px-3 text-right">Total PKR</th>
                    <th className="py-3 px-3 text-center">Status</th>
                    <th className="py-3 px-3 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loadingLogs ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-slate-500">
                        <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-indigo-600" />
                        <span>Loading audit logs...</span>
                      </td>
                    </tr>
                  ) : syncLogs.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-slate-400">
                        No synchronization history recorded yet.
                      </td>
                    </tr>
                  ) : (
                    syncLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3 px-4 text-slate-600">
                          {new Date(log.syncedAt).toLocaleString()}
                        </td>
                        <td className="py-3 px-3 font-mono font-bold text-slate-900">
                          {log.voucherNumber}
                        </td>
                        <td className="py-3 px-3 text-slate-700">
                          {log.salaryMonth}
                        </td>
                        <td className="py-3 px-3">
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200 font-mono">
                            {log.syncType}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-slate-800 font-semibold">
                          {log.targetSoftware}
                        </td>
                        <td className="py-3 px-3 text-right font-mono font-bold text-slate-900">
                          {log.totalDebit ? `Rs. ${Number(log.totalDebit).toLocaleString()}` : '—'}
                        </td>
                        <td className="py-3 px-3 text-center">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              log.status === 'SUCCESS' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                            }`}
                          >
                            {formatStatusLabel(log.status)} {log.httpStatusCode ? `(${log.httpStatusCode})` : ''}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              setPayloadModal({
                                title: `Payload Audit - ${log.voucherNumber} (${log.syncType})`,
                                content: {
                                  requestPayload: log.requestPayload,
                                  responsePayload: log.responsePayload,
                                  errorMessage: log.errorMessage,
                                },
                              })
                            }
                            className="px-2.5 py-1 text-[11px] font-semibold text-indigo-600 hover:bg-indigo-50 rounded transition"
                          >
                            View
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: ADD / EDIT GL ACCOUNT */}
      {isAccountModalOpen && (
        <Modal
          isOpen={isAccountModalOpen}
          onClose={() => setIsAccountModalOpen(false)}
          title={editingAccount ? 'Edit GL Account' : 'Define New GL Account'}
        >
          <form onSubmit={handleSaveAccount} className="space-y-4 text-xs">
            <div>
              <label className="font-semibold text-slate-700 block mb-1">GL Account Code *</label>
              <input
                type="text"
                required
                value={accountFormData.accountCode}
                onChange={(e) => setAccountFormData({ ...accountFormData, accountCode: e.target.value })}
                placeholder="e.g. 51100"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="font-semibold text-slate-700 block mb-1">GL Account Name *</label>
              <input
                type="text"
                required
                value={accountFormData.accountName}
                onChange={(e) => setAccountFormData({ ...accountFormData, accountName: e.target.value })}
                placeholder="e.g. Direct Wages & Basic Salaries - Plant"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Account Type *</label>
                <select
                  value={accountFormData.accountType}
                  onChange={(e) => setAccountFormData({ ...accountFormData, accountType: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="EXPENSE">EXPENSE (Debit)</option>
                  <option value="LIABILITY">LIABILITY (Credit)</option>
                  <option value="ASSET">ASSET (Credit Recovery)</option>
                  <option value="CLEARING">CLEARING (Bank / Cash)</option>
                  <option value="EQUITY">EQUITY</option>
                </select>
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Financial Category</label>
                <input
                  type="text"
                  value={accountFormData.category}
                  onChange={(e) => setAccountFormData({ ...accountFormData, category: e.target.value })}
                  placeholder="e.g. DIRECT_LABOUR"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div>
              <label className="font-semibold text-slate-700 block mb-1">Description</label>
              <textarea
                rows={2}
                value={accountFormData.description}
                onChange={(e) => setAccountFormData({ ...accountFormData, description: e.target.value })}
                placeholder="Accounting guidance notes..."
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>

            <div className="pt-2 flex justify-end gap-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setIsAccountModalOpen(false)}
                className="px-4 py-2 border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-xl font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold shadow-xs"
              >
                Save Account
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* MODAL: PAYLOAD AUDIT VIEWER */}
      {payloadModal && (
        <Modal
          isOpen={true}
          onClose={() => setPayloadModal(null)}
          title={payloadModal.title}
          maxWidth="2xl"
        >
          <div className="space-y-4">
            <pre className="p-4 bg-slate-900 text-slate-100 rounded-xl text-xs font-mono max-h-96 overflow-y-auto">
              {JSON.stringify(payloadModal.content, null, 2)}
            </pre>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setPayloadModal(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold"
              >
                Close
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};
