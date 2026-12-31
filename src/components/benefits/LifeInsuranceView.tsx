import React, { useState } from 'react';
import {
  ShieldAlert,
  Users,
  Search,
  Plus,
  Heart,
  Percent,
  CheckCircle2,
  AlertTriangle,
  FileText,
  UserCheck,
} from 'lucide-react';
import { InsuranceNominee } from '../../types/benefit';

interface LifeInsuranceViewProps {
  nominees: InsuranceNominee[];
  loading: boolean;
  onOpenNomineeModal: () => void;
}

export const LifeInsuranceView: React.FC<LifeInsuranceViewProps> = ({
  nominees,
  loading,
  onOpenNomineeModal,
}) => {
  const [searchTerm, setSearchTerm] = useState('');

  const filtered = nominees.filter((n) => {
    return (
      n.employeeName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      n.employeeCode?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      n.nomineeName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      n.nomineeCnic?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      n.relationship?.toLowerCase().includes(searchTerm.toLowerCase())
    );
  });

  // Group nominees by employee
  const employeeNomineeMap: Record<string, InsuranceNominee[]> = {};
  for (const n of nominees) {
    const key = n.employeeId;
    if (!employeeNomineeMap[key]) {
      employeeNomineeMap[key] = [];
    }
    employeeNomineeMap[key].push(n);
  }

  const totalNominated = Object.keys(employeeNomineeMap).length;

  return (
    <div className="space-y-6">
      {/* Top Banner & Info */}
      <div className="bg-gradient-to-r from-slate-900 to-indigo-950 text-white p-6 rounded-2xl shadow-md flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-2xs font-semibold bg-indigo-500/30 text-indigo-200 border border-indigo-400/30">
            <ShieldAlert className="w-3.5 h-3.5 text-indigo-300" />
            <span>Statutory Group Term Life Coverage (Standing Orders Act 1968)</span>
          </div>
          <h2 className="text-xl font-bold tracking-tight">
            Group Life Insurance & Nominee Management
          </h2>
          <p className="text-xs text-slate-300 leading-relaxed">
            All permanent CPI employees are protected with 36× monthly wages or minimum Rs. 2,000,000 sum assured for death in service or permanent disability. Valid nominee allocations (100% total share) with CNIC validation are required by the legal department.
          </p>
        </div>

        <button
          onClick={onOpenNomineeModal}
          className="px-4 py-2.5 bg-indigo-500 hover:bg-indigo-600 text-white text-xs font-semibold rounded-xl shadow-sm transition-all flex items-center gap-2 whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>Add / Update Nominee</span>
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Employees with Registered Nominees</p>
          <p className="text-2xl font-bold text-slate-800 mt-1">{totalNominated}</p>
          <p className="text-2xs text-slate-400 mt-0.5">Compliant beneficiary records</p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Total Nominee Designations</p>
          <p className="text-2xl font-bold text-indigo-600 mt-1">{nominees.length}</p>
          <p className="text-2xs text-slate-400 mt-0.5">Beneficiaries registered</p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Statutory Compliance Status</p>
          <p className="text-2xl font-bold text-emerald-600 mt-1">100% Insured</p>
          <p className="text-2xs text-slate-400 mt-0.5">EFU Life Insurance Scheme</p>
        </div>
      </div>

      {/* Search and Table */}
      <div className="space-y-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between">
          <div className="relative flex-1 w-full max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search by employee, nominee, CNIC, relationship..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-4 py-2 border border-slate-200 rounded-lg text-xs focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
            />
          </div>
          <span className="text-xs text-slate-500 font-medium">
            Showing {filtered.length} of {nominees.length} designations
          </span>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-2xs uppercase tracking-wider font-semibold">
                  <th className="py-3 px-4">Employee</th>
                  <th className="py-3 px-4">Nominee Full Name</th>
                  <th className="py-3 px-4">Relationship</th>
                  <th className="py-3 px-4">CNIC / ID</th>
                  <th className="py-3 px-4 text-center">Share Percentage</th>
                  <th className="py-3 px-4">Contact & Address</th>
                  <th className="py-3 px-4">Minor / Guardian</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-400">
                      No nominee records match criteria.
                    </td>
                  </tr>
                ) : (
                  filtered.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-800">{item.employeeName}</div>
                        <div className="text-2xs text-slate-500">{item.employeeCode}</div>
                      </td>
                      <td className="py-3 px-4 font-bold text-slate-800">
                        {item.nomineeName}
                      </td>
                      <td className="py-3 px-4">
                        <span className="inline-block px-2 py-0.5 rounded text-2xs font-semibold bg-indigo-50 text-indigo-700">
                          {item.relationship}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-700 font-medium">
                        {item.nomineeCnic || '—'}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-2xs font-bold border ${
                            item.sharePercentage === 100
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-blue-50 text-blue-700 border-blue-200'
                          }`}
                        >
                          <Percent className="w-3 h-3" />
                          {item.sharePercentage}% Share
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-slate-700">{item.contactNumber || '—'}</div>
                        {item.address && (
                          <div className="text-2xs text-slate-400 line-clamp-1">{item.address}</div>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        {item.isMinor ? (
                          <div className="space-y-0.5">
                            <span className="inline-block px-2 py-0.5 rounded text-2xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                              Minor
                            </span>
                            <div className="text-2xs text-slate-500">
                              Guardian: {item.guardianName || 'Unassigned'}
                            </div>
                          </div>
                        ) : (
                          <span className="text-2xs text-slate-400">Adult</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
