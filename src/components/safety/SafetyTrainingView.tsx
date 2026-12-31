import React, { useState } from 'react';
import {
  GraduationCap,
  Plus,
  Search,
  Calendar,
  Users,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Building,
  Award,
} from 'lucide-react';
import { SafetyTrainingSchedule } from '../../types/safety';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

interface SafetyTrainingViewProps {
  schedules: SafetyTrainingSchedule[];
  loading: boolean;
  onRefresh: () => void;
  onOpenScheduleTraining: () => void;
}

export const SafetyTrainingView: React.FC<SafetyTrainingViewProps> = ({
  schedules,
  loading,
  onRefresh,
  onOpenScheduleTraining,
}) => {
  const [searchTerm, setSearchTerm] = useState('');

  const filtered = schedules.filter(
    (s) =>
      s.topicName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      s.safetyTopicCategory.toLowerCase().includes(searchTerm.toLowerCase()) ||
      s.venue.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            <GraduationCap className="h-6 w-6 text-emerald-600" />
            Safety Training & Emergency Drill Calendar
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Integrated with Training & Development module. Mandatory industrial health, fire evacuation drills, and machine LOTO certifications.
          </p>
        </div>
        <button
          onClick={onOpenScheduleTraining}
          className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow hover:bg-emerald-700 transition"
        >
          <Plus className="h-4 w-4" />
          Schedule Safety Session
        </button>
      </div>

      {/* Grid of Sessions */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {filtered.map((s) => (
          <div
            key={s.id}
            className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm hover:border-emerald-500 transition space-y-4 flex flex-col justify-between"
          >
            <div className="space-y-3">
              <div className="flex items-start justify-between">
                <span className="rounded bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                  {s.safetyTopicCategory.replace(/_/g, ' ')}
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    s.status === 'COMPLETED'
                      ? 'bg-emerald-100 text-emerald-800'
                      : s.status === 'SCHEDULED'
                      ? 'bg-blue-100 text-blue-800'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {formatStatusLabel(s.status)}
                </span>
              </div>

              <h3 className="font-bold text-slate-900 text-sm">{s.topicName}</h3>

              <div className="space-y-1.5 text-xs text-slate-600">
                <p className="flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5 text-slate-400" />
                  <strong>Date:</strong> {s.scheduledDate} ({Number(s.durationHours)} hrs)
                </p>
                <p className="flex items-center gap-1.5">
                  <Building className="h-3.5 w-3.5 text-slate-400" />
                  Venue: {s.venue}
                </p>
                <p className="flex items-center gap-1.5">
                  <Award className="h-3.5 w-3.5 text-slate-400" />
                  Trainer: {s.trainerName || 'EHS Safety Team'} ({formatStatusLabel(s.trainerType)})
                </p>
              </div>

              {s.mandatoryForRoles && (
                <div className="rounded bg-slate-50 p-2 text-[11px] text-slate-600 border border-slate-100">
                  <span className="font-semibold text-slate-800 block mb-0.5">Mandatory Audience:</span>
                  {s.mandatoryForRoles}
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
              <span className="flex items-center gap-1">
                <Users className="h-3.5 w-3.5 text-slate-400" />
                Enrolled: <strong>{s.totalEnrolled}</strong>
                {s.status === 'COMPLETED' && ` • Attended: ${s.totalAttended}`}
              </span>
              <span className="text-[11px] text-emerald-700 font-semibold">
                Valid: {s.validityMonths} Mo.
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
