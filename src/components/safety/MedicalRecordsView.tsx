import React, { useState } from 'react';
import {
  Stethoscope,
  ShieldCheck,
  AlertTriangle,
  Lock,
  Plus,
  Search,
  Filter,
  Calendar,
  Building,
  CheckCircle2,
  Clock,
  XCircle,
  FileText,
  UserCheck,
} from 'lucide-react';
import { EmployeeMedicalRecord, MedicalFitnessResult } from '../../types/safety';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

interface MedicalRecordsViewProps {
  records: EmployeeMedicalRecord[];
  loading: boolean;
  onRefresh: () => void;
  onOpenRecordExam: () => void;
}

export const MedicalRecordsView: React.FC<MedicalRecordsViewProps> = ({
  records,
  loading,
  onRefresh,
  onOpenRecordExam,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  const filteredRecords = records.filter((r) => {
    const matchesSearch =
      (r.employeeName?.toLowerCase().includes(searchTerm.toLowerCase()) ?? false) ||
      (r.employeeCode?.toLowerCase().includes(searchTerm.toLowerCase()) ?? false) ||
      (r.recordReference?.toLowerCase().includes(searchTerm.toLowerCase()) ?? false) ||
      (r.departmentName?.toLowerCase().includes(searchTerm.toLowerCase()) ?? false);

    if (!matchesSearch) return false;
    if (statusFilter !== 'ALL' && r.fitnessResult !== statusFilter) return false;
    return true;
  });

  const getFitnessBadge = (result: MedicalFitnessResult) => {
    switch (result) {
      case 'FIT':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
            FIT FOR DUTY
          </span>
        );
      case 'FIT_WITH_RESTRICTIONS':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-800">
            <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
            FIT WITH RESTRICTIONS
          </span>
        );
      case 'TEMPORARILY_UNFIT':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-orange-100 px-2.5 py-0.5 text-xs font-bold text-orange-800">
            <Clock className="h-3.5 w-3.5 text-orange-600" />
            TEMPORARILY UNFIT
          </span>
        );
      case 'UNFIT':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-bold text-rose-800">
            <XCircle className="h-3.5 w-3.5 text-rose-600" />
            UNFIT FOR DUTY
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
            {result}
          </span>
        );
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            <Stethoscope className="h-6 w-6 text-teal-600" />
            Employee Medical Examinations & Fitness Register
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Mandatory annual screening, pre-employment baseline, and operational physical fitness certificates.
          </p>
        </div>
        <button
          onClick={onOpenRecordExam}
          className="inline-flex items-center gap-2 rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white shadow hover:bg-teal-700 transition"
        >
          <Plus className="h-4 w-4" />
          Record Medical Examination
        </button>
      </div>

      {/* Confidentiality Notice Banner */}
      <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 text-xs text-blue-900 shadow-sm flex items-start gap-3">
        <Lock className="h-5 w-5 text-blue-600 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p className="font-bold">Medical Confidentiality & Duty Accommodation Policy</p>
          <p className="text-blue-800/90 leading-relaxed">
            Detailed clinical diagnosis, laboratory pathology, and personal physician notes remain strictly confidential to authorized EHS/Occupational Health staff. However, <strong>Operational Work Restrictions</strong> (e.g. lifting restrictions, noise precautions, machinery limitations) are displayed clearly below to ensure supervisor duty adjustments and workplace safety compliance.
          </p>
        </div>
      </div>

      {/* Search & Status Filters */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search by employee name, code, department, or ref..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full rounded-lg border border-slate-300 pl-9 pr-4 py-2 text-xs focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {['ALL', 'FIT', 'FIT_WITH_RESTRICTIONS', 'TEMPORARILY_UNFIT', 'UNFIT'].map((status) => (
            <button
              key={status}
              onClick={() => setStatusFilter(status)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                statusFilter === status
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              {formatStatusLabel(status)}
            </button>
          ))}
        </div>
      </div>

      {/* Medical Records Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <table className="min-w-full divide-y divide-slate-200 text-left">
          <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
            <tr>
              <th className="px-4 py-3">Record Ref / Date</th>
              <th className="px-4 py-3">Employee Details</th>
              <th className="px-4 py-3">Exam Type & Provider</th>
              <th className="px-4 py-3">Fitness Status</th>
              <th className="px-4 py-3">Work Restrictions & Diagnostics</th>
              <th className="px-4 py-3">Validity</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-xs text-slate-700">
            {filteredRecords.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                  No medical records found matching criteria.
                </td>
              </tr>
            ) : (
              filteredRecords.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50/70 transition">
                  <td className="px-4 py-3 align-top font-mono">
                    <span className="font-semibold text-slate-900">{r.recordReference}</span>
                    <div className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                      <Calendar className="h-3 w-3" />
                      {r.examinationDate}
                    </div>
                  </td>
                  <td className="px-4 py-3 align-top">
                    <p className="font-bold text-slate-900">{r.employeeName || 'Staff Member'}</p>
                    <p className="text-[11px] text-slate-500">{r.employeeCode} • {r.departmentName || 'Operations'}</p>
                    {r.bloodGroup && (
                      <span className="inline-block mt-1 text-[10px] font-bold text-rose-700 bg-rose-50 px-1.5 py-0.5 rounded border border-rose-200">
                        Blood: {r.bloodGroup}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 align-top">
                    <span className="font-medium text-slate-800">
                      {formatStatusLabel(r.examinationType)}
                    </span>
                    <p className="text-[11px] text-slate-500">{r.providerName || 'In-House Clinic'}</p>
                    <p className="text-[11px] text-slate-400">{r.examiningDoctor}</p>
                  </td>
                  <td className="px-4 py-3 align-top">
                    {getFitnessBadge(r.fitnessResult)}
                  </td>
                  <td className="px-4 py-3 align-top max-w-xs">
                    {r.workRestrictions ? (
                      <div className="rounded-md bg-amber-50 p-2 border border-amber-200/70 text-amber-900 text-[11px]">
                        <span className="font-bold uppercase tracking-wider block text-[10px] text-amber-800 mb-0.5">
                          ⚠️ Operational Work Restriction:
                        </span>
                        {r.workRestrictions}
                      </div>
                    ) : (
                      <span className="text-slate-400 italic">No duty restrictions</span>
                    )}
                    {r.confidentialDiagnosis && (
                      <div className="mt-1 text-[10px] text-slate-500 flex items-center gap-1">
                        <Lock className="h-3 w-3 text-slate-400" />
                        <span className="line-clamp-1">{r.confidentialDiagnosis}</span>
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 align-top text-[11px]">
                    <div className="font-medium text-slate-700">
                      Valid Until: {r.fitnessValidUntil || 'N/A'}
                    </div>
                    {r.followUpRequired && (
                      <span className="mt-1 inline-block text-[10px] font-bold text-amber-700 bg-amber-100 px-1.5 py-0.5 rounded">
                        Follow-Up Due: {r.followUpDueDate || 'Soon'}
                      </span>
                    )}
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
