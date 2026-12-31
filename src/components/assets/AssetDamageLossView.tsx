import React, { useState, useEffect } from 'react';
import {
  AlertTriangle,
  Plus,
  Search,
  Filter,
  CheckCircle2,
  Clock,
  ShieldAlert,
  DollarSign,
  FileText,
  User,
  Wrench,
  Check,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { Asset, AssetDamageLossReport } from '../../types/asset.ts';
import { Modal } from '../common/Modal.tsx';
import { EmployeeSearchSelect } from '../common/EmployeeSearchSelect.tsx';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const AssetDamageLossView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompany } = useCompany();

  const [reports, setReports] = useState<AssetDamageLossReport[]>([]);
  const [allAssets, setAllAssets] = useState<Asset[]>([]);
  const [employeesList, setEmployeesList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState('');

  // Modals
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [selectedReport, setSelectedReport] = useState<AssetDamageLossReport | null>(null);
  const [isResolveModalOpen, setIsResolveModalOpen] = useState(false);

  // Form State
  const [formData, setFormData] = useState({
    incidentType: 'DAMAGE' as 'DAMAGE' | 'LOSS',
    assetId: '',
    employeeId: '',
    incidentDate: new Date().toISOString().split('T')[0],
    lastKnownLocation: '',
    description: '',
    circumstances: '',
    damageType: 'SCREEN_CRACK',
    condition: 'DAMAGED',
    estimatedCost: '',
    policeReportReference: '',
    employeeStatement: '',
    managerRemarks: '',
  });

  // Resolve State
  const [resolveData, setResolveData] = useState({
    investigationOutcome: 'REPAIRABLE',
    financialRecoveryApproved: false,
    recoveryAmount: '',
    remarks: '',
  });

  const fetchData = async () => {
    if (!selectedCompany) return;
    try {
      setLoading(true);
      const compParam = `?companyId=${selectedCompany.id}`;
      const [dmgRes, astRes, empRes] = await Promise.all([
        authFetch(`/api/assets/damage-loss/list${compParam}`),
        authFetch(`/api/assets${compParam}`),
        authFetch(`/api/employees${compParam}`),
      ]);

      if (dmgRes.ok) setReports(await dmgRes.json());
      if (astRes.ok) setAllAssets(await astRes.json());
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

  const handleCreateReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCompany) return;
    if (!formData.assetId || !formData.description) {
      return alert('Asset and incident description are required');
    }

    try {
      const res = await authFetch('/api/assets/damage-loss', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyId: selectedCompany.id,
          ...formData,
        }),
      });

      if (res.ok) {
        setIsReportModalOpen(false);
        fetchData();
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to submit incident report');
      }
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleResolve = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedReport) return;

    try {
      const res = await authFetch(`/api/assets/damage-loss/${selectedReport.id}/resolve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(resolveData),
      });

      if (res.ok) {
        setIsResolveModalOpen(false);
        setSelectedReport(null);
        fetchData();
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to resolve incident');
      }
    } catch (err: any) {
      alert(err.message);
    }
  };

  const filtered = reports.filter((r) => {
    const matchesSearch =
      r.incidentNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (r.assetName && r.assetName.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (r.assetCode && r.assetCode.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (r.employeeName && r.employeeName.toLowerCase().includes(searchTerm.toLowerCase()));

    const matchesType = !typeFilter || r.incidentType === typeFilter;
    return matchesSearch && matchesType;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-rose-600" />
            <span>Asset Damage & Loss Incidents</span>
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Formal incident reporting, HR investigations, recovery authorizations, and optional payroll deduction linkages.
          </p>
        </div>

        <button
          onClick={() => {
            const first = allAssets[0];
            setFormData({
              incidentType: 'DAMAGE',
              assetId: first?.id || '',
              employeeId: first?.currentCustodianEmployeeId || '',
              incidentDate: new Date().toISOString().split('T')[0],
              lastKnownLocation: '',
              description: '',
              circumstances: '',
              damageType: 'SCREEN_CRACK',
              condition: 'DAMAGED',
              estimatedCost: '',
              policeReportReference: '',
              employeeStatement: '',
              managerRemarks: '',
            });
            setIsReportModalOpen(true);
          }}
          className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-semibold shadow-xs flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Report Incident</span>
        </button>
      </div>

      {/* Filter */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="relative flex-1 w-full max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search incident #, asset tag, employee name..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-rose-500/20"
          />
        </div>

        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700"
        >
          <option value="">All Incidents</option>
          <option value="DAMAGE">Damage Reports</option>
          <option value="LOSS">Loss & Theft Reports</option>
        </select>
      </div>

      {/* Incidents Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-600">
            <thead className="bg-slate-50 text-slate-700 uppercase tracking-wider font-semibold border-b border-slate-200 text-[11px]">
              <tr>
                <th className="px-4 py-3">Incident #</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Asset Item</th>
                <th className="px-4 py-3">Custodian</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Est. Cost</th>
                <th className="px-4 py-3">Investigation</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium">
              {loading ? (
                <tr>
                  <td colSpan={9} className="text-center py-8 text-slate-400">
                    Loading incident reports...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={9} className="text-center py-8 text-slate-400">
                    No damage or loss incidents reported.
                  </td>
                </tr>
              ) : (
                filtered.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="px-4 py-3 font-mono font-bold text-slate-900">{r.incidentNumber}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          r.incidentType === 'LOSS'
                            ? 'bg-red-100 text-red-800 border border-red-200'
                            : 'bg-amber-100 text-amber-800 border border-amber-200'
                        }`}
                      >
                        {r.incidentType}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-bold text-slate-900">{r.assetName}</div>
                      <div className="font-mono text-[10px] text-teal-600">{r.assetCode}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">{r.employeeName || 'Unknown'}</div>
                      <div className="font-mono text-[10px] text-slate-400">{r.employeeCode}</div>
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-700">{formatDate(r.incidentDate)}</td>
                    <td className="px-4 py-3 font-mono text-slate-800">
                      Rs. {Number(r.estimatedCost || 0).toLocaleString()}
                    </td>
                    <td className="px-4 py-3">
                      <span className="bg-slate-100 text-slate-700 px-2 py-0.5 rounded text-[10px] font-semibold">
                        {r.investigationOutcome || 'PENDING'}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          r.status === 'RESOLVED'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {formatStatusLabel(r.status)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {r.status !== 'RESOLVED' ? (
                        <button
                          onClick={() => {
                            setSelectedReport(r);
                            setResolveData({
                              investigationOutcome: 'REPAIRABLE',
                              financialRecoveryApproved: false,
                              recoveryAmount: String(r.estimatedCost || '0'),
                              remarks: '',
                            });
                            setIsResolveModalOpen(true);
                          }}
                          className="px-2.5 py-1 bg-teal-50 hover:bg-teal-100 text-teal-700 rounded-lg text-xs font-semibold cursor-pointer"
                        >
                          Resolve
                        </button>
                      ) : (
                        <span className="text-slate-400 text-xs font-semibold">Closed</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Report Modal */}
      <Modal
        isOpen={isReportModalOpen}
        onClose={() => setIsReportModalOpen(false)}
        title="Submit Damage or Loss Incident Report"
        maxWidth="lg"
      >
        <form onSubmit={handleCreateReport} className="space-y-4 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Incident Type *</label>
              <select
                value={formData.incidentType}
                onChange={(e) => setFormData({ ...formData, incidentType: e.target.value as any })}
                className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800"
              >
                <option value="DAMAGE">Physical Damage / Defect</option>
                <option value="LOSS">Loss / Theft / Misplaced</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Incident Date *</label>
              <input
                type="date"
                value={formData.incidentDate}
                onChange={(e) => setFormData({ ...formData, incidentDate: e.target.value })}
                required
                className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Select Affected Asset *</label>
            <select
              value={formData.assetId}
              onChange={(e) => {
                const ast = allAssets.find((a) => a.id === e.target.value);
                setFormData((prev) => ({
                  ...prev,
                  assetId: e.target.value,
                  employeeId: ast?.currentCustodianEmployeeId || prev.employeeId,
                }));
              }}
              required
              className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800"
            >
              <option value="">Select Asset</option>
              {allAssets.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.assetCode} — {a.assetName} (Custodian: {a.currentCustodianName || 'Store'})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Custodian / Employee Responsible</label>
              <EmployeeSearchSelect
                employees={employeesList}
                value={formData.employeeId}
                onChange={(val) => setFormData({ ...formData, employeeId: val })}
                placeholder="Search employee by ID or name..."
                emptyLabel="None / In Store"
                allowClear
                size="sm"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Estimated Cost (PKR)</label>
              <input
                type="number"
                placeholder="0.00"
                value={formData.estimatedCost}
                onChange={(e) => setFormData({ ...formData, estimatedCost: e.target.value })}
                className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Description of Incident *</label>
            <textarea
              rows={2}
              placeholder="Detailed description of what occurred, cracked screen, liquid spill, accident, etc."
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              required
              className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setIsReportModalOpen(false)}
              className="px-4 py-2 border border-slate-200 text-slate-600 rounded-xl hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white font-semibold rounded-xl cursor-pointer"
            >
              Submit Report
            </button>
          </div>
        </form>
      </Modal>

      {/* Resolve Incident Modal */}
      {selectedReport && (
        <Modal
          isOpen={isResolveModalOpen}
          onClose={() => {
            setIsResolveModalOpen(false);
            setSelectedReport(null);
          }}
          title={`Resolve Incident: ${selectedReport.incidentNumber}`}
          maxWidth="md"
        >
          <form onSubmit={handleResolve} className="space-y-4 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Investigation Outcome *</label>
              <select
                value={resolveData.investigationOutcome}
                onChange={(e) => setResolveData({ ...resolveData, investigationOutcome: e.target.value })}
                className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800"
              >
                <option value="REPAIRABLE">Approved for Commercial Repair</option>
                <option value="SCRAP">Scrap / Write-off (Company Loss)</option>
                <option value="EMPLOYEE_RESPONSIBILITY">Employee Negligence Confirmed</option>
                <option value="FOUND">Asset Recovered / Found</option>
              </select>
            </div>

            <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl space-y-2">
              <label className="flex items-center gap-2 text-slate-800 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={resolveData.financialRecoveryApproved}
                  onChange={(e) => setResolveData({ ...resolveData, financialRecoveryApproved: e.target.checked })}
                  className="rounded text-teal-600 focus:ring-teal-500"
                />
                <span>Authorize Financial Recovery / Salary Deduction</span>
              </label>

              {resolveData.financialRecoveryApproved && (
                <div>
                  <label className="block text-[11px] text-slate-600 mb-1">Approved Recovery Amount (PKR)</label>
                  <input
                    type="number"
                    value={resolveData.recoveryAmount}
                    onChange={(e) => setResolveData({ ...resolveData, recoveryAmount: e.target.value })}
                    className="w-full px-3 py-1.5 bg-white border border-amber-300 rounded-lg text-xs"
                  />
                  <p className="text-[10px] text-slate-500 mt-1">
                    * Creates a linked deduction in Payroll Adjustments for the active pay period.
                  </p>
                </div>
              )}
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Final Resolution Notes</label>
              <textarea
                rows={2}
                placeholder="Investigation findings and management decision notes"
                value={resolveData.remarks}
                onChange={(e) => setResolveData({ ...resolveData, remarks: e.target.value })}
                className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800"
              />
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setIsResolveModalOpen(false)}
                className="px-4 py-2 border border-slate-200 text-slate-600 rounded-xl hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-teal-600 hover:bg-teal-500 text-white font-semibold rounded-xl cursor-pointer"
              >
                Close & Resolve
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
};
