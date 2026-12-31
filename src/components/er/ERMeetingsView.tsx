import React, { useState, useEffect } from 'react';
import { Plus, Calendar, Clock, MapPin, Users, CheckCircle2, Eye, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { ERMeeting } from '../../types/er.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const ERMeetingsView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompanyId } = useCompany();

  const [meetings, setMeetings] = useState<ERMeeting[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadMeetings();
  }, [selectedCompanyId]);

  const loadMeetings = async () => {
    setLoading(true);
    setError(null);
    try {
      const compParam = selectedCompanyId ? `?companyId=${selectedCompanyId}` : '';
      const res = await authFetch(`/api/er/meetings${compParam}`);
      if (!res.ok) throw new Error('Failed to load meetings');
      const data = await res.json();
      setMeetings(data);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Header */}
      <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-xs flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Management Meetings & Controlled Hearings</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Formal grievance panels, conciliation sessions, minutes of inquiry, and decision records
          </p>
        </div>
      </div>

      {/* Grid */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        {loading ? (
          <div className="py-16 text-center text-slate-400 text-xs">Loading meetings register...</div>
        ) : error ? (
          <div className="p-4 bg-red-50 text-red-700 text-xs rounded-lg m-4">{error}</div>
        ) : meetings.length === 0 ? (
          <div className="py-16 text-center text-slate-400 text-xs">
            No formal employee relations hearings or meetings scheduled.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <th className="py-3 px-4">Meeting #</th>
                  <th className="py-3 px-4">Hearing Title & Type</th>
                  <th className="py-3 px-4">Associated Case</th>
                  <th className="py-3 px-4">Date & Time</th>
                  <th className="py-3 px-4">Location</th>
                  <th className="py-3 px-4">Chairperson</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {meetings.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-4 font-mono font-bold text-slate-900 whitespace-nowrap">
                      {m.meetingNumber}
                    </td>
                    <td className="py-3 px-4 max-w-xs">
                      <div className="font-semibold text-slate-900 truncate">{m.title}</div>
                      <div className="text-[11px] text-slate-400">{m.meetingType}</div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap font-mono text-indigo-600">
                      {m.caseNumber || 'General'}
                    </td>
                    <td className="py-3 px-4 font-mono whitespace-nowrap text-slate-600">
                      <div>{m.meetingDate}</div>
                      <div className="text-slate-400 text-[11px]">{m.startTime || ''}</div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap text-slate-700">
                      {m.location || 'HR Meeting Room'}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap text-slate-800">
                      {m.chairpersonName || 'HR Panel Chair'}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className="font-medium text-slate-800">{formatStatusLabel(m.status)}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
