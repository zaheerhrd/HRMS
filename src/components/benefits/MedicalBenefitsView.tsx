import React, { useState } from 'react';
import {
  HeartPulse,
  Plus,
  Search,
  Building2,
  FileText,
  CheckCircle2,
  Clock,
  AlertCircle,
  Percent,
  MapPin,
  Phone,
  ShieldCheck,
  DollarSign,
  Download,
} from 'lucide-react';
import { BenefitClaim } from '../../types/benefit';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

interface MedicalBenefitsViewProps {
  claims: BenefitClaim[];
  loading: boolean;
  onOpenNewClaim: () => void;
  onViewClaimDetails?: (claim: BenefitClaim) => void;
}

const PANEL_HOSPITALS = [
  {
    id: 'hosp-1',
    name: 'National Hospital & Medical Centre',
    city: 'Lahore (DHA Phase 1)',
    category: 'Tertiary Care & Emergency',
    discount: '15% on IPD & 10% on OPD/Labs',
    directCredit: true,
    contact: '+92 42 111 171 819',
    focalPerson: 'Dr. Tariq Mahmood (Corporate Cell)',
  },
  {
    id: 'hosp-2',
    name: 'Doctors Hospital & Medical Center',
    city: 'Lahore (Johar Town)',
    category: 'Cardiac, Surgical & In-Patient',
    discount: '12% on Bed Charges & 15% on Diagnostics',
    directCredit: true,
    contact: '+92 42 3530 2701',
    focalPerson: 'Corporate Desk Counter 3',
  },
  {
    id: 'hosp-3',
    name: 'Shalamar Hospital (Trust)',
    city: 'Lahore (Mughalpura)',
    category: 'Comprehensive General & Pediatric Care',
    discount: '20% Corporate Subsidy Rate',
    directCredit: true,
    contact: '+92 42 111 205 205',
    focalPerson: 'Mr. Salman Aslam (Billing Mgr)',
  },
  {
    id: 'hosp-4',
    name: 'Chughtai Lab & Diagnostic Network',
    city: 'Nationwide (500+ Hubs)',
    category: 'Pathology, Radiology & Health Screenings',
    discount: '20% Instant Discount on CPI Employee ID',
    directCredit: false,
    contact: '+92 311 145 6789',
    focalPerson: 'Universal Corporate Code: CPI-HEALTH-2026',
  },
];

export const MedicalBenefitsView: React.FC<MedicalBenefitsViewProps> = ({
  claims,
  loading,
  onOpenNewClaim,
  onViewClaimDetails,
}) => {
  const [activeTab, setActiveTab] = useState<'claims' | 'panel-hospitals' | 'policies'>('claims');
  const [searchTerm, setSearchTerm] = useState('');

  const medicalClaims = claims.filter(
    (c) => c.categoryCode === 'MEDICAL' || c.categoryCode === 'HEALTH_INSURANCE'
  );

  const filteredClaims = medicalClaims.filter((c) => {
    return (
      c.claimReference?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.employeeName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.diagnosisOrReason?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.serviceProvider?.toLowerCase().includes(searchTerm.toLowerCase())
    );
  });

  const totalMedicalClaimed = medicalClaims.reduce((acc, c) => acc + (c.claimedAmount || 0), 0);
  const totalApproved = medicalClaims.reduce((acc, c) => acc + (c.approvedAmount || 0), 0);
  const pendingCount = medicalClaims.filter((c) => c.status === 'SUBMITTED' || c.status === 'VERIFIED').length;

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Total Medical Claims</p>
            <p className="text-2xl font-bold text-slate-800 mt-1">{medicalClaims.length}</p>
            <p className="text-2xs text-slate-400 mt-0.5">OPD & Hospitalization</p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-600">
            <HeartPulse className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Claimed Reimbursements</p>
            <p className="text-xl font-bold text-slate-800 mt-1">
              Rs. {totalMedicalClaimed.toLocaleString()}
            </p>
            <p className="text-2xs text-slate-400 mt-0.5">Submitted by employees</p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-600">
            <DollarSign className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Reimbursed to Date</p>
            <p className="text-xl font-bold text-emerald-600 mt-1">
              Rs. {totalApproved.toLocaleString()}
            </p>
            <p className="text-2xs text-slate-400 mt-0.5">Payroll posted & settled</p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Pending Triage</p>
            <p className="text-2xl font-bold text-amber-600 mt-1">{pendingCount}</p>
            <p className="text-2xs text-slate-400 mt-0.5">Awaiting HR/Doctor review</p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600">
            <Clock className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex border-b border-slate-200 bg-white px-4 pt-2 rounded-t-xl">
        <button
          onClick={() => setActiveTab('claims')}
          className={`px-4 py-2.5 text-xs font-semibold border-b-2 -mb-px transition-colors flex items-center gap-2 ${
            activeTab === 'claims'
              ? 'border-rose-600 text-rose-600'
              : 'border-transparent text-slate-500 hover:text-slate-700'
          }`}
        >
          <FileText className="w-3.5 h-3.5" />
          <span>Medical Claims & Reimbursements</span>
          <span className="ml-1 px-1.5 py-0.2 rounded-full text-2xs bg-rose-50 text-rose-600 font-bold">
            {medicalClaims.length}
          </span>
        </button>

        <button
          onClick={() => setActiveTab('panel-hospitals')}
          className={`px-4 py-2.5 text-xs font-semibold border-b-2 -mb-px transition-colors flex items-center gap-2 ${
            activeTab === 'panel-hospitals'
              ? 'border-rose-600 text-rose-600'
              : 'border-transparent text-slate-500 hover:text-slate-700'
          }`}
        >
          <Building2 className="w-3.5 h-3.5" />
          <span>Panel Hospitals & Labs Network</span>
          <span className="ml-1 px-1.5 py-0.2 rounded-full text-2xs bg-slate-100 text-slate-600 font-bold">
            {PANEL_HOSPITALS.length}
          </span>
        </button>
      </div>

      {activeTab === 'claims' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
            <div className="relative flex-1 w-full">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search by employee, claim #, diagnosis, hospital..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-4 py-2 border border-slate-200 rounded-lg text-xs focus:outline-hidden focus:ring-2 focus:ring-rose-500"
              />
            </div>

            <button
              onClick={onOpenNewClaim}
              className="w-full sm:w-auto px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-semibold flex items-center justify-center gap-2 shadow-sm transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Submit Medical Claim</span>
            </button>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-2xs uppercase tracking-wider font-semibold">
                    <th className="py-3 px-4">Claim #</th>
                    <th className="py-3 px-4">Employee</th>
                    <th className="py-3 px-4">Hospital / Provider</th>
                    <th className="py-3 px-4">Claim Date</th>
                    <th className="py-3 px-4 text-right">Claimed Amount</th>
                    <th className="py-3 px-4 text-right">Approved Amount</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredClaims.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-slate-400">
                        No medical reimbursement claims found.
                      </td>
                    </tr>
                  ) : (
                    filteredClaims.map((claim) => (
                      <tr
                        key={claim.id}
                        className="hover:bg-slate-50/80 transition-colors"
                      >
                        <td className="py-3 px-4 font-mono font-semibold text-slate-800">
                          {claim.claimReference}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-800">{claim.employeeName}</div>
                          <div className="text-2xs text-slate-500">{claim.employeeCode}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="text-slate-800 font-medium">
                            {claim.serviceProvider || 'General Medical'}
                          </div>
                          {claim.diagnosisOrReason && (
                            <div className="text-2xs text-slate-500 line-clamp-1">
                              {claim.diagnosisOrReason}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-slate-600">{claim.claimDate}</td>
                        <td className="py-3 px-4 text-right font-semibold text-slate-800">
                          Rs. {claim.claimedAmount.toLocaleString()}
                        </td>
                        <td className="py-3 px-4 text-right font-semibold text-emerald-600">
                          {claim.approvedAmount ? `Rs. ${claim.approvedAmount.toLocaleString()}` : '—'}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-2xs font-semibold border ${
                              claim.status === 'APPROVED' || claim.status === 'PAID'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : claim.status === 'SUBMITTED'
                                ? 'bg-amber-50 text-amber-700 border-amber-200'
                                : claim.status === 'REJECTED'
                                ? 'bg-rose-50 text-rose-700 border-rose-200'
                                : 'bg-blue-50 text-blue-700 border-blue-200'
                            }`}
                          >
                            {formatStatusLabel(claim.status)}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          {onViewClaimDetails && (
                            <button
                              onClick={() => onViewClaimDetails(claim)}
                              className="px-2.5 py-1 text-2xs bg-slate-100 hover:bg-slate-200 text-slate-700 rounded font-medium transition-colors"
                            >
                              Details
                            </button>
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
      )}

      {activeTab === 'panel-hospitals' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {PANEL_HOSPITALS.map((hosp) => (
            <div
              key={hosp.id}
              className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between space-y-4"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h4 className="font-bold text-sm text-slate-800">{hosp.name}</h4>
                  {hosp.directCredit ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-2xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap">
                      <ShieldCheck className="w-3 h-3" />
                      Direct Billing
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-2xs font-semibold bg-slate-50 text-slate-700 border border-slate-200 whitespace-nowrap">
                      Reimbursement Discount
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 flex items-center gap-1.5 mt-1">
                  <MapPin className="w-3.5 h-3.5 text-slate-400" />
                  <span>{hosp.city}</span>
                </p>
                <p className="text-2xs text-indigo-600 font-medium mt-1">{formatStatusLabel(hosp.category)}</p>
              </div>

              <div className="bg-slate-50 p-3 rounded-lg border border-slate-100 space-y-1.5 text-xs">
                <div className="flex items-center justify-between text-slate-700">
                  <span className="font-medium text-2xs text-slate-500">Corporate Subsidy:</span>
                  <span className="font-semibold text-emerald-700">{hosp.discount}</span>
                </div>
                <div className="flex items-center justify-between text-slate-700">
                  <span className="font-medium text-2xs text-slate-500">Helpline:</span>
                  <span className="font-mono text-2xs text-slate-800">{hosp.contact}</span>
                </div>
                <div className="flex items-center justify-between text-slate-700">
                  <span className="font-medium text-2xs text-slate-500">Desk / Code:</span>
                  <span className="text-2xs text-slate-600 font-medium">{hosp.focalPerson}</span>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                <span className="text-2xs text-slate-400">Available to all CPI Staff & Dependants</span>
                <span className="text-2xs font-semibold text-indigo-600">Present CPI ID Card</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
