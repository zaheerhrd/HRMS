import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  Plus,
  Search,
  CheckCircle2,
  Clock,
  AlertTriangle,
  UserCheck,
  FileCheck,
  Eye,
  Check,
  X,
  Package,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { AssetClearanceRequest } from '../../types/asset.ts';
import { Modal } from '../common/Modal.tsx';
import { EmployeeSearchSelect } from '../common/EmployeeSearchSelect.tsx';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const AssetClearanceView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompany } = useCompany();

  const [clearances, setClearances] = useState<AssetClearanceRequest[]>([]);
  const [employeesList, setEmployeesList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  // Modals
  const [isNewModalOpen, setIsNewModalOpen] = useState(false);
  const [selectedClearance, setSelectedClearance] = useState<any | null>(null);
  const [selectedEmployeeActiveAssets, setSelectedEmployeeActiveAssets] = useState<any[]>([]);

  // Form State
  const [formData, setFormData] = useState({
    employeeId: '',
    separationDate: new Date().toISOString().split('T')[0],
    remarks: '',
  });

  // Exception / Complete State
  const [exceptionReason, setExceptionReason] = useState('');

  const fetchData = async () => {
    if (!selectedCompany) return;
    try {
      setLoading(true);
      const compParam = `?companyId=${selectedCompany.id}`;
      const [clrRes, empRes] = await Promise.all([
        authFetch(`/api/assets/clearance/list${compParam}`),
        authFetch(`/api/employees${compParam}`),
      ]);

      if (clrRes.ok) setClearances(await clrRes.json());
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

  const handleCreateClearance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCompany) return;
    if (!formData.employeeId) return alert('Select an employee');

    try {
      const res = await authFetch('/api/assets/clearance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyId: selectedCompany.id,
          ...formData,
        }),
      });

      if (res.ok) {
        setIsNewModalOpen(false);
        fetchData();
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to initiate clearance');
      }
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleInspectEmployee = async (clr: AssetClearanceRequest) => {
    try {
      setSelectedClearance(clr);
      const res = await authFetch(`/api/assets/clearance/employee/${clr.employeeId}`);
      if (res.ok) {
        const data = await res.json();
        setSelectedEmployeeActiveAssets(data.activeItems || []);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleCompleteClearance = async (id: string, isException = false) => {
    try {
      const res = await authFetch(`/api/assets/clearance/${id}/complete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          exceptionReason: isException ? exceptionReason : null,
        }),
      });

      if (res.ok) {
        setSelectedClearance(null);
        fetchData();
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to complete clearance');
      }
    } catch (err: any) {
      alert(err.message);
    }
  };

  const filtered = clearances.filter(
    (c) =>
      c.clearanceNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (c.employeeName && c.employeeName.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (c.employeeCode && c.employeeCode.toLowerCase().includes(searchTerm.toLowerCase()))
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-purple-600" />
            <span>Employee Separation Asset Clearance</span>
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Automated exit clearance verification ensuring all corporate hardware, SIM cards, vehicles, fuel cards, and tools are safely recovered prior to final settlement.
          </p>
        </div>

        <button
          onClick={() => {
            setFormData({
              employeeId: employeesList[0]?.id || '',
              separationDate: new Date().toISOString().split('T')[0],
              remarks: '',
            });
            setIsNewModalOpen(true);
          }}
          className="px-4 py-2 bg-purple-600 hover:bg-purple-500 text-white rounded-xl text-xs font-semibold shadow-xs flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Initiate Exit Clearance</span>
        </button>
      </div>

      {/* Search */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs flex items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search clearances by clearance #, employee name or code..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-purple-500/20"
          />
        </div>
        <div className="text-xs text-slate-500 font-medium">
          Total Clearance Requests: <strong className="text-slate-900">{filtered.length}</strong>
        </div>
      </div>

      {/* Clearances Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-600">
            <thead className="bg-slate-50 text-slate-700 uppercase tracking-wider font-semibold border-b border-slate-200 text-[11px]">
              <tr>
                <th className="px-4 py-3">Clearance #</th>
                <th className="px-4 py-3">Separating Employee</th>
                <th className="px-4 py-3">Department</th>
                <th className="px-4 py-3">Exit Date</th>
                <th className="px-4 py-3">Issued Items</th>
                <th className="px-4 py-3">Pending Items</th>
                <th className="px-4 py-3">Clearance Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium">
              {loading ? (
                <tr>
                  <td colSpan={8} className="text-center py-8 text-slate-400">
                    Loading clearances...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="text-center py-8 text-slate-400">
                    No clearance requests found.
                  </td>
                </tr>
              ) : (
                filtered.map((clr) => (
                  <tr key={clr.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="px-4 py-3 font-mono font-bold text-slate-900">{clr.clearanceNumber}</td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">{clr.employeeName}</div>
                      <div className="font-mono text-[10px] text-slate-400">{clr.employeeCode}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{clr.departmentName || '—'}</td>
                    <td className="px-4 py-3 font-mono text-slate-700">{clr.separationDate || 'Immediate'}</td>
                    <td className="px-4 py-3 font-mono font-bold text-slate-900">{clr.totalAssetsIssued}</td>
                    <td className="px-4 py-3 font-mono font-bold text-rose-600">{clr.pendingAssetsCount}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          clr.status === 'CLEARED'
                            ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                            : clr.status === 'EXCEPTION_APPROVED'
                            ? 'bg-purple-100 text-purple-800 border-purple-200'
                            : 'bg-amber-100 text-amber-800 border-amber-200'
                        }`}
                      >
                        {formatStatusLabel(clr.status)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => handleInspectEmployee(clr)}
                        className="px-2.5 py-1 bg-purple-50 hover:bg-purple-100 text-purple-700 font-semibold rounded-lg text-xs cursor-pointer inline-flex items-center gap-1"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Inspect Items</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Initiate Clearance Modal */}
      <Modal
        isOpen={isNewModalOpen}
        onClose={() => setIsNewModalOpen(false)}
        title="Initiate Separation Asset Clearance"
        maxWidth="md"
      >
        <form onSubmit={handleCreateClearance} className="space-y-4 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Select Resigning Employee *</label>
            <EmployeeSearchSelect
              employees={employeesList}
              value={formData.employeeId}
              onChange={(val) => setFormData({ ...formData, employeeId: val })}
              placeholder="Search employee by ID or name..."
              emptyLabel="Select Employee"
              includeInactive
              size="sm"
              required
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Last Working Day / Exit Date</label>
            <input
              type="date"
              value={formData.separationDate}
              onChange={(e) => setFormData({ ...formData, separationDate: e.target.value })}
              className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Remarks</label>
            <textarea
              rows={2}
              placeholder="e.g. Resignation accepted by HR. Clearance required before final settlement voucher."
              value={formData.remarks}
              onChange={(e) => setFormData({ ...formData, remarks: e.target.value })}
              className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setIsNewModalOpen(false)}
              className="px-4 py-2 border border-slate-200 text-slate-600 rounded-xl hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-purple-600 hover:bg-purple-500 text-white font-semibold rounded-xl cursor-pointer"
            >
              Create Clearance Request
            </button>
          </div>
        </form>
      </Modal>

      {/* Inspect Items & Audit Drawer/Modal */}
      {selectedClearance && (
        <Modal
          isOpen={Boolean(selectedClearance)}
          onClose={() => setSelectedClearance(null)}
          title={`Asset Clearance Audit: ${selectedClearance.employeeName} (${selectedClearance.clearanceNumber})`}
          maxWidth="2xl"
        >
          <div className="space-y-4 text-xs">
            <div className="p-3 bg-purple-50 rounded-xl border border-purple-200 flex items-center justify-between">
              <div>
                <span className="text-[10px] uppercase font-bold text-purple-700">Clearance Status</span>
                <p className="font-bold text-slate-900 text-sm">{formatStatusLabel(selectedClearance.status)}</p>
              </div>
              <div className="text-right">
                <span className="text-[10px] uppercase font-bold text-purple-700">Active Issued Assets</span>
                <p className="font-mono font-bold text-rose-700 text-sm">
                  {selectedEmployeeActiveAssets.length} Unreturned Items
                </p>
              </div>
            </div>

            {/* List of unreturned items */}
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <div className="p-3 bg-slate-50 border-b border-slate-200 font-bold text-slate-800">
                Outstanding Company Property Requiring Physical Return
              </div>
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-100 text-slate-600 text-[10px] uppercase border-b border-slate-200">
                  <tr>
                    <th className="px-3 py-2">Asset Tag</th>
                    <th className="px-3 py-2">Item Name</th>
                    <th className="px-3 py-2">Category</th>
                    <th className="px-3 py-2">Issued On</th>
                    <th className="px-3 py-2">Condition</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {selectedEmployeeActiveAssets.length > 0 ? (
                    selectedEmployeeActiveAssets.map((item) => (
                      <tr key={item.assignmentId}>
                        <td className="px-3 py-2 font-mono font-bold text-teal-700">{item.assetCode}</td>
                        <td className="px-3 py-2 font-bold text-slate-900">{item.assetName}</td>
                        <td className="px-3 py-2 text-slate-600">{item.categoryName}</td>
                        <td className="px-3 py-2 font-mono text-slate-600">{item.assignedDate}</td>
                        <td className="px-3 py-2 text-slate-700">{item.condition}</td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={5} className="text-center py-6 text-emerald-700 font-semibold">
                        <CheckCircle2 className="w-5 h-5 mx-auto mb-1 text-emerald-600" />
                        All assets have been returned to company store. Zero outstanding items!
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Action Buttons */}
            {selectedClearance.status !== 'CLEARED' && selectedClearance.status !== 'EXCEPTION_APPROVED' && (
              <div className="pt-3 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3">
                {selectedEmployeeActiveAssets.length === 0 ? (
                  <button
                    onClick={() => handleCompleteClearance(selectedClearance.id, false)}
                    className="w-full sm:w-auto px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                    <span>Sign Off & Mark 100% Cleared</span>
                  </button>
                ) : (
                  <div className="w-full space-y-2">
                    <p className="text-[11px] text-amber-700">
                      * Cannot sign-off normally while assets are outstanding. To approve an authorized HR waiver, provide exception justification:
                    </p>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        placeholder="Exception reason (e.g. Executive buy-out approved, replacement deduction taken)"
                        value={exceptionReason}
                        onChange={(e) => setExceptionReason(e.target.value)}
                        className="flex-1 px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                      />
                      <button
                        onClick={() => {
                          if (!exceptionReason) return alert('Provide an exception reason');
                          handleCompleteClearance(selectedClearance.id, true);
                        }}
                        className="px-3 py-1.5 bg-purple-700 hover:bg-purple-600 text-white font-bold rounded-lg cursor-pointer"
                      >
                        Approve Exception
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
};
