import React, { useState } from 'react';
import {
  Calendar,
  Clock,
  Mail,
  Play,
  Plus,
  CheckCircle2,
  AlertCircle,
  FileSpreadsheet,
  RefreshCw,
  Send,
  X,
} from 'lucide-react';
import { ScheduledReportConfig } from '../../types/analytics';
import { useAuth } from '../../context/AuthContext.tsx';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

interface ScheduledReportsViewProps {
  schedules: ScheduledReportConfig[];
  loading: boolean;
  onRefresh: () => void;
  onCreateSchedule: (schedule: Partial<ScheduledReportConfig>) => Promise<void>;
  onTriggerSchedule: (id: string) => Promise<string>;
}

export const ScheduledReportsView: React.FC<ScheduledReportsViewProps> = ({
  schedules,
  loading,
  onRefresh,
  onCreateSchedule,
  onTriggerSchedule,
}) => {
  const { currentUser } = useAuth();
  const defaultRecipients = currentUser?.email ? [currentUser.email] : [];
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [triggeringId, setTriggeringId] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [formData, setFormData] = useState<Partial<ScheduledReportConfig>>({
    scheduleName: '',
    reportType: 'Monthly Manpower Cost & Payroll Summary',
    frequency: 'MONTHLY',
    deliveryFormat: 'XLSX',
    recipients: defaultRecipients,
    runTime: '08:00',
    dayOfMonth: 1,
  });

  const handleOpenAdd = () => {
    setFormData({
      scheduleName: '',
      reportType: 'Monthly Manpower Cost & Payroll Summary',
      frequency: 'MONTHLY',
      deliveryFormat: 'XLSX',
      recipients: defaultRecipients,
      runTime: '08:00',
      dayOfMonth: 1,
    });
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onCreateSchedule(formData);
      setIsModalOpen(false);
    } catch (err) {
      console.error(err);
    } finally {
      setSaving(false);
    }
  };

  const handleTrigger = async (id: string) => {
    setTriggeringId(id);
    try {
      const msg = await onTriggerSchedule(id);
      setSuccessMessage(msg);
      setTimeout(() => setSuccessMessage(null), 4000);
    } catch (err) {
      console.error(err);
    } finally {
      setTriggeringId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Automated Scheduled Reports & Delivery</h2>
          <p className="text-xs text-slate-500">
            Configure periodic automated generation and email dispatch for executive review and statutory audits.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={onRefresh}
            className="p-2 border border-slate-200 rounded-lg text-slate-600 hover:bg-slate-50 transition-colors"
            title="Refresh"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={handleOpenAdd}
            className="flex items-center gap-1.5 px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold transition-colors shadow-sm"
          >
            <Plus className="w-3.5 h-3.5" />
            Create Report Schedule
          </button>
        </div>
      </div>

      {successMessage && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}

      {/* Schedules Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                <th className="py-3 px-4">Schedule Name</th>
                <th className="py-3 px-3">Report Type</th>
                <th className="py-3 px-3 text-center">Frequency</th>
                <th className="py-3 px-3 text-center">Format</th>
                <th className="py-3 px-3">Recipients</th>
                <th className="py-3 px-3">Dispatch Time</th>
                <th className="py-3 px-3 text-center">Status</th>
                <th className="py-3 px-4 text-center">Simulate Delivery</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {schedules.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400">
                    No active report schedules configured. Click &quot;Create Report Schedule&quot; to set up automated delivery.
                  </td>
                </tr>
              ) : (
                schedules.map((sch, index) => (
                  <tr key={sch.id || `sch-${index}`} className="hover:bg-slate-50/50">
                    <td className="py-3 px-4 font-bold text-slate-900">{sch.scheduleName}</td>
                    <td className="py-3 px-3 text-slate-700 font-medium">{sch.reportType}</td>
                    <td className="py-3 px-3 text-center">
                      <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-blue-100 text-blue-800">
                        {sch.frequency}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-center font-bold text-slate-700">{sch.deliveryFormat}</td>
                    <td className="py-3 px-3 text-slate-600">
                      <div className="flex items-center gap-1">
                        <Mail className="w-3 h-3 text-slate-400" />
                        <span className="line-clamp-1">{sch.recipients.join(', ')}</span>
                      </div>
                    </td>
                    <td className="py-3 px-3 text-slate-500 font-medium">{sch.runTime || '08:00'} PKT</td>
                    <td className="py-3 px-3 text-center">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 text-emerald-800">
                        {formatStatusLabel(sch.status)}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-center">
                      <button
                        onClick={() => handleTrigger(sch.id)}
                        disabled={triggeringId === sch.id}
                        className="inline-flex items-center gap-1.5 px-3 py-1 bg-slate-100 hover:bg-emerald-50 hover:text-emerald-700 text-slate-700 rounded text-xs font-medium transition-colors border border-slate-200 disabled:opacity-50"
                      >
                        {triggeringId === sch.id ? (
                          <RefreshCw className="w-3 h-3 animate-spin" />
                        ) : (
                          <Send className="w-3 h-3 text-emerald-600" />
                        )}
                        Run Now
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Schedule Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-lg overflow-hidden border border-slate-200">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <h3 className="font-bold text-slate-900 text-sm">Configure Automated Report Schedule</h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 text-lg leading-none"
              >
                &times;
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block text-slate-700 font-medium mb-1">Schedule Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Monthly Executive HR Summary"
                  value={formData.scheduleName}
                  onChange={(e) => setFormData({ ...formData, scheduleName: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:ring-1 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-medium mb-1">Report Type</label>
                <select
                  value={formData.reportType}
                  onChange={(e) => setFormData({ ...formData, reportType: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:ring-1 focus:ring-blue-500 font-medium"
                >
                  <option value="Monthly Manpower Cost & Payroll Summary">
                    Monthly Manpower Cost & Payroll Summary
                  </option>
                  <option value="Daily Attendance & Absenteeism Log">Daily Attendance & Absenteeism Log</option>
                  <option value="Statutory EOBI & PESSI Compliance Dossier">
                    Statutory EOBI & PESSI Compliance Dossier
                  </option>
                  <option value="Plant Overtime Reconciliation Report">Plant Overtime Reconciliation Report</option>
                  <option value="Employee Headcount & Movement Audit">Employee Headcount & Movement Audit</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-medium mb-1">Frequency</label>
                  <select
                    value={formData.frequency}
                    onChange={(e) => setFormData({ ...formData, frequency: e.target.value as any })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:ring-1 focus:ring-blue-500"
                  >
                    <option value="DAILY">Daily</option>
                    <option value="WEEKLY">Weekly</option>
                    <option value="MONTHLY">Monthly (1st of Month)</option>
                    <option value="QUARTERLY">Quarterly</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-700 font-medium mb-1">Delivery Format</label>
                  <select
                    value={formData.deliveryFormat}
                    onChange={(e) => setFormData({ ...formData, deliveryFormat: e.target.value as any })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:ring-1 focus:ring-blue-500"
                  >
                    <option value="XLSX">Excel Spreadsheet (.xlsx)</option>
                    <option value="CSV">Comma-Separated (.csv)</option>
                    <option value="PDF">Printable Executive PDF</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-medium mb-1">Recipient Email Addresses (Comma-separated)</label>
                <input
                  type="text"
                  required
                  value={(formData.recipients || []).join(', ')}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      recipients: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
                    })
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:ring-1 focus:ring-blue-500"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  Sent securely via background notification job to the specified recipients.
                </p>
              </div>

              <div className="flex items-center justify-end gap-2 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 font-medium transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium shadow-sm transition-colors flex items-center gap-1.5"
                >
                  {saving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : null}
                  Save Schedule
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
