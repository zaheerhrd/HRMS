import React, { useState } from 'react';
import {
  HeartPulse,
  Plus,
  Search,
  Package,
  Calendar,
  MapPin,
  User,
  ShieldCheck,
  AlertTriangle,
  Clock,
  Eye,
  CheckCircle2,
  XCircle,
  FileText,
  Activity,
  Layers,
} from 'lucide-react';
import { FirstAidStation, FirstAidSupply, FirstAidIncidentLog } from '../../types/safety';
import { formatDate } from '../../utils/dateUtils';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

interface FirstAidManagementViewProps {
  stations: FirstAidStation[];
  logs: FirstAidIncidentLog[];
  loading: boolean;
  onRefresh: () => void;
  onOpenLogFirstAid: () => void;
  onOpenAddStation: () => void;
}

export const FirstAidManagementView: React.FC<FirstAidManagementViewProps> = ({
  stations,
  logs,
  loading,
  onRefresh,
  onOpenLogFirstAid,
  onOpenAddStation,
}) => {
  const [activeTab, setActiveTab] = useState<'stations' | 'logs'>('stations');
  const [selectedStation, setSelectedStation] = useState<FirstAidStation | null>(null);
  const [stationSupplies, setStationSupplies] = useState<FirstAidSupply[]>([]);
  const [loadingSupplies, setLoadingSupplies] = useState(false);
  const [supplyModalOpen, setSupplyModalOpen] = useState(false);

  const viewStationSupplies = async (st: FirstAidStation) => {
    setSelectedStation(st);
    setLoadingSupplies(true);
    setSupplyModalOpen(true);
    try {
      const res = await fetch(`/api/safety/first-aid-stations/${st.id}/supplies`);
      const data = await res.json();
      if (data.success) {
        setStationSupplies(data.supplies);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingSupplies(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            <HeartPulse className="h-6 w-6 text-teal-600" />
            First Aid Stations, Kit Inventory & Treatment Logs
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Certified first aider network, wall-mounted first aid stations, supply replenishment, and emergency treatments.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={onOpenAddStation}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
          >
            <Plus className="h-4 w-4" />
            Add Station
          </button>
          <button
            onClick={onOpenLogFirstAid}
            className="inline-flex items-center gap-2 rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white shadow hover:bg-teal-700 transition"
          >
            <Plus className="h-4 w-4" />
            Log First Aid Treatment
          </button>
        </div>
      </div>

      {/* View Tabs */}
      <div className="flex border-b border-slate-200">
        <button
          onClick={() => setActiveTab('stations')}
          className={`flex items-center gap-2 border-b-2 py-2.5 px-4 text-xs font-semibold transition ${
            activeTab === 'stations'
              ? 'border-teal-600 text-teal-700'
              : 'border-transparent text-slate-500 hover:text-slate-700'
          }`}
        >
          <Package className="h-4 w-4" />
          First Aid Stations & Boxes ({stations.length})
        </button>
        <button
          onClick={() => setActiveTab('logs')}
          className={`flex items-center gap-2 border-b-2 py-2.5 px-4 text-xs font-semibold transition ${
            activeTab === 'logs'
              ? 'border-teal-600 text-teal-700'
              : 'border-transparent text-slate-500 hover:text-slate-700'
          }`}
        >
          <Activity className="h-4 w-4" />
          Treatment Register & Supplies Log ({logs.length})
        </button>
      </div>

      {/* Tab 1: Stations */}
      {activeTab === 'stations' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {stations.map((st) => (
            <div
              key={st.id}
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm hover:border-teal-500 transition space-y-4"
            >
              <div className="flex items-start justify-between">
                <div>
                  <span className="font-mono text-xs font-bold text-teal-800 bg-teal-50 px-2 py-0.5 rounded border border-teal-200">
                    {st.stationCode}
                  </span>
                  <h3 className="font-bold text-slate-900 text-sm mt-1.5">{st.stationName}</h3>
                </div>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    st.boxStatus === 'OPERATIONAL'
                      ? 'bg-emerald-100 text-emerald-800'
                      : st.boxStatus === 'LOW_STOCK'
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-rose-100 text-rose-800'
                  }`}
                >
                  {formatStatusLabel(st.boxStatus)}
                </span>
              </div>

              <div className="space-y-1.5 text-xs text-slate-600">
                <p className="flex items-center gap-1.5 text-slate-700 font-medium">
                  <MapPin className="h-3.5 w-3.5 text-teal-600" />
                  {st.exactLocation}
                </p>
                <p className="flex items-center gap-1.5 text-slate-600">
                  <User className="h-3.5 w-3.5 text-slate-400" />
                  Focal Rescuer: <strong>{st.focalFirstAiderName || 'Shift First Aider'}</strong> ({st.trainedPersonnelCount} trained)
                </p>
              </div>

              {/* Badges: Eyewash, Stretcher, Oxygen */}
              <div className="flex flex-wrap gap-1.5 pt-1">
                {st.hasEyewash && (
                  <span className="rounded bg-cyan-50 border border-cyan-200 px-2 py-0.5 text-[10px] font-semibold text-cyan-800 flex items-center gap-1">
                    <Eye className="h-3 w-3" /> Eyewash Station
                  </span>
                )}
                {st.hasStretcher && (
                  <span className="rounded bg-slate-100 border border-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                    Emergency Stretcher
                  </span>
                )}
                {st.hasOxygenCylinder && (
                  <span className="rounded bg-blue-50 border border-blue-200 px-2 py-0.5 text-[10px] font-semibold text-blue-800">
                    Oxygen Cylinder
                  </span>
                )}
              </div>

              {/* Inspection info & actions */}
              <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                <span className="text-slate-500 text-[11px]">
                  Next Due: {st.nextInspectionDueDate ? formatDate(st.nextInspectionDueDate) : 'Within 30d'}
                </span>
                <button
                  onClick={() => viewStationSupplies(st)}
                  className="rounded-lg bg-teal-50 border border-teal-200 px-2.5 py-1 text-xs font-semibold text-teal-700 hover:bg-teal-100 transition"
                >
                  Manage Supplies
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Tab 2: Treatment Register Logs */}
      {activeTab === 'logs' && (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <table className="min-w-full divide-y divide-slate-200 text-left">
            <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3">Date / Time</th>
                <th className="px-4 py-3">Patient Name & Type</th>
                <th className="px-4 py-3">Complaint / Injury</th>
                <th className="px-4 py-3">First Aid Administered</th>
                <th className="px-4 py-3">Supplies Consumed</th>
                <th className="px-4 py-3">First Aider / Referral</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-xs text-slate-700">
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                    No first aid incident logs recorded yet.
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70 transition">
                    <td className="px-4 py-3 font-mono">
                      <span className="font-semibold text-slate-900">{formatDate(log.treatmentDate)}</span>
                      <p className="text-[11px] text-slate-500">{log.treatmentTime}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-bold text-slate-900">{log.personName}</p>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600">
                        {log.personType}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-800 max-w-xs">
                      {log.natureOfComplaint}
                    </td>
                    <td className="px-4 py-3 text-slate-700 max-w-xs">
                      {log.firstAidAdministered}
                    </td>
                    <td className="px-4 py-3 text-[11px] text-slate-500">
                      {log.suppliesConsumed || 'Standard dressing kit'}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{log.administeredBy}</p>
                      {log.referredToDoctor ? (
                        <span className="text-rose-600 font-bold text-[10px]">
                          Referred to Panel Doctor
                        </span>
                      ) : (
                        <span className="text-emerald-700 font-medium text-[10px]">
                          Resumed Shift Duty
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Supplies Inspection Modal */}
      {supplyModalOpen && selectedStation && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-2xl rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 bg-teal-50 px-6 py-4">
              <div>
                <h3 className="font-bold text-slate-900 text-sm">
                  First Aid Kit Supplies — {selectedStation.stationName}
                </h3>
                <p className="text-xs text-teal-800 font-mono">{selectedStation.stationCode} • {selectedStation.exactLocation}</p>
              </div>
              <button
                onClick={() => setSupplyModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <XCircle className="h-5 w-5" />
              </button>
            </div>

            <div className="p-6 max-h-[60vh] overflow-y-auto text-xs space-y-3">
              {loadingSupplies ? (
                <p className="text-center text-slate-400 py-6">Loading supplies...</p>
              ) : stationSupplies.length === 0 ? (
                <p className="text-center text-slate-400 py-6">No supplies registered for this station yet.</p>
              ) : (
                <table className="min-w-full divide-y divide-slate-200">
                  <thead className="bg-slate-50 text-[10px] font-bold uppercase text-slate-500">
                    <tr>
                      <th className="px-3 py-2 text-left">Item Name</th>
                      <th className="px-3 py-2 text-left">Category</th>
                      <th className="px-3 py-2 text-center">Current Qty</th>
                      <th className="px-3 py-2 text-center">Min Required</th>
                      <th className="px-3 py-2 text-left">Expiry Date</th>
                      <th className="px-3 py-2 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {stationSupplies.map((item) => (
                      <tr key={item.id} className="hover:bg-slate-50">
                        <td className="px-3 py-2 font-semibold text-slate-800">{item.itemName}</td>
                        <td className="px-3 py-2 text-slate-500">{formatStatusLabel(item.category)}</td>
                        <td className="px-3 py-2 text-center font-bold text-slate-900">{item.currentQuantity} {item.unitOfMeasure}</td>
                        <td className="px-3 py-2 text-center text-slate-500">{item.minimumRequiredQuantity} {item.unitOfMeasure}</td>
                        <td className="px-3 py-2 text-slate-600 font-mono">{item.expiryDate ? formatDate(item.expiryDate) : 'N/A'}</td>
                        <td className="px-3 py-2 text-center">
                          {item.isLowStock || item.currentQuantity < item.minimumRequiredQuantity ? (
                            <span className="rounded bg-amber-100 text-amber-800 px-1.5 py-0.5 text-[10px] font-bold">Low Stock</span>
                          ) : (
                            <span className="rounded bg-emerald-100 text-emerald-800 px-1.5 py-0.5 text-[10px] font-bold">Good</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div className="border-t border-slate-100 p-4 bg-slate-50 flex justify-end">
              <button
                onClick={() => setSupplyModalOpen(false)}
                className="rounded-lg bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
