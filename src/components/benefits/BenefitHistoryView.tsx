import React, { useState } from 'react';
import {
  History,
  Search,
  Filter,
  Calendar,
  Layers,
  ArrowRight,
  Shield,
  DollarSign,
  User,
  CheckCircle2,
} from 'lucide-react';
import { EmployeeBenefitHistoryItem } from '../../types/benefit';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

interface BenefitHistoryViewProps {
  history: EmployeeBenefitHistoryItem[];
  loading: boolean;
  onRefresh: () => void;
}

export const BenefitHistoryView: React.FC<BenefitHistoryViewProps> = ({
  history,
  loading,
  onRefresh,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [eventTypeFilter, setEventTypeFilter] = useState('ALL');

  const filtered = history.filter((item) => {
    const matchesSearch =
      item.employeeName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.employeeCode?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.benefitName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.referenceCode?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.notes?.toLowerCase().includes(searchTerm.toLowerCase());

    const matchesType = eventTypeFilter === 'ALL' || item.eventType === eventTypeFilter;
    return matchesSearch && matchesType;
  });

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-4">
        <div>
          <h3 className="font-bold text-sm text-slate-800">Employee Benefits Career Timeline & Audit Log</h3>
          <p className="text-xs text-slate-500">
            Immutable chronological ledger of enrolments, claims, status changes, and statutory accruals
          </p>
        </div>
        <div className="text-xs text-slate-500 font-semibold bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-200">
          Total Logged Events: {history.length}
        </div>
      </div>

      {/* Control Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
        <div className="relative flex-1 w-full max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search by employee, event, reference #, notes..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-4 py-2 border border-slate-200 rounded-lg text-xs focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <select
            value={eventTypeFilter}
            onChange={(e) => setEventTypeFilter(e.target.value)}
            className="px-3 py-2 border border-slate-200 rounded-lg text-xs bg-white text-slate-700 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
          >
            <option value="ALL">All Event Types</option>
            <option value="ENROLMENT">Enrolment</option>
            <option value="CLAIM_SUBMITTED">Claim Submitted</option>
            <option value="CLAIM_APPROVED">Claim Approved</option>
            <option value="CLAIM_REJECTED">Claim Rejected</option>
            <option value="CLAIM_PAID">Claim Paid</option>
            <option value="STATUS_CHANGE">Status Change</option>
            <option value="GRATUITY_ACCRUAL">Gratuity Accrual</option>
          </select>
        </div>
      </div>

      {/* Timeline List */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-6">
        {filtered.length === 0 ? (
          <div className="py-12 text-center text-slate-400 text-xs">
            No benefit history logs recorded.
          </div>
        ) : (
          <div className="relative pl-6 space-y-6 before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200">
            {filtered.map((item) => (
              <div key={item.id} className="relative group">
                <div className="absolute -left-[27px] top-1.5 w-3 h-3 rounded-full bg-indigo-600 ring-4 ring-white"></div>
                <div className="bg-slate-50/70 hover:bg-slate-50 p-4 rounded-xl border border-slate-200 transition-colors space-y-2">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-slate-800">{item.benefitName}</span>
                      <span className="px-2 py-0.5 rounded text-2xs font-semibold bg-indigo-100 text-indigo-700">
                        {formatStatusLabel(item.eventType)}
                      </span>
                    </div>
                    <span className="text-2xs text-slate-400 font-mono">{item.eventDate}</span>
                  </div>

                  <div className="text-xs text-slate-600 flex items-center gap-2">
                    <span className="font-semibold text-slate-800">{item.employeeName}</span>
                    <span className="text-slate-400">({item.employeeCode})</span>
                    {item.amount && (
                      <span className="font-bold text-emerald-600 ml-auto">
                        Rs. {item.amount.toLocaleString()}
                      </span>
                    )}
                  </div>

                  {item.notes && <p className="text-2xs text-slate-500 leading-relaxed">{item.notes}</p>}

                  {item.referenceCode && (
                    <div className="text-2xs font-mono text-slate-400">
                      Ref: {item.referenceCode}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
