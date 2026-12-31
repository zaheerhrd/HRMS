import React, { useState } from 'react';
import {
  FileText,
  Plus,
  Search,
  Filter,
  CheckCircle2,
  AlertCircle,
  Tag,
  DollarSign,
  Percent,
  Calendar,
  Layers,
  Shield,
} from 'lucide-react';
import { BenefitPolicy, BenefitCategoryCode } from '../../types/benefit';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

interface BenefitPoliciesViewProps {
  policies: BenefitPolicy[];
  onOpenNewPolicy: () => void;
  onSelectPolicy?: (policy: BenefitPolicy) => void;
}

export const BenefitPoliciesView: React.FC<BenefitPoliciesViewProps> = ({
  policies,
  onOpenNewPolicy,
  onSelectPolicy,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');

  const filtered = policies.filter((p) => {
    const matchesSearch =
      p.policyName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.policyCode.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.categoryCode.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesCategory = selectedCategory === 'ALL' || p.categoryCode === selectedCategory;
    return matchesSearch && matchesCategory;
  });

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
        <div>
          <h3 className="text-base font-bold text-slate-800">Benefit Policies & Entitlement Catalogue</h3>
          <p className="text-xs text-slate-500">Configurable effective-dated financial, medical, and insurance policies</p>
        </div>
        <button
          onClick={onOpenNewPolicy}
          className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg shadow-sm transition-colors flex items-center gap-1.5"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Create New Policy</span>
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row items-center gap-3">
        <div className="relative flex-1 w-full">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
          <input
            type="text"
            placeholder="Search policies by code, name, or category..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-4 py-2 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
        <select
          value={selectedCategory}
          onChange={(e) => setSelectedCategory(e.target.value)}
          className="w-full sm:w-64 px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
        >
          <option value="ALL">All Benefit Categories</option>
          <option value="MEDICAL">Medical & OPD Reimbursement</option>
          <option value="HEALTH_INSURANCE">Health & Hospitalization Insurance</option>
          <option value="LIFE_INSURANCE">Life Insurance</option>
          <option value="PROVIDENT_FUND">Provident Fund (RPF)</option>
          <option value="GRATUITY">Statutory Gratuity</option>
          <option value="BONUS">Bonus Management</option>
          <option value="INCENTIVE">Incentive Schemes</option>
          <option value="FUEL_ALLOWANCE">Fuel Allowance</option>
          <option value="MOBILE_ALLOWANCE">Mobile Allowance</option>
          <option value="TRAVEL_ALLOWANCE">Travel & Per Diem</option>
          <option value="WELFARE_OTHER">Other Welfare Benefits</option>
        </select>
      </div>

      {/* Policies Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filtered.map((policy) => (
          <div
            key={policy.id}
            onClick={() => onSelectPolicy && onSelectPolicy(policy)}
            className="bg-white rounded-xl border border-slate-200 shadow-xs hover:shadow-md hover:border-indigo-300 transition-all p-5 flex flex-col justify-between cursor-pointer"
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200">
                    {policy.policyCode}
                  </span>
                  <span className="ml-2 text-[10px] uppercase font-semibold text-slate-400">
                    {policy.categoryCode}
                  </span>
                </div>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                    policy.status === 'ACTIVE'
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {formatStatusLabel(policy.status)}
                </span>
              </div>

              <h4 className="text-sm font-bold text-slate-900 mt-2.5 leading-snug">{policy.policyName}</h4>
              <p className="text-xs text-slate-500 mt-1 line-clamp-2">{policy.description || 'No additional description provided.'}</p>

              {/* Attributes */}
              <div className="mt-4 pt-3 border-t border-slate-100 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Calculation Method:</span>
                  <span className="font-semibold text-slate-700">{policy.calculationMethod.replace(/_/g, ' ')}</span>
                </div>

                {policy.calculationMethod === 'FIXED_AMOUNT' && (
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Fixed Entitlement:</span>
                    <span className="font-bold text-slate-900">Rs. {policy.monetaryValue.toLocaleString()}</span>
                  </div>
                )}

                {policy.calculationMethod === 'PERCENTAGE_OF_BASIC' && (
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Rate (% Basic):</span>
                    <span className="font-bold text-indigo-700">{policy.percentage}% matching</span>
                  </div>
                )}

                {policy.annualLimit > 0 && (
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Annual Limit Cap:</span>
                    <span className="font-bold text-slate-800">Rs. {policy.annualLimit.toLocaleString()}/yr</span>
                  </div>
                )}

                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Tax Treatment:</span>
                  <span
                    className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                      policy.taxTreatment === 'EXEMPT'
                        ? 'bg-emerald-50 text-emerald-700'
                        : policy.taxTreatment === 'TAXABLE'
                        ? 'bg-amber-50 text-amber-700'
                        : 'bg-slate-50 text-slate-700'
                    }`}
                  >
                    {policy.taxTreatment}
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Eligible Grades:</span>
                  <span className="font-mono text-[11px] text-slate-700 truncate max-w-[150px]">
                    {policy.eligibleGrades}
                  </span>
                </div>
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400">
              <span className="flex items-center gap-1 font-mono">
                <Calendar className="w-3 h-3" />
                Eff: {policy.effectiveStartDate}
              </span>
              <span className="font-semibold text-indigo-600">
                {policy.enrolledCount || 0} Staff Enrolled
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
