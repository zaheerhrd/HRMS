import React, { useState, useEffect } from 'react';
import {
  Calendar,
  Plus,
  Search,
  Filter,
  Users,
  Clock,
  MapPin,
  Video,
  CheckCircle2,
  AlertCircle,
  X,
  Play,
  Check,
  ChevronRight,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import type { TrainingSession, TrainingProgram, TrainingTrainer } from '../../types/training.ts';
import { formatDate } from '../../utils/dateUtils.ts';
import {
  buildTrainingSessionPayload,
  validateTrainingSessionInput,
  type TrainingSessionFormState,
} from '../../utils/trainingSessionHelper.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const TrainingSessionsView: React.FC = () => {
  const { authFetch } = useAuth();
  const { currentCompany, selectedCompanyId, companies } = useCompany();
  const activeCompanyId = currentCompany?.id || selectedCompanyId || companies[0]?.id || '';

  const [sessions, setSessions] = useState<TrainingSession[]>([]);
  const [programs, setPrograms] = useState<TrainingProgram[]>([]);
  const [trainers, setTrainers] = useState<TrainingTrainer[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [formData, setFormData] = useState<TrainingSessionFormState>({
    batchNumber: '',
    sessionTitle: '',
    programId: '',
    trainerId: '',
    deliveryMode: 'CLASSROOM',
    venueName: '',
    virtualMeetingUrl: '',
    startDate: '',
    endDate: '',
    dailyStartTime: '09:00',
    dailyEndTime: '17:00',
    totalDurationHours: '8',
    maxCapacity: 30,
    budgetAllocated: '2000.00',
    passingScorePercentage: '75.00',
    notes: '',
  });

  const loadData = async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const compParam = activeCompanyId ? `?companyId=${activeCompanyId}` : '';

      const [sessRes, progRes, trnRes] = await Promise.all([
        authFetch(`/api/training/sessions${compParam}`),
        authFetch(`/api/training/programs${compParam}`),
        authFetch(`/api/training/trainers${compParam}`),
      ]);

      if (sessRes.ok) {
        const sData = await sessRes.json();
        setSessions(Array.isArray(sData) ? sData : []);
      } else {
        const err = await sessRes.json().catch(() => ({}));
        setLoadError(err.error || 'Failed to load training batches');
      }
      if (progRes.ok) {
        const pData = await progRes.json();
        setPrograms(Array.isArray(pData) ? pData : []);
      } else {
        const err = await progRes.json().catch(() => ({}));
        setLoadError((prev) => prev || err.error || 'Failed to load training programs');
      }
      if (trnRes.ok) {
        const tData = await trnRes.json();
        setTrainers(Array.isArray(tData) ? tData : []);
      }
    } catch (err: any) {
      setLoadError(err.message || 'Failed to load training sessions');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [activeCompanyId]);

  useEffect(() => {
    if (isModalOpen && !formData.programId && programs.length > 0) {
      setFormData((prev) => (prev.programId ? prev : { ...prev, programId: programs[0].id }));
    }
  }, [isModalOpen, formData.programId, programs]);

  const handleOpenCreate = () => {
    const today = new Date().toISOString().slice(0, 10);
    setSubmitError(null);
    setFormData({
      batchNumber: `BATCH-${new Date().getFullYear()}-${Date.now().toString().slice(-4)}`,
      sessionTitle: '',
      programId: programs[0]?.id || '',
      trainerId: trainers[0]?.id || '',
      deliveryMode: 'CLASSROOM',
      venueName: 'Main Training Room - Level 2',
      virtualMeetingUrl: '',
      startDate: today,
      endDate: today,
      dailyStartTime: '09:00',
      dailyEndTime: '17:00',
      totalDurationHours: '8',
      maxCapacity: 30,
      budgetAllocated: '2000.00',
      passingScorePercentage: '75.00',
      notes: '',
    });
    setIsModalOpen(true);
  };

  const handleProgramSelect = (progId: string) => {
    const prog = programs.find((p) => p.id === progId);
    if (prog) {
      setFormData((prev) => ({
        ...prev,
        programId: progId,
        sessionTitle: `${prog.programName} - Batch Cohort`,
        totalDurationHours: String(prog.durationHours),
      }));
    } else {
      setFormData((prev) => ({ ...prev, programId: progId }));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    const payload = buildTrainingSessionPayload(formData, activeCompanyId, programs);
    const validationError = validateTrainingSessionInput(payload);
    if (validationError) {
      setSubmitError(validationError);
      return;
    }

    try {
      setIsSubmitting(true);
      const res = await authFetch('/api/training/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        setIsModalOpen(false);
        setSubmitError(null);
        await loadData();
      } else {
        const err = await res.json().catch(() => ({}));
        setSubmitError(err.error || 'Failed to create training session');
      }
    } catch (err: any) {
      setSubmitError(err.message || 'Error occurred while creating training batch');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUpdateStatus = async (sessionId: string, newStatus: string) => {
    try {
      setLoadError(null);
      const res = await authFetch(`/api/training/sessions/${sessionId}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus }),
      });
      if (res.ok) {
        await loadData();
      } else {
        const err = await res.json().catch(() => ({}));
        setLoadError(err.error || 'Failed to update session status');
      }
    } catch (err: any) {
      setLoadError(err.message || 'Error updating session status');
    }
  };

  const filtered = sessions.filter((s) => {
    const title = (s.sessionTitle || '').toLowerCase();
    const batch = (s.batchNumber || (s as any).sessionCode || '').toLowerCase();
    const prog = (s.programName || '').toLowerCase();
    const q = search.toLowerCase();

    const matchesSearch = title.includes(q) || batch.includes(q) || prog.includes(q);
    const matchesStatus = statusFilter === 'ALL' || s.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-2xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <Calendar className="w-5 h-5 text-indigo-600" />
            Training Batches & Sessions Management
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Schedule cohorts, assign trainers, set seat capacities, manage venue reservations, and progress sessions.
          </p>
        </div>

        <button
          onClick={handleOpenCreate}
          className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg flex items-center gap-1.5 transition-colors shadow-xs"
        >
          <Plus className="w-4 h-4" />
          Schedule New Batch
        </button>
      </div>

      {/* Toolbar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-2xs flex flex-col sm:flex-row items-center gap-3">
        <div className="relative flex-1 w-full">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
          <input
            type="text"
            placeholder="Search batches by title, batch #, or program name..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:border-indigo-500"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700 w-full sm:w-auto"
        >
          <option value="ALL">All Statuses</option>
          <option value="SCHEDULED">Scheduled</option>
          <option value="OPEN">Open for Enrollment</option>
          <option value="IN_PROGRESS">In Progress</option>
          <option value="COMPLETED">Completed</option>
          <option value="CANCELLED">Cancelled</option>
        </select>
      </div>

      {loadError && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{loadError}</span>
        </div>
      )}

      {/* Sessions List */}
      {isLoading ? (
        <div className="py-12 text-center text-xs text-slate-400">Loading batches...</div>
      ) : filtered.length === 0 ? (
        <div className="py-12 text-center bg-white rounded-xl border border-dashed border-slate-200">
          <Calendar className="w-10 h-10 mx-auto text-slate-300 mb-2" />
          <p className="text-sm font-semibold text-slate-700">No training sessions found</p>
          <p className="text-xs text-slate-400 mt-1">Click "Schedule Session" above to establish training batches.</p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {filtered.map((s) => (
            <div
              key={s.id}
              className="bg-white p-5 rounded-xl border border-slate-200/80 hover:border-indigo-300 hover:shadow-xs transition-all flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4"
            >
              <div className="space-y-2 flex-1">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-slate-100 text-slate-700">
                    {s.batchNumber}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                      s.status === 'COMPLETED'
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : s.status === 'IN_PROGRESS'
                        ? 'bg-blue-50 text-blue-700 border border-blue-200'
                        : s.status === 'CANCELLED'
                        ? 'bg-rose-50 text-rose-700 border border-rose-200'
                        : 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                    }`}
                  >
                    ● {formatStatusLabel(s.status)}
                  </span>
                  <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-600">
                    {s.deliveryMode}
                  </span>
                </div>

                <div>
                  <h3 className="text-base font-bold text-slate-900">{s.sessionTitle}</h3>
                  <div className="text-xs text-slate-500 mt-0.5">
                    Program: <strong className="text-slate-700">{s.programName || s.programCode}</strong>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 pt-1">
                  <div className="flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-slate-400" />
                    <span>
                      {formatDate(s.startDate)} to {formatDate(s.endDate)}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    <span>
                      {s.dailyStartTime} - {s.dailyEndTime} ({s.totalDurationHours} hrs total)
                    </span>
                  </div>
                  {s.trainerName && (
                    <div className="flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-slate-400" />
                      <span>Trainer: {s.trainerName}</span>
                    </div>
                  )}
                  {s.venueName && (
                    <div className="flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-slate-400" />
                      <span>{s.venueName}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Capacity & Actions */}
              <div className="flex flex-row lg:flex-col items-center lg:items-end justify-between w-full lg:w-auto gap-3 pt-3 lg:pt-0 border-t lg:border-t-0 border-slate-100">
                <div className="text-left lg:text-right">
                  <div className="text-xs text-slate-500">Enrolled Capacity</div>
                  <div className="text-sm font-bold text-slate-900">
                    {s.enrolledCount} / {s.maxCapacity} seats
                  </div>
                  <div className="w-28 bg-slate-100 rounded-full h-1.5 mt-1 overflow-hidden">
                    <div
                      className="bg-indigo-600 h-full rounded-full"
                      style={{
                        width: `${Math.min(100, ((s.enrolledCount || 0) / (s.maxCapacity || 1)) * 100)}%`,
                      }}
                    />
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {s.status === 'SCHEDULED' && (
                    <button
                      onClick={() => handleUpdateStatus(s.id, 'IN_PROGRESS')}
                      className="px-2.5 py-1 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md flex items-center gap-1"
                    >
                      <Play className="w-3 h-3" />
                      Start Session
                    </button>
                  )}
                  {s.status === 'IN_PROGRESS' && (
                    <button
                      onClick={() => handleUpdateStatus(s.id, 'COMPLETED')}
                      className="px-2.5 py-1 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-md flex items-center gap-1"
                    >
                      <Check className="w-3 h-3" />
                      Complete Batch
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Schedule Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-xl border border-slate-200 relative my-8">
            <button
              type="button"
              aria-label="Close modal"
              onClick={() => setIsModalOpen(false)}
              className="absolute right-4 top-4 p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-lg font-bold text-slate-900 mb-1">Schedule Training Batch</h3>
            <p className="text-xs text-slate-500 mb-4">
              Select course curriculum, schedule dates, assign instructor faculty, and configure seat quotas.
            </p>

            {submitError && (
              <div className="mb-3 p-2.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{submitError}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Batch Number *</label>
                  <input
                    type="text"
                    required
                    value={formData.batchNumber}
                    onChange={(e) => setFormData({ ...formData, batchNumber: e.target.value.toUpperCase() })}
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Select Program Curriculum *</label>
                  <select
                    required
                    value={formData.programId}
                    onChange={(e) => handleProgramSelect(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                  >
                    <option value="">-- Choose Program --</option>
                    {programs.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.programCode} - {p.programName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Session / Cohort Title *</label>
                <input
                  type="text"
                  required
                  value={formData.sessionTitle}
                  onChange={(e) => setFormData({ ...formData, sessionTitle: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Assigned Trainer</label>
                  <select
                    value={formData.trainerId}
                    onChange={(e) => setFormData({ ...formData, trainerId: e.target.value })}
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
                  >
                    <option value="">-- Select Trainer --</option>
                    {trainers.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.firstName} {t.lastName} ({formatStatusLabel(t.trainerType)})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Delivery Mode</label>
                  <select
                    value={formData.deliveryMode}
                    onChange={(e) => setFormData({ ...formData, deliveryMode: e.target.value as any })}
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
                  >
                    <option value="CLASSROOM">Classroom</option>
                    <option value="VIRTUAL">Virtual</option>
                    <option value="HYBRID">Hybrid</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Max Capacity (Seats)</label>
                  <input
                    type="number"
                    min="1"
                    max="500"
                    required
                    value={formData.maxCapacity}
                    onChange={(e) => setFormData({ ...formData, maxCapacity: Number(e.target.value) })}
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Start Date *</label>
                  <input
                    type="date"
                    required
                    value={formData.startDate}
                    onChange={(e) => setFormData({ ...formData, startDate: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">End Date *</label>
                  <input
                    type="date"
                    required
                    value={formData.endDate}
                    onChange={(e) => setFormData({ ...formData, endDate: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Daily Start Time</label>
                  <input
                    type="time"
                    value={formData.dailyStartTime}
                    onChange={(e) => setFormData({ ...formData, dailyStartTime: e.target.value })}
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Daily End Time</label>
                  <input
                    type="time"
                    value={formData.dailyEndTime}
                    onChange={(e) => setFormData({ ...formData, dailyEndTime: e.target.value })}
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Passing Score (%)</label>
                  <input
                    type="number"
                    value={formData.passingScorePercentage}
                    onChange={(e) => setFormData({ ...formData, passingScorePercentage: e.target.value })}
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              {formData.deliveryMode === 'VIRTUAL' ? (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Virtual Meeting URL</label>
                  <input
                    type="url"
                    placeholder="https://meet.google.com/..."
                    value={formData.virtualMeetingUrl}
                    onChange={(e) => setFormData({ ...formData, virtualMeetingUrl: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Physical Venue / Room</label>
                  <input
                    type="text"
                    placeholder="e.g. Conference Hall B, Floor 4"
                    value={formData.venueName}
                    onChange={(e) => setFormData({ ...formData, venueName: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-xs disabled:opacity-50"
                >
                  {isSubmitting ? 'Scheduling...' : 'Schedule Batch'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
