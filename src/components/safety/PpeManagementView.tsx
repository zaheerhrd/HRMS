import React, { useState } from 'react';
import {
  HardHat,
  Plus,
  Search,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Barcode,
  Calendar,
  User,
  Shield,
  Layers,
} from 'lucide-react';
import { PpeAssignment } from '../../types/safety';
import { formatDate } from '../../utils/dateUtils';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

interface PpeManagementViewProps {
  assignments: PpeAssignment[];
  loading: boolean;
  onRefresh: () => void;
  onOpenIssuePpe: () => void;
}

export const PpeManagementView: React.FC<PpeManagementViewProps> = ({
  assignments,
  loading,
  onRefresh,
  onOpenIssuePpe,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');

  const filtered = assignments.filter((a) => {
    const matchesSearch =
      (a.employeeName?.toLowerCase().includes(searchTerm.toLowerCase()) ?? false) ||
      (a.employeeCode?.toLowerCase().includes(searchTerm.toLowerCase()) ?? false) ||
      a.itemName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (a.assetSerialNumber?.toLowerCase().includes(searchTerm.toLowerCase()) ?? false);

    if (!matchesSearch) return false;
    if (categoryFilter !== 'ALL' && a.ppeCategory !== categoryFilter) return false;
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            <HardHat className="h-6 w-6 text-amber-600" />
            Personal Protective Equipment (PPE) Issuance & Tracking
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Integrated with Asset Management. Serialized barcode assets and consumable plant safety gear.
          </p>
        </div>
        <button
          onClick={onOpenIssuePpe}
          className="inline-flex items-center gap-2 rounded-lg bg-amber-600 px-4 py-2 text-xs font-semibold text-white shadow hover:bg-amber-700 transition"
        >
          <Plus className="h-4 w-4" />
          Issue Safety Gear (PPE)
        </button>
      </div>

      {/* Asset Module Integration Notice */}
      <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-xs text-amber-900 flex items-start gap-3">
        <Barcode className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p className="font-bold">Asset Master Linkage for High-Value Safety Equipment:</p>
          <p className="text-amber-800/90 leading-relaxed">
            Serialized items (e.g. 3M Peltor industrial earmuffs, multi-gas detectors, breathing apparatus) are registered directly with unique asset barcodes. Non-serialized consumable gear (Kevlar sleeves, nitrile gloves, earplugs) follow automated replacement cycles based on wear conditions.
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search by worker, item name, barcode, or dept..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full rounded-lg border border-slate-300 pl-9 pr-4 py-2 text-xs focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {['ALL', 'FOOT_SAFETY', 'HEARING', 'BODY_HEAT_RESISTANT', 'EYE_FACE'].map((cat) => (
            <button
              key={cat}
              onClick={() => setCategoryFilter(cat)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                categoryFilter === cat
                  ? 'bg-amber-700 text-white shadow-sm'
                  : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              {formatStatusLabel(cat)}
            </button>
          ))}
        </div>
      </div>

      {/* PPE Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <table className="min-w-full divide-y divide-slate-200 text-left">
          <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
            <tr>
              <th className="px-4 py-3">Equipment / Category</th>
              <th className="px-4 py-3">Assigned Worker</th>
              <th className="px-4 py-3">Asset Serial / Barcode</th>
              <th className="px-4 py-3">Issue Date</th>
              <th className="px-4 py-3">Replacement Due</th>
              <th className="px-4 py-3">Condition & Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-xs text-slate-700">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                  No PPE assignments found.
                </td>
              </tr>
            ) : (
              filtered.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50/70 transition">
                  <td className="px-4 py-3 align-top">
                    <p className="font-bold text-slate-900">{item.itemName}</p>
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600 font-medium">
                      {item.ppeCategory.replace(/_/g, ' ')} {item.sizeSpecification && `• Size: ${item.sizeSpecification}`}
                    </span>
                  </td>
                  <td className="px-4 py-3 align-top">
                    <p className="font-bold text-slate-900">{item.employeeName || 'Factory Operator'}</p>
                    <p className="text-[11px] text-slate-500">{item.employeeCode} • {item.departmentName || 'Operations'}</p>
                  </td>
                  <td className="px-4 py-3 align-top font-mono">
                    {item.isSerialized && item.assetSerialNumber ? (
                      <span className="inline-flex items-center gap-1 rounded bg-indigo-50 border border-indigo-200 px-2 py-0.5 text-[11px] font-bold text-indigo-700">
                        <Barcode className="h-3 w-3" />
                        {item.assetSerialNumber}
                      </span>
                    ) : (
                      <span className="text-slate-400 italic">Consumable Batch</span>
                    )}
                  </td>
                  <td className="px-4 py-3 align-top font-mono text-slate-700">
                    {formatDate(item.issueDate)}
                  </td>
                  <td className="px-4 py-3 align-top font-mono">
                    <span className="text-amber-800 font-semibold">
                      {item.expectedReplacementDate ? formatDate(item.expectedReplacementDate) : 'N/A'}
                    </span>
                  </td>
                  <td className="px-4 py-3 align-top">
                    <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                      {formatStatusLabel(item.status)}
                    </span>
                    <p className="text-[10px] text-slate-400 mt-0.5">Condition: {item.itemCondition}</p>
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
