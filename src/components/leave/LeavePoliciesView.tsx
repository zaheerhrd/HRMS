import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { LeavePolicy, LeaveType } from '../../types/leave.ts';
import { Modal } from '../common/Modal.tsx';
import { LeaveSharedStandardsBanner } from './LeaveSharedStandardsBanner.tsx';
import {
  FileText,
  Plus,
  Edit2,
  CheckCircle,
  Shield,
  Search,
  Sliders,
  Layers,
  Globe,
  Building2,
} from 'lucide-react';

export const LeavePoliciesView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompany, companies } = useCompany();

  const [policies, setPolicies] = useState<LeavePolicy[]>([]);
  const [leaveTypesList, setLeaveTypesList] = useState<LeaveType[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingPolicy, setEditingPolicy] = useState<LeavePolicy | null>(null);

  // Form state
  const [targetCompanyId, setTargetCompanyId] = useState<string>('');
  const [leaveTypeId, setLeaveTypeId] = useState('');
  const [policyCode, setPolicyCode] = useState('');
  const [policyName, setPolicyName] = useState('');
  const [entitlementAmount, setEntitlementAmount] = useState('14.00');
  const [entitlementFrequency, setEntitlementFrequency] = useState('ANNUAL');
  const [accrualFrequency, setAccrualFrequency] = useState('MONTHLY');
  const [accrualStartRule, setAccrualStartRule] = useState('IMMEDIATE');
  const [accrualMethod, setAccrualMethod] = useState('EQUAL_MONTHLY');
  const [carryForwardRule, setCarryForwardRule] = useState('CAPPED_DAYS');
  const [maxCarryForwardDays, setMaxCarryForwardDays] = useState('14.00');
  const [encashmentRule, setEncashmentRule] = useState('AT_YEAR_END');
  const [minBalanceForEncashment, setMinBalanceForEncashment] = useState('7.00');
  const [maxEncashmentDays, setMaxEncashmentDays] = useState('7.00');
  const [maximumBalance, setMaximumBalance] = useState('28.00');
  const [minimumNoticeDays, setMinimumNoticeDays] = useState(3);
  const [documentationRequirement, setDocumentationRequirement] = useState('NONE');
  const [documentationMinDays, setDocumentationMinDays] = useState(3);
  const [sandwichRuleEnabled, setSandwichRuleEnabled] = useState(false);
  const [sandwichRuleScope, setSandwichRuleScope] = useState<'BOTH' | 'WEEKLY_OFF_ONLY' | 'HOLIDAY_ONLY'>('BOTH');
  const [sandwichCountingMode, setSandwichCountingMode] = useState<'BETWEEN_LEAVE_DAYS' | 'ALL_IN_RANGE'>('BETWEEN_LEAVE_DAYS');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchPolicies = async () => {
    setLoading(true);
    try {
      const compParam = selectedCompany ? `?companyId=${selectedCompany.id}` : '';
      const [polRes, typesRes] = await Promise.all([
        authFetch(`/api/leave/policies${compParam}`),
        authFetch(`/api/leave/types${compParam}`),
      ]);

      if (polRes.ok) {
        const data = await polRes.json();
        setPolicies(data.policies || []);
      }
      if (typesRes.ok) {
        const data = await typesRes.json();
        setLeaveTypesList(data.leaveTypes || []);
        if (data.leaveTypes?.length > 0 && !leaveTypeId) {
          setLeaveTypeId(data.leaveTypes[0].id);
        }
      }
    } catch (err) {
      console.error('Error fetching policies:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPolicies();
  }, [selectedCompany]);

  const handleOpenAdd = () => {
    setEditingPolicy(null);
    setTargetCompanyId(selectedCompany?.id || '');
    setPolicyCode('');
    setPolicyName('');
    if (leaveTypesList.length > 0) setLeaveTypeId(leaveTypesList[0].id);
    setEntitlementAmount('14.00');
    setEntitlementFrequency('ANNUAL');
    setAccrualFrequency('MONTHLY');
    setAccrualStartRule('IMMEDIATE');
    setAccrualMethod('EQUAL_MONTHLY');
    setCarryForwardRule('CAPPED_DAYS');
    setMaxCarryForwardDays('14.00');
    setEncashmentRule('AT_YEAR_END');
    setMinBalanceForEncashment('7.00');
    setMaxEncashmentDays('7.00');
    setMaximumBalance('28.00');
    setMinimumNoticeDays(3);
    setDocumentationRequirement('NONE');
    setDocumentationMinDays(3);
    setSandwichRuleEnabled(false);
    setSandwichRuleScope('BOTH');
    setSandwichCountingMode('BETWEEN_LEAVE_DAYS');
    setErrorMsg(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (p: LeavePolicy) => {
    setEditingPolicy(p);
    setTargetCompanyId(p.companyId || '');
    setPolicyCode(p.policyCode || '');
    setPolicyName(p.policyName || '');
    setLeaveTypeId(p.leaveTypeId || (leaveTypesList[0]?.id || ''));
    setEntitlementAmount(String(p.entitlementAmount || '14.00'));
    setEntitlementFrequency(p.entitlementFrequency || 'ANNUAL');
    setAccrualFrequency(p.accrualFrequency || 'MONTHLY');
    setAccrualStartRule(p.accrualStartRule || 'IMMEDIATE');
    setAccrualMethod(p.accrualMethod || 'EQUAL_MONTHLY');
    setCarryForwardRule(p.carryForwardRule || 'NONE');
    setMaxCarryForwardDays(String(p.maxCarryForwardDays || '0.00'));
    setEncashmentRule(p.encashmentRule || 'NOT_ALLOWED');
    setMinBalanceForEncashment(String(p.minBalanceForEncashment || '0.00'));
    setMaxEncashmentDays(String(p.maxEncashmentDays || '0.00'));
    setMaximumBalance(String(p.maximumBalance || '28.00'));
    setMinimumNoticeDays(Number(p.minimumNoticeDays || 3));
    setDocumentationRequirement(p.documentationRequirement || 'NONE');
    setDocumentationMinDays(Number(p.documentationMinDays || 3));
    setSandwichRuleEnabled(Boolean(p.sandwichRuleEnabled));
    setSandwichRuleScope(p.sandwichRuleScope || 'BOTH');
    setSandwichCountingMode(p.sandwichCountingMode || 'BETWEEN_LEAVE_DAYS');
    setErrorMsg(null);
    setIsModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!leaveTypeId || !policyName.trim()) {
      setErrorMsg('Please select a Leave Type and enter a Policy Name.');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);

    const autoCode = policyCode.trim() || ('POL_' + policyName.trim().toUpperCase().replace(/[^A-Z0-9]/g, '_').slice(0, 15) + '_' + Date.now().toString().slice(-4));

    const payload = {
      companyId: targetCompanyId || null,
      leaveTypeId,
      policyCode: autoCode.toUpperCase(),
      policyName: policyName.trim(),
      entitlementAmount,
      entitlementFrequency,
      accrualFrequency,
      accrualStartRule,
      accrualMethod,
      carryForwardRule,
      maxCarryForwardDays,
      encashmentRule,
      minBalanceForEncashment,
      maxEncashmentDays,
      maximumBalance,
      minimumNoticeDays,
      documentationRequirement,
      documentationMinDays,
      sandwichRuleEnabled,
      sandwichRuleScope,
      sandwichCountingMode,
    };

    try {
      const url = editingPolicy ? `/api/leave/policies/${editingPolicy.id}` : '/api/leave/policies';
      const method = editingPolicy ? 'PUT' : 'POST';

      const res = await authFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        setIsModalOpen(false);
        setEditingPolicy(null);
        fetchPolicies();
      } else {
        const err = await res.json();
        setErrorMsg(err.error || `Failed to ${editingPolicy ? 'update' : 'create'} policy`);
      }
    } catch (err: any) {
      console.error('Error saving policy:', err);
      setErrorMsg(`Error ${editingPolicy ? 'updating' : 'creating'} policy`);
    } finally {
      setSubmitting(false);
    }
  };

  const filtered = policies.filter(
    (p) =>
      p.policyName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (p.leaveType?.leaveName || '').toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-5">
      <LeaveSharedStandardsBanner onStandardsUpdated={fetchPolicies} entityName="Leave Policies" />

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Leave Policies Master</h2>
          <p className="text-xs text-slate-500">
            Define accrual frequency, service-based entitlement, encashment gates, carry-forward caps, and documentation triggers.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search policies..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9 pr-4 py-2 border border-slate-300 rounded-xl text-xs bg-white focus:ring-2 focus:ring-blue-500 w-56"
            />
          </div>
          <button
            onClick={handleOpenAdd}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold shadow-sm flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Add Policy
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <table className="w-full text-left text-xs text-slate-600">
          <thead className="bg-slate-50 text-slate-500 border-b border-slate-200 font-semibold uppercase text-[10px]">
            <tr>
              <th className="px-4 py-3">Policy Name</th>
              <th className="px-4 py-3">Leave Type</th>
              <th className="px-4 py-3 text-center">Entitlement</th>
              <th className="px-4 py-3">Accrual Frequency</th>
              <th className="px-4 py-3">Carry Forward Rule</th>
              <th className="px-4 py-3">Encashment Rule</th>
              <th className="px-4 py-3 text-center">Notice / Max Cap</th>
              <th className="px-4 py-3 text-center">Sandwich Rule</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={9} className="px-4 py-8 text-center text-slate-400">
                  Loading leave policies...
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={9} className="px-4 py-8 text-center text-slate-400">
                  No policies configured yet.
                </td>
              </tr>
            ) : (
              filtered.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="px-4 py-3">
                    <div className="font-bold text-slate-900">{p.policyName}</div>
                    <div className="flex items-center gap-1.5 mt-1">
                      {!p.companyId ? (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-semibold">
                          <Globe className="w-2.5 h-2.5" />
                          All Companies (Shared)
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-medium">
                          <Building2 className="w-2.5 h-2.5" />
                          {p.companyName || 'Company Specific'}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold text-white"
                      style={{ backgroundColor: p.leaveType?.colorCode || '#2563EB' }}
                    >
                      {p.leaveType?.leaveName}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-center font-bold text-slate-800">
                    {p.entitlementAmount} days / {p.entitlementFrequency.toLowerCase()}
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-800">{p.accrualFrequency}</div>
                    <div className="text-[10px] text-slate-400">{p.accrualMethod}</div>
                  </td>
                  <td className="px-4 py-3">
                    <span className="font-medium text-slate-800">{p.carryForwardRule}</span>
                    {p.carryForwardRule !== 'NONE' && (
                      <span className="text-[11px] text-slate-500 block">Max: {p.maxCarryForwardDays}d</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span className="font-medium text-slate-800">{p.encashmentRule}</span>
                    {p.encashmentRule !== 'NOT_ALLOWED' && (
                      <span className="text-[11px] text-slate-500 block">Min Bal: {p.minBalanceForEncashment}d</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-center">
                    <div className="text-slate-800 font-medium">Notice: {p.minimumNoticeDays}d</div>
                    <div className="text-[10px] text-slate-400">Max Bal: {p.maximumBalance}d</div>
                  </td>
                  <td className="px-4 py-3 text-center">
                    {p.sandwichRuleEnabled ? (
                      <div>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-bold">
                          <Shield className="w-2.5 h-2.5" />
                          Enabled
                        </span>
                        <span className="text-[10px] text-slate-500 block mt-0.5">
                          {p.sandwichRuleScope === 'WEEKLY_OFF_ONLY'
                            ? 'Weekly Offs'
                            : p.sandwichRuleScope === 'HOLIDAY_ONLY'
                            ? 'Holidays'
                            : 'Offs & Holidays'}
                          {p.sandwichCountingMode === 'ALL_IN_RANGE' ? ' (All)' : ' (Between)'}
                        </span>
                      </div>
                    ) : (
                      <span className="inline-flex items-center px-2 py-0.5 rounded bg-slate-100 text-slate-500 text-[10px] font-medium">
                        Excluded (0d)
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => handleOpenEdit(p)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 transition-colors shadow-2xs cursor-pointer"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingPolicy ? 'Edit Leave Policy' : 'Create Leave Policy'}
        maxWidth="2xl"
      >
        <form onSubmit={handleSave} className="space-y-4 text-xs text-slate-700">
          {errorMsg && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg">{errorMsg}</div>
          )}

          <div>
            <label className="block font-semibold mb-1">Company / Applicability Scope</label>
            <select
              value={targetCompanyId}
              onChange={(e) => setTargetCompanyId(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-xs"
            >
              <option value="">🌐 All Companies (Shared Standard across every legal entity)</option>
              {companies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.companyName} ({c.companyCode})
                </option>
              ))}
            </select>
            <p className="text-[11px] text-slate-500 mt-1">
              Select &ldquo;All Companies (Shared Standard)&rdquo; to share this policy automatically across all existing and new companies.
            </p>
          </div>

          <div>
            <label className="block font-semibold mb-1">
              Policy Name <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={policyName}
              onChange={(e) => setPolicyName(e.target.value)}
              placeholder="e.g. Standard Executive Annual Leave Policy"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
              required
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">Leave Type *</label>
              <select
                value={leaveTypeId}
                onChange={(e) => setLeaveTypeId(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                required
              >
                {leaveTypesList.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.leaveName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold mb-1">Entitlement Amount (Days) *</label>
              <input
                type="number"
                step="0.5"
                value={entitlementAmount}
                onChange={(e) => setEntitlementAmount(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold mb-1">Accrual Frequency</label>
              <select
                value={accrualFrequency}
                onChange={(e) => setAccrualFrequency(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="MONTHLY">Monthly (1/12th)</option>
                <option value="ANNUAL_FRONT_LOAD">Annual Front Load</option>
                <option value="DAILY">Daily Accrual</option>
                <option value="PRORATED_JOINING">Prorated by Joining Date</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold mb-1">Accrual Start</label>
              <select
                value={accrualStartRule}
                onChange={(e) => setAccrualStartRule(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="IMMEDIATE">Immediate on Joining</option>
                <option value="AFTER_PROBATION">After Probation Confirmation</option>
                <option value="SERVICE_COMPLETION">After 1 Year Service</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold mb-1">Max Balance Cap (Days)</label>
              <input
                type="number"
                value={maximumBalance}
                onChange={(e) => setMaximumBalance(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 gap-3 p-3 bg-slate-50 border border-slate-200 rounded-xl">
            <div>
              <label className="block font-semibold mb-1">Carry Forward Rule</label>
              <select
                value={carryForwardRule}
                onChange={(e) => setCarryForwardRule(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="NONE">None (Lapse at Year End)</option>
                <option value="CAPPED_DAYS">Capped Max Days</option>
                <option value="UNLIMITED">Unlimited</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold mb-1">Max CF Days</label>
              <input
                type="number"
                value={maxCarryForwardDays}
                onChange={(e) => setMaxCarryForwardDays(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block font-semibold mb-1">Encashment Rule</label>
              <select
                value={encashmentRule}
                onChange={(e) => setEncashmentRule(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="NOT_ALLOWED">Not Allowed</option>
                <option value="AT_YEAR_END">At Year End</option>
                <option value="ON_SEPARATION">On Separation</option>
                <option value="ANYTIME_MIN_BALANCE">Anytime (with Min Balance)</option>
              </select>
            </div>
          </div>

          {/* Sandwich Rule Configuration */}
          <div className="p-3.5 bg-rose-50/50 border border-rose-200 rounded-xl space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <span className="font-bold text-rose-950 text-xs flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5 text-rose-600" />
                  <span>Sandwich Leave Rule (Holidays & Weekly Offs)</span>
                </span>
                <span className="text-[11px] text-rose-700 block mt-0.5">
                  Count intervening public holidays and/or weekly offs as leave days when applying for leave under this policy.
                </span>
              </div>

              <label className="flex items-center gap-2 text-xs font-semibold text-rose-900 cursor-pointer bg-white px-3 py-1.5 rounded-lg border border-rose-200 shadow-2xs shrink-0">
                <input
                  type="checkbox"
                  checked={sandwichRuleEnabled}
                  onChange={(e) => setSandwichRuleEnabled(e.target.checked)}
                  className="w-3.5 h-3.5 text-rose-600 rounded cursor-pointer"
                />
                <span>Enable Sandwich Rule</span>
              </label>
            </div>

            {sandwichRuleEnabled ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block font-semibold text-rose-950 mb-1">Apply Sandwich Rule To</label>
                  <select
                    value={sandwichRuleScope}
                    onChange={(e) => setSandwichRuleScope(e.target.value as any)}
                    className="w-full px-3 py-2 border border-rose-200 rounded-lg bg-white text-xs"
                  >
                    <option value="BOTH">Both Weekly Offs & Public Holidays</option>
                    <option value="WEEKLY_OFF_ONLY">Weekly Offs Only (Holidays Excluded)</option>
                    <option value="HOLIDAY_ONLY">Public Holidays Only (Weekly Offs Excluded)</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-rose-950 mb-1">Trigger / Counting Mode</label>
                  <select
                    value={sandwichCountingMode}
                    onChange={(e) => setSandwichCountingMode(e.target.value as any)}
                    className="w-full px-3 py-2 border border-rose-200 rounded-lg bg-white text-xs"
                  >
                    <option value="BETWEEN_LEAVE_DAYS">Between Leave Days (Strict Sandwich)</option>
                    <option value="ALL_IN_RANGE">All Off-Days / Holidays Inside Leave Range</option>
                  </select>
                </div>

                <div className="md:col-span-2 text-[11px] text-rose-800 bg-white/80 p-2.5 rounded-lg border border-rose-200">
                  {sandwichCountingMode === 'BETWEEN_LEAVE_DAYS' ? (
                    <span>
                      <strong>Strict Sandwich:</strong> Holidays/weekly offs falling between leave working days (within the same request or bridged by adjacent active leave requests) are deducted as <strong>1.00 day</strong> each.
                    </span>
                  ) : (
                    <span>
                      <strong>Calendar Range Deduction:</strong> Every matching holiday/weekly off between From Date and To Date is deducted as <strong>1.00 day</strong> each.
                    </span>
                  )}
                </div>
              </div>
            ) : (
              <p className="text-[11px] text-slate-600 bg-white/80 p-2 rounded-lg border border-slate-200">
                Currently disabled — matched public holidays and weekly offs inside leave applications are automatically excluded (<strong>0.00 day</strong> deducted).
              </p>
            )}
          </div>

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
              className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-semibold shadow-sm cursor-pointer disabled:opacity-50"
            >
              {submitting ? 'Saving...' : editingPolicy ? 'Save Changes' : 'Create Leave Policy'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
