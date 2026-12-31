import React, { useState, useEffect } from 'react';
import {
  RotateCcw,
  Plus,
  Search,
  CheckCircle2,
  AlertTriangle,
  Package,
  Users,
  Calendar,
  FileCheck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { Asset, AssetReturn, AssetCondition } from '../../types/asset.ts';
import { Modal } from '../common/Modal.tsx';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const AssetReturnsView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompany } = useCompany();

  const [returnsList, setReturnsList] = useState<AssetReturn[]>([]);
  const [assignedAssets, setAssignedAssets] = useState<Asset[]>([]);
  const [employeesList, setEmployeesList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [formData, setFormData] = useState({
    assetId: '',
    employeeId: '',
    returnDate: new Date().toISOString().split('T')[0],
    returnReason: 'NORMAL' as 'SEPARATION' | 'TRANSFER' | 'REPLACEMENT' | 'REPAIR' | 'END_OF_NEED' | 'NORMAL',
    conditionAtReturn: 'GOOD' as AssetCondition,
    accessoriesReturned: 'All cables, charger, and carry case received intact.',
    missingItems: '',
    damageNoted: false,
    damageDeductionRequired: false,
    remarks: '',
  });

  const fetchData = async () => {
    if (!selectedCompany) return;
    try {
      setLoading(true);
      const compParam = `?companyId=${selectedCompany.id}`;
      const [rtnRes, astRes, empRes] = await Promise.all([
        authFetch(`/api/assets/returns/list${compParam}`),
        authFetch(`/api/assets${compParam}&status=ASSIGNED`),
        authFetch(`/api/employees${compParam}`),
      ]);

      if (rtnRes.ok) setReturnsList(await rtnRes.json());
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
      employeeId: selected?.currentCustodianEmployeeId || '',
      conditionAtReturn: selected?.condition || 'GOOD',
    }));
  };

  const handleReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCompany) return;
    if (!formData.assetId || !formData.employeeId) {
      return alert('Please select an assigned asset');
    }

    try {
      const res = await authFetch('/api/assets/returns', {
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
        alert(err.error || 'Failed to process asset return');
      }
    } catch (err: any) {
      alert(err.message);
    }
  };

  const filtered = returnsList.filter(
    (r) =>
      r.returnNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (r.assetName && r.assetName.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (r.assetCode && r.assetCode.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (r.employeeName && r.employeeName.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (r.employeeCode && r.employeeCode.toLowerCase().includes(searchTerm.toLowerCase()))
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            <RotateCcw className="w-5 h-5 text-teal-600" />
            <span>Asset Returns & Store Reintegration</span>
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Physical inspection, condition assessment, missing item logging, and return to company store.
          </p>
        </div>

        <button
          onClick={() => {
            const first = assignedAssets[0];
            setFormData({
              assetId: first?.id || '',
              employeeId: first?.currentCustodianEmployeeId || '',
              returnDate: new Date().toISOString().split('T')[0],
              returnReason: 'NORMAL',
              conditionAtReturn: 'GOOD',
              accessoriesReturned: 'All cables, charger, and carry case received intact.',
              missingItems: '',
              damageNoted: false,
              damageDeductionRequired: false,
              remarks: '',
            });
            setIsModalOpen(true);
          }}
          className="px-4 py-2 bg-teal-600 hover:bg-teal-500 text-white rounded-xl text-xs font-semibold shadow-xs flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Process Return</span>
        </button>
      </div>

      {/* Search */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs flex items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search returns by return #, asset tag, employee name..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
          />
        </div>
        <div className="text-xs text-slate-500 font-medium">
          Total Returns: <strong className="text-slate-900">{filtered.length}</strong>
        </div>
      </div>

      {/* Returns Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-600">
            <thead className="bg-slate-50 text-slate-700 uppercase tracking-wider font-semibold border-b border-slate-200 text-[11px]">
              <tr>
                <th className="px-4 py-3">Return #</th>
                <th className="px-4 py-3">Asset Item</th>
                <th className="px-4 py-3">Returning Employee</th>
                <th className="px-4 py-3">Return Date</th>
                <th className="px-4 py-3">Reason</th>
                <th className="px-4 py-3">Condition</th>
                <th className="px-4 py-3">Inspection Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium">
              {loading ? (
                <tr>
                  <td colSpan={7} className="text-center py-8 text-slate-400">
                    Loading returns...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-8 text-slate-400">
                    No asset return records found.
                  </td>
                </tr>
              ) : (
                filtered.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="px-4 py-3 font-mono font-bold text-slate-900">{r.returnNumber}</td>
                    <td className="px-4 py-3">
                      <div className="font-bold text-slate-900">{r.assetName}</div>
                      <div className="font-mono text-[10px] text-teal-600">
                        {r.assetCode} • {r.categoryName}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">{r.employeeName}</div>
                      <div className="font-mono text-[10px] text-slate-400">{r.employeeCode}</div>
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-700">{r.returnDate}</td>
                    <td className="px-4 py-3">
                      <span className="bg-slate-100 text-slate-700 px-2 py-0.5 rounded text-[10px] font-semibold">
                        {r.returnReason}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="bg-slate-100 text-slate-700 px-2 py-0.5 rounded text-[10px] font-bold">
                        {r.conditionAtReturn}
                      </span>
                      {r.damageNoted && (
                        <span className="ml-1 text-[9px] text-rose-600 font-bold bg-rose-50 px-1 rounded border border-rose-200">
                          Damage
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className="bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full text-[10px] font-bold border border-emerald-200">
                        {formatStatusLabel(r.status)}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Return Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Process Asset Return & Store Inspection"
        maxWidth="lg"
      >
        <form onSubmit={handleReturn} className="space-y-4 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Select Assigned Asset to Return *</label>
            <select
              value={formData.assetId}
              onChange={(e) => handleSelectAsset(e.target.value)}
              required
              className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800"
            >
              <option value="">Select Asset</option>
              {assignedAssets.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.assetCode} — {a.assetName} (Custodian: {a.currentCustodianName || 'Staff'})
                </option>
              ))}
            </select>
            {assignedAssets.length === 0 && (
              <p className="text-[10px] text-amber-600 mt-1">No assets are currently assigned to employees.</p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Return Date *</label>
              <input
                type="date"
                value={formData.returnDate}
                onChange={(e) => setFormData({ ...formData, returnDate: e.target.value })}
                required
                className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Return Reason *</label>
              <select
                value={formData.returnReason}
                onChange={(e) => setFormData({ ...formData, returnReason: e.target.value as any })}
                className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800"
              >
                <option value="NORMAL">Normal Return / Project Ended</option>
                <option value="SEPARATION">Employee Resignation / Separation</option>
                <option value="TRANSFER">Internal Transfer</option>
                <option value="REPLACEMENT">Replacement with Newer Asset</option>
                <option value="REPAIR">Sent for Repair</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Physical Condition at Return</label>
              <select
                value={formData.conditionAtReturn}
                onChange={(e) => setFormData({ ...formData, conditionAtReturn: e.target.value as AssetCondition })}
                className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800"
              >
                <option value="EXCELLENT">EXCELLENT (Like new, clean)</option>
                <option value="GOOD">GOOD (Normal wear & tear)</option>
                <option value="FAIR">FAIR (Noticeable scuffs, working)</option>
                <option value="POOR">POOR (Needs deep cleaning / repair)</option>
                <option value="DAMAGED">DAMAGED (Cracked screen / defective)</option>
                <option value="NON_FUNCTIONAL">NON_FUNCTIONAL (Dead on arrival)</option>
              </select>
            </div>

            <div className="flex flex-col justify-end">
              <label className="flex items-center gap-2 text-rose-700 font-semibold cursor-pointer mb-2">
                <input
                  type="checkbox"
                  checked={formData.damageNoted}
                  onChange={(e) => setFormData({ ...formData, damageNoted: e.target.checked })}
                  className="rounded text-rose-600 focus:ring-rose-500"
                />
                <span>Damage or Missing Items Noted</span>
              </label>
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Accessories Returned</label>
            <input
              type="text"
              placeholder="e.g. Charger, HDMI cable, laptop sleeve, mouse, vehicle keys"
              value={formData.accessoriesReturned}
              onChange={(e) => setFormData({ ...formData, accessoriesReturned: e.target.value })}
              className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800"
            />
          </div>

          {formData.damageNoted && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl space-y-2">
              <span className="text-[10px] font-bold text-rose-800 uppercase tracking-wider block">
                Damage Inspection Notes
              </span>
              <input
                type="text"
                placeholder="Describe physical defects, cracked screen, water damage, or missing components..."
                value={formData.missingItems}
                onChange={(e) => setFormData({ ...formData, missingItems: e.target.value })}
                className="w-full px-2.5 py-1 bg-white border border-rose-300 rounded-lg text-xs"
              />
            </div>
          )}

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
              disabled={assignedAssets.length === 0}
              className="px-4 py-2 bg-teal-600 hover:bg-teal-500 text-white font-semibold rounded-xl cursor-pointer disabled:opacity-50"
            >
              Accept Return into Store
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
