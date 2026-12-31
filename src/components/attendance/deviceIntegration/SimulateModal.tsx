import React, { useState } from 'react';
import { X, Play, Sparkles, CheckCircle2 } from 'lucide-react';

interface SimulateModalProps {
  isOpen: boolean;
  onClose: () => void;
  devicesList: { id: string; deviceName: string; model: string }[];
  onSimulate: (data: { deviceId?: string; count: number; attendanceDate: string }) => Promise<any>;
}

export const SimulateModal: React.FC<SimulateModalProps> = ({
  isOpen,
  onClose,
  devicesList,
  onSimulate,
}) => {
  const [deviceId, setDeviceId] = useState('');
  const [count, setCount] = useState(5);
  const [attendanceDate, setAttendanceDate] = useState(new Date().toISOString().split('T')[0]);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<any | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleRun = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setLoading(true);
      setError(null);
      const res = await onSimulate({
        deviceId: deviceId || undefined,
        count: Number(count),
        attendanceDate,
      });
      setResult(res);
    } catch (err: any) {
      setError(err.message || 'Simulation failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full overflow-hidden my-8 animate-in fade-in zoom-in-95 duration-150">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-indigo-50/70">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-indigo-100 text-indigo-700 rounded-xl">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-semibold text-slate-800 text-lg">
                Biometric Punch Test Simulator
              </h3>
              <p className="text-xs text-slate-500">
                Generate realistic punch logs to test end-to-end sync & daily processing
              </p>
            </div>
          </div>
          <button
            onClick={() => {
              setResult(null);
              onClose();
            }}
            className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {result ? (
          <div className="p-6 space-y-4">
            <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-xs space-y-2 text-emerald-900">
              <div className="flex items-center gap-2 font-semibold text-emerald-800">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                Simulation Executed Successfully
              </div>
              <p>{result.message}</p>
              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-emerald-200/60">
                <div>
                  <span className="text-emerald-700 block">Punches Inserted:</span>
                  <span className="font-bold text-sm">{result.recordsInserted}</span>
                </div>
                <div>
                  <span className="text-emerald-700 block">Duplicates Skipped:</span>
                  <span className="font-bold text-sm">{result.duplicatesSkipped}</span>
                </div>
                <div>
                  <span className="text-emerald-700 block">Quarantined (Unmatched):</span>
                  <span className="font-bold text-sm">{result.unmatchedCount}</span>
                </div>
                <div>
                  <span className="text-emerald-700 block">Employees Processed:</span>
                  <span className="font-bold text-sm">{result.affectedEmployeesCount}</span>
                </div>
              </div>
            </div>

            <p className="text-xs text-slate-500">
              The raw punches have been recorded into <code>attendance_punches</code> and daily attendance records in <code>daily_attendance</code> were automatically computed.
            </p>

            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setResult(null);
                  onClose();
                }}
                className="px-5 py-2 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-xl shadow-xs transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleRun} className="p-6 space-y-4">
            {error && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-xl">
                {error}
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Select Biometric Terminal
              </label>
              <select
                value={deviceId}
                onChange={(e) => setDeviceId(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-hidden bg-white"
              >
                <option value="">All Terminals / General Pool</option>
                {devicesList.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.deviceName} ({d.model})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Attendance Date
              </label>
              <input
                type="date"
                required
                value={attendanceDate}
                onChange={(e) => setAttendanceDate(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Number of Employees to Simulate (In & Out Punches)
              </label>
              <input
                type="number"
                min={1}
                max={50}
                value={count}
                onChange={(e) => setCount(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
              />
              <p className="text-[11px] text-slate-400 mt-1">
                Also injects 1 unmatched badge record to test the Quarantine flow.
              </p>
            </div>

            <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-xl transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={loading}
                className="px-5 py-2 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-xs transition-colors flex items-center gap-2 disabled:opacity-50"
              >
                <Play className="w-4 h-4 fill-white" />
                {loading ? 'Simulating...' : 'Run Simulation'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
