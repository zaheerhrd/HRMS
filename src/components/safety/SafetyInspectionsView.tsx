import React, { useState } from 'react';
import {
  ClipboardCheck,
  Plus,
  Search,
  CheckCircle2,
  AlertTriangle,
  Calendar,
  Building,
  User,
} from 'lucide-react';
import { SafetyInspection } from '../../types/safety';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

interface SafetyInspectionsViewProps {
  inspections: SafetyInspection[];
  loading: boolean;
  onRefresh: () => void;
  onOpenNewInspection: () => void;
}

export const SafetyInspectionsView: React.FC<SafetyInspectionsViewProps> = ({
  inspections,
  loading,
  onRefresh,
  onOpenNewInspection,
}) => {
  const [searchTerm, setSearchTerm] = useState('');

  const filtered = inspections.filter(
    (i) =>
      i.inspectionTitle.toLowerCase().includes(searchTerm.toLowerCase()) ||
      i.departmentArea.toLowerCase().includes(searchTerm.toLowerCase()) ||
      i.inspectorName.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            <ClipboardCheck className="h-6 w-6 text-teal-600" />
            Safety Walkthroughs & Routine Plant Audits
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Fire egress, machine guards, electrical cable inspections, and EHS compliance checklists.
          </p>
        </div>
        <button
          onClick={onOpenNewInspection}
          className="inline-flex items-center gap-2 rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white shadow hover:bg-teal-700 transition"
        >
          <Plus className="h-4 w-4" />
          Log Safety Walkthrough
        </button>
      </div>

      <div className="space-y-4">
        {filtered.map((insp) => (
          <div
            key={insp.id}
            className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-3"
          >
            <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <span className="font-mono text-xs font-bold text-slate-800 bg-slate-100 px-2 py-0.5 rounded">
                  {insp.inspectionReference}
                </span>
                <h3 className="font-bold text-slate-900 text-sm mt-1">{insp.inspectionTitle}</h3>
                <p className="text-xs text-slate-500">{insp.departmentArea}</p>
              </div>
              <div className="text-right">
                <span className="rounded-full bg-emerald-100 text-emerald-800 px-2.5 py-0.5 text-[11px] font-bold">
                  {formatStatusLabel(insp.status)}
                </span>
                <p className="text-[10px] text-slate-400 mt-1">{insp.inspectionDate}</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="rounded bg-slate-50 p-2.5 border border-slate-100">
                <span className="text-slate-500 block mb-0.5">Checkpoints Evaluated:</span>
                <span className="text-sm font-bold text-slate-900">
                  {insp.passedCheckpoints} / {insp.totalCheckpoints} Passed
                </span>
              </div>
              <div className="rounded bg-slate-50 p-2.5 border border-slate-100">
                <span className="text-slate-500 block mb-0.5">Inspector:</span>
                <span className="text-sm font-bold text-slate-900">{insp.inspectorName}</span>
              </div>
              <div className="rounded bg-slate-50 p-2.5 border border-slate-100">
                <span className="text-slate-500 block mb-0.5">Overall Hazard Rating:</span>
                <span className="text-sm font-bold text-emerald-700">{insp.hazardRating}</span>
              </div>
            </div>

            <div className="text-xs text-slate-700 space-y-1">
              <p><strong>Summary Observations:</strong> {insp.summaryObservations}</p>
              {insp.requiredActions && (
                <p className="text-amber-800 bg-amber-50 p-2 rounded border border-amber-200">
                  <strong>Required Actions:</strong> {insp.requiredActions}
                </p>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
