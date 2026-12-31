import React, { useState, useEffect } from 'react';
import {
  Users,
  Plus,
  Search,
  Filter,
  CheckCircle2,
  Clock,
  RotateCcw,
  Eye,
  FileText,
  AlertCircle,
  Package,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { Asset, AssetAssignment, AssetCondition } from '../../types/asset.ts';
import { Modal } from '../common/Modal.tsx';
import { EmployeeSearchSelect } from '../common/EmployeeSearchSelect.tsx';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const AssetAssignmentsView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompany } = useCompany();

  const [assignments, setAssignments] = useState<AssetAssignment[]>([]);
  const [availableAssets, setAvailableAssets] = useState<Asset[]>([]);
  const [employeesList, setEmployeesList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ACTIVE');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [formData, setFormData] = useState({
    assetId: '',
    employeeId: '',
    assignedDate: new Date().toISOString().split('T')[0],
    expectedReturnDate: '',
    conditionAtIssue: 'EXCELLENT' as AssetCondition,
    remarks: '',
  });

  const fetchData = async () => {
    if (!selectedCompany) return;
    try {
      setLoading(true);
      const compParam = `?companyId=${selectedCompany.id}`;
      const [asnRes, astRes, empRes] = await Promise.all([
        authFetch(`/api/assets/assignments/list${compParam}`),
        authFetch(`/api/assets${compParam}&status=AVAILABLE`),
        authFetch(`/api/employees${compParam}`),
      ]);

      if (asnRes.ok) setAssignments(await asnRes.json());
      if (astRes.ok) setAvailableAssets(await astRes.json());
      if (empRes.ok) {
        const empData = await empRes.json();
        setEmployeesList(Array.isArray(empData) ? empData : empData.employees || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [selectedCompany]);

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCompany) return;
    if (!formData.assetId || !formData.employeeId) {
      return alert('Please select an asset and an employee');
    }

    try {
      const res = await authFetch('/api/assets/assignments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyId: selectedCompany.id,
          ...formData,
        }),
      });

      if (res.ok) {
        setIsModalOpen(false);
        fetchData();
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to assign asset');
      }
    } catch (err: any) {
      alert(err.message);
    }
  };

  const filtered = assignments.filter((a) => {
    const matchesSearch =
      (a.employeeName || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (a.employeeCode || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (a.assetCode || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (a.assetName || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      a.assignmentNumber.toLowerCase().includes(searchTerm.toLowerCase());

    const matchesStatus = !statusFilter || a.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            <Users className="w-5 h-5 text-teal-600" />
            <span>Asset Assignments & Custody</span>
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Controlled issuance of company property to employees with historical accountability and condition sign-off.
          </p>
        </div>

        <button
          onClick={() => {
            setFormData({
              assetId: availableAssets[0]?.id || '',
              employeeId: employeesList[0]?.id || '',
              assignedDate: new Date().toISOString().split('T')[0],
              expectedReturnDate: '',
              conditionAtIssue: 'EXCELLENT',
              remarks: '',
            });
            setIsModalOpen(true);
          }}
          className="px-4 py-2 bg-teal-600 hover:bg-teal-500 text-white rounded-xl text-xs font-semibold shadow-xs flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>New Assignment</span>
        </button>
      </div>

      {/* Filter Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="relative flex-1 w-full max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search by assignment #, asset tag, employee name or code..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700"
          >
            <option value="">All Statuses</option>
            <option value="ACTIVE">ACTIVE Custody</option>
            <option value="RETURNED">RETURNED</option>
            <option value="TRANSFERRED">TRANSFERRED</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-600">
            <thead className="bg-slate-50 text-slate-700 uppercase tracking-wider font-semibold border-b border-slate-200 text-[11px]">
              <tr>
                <th className="px-4 py-3">Assignment #</th>
                <th className="px-4 py-3">Asset Item</th>
                <th className="px-4 py-3">Assigned Employee</th>
                <th className="px-4 py-3">Department & Plant</th>
                <th className="px-4 py-3">Issue Date</th>
                <th className="px-4 py-3">Condition at Issue</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium">
              {loading ? (
                <tr>
                  <td colSpan={7} className="text-center py-8 text-slate-400">
                    Loading assignments...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-8 text-slate-400">
                    No asset assignments found.
                  </td>
                </tr>
              ) : (
                filtered.map((asn) => (
                  <tr key={asn.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="px-4 py-3 font-mono font-bold text-slate-900">{asn.assignmentNumber}</td>
                    <td className="px-4 py-3">
                      <div className="font-bold text-slate-900">{asn.assetName}</div>
                      <div className="font-mono text-[10px] text-teal-600">
                        {asn.assetCode} • {asn.categoryName}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">{asn.employeeName}</div>
                      <div className="font-mono text-[10px] text-slate-400">{asn.employeeCode}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      <div>{asn.departmentName || '—'}</div>
                      <div className="text-[10px] text-slate-400">{asn.locationName || '—'}</div>
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-700">{asn.assignedDate}</td>
                    <td className="px-4 py-3">
                      <span className="bg-slate-100 text-slate-700 px-2 py-0.5 rounded text-[10px] font-bold">
                        {asn.conditionAtIssue}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          asn.status === 'ACTIVE'
                            ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                            : asn.status === 'TRANSFERRED'
                            ? 'bg-blue-100 text-blue-800 border-blue-200'
                            : 'bg-slate-100 text-slate-700 border-slate-200'
                        }`}
                      >
                        {formatStatusLabel(asn.status)}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Assignment Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Issue Company Property to Personnel"
        maxWidth="lg"
      >
        <form onSubmit={handleAssign} className="space-y-4 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Select Available Asset *</label>
            <select
              value={formData.assetId}
              onChange={(e) => setFormData({ ...formData, assetId: e.target.value })}
              required
              className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800"
            >
              <option value="">Select Asset from Store</option>
              {availableAssets.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.assetCode} — {a.assetName} ({a.categoryName || a.deviceType})
                </option>
              ))}
            </select>
            {availableAssets.length === 0 && (
              <p className="text-[10px] text-amber-600 mt-1">
                No available assets currently in store. Please register a new asset or process a return first.
              </p>
            )}
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Select Employee (Custodian) *</label>
            <EmployeeSearchSelect
              employees={employeesList}
              value={formData.employeeId}
              onChange={(val) => setFormData({ ...formData, employeeId: val })}
              placeholder="Search custodian by ID or name..."
              emptyLabel="Select Employee"
              size="sm"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Assigned Date *</label>
              <input
                type="date"
                value={formData.assignedDate}
                onChange={(e) => setFormData({ ...formData, assignedDate: e.target.value })}
                required
                className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Expected Return Date</label>
              <input
                type="date"
                value={formData.expectedReturnDate}
                onChange={(e) => setFormData({ ...formData, expectedReturnDate: e.target.value })}
                className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Condition at Issue</label>
            <select
              value={formData.conditionAtIssue}
              onChange={(e) => setFormData({ ...formData, conditionAtIssue: e.target.value as AssetCondition })}
              className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800"
            >
              <option value="NEW">NEW</option>
              <option value="EXCELLENT">EXCELLENT</option>
              <option value="GOOD">GOOD</option>
              <option value="FAIR">FAIR</option>
            </select>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Issuance Remarks & Accessories</label>
            <textarea
              rows={2}
              placeholder="e.g. Charger, laptop bag, mouse included. Signed policy agreement on file."
              value={formData.remarks}
              onChange={(e) => setFormData({ ...formData, remarks: e.target.value })}
              className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="px-4 py-2 border border-slate-200 text-slate-600 rounded-xl hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={availableAssets.length === 0}
              className="px-4 py-2 bg-teal-600 hover:bg-teal-500 text-white font-semibold rounded-xl cursor-pointer disabled:opacity-50"
            >
              Confirm Issuance
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
