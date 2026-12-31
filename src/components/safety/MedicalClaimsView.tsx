import React, { useState } from 'react';
import {
  FileText,
  Plus,
  Search,
  CheckCircle2,
  XCircle,
  Clock,
  Building,
  DollarSign,
  User,
  Calendar,
  AlertCircle,
  Eye,
} from 'lucide-react';
import { MedicalClaim, MedicalClaimStatus } from '../../types/safety';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

interface MedicalClaimsViewProps {
  claims: MedicalClaim[];
  loading: boolean;
  onRefresh: () => void;
  onOpenSubmitClaim: () => void;
  onReviewClaim: (claim: MedicalClaim) => void;
}

export const MedicalClaimsView: React.FC<MedicalClaimsViewProps> = ({
  claims,
  loading,
  onRefresh,
  onOpenSubmitClaim,
  onReviewClaim,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  const filteredClaims = claims.filter((c) => {
    const matchesSearch =
      (c.employeeName?.toLowerCase().includes(searchTerm.toLowerCase()) ?? false) ||
      (c.employeeCode?.toLowerCase().includes(searchTerm.toLowerCase()) ?? false) ||
      c.claimReference.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.hospitalClinicName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.patientName.toLowerCase().includes(searchTerm.toLowerCase());

    if (!matchesSearch) return false;
    if (statusFilter !== 'ALL' && c.status !== statusFilter) return false;
    return true;
  });

  const getStatusBadge = (status: MedicalClaimStatus) => {
    switch (status) {
      case 'APPROVED':
      case 'PAID_VIA_PAYROLL':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
            <CheckCircle2 className="h-3 w-3" />
            {status === 'PAID_VIA_PAYROLL' ? 'PAID VIA PAYROLL' : 'APPROVED'}
          </span>
        );
      case 'UNDER_REVIEW':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-bold text-blue-800">
            <Clock className="h-3 w-3" />
            UNDER REVIEW
          </span>
        );
      case 'SUBMITTED':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-800">
            SUBMITTED
          </span>
        );
      case 'REJECTED':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-bold text-rose-800">
            <XCircle className="h-3 w-3" />
            REJECTED
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
            {status}
          </span>
        );
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            <FileText className="h-6 w-6 text-blue-600" />
            Medical Claims & Outpatient/Inpatient Reimbursements
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Employee healthcare benefits, panel hospital billing, and statutory PESSI claim coordination.
          </p>
        </div>
        <button
          onClick={onOpenSubmitClaim}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow hover:bg-blue-700 transition"
        >
          <Plus className="h-4 w-4" />
          Submit Medical Claim
        </button>
      </div>

      {/* Integration Notice Banner */}
      <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 text-xs text-blue-900 flex items-start gap-3">
        <Building className="h-5 w-5 text-blue-600 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p className="font-bold">Integration with Payroll & PESSI Statutory Social Security:</p>
          <p className="text-blue-800/90 leading-relaxed">
            Approved claims flow into monthly payroll disbursements under the <em>Medical Reimbursement</em> earnings allowance. For eligible industrial injuries covered under Punjab Employees Social Security Institution (PESSI), claims are coordinated with the local PESSI dispensary for direct statutory settlement.
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search by employee, claim ref, hospital, or patient..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full rounded-lg border border-slate-300 pl-9 pr-4 py-2 text-xs focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {['ALL', 'SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'PAID_VIA_PAYROLL', 'REJECTED'].map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                statusFilter === st
                  ? 'bg-blue-700 text-white shadow-sm'
                  : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              {formatStatusLabel(st)}
            </button>
          ))}
        </div>
      </div>

      {/* Claims Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <table className="min-w-full divide-y divide-slate-200 text-left">
          <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
            <tr>
              <th className="px-4 py-3">Claim Ref</th>
              <th className="px-4 py-3">Employee & Patient</th>
              <th className="px-4 py-3">Hospital & Diagnosis</th>
              <th className="px-4 py-3">Claimed vs Approved</th>
              <th className="px-4 py-3">Company Payable</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-xs text-slate-700">
            {filteredClaims.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                  No medical claims found.
                </td>
              </tr>
            ) : (
              filteredClaims.map((claim) => (
                <tr key={claim.id} className="hover:bg-slate-50/70 transition">
                  <td className="px-4 py-3 font-mono font-bold text-slate-900 align-top">
                    {claim.claimReference}
                    <div className="text-[10px] text-slate-500 font-normal">
                      {claim.treatmentStartDate}
                    </div>
                  </td>
                  <td className="px-4 py-3 align-top">
                    <p className="font-bold text-slate-900">{claim.employeeName || 'Staff Member'}</p>
                    <p className="text-[11px] text-slate-500">{claim.employeeCode} • {claim.departmentName || 'Operations'}</p>
                    <p className="text-[10px] text-blue-700 mt-0.5">
                      Patient: <strong>{claim.patientName}</strong> ({claim.patientRelation})
                    </p>
                  </td>
                  <td className="px-4 py-3 align-top max-w-xs">
                    <span className="font-semibold text-slate-800">{claim.hospitalClinicName}</span>
                    <p className="text-[11px] text-slate-600 line-clamp-1">{claim.illnessDiagnosis}</p>
                    {claim.pessiClaimEligible && (
                      <span className="mt-1 inline-block text-[10px] font-bold text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded border border-indigo-200">
                        PESSI Eligible
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 align-top font-mono">
                    <div className="text-slate-900 font-bold">
                      PKR {Number(claim.totalClaimedAmount).toLocaleString()}
                    </div>
                    {Number(claim.totalApprovedAmount) > 0 && (
                      <div className="text-[11px] text-emerald-700">
                        Apprv: PKR {Number(claim.totalApprovedAmount).toLocaleString()}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 align-top font-mono">
                    <span className="text-emerald-800 font-bold text-sm">
                      PKR {Number(claim.companyPayableAmount).toLocaleString()}
                    </span>
                    {Number(claim.employeePayableAmount) > 0 && (
                      <p className="text-[10px] text-slate-400">Co-pay: PKR {Number(claim.employeePayableAmount).toLocaleString()}</p>
                    )}
                  </td>
                  <td className="px-4 py-3 align-top">
                    {getStatusBadge(claim.status)}
                  </td>
                  <td className="px-4 py-3 align-top text-right">
                    <button
                      onClick={() => onReviewClaim(claim)}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-blue-600 transition"
                    >
                      {claim.status === 'SUBMITTED' || claim.status === 'UNDER_REVIEW' ? 'Review & Approve' : 'View Details'}
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
