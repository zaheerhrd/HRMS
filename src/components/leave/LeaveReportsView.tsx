import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { LeaveTransaction, LeaveType, LeaveYear } from '../../types/leave.ts';
import {
  FileText,
  Download,
  Search,
  Filter,
  Layers,
  BarChart3,
  Calendar,
  DollarSign,
  Shield,
  ArrowUpDown,
  Loader2,
} from 'lucide-react';
import { exportTableToPDF, formatNumber } from '../../utils/pdfExport.ts';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';
import {
  CrystalHalfDayLeaveReportView,
  CrystalConsecutiveLeaveReportView,
  CrystalLeaveCalendarReportView,
} from '../reports/CrystalOperationsReportsView.tsx';

export const LeaveReportsView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompany } = useCompany();

  const [activeTab, setActiveTab] = useState<
    'LEDGER' | 'BALANCES' | 'UTILIZATION' | 'HALF_DAY' | 'CONSECUTIVE' | 'CALENDAR'
  >('LEDGER');
  const [ledger, setLedger] = useState<LeaveTransaction[]>([]);
  const [balances, setBalances] = useState<any[]>([]);
  const [utilization, setUtilization] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [exportingPDF, setExportingPDF] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  const fetchReports = async () => {
    setLoading(true);
    try {
      const compParam = selectedCompany ? `?companyId=${selectedCompany.id}` : '';

      if (activeTab === 'LEDGER') {
        const ledgerUrl = compParam ? `/api/leave/reports/ledger${compParam}&limit=300` : '/api/leave/reports/ledger?limit=300';
        const res = await authFetch(ledgerUrl);
        if (res.ok) {
          const data = await res.json();
          setLedger(data.ledger || []);
        }
      } else if (activeTab === 'BALANCES') {
        const res = await authFetch(`/api/leave/entitlements${compParam}`);
        if (res.ok) {
          const data = await res.json();
          setBalances(data.entitlements || []);
        }
      } else if (activeTab === 'UTILIZATION') {
        const res = await authFetch(`/api/leave/reports/utilization${compParam}`);
        if (res.ok) {
          const data = await res.json();
          setUtilization(data.utilization || []);
        }
      }
    } catch (err) {
      console.error('Error fetching reports:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReports();
  }, [selectedCompany, activeTab]);

  const exportCurrentReportCSV = () => {
    let headers: string[] = [];
    let rows: any[][] = [];
    let filename = '';

    if (activeTab === 'LEDGER') {
      filename = `Leave_Transaction_Ledger_${new Date().toISOString().split('T')[0]}.csv`;
      headers = [
        'Timestamp',
        'Employee Code',
        'Employee Name',
        'Leave Type',
        'Transaction Type',
        'Quantity',
        'Balance Before',
        'Balance After',
        'Reference Type',
        'Remarks',
        'Created By',
      ];
      rows = ledger.map((t) => [
        `"${new Date(t.transactionDate).toLocaleString()}"`,
        `"${t.employeeCode || ''}"`,
        `"${t.employeeName || ''}"`,
        `"${t.leaveTypeName || ''}"`,
        `"${formatStatusLabel(t.transactionType, '')}"`,
        t.quantity,
        t.balanceBefore || '',
        t.balanceAfter || '',
        `"${formatStatusLabel(t.referenceType, '')}"`,
        `"${(t.remarks || '').replace(/"/g, '""')}"`,
        `"${t.createdByName || ''}"`,
      ]);
    } else if (activeTab === 'BALANCES') {
      filename = `Leave_Balances_Summary_${new Date().toISOString().split('T')[0]}.csv`;
      headers = ['Employee Code', 'Employee Name', 'Department', 'Leave Type', 'Opening', 'Accrued', 'Consumed', 'Available'];
      rows = balances.map((b) => [
        `"${b.employeeCode || ''}"`,
        `"${b.employeeName || ''}"`,
        `"${b.departmentName || ''}"`,
        `"${b.leaveTypeName || ''}"`,
        b.openingBalance,
        b.accrued,
        b.consumed,
        b.closingBalance,
      ]);
    } else if (activeTab === 'UTILIZATION') {
      filename = `Leave_Utilization_Department_${new Date().toISOString().split('T')[0]}.csv`;
      headers = ['Department', 'Leave Type', 'Total Entitled', 'Total Accrued', 'Total Consumed', 'Total Encashed', 'Remaining Balance'];
      rows = utilization.map((u) => [
        `"${u.departmentName || 'General'}"`,
        `"${u.leaveTypeName}"`,
        u.totalEntitled || 0,
        u.totalAccrued || 0,
        u.totalConsumed || 0,
        u.totalEncashed || 0,
        u.totalClosing || 0,
      ]);
    }

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const exportCurrentReportPDF = async () => {
    try {
      setExportingPDF(true);

      let reportTitle = 'Leave Management Report';
      let columns: any[] = [];
      let dataRows: any[] = [];
      let summaryCards: any[] = [];

      if (activeTab === 'LEDGER') {
        reportTitle = 'Leave Transaction & Balance Movement Ledger';
        columns = [
          { header: 'Timestamp', dataKey: 'timestamp', align: 'center' },
          { header: 'Code', dataKey: 'employeeCode', align: 'left' },
          { header: 'Employee Name', dataKey: 'employeeName', align: 'left' },
          { header: 'Leave Type', dataKey: 'leaveType', align: 'left' },
          { header: 'Transaction', dataKey: 'transactionType', align: 'center' },
          { header: 'Qty (Days)', dataKey: 'quantity', align: 'right' },
          { header: 'Before', dataKey: 'balanceBefore', align: 'right' },
          { header: 'After', dataKey: 'balanceAfter', align: 'right' },
          { header: 'Reference', dataKey: 'reference', align: 'left' },
        ];
        dataRows = ledger.map((t) => ({
          timestamp: formatDate(t.transactionDate),
          employeeCode: t.employeeCode || '—',
          employeeName: t.employeeName || '—',
          leaveType: t.leaveTypeName || '—',
          transactionType: formatStatusLabel(t.transactionType),
          quantity: `${t.quantity > 0 ? '+' : ''}${t.quantity}`,
          balanceBefore: t.balanceBefore !== undefined && t.balanceBefore !== null ? t.balanceBefore : '—',
          balanceAfter: t.balanceAfter !== undefined && t.balanceAfter !== null ? t.balanceAfter : '—',
          reference: t.referenceType ? `${formatStatusLabel(t.referenceType)}: ${t.remarks || ''}` : t.remarks || '—',
        }));
        summaryCards = [
          { label: 'Total Transactions', value: ledger.length, highlight: true },
          { label: 'Report Focus', value: 'Ledger Audit' },
        ];
      } else if (activeTab === 'BALANCES') {
        reportTitle = 'Employee Leave Balances & Entitlement Matrix';
        columns = [
          { header: 'Code', dataKey: 'employeeCode', align: 'left' },
          { header: 'Employee Name', dataKey: 'employeeName', align: 'left' },
          { header: 'Department', dataKey: 'departmentName', align: 'left' },
          { header: 'Leave Type', dataKey: 'leaveType', align: 'left' },
          { header: 'Opening', dataKey: 'openingBalance', align: 'right' },
          { header: 'Accrued', dataKey: 'accruedDays', align: 'right' },
          { header: 'Consumed', dataKey: 'consumedDays', align: 'right' },
          { header: 'Available Balance', dataKey: 'availableBalance', align: 'right' },
        ];
        dataRows = balances.map((b) => ({
          employeeCode: b.employeeCode || '—',
          employeeName: b.employeeName || '—',
          departmentName: b.departmentName || '—',
          leaveType: b.leaveTypeName || '—',
          openingBalance: b.openingBalance || 0,
          accruedDays: b.accrued ?? b.accruedDays ?? 0,
          consumedDays: b.consumed ?? b.consumedDays ?? 0,
          availableBalance: b.availableBalance ?? b.closingBalance ?? 0,
        }));
        const totalAvail = balances.reduce((s, b) => s + Number(b.availableBalance || 0), 0);
        summaryCards = [
          { label: 'Total Employees Tracked', value: balances.length, highlight: true },
          { label: 'Total Available Days', value: totalAvail },
        ];
      } else {
        reportTitle = 'Company-Wide Leave Utilization & Liability Summary';
        columns = [
          { header: 'Leave Type', dataKey: 'leaveTypeName', align: 'left' },
          { header: 'Code', dataKey: 'leaveTypeCode', align: 'center' },
          { header: 'Max Days', dataKey: 'maxDaysAllowed', align: 'right' },
          { header: 'Enrolled Staff', dataKey: 'totalEmployeesEnrolled', align: 'right' },
          { header: 'Total Opening', dataKey: 'totalOpening', align: 'right' },
          { header: 'Total Accrued', dataKey: 'totalAccrued', align: 'right' },
          { header: 'Total Consumed', dataKey: 'totalConsumed', align: 'right' },
          { header: 'Total Encashed', dataKey: 'totalEncashed', align: 'right' },
          { header: 'Closing Balance', dataKey: 'totalClosing', align: 'right' },
        ];
        dataRows = utilization.map((u) => ({
          leaveTypeName: u.leaveTypeName || '—',
          leaveTypeCode: u.leaveTypeCode || '—',
          maxDaysAllowed: u.maxDaysAllowed || 0,
          totalEmployeesEnrolled: u.totalEmployeesEnrolled || 0,
          totalOpening: u.totalOpening || 0,
          totalAccrued: u.totalAccrued || 0,
          totalConsumed: u.totalConsumed || 0,
          totalEncashed: u.totalEncashed || 0,
          totalClosing: u.totalClosing || 0,
        }));
        summaryCards = [
          { label: 'Leave Types Tracked', value: utilization.length, highlight: true },
          { label: 'Active Scope', value: selectedCompany?.companyName || 'All Companies' },
        ];
      }

      await exportTableToPDF({
        title: reportTitle,
        subtitle: `Leave Management Suite • ${activeTab} View`,
        orientation: 'landscape',
        companyName: selectedCompany?.companyName || 'Continental Plastic Industries (Pvt) Ltd.',
        companyLegalName: selectedCompany?.legalName,
        moduleName: 'Leave & Absence Management',
        filters: {
          Category: activeTab,
          Company: selectedCompany?.companyName || 'All Companies',
          Records: `${dataRows.length} items`,
        },
        summaryCards,
        columns,
        data: dataRows,
        filename: `Leave_${activeTab}_Report_${new Date().toISOString().split('T')[0]}.pdf`,
      });
    } catch (err) {
      console.error('Error generating leave PDF:', err);
    } finally {
      setExportingPDF(false);
    }
  };

  if (activeTab === 'HALF_DAY') {
    return (
      <CrystalHalfDayLeaveReportView
        initialCompanyId={selectedCompany?.id}
        onBack={() => setActiveTab('LEDGER')}
      />
    );
  }
  if (activeTab === 'CONSECUTIVE') {
    return (
      <CrystalConsecutiveLeaveReportView
        initialCompanyId={selectedCompany?.id}
        onBack={() => setActiveTab('LEDGER')}
      />
    );
  }
  if (activeTab === 'CALENDAR') {
    return (
      <CrystalLeaveCalendarReportView
        initialCompanyId={selectedCompany?.id}
        onBack={() => setActiveTab('LEDGER')}
      />
    );
  }

  return (
    <div className="space-y-5">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Leave Analytics & Transaction Reports</h2>
          <p className="text-xs text-slate-500">
            Comprehensive audit-trail reports for leave utilization, transaction ledger, and employee balance matrices.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={exportCurrentReportPDF}
            disabled={exportingPDF}
            className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-semibold shadow-xs flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
            title="Download Professional PDF Report with Header, Summary & Page Numbering"
          >
            {exportingPDF ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4" />}
            Download PDF
          </button>

          <button
            onClick={exportCurrentReportCSV}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold shadow-sm flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4" /> Export CSV
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap border-b border-slate-200 gap-x-6 gap-y-2 text-xs font-semibold">
        <button
          onClick={() => setActiveTab('LEDGER')}
          className={`pb-2.5 transition-colors cursor-pointer flex items-center gap-1.5 ${
            activeTab === 'LEDGER'
              ? 'text-blue-600 border-b-2 border-blue-600'
              : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <FileText className="w-3.5 h-3.5" /> Transaction Ledger Audit Report
        </button>
        <button
          onClick={() => setActiveTab('BALANCES')}
          className={`pb-2.5 transition-colors cursor-pointer flex items-center gap-1.5 ${
            activeTab === 'BALANCES'
              ? 'text-blue-600 border-b-2 border-blue-600'
              : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <Layers className="w-3.5 h-3.5" /> Employee Balance Summary
        </button>
        <button
          onClick={() => setActiveTab('UTILIZATION')}
          className={`pb-2.5 transition-colors cursor-pointer flex items-center gap-1.5 ${
            activeTab === 'UTILIZATION'
              ? 'text-blue-600 border-b-2 border-blue-600'
              : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <BarChart3 className="w-3.5 h-3.5" /> Department Utilization
        </button>
        <button
          onClick={() => setActiveTab('HALF_DAY')}
          className="pb-2.5 transition-colors cursor-pointer flex items-center gap-1.5 text-slate-500 hover:text-slate-800 whitespace-nowrap"
        >
          <Calendar className="w-3.5 h-3.5" /> Half-Day Leave Report
        </button>
        <button
          onClick={() => setActiveTab('CONSECUTIVE')}
          className="pb-2.5 transition-colors cursor-pointer flex items-center gap-1.5 text-slate-500 hover:text-slate-800 whitespace-nowrap"
        >
          <Layers className="w-3.5 h-3.5" /> Consecutive Leave Report
        </button>
        <button
          onClick={() => setActiveTab('CALENDAR')}
          className="pb-2.5 transition-colors cursor-pointer flex items-center gap-1.5 text-slate-500 hover:text-slate-800 whitespace-nowrap"
        >
          <Calendar className="w-3.5 h-3.5" /> Leave Calendar
        </button>
      </div>

      {/* Tab 1: Ledger Table */}
      {activeTab === 'LEDGER' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
            <span className="font-bold text-xs text-slate-800">Complete Immutable Audit Ledger</span>
            <span className="text-[11px] text-slate-400">{ledger.length} transactions logged</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-600">
              <thead className="bg-slate-50 text-slate-500 border-b border-slate-200 font-semibold uppercase text-[10px]">
                <tr>
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Employee</th>
                  <th className="px-4 py-3">Leave Type</th>
                  <th className="px-4 py-3">Transaction</th>
                  <th className="px-3 py-3 text-center">Qty</th>
                  <th className="px-3 py-3 text-center">Before</th>
                  <th className="px-3 py-3 text-center font-bold text-slate-900">After</th>
                  <th className="px-4 py-3">Reference / Remarks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                      Loading ledger records...
                    </td>
                  </tr>
                ) : ledger.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                      No ledger transactions found.
                    </td>
                  </tr>
                ) : (
                  ledger.map((t) => {
                    const isCredit = Number(t.quantity) > 0;
                    return (
                      <tr key={t.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="px-4 py-3 text-slate-400 font-mono text-[11px]">
                          {new Date(t.transactionDate).toLocaleString()}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900">{t.employeeName}</div>
                          <div className="text-[11px] text-slate-400 font-mono">{t.employeeCode}</div>
                        </td>
                        <td className="px-4 py-3 font-medium text-slate-800">{t.leaveTypeName}</td>
                        <td className="px-4 py-3">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              t.transactionType === 'ACCRUAL'
                                ? 'bg-emerald-100 text-emerald-800'
                                : t.transactionType === 'LEAVE_USED'
                                ? 'bg-rose-100 text-rose-800'
                                : t.transactionType === 'OPENING'
                                ? 'bg-blue-100 text-blue-800'
                                : t.transactionType === 'REVERSAL'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {formatStatusLabel(t.transactionType)}
                          </span>
                        </td>
                        <td className="px-3 py-3 text-center font-bold text-sm">
                          <span className={isCredit ? 'text-emerald-700' : 'text-rose-700'}>
                            {isCredit ? `+${t.quantity}` : t.quantity}
                          </span>
                        </td>
                        <td className="px-3 py-3 text-center text-slate-400">{t.balanceBefore ?? '—'}</td>
                        <td className="px-3 py-3 text-center font-bold text-slate-900 text-sm">
                          {t.balanceAfter ?? '—'}
                        </td>
                        <td className="px-4 py-3 text-slate-600 max-w-xs truncate" title={t.remarks || ''}>
                          {t.remarks || (t.referenceType ? formatStatusLabel(t.referenceType) : '—')}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 2: Balances Summary */}
      {activeTab === 'BALANCES' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <table className="w-full text-left text-xs text-slate-600">
            <thead className="bg-slate-50 text-slate-500 border-b border-slate-200 font-semibold uppercase text-[10px]">
              <tr>
                <th className="px-4 py-3">Employee</th>
                <th className="px-4 py-3">Leave Type</th>
                <th className="px-3 py-3 text-center">Opening</th>
                <th className="px-3 py-3 text-center">Accrued</th>
                <th className="px-3 py-3 text-center text-rose-600">Consumed</th>
                <th className="px-4 py-3 text-center font-bold text-slate-900">Available Balance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {balances.map((b) => (
                <tr key={b.id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="px-4 py-3 font-semibold text-slate-900">{b.employeeName}</td>
                  <td className="px-4 py-3">{b.leaveTypeName}</td>
                  <td className="px-3 py-3 text-center text-slate-500">{b.openingBalance}</td>
                  <td className="px-3 py-3 text-center text-emerald-700 font-semibold">+{b.accrued}</td>
                  <td className="px-3 py-3 text-center text-rose-700 font-semibold">-{b.consumed}</td>
                  <td className="px-4 py-3 text-center font-bold text-slate-900 text-sm">{b.closingBalance} d</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Tab 3: Department Utilization */}
      {activeTab === 'UTILIZATION' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <table className="w-full text-left text-xs text-slate-600">
            <thead className="bg-slate-50 text-slate-500 border-b border-slate-200 font-semibold uppercase text-[10px]">
              <tr>
                <th className="px-4 py-3">Department</th>
                <th className="px-4 py-3">Leave Type</th>
                <th className="px-3 py-3 text-center">Total Entitled</th>
                <th className="px-3 py-3 text-center">Total Accrued</th>
                <th className="px-3 py-3 text-center text-rose-600">Total Consumed</th>
                <th className="px-3 py-3 text-center">Total Encashed</th>
                <th className="px-4 py-3 text-center font-bold text-slate-900">Remaining Balance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {utilization.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                    No departmental data available.
                  </td>
                </tr>
              ) : (
                utilization.map((u, i) => (
                  <tr key={i} className="hover:bg-slate-50/80 transition-colors">
                    <td className="px-4 py-3 font-semibold text-slate-900">{u.departmentName || 'General Staff'}</td>
                    <td className="px-4 py-3">{u.leaveTypeName}</td>
                    <td className="px-3 py-3 text-center text-slate-500">{u.totalEntitled || 0}</td>
                    <td className="px-3 py-3 text-center text-emerald-700 font-semibold">+{u.totalAccrued || 0}</td>
                    <td className="px-3 py-3 text-center text-rose-700 font-semibold">-{u.totalConsumed || 0}</td>
                    <td className="px-3 py-3 text-center text-slate-500">{u.totalEncashed || 0}</td>
                    <td className="px-4 py-3 text-center font-bold text-slate-900 text-sm">{u.totalClosing || 0} d</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
