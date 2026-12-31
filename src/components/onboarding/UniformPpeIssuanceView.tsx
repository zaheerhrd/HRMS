import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { OnboardingRecord } from '../../types/onboarding.ts';
import { Modal } from '../common/Modal.tsx';
import {
  ShieldAlert,
  HardHat,
  Plus,
  Search,
  CheckCircle2,
  Package,
} from 'lucide-react';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const UniformPpeIssuanceView: React.FC = () => {
  const { authFetch } = useAuth();
  const { activeCompany } = useCompany();

  const [ppeList, setPpeList] = useState<any[]>([]);
  const [records, setRecords] = useState<OnboardingRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  // Add PPE Modal
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [selectedOnboardingId, setSelectedOnboardingId] = useState('');
  const [itemType, setItemType] = useState('Safety Shoes');
  const [itemName, setItemName] = useState('Steel Toe Safety Shoes (Grade S3)');
  const [sizeSpec, setSizeSpec] = useState('Size 42 / 9');
  const [quantity, setQuantity] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fetchData = async () => {
    try {
      setLoading(true);
      const q = activeCompany ? `?companyId=${activeCompany.id}` : '';
      const [pRes, rRes] = await Promise.all([
        authFetch(`/api/onboarding/uniform-ppe`),
        authFetch(`/api/onboarding/records${q}`),
      ]);
      if (pRes.ok) setPpeList(await pRes.json());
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

  const handleCreatePpe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOnboardingId || !itemName.trim()) return;
    setIsSubmitting(true);
    try {
      const res = await authFetch('/api/onboarding/uniform-ppe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          onboardingId: selectedOnboardingId,
          itemType,
          itemName,
          sizeSpec,
          quantity: Number(quantity) || 1,
        }),
      });

      if (res.ok) {
        setIsAddOpen(false);
        fetchData();
      } else {
        alert('Failed to issue uniform/PPE');
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const filteredPpe = ppeList.filter(
    (p) =>
      p.itemName.toLowerCase().includes(search.toLowerCase()) ||
      p.itemType.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <HardHat className="w-5 h-5 text-amber-500" />
            <h2 className="text-base font-bold text-slate-900">Uniform & PPE Safety Gear Issuance</h2>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Track issuance of official factory uniforms, protective helmets, steel-toe shoes, safety goggles, and high-visibility vests.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsAddOpen(true)}
          className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-xs"
        >
          <Plus className="w-4 h-4" />
          <span>Issue Uniform / PPE</span>
        </button>
      </div>

      {/* Search */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search uniform & safety gear by type or item name..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white focus:outline-indigo-500"
          />
        </div>
      </div>

      {/* PPE Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 text-[10px] uppercase border-b border-slate-200 font-semibold">
              <tr>
                <th className="p-3.5">Gear / Uniform Item</th>
                <th className="p-3.5">Equipment Type</th>
                <th className="p-3.5">Size / Spec</th>
                <th className="p-3.5">Quantity</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5">Acknowledged</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-slate-400">Loading equipment...</td>
                </tr>
              ) : filteredPpe.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-slate-400">No gear issued yet.</td>
                </tr>
              ) : (
                filteredPpe.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="p-3.5 font-bold text-slate-900">{p.itemName}</td>
                    <td className="p-3.5 font-semibold text-slate-700">{p.itemType}</td>
                    <td className="p-3.5 font-mono text-[11px] text-slate-600">{p.sizeSpec || 'Standard'}</td>
                    <td className="p-3.5 font-bold text-slate-900">{p.quantity}</td>
                    <td className="p-3.5">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800">
                        {formatStatusLabel(p.status)}
                      </span>
                    </td>
                    <td className="p-3.5">
                      {p.acknowledgedByEmployee ? (
                        <span className="text-emerald-700 font-semibold flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Acknowledged</span>
                        </span>
                      ) : (
                        <span className="text-slate-400 italic">Issued</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal */}
      <Modal isOpen={isAddOpen} onClose={() => setIsAddOpen(false)} title="Issue Uniform or PPE Safety Item" maxWidth="md">
        <form onSubmit={handleCreatePpe} className="space-y-4 text-xs">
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

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Equipment Type *</label>
              <select
                value={itemType}
                onChange={(e) => {
                  setItemType(e.target.value);
                  if (e.target.value === 'Safety Shoes') setItemName('Steel Toe Safety Shoes (Grade S3)');
                  else if (e.target.value === 'Helmet') setItemName('Industrial Hard Hat Helmet');
                  else if (e.target.value === 'Uniform') setItemName('Corporate / Factory Uniform Set');
                  else if (e.target.value === 'High-Vis Vest') setItemName('Reflective Safety Vest');
                }}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white"
              >
                <option value="Uniform">Company Uniform</option>
                <option value="Safety Shoes">Safety Shoes</option>
                <option value="Helmet">Safety Helmet</option>
                <option value="High-Vis Vest">High-Visibility Vest</option>
                <option value="Gloves">Industrial Safety Gloves</option>
                <option value="Safety Goggles">Safety Goggles</option>
                <option value="Ear Protection">Ear Protection Muffs</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Item Title *</label>
              <input
                type="text"
                required
                value={itemName}
                onChange={(e) => setItemName(e.target.value)}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Size / Specification</label>
              <input
                type="text"
                placeholder="e.g. L, XL, 42, 44"
                value={sizeSpec}
                onChange={(e) => setSizeSpec(e.target.value)}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Quantity</label>
              <input
                type="number"
                min={1}
                value={quantity}
                onChange={(e) => setQuantity(Number(e.target.value))}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white"
              />
            </div>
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
              {isSubmitting ? 'Recording...' : 'Confirm Issuance'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
