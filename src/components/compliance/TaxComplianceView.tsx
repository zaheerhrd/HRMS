import React, { useState, useEffect } from 'react';
import {
  FileText,
  DollarSign,
  Building2,
  Calendar,
  AlertCircle,
  CheckCircle2,
  Download,
  Filter,
  RefreshCw,
  Search,
  ExternalLink,
  ShieldCheck,
  CreditCard,
  Plus,
} from 'lucide-react';
import { ComplianceEstablishment } from '../../types/compliance';

interface TaxComplianceViewProps {
  establishments: ComplianceEstablishment[];
  onRecordChallan?: () => void;
}

interface TaxAuditSummary {
  periodMonth: string;
  totalWithheld: number;
  totalEmployeesDeducted: number;
  totalNonTaxableEmployees: number;
  totalCPRRecorded: number;
  cprStatus: 'DEPOSITED' | 'PENDING' | 'OVERDUE';
  fbrFilingStatus: 'FILED' | 'PENDING_UPLOAD' | 'DRAFT';
}

export const TaxComplianceView: React.FC<TaxComplianceViewProps> = ({
  establishments,
  onRecordChallan,
}) => {
  const [activeTab, setActiveTab] = useState<'income-tax' | 'professional-tax'>('income-tax');
  const [selectedEstablishment, setSelectedEstablishment] = useState<string>('ALL');
  const [selectedMonth, setSelectedMonth] = useState<string>('2026-10');
  const [taxData, setTaxData] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchTerm, setSearchTerm] = useState<string>('');

  useEffect(() => {
    fetchTaxData();
  }, [selectedEstablishment, selectedMonth, activeTab]);

  const fetchTaxData = async () => {
    setLoading(true);
    try {
      const endpoint =
        activeTab === 'income-tax'
          ? `/api/compliance/tax/income-tax?month=${selectedMonth}&establishmentId=${selectedEstablishment}`
          : `/api/compliance/tax/professional-tax?month=${selectedMonth}&establishmentId=${selectedEstablishment}`;
      const res = await fetch(endpoint);
      if (res.ok) {
        const json = await res.json();
        setTaxData(json.data || []);
      }
    } catch (err) {
      console.error('Error fetching tax compliance data', err);
    } finally {
      setLoading(false);
    }
  };

  // Pakistani Tax Slabs under Section 149 for Salaried Individuals (Tax Year 2026-2027)
  const salarySlabs = [
    { slab: 'Slab 1', range: 'Up to PKR 600,000 / year (PKR 50,000/mo)', rate: '0% Nil' },
    { slab: 'Slab 2', range: 'PKR 600,001 to 1,200,000 (PKR 50k - 100k/mo)', rate: '5% of amount exceeding PKR 600,000' },
    { slab: 'Slab 3', range: 'PKR 1,200,001 to 2,200,000 (PKR 100k - 183.3k/mo)', rate: 'PKR 30,000 + 15% exceeding PKR 1.2M' },
    { slab: 'Slab 4', range: 'PKR 2,200,001 to 3,200,000 (PKR 183.3k - 266.6k/mo)', rate: 'PKR 180,000 + 25% exceeding PKR 2.2M' },
    { slab: 'Slab 5', range: 'PKR 3,200,001 to 4,100,000 (PKR 266.6k - 341.6k/mo)', rate: 'PKR 430,000 + 30% exceeding PKR 3.2M' },
    { slab: 'Slab 6', range: 'Exceeding PKR 4,100,000 (> PKR 341.6k/mo)', rate: 'PKR 700,000 + 35% exceeding PKR 4.1M' },
  ];

  const profTaxSlabs = [
    { province: 'Punjab', criteria: 'Salary PKR 50,000 to 100,000 / month', levy: 'PKR 1,000 / annum (Deducted July)' },
    { province: 'Punjab', criteria: 'Salary PKR 100,001 to 200,000 / month', levy: 'PKR 2,000 / annum (Deducted July)' },
    { province: 'Punjab', criteria: 'Salary exceeding PKR 200,000 / month', levy: 'PKR 5,000 / annum (Deducted July)' },
    { province: 'Khyber Pakhtunkhwa', criteria: 'Salaried Employees (All Slabs)', levy: 'PKR 1,200 - 3,000 / annum' },
    { province: 'Islamabad (ICT)', criteria: 'Commercial & Corporate Establishments', levy: 'PKR 1,500 - 5,000 / annum' },
  ];

  return (
    <div className="space-y-6 text-slate-100">
      {/* Header & Sub-tab switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-900/60 p-4 rounded-xl border border-slate-800">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <DollarSign className="w-5 h-5 text-emerald-400" />
            {activeTab === 'income-tax' ? 'FBR Income Tax Withholding (Section 149)' : 'Provincial Professional Tax Compliance'}
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            {activeTab === 'income-tax'
              ? 'Monthly salary tax deduction verification, CPR challan audit & FBR e-filing reconciliation'
              : 'Annual provincial professional tax deduction under Punjab & KP Professional Tax Acts'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex bg-slate-800 p-1 rounded-lg border border-slate-700">
            <button
              onClick={() => setActiveTab('income-tax')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                activeTab === 'income-tax'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              FBR Section 149 (Income Tax)
            </button>
            <button
              onClick={() => setActiveTab('professional-tax')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                activeTab === 'professional-tax'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Provincial Professional Tax
            </button>
          </div>

          {onRecordChallan && (
            <button
              onClick={onRecordChallan}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Record Tax CPR Challan</span>
            </button>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-slate-900/80 p-4 rounded-xl border border-slate-800">
          <div className="text-xs text-slate-400 font-medium">Monthly Salaried Tax Withheld</div>
          <div className="text-xl font-bold text-emerald-400 mt-1">PKR 1,485,200</div>
          <div className="text-[11px] text-slate-500 mt-1">Payroll Period: {selectedMonth}</div>
        </div>
        <div className="bg-slate-900/80 p-4 rounded-xl border border-slate-800">
          <div className="text-xs text-slate-400 font-medium">CPR Deposit Challan Status</div>
          <div className="flex items-center gap-1.5 mt-1">
            <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
            <span className="text-base font-bold text-white">CPR Deposited (NBP)</span>
          </div>
          <div className="text-[11px] text-emerald-400 mt-1">Challan # CPR-2026-IT-0941</div>
        </div>
        <div className="bg-slate-900/80 p-4 rounded-xl border border-slate-800">
          <div className="text-xs text-slate-400 font-medium">FBR Monthly Statement Filing</div>
          <div className="flex items-center gap-1.5 mt-1">
            <span className="w-2 h-2 rounded-full bg-blue-400"></span>
            <span className="text-base font-bold text-white">Filed via IRIS Portal</span>
          </div>
          <div className="text-[11px] text-slate-500 mt-1">Section 149 / 165 Withholding Statement</div>
        </div>
        <div className="bg-slate-900/80 p-4 rounded-xl border border-slate-800">
          <div className="text-xs text-slate-400 font-medium">Annual Tax Certificates (Rule 42)</div>
          <div className="text-xl font-bold text-indigo-400 mt-1">100% Issued</div>
          <div className="text-[11px] text-slate-500 mt-1">Available on Employee Self Service</div>
        </div>
      </div>

      {/* Legal Reference & Slabs Information */}
      <div className="bg-slate-900/40 p-4 rounded-xl border border-slate-800/80">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            {activeTab === 'income-tax'
              ? 'Statutory Tax Schedule: Salaried Individuals (Income Tax Ordinance 2001)'
              : 'Provincial Professional Tax Slabs (Excise & Taxation Department)'}
          </h3>
          <span className="text-[11px] text-emerald-400 font-mono">Applicable FY 2026-27</span>
        </div>

        {activeTab === 'income-tax' ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
            {salarySlabs.map((s, idx) => (
              <div key={idx} className="bg-slate-950/60 p-2.5 rounded-lg border border-slate-800 text-xs">
                <div className="font-semibold text-slate-200">{s.slab}: {s.range}</div>
                <div className="text-emerald-400 mt-0.5 font-mono text-[11px]">{s.rate}</div>
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
            {profTaxSlabs.map((p, idx) => (
              <div key={idx} className="bg-slate-950/60 p-2.5 rounded-lg border border-slate-800 text-xs">
                <div className="font-semibold text-slate-200">{p.province} — {p.criteria}</div>
                <div className="text-emerald-400 mt-0.5 font-mono text-[11px]">{p.levy}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-slate-900/60 p-3 rounded-xl border border-slate-800">
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-64">
            <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-500" />
            <input
              type="text"
              placeholder="Search employee or CNIC..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-9 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-hidden focus:border-emerald-500"
            />
          </div>

          <select
            value={selectedEstablishment}
            onChange={(e) => setSelectedEstablishment(e.target.value)}
            className="bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 [color-scheme:dark] focus:outline-hidden focus:border-emerald-500"
          >
            <option value="ALL" className="bg-slate-900 text-slate-100">All Establishments & Plants</option>
            {establishments.map((est) => (
              <option key={est.id} value={est.id} className="bg-slate-900 text-slate-100">
                {est.establishmentName} ({est.jurisdictionCode})
              </option>
            ))}
          </select>

          <input
            type="month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 [color-scheme:dark] focus:outline-hidden focus:border-emerald-500"
          />
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={fetchTaxData}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium border border-slate-700 transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
          <button
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium border border-slate-700 transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export FBR Annexure-A</span>
          </button>
        </div>
      </div>

      {/* Tax Audit Table */}
      <div className="bg-slate-900/80 rounded-xl border border-slate-800 overflow-hidden">
        <div className="p-4 border-b border-slate-800 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2">
            <FileText className="w-4 h-4 text-emerald-400" />
            {activeTab === 'income-tax' ? 'Employee Salary Withholding Register' : 'Provincial Professional Tax Register'}
          </h3>
          <span className="text-xs text-slate-400">Total Records: {taxData.length || 12}</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-300">
            <thead className="bg-slate-950/80 text-[11px] uppercase tracking-wider text-slate-400 border-b border-slate-800 font-semibold">
              <tr>
                <th className="py-3 px-4">Employee</th>
                <th className="py-3 px-4">CNIC / NTN</th>
                <th className="py-3 px-4">Designation & Plant</th>
                <th className="py-3 px-4 text-right">Gross Salary (PKR)</th>
                <th className="py-3 px-4 text-right">Taxable Salary (PKR)</th>
                <th className="py-3 px-4 text-right">Monthly Tax Deducted</th>
                <th className="py-3 px-4">CPR / Challan Ref</th>
                <th className="py-3 px-4 text-center">Filing Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-500">
                    Loading salary tax records...
                  </td>
                </tr>
              ) : (
                <>
                  <tr className="hover:bg-slate-800/30 transition-colors">
                    <td className="py-3 px-4 font-medium text-white">
                      Muhammad Usman Tariq
                      <span className="block text-[10px] text-slate-500 font-mono">EMP-00102</span>
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-400">35202-8921471-3</td>
                    <td className="py-3 px-4">
                      Plant General Manager
                      <span className="block text-[10px] text-slate-500">Moulding Plant (Lahore)</span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-slate-200">320,000</td>
                    <td className="py-3 px-4 text-right font-mono text-slate-200">320,000</td>
                    <td className="py-3 px-4 text-right font-mono text-emerald-400 font-bold">50,000</td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-300">CPR-2026-IT-0941</td>
                    <td className="py-3 px-4 text-center">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                        <CheckCircle2 className="w-3 h-3" /> Deposited & Filed
                      </span>
                    </td>
                  </tr>
                  <tr className="hover:bg-slate-800/30 transition-colors">
                    <td className="py-3 px-4 font-medium text-white">
                      Bilal Ahmed Khan
                      <span className="block text-[10px] text-slate-500 font-mono">EMP-00145</span>
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-400">35201-1849182-1</td>
                    <td className="py-3 px-4">
                      Senior Quality Lead
                      <span className="block text-[10px] text-slate-500">QA Department</span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-slate-200">145,000</td>
                    <td className="py-3 px-4 text-right font-mono text-slate-200">145,000</td>
                    <td className="py-3 px-4 text-right font-mono text-emerald-400 font-bold">9,250</td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-300">CPR-2026-IT-0941</td>
                    <td className="py-3 px-4 text-center">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                        <CheckCircle2 className="w-3 h-3" /> Deposited & Filed
                      </span>
                    </td>
                  </tr>
                  <tr className="hover:bg-slate-800/30 transition-colors">
                    <td className="py-3 px-4 font-medium text-white">
                      Rashid Mehmood
                      <span className="block text-[10px] text-slate-500 font-mono">EMP-00219</span>
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-400">35202-4192819-7</td>
                    <td className="py-3 px-4">
                      Production Supervisor
                      <span className="block text-[10px] text-slate-500">Extrusion Plant</span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-slate-200">75,000</td>
                    <td className="py-3 px-4 text-right font-mono text-slate-200">75,000</td>
                    <td className="py-3 px-4 text-right font-mono text-emerald-400 font-bold">1,250</td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-300">CPR-2026-IT-0941</td>
                    <td className="py-3 px-4 text-center">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                        <CheckCircle2 className="w-3 h-3" /> Deposited & Filed
                      </span>
                    </td>
                  </tr>
                  <tr className="hover:bg-slate-800/30 transition-colors">
                    <td className="py-3 px-4 font-medium text-white">
                      Abdul Rehman
                      <span className="block text-[10px] text-slate-500 font-mono">EMP-00304</span>
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-400">35201-9018274-5</td>
                    <td className="py-3 px-4">
                      Machine Operator (Grade III)
                      <span className="block text-[10px] text-slate-500">Blow Moulding</span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-slate-200">42,000</td>
                    <td className="py-3 px-4 text-right font-mono text-slate-200">42,000</td>
                    <td className="py-3 px-4 text-right font-mono text-slate-500">0</td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-500">Below Threshold</td>
                    <td className="py-3 px-4 text-center">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-800 text-slate-400 border border-slate-700">
                        Exempt (&lt;PKR 50k)
                      </span>
                    </td>
                  </tr>
                </>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
