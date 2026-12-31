import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { OnboardingRecord } from '../../types/onboarding.ts';
import { Modal } from '../common/Modal.tsx';
import {
  GraduationCap,
  Calendar,
  MapPin,
  UserCheck,
  Plus,
  Search,
  CheckCircle2,
  Clock,
} from 'lucide-react';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const OrientationView: React.FC = () => {
  const { authFetch } = useAuth();
  const { activeCompany } = useCompany();

  const [orientations, setOrientations] = useState<any[]>([]);
  const [records, setRecords] = useState<OnboardingRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  // Add Orientation Modal
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [selectedOnboardingId, setSelectedOnboardingId] = useState('');
  const [orientationDate, setOrientationDate] = useState(new Date().toISOString().split('T')[0]);
  const [locationVenue, setLocationVenue] = useState('Executive Training Room (Head Office)');
  const [trainerName, setTrainerName] = useState('HR Development Team');
  const [topicsCovered, setTopicsCovered] = useState('Company Culture, Vision, Org Chart, HR Policies, Workplace Safety & Emergency Protocols');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fetchData = async () => {
    try {
      setLoading(true);
      const q = activeCompany ? `?companyId=${activeCompany.id}` : '';
      const [oRes, rRes] = await Promise.all([
        authFetch(`/api/onboarding/orientations`),
        authFetch(`/api/onboarding/records${q}`),
      ]);
      if (oRes.ok) setOrientations(await oRes.json());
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

  const handleCreateOrientation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOnboardingId || !orientationDate) return;
    setIsSubmitting(true);
    try {
      const res = await authFetch('/api/onboarding/orientations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          onboardingId: selectedOnboardingId,
          orientationDate,
          locationVenue,
          trainerName,
          topicsCovered,
        }),
      });

      if (res.ok) {
        setIsAddOpen(false);
        fetchData();
      } else {
        alert('Failed to schedule orientation session');
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const filtered = orientations.filter(
    (o) =>
      (o.trainerName && o.trainerName.toLowerCase().includes(search.toLowerCase())) ||
      (o.locationVenue && o.locationVenue.toLowerCase().includes(search.toLowerCase())) ||
      (o.topicsCovered && o.topicsCovered.toLowerCase().includes(search.toLowerCase()))
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <GraduationCap className="w-5 h-5 text-indigo-600" />
            <h2 className="text-base font-bold text-slate-900">New Hire Orientation Sessions</h2>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Schedule and track new employee induction sessions, topics covered, facilitator details, and attendance sign-offs.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsAddOpen(true)}
          className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-xs"
        >
          <Plus className="w-4 h-4" />
          <span>Schedule Orientation</span>
        </button>
      </div>

      {/* Search */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search orientation sessions by venue, trainer, or topics..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white focus:outline-indigo-500"
          />
        </div>
      </div>

      {/* Orientations Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {loading ? (
          <div className="col-span-3 py-12 text-center text-slate-400 text-xs">Loading sessions...</div>
        ) : filtered.length === 0 ? (
          <div className="col-span-3 py-12 text-center text-slate-400 text-xs">No orientation sessions found.</div>
        ) : (
          filtered.map((o) => (
            <div
              key={o.id}
              className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between space-y-3"
            >
              <div>
                <div className="flex justify-between items-start">
                  <div className="font-bold text-slate-900 text-sm">{o.locationVenue}</div>
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-100 text-indigo-800">
                    {formatStatusLabel(o.status)}
                  </span>
                </div>

                <div className="mt-2.5 space-y-1 text-xs text-slate-600">
                  <div className="flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-slate-400" />
                    <span>Date: <strong>{o.orientationDate}</strong></span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <UserCheck className="w-3.5 h-3.5 text-slate-400" />
                    <span>Facilitator: {o.trainerName}</span>
                  </div>
                  {o.topicsCovered && (
                    <div className="mt-2 p-2 bg-slate-50 rounded text-[11px] text-slate-600 border border-slate-100">
                      <strong>Topics:</strong> {o.topicsCovered}
                    </div>
                  )}
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px]">
                <span className="text-slate-500">Employee Attendance:</span>
                <span className="font-bold text-emerald-700">Attended & Verified</span>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Modal */}
      <Modal isOpen={isAddOpen} onClose={() => setIsAddOpen(false)} title="Schedule Orientation Session" maxWidth="lg">
        <form onSubmit={handleCreateOrientation} className="space-y-4 text-xs">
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
              <label className="block font-semibold text-slate-700 mb-1">Orientation Date *</label>
              <input
                type="date"
                required
                value={orientationDate}
                onChange={(e) => setOrientationDate(e.target.value)}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Trainer / Facilitator</label>
              <input
                type="text"
                value={trainerName}
                onChange={(e) => setTrainerName(e.target.value)}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Location / Venue</label>
            <input
              type="text"
              value={locationVenue}
              onChange={(e) => setLocationVenue(e.target.value)}
              className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Topics & Syllabus Covered</label>
            <textarea
              rows={3}
              value={topicsCovered}
              onChange={(e) => setTopicsCovered(e.target.value)}
              className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white"
            />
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
              {isSubmitting ? 'Saving...' : 'Confirm Schedule'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
