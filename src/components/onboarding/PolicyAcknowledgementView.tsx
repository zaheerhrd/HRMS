import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { OnboardingRecord } from '../../types/onboarding.ts';
import { Modal } from '../common/Modal.tsx';
import { formatDate } from '../../utils/dateUtils.ts';
import {
  FileCheck2,
  ShieldCheck,
  CheckCircle2,
  Search,
  Plus,
  Lock,
} from 'lucide-react';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const PolicyAcknowledgementView: React.FC = () => {
  const { authFetch } = useAuth();
  const { activeCompany } = useCompany();

  const [policies, setPolicies] = useState<any[]>([]);
  const [hrPoliciesList, setHrPoliciesList] = useState<any[]>([]);
  const [records, setRecords] = useState<OnboardingRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  // Add Policy Sign-off Modal
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [selectedOnboardingId, setSelectedOnboardingId] = useState('');
  const [selectedPolicyId, setSelectedPolicyId] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fetchData = async () => {
    try {
      setLoading(true);
      const q = activeCompany ? `?companyId=${activeCompany.id}` : '';
      const [pRes, hrRes, rRes] = await Promise.all([
        authFetch(`/api/onboarding/policies`),
        authFetch(`/api/policies${q}`),
        authFetch(`/api/onboarding/records${q}`),
      ]);
      if (pRes.ok) setPolicies(await pRes.json());
      if (hrRes.ok) {
        const pList = await hrRes.json();
        setHrPoliciesList(pList);
        if (pList.length > 0 && !selectedPolicyId) {
          setSelectedPolicyId(pList[0].id);
        }
      }
      if (rRes.ok) {
        const recList = await rRes.json();
        setRecords(recList);
        if (recList.length > 0 && !selectedOnboardingId) {
          setSelectedOnboardingId(recList[0].id);
        }
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [activeCompany]);

  const handleCreatePolicyAck = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOnboardingId || !selectedPolicyId) return;
    setIsSubmitting(true);
    try {
      const pol = hrPoliciesList.find((p) => p.id === selectedPolicyId);
      const res = await authFetch('/api/onboarding/policies', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          onboardingId: selectedOnboardingId,
          policyId: selectedPolicyId,
          policyCode: pol?.policyCode || 'POL-01',
          policyName: pol?.policyName || 'Standard HR Policy',
          policyVersion: pol?.version || '1.0',
        }),
      });

      if (res.ok) {
        setIsAddOpen(false);
        fetchData();
      } else {
        alert('Failed to register policy acknowledgement requirement');
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const filtered = policies.filter(
    (p) =>
      p.policyName.toLowerCase().includes(search.toLowerCase()) ||
      p.policyCode.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <FileCheck2 className="w-5 h-5 text-indigo-600" />
            <h2 className="text-base font-bold text-slate-900">Corporate HR Policies Formal Acknowledgement</h2>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Enforce compliance sign-offs for Code of Conduct, IT Security, Whistleblower, and Workplace Safety policies.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsAddOpen(true)}
          className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-xs"
        >
          <Plus className="w-4 h-4" />
          <span>Assign Policy Sign-off</span>
        </button>
      </div>

      {/* Search */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search acknowledgements by policy code or title..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white focus:outline-indigo-500"
          />
        </div>
      </div>

      {/* Policies Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 text-[10px] uppercase border-b border-slate-200 font-semibold">
              <tr>
                <th className="p-3.5">Policy Code</th>
                <th className="p-3.5">Policy Title</th>
                <th className="p-3.5">Version</th>
                <th className="p-3.5">Signing Method</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5">Signed Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-slate-400">Loading policy acknowledgements...</td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-slate-400">No policy sign-offs registered yet.</td>
                </tr>
              ) : (
                filtered.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="p-3.5 font-mono text-indigo-700 font-bold">{p.policyCode}</td>
                    <td className="p-3.5 font-bold text-slate-900">{p.policyName}</td>
                    <td className="p-3.5 font-mono text-[11px] text-slate-600">v{p.policyVersion}</td>
                    <td className="p-3.5 text-slate-600">{p.acknowledgementMethod}</td>
                    <td className="p-3.5">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          p.status === 'ACKNOWLEDGED'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {formatStatusLabel(p.status)}
                      </span>
                    </td>
                    <td className="p-3.5 text-slate-600">{p.acknowledgementDate ? formatDate(p.acknowledgementDate) : 'Pending Sign-off'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal */}
      <Modal isOpen={isAddOpen} onClose={() => setIsAddOpen(false)} title="Assign Policy Acknowledgement" maxWidth="md">
        <form onSubmit={handleCreatePolicyAck} className="space-y-4 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Select Candidate / Employee *</label>
            <select
              required
              value={selectedOnboardingId}
              onChange={(e) => setSelectedOnboardingId(e.target.value)}
              className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white"
            >
              {records.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.candidate?.fullName} ({r.employee ? r.employee.employeeId : r.onboardingNumber})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Select Company HR Policy *</label>
            <select
              required
              value={selectedPolicyId}
              onChange={(e) => setSelectedPolicyId(e.target.value)}
              className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white"
            >
              {hrPoliciesList.map((pol) => (
                <option key={pol.id} value={pol.id}>
                  {pol.policyCode} - {pol.policyName} (v{pol.version})
                </option>
              ))}
            </select>
          </div>

          <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsAddOpen(false)}
              className="px-4 py-2 border border-slate-200 text-slate-700 rounded-lg font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-semibold shadow-xs disabled:opacity-50"
            >
              {isSubmitting ? 'Saving...' : 'Require Acknowledgement'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
