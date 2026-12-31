import React, { useState } from 'react';
import {
  Sparkles,
  Search,
  Calendar,
  Users,
  DollarSign,
  CheckCircle2,
  Clock,
  Layers,
  ArrowRight,
  Gift,
} from 'lucide-react';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

interface BonusRecord {
  id: string;
  bonusCode: string;
  bonusName: string;
  bonusType: 'ANNUAL' | 'EID_FITR' | 'EID_ADHA' | 'PERFORMANCE' | 'PRODUCTION' | string;
  calculationMethod: string;
  targetPayoutMonth: string;
  totalDisbursedAmount?: number;
  eligibleEmployeesCount?: number;
  status: 'DRAFT' | 'APPROVED' | 'POSTED_TO_PAYROLL' | string;
  payrollPeriodId?: string | null;
  createdAt: string;
}

interface BonusManagementViewProps {
  bonuses: BonusRecord[];
  loading: boolean;
  onRefresh: () => void;
}

export const BonusManagementView: React.FC<BonusManagementViewProps> = ({
  bonuses,
  loading,
  onRefresh,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL');

  const filtered = bonuses.filter((b) => {
    const matchesSearch =
      b.bonusName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      b.bonusCode?.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesType = typeFilter === 'ALL' || b.bonusType === typeFilter;
    return matchesSearch && matchesType;
  });

  const totalBonusDisbursed = bonuses.reduce(
    (acc, b) => acc + (b.totalDisbursedAmount || 0),
    0
  );

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="bg-gradient-to-r from-amber-600 via-orange-600 to-rose-600 text-white p-6 rounded-2xl shadow-md flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-2xs font-semibold bg-white/20 text-white border border-white/20">
            <Gift className="w-3.5 h-3.5" />
            <span>CPI Statutory & Discretionary Bonuses</span>
          </div>
          <h2 className="text-xl font-bold tracking-tight">
            Bonus Batches Linked to Payroll & Compensation
          </h2>
          <p className="text-xs text-amber-100 leading-relaxed">
            Manage Eid-ul-Fitr, Eid-ul-Adha, Annual Performance, and Production Target bonuses. Every batch integrates with Payroll Batches as a taxable/statutory earning component without duplicate ledger entries.
          </p>
        </div>

        <div className="bg-white/10 backdrop-blur-xs p-4 rounded-xl border border-white/20 text-right">
          <p className="text-2xs text-amber-200">Total Bonus Allocations</p>
          <p className="text-2xl font-black text-white mt-1">
            Rs. {totalBonusDisbursed.toLocaleString()}
          </p>
          <p className="text-2xs text-white/80 mt-0.5">Across {bonuses.length} Disbursed Batches</p>
        </div>
      </div>

      {/* Control Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
        <div className="relative flex-1 w-full">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search by bonus batch name or code..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-4 py-2 border border-slate-200 rounded-lg text-xs focus:outline-hidden focus:ring-2 focus:ring-amber-500"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="px-3 py-2 border border-slate-200 rounded-lg text-xs bg-white text-slate-700 focus:outline-hidden focus:ring-2 focus:ring-amber-500"
          >
            <option value="ALL">All Bonus Types</option>
            <option value="EID_FITR">Eid-ul-Fitr</option>
            <option value="EID_ADHA">Eid-ul-Adha</option>
            <option value="ANNUAL">Annual Performance</option>
            <option value="PRODUCTION">Production Linked</option>
          </select>
        </div>
      </div>

      {/* Bonus Batch Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filtered.map((bonus) => (
          <div
            key={bonus.id}
            className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between space-y-4 hover:border-amber-300 transition-colors"
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <span className="px-2 py-0.5 rounded text-2xs font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                  {bonus.bonusType}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-2xs font-semibold border ${
                    bonus.status === 'POSTED_TO_PAYROLL'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : bonus.status === 'APPROVED'
                      ? 'bg-blue-50 text-blue-700 border-blue-200'
                      : 'bg-slate-50 text-slate-700 border-slate-200'
                  }`}
                >
                  {formatStatusLabel(bonus.status)}
                </span>
              </div>
              <h4 className="font-bold text-sm text-slate-800 mt-2">{bonus.bonusName}</h4>
              <p className="text-2xs font-mono text-slate-400">{bonus.bonusCode}</p>
            </div>

            <div className="bg-slate-50 p-3 rounded-lg border border-slate-100 space-y-1.5 text-xs">
              <div className="flex justify-between text-slate-600">
                <span className="text-2xs text-slate-500">Target Payout:</span>
                <span className="font-semibold text-slate-800">{bonus.targetPayoutMonth}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span className="text-2xs text-slate-500">Beneficiaries:</span>
                <span className="font-semibold text-slate-800">
                  {bonus.eligibleEmployeesCount || 0} Staff
                </span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span className="text-2xs text-slate-500">Total Disbursed:</span>
                <span className="font-bold text-amber-700">
                  Rs. {(bonus.totalDisbursedAmount || 0).toLocaleString()}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-2xs">
              <span className="text-slate-400">Payroll Integration: Active</span>
              <span className="font-semibold text-indigo-600 flex items-center gap-1">
                <span>Direct Batch Sync</span>
                <ArrowRight className="w-3 h-3" />
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
