import React, { useState } from 'react';
import {
  Heart,
  Plus,
  Search,
  CheckCircle2,
  Clock,
  AlertCircle,
  MessageSquare,
  Lock,
  User,
} from 'lucide-react';
import { EmployeeWelfareRequest } from '../../types/safety';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

interface WelfareRequestsViewProps {
  requests: EmployeeWelfareRequest[];
  loading: boolean;
  onRefresh: () => void;
  onOpenNewRequest: () => void;
  onResolveRequest: (req: EmployeeWelfareRequest) => void;
}

export const WelfareRequestsView: React.FC<WelfareRequestsViewProps> = ({
  requests,
  loading,
  onRefresh,
  onOpenNewRequest,
  onResolveRequest,
}) => {
  const [searchTerm, setSearchTerm] = useState('');

  const filtered = requests.filter(
    (r) =>
      r.subject.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.requestReference.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (r.employeeName?.toLowerCase().includes(searchTerm.toLowerCase()) ?? false)
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            <Heart className="h-6 w-6 text-pink-600" />
            Employee Welfare Assistance & Feedback Portal
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Worker support requests, medical aid sponsorships, canteen complaints, and amenity feedback.
          </p>
        </div>
        <button
          onClick={onOpenNewRequest}
          className="inline-flex items-center gap-2 rounded-lg bg-pink-600 px-4 py-2 text-xs font-semibold text-white shadow hover:bg-pink-700 transition"
        >
          <Plus className="h-4 w-4" />
          Submit Welfare Request
        </button>
      </div>

      {/* Requests List */}
      <div className="space-y-3">
        {filtered.map((req) => (
          <div
            key={req.id}
            className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm hover:border-pink-300 transition space-y-3"
          >
            <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-2.5">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold text-slate-900 bg-slate-100 px-2 py-0.5 rounded">
                    {req.requestReference}
                  </span>
                  <span className="rounded bg-pink-50 border border-pink-200 px-2 py-0.5 text-[10px] font-bold text-pink-800">
                    {formatStatusLabel(req.requestCategory)}
                  </span>
                  {req.isConfidential && (
                    <span className="rounded bg-purple-100 px-1.5 py-0.5 text-[10px] font-bold text-purple-800 flex items-center gap-1">
                      <Lock className="h-3 w-3" /> Confidential
                    </span>
                  )}
                </div>
                <h3 className="font-bold text-slate-900 text-sm mt-1">{req.subject}</h3>
              </div>

              <div className="text-right">
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                    req.status === 'RESOLVED'
                      ? 'bg-emerald-100 text-emerald-800'
                      : req.status === 'IN_PROGRESS'
                      ? 'bg-blue-100 text-blue-800'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {formatStatusLabel(req.status)}
                </span>
                <p className="text-[10px] text-slate-400 mt-0.5">{req.createdAt.split('T')[0]}</p>
              </div>
            </div>

            <p className="text-xs text-slate-700 leading-relaxed">{req.description}</p>

            {req.resolutionDetails && (
              <div className="rounded-lg bg-emerald-50/70 p-3 border border-emerald-100 text-xs text-emerald-950">
                <span className="font-bold text-emerald-900 block mb-0.5">Welfare Action Taken:</span>
                {req.resolutionDetails}
              </div>
            )}

            <div className="pt-2 flex items-center justify-between text-xs text-slate-500 border-t border-slate-50">
              <span>
                Employee: <strong>{req.employeeName || 'Factory Worker'}</strong> ({req.employeeCode})
              </span>
              {req.status !== 'RESOLVED' && (
                <button
                  onClick={() => onResolveRequest(req)}
                  className="rounded-lg bg-slate-900 px-3 py-1 text-xs font-semibold text-white hover:bg-slate-800 transition"
                >
                  Resolve Request
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
