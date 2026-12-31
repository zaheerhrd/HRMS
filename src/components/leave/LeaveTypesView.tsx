import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { LeaveType, LeaveUnitType, PaidOrUnpaid } from '../../types/leave.ts';
import { Modal } from '../common/Modal.tsx';
import { LeaveSharedStandardsBanner } from './LeaveSharedStandardsBanner.tsx';
import {
  Settings,
  Plus,
  Edit2,
  Trash2,
  CheckCircle,
  XCircle,
  HelpCircle,
  Shield,
  Search,
  Sparkles,
  Building2,
  Globe,
  AlertCircle,
} from 'lucide-react';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const LeaveTypesView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompany, companies } = useCompany();

  const [types, setTypes] = useState<LeaveType[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingType, setEditingType] = useState<LeaveType | null>(null);

  // Form states
  const [targetCompanyId, setTargetCompanyId] = useState<string>('');
  const [leaveCode, setLeaveCode] = useState('');
  const [leaveName, setLeaveName] = useState('');
  const [description, setDescription] = useState('');
  const [paidOrUnpaid, setPaidOrUnpaid] = useState<PaidOrUnpaid>('PAID');
  const [unitType, setUnitType] = useState<LeaveUnitType>('DAYS');
  const [annualQuota, setAnnualQuota] = useState('14.00');
  const [halfDayAllowed, setHalfDayAllowed] = useState(true);
  const [hourlyLeaveAllowed, setHourlyLeaveAllowed] = useState(false);
  const [attachmentRequired, setAttachmentRequired] = useState(false);
  const [medicalDocumentRequired, setMedicalDocumentRequired] = useState(false);
  const [encashable, setEncashable] = useState(false);
  const [carryForwardAllowed, setCarryForwardAllowed] = useState(false);
  const [maximumCarryForward, setMaximumCarryForward] = useState('0.00');
  const [allowNegativeBalance, setAllowNegativeBalance] = useState(false);
  const [colorCode, setColorCode] = useState('#2563EB');
  const [active, setActive] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchLeaveTypes = async () => {
    setLoading(true);
    try {
      const compParam = selectedCompany ? `?companyId=${selectedCompany.id}` : '';
      const res = await authFetch(`/api/leave/types${compParam}`);
      if (res.ok) {
        const data = await res.json();
        setTypes(data.leaveTypes || []);
      }
    } catch (err) {
      console.error('Error fetching leave types:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLeaveTypes();
  }, [selectedCompany]);

  const openCreateModal = () => {
    setEditingType(null);
    setTargetCompanyId(selectedCompany?.id || '');
    setLeaveCode('');
    setLeaveName('');
    setDescription('');
    setPaidOrUnpaid('PAID');
    setUnitType('DAYS');
    setAnnualQuota('14.00');
    setHalfDayAllowed(true);
    setHourlyLeaveAllowed(false);
    setAttachmentRequired(false);
    setMedicalDocumentRequired(false);
    setEncashable(false);
    setCarryForwardAllowed(false);
    setMaximumCarryForward('0.00');
    setAllowNegativeBalance(false);
    setColorCode('#2563EB');
    setActive(true);
    setErrorMsg(null);
    setIsModalOpen(true);
  };

  const openEditModal = (t: LeaveType) => {
    setEditingType(t);
    setTargetCompanyId(t.companyId || '');
    setLeaveCode(t.leaveCode);
    setLeaveName(t.leaveName);
    setDescription(t.description || '');
    setPaidOrUnpaid(t.paidOrUnpaid);
    setUnitType(t.unitType);
    setAnnualQuota(String(t.annualQuota));
    setHalfDayAllowed(t.halfDayAllowed);
    setHourlyLeaveAllowed(t.hourlyLeaveAllowed);
    setAttachmentRequired(t.attachmentRequired);
    setMedicalDocumentRequired(t.medicalDocumentRequired);
    setEncashable(t.encashable);
    setCarryForwardAllowed(t.carryForwardAllowed);
    setMaximumCarryForward(String(t.maximumCarryForward || '0.00'));
    setAllowNegativeBalance(t.allowNegativeBalance);
    setColorCode(t.colorCode || '#2563EB');
    setActive(t.active);
    setErrorMsg(null);
    setIsModalOpen(true);
  };

  const STANDARD_TEMPLATES = [
    { code: 'AL', name: 'Annual Leave', desc: 'Statutory paid annual vacation leave', paid: 'PAID' as const, unit: 'DAYS' as const, quota: '14.00', halfDay: true, hourly: false, encashable: true, cf: true, maxCf: '7.00', medDoc: false, negBal: false, color: '#2563EB' },
    { code: 'CL', name: 'Casual Leave', desc: 'Casual unforeseen personal leave', paid: 'PAID' as const, unit: 'DAYS' as const, quota: '10.00', halfDay: true, hourly: false, encashable: false, cf: false, maxCf: '0.00', medDoc: false, negBal: false, color: '#059669' },
    { code: 'SL', name: 'Sick / Medical Leave', desc: 'Medical illness or health care', paid: 'PAID' as const, unit: 'DAYS' as const, quota: '8.00', halfDay: true, hourly: false, encashable: false, cf: false, maxCf: '0.00', medDoc: true, negBal: false, color: '#DC2626' },
    { code: 'ML', name: 'Maternity Leave', desc: 'Maternity leave for eligible female staff', paid: 'PAID' as const, unit: 'DAYS' as const, quota: '90.00', halfDay: false, hourly: false, encashable: false, cf: false, maxCf: '0.00', medDoc: true, negBal: false, color: '#9333EA' },
    { code: 'PL', name: 'Paternity Leave', desc: 'Paternity leave for new fathers', paid: 'PAID' as const, unit: 'DAYS' as const, quota: '10.00', halfDay: false, hourly: false, encashable: false, cf: false, maxCf: '0.00', medDoc: false, negBal: false, color: '#D97706' },
    { code: 'LWP', name: 'Leave Without Pay', desc: 'Approved unpaid absence', paid: 'UNPAID' as const, unit: 'DAYS' as const, quota: '30.00', halfDay: true, hourly: true, encashable: false, cf: false, maxCf: '0.00', medDoc: false, negBal: true, color: '#64748B' },
  ];

  const applyTemplate = (tpl: typeof STANDARD_TEMPLATES[number]) => {
    setLeaveCode(tpl.code);
    setLeaveName(tpl.name);
    setDescription(tpl.desc);
    setPaidOrUnpaid(tpl.paid);
    setUnitType(tpl.unit);
    setAnnualQuota(tpl.quota);
    setHalfDayAllowed(tpl.halfDay);
    setHourlyLeaveAllowed(tpl.hourly);
    setEncashable(tpl.encashable);
    setCarryForwardAllowed(tpl.cf);
    setMaximumCarryForward(tpl.maxCf);
    setMedicalDocumentRequired(tpl.medDoc);
    setAllowNegativeBalance(tpl.negBal);
    setColorCode(tpl.color);
  };

  const handleDelete = async (t: LeaveType) => {
    if (!window.confirm(`Are you sure you want to delete leave type "${t.leaveName}"? This cannot be undone.`)) {
      return;
    }

    try {
      const res = await authFetch(`/api/leave/types/${t.id}`, { method: 'DELETE' });
      if (res.ok) {
        fetchLeaveTypes();
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to delete leave type');
      }
    } catch (err: any) {
      console.error('Error deleting leave type:', err);
      alert('Network error while deleting leave type');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!leaveName.trim()) {
      setErrorMsg('Leave Name is required (e.g. Annual Leave).');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);

    // Auto-generate code in the background if not editing existing
    const autoCode = editingType?.leaveCode || leaveCode.trim() ||
      (leaveName.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10) || ('LV_' + Date.now().toString().slice(-4)));

    try {
      const payload = {
        companyId: targetCompanyId || null,
        leaveCode: autoCode.toUpperCase(),
        leaveName: leaveName.trim(),
        description: description.trim() || null,
        paidOrUnpaid,
        unitType,
        annualQuota,
        halfDayAllowed,
        hourlyLeaveAllowed,
        attachmentRequired,
        medicalDocumentRequired,
        encashable,
        carryForwardAllowed,
        maximumCarryForward,
        allowNegativeBalance,
        colorCode,
        active,
      };

      const url = editingType ? `/api/leave/types/${editingType.id}` : '/api/leave/types';
      const method = editingType ? 'PATCH' : 'POST';

      const res = await authFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        setIsModalOpen(false);
        fetchLeaveTypes();
      } else {
        const err = await res.json();
        setErrorMsg(err.error || 'Failed to save leave type');
      }
    } catch (err: any) {
      console.error('Error saving leave type:', err);
      setErrorMsg(err.message || 'Error saving leave type');
    } finally {
      setSubmitting(false);
    }
  };

  const filteredTypes = types.filter(
    (t) =>
      t.leaveName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (t.description || '').toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-5">
      <LeaveSharedStandardsBanner onStandardsUpdated={fetchLeaveTypes} entityName="Leave Types" />

      {/* Top Header & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Leave Types Master</h2>
          <p className="text-xs text-slate-500">
            Define and manage all configurable leave classifications, statutory allowances, encashment, and carry-forward rules.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search leave types..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9 pr-4 py-2 border border-slate-300 rounded-xl text-xs bg-white focus:ring-2 focus:ring-blue-500 w-56"
            />
          </div>
          <button
            onClick={openCreateModal}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold shadow-sm flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Add Leave Type
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <table className="w-full text-left text-xs text-slate-600">
          <thead className="bg-slate-50 text-slate-500 border-b border-slate-200 font-semibold uppercase text-[10px]">
            <tr>
              <th className="px-4 py-3">Leave Type</th>
              <th className="px-4 py-3">Type</th>
              <th className="px-4 py-3 text-center">Annual Quota</th>
              <th className="px-4 py-3 text-center">Unit</th>
              <th className="px-4 py-3">Rules & Allowances</th>
              <th className="px-4 py-3 text-center">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                  Loading leave types...
                </td>
              </tr>
            ) : filteredTypes.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                  No leave types found. Add a new type or initialize standard defaults from the dashboard.
                </td>
              </tr>
            ) : (
              filteredTypes.map((t) => (
                <tr key={t.id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      <div
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-white font-bold text-xs shadow-xs"
                        style={{ backgroundColor: t.colorCode || '#2563EB' }}
                      >
                        {t.leaveName.charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-bold text-slate-900">{t.leaveName}</span>
                          {!t.companyId ? (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-semibold">
                              <Globe className="w-2.5 h-2.5" /> All Companies (Shared)
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-medium">
                              <Building2 className="w-2.5 h-2.5" /> {t.companyName || 'Company Specific'}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400 line-clamp-1 max-w-xs">{t.description || '—'}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        t.paidOrUnpaid === 'PAID'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {formatStatusLabel(t.paidOrUnpaid)}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-center font-bold text-slate-800">
                    {t.annualQuota} {t.unitType.toLowerCase()}
                  </td>
                  <td className="px-4 py-3 text-center text-slate-600 font-medium">{t.unitType}</td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1 text-[10px]">
                      {t.halfDayAllowed && (
                        <span className="bg-blue-50 text-blue-700 border border-blue-200 px-1.5 py-0.5 rounded">
                          Half-Day
                        </span>
                      )}
                      {t.hourlyLeaveAllowed && (
                        <span className="bg-purple-50 text-purple-700 border border-purple-200 px-1.5 py-0.5 rounded">
                          Hourly
                        </span>
                      )}
                      {t.carryForwardAllowed && (
                        <span className="bg-amber-50 text-amber-800 border border-amber-200 px-1.5 py-0.5 rounded">
                          CF (Max: {t.maximumCarryForward})
                        </span>
                      )}
                      {t.encashable && (
                        <span className="bg-emerald-50 text-emerald-800 border border-emerald-200 px-1.5 py-0.5 rounded">
                          Encashable
                        </span>
                      )}
                      {t.medicalDocumentRequired && (
                        <span className="bg-rose-50 text-rose-700 border border-rose-200 px-1.5 py-0.5 rounded">
                          Doctor Cert
                        </span>
                      )}
                      {t.allowNegativeBalance && (
                        <span className="bg-slate-100 text-slate-700 px-1.5 py-0.5 rounded">Negative Allowed</span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-center">
                    {t.active ? (
                      <span className="px-2 py-0.5 text-[10px] font-semibold bg-emerald-100 text-emerald-800 rounded-full">
                        Active
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 text-[10px] font-semibold bg-slate-200 text-slate-600 rounded-full">
                        Inactive
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex items-center justify-end gap-1">
                      <button
                        onClick={() => openEditModal(t)}
                        className="p-1.5 hover:bg-slate-100 text-slate-500 hover:text-blue-600 rounded-lg transition-colors cursor-pointer"
                        title="Edit Type"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleDelete(t)}
                        className="p-1.5 hover:bg-rose-50 text-slate-400 hover:text-rose-600 rounded-lg transition-colors cursor-pointer"
                        title="Delete Type"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Create / Edit Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingType ? `Edit Leave Type (${editingType.leaveCode})` : 'New Leave Type'}
        maxWidth="2xl"
      >
        <form onSubmit={handleSave} className="space-y-4 text-xs text-slate-700">
          {/* Company / Applicability Scope */}
          <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg space-y-1.5">
            <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-800">
              <Building2 className="w-3.5 h-3.5 text-blue-600 shrink-0" />
              Company / Applicability Scope
            </label>
            <select
              value={targetCompanyId}
              onChange={(e) => setTargetCompanyId(e.target.value)}
              className="w-full px-3 py-1.5 border border-slate-300 rounded-lg bg-white text-xs"
            >
              <option value="">🌐 All Companies (Shared Standard across every legal entity)</option>
              {companies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.companyName} ({c.companyCode})
                </option>
              ))}
            </select>
          </div>

          {/* Quick-apply templates when creating */}
          {!editingType && (
            <div className="p-2.5 bg-blue-50/70 border border-blue-100 rounded-lg space-y-1.5">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-blue-900">
                <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                Quick-fill from Standard Templates:
              </div>
              <div className="flex flex-wrap gap-1.5">
                {STANDARD_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.name}
                    type="button"
                    onClick={() => applyTemplate(tpl)}
                    className="px-2.5 py-1 bg-white hover:bg-blue-50 text-slate-700 hover:text-blue-700 border border-slate-200 rounded-md text-[11px] font-medium transition-colors shadow-2xs flex items-center gap-1.5 cursor-pointer"
                  >
                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: tpl.color }} />
                    <span>{tpl.name}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
              <div className="flex-1 text-[11px] leading-relaxed">{errorMsg}</div>
            </div>
          )}

          <div>
            <label className="block font-semibold mb-1">
              Leave Name <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={leaveName}
              onChange={(e) => setLeaveName(e.target.value)}
              placeholder="e.g. Annual Vacation Leave"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
              required
            />
          </div>

          <div>
            <label className="block font-semibold mb-1">Description</label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Policy scope and description..."
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div>
              <label className="block font-semibold mb-1">Paid / Unpaid</label>
              <select
                value={paidOrUnpaid}
                onChange={(e) => setPaidOrUnpaid(e.target.value as any)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="PAID">PAID</option>
                <option value="UNPAID">UNPAID</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Unit Type</label>
              <select
                value={unitType}
                onChange={(e) => setUnitType(e.target.value as any)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="DAYS">DAYS</option>
                <option value="HOURS">HOURS</option>
                <option value="HALF_DAY">HALF_DAY</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Annual Quota</label>
              <input
                type="number"
                step="0.5"
                value={annualQuota}
                onChange={(e) => setAnnualQuota(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                required
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Theme Color</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={colorCode}
                  onChange={(e) => setColorCode(e.target.value)}
                  className="w-8 h-8 rounded border border-slate-300 p-0.5 cursor-pointer"
                />
                <span className="font-mono text-[11px]">{colorCode}</span>
              </div>
            </div>
          </div>

          {/* Permissions & Rules Checkboxes */}
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3 p-3 bg-slate-50 border border-slate-200 rounded-xl">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={halfDayAllowed}
                onChange={(e) => setHalfDayAllowed(e.target.checked)}
                className="rounded border-slate-300 text-blue-600"
              />
              <span>Half Day Allowed</span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={hourlyLeaveAllowed}
                onChange={(e) => setHourlyLeaveAllowed(e.target.checked)}
                className="rounded border-slate-300 text-blue-600"
              />
              <span>Hourly Leave Allowed</span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={encashable}
                onChange={(e) => setEncashable(e.target.checked)}
                className="rounded border-slate-300 text-blue-600"
              />
              <span>Encashable</span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={carryForwardAllowed}
                onChange={(e) => setCarryForwardAllowed(e.target.checked)}
                className="rounded border-slate-300 text-blue-600"
              />
              <span>Carry Forward Allowed</span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={medicalDocumentRequired}
                onChange={(e) => setMedicalDocumentRequired(e.target.checked)}
                className="rounded border-slate-300 text-blue-600"
              />
              <span>Doctor Cert Required</span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={allowNegativeBalance}
                onChange={(e) => setAllowNegativeBalance(e.target.checked)}
                className="rounded border-slate-300 text-blue-600"
              />
              <span>Allow Negative Balance</span>
            </label>
          </div>

          {carryForwardAllowed && (
            <div className="w-1/2">
              <label className="block font-semibold mb-1">Max Carry Forward (Days)</label>
              <input
                type="number"
                step="0.5"
                value={maximumCarryForward}
                onChange={(e) => setMaximumCarryForward(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="px-4 py-2 border border-slate-300 rounded-lg hover:bg-slate-100 font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-semibold shadow-sm"
            >
              {submitting ? 'Saving...' : editingType ? 'Update Leave Type' : 'Create Leave Type'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
