import React, { useState } from 'react';
import {
  Settings,
  Plus,
  Search,
  CheckCircle2,
  Tag,
  DollarSign,
  Shield,
  Layers,
  ArrowRight,
} from 'lucide-react';
import { BenefitCategory } from '../../types/benefit';

interface BenefitSettingsViewProps {
  categories: BenefitCategory[];
  loading: boolean;
  onRefresh: () => void;
}

export const BenefitSettingsView: React.FC<BenefitSettingsViewProps> = ({
  categories,
  loading,
  onRefresh,
}) => {
  const [searchTerm, setSearchTerm] = useState('');

  const filtered = categories.filter((c) => {
    return (
      c.categoryName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.categoryCode.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.salaryComponentCode?.toLowerCase().includes(searchTerm.toLowerCase())
    );
  });

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-4">
        <div>
          <h3 className="font-bold text-sm text-slate-800">
            Benefit Categories & Global Configuration
          </h3>
          <p className="text-xs text-slate-500">
            Master taxonomy of 11 CPI benefit areas, tax treatment rules, and payroll salary component links
          </p>
        </div>
      </div>

      {/* Control Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between">
        <div className="relative flex-1 w-full max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search by category name, code, or salary component..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-4 py-2 border border-slate-200 rounded-lg text-xs focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
          />
        </div>
        <span className="text-xs text-slate-500 font-medium">
          {categories.length} Authoritative Categories Configured
        </span>
      </div>

      {/* Categories Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-2xs uppercase tracking-wider font-semibold">
                <th className="py-3 px-4">Order</th>
                <th className="py-3 px-4">Category Name & Code</th>
                <th className="py-3 px-4">Tax Treatment</th>
                <th className="py-3 px-4">Payroll Integration Type</th>
                <th className="py-3 px-4">Linked Salary Component</th>
                <th className="py-3 px-4 text-center">Active Policies</th>
                <th className="py-3 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((cat) => (
                <tr key={cat.id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="py-3 px-4 font-mono font-bold text-slate-400">
                    #{cat.displayOrder}
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-bold text-slate-800">{cat.categoryName}</div>
                    <div className="text-2xs font-mono text-indigo-600">{cat.categoryCode}</div>
                  </td>
                  <td className="py-3 px-4">
                    <span
                      className={`inline-block px-2 py-0.5 rounded text-2xs font-semibold ${
                        cat.taxTreatment === 'EXEMPT'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : cat.taxTreatment === 'PARTIALLY_TAXABLE'
                          ? 'bg-blue-50 text-blue-700 border border-blue-200'
                          : 'bg-amber-50 text-amber-700 border border-amber-200'
                      }`}
                    >
                      {cat.taxTreatment}
                    </span>
                  </td>
                  <td className="py-3 px-4 font-medium text-slate-700">
                    <span className="bg-slate-100 px-2 py-0.5 rounded text-2xs text-slate-800 font-mono">
                      {cat.payrollIntegrationType}
                    </span>
                  </td>
                  <td className="py-3 px-4">
                    <span className="font-mono text-2xs font-semibold text-purple-700 bg-purple-50 px-2 py-0.5 rounded">
                      {cat.salaryComponentCode || 'None'}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-center font-bold text-slate-800">
                    {cat.policyCount || 1}
                  </td>
                  <td className="py-3 px-4">
                    <span className="inline-flex items-center gap-1 text-2xs text-emerald-600 font-semibold">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Active
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
