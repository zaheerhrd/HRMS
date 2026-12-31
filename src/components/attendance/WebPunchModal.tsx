import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { Modal } from '../common/Modal.tsx';
import { EmployeeSearchSelect } from '../common/EmployeeSearchSelect.tsx';
import { extractEmployeeArray } from '../../utils/employeeSearch.ts';
import {
  Clock,
  MapPin,
  Laptop,
  Smartphone,
  Fingerprint,
  FileEdit,
  Sparkles,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export const WebPunchModal: React.FC<Props> = ({ isOpen, onClose, onSuccess }) => {
  const { authFetch } = useAuth();
  const { activeCompany } = useCompany();

  const [employees, setEmployees] = useState<any[]>([]);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState('');
  const [punchType, setPunchType] = useState<'CHECK_IN' | 'CHECK_OUT'>('CHECK_IN');
  const [punchSource, setPunchSource] = useState<'WEB' | 'MOBILE' | 'BIOMETRIC' | 'MANUAL'>('WEB');
  const [punchTime, setPunchTime] = useState(new Date().toTimeString().slice(0, 5));
  const [punchDate, setPunchDate] = useState(new Date().toISOString().split('T')[0]);
  const [manualReason, setManualReason] = useState('');
  
  // Mobile GPS simulation
  const [latitude, setLatitude] = useState('24.8607'); // Karachi coordinates
  const [longitude, setLongitude] = useState('67.0011');
  const [accuracy, setAccuracy] = useState('15');

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      loadEmployees();
      setPunchTime(new Date().toTimeString().slice(0, 5));
      setPunchDate(new Date().toISOString().split('T')[0]);
      setErrorMsg(null);
    }
  }, [isOpen, activeCompany]);

  const loadEmployees = async () => {
    try {
      const q = activeCompany ? `?companyId=${activeCompany.id}` : '';
      const res = await authFetch(`/api/employees${q}`);
      if (res.ok) {
        const data = await res.json();
        const list = extractEmployeeArray(data);
        setEmployees(list);
        setSelectedEmployeeId((prev) =>
          prev && list.some((e: any) => e.id === prev) ? prev : list[0]?.id || ''
        );
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEmployeeId) {
      setErrorMsg('Please select an employee.');
      return;
    }

    setLoading(true);
    setErrorMsg(null);

    try {
      const fullDateTime = `${punchDate}T${punchTime}:00`;

      if (punchSource === 'MOBILE') {
        const res = await authFetch('/api/attendance/mobile/punch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            employeeId: selectedEmployeeId,
            latitude,
            longitude,
            accuracy,
            punchType,
            deviceInfo: 'Chrome Browser GPS Simulator',
          }),
        });

        if (!res.ok) {
          const err = await res.json();
          throw new Error(err.error || 'Failed to record mobile punch');
        }
      } else {
        const res = await authFetch('/api/attendance/punches', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            employeeId: selectedEmployeeId,
            punchTime: fullDateTime,
            punchType,
            punchSource: punchSource === 'BIOMETRIC' ? 'DEVICE' : punchSource,
            latitude: punchSource === 'WEB' ? latitude : null,
            longitude: punchSource === 'WEB' ? longitude : null,
            manualEntryReason: punchSource === 'MANUAL' ? manualReason : null,
          }),
        });

        if (!res.ok) {
          const err = await res.json();
          throw new Error(err.error || 'Failed to record punch');
        }
      }

      onSuccess();
      onClose();
    } catch (err: any) {
      setErrorMsg(err.message || 'Error executing attendance punch');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Record Attendance Punch (All Sources)" maxWidth="lg">
      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        {errorMsg && (
          <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div>
          <label className="block font-semibold text-slate-700 mb-1">Select Employee *</label>
          <EmployeeSearchSelect
            employees={employees}
            value={selectedEmployeeId}
            onChange={(val) => setSelectedEmployeeId(val)}
            placeholder="Search employee by ID or name..."
            size="sm"
            required
          />
        </div>

        {/* Source Selector */}
        <div>
          <label className="block font-semibold text-slate-700 mb-1.5">Punch Source & Mechanism</label>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {[
              { id: 'WEB', label: 'Web Portal', icon: Laptop },
              { id: 'MOBILE', label: 'Mobile GPS', icon: Smartphone },
              { id: 'BIOMETRIC', label: 'Biometric Device', icon: Fingerprint },
              { id: 'MANUAL', label: 'Manual Entry', icon: FileEdit },
            ].map((src) => {
              const Icon = src.icon;
              const isSelected = punchSource === src.id;
              return (
                <button
                  key={src.id}
                  type="button"
                  onClick={() => setPunchSource(src.id as any)}
                  className={`p-2.5 rounded-xl border flex flex-col items-center gap-1.5 text-center transition-all ${
                    isSelected
                      ? 'border-indigo-600 bg-indigo-50/70 text-indigo-700 font-bold ring-1 ring-indigo-500'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span className="text-[11px]">{src.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* In/Out Selection */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Punch Type *</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setPunchType('CHECK_IN')}
                className={`py-2 text-center rounded-lg font-bold border transition-colors ${
                  punchType === 'CHECK_IN'
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-slate-50 text-slate-700 border-slate-200'
                }`}
              >
                CHECK IN
              </button>
              <button
                type="button"
                onClick={() => setPunchType('CHECK_OUT')}
                className={`py-2 text-center rounded-lg font-bold border transition-colors ${
                  punchType === 'CHECK_OUT'
                    ? 'bg-rose-600 text-white border-rose-600'
                    : 'bg-slate-50 text-slate-700 border-slate-200'
                }`}
              >
                CHECK OUT
              </button>
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Punch Time (HH:MM) *</label>
            <input
              type="time"
              required
              value={punchTime}
              onChange={(e) => setPunchTime(e.target.value)}
              className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono font-bold focus:bg-white"
            />
          </div>
        </div>

        <div>
          <label className="block font-semibold text-slate-700 mb-1">Attendance Date *</label>
          <input
            type="date"
            required
            value={punchDate}
            onChange={(e) => setPunchDate(e.target.value)}
            className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white"
          />
        </div>

        {/* Mobile GPS Options */}
        {punchSource === 'MOBILE' && (
          <div className="p-3 bg-indigo-50/60 border border-indigo-200 rounded-xl space-y-2">
            <span className="font-bold text-indigo-900 block flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5 text-indigo-600" />
              <span>Simulated GPS Coordinates (Mobile Device)</span>
            </span>
            <div className="grid grid-cols-3 gap-2 text-[11px]">
              <div>
                <label className="text-slate-500 block">Latitude</label>
                <input
                  type="text"
                  value={latitude}
                  onChange={(e) => setLatitude(e.target.value)}
                  className="w-full p-1.5 bg-white border border-slate-200 rounded font-mono"
                />
              </div>
              <div>
                <label className="text-slate-500 block">Longitude</label>
                <input
                  type="text"
                  value={longitude}
                  onChange={(e) => setLongitude(e.target.value)}
                  className="w-full p-1.5 bg-white border border-slate-200 rounded font-mono"
                />
              </div>
              <div>
                <label className="text-slate-500 block">Accuracy (m)</label>
                <input
                  type="text"
                  value={accuracy}
                  onChange={(e) => setAccuracy(e.target.value)}
                  className="w-full p-1.5 bg-white border border-slate-200 rounded font-mono"
                />
              </div>
            </div>
          </div>
        )}

        {/* Manual Reason */}
        {punchSource === 'MANUAL' && (
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Manual Entry Justification *</label>
            <input
              type="text"
              required
              placeholder="e.g. Card forgotten, reader malfunction, approved official travel..."
              value={manualReason}
              onChange={(e) => setManualReason(e.target.value)}
              className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white"
            />
          </div>
        )}

        <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 border border-slate-200 text-slate-700 rounded-lg font-semibold"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={loading}
            className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-semibold shadow-xs disabled:opacity-50 flex items-center gap-1.5"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{loading ? 'Recording & Calculating...' : 'Record Punch & Recalculate'}</span>
          </button>
        </div>
      </form>
    </Modal>
  );
};
