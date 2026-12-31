import React, { useState } from 'react';
import {
  HeartHandshake,
  GraduationCap,
  Sparkles,
  Utensils,
  Bus,
  Plus,
  ShieldAlert,
  Search,
  CheckCircle2,
  DollarSign,
  Users,
} from 'lucide-react';
import { BenefitClaim } from '../../types/benefit';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

const WELFARE_POLICIES = [
  {
    id: 'welf-1',
    name: 'Children Education Assistance',
    category: 'Education Aid',
    icon: GraduationCap,
    color: 'text-blue-600 bg-blue-50 border-blue-200',
    description: 'Annual scholarship assistance for school and college fees of permanent employee children.',
    grantAmount: 'Up to Rs. 40,000 / child / yr',
    eligibility: 'Permanent employees with > 1 year service; max 2 children.',
  },
  {
    id: 'welf-2',
    name: 'Marriage Assistance Grant',
    category: 'Family Welfare',
    icon: Sparkles,
    color: 'text-rose-600 bg-rose-50 border-rose-200',
    description: 'One-time celebratory grant upon the marriage of an employee or an employee\'s daughter.',
    grantAmount: 'Rs. 50,000 (One-Time)',
    eligibility: 'All confirmed staff with valid Nikahnama registration.',
  },
  {
    id: 'welf-3',
    name: 'Emergency Death Relief & Funeral Aid',
    category: 'Bereavement Aid',
    icon: ShieldAlert,
    color: 'text-purple-600 bg-purple-50 border-purple-200',
    description: 'Immediate non-repayable cash disbursal to the family upon death of an active worker or primary dependant.',
    grantAmount: 'Rs. 100,000 (Immediate Cash)',
    eligibility: 'All active workers regardless of service duration; paid within 24 hours.',
  },
  {
    id: 'welf-4',
    name: 'Subsidized Canteen & Meals',
    category: 'Daily Subsidy',
    icon: Utensils,
    color: 'text-amber-600 bg-amber-50 border-amber-200',
    description: 'Hot, hygienic balanced meal prepared daily at plant cafeteria. Worker pays nominal token.',
    grantAmount: 'Company Subsidizes 75% (Rs. 150/meal)',
    eligibility: 'All shifts: Moulding, Assembly, Warehouse and Admin staff.',
  },
  {
    id: 'welf-5',
    name: 'Free Plant Van Transport (Pick & Drop)',
    category: 'Conveyance',
    icon: Bus,
    color: 'text-emerald-600 bg-emerald-50 border-emerald-200',
    description: 'Dedicated fleet of shuttle vans running fixed routes across Lahore, Kasur, and surrounding corridors.',
    grantAmount: '100% Free Company Provided',
    eligibility: 'All plant non-management and shift workers.',
  },
];

interface OtherBenefitsViewProps {
  claims: BenefitClaim[];
  loading: boolean;
  onApplyWelfareGrant: () => void;
}

export const OtherBenefitsView: React.FC<OtherBenefitsViewProps> = ({
  claims,
  loading,
  onApplyWelfareGrant,
}) => {
  const [searchTerm, setSearchTerm] = useState('');

  const welfareClaims = claims.filter((c) => c.categoryCode === 'WELFARE_OTHER');
  const totalDisbursed = welfareClaims.reduce((acc, c) => acc + (c.approvedAmount || 0), 0);

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-rose-950 to-indigo-950 text-white p-6 rounded-2xl shadow-md flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-2xs font-semibold bg-rose-500/30 text-rose-200 border border-rose-400/30">
            <HeartHandshake className="w-3.5 h-3.5" />
            <span>CPI Employee Care & Social Protection</span>
          </div>
          <h2 className="text-xl font-bold tracking-tight">
            Employee Welfare Grants, Education & Subsidies
          </h2>
          <p className="text-xs text-rose-200 leading-relaxed">
            The organization maintains a dedicated Worker Welfare Fund providing education scholarships, marriage grants, immediate bereavement assistance, subsidized hot lunches, and safe commuting shuttles.
          </p>
        </div>

        <button
          onClick={onApplyWelfareGrant}
          className="px-4 py-2.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold rounded-xl shadow-sm transition-all flex items-center gap-2 whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>Apply for Welfare Grant</span>
        </button>
      </div>

      {/* Welfare Policy Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {WELFARE_POLICIES.map((policy) => {
          const Icon = policy.icon;
          return (
            <div
              key={policy.id}
              className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between space-y-4 hover:border-rose-300 transition-colors"
            >
              <div>
                <div className="flex items-start justify-between">
                  <div className={`w-10 h-10 rounded-lg flex items-center justify-center border ${policy.color}`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <span className="px-2 py-0.5 rounded text-2xs font-semibold bg-slate-100 text-slate-700">
                    {formatStatusLabel(policy.category)}
                  </span>
                </div>
                <h4 className="font-bold text-sm text-slate-800 mt-3">{policy.name}</h4>
                <p className="text-xs text-slate-600 mt-1">{policy.description}</p>
              </div>

              <div className="bg-slate-50 p-3 rounded-lg border border-slate-100 space-y-1.5 text-xs">
                <div className="flex justify-between text-slate-700">
                  <span className="text-2xs text-slate-500">Grant / Benefit:</span>
                  <span className="font-bold text-rose-700">{policy.grantAmount}</span>
                </div>
                <div className="text-2xs text-slate-500">
                  <span className="font-medium text-slate-700">Eligibility:</span> {policy.eligibility}
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-2xs">
                <span className="text-slate-400">Non-taxable Welfare Benefit</span>
                <span className="text-emerald-600 font-semibold">Active Fund</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Recent Welfare Grants Disbursed */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h4 className="font-bold text-sm text-slate-800">Recent Welfare Aid Applications & Grants</h4>
            <p className="text-xs text-slate-500">Claims processed through the CPI Worker Welfare committee</p>
          </div>
          <span className="text-xs font-bold text-emerald-600">
            Total Disbursed: Rs. {totalDisbursed.toLocaleString()}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-2xs uppercase tracking-wider font-semibold">
                <th className="py-2.5 px-3">Reference #</th>
                <th className="py-2.5 px-3">Employee</th>
                <th className="py-2.5 px-3">Purpose / Reason</th>
                <th className="py-2.5 px-3 text-right">Requested</th>
                <th className="py-2.5 px-3 text-right">Disbursed</th>
                <th className="py-2.5 px-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {welfareClaims.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-slate-400">
                    No welfare aid claims submitted yet.
                  </td>
                </tr>
              ) : (
                welfareClaims.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/80">
                    <td className="py-2.5 px-3 font-mono font-semibold text-slate-800">{c.claimReference}</td>
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-slate-800">{c.employeeName}</div>
                      <div className="text-2xs text-slate-500">{c.employeeCode}</div>
                    </td>
                    <td className="py-2.5 px-3 text-slate-700">{c.diagnosisOrReason || 'Welfare Aid'}</td>
                    <td className="py-2.5 px-3 text-right font-medium text-slate-700">
                      Rs. {c.claimedAmount.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-3 text-right font-bold text-emerald-600">
                      Rs. {(c.approvedAmount || 0).toLocaleString()}
                    </td>
                    <td className="py-2.5 px-3">
                      <span className="inline-block px-2 py-0.5 rounded-full text-2xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        {formatStatusLabel(c.status)}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
