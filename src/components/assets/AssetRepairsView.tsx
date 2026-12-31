import React, { useState, useEffect } from 'react';
import {
  Wrench,
  Plus,
  Search,
  Filter,
  CheckCircle2,
  Clock,
  AlertCircle,
  FileText,
  DollarSign,
  Building2,
  Check,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { Asset, AssetRepair } from '../../types/asset.ts';
import { Modal } from '../common/Modal.tsx';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const AssetRepairsView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompany } = useCompany();

  const [repairs, setRepairs] = useState<AssetRepair[]>([]);
  const [allAssets, setAllAssets] = useState<Asset[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [formData, setFormData] = useState({
    assetId: '',
    problemDescription: '',
    reportedDate: new Date().toISOString().split('T')[0],
    vendorTechnician: '',
    estimatedCost: '',
    warrantyClaim: false,
    partsReplaced: '',
    remarks: '',
  });

  const fetchData = async () => {
    if (!selectedCompany) return;
    try {
      setLoading(true);
      const compParam = `?companyId=${selectedCompany.id}`;
      const [repRes, astRes] = await Promise.all([
        authFetch(`/api/assets/repairs/list${compParam}`),
        authFetch(`/api/assets${compParam}`),
      ]);

      if (repRes.ok) setRepairs(await repRes.json());
      if (astRes.ok) setAllAssets(await astRes.json());
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [selectedCompany]);

  const handleCreateRepair = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCompany) return;
    if (!formData.assetId || !formData.problemDescription) {
      return alert('Asset and problem description are required');
    }

    try {
      const res = await authFetch('/api/assets/repairs', {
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
        alert(err.error || 'Failed to create repair ticket');
      }
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleMarkComplete = async (id: string) => {
    if (!confirm('Mark this repair complete and return asset to available store?')) return;
    try {
      const res = await authFetch(`/api/assets/repairs/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: 'REPAIRED',
          repairEndDate: new Date().toISOString().split('T')[0],
          conditionAfterRepair: 'GOOD',
        }),
      });
      if (res.ok) fetchData();
    } catch (err) {
      console.error(err);
    }
  };

  const filtered = repairs.filter(
    (r) =>
      r.repairNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (r.assetName && r.assetName.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (r.assetCode && r.assetCode.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (r.vendorTechnician && r.vendorTechnician.toLowerCase().includes(searchTerm.toLowerCase()))
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            <Wrench className="w-5 h-5 text-teal-600" />
            <span>Repairs & Maintenance Management</span>
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Track equipment servicing, vendor maintenance contracts, warranty claims, and parts replacement.
          </p>
        </div>

        <button
          onClick={() => {
            const first = allAssets[0];
            setFormData({
              assetId: first?.id || '',
              problemDescription: '',
              reportedDate: new Date().toISOString().split('T')[0],
              vendorTechnician: '',
              estimatedCost: '',
              warrantyClaim: false,
              partsReplaced: '',
              remarks: '',
            });
            setIsModalOpen(true);
          }}
          className="px-4 py-2 bg-teal-600 hover:bg-teal-500 text-white rounded-xl text-xs font-semibold shadow-xs flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>New Repair Ticket</span>
        </button>
      </div>

      {/* Search */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs flex items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search repairs by ticket #, asset tag, vendor..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
          />
        </div>
        <div className="text-xs text-slate-500 font-medium">
          Total Repair Tickets: <strong className="text-slate-900">{filtered.length}</strong>
        </div>
      </div>

      {/* Repairs Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-600">
            <thead className="bg-slate-50 text-slate-700 uppercase tracking-wider font-semibold border-b border-slate-200 text-[11px]">
              <tr>
                <th className="px-4 py-3">Repair #</th>
                <th className="px-4 py-3">Asset Item</th>
                <th className="px-4 py-3">Problem Description</th>
                <th className="px-4 py-3">Vendor / Service Center</th>
                <th className="px-4 py-3">Reported On</th>
                <th className="px-4 py-3">Est. Cost</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium">
              {loading ? (
                <tr>
                  <td colSpan={8} className="text-center py-8 text-slate-400">
                    Loading repair records...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="text-center py-8 text-slate-400">
                    No active repairs on record.
                  </td>
                </tr>
              ) : (
                filtered.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="px-4 py-3 font-mono font-bold text-slate-900">{r.repairNumber}</td>
                    <td className="px-4 py-3">
                      <div className="font-bold text-slate-900">{r.assetName}</div>
                      <div className="font-mono text-[10px] text-teal-600">{r.assetCode}</div>
                    </td>
                    <td className="px-4 py-3 max-w-xs truncate text-slate-800">{r.problemDescription}</td>
                    <td className="px-4 py-3 text-slate-700">{r.vendorTechnician || 'In-House Technical Team'}</td>
                    <td className="px-4 py-3 font-mono text-slate-700">{formatDate(r.reportedDate)}</td>
                    <td className="px-4 py-3 font-mono font-semibold text-slate-900">
                      Rs. {Number(r.estimatedCost || 0).toLocaleString()}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          r.status === 'REPAIRED'
                            ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                            : 'bg-amber-100 text-amber-800 border-amber-200'
                        }`}
                      >
                        {formatStatusLabel(r.status)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {r.status !== 'REPAIRED' && (
                        <button
                          onClick={() => handleMarkComplete(r.id)}
                          className="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-semibold rounded-lg text-xs cursor-pointer inline-flex items-center gap-1"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Mark Fixed</span>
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

      {/* Repair Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Open Asset Repair Ticket"
        maxWidth="lg"
      >
        <form onSubmit={handleCreateRepair} className="space-y-4 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Select Asset to Repair *</label>
            <select
              value={formData.assetId}
              onChange={(e) => setFormData({ ...formData, assetId: e.target.value })}
              required
              className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800"
            >
              <option value="">Select Asset</option>
              {allAssets.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.assetCode} — {a.assetName} (Status: {formatStatusLabel(a.status)})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Reported Date *</label>
              <input
                type="date"
                value={formData.reportedDate}
                onChange={(e) => setFormData({ ...formData, reportedDate: e.target.value })}
                required
                className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Vendor / Technician</label>
              <input
                type="text"
                placeholder="e.g. Inbox Authorized Service / In-House"
                value={formData.vendorTechnician}
                onChange={(e) => setFormData({ ...formData, vendorTechnician: e.target.value })}
                className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Estimated Repair Cost (PKR)</label>
              <input
                type="number"
                placeholder="0.00"
                value={formData.estimatedCost}
                onChange={(e) => setFormData({ ...formData, estimatedCost: e.target.value })}
                className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800"
              />
            </div>

            <div className="flex flex-col justify-end">
              <label className="flex items-center gap-2 text-slate-700 font-semibold cursor-pointer mb-2">
                <input
                  type="checkbox"
                  checked={formData.warrantyClaim}
                  onChange={(e) => setFormData({ ...formData, warrantyClaim: e.target.checked })}
                  className="rounded text-teal-600 focus:ring-teal-500"
                />
                <span>Eligible for Warranty Claim</span>
              </label>
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Problem Description *</label>
            <textarea
              rows={2}
              placeholder="Detailed description of hardware malfunction, noise, display error, or component failure"
              value={formData.problemDescription}
              onChange={(e) => setFormData({ ...formData, problemDescription: e.target.value })}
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
              Dispatch for Repair
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
