import React, { useState } from 'react';
import {
  ShieldCheck,
  Plus,
  Search,
  Filter,
  Users,
  Building,
  Heart,
  DollarSign,
  AlertCircle,
  FileCheck,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { InsurancePolicy, EmployeeInsuranceEnrolment, InsuranceDependant } from '../../types/benefit';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

interface InsuranceManagementViewProps {
  policies: InsurancePolicy[];
  enrolments: EmployeeInsuranceEnrolment[];
  loading: boolean;
  onOpenNewInsurancePolicy?: () => void;
  onOpenEnrolModal?: () => void;
}

export const InsuranceManagementView: React.FC<InsuranceManagementViewProps> = ({
  policies,
  enrolments,
  loading,
  onOpenNewInsurancePolicy,
  onOpenEnrolModal,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedPolicyId, setSelectedPolicyId] = useState<string>('ALL');
  const [expandedEnrolmentId, setExpandedEnrolmentId] = useState<string | null>(null);

  const filteredEnrolments = enrolments.filter((item) => {
    const matchesSearch =
      item.employeeName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.employeeCode?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.insuranceCardNumber?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.policyName?.toLowerCase().includes(searchTerm.toLowerCase());

    const matchesPolicy =
      selectedPolicyId === 'ALL' || item.insurancePolicyId === selectedPolicyId;

    return matchesSearch && matchesPolicy;
  });

  const totalInsuredStaff = enrolments.length;
  const totalCoveragePool = policies.reduce((acc, p) => acc + (p.totalCoverageAmount || 0), 0);
  const totalAnnualPremium = policies.reduce((acc, p) => acc + ((p.annualPremiumPerEmployee || 0) * (p.enrolledCount || 1)), 0);

  return (
    <div className="space-y-6">
      {/* Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Active Insurance Policies</p>
            <p className="text-2xl font-bold text-slate-800 mt-1">{policies.length}</p>
            <p className="text-2xs text-slate-400 mt-0.5">Health, Hospitalization & Accidental</p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-600">
            <ShieldCheck className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Insured Employees & Families</p>
            <p className="text-2xl font-bold text-emerald-600 mt-1">{totalInsuredStaff}</p>
            <p className="text-2xs text-slate-400 mt-0.5">With active insurance health cards</p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600">
            <Users className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Total Group Coverage Pool</p>
            <p className="text-xl font-bold text-purple-600 mt-1">
              Rs. {totalCoveragePool.toLocaleString()}
            </p>
            <p className="text-2xs text-slate-400 mt-0.5">Underwritten by Insurance Partners</p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-purple-50 border border-purple-200 flex items-center justify-center text-purple-600">
            <DollarSign className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Insurance Policies Register */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-bold text-sm text-slate-800">Master Group Insurance Policies</h3>
            <p className="text-xs text-slate-500">Underwriting contracts and tier limits</p>
          </div>
          {onOpenNewInsurancePolicy && (
            <button
              onClick={onOpenNewInsurancePolicy}
              className="px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Insurance Policy</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {policies.map((p) => (
            <div
              key={p.id}
              className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 hover:border-indigo-300 transition-colors flex flex-col justify-between space-y-3"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <span className="px-2 py-0.5 rounded text-2xs font-semibold bg-indigo-100 text-indigo-700">
                    {p.insuranceType}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded text-2xs font-semibold ${
                      p.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {p.isActive ? 'Active Contract' : 'Inactive'}
                  </span>
                </div>
                <h4 className="font-bold text-sm text-slate-800 mt-2">{p.policyName}</h4>
                <p className="text-xs text-slate-500">{p.insuranceProvider}</p>
                <p className="text-2xs font-mono text-slate-400 mt-0.5">Policy #{p.policyNumber}</p>
              </div>

              <div className="space-y-1.5 pt-2 border-t border-slate-200/80 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span className="text-2xs text-slate-500">Coverage / Employee:</span>
                  <span className="font-semibold text-slate-800">
                    Rs. {(p.coveragePerEmployee || 0).toLocaleString()}
                  </span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span className="text-2xs text-slate-500">Premium / Member:</span>
                  <span className="font-semibold text-indigo-600">
                    Rs. {(p.annualPremiumPerEmployee || 0).toLocaleString()}/yr
                  </span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span className="text-2xs text-slate-500">Company Pays:</span>
                  <span className="font-semibold text-emerald-600">
                    {p.employerContributionPercent}%
                  </span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span className="text-2xs text-slate-500">Enrolled Staff:</span>
                  <span className="font-bold text-slate-800">{p.enrolledCount || 0} Members</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Insured Staff & Health Cards */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <div className="relative flex-1 w-full">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search by insured employee, card number, or policy..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-4 py-2 border border-slate-200 rounded-lg text-xs focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <select
              value={selectedPolicyId}
              onChange={(e) => setSelectedPolicyId(e.target.value)}
              className="px-3 py-2 border border-slate-200 rounded-lg text-xs bg-white text-slate-700 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
            >
              <option value="ALL">All Policies</option>
              {policies.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.policyName}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-2xs uppercase tracking-wider font-semibold">
                  <th className="py-3 px-4">Employee</th>
                  <th className="py-3 px-4">Insurance Card #</th>
                  <th className="py-3 px-4">Policy & Underwriter</th>
                  <th className="py-3 px-4 text-right">Sum Insured</th>
                  <th className="py-3 px-4">Dependants</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredEnrolments.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-400">
                      No insured staff found matching criteria.
                    </td>
                  </tr>
                ) : (
                  filteredEnrolments.map((enr) => {
                    const isExpanded = expandedEnrolmentId === enr.id;
                    return (
                      <React.Fragment key={enr.id}>
                        <tr className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-3 px-4">
                            <div className="font-semibold text-slate-800">{enr.employeeName}</div>
                            <div className="text-2xs text-slate-500">{enr.employeeCode}</div>
                          </td>
                          <td className="py-3 px-4 font-mono font-medium text-slate-800">
                            {enr.insuranceCardNumber || 'Pending Issuance'}
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-medium text-slate-800">{enr.policyName}</div>
                            <div className="text-2xs text-slate-500">{enr.insuranceProvider}</div>
                          </td>
                          <td className="py-3 px-4 text-right font-semibold text-indigo-600">
                            Rs. {enr.sumInsured.toLocaleString()}
                          </td>
                          <td className="py-3 px-4">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-2xs font-semibold bg-slate-100 text-slate-700">
                              <Heart className="w-3 h-3 text-rose-500" />
                              {enr.dependants?.length || 0} Covered
                            </span>
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-full text-2xs font-semibold border ${
                                enr.status === 'ACTIVE'
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : 'bg-slate-50 text-slate-700 border-slate-200'
                              }`}
                            >
                              {formatStatusLabel(enr.status)}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              onClick={() => setExpandedEnrolmentId(isExpanded ? null : enr.id)}
                              className="px-2.5 py-1 text-2xs bg-slate-100 hover:bg-slate-200 text-slate-700 rounded font-medium transition-colors inline-flex items-center gap-1"
                            >
                              <span>Dependants</span>
                              {isExpanded ? (
                                <ChevronUp className="w-3 h-3" />
                              ) : (
                                <ChevronDown className="w-3 h-3" />
                              )}
                            </button>
                          </td>
                        </tr>

                        {isExpanded && (
                          <tr className="bg-slate-50/70 border-b border-slate-200">
                            <td colSpan={7} className="p-4">
                              <div className="bg-white p-4 rounded-lg border border-slate-200 space-y-3">
                                <h5 className="font-bold text-xs text-slate-800 flex items-center gap-1.5">
                                  <Heart className="w-3.5 h-3.5 text-rose-500" />
                                  <span>Covered Dependants for {enr.employeeName}</span>
                                </h5>

                                {enr.dependants && enr.dependants.length > 0 ? (
                                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                                    {enr.dependants.map((dep, idx) => (
                                      <div
                                        key={dep.id || idx}
                                        className="p-3 rounded-lg border border-slate-200 bg-slate-50 text-xs space-y-1"
                                      >
                                        <div className="font-bold text-slate-800">{dep.fullName}</div>
                                        <div className="text-2xs text-indigo-600 font-semibold uppercase">
                                          {dep.relationship}
                                        </div>
                                        <div className="text-2xs text-slate-500">
                                          CNIC/B-Form: {dep.cnicOrBForm || 'N/A'}
                                        </div>
                                        <div className="text-2xs text-slate-500">
                                          DOB: {dep.dateOfBirth ? formatDate(dep.dateOfBirth) : 'N/A'}
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                ) : (
                                  <p className="text-xs text-slate-400 italic">
                                    No registered dependants for this member.
                                  </p>
                                )}
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
