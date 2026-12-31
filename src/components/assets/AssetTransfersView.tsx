import React, { useState, useEffect } from 'react';
import {
  ArrowRightLeft,
  Plus,
  Search,
  Filter,
  CheckCircle2,
  Clock,
  Building2,
  MapPin,
  Users,
  ChevronRight,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { Asset, AssetTransfer, AssetCondition } from '../../types/asset.ts';
import { Modal } from '../common/Modal.tsx';
import { EmployeeSearchSelect } from '../common/EmployeeSearchSelect.tsx';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const AssetTransfersView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompany } = useCompany();

  const [transfers, setTransfers] = useState<AssetTransfer[]>([]);
  const [assignedAssets, setAssignedAssets] = useState<Asset[]>([]);
  const [employeesList, setEmployeesList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [formData, setFormData] = useState({
    assetId: '',
    fromEmployeeId: '',
    toEmployeeId: '',
    transferDate: new Date().toISOString().split('T')[0],
    reason: '',
    condition: 'GOOD' as AssetCondition,
    remarks: '',
  });

  const fetchData = async () => {
    if (!selectedCompany) return;
    try {
      setLoading(true);
      const compParam = `?companyId=${selectedCompany.id}`;
      const [trfRes, astRes, empRes] = await Promise.all([
        authFetch(`/api/assets/transfers/list${compParam}`),
        authFetch(`/api/assets${compParam}&status=ASSIGNED`),
        authFetch(`/api/employees${compParam}`),
      ]);

      if (trfRes.ok) setTransfers(await trfRes.json());
      if (astRes.ok) setAssignedAssets(await astRes.json());
      if (empRes.ok) {
        const empData = await empRes.json();
        setEmployeesList(Array.isArray(empData) ? empData : empData.employees || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [selectedCompany]);

  const handleSelectAsset = (assetId: string) => {
    const selected = assignedAssets.find((a) => a.id === assetId);
    setFormData((prev) => ({
      ...prev,
      assetId,
      fromEmployeeId: selected?.currentCustodianEmployeeId || '',
      condition: selected?.condition || 'GOOD',
    }));
  };

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCompany) return;
    if (!formData.assetId || !formData.reason) {
      return alert('Asset and Transfer Reason are required');
    }

    try {
      const res = await authFetch('/api/assets/transfers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyId: selectedCompany.id,
          ...formData,
        }),
      });

      if (res.ok) {
        setIsModalOpen(false);
        fetchData();
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to transfer asset');
      }
    } catch (err: any) {
      alert(err.message);
    }
  };

  const filtered = transfers.filter(
    (t) =>
      t.transferNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (t.assetName && t.assetName.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (t.assetCode && t.assetCode.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (t.fromEmployeeName && t.fromEmployeeName.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (t.toEmployeeName && t.toEmployeeName.toLowerCase().includes(searchTerm.toLowerCase()))
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            <ArrowRightLeft className="w-5 h-5 text-teal-600" />
            <span>Asset Transfers & Relocation</span>
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Authorize and record asset handovers between personnel, departments, or production complexes while preserving custody trails.
          </p>
        </div>

        <button
          onClick={() => {
            const first = assignedAssets[0];
            setFormData({
              assetId: first?.id || '',
              fromEmployeeId: first?.currentCustodianEmployeeId || '',
              toEmployeeId: '',
              transferDate: new Date().toISOString().split('T')[0],
              reason: 'Inter-departmental handover',
              condition: 'GOOD',
              remarks: '',
            });
            setIsModalOpen(true);
          }}
          className="px-4 py-2 bg-teal-600 hover:bg-teal-500 text-white rounded-xl text-xs font-semibold shadow-xs flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Initiate Transfer</span>
        </button>
      </div>

      {/* Search */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs flex items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search transfers by transfer #, asset tag, or employee name..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
          />
        </div>
        <div className="text-xs text-slate-500 font-medium">
          Total Transfers: <strong className="text-slate-900">{filtered.length}</strong>
        </div>
      </div>

      {/* Transfers Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-600">
            <thead className="bg-slate-50 text-slate-700 uppercase tracking-wider font-semibold border-b border-slate-200 text-[11px]">
              <tr>
                <th className="px-4 py-3">Transfer #</th>
                <th className="px-4 py-3">Asset Item</th>
                <th className="px-4 py-3">Transfer Handover</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Reason</th>
                <th className="px-4 py-3">Condition</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium">
              {loading ? (
                <tr>
                  <td colSpan={7} className="text-center py-8 text-slate-400">
                    Loading transfers...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-8 text-slate-400">
                    No asset transfers recorded yet.
                  </td>
                </tr>
              ) : (
                filtered.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="px-4 py-3 font-mono font-bold text-slate-900">{t.transferNumber}</td>
                    <td className="px-4 py-3">
                      <div className="font-bold text-slate-900">{t.assetName}</div>
                      <div className="font-mono text-[10px] text-teal-600">{t.assetCode}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold text-slate-700">
                          {t.fromEmployeeName || 'Company Store'}
                        </span>
                        <ChevronRight className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                        <span className="font-bold text-teal-800">
                          {t.toEmployeeName || 'Company Store'}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-700">{t.transferDate}</td>
                    <td className="px-4 py-3 max-w-xs truncate text-slate-700">{t.reason}</td>
                    <td className="px-4 py-3">
                      <span className="bg-slate-100 text-slate-700 px-2 py-0.5 rounded text-[10px] font-bold">
                        {t.condition}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full text-[10px] font-bold border border-emerald-200">
                        {formatStatusLabel(t.status)}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Transfer Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Initiate Asset Custody Transfer"
        maxWidth="lg"
      >
        <form onSubmit={handleTransfer} className="space-y-4 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Select Asset to Transfer *</label>
            <select
              value={formData.assetId}
              onChange={(e) => handleSelectAsset(e.target.value)}
              required
              className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800"
            >
              <option value="">Select Asset</option>
              {assignedAssets.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.assetCode} — {a.assetName} (Current Custodian: {a.currentCustodianName || 'Store'})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Current Custodian (From)</label>
              <EmployeeSearchSelect
                employees={employeesList}
                value={formData.fromEmployeeId}
                onChange={(val) => setFormData({ ...formData, fromEmployeeId: val })}
                placeholder="Search custodian by ID or name..."
                emptyLabel="Company Store / None"
                allowClear
                size="sm"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">New Custodian (To)</label>
              <EmployeeSearchSelect
                employees={employeesList}
                value={formData.toEmployeeId}
                onChange={(val) => setFormData({ ...formData, toEmployeeId: val })}
                placeholder="Search new custodian by ID or name..."
                emptyLabel="Return to Company Store"
                allowClear
                size="sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Transfer Date *</label>
              <input
                type="date"
                value={formData.transferDate}
                onChange={(e) => setFormData({ ...formData, transferDate: e.target.value })}
                required
                className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Condition at Transfer</label>
              <select
                value={formData.condition}
                onChange={(e) => setFormData({ ...formData, condition: e.target.value as AssetCondition })}
                className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800"
              >
                <option value="EXCELLENT">EXCELLENT</option>
                <option value="GOOD">GOOD</option>
                <option value="FAIR">FAIR</option>
                <option value="POOR">POOR</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Transfer Reason / Business Justification *</label>
            <input
              type="text"
              placeholder="e.g. Employee role transition, site relocation to Port Qasim, or loan return"
              value={formData.reason}
              onChange={(e) => setFormData({ ...formData, reason: e.target.value })}
              required
              className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="px-4 py-2 border border-slate-200 text-slate-600 rounded-xl hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-teal-600 hover:bg-teal-500 text-white font-semibold rounded-xl cursor-pointer"
            >
              Execute Transfer
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
