import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { OnboardingRecord } from '../../types/onboarding.ts';
import { Modal } from '../common/Modal.tsx';
import {
  Package,
  Laptop,
  Smartphone,
  HardDrive,
  Key,
  Plus,
  Search,
  CheckCircle2,
  Tag,
} from 'lucide-react';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const AssetsIssuanceView: React.FC = () => {
  const { authFetch } = useAuth();
  const { activeCompany } = useCompany();

  const [assets, setAssets] = useState<any[]>([]);
  const [records, setRecords] = useState<OnboardingRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  // Add Asset Modal
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [selectedOnboardingId, setSelectedOnboardingId] = useState('');
  const [assetCategory, setAssetCategory] = useState('Laptop');
  const [itemName, setItemName] = useState('');
  const [specifications, setSpecifications] = useState('');
  const [serialNumber, setSerialNumber] = useState('');
  const [assetTag, setAssetTag] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fetchData = async () => {
    try {
      setLoading(true);
      const q = activeCompany ? `?companyId=${activeCompany.id}` : '';
      const [aRes, rRes] = await Promise.all([
        authFetch(`/api/onboarding/assets`),
        authFetch(`/api/onboarding/records${q}`),
      ]);
      if (aRes.ok) setAssets(await aRes.json());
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

  const handleCreateAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOnboardingId || !itemName.trim()) return;
    setIsSubmitting(true);
    try {
      const res = await authFetch('/api/onboarding/assets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          onboardingId: selectedOnboardingId,
          assetCategory,
          itemName,
          specifications,
          serialNumber,
          assetTag,
        }),
      });

      if (res.ok) {
        setIsAddOpen(false);
        setItemName('');
        setSpecifications('');
        setSerialNumber('');
        setAssetTag('');
        fetchData();
      } else {
        alert('Failed to record asset request');
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUpdateStatus = async (assetId: string, status: string) => {
    try {
      const res = await authFetch(`/api/onboarding/assets/${assetId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status,
          acknowledgedByEmployee: status === 'ISSUED',
        }),
      });
      if (res.ok) {
        fetchData();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const filteredAssets = assets.filter(
    (a) =>
      a.itemName.toLowerCase().includes(search.toLowerCase()) ||
      a.assetCategory.toLowerCase().includes(search.toLowerCase()) ||
      (a.serialNumber && a.serialNumber.toLowerCase().includes(search.toLowerCase())) ||
      (a.assetTag && a.assetTag.toLowerCase().includes(search.toLowerCase()))
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Package className="w-5 h-5 text-indigo-600" />
            <h2 className="text-base font-bold text-slate-900">Physical Company Assets Issuance</h2>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Provision, track serial numbers/asset tags, and record employee sign-offs for company equipment.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsAddOpen(true)}
          className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-xs"
        >
          <Plus className="w-4 h-4" />
          <span>Issue New Asset</span>
        </button>
      </div>

      {/* Search */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search assets by item name, tag, category, or serial number..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white focus:outline-indigo-500"
          />
        </div>
      </div>

      {/* Assets Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 text-[10px] uppercase border-b border-slate-200 font-semibold">
              <tr>
                <th className="p-3.5">Asset Item</th>
                <th className="p-3.5">Category</th>
                <th className="p-3.5">Asset Tag</th>
                <th className="p-3.5">Serial Number</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5">Employee Acknowledged</th>
                <th className="p-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-slate-400">Loading company assets...</td>
                </tr>
              ) : filteredAssets.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-slate-400">No assets issued yet.</td>
                </tr>
              ) : (
                filteredAssets.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50">
                    <td className="p-3.5 font-bold text-slate-900">
                      <div>{a.itemName}</div>
                      {a.specifications && (
                        <div className="text-[10px] text-slate-400 font-normal">{a.specifications}</div>
                      )}
                    </td>
                    <td className="p-3.5 font-medium text-slate-700">{a.assetCategory}</td>
                    <td className="p-3.5 font-mono text-[11px] font-semibold text-indigo-700">
                      {a.assetTag || 'Pending Tag'}
                    </td>
                    <td className="p-3.5 font-mono text-[11px] text-slate-600">
                      {a.serialNumber || 'N/A'}
                    </td>
                    <td className="p-3.5">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          a.status === 'ISSUED'
                            ? 'bg-emerald-100 text-emerald-800'
                            : a.status === 'APPROVED'
                            ? 'bg-indigo-100 text-indigo-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {formatStatusLabel(a.status)}
                      </span>
                    </td>
                    <td className="p-3.5">
                      {a.acknowledgedByEmployee ? (
                        <span className="text-emerald-700 font-semibold flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Signed</span>
                        </span>
                      ) : (
                        <span className="text-slate-400 italic">Pending Signature</span>
                      )}
                    </td>
                    <td className="p-3.5 text-right space-x-1">
                      {a.status !== 'ISSUED' && (
                        <button
                          type="button"
                          onClick={() => handleUpdateStatus(a.id, 'ISSUED')}
                          className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-[10px] font-semibold"
                        >
                          Mark Issued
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

      {/* ISSUE ASSET MODAL */}
      <Modal isOpen={isAddOpen} onClose={() => setIsAddOpen(false)} title="Issue Company Physical Asset" maxWidth="lg">
        <form onSubmit={handleCreateAsset} className="space-y-4 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Assign to Candidate / Employee *</label>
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

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Asset Category *</label>
              <select
                value={assetCategory}
                onChange={(e) => setAssetCategory(e.target.value)}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white"
              >
                <option value="Laptop">Laptop / Notebook</option>
                <option value="Desktop">Desktop Workstation</option>
                <option value="Mobile">Mobile Smartphone</option>
                <option value="SIM">Corporate SIM Card</option>
                <option value="Access Key">Physical Access Key / FOB</option>
                <option value="Tools">Tool Kit / Equipment</option>
                <option value="Other">Other Hardware</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Item Title / Model *</label>
              <input
                type="text"
                required
                placeholder="e.g. Dell Latitude 5420 i7 / iPhone 13"
                value={itemName}
                onChange={(e) => setItemName(e.target.value)}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Asset Tag Number</label>
              <input
                type="text"
                placeholder="e.g. AST-2026-0042"
                value={assetTag}
                onChange={(e) => setAssetTag(e.target.value)}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Serial Number</label>
              <input
                type="text"
                placeholder="e.g. 5CD1234XYZ"
                value={serialNumber}
                onChange={(e) => setSerialNumber(e.target.value)}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Hardware Specifications</label>
            <textarea
              rows={2}
              placeholder="RAM, SSD size, accessories included (charger, bag, mouse)..."
              value={specifications}
              onChange={(e) => setSpecifications(e.target.value)}
              className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white"
            />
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
              {isSubmitting ? 'Recording...' : 'Register Asset Issuance'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
