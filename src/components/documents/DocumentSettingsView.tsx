import React, { useState, useEffect } from 'react';
import {
  Settings,
  Shield,
  Clock,
  FileText,
  Lock,
  Plus,
  History,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
} from 'lucide-react';
import { DocumentRetentionPolicy, DocumentAccessLog } from '../../types/document';

export const DocumentSettingsView: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'retention' | 'security' | 'storage' | 'logs'>('retention');
  const [policies, setPolicies] = useState<DocumentRetentionPolicy[]>([]);
  const [logs, setLogs] = useState<DocumentAccessLog[]>([]);
  const [loading, setLoading] = useState(true);

  // New policy modal state
  const [showAddPolicy, setShowAddPolicy] = useState(false);
  const [policyName, setPolicyName] = useState('');
  const [categoryCode, setCategoryCode] = useState('EMPLOYMENT');
  const [retentionYears, setRetentionYears] = useState(10);
  const [retentionTrigger, setRetentionTrigger] = useState<'CREATION_DATE' | 'SEPARATION_DATE' | 'EXPIRY_DATE'>('SEPARATION_DATE');
  const [actionOnExpiry, setActionOnExpiry] = useState<'ARCHIVE' | 'PURGE_REVIEW' | 'ANONYMIZE'>('ARCHIVE');
  const [policyDesc, setPolicyDesc] = useState('');

  const fetchSettings = () => {
    setLoading(true);
    Promise.all([
      fetch('/api/documents/retention-policies').then((r) => r.json()),
      fetch('/api/documents/access-logs?limit=50').then((r) => r.json()),
    ])
      .then(([polData, logData]) => {
        setPolicies(Array.isArray(polData) ? polData : []);
        setLogs(Array.isArray(logData) ? logData : []);
      })
      .catch((err) => console.error('Error fetching settings:', err))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchSettings();
  }, []);

  const handleCreatePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!policyName.trim()) return;

    try {
      const res = await fetch('/api/documents/retention-policies', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          policyName,
          categoryCode,
          retentionYears: Number(retentionYears),
          retentionTrigger,
          actionOnExpiry,
          description: policyDesc,
        }),
      });

      if (!res.ok) throw new Error('Failed to create retention policy');
      setShowAddPolicy(false);
      setPolicyName('');
      setPolicyDesc('');
      fetchSettings();
    } catch (err: any) {
      alert(err.message || 'Error creating policy');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-slate-100 text-slate-800 border border-slate-200">
              System Administration
            </span>
            <span className="text-xs text-slate-500">Legal Compliance & Security Safeguards</span>
          </div>
          <h2 className="text-lg font-bold text-slate-900">Document Repository Settings & Policies</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Configure statutory retention periods, archival rules, access audit logs, and file storage constraints.
          </p>
        </div>

        <button
          onClick={fetchSettings}
          className="p-2 border border-slate-300 hover:bg-slate-100 rounded-lg text-slate-600 transition-colors self-end md:self-auto"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-3 border-b border-slate-200 text-xs font-medium">
        <button
          onClick={() => setActiveTab('retention')}
          className={`py-3 border-b-2 transition-colors flex items-center gap-1.5 ${
            activeTab === 'retention'
              ? 'border-sky-600 text-sky-700 font-semibold'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Clock className="w-4 h-4" /> Legal Retention & Archiving
        </button>
        <button
          onClick={() => setActiveTab('security')}
          className={`py-3 border-b-2 transition-colors flex items-center gap-1.5 ${
            activeTab === 'security'
              ? 'border-sky-600 text-sky-700 font-semibold'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Shield className="w-4 h-4" /> Security & Masking Rules
        </button>
        <button
          onClick={() => setActiveTab('storage')}
          className={`py-3 border-b-2 transition-colors flex items-center gap-1.5 ${
            activeTab === 'storage'
              ? 'border-sky-600 text-sky-700 font-semibold'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <FileText className="w-4 h-4" /> Storage & MIME Types
        </button>
        <button
          onClick={() => setActiveTab('logs')}
          className={`py-3 border-b-2 transition-colors flex items-center gap-1.5 ${
            activeTab === 'logs'
              ? 'border-sky-600 text-sky-700 font-semibold'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <History className="w-4 h-4" /> Access Audit Trail ({logs.length})
        </button>
      </div>

      {/* Tab 1: Retention Policies */}
      {activeTab === 'retention' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Statutory Document Retention Rules</h3>
              <p className="text-xs text-slate-500">Legal holding rules aligned with Pakistani labor and tax statutes.</p>
            </div>
            <button
              onClick={() => setShowAddPolicy(true)}
              className="inline-flex items-center gap-1 px-3 py-1.5 bg-sky-600 hover:bg-sky-700 text-white rounded text-xs font-medium transition-colors"
            >
              <Plus className="w-3.5 h-3.5" /> Add Policy
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {policies.map((p) => (
              <div key={p.id} className="p-4 rounded-xl border border-slate-200 bg-white shadow-xs space-y-2">
                <div className="flex items-start justify-between">
                  <h4 className="font-bold text-slate-900 text-sm">{p.policyName}</h4>
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-slate-100 text-slate-700">
                    {p.categoryCode}
                  </span>
                </div>
                <p className="text-xs text-slate-600">{p.description}</p>
                <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs font-mono">
                  <span className="text-slate-500">
                    Retention: <strong className="text-slate-900">{p.retentionYears} Years</strong>
                  </span>
                  <span className="text-slate-500">
                    Trigger: <strong className="text-slate-700">{p.retentionTrigger}</strong>
                  </span>
                  <span className="text-slate-500">
                    Action: <strong className="text-sky-700">{p.actionOnExpiry}</strong>
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 2: Security & Masking */}
      {activeTab === 'security' && (
        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs space-y-5">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Security Classification & Confidentiality Matrix</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Access control inheritance rules protecting sensitive employee records.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="p-4 rounded-lg border border-purple-200 bg-purple-50/40">
              <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-purple-100 text-purple-800">
                RESTRICTED
              </span>
              <h4 className="font-bold text-slate-900 text-sm mt-2">Disciplinary & Executive Inquiries</h4>
              <p className="text-slate-600 mt-1">
                Show Cause Notices, Warning Letters, Inquiry Findings, and Court Proceedings. Accessible exclusively to HR Directorate and Board Legal Counsel. Hidden from general managers.
              </p>
            </div>

            <div className="p-4 rounded-lg border border-rose-200 bg-rose-50/40">
              <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-rose-100 text-rose-800">
                HIGHLY_CONFIDENTIAL
              </span>
              <h4 className="font-bold text-slate-900 text-sm mt-2">Identity & Occupational Health</h4>
              <p className="text-slate-600 mt-1">
                CNIC copies, Passport biometric pages, medical fitness test results, injury reports. National Identity numbers masked with partial asterisk formatting (35201-*****12-3).
              </p>
            </div>

            <div className="p-4 rounded-lg border border-amber-200 bg-amber-50/40">
              <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-amber-100 text-amber-800">
                CONFIDENTIAL
              </span>
              <h4 className="font-bold text-slate-900 text-sm mt-2">Contracts, Payroll & Movement</h4>
              <p className="text-slate-600 mt-1">
                Employment agreements, salary revision letters, promotion orders, performance reviews. Accessible by employee, HR officers, and department heads.
              </p>
            </div>

            <div className="p-4 rounded-lg border border-slate-200 bg-slate-50">
              <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-slate-200 text-slate-800">
                NORMAL
              </span>
              <h4 className="font-bold text-slate-900 text-sm mt-2">General Qualifications & Training</h4>
              <p className="text-slate-600 mt-1">
                Academic degrees, technical certifications, safety workshop attendances. Accessible to line supervisors for skill mapping and shift assignment.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Tab 3: Storage & MIME */}
      {activeTab === 'storage' && (
        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs space-y-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Storage & MIME Type Configuration</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Enforces allowed file extensions and maximum upload limits per document category.
            </p>
          </div>

          <div className="p-4 rounded-lg border border-slate-200 bg-slate-50 text-xs space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-medium text-slate-700">Supported File Types:</span>
              <span className="font-mono text-slate-900">PDF, JPG, JPEG, PNG</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="font-medium text-slate-700">Maximum Single File Size:</span>
              <span className="font-mono text-slate-900">15 MB</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="font-medium text-slate-700">Document Version History:</span>
              <span className="font-mono text-emerald-700">Enabled (Automatic archival of replaced files)</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="font-medium text-slate-700">Encryption at Rest:</span>
              <span className="font-mono text-emerald-700">AES-256 Cloud SQL Storage</span>
            </div>
          </div>
        </div>
      )}

      {/* Tab 4: Access Logs */}
      {activeTab === 'logs' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">Document Access & Download Audit Log</h3>
            <span className="text-xs text-slate-500">Tracks all views, previews, and verifications</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200">
                  <th className="py-3 px-4">Timestamp</th>
                  <th className="py-3 px-4">User</th>
                  <th className="py-3 px-4">Action</th>
                  <th className="py-3 px-4">Document Title</th>
                  <th className="py-3 px-4">Employee</th>
                  <th className="py-3 px-4">IP Address</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-400">
                      No document access logs recorded yet.
                    </td>
                  </tr>
                ) : (
                  logs.map((l) => (
                    <tr key={l.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4 font-mono text-slate-500">
                        {new Date(l.accessedAt).toLocaleString()}
                      </td>
                      <td className="py-2.5 px-4 font-medium text-slate-900">{l.userName}</td>
                      <td className="py-2.5 px-4">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-slate-100 text-slate-700">
                          {l.accessType}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-slate-800">{l.documentTitle}</td>
                      <td className="py-2.5 px-4 text-slate-600">{l.employeeName}</td>
                      <td className="py-2.5 px-4 font-mono text-slate-500">{l.ipAddress || '127.0.0.1'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add Policy Modal */}
      {showAddPolicy && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-md p-6 space-y-4">
            <h3 className="font-bold text-slate-900 text-base">Add Document Retention Policy</h3>
            <form onSubmit={handleCreatePolicy} className="space-y-3 text-xs">
              <div>
                <label className="font-semibold block mb-1">Policy Title</label>
                <input
                  type="text"
                  value={policyName}
                  onChange={(e) => setPolicyName(e.target.value)}
                  className="w-full rounded border border-slate-300 p-2"
                  placeholder="e.g. Tax & Financial Documents Retention"
                  required
                />
              </div>

              <div>
                <label className="font-semibold block mb-1">Target Category</label>
                <select
                  value={categoryCode}
                  onChange={(e) => setCategoryCode(e.target.value)}
                  className="w-full rounded border border-slate-300 p-2"
                >
                  <option value="IDENTITY">Identity (IDENTITY)</option>
                  <option value="EMPLOYMENT">Employment (EMPLOYMENT)</option>
                  <option value="SALARY_COMP">Salary & Compensation (SALARY_COMP)</option>
                  <option value="DISCIPLINARY">Disciplinary (DISCIPLINARY)</option>
                  <option value="HEALTH_MEDICAL">Health & Medical (HEALTH_MEDICAL)</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold block mb-1">Retention (Years)</label>
                  <input
                    type="number"
                    value={retentionYears}
                    onChange={(e) => setRetentionYears(Number(e.target.value))}
                    className="w-full rounded border border-slate-300 p-2"
                  />
                </div>
                <div>
                  <label className="font-semibold block mb-1">Trigger Event</label>
                  <select
                    value={retentionTrigger}
                    onChange={(e) => setRetentionTrigger(e.target.value as any)}
                    className="w-full rounded border border-slate-300 p-2"
                  >
                    <option value="SEPARATION_DATE">Separation Date</option>
                    <option value="CREATION_DATE">Creation Date</option>
                    <option value="EXPIRY_DATE">Expiry Date</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="font-semibold block mb-1">Policy Description</label>
                <textarea
                  value={policyDesc}
                  onChange={(e) => setPolicyDesc(e.target.value)}
                  rows={2}
                  className="w-full rounded border border-slate-300 p-2"
                />
              </div>

              <div className="pt-3 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddPolicy(false)}
                  className="px-3 py-1.5 border border-slate-300 rounded"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-sky-600 hover:bg-sky-700 text-white rounded font-medium"
                >
                  Save Policy
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
