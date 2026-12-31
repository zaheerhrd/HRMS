import React, { useState, useEffect } from 'react';
import {
  ArrowRightLeft,
  Building2,
  MapPin,
  Plus,
  Search,
  CheckCircle2,
  Clock,
  ArrowRight,
  Filter,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import type { EmployeeMovementRequest } from '../../types/movement.ts';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

interface TransfersViewProps {
  onOpenInitiateModal?: () => void;
}

export const TransfersView: React.FC<TransfersViewProps> = () => {
  const { authFetch } = useAuth();
  const { selectedCompanyId } = useCompany();

  const [transfers, setTransfers] = useState<EmployeeMovementRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [subType, setSubType] = useState<'ALL' | 'DEPARTMENT_TRANSFER' | 'PLANT_TRANSFER'>('ALL');
  const [searchTerm, setSearchTerm] = useState('');

  const fetchTransfers = async () => {
    if (!selectedCompanyId) return;
    try {
      setLoading(true);
      const res = await authFetch(`/api/movement/requests?companyId=${selectedCompanyId}`);
      if (res.ok) {
        const data: EmployeeMovementRequest[] = await res.json();
        const transferData = data.filter(
          (r) => r.movementType === 'DEPARTMENT_TRANSFER' || r.movementType === 'PLANT_TRANSFER'
        );
        setTransfers(transferData);
      }
    } catch (err) {
      console.error('Error fetching transfers:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTransfers();
  }, [selectedCompanyId]);

  const filtered = transfers.filter((t) => {
    const matchesType = subType === 'ALL' || t.movementType === subType;
    const term = searchTerm.toLowerCase();
    const matchesSearch =
      t.employeeName?.toLowerCase().includes(term) ||
      t.employeeCode?.toLowerCase().includes(term) ||
      t.currentLocationName?.toLowerCase().includes(term) ||
      t.proposedLocationName?.toLowerCase().includes(term);
    return matchesType && matchesSearch;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Organizational & Plant Transfers</h2>
          <p className="text-xs text-slate-500">
            Cross-department relocations, manufacturing plant reassignments, and office transfers
          </p>
        </div>

        {/* Sub-type filter buttons */}
        <div className="flex items-center bg-slate-100 p-1 rounded-xl text-xs font-semibold">
          <button
            onClick={() => setSubType('ALL')}
            className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
              subType === 'ALL' ? 'bg-white text-indigo-700 shadow-2xs font-bold' : 'text-slate-600'
            }`}
          >
            All Transfers ({transfers.length})
          </button>
          <button
            onClick={() => setSubType('DEPARTMENT_TRANSFER')}
            className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
              subType === 'DEPARTMENT_TRANSFER'
                ? 'bg-white text-indigo-700 shadow-2xs font-bold'
                : 'text-slate-600'
            }`}
          >
            Department Transfers
          </button>
          <button
            onClick={() => setSubType('PLANT_TRANSFER')}
            className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
              subType === 'PLANT_TRANSFER'
                ? 'bg-white text-indigo-700 shadow-2xs font-bold'
                : 'text-slate-600'
            }`}
          >
            Plant / Location Transfers
          </button>
        </div>
      </div>

      {/* Search */}
      <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-2xs">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search by employee name, location, or department..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs"
          />
        </div>
      </div>

      {/* Transfers Cards Grid */}
      {loading ? (
        <div className="p-12 text-center text-slate-400 text-xs">Loading transfer transactions...</div>
      ) : filtered.length === 0 ? (
        <div className="p-12 text-center text-slate-500 bg-white border border-slate-200 rounded-2xl">
          <ArrowRightLeft className="w-8 h-8 text-slate-300 mx-auto mb-2" />
          <p className="font-semibold text-sm">No transfer records found</p>
          <p className="text-xs text-slate-400 mt-1">Initiate a transfer from the Movement Requests screen.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((item) => (
            <div
              key={item.id}
              className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs hover:border-indigo-300 transition-all"
            >
              <div className="flex items-start justify-between pb-3 border-b border-slate-100 mb-3">
                <div>
                  <div className="text-[10px] font-mono font-bold text-indigo-600">{item.requestNumber}</div>
                  <h4 className="text-sm font-bold text-slate-900">{item.employeeName}</h4>
                  <span className="text-[11px] text-slate-400 font-mono">{item.employeeCode}</span>
                </div>
                <span
                  className={`px-2 py-0.5 text-[10px] font-extrabold uppercase rounded ${
                    item.status === 'IMPLEMENTED'
                      ? 'bg-blue-100 text-blue-800'
                      : item.status === 'APPROVED'
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {formatStatusLabel(item.status)}
                </span>
              </div>

              {/* Transfer Path Comparison */}
              <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 rounded-xl mb-3 text-xs">
                <div>
                  <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wide flex items-center gap-1">
                    <MapPin className="w-3 h-3" />
                    <span>Origin (From)</span>
                  </div>
                  <div className="font-bold text-slate-800 mt-1">
                    {item.currentDepartmentName || 'Department'}
                  </div>
                  <div className="text-[11px] text-slate-500">{item.currentLocationName || 'Location'}</div>
                </div>

                <div className="border-l border-slate-200 pl-3">
                  <div className="text-[10px] font-bold text-indigo-600 uppercase tracking-wide flex items-center gap-1">
                    <MapPin className="w-3 h-3" />
                    <span>Destination (To)</span>
                  </div>
                  <div className="font-bold text-indigo-900 mt-1">
                    {item.proposedDepartmentName || 'Department'}
                  </div>
                  <div className="text-[11px] text-indigo-700 font-medium">
                    {item.proposedLocationName || 'Location'}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between text-[11px] text-slate-500">
                <span>
                  Effective: <strong className="text-slate-700">{formatDate(item.effectiveDate)}</strong>
                </span>
                <span className="truncate max-w-[200px]" title={item.reason}>
                  {item.reason}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
