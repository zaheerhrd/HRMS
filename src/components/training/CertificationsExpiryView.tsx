import React, { useState, useEffect } from 'react';
import {
  Award,
  Plus,
  Search,
  Filter,
  AlertTriangle,
  CheckCircle,
  Clock,
  Download,
  Calendar,
  X,
  FileCheck2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import type { TrainingCertificationRecord, TrainingProgram } from '../../types/training.ts';
import { EmployeeSearchSelect } from '../common/EmployeeSearchSelect.tsx';
import { isEmployeeProfileLocked } from '../../utils/employeeProfileLock.ts';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const CertificationsExpiryView: React.FC = () => {
  const { authFetch } = useAuth();
  const { currentCompany } = useCompany();

  const [certifications, setCertifications] = useState<TrainingCertificationRecord[]>([]);
  const [programs, setPrograms] = useState<TrainingProgram[]>([]);
  const [employees, setEmployees] = useState<Array<{ id: string; employeeCode: string; firstName: string; lastName: string }>>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [formData, setFormData] = useState({
    certificateNumber: '',
    employeeId: '',
    programId: '',
    certificateName: '',
    issuingAuthority: 'Enterprise HR Academy & Certification Board',
    issueDate: new Date().toISOString().slice(0, 10),
    expiryDate: '',
    scorePercentage: '85.00',
    grade: 'DISTINCTION',
    status: 'ACTIVE',
    remarks: '',
  });

  const loadData = async () => {
    setIsLoading(true);
    try {
      const compParam = currentCompany ? `?companyId=${currentCompany.id}` : '';
      const activeEmpParam = compParam ? `${compParam}&activeOnly=true` : '?activeOnly=true';
      const [certRes, progRes, empRes] = await Promise.all([
        authFetch(`/api/training/certifications${compParam}`),
        authFetch(`/api/training/programs${compParam}`),
        authFetch(`/api/employees${activeEmpParam}`),
      ]);

      if (certRes.ok) setCertifications(await certRes.json());
      if (progRes.ok) setPrograms(await progRes.json());
      if (empRes.ok) {
        const d = await empRes.json();
        const empList = Array.isArray(d) ? d : d.employees || d.data || [];
        setEmployees(empList.filter((e: any) => !isEmployeeProfileLocked(e)));
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [currentCompany]);

  const handleOpenIssue = () => {
    const today = new Date().toISOString().slice(0, 10);
    const nextYear = new Date(new Date().setFullYear(new Date().getFullYear() + 2)).toISOString().slice(0, 10);

    setFormData({
      certificateNumber: `CERT-${Date.now().toString().slice(-6)}`,
      employeeId: employees[0]?.id || '',
      programId: programs[0]?.id || '',
      certificateName: programs[0]?.programName ? `${programs[0].programName} Certificate` : 'Professional Certificate',
      issuingAuthority: 'Enterprise HR Academy & Certification Board',
      issueDate: today,
      expiryDate: nextYear,
      scorePercentage: '88.00',
      grade: 'DISTINCTION',
      status: 'ACTIVE',
      remarks: 'Issued upon successful completion of curriculum assessment.',
    });
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentCompany) return;

    try {
      const payload = {
        ...formData,
        companyId: currentCompany.id,
      };

      const res = await authFetch('/api/training/certifications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        setIsModalOpen(false);
        await loadData();
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to issue certification');
      }
    } catch (err: any) {
      alert(err.message || 'Error occurred');
    }
  };

  const filtered = certifications.filter((c) => {
    const term = search.toLowerCase();
    const matchesSearch =
      (c.employeeName && c.employeeName.toLowerCase().includes(term)) ||
      (c.certificateName && c.certificateName.toLowerCase().includes(term)) ||
      (c.certificateNumber && c.certificateNumber.toLowerCase().includes(term));

    const matchesStatus = statusFilter === 'ALL' || c.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const expiringCount = certifications.filter((c) => c.status === 'EXPIRING').length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-2xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <Award className="w-5 h-5 text-indigo-600" />
            Certifications, Skills & Validity Expiry Records
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Issued certificates, expiration notices, renewal pipelines, and regulatory compliance monitoring.
          </p>
        </div>

        <button
          onClick={handleOpenIssue}
          className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg flex items-center gap-1.5 transition-colors shadow-xs"
        >
          <Plus className="w-4 h-4" />
          Issue Certificate
        </button>
      </div>

      {/* Expiry Warning Callout */}
      {expiringCount > 0 && (
        <div className="p-4 bg-amber-50 border border-amber-300 rounded-xl flex items-center justify-between">
          <div className="flex items-center gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
            <div>
              <div className="text-sm font-bold text-amber-900">
                {expiringCount} Certificate{expiringCount === 1 ? '' : 's'} Due for Expiration
              </div>
              <p className="text-xs text-amber-700">
                Action required: Notify employees and schedule mandatory refresher cohorts before expiration.
              </p>
            </div>
          </div>
          <button
            onClick={() => setStatusFilter('EXPIRING')}
            className="px-3 py-1.5 text-xs font-semibold text-amber-900 bg-amber-200/80 hover:bg-amber-300 rounded-lg shrink-0"
          >
            Filter Expiring
          </button>
        </div>
      )}

      {/* Toolbar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-2xs flex flex-col sm:flex-row items-center gap-3">
        <div className="relative flex-1 w-full">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
          <input
            type="text"
            placeholder="Search by employee, certificate name or serial #..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:border-indigo-500"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700 w-full sm:w-auto"
        >
          <option value="ALL">All Statuses</option>
          <option value="ACTIVE">ACTIVE Valid</option>
          <option value="EXPIRING">EXPIRING (&lt; 45 days)</option>
          <option value="EXPIRED">EXPIRED Overdue</option>
        </select>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
        {isLoading ? (
          <div className="py-12 text-center text-xs text-slate-400">Loading certification registry...</div>
        ) : filtered.length === 0 ? (
          <div className="py-12 text-center text-slate-400">
            <Award className="w-8 h-8 mx-auto text-slate-300 mb-2" />
            <p className="text-sm font-semibold text-slate-700">No certificates found</p>
            <p className="text-xs text-slate-400 mt-1">Issue certificates upon batch completion.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-600">
              <thead className="bg-slate-50 text-[11px] font-bold uppercase text-slate-400 border-b border-slate-200">
                <tr>
                  <th className="px-5 py-3.5">Certificate #</th>
                  <th className="px-5 py-3.5">Employee</th>
                  <th className="px-5 py-3.5">Credential Name</th>
                  <th className="px-5 py-3.5">Issue Date</th>
                  <th className="px-5 py-3.5">Expiry Date</th>
                  <th className="px-5 py-3.5">Score / Grade</th>
                  <th className="px-5 py-3.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/50">
                    <td className="px-5 py-3.5 font-mono text-[11px] font-bold text-slate-900">
                      {c.certificateNumber}
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="font-bold text-slate-900">{c.employeeName || 'Employee'}</div>
                      <div className="text-[11px] text-slate-400">{c.employeeCode}</div>
                    </td>
                    <td className="px-5 py-3.5 font-medium text-slate-900">{c.certificateName}</td>
                    <td className="px-5 py-3.5">{formatDate(c.issueDate)}</td>
                    <td className="px-5 py-3.5 font-medium">
                      {c.expiryDate ? (
                        <span className={c.status === 'EXPIRING' ? 'text-amber-700 font-bold' : ''}>
                          {formatDate(c.expiryDate)}
                        </span>
                      ) : (
                        <span className="text-slate-400">Permanent / Lifetime</span>
                      )}
                    </td>
                    <td className="px-5 py-3.5">
                      <span className="font-bold text-indigo-700">{c.scorePercentage ? `${c.scorePercentage}%` : '-'}</span>{' '}
                      <span className="text-[10px] text-slate-500 uppercase">({c.grade || 'PASS'})</span>
                    </td>
                    <td className="px-5 py-3.5">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          c.status === 'ACTIVE'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : c.status === 'EXPIRING'
                            ? 'bg-amber-100 text-amber-800 border border-amber-300'
                            : 'bg-rose-50 text-rose-700 border border-rose-200'
                        }`}
                      >
                        ● {formatStatusLabel(c.status)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl border border-slate-200 relative my-8">
            <button
              onClick={() => setIsModalOpen(false)}
              className="absolute right-4 top-4 p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-lg font-bold text-slate-900 mb-1">Issue Official Certification</h3>
            <p className="text-xs text-slate-500 mb-4">
              Generate certified credential record with validity and expiry date.
            </p>

            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Certificate # *</label>
                  <input
                    type="text"
                    required
                    value={formData.certificateNumber}
                    onChange={(e) => setFormData({ ...formData, certificateNumber: e.target.value.toUpperCase() })}
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Status</label>
                  <select
                    value={formData.status}
                    onChange={(e) => setFormData({ ...formData, status: e.target.value as any })}
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                  >
                    <option value="ACTIVE">ACTIVE</option>
                    <option value="EXPIRING">EXPIRING</option>
                    <option value="EXPIRED">EXPIRED</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Employee Recipient *</label>
                <EmployeeSearchSelect
                  employees={employees}
                  value={formData.employeeId}
                  onChange={(val) => setFormData({ ...formData, employeeId: val })}
                  placeholder="Search employee by ID or name..."
                  emptyLabel="-- Choose Employee --"
                  size="sm"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Certificate Name *</label>
                <input
                  type="text"
                  required
                  value={formData.certificateName}
                  onChange={(e) => setFormData({ ...formData, certificateName: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Issue Date *</label>
                  <input
                    type="date"
                    required
                    value={formData.issueDate}
                    onChange={(e) => setFormData({ ...formData, issueDate: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Expiry Date</label>
                  <input
                    type="date"
                    value={formData.expiryDate}
                    onChange={(e) => setFormData({ ...formData, expiryDate: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Score (%)</label>
                  <input
                    type="number"
                    value={formData.scorePercentage}
                    onChange={(e) => setFormData({ ...formData, scorePercentage: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Grade</label>
                  <input
                    type="text"
                    value={formData.grade}
                    onChange={(e) => setFormData({ ...formData, grade: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-xs"
                >
                  Issue Certificate
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
