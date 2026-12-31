import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { OnboardingRecord } from '../../types/onboarding.ts';
import { Modal } from '../common/Modal.tsx';
import {
  Key,
  Mail,
  Fingerprint,
  Shield,
  Plus,
  Search,
  CheckCircle2,
  Clock,
  Sparkles,
} from 'lucide-react';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const SystemAccessView: React.FC = () => {
  const { authFetch } = useAuth();
  const { activeCompany } = useCompany();

  const [accessRequests, setAccessRequests] = useState<any[]>([]);
  const [records, setRecords] = useState<OnboardingRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  // Add Access Request Modal
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [selectedOnboardingId, setSelectedOnboardingId] = useState('');
  const [accessType, setAccessType] = useState('Company Email');
  const [systemName, setSystemName] = useState('Google Workspace / Exchange Email');
  const [accountIdentifier, setAccountIdentifier] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fetchData = async () => {
    try {
      setLoading(true);
      const q = activeCompany ? `?companyId=${activeCompany.id}` : '';
      const [aRes, rRes] = await Promise.all([
        authFetch(`/api/onboarding/access-requests`),
        authFetch(`/api/onboarding/records${q}`),
      ]);
      if (aRes.ok) setAccessRequests(await aRes.json());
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

  const handleCreateRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOnboardingId || !systemName.trim()) return;
    setIsSubmitting(true);
    try {
      const res = await authFetch('/api/onboarding/access-requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          onboardingId: selectedOnboardingId,
          accessType,
          systemName,
          accountIdentifier,
        }),
      });

      if (res.ok) {
        setIsAddOpen(false);
        setAccountIdentifier('');
        fetchData();
      } else {
        alert('Failed to create IT access request');
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUpdateStatus = async (reqId: string, status: string) => {
    try {
      const res = await authFetch(`/api/onboarding/access-requests/${reqId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      if (res.ok) {
        fetchData();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const filtered = accessRequests.filter(
    (a) =>
      a.systemName.toLowerCase().includes(search.toLowerCase()) ||
      a.accessType.toLowerCase().includes(search.toLowerCase()) ||
      (a.accountIdentifier && a.accountIdentifier.toLowerCase().includes(search.toLowerCase()))
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Key className="w-5 h-5 text-indigo-600" />
            <h2 className="text-base font-bold text-slate-900">System & IT Access Provisioning</h2>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Manage corporate email accounts, HRMS self-service credentials, biometric device enrollments, and ERP logins.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsAddOpen(true)}
          className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-xs"
        >
          <Plus className="w-4 h-4" />
          <span>New Access Request</span>
        </button>
      </div>

      {/* Search */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search systems, email accounts, or access types..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white focus:outline-indigo-500"
          />
        </div>
      </div>

      {/* Access Requests Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 text-[10px] uppercase border-b border-slate-200 font-semibold">
              <tr>
                <th className="p-3.5">Software / System Name</th>
                <th className="p-3.5">Access Type</th>
                <th className="p-3.5">Account Identifier</th>
                <th className="p-3.5">Requested Date</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-slate-400">Loading access requests...</td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-slate-400">No IT access requests yet.</td>
                </tr>
              ) : (
                filtered.map((req) => (
                  <tr key={req.id} className="hover:bg-slate-50">
                    <td className="p-3.5 font-bold text-slate-900">{req.systemName}</td>
                    <td className="p-3.5 font-semibold text-slate-700">{req.accessType}</td>
                    <td className="p-3.5 font-mono text-[11px] text-indigo-700 font-medium">
                      {req.accountIdentifier || 'Generating...'}
                    </td>
                    <td className="p-3.5 text-slate-600">{req.requestedDate}</td>
                    <td className="p-3.5">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          req.status === 'COMPLETED'
                            ? 'bg-emerald-100 text-emerald-800'
                            : req.status === 'IN_PROGRESS'
                            ? 'bg-indigo-100 text-indigo-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {formatStatusLabel(req.status)}
                      </span>
                    </td>
                    <td className="p-3.5 text-right space-x-1">
                      {req.status !== 'COMPLETED' && (
                        <button
                          type="button"
                          onClick={() => handleUpdateStatus(req.id, 'COMPLETED')}
                          className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-[10px] font-semibold"
                        >
                          Mark Provisioned
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal */}
      <Modal isOpen={isAddOpen} onClose={() => setIsAddOpen(false)} title="Create IT Access Request" maxWidth="md">
        <form onSubmit={handleCreateRequest} className="space-y-4 text-xs">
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
              <label className="block font-semibold text-slate-700 mb-1">Access Type *</label>
              <select
                value={accessType}
                onChange={(e) => {
                  setAccessType(e.target.value);
                  if (e.target.value === 'Company Email') setSystemName('Corporate Email (Google / Office365)');
                  else if (e.target.value === 'Bio-Device') setSystemName('Biometric Fingerprint / Face Enrollment');
                  else if (e.target.value === 'HRMS Portal') setSystemName('Enterprise HRMS Employee Portal');
                  else if (e.target.value === 'ERP') setSystemName('SAP / Oracle ERP System');
                  else if (e.target.value === 'VPN / Network') setSystemName('Corporate SSL VPN');
                }}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white"
              >
                <option value="Company Email">Corporate Email</option>
                <option value="HRMS Portal">HRMS Portal Access</option>
                <option value="Bio-Device">Biometric Attendance Enrollment</option>
                <option value="ERP">ERP Login</option>
                <option value="VPN / Network">Corporate VPN</option>
                <option value="Department Software">Department Software</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">System / Application *</label>
              <input
                type="text"
                required
                value={systemName}
                onChange={(e) => setSystemName(e.target.value)}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Target Account / Username</label>
            <input
              type="text"
              placeholder="e.g. firstname.lastname@company.pk"
              value={accountIdentifier}
              onChange={(e) => setAccountIdentifier(e.target.value)}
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
              {isSubmitting ? 'Submitting...' : 'Submit Provisioning Request'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
