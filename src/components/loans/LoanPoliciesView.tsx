import React, { useState, useEffect } from 'react';
import {
  FileText,
  Plus,
  ShieldCheck,
  AlertTriangle,
  Clock,
  CheckCircle2,
  Calendar,
  Layers,
  Edit2,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { LoanPolicy } from '../../types/loan.ts';
import { Modal } from '../common/Modal.tsx';

export const LoanPoliciesView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompany } = useCompany();

  const [policies, setPolicies] = useState<LoanPolicy[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingPolicy, setEditingPolicy] = useState<LoanPolicy | null>(null);

  const [formData, setFormData] = useState<Partial<LoanPolicy>>({
    policyCode: '',
    policyName: '',
    description: '',
    maxActiveLoansPerEmployee: 1,
    minServiceMonths: 6,
    maxDtiRatioPct: 40.0,
    coolingPeriodMonths: 3,
    allowEarlySettlement: true,
    requireClearanceOnSeparation: true,
    effectiveFrom: new Date().toISOString().slice(0, 10),
    isDefault: true,
    status: 'ACTIVE',
  });

  const fetchPolicies = async () => {
    if (!selectedCompany) return;
    try {
      setLoading(true);
      const res = await authFetch(`/api/loans/policies?companyId=${selectedCompany.id}`);
      if (res.ok) {
        const data = await res.json();
        setPolicies(data);
      }
    } catch (err) {
      console.error('Error fetching policies:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPolicies();
  }, [selectedCompany]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCompany) return;

    try {
      const url = editingPolicy ? `/api/loans/policies/${editingPolicy.id}` : '/api/loans/policies';
      const method = editingPolicy ? 'PUT' : 'POST';

      const res = await authFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyId: selectedCompany.id,
          ...formData,
        }),
      });

      if (res.ok) {
        setShowModal(false);
        setEditingPolicy(null);
        fetchPolicies();
      }
    } catch (err) {
      console.error('Error saving policy:', err);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <FileText className="w-5 h-5 text-emerald-600" />
            Corporate Loan Policies
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Configure company-wide borrowing ceilings, Debt-To-Income (DTI) bounds, cooling periods, and exit clearance rules.
          </p>
        </div>

        <button
          onClick={() => {
            setEditingPolicy(null);
            setFormData({
              policyCode: `POL-LON-${new Date().getFullYear()}`,
              policyName: '',
              description: '',
              maxActiveLoansPerEmployee: 1,
              minServiceMonths: 6,
              maxDtiRatioPct: 40.0,
              coolingPeriodMonths: 3,
              allowEarlySettlement: true,
              requireClearanceOnSeparation: true,
              effectiveFrom: new Date().toISOString().slice(0, 10),
              isDefault: false,
              status: 'ACTIVE',
            });
            setShowModal(true);
          }}
          className="flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-xs transition-all cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Create Policy
        </button>
      </div>

      {/* Policy Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {loading ? (
          <div className="col-span-full py-12 text-center text-xs text-slate-400">Loading loan policies...</div>
        ) : policies.length === 0 ? (
          <div className="col-span-full py-12 text-center text-xs text-slate-400">No loan policies registered yet.</div>
        ) : (
          policies.map((p) => (
            <div
              key={p.id}
              className="bg-white border border-slate-200 rounded-2xl p-6 shadow-2xs hover:shadow-md transition-shadow relative"
            >
              {p.isDefault && (
                <span className="absolute top-4 right-4 text-[10px] bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded-full border border-emerald-200">
                  Default Active Policy
                </span>
              )}

              <span className="font-mono text-xs font-bold text-slate-500">{p.policyCode}</span>
              <h3 className="text-base font-bold text-slate-900 mt-1">{p.policyName}</h3>
              <p className="text-xs text-slate-500 mt-1">{p.description || 'Standard corporate policy.'}</p>

              <div className="mt-5 grid grid-cols-2 gap-4 bg-slate-50 p-4 rounded-xl text-xs border border-slate-100">
                <div>
                  <span className="text-[11px] text-slate-400 block">Max Active Loans</span>
                  <span className="font-bold text-slate-800">{p.maxActiveLoansPerEmployee} Loan at a time</span>
                </div>
                <div>
                  <span className="text-[11px] text-slate-400 block">DTI Salary Ratio Cap</span>
                  <span className="font-bold text-slate-800">{p.maxDtiRatioPct}% of Gross</span>
                </div>
                <div>
                  <span className="text-[11px] text-slate-400 block">Cooling-Off Period</span>
                  <span className="font-bold text-slate-800">{p.coolingPeriodMonths} Months after Settlement</span>
                </div>
                <div>
                  <span className="text-[11px] text-slate-400 block">Min Service Tenure</span>
                  <span className="font-bold text-slate-800">{p.minServiceMonths} Months</span>
                </div>
              </div>

              <div className="mt-4 space-y-2">
                <div className="flex items-center gap-2 text-xs text-slate-700">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Early settlement allowed with full rebate</span>
                </div>
                <div className="flex items-center gap-2 text-xs text-slate-700">
                  <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0" />
                  <span>Mandatory clearance audit upon employee separation</span>
                </div>
              </div>

              <div className="mt-5 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-400">
                <span>Effective from: {p.effectiveFrom}</span>
                <button
                  onClick={() => {
                    setEditingPolicy(p);
                    setFormData(p);
                    setShowModal(true);
                  }}
                  className="p-1 text-slate-500 hover:text-emerald-600 rounded cursor-pointer"
                >
                  <Edit2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Modal */}
      {showModal && (
        <Modal
          isOpen={showModal}
          onClose={() => setShowModal(false)}
          title={editingPolicy ? 'Edit Loan Policy' : 'Create Loan Policy'}
        >
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Policy Code</label>
                <input
                  type="text"
                  required
                  value={formData.policyCode || ''}
                  onChange={(e) => setFormData({ ...formData, policyCode: e.target.value })}
                  className="w-full text-xs border border-slate-200 rounded-xl px-3 py-2 font-mono uppercase focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Policy Name</label>
                <input
                  type="text"
                  required
                  value={formData.policyName || ''}
                  onChange={(e) => setFormData({ ...formData, policyName: e.target.value })}
                  className="w-full text-xs border border-slate-200 rounded-xl px-3 py-2 focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Description</label>
              <textarea
                rows={2}
                value={formData.description || ''}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                className="w-full text-xs border border-slate-200 rounded-xl px-3 py-2 focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Max Active Loans</label>
                <input
                  type="number"
                  min="1"
                  max="5"
                  required
                  value={formData.maxActiveLoansPerEmployee || 1}
                  onChange={(e) =>
                    setFormData({ ...formData, maxActiveLoansPerEmployee: parseInt(e.target.value, 10) })
                  }
                  className="w-full text-xs border border-slate-200 rounded-xl px-3 py-2 focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Max DTI Ratio (% Gross)</label>
                <input
                  type="number"
                  step="1"
                  min="10"
                  max="70"
                  required
                  value={formData.maxDtiRatioPct || 40}
                  onChange={(e) => setFormData({ ...formData, maxDtiRatioPct: parseFloat(e.target.value) })}
                  className="w-full text-xs border border-slate-200 rounded-xl px-3 py-2 focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Cooling Period (Months)</label>
                <input
                  type="number"
                  min="0"
                  max="24"
                  required
                  value={formData.coolingPeriodMonths || 3}
                  onChange={(e) =>
                    setFormData({ ...formData, coolingPeriodMonths: parseInt(e.target.value, 10) })
                  }
                  className="w-full text-xs border border-slate-200 rounded-xl px-3 py-2 focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Effective Date</label>
                <input
                  type="date"
                  required
                  value={formData.effectiveFrom || ''}
                  onChange={(e) => setFormData({ ...formData, effectiveFrom: e.target.value })}
                  className="w-full text-xs border border-slate-200 rounded-xl px-3 py-2 focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2.5 pt-4">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="px-4 py-2 border border-slate-200 text-slate-600 text-xs font-semibold rounded-xl hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-xs cursor-pointer"
              >
                Save Policy
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
};
