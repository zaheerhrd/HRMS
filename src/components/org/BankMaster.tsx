import React, { useState, useEffect, useMemo } from 'react';
import { BankMaster as BankMasterType } from '../../types/hrms.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import {
  Landmark,
  Plus,
  Search,
  CheckCircle2,
  XCircle,
  Edit2,
  Trash2,
  Building2,
  Users,
  ShieldCheck,
  Star,
  ExternalLink,
  Info,
} from 'lucide-react';
import { Modal } from '../common/Modal.tsx';
import { ConfirmModal } from '../common/ConfirmModal.tsx';

export const BankMaster: React.FC = () => {
  const { authFetch } = useAuth();

  const [banks, setBanks] = useState<BankMasterType[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');

  // Modal states
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'create' | 'edit'>('create');
  const [selectedBank, setSelectedBank] = useState<BankMasterType | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  // Confirm delete modal
  const [confirmDelete, setConfirmDelete] = useState<{
    isOpen: boolean;
    bank: BankMasterType | null;
  }>({ isOpen: false, bank: null });

  const [formData, setFormData] = useState({
    bankName: '',
    bankCode: '',
    shortName: '',
    clearingCode: '',
    swiftCode: '',
    isActive: true,
    isPrimarySalaryBank: false,
    remarks: '',
  });

  const fetchBanks = async () => {
    try {
      setLoading(true);
      const res = await authFetch('/api/banks?includeInactive=true');
      if (res.ok) {
        const data = await res.json();
        setBanks(Array.isArray(data) ? data : []);
      }
    } catch (err) {
      console.error('Error fetching banks:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBanks();
  }, []);

  const resetForm = () => {
    setFormData({
      bankName: '',
      bankCode: '',
      shortName: '',
      clearingCode: '',
      swiftCode: '',
      isActive: true,
      isPrimarySalaryBank: false,
      remarks: '',
    });
    setFormError('');
  };

  const handleAddNew = () => {
    resetForm();
    setSelectedBank(null);
    setModalMode('create');
    setIsModalOpen(true);
  };

  const handleEdit = (bank: BankMasterType) => {
    resetForm();
    setSelectedBank(bank);
    setFormData({
      bankName: bank.bankName,
      bankCode: bank.bankCode,
      shortName: bank.shortName || '',
      clearingCode: bank.clearingCode || '',
      swiftCode: bank.swiftCode || '',
      isActive: bank.isActive,
      isPrimarySalaryBank: Boolean(bank.isPrimarySalaryBank),
      remarks: bank.remarks || '',
    });
    setModalMode('edit');
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!formData.bankName.trim()) {
      setFormError('Bank Name is required.');
      return;
    }
    if (!formData.bankCode.trim()) {
      setFormError('Bank Code / Abbreviation is required.');
      return;
    }

    try {
      setSubmitting(true);
      const url = modalMode === 'create' ? '/api/banks' : `/api/banks/${selectedBank?.id}`;
      const method = modalMode === 'create' ? 'POST' : 'PUT';

      const res = await authFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData),
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || 'Failed to save bank');
      }

      setIsModalOpen(false);
      resetForm();
      await fetchBanks();
    } catch (err: any) {
      setFormError(err.message || 'An unexpected error occurred.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStatus = async (bank: BankMasterType) => {
    try {
      const res = await authFetch(`/api/banks/${bank.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: !bank.isActive }),
      });
      if (res.ok) {
        await fetchBanks();
      }
    } catch (err) {
      console.error('Failed to toggle status:', err);
    }
  };

  const handleSetPrimary = async (bank: BankMasterType) => {
    try {
      const res = await authFetch(`/api/banks/${bank.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isPrimarySalaryBank: true }),
      });
      if (res.ok) {
        await fetchBanks();
      }
    } catch (err) {
      console.error('Failed to set primary bank:', err);
    }
  };

  const handleDelete = async () => {
    if (!confirmDelete.bank) return;
    try {
      const res = await authFetch(`/api/banks/${confirmDelete.bank.id}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        setConfirmDelete({ isOpen: false, bank: null });
        await fetchBanks();
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to delete bank');
      }
    } catch (err) {
      console.error('Error deleting bank:', err);
    }
  };

  // Filtered list
  const filteredBanks = useMemo(() => {
    return banks.filter((b) => {
      const matchesSearch =
        searchTerm === '' ||
        b.bankName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        b.bankCode.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (b.shortName && b.shortName.toLowerCase().includes(searchTerm.toLowerCase()));

      const matchesStatus =
        statusFilter === 'ALL' ||
        (statusFilter === 'ACTIVE' && b.isActive) ||
        (statusFilter === 'INACTIVE' && !b.isActive);

      return matchesSearch && matchesStatus;
    });
  }, [banks, searchTerm, statusFilter]);

  // Metrics
  const totalBanks = banks.length;
  const activeBanks = banks.filter((b) => b.isActive).length;
  const primaryBank = banks.find((b) => b.isPrimarySalaryBank);
  const totalLinkedStaff = banks.reduce((sum, b) => sum + (b.employeeCount || 0), 0);

  return (
    <div className="space-y-6">
      {/* Title & Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-5 rounded-xl border border-slate-200 shadow-2xs">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-indigo-50 border border-indigo-100 rounded-xl text-indigo-600">
            <Landmark className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              Bank Master Catalog & Disbursement Channels
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Maintain standard corporate banking institutions to prevent typo discrepancies (e.g. &quot;Bank Al Habib Limited&quot; vs &quot;Bank Alhabib Ltd&quot;) and ensure flawless salary disbursement.
            </p>
          </div>
        </div>
        <button
          onClick={handleAddNew}
          className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold shadow-xs transition-colors shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Add New Bank</span>
        </button>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
            Defined Banks
          </span>
          <span className="text-2xl font-bold text-slate-900 mt-1 block">{totalBanks}</span>
          <span className="text-[11px] text-slate-400 mt-0.5 block">Approved in Master Catalog</span>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <span className="text-[11px] font-semibold text-emerald-600 uppercase tracking-wider block">
            Active Channels
          </span>
          <span className="text-2xl font-bold text-emerald-700 mt-1 block">{activeBanks}</span>
          <span className="text-[11px] text-emerald-600 mt-0.5 block">Available for Staff Selection</span>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <span className="text-[11px] font-semibold text-indigo-600 uppercase tracking-wider block">
            Primary Corporate Bank
          </span>
          <span className="text-base font-bold text-indigo-900 mt-1 block truncate">
            {primaryBank ? primaryBank.shortName || primaryBank.bankCode : 'None Selected'}
          </span>
          <span className="text-[11px] text-slate-400 mt-0.5 block truncate">
            {primaryBank?.bankName || 'Default payroll disbursement'}
          </span>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
            Linked Employee Accounts
          </span>
          <span className="text-2xl font-bold text-slate-800 mt-1 block">{totalLinkedStaff}</span>
          <span className="text-[11px] text-slate-400 mt-0.5 block">Registered Across Companies</span>
        </div>
      </div>

      {/* Controlled Master Banner */}
      <div className="bg-indigo-50/70 border border-indigo-200 rounded-xl p-3.5 flex items-start gap-3 text-xs text-indigo-900">
        <ShieldCheck className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
        <div>
          <span className="font-bold">Controlled Single-Source Banking:</span> All employee profiles, onboarding registrations, and payroll advice files strictly select from these defined institutions. Creating or editing a bank here standardizes the name everywhere automatically.
        </div>
      </div>

      {/* Search & Filters */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
          <input
            type="text"
            placeholder="Search bank name, code, or short name..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 focus:bg-white"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as any)}
            className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700 focus:outline-none"
          >
            <option value="ALL">All Statuses ({banks.length})</option>
            <option value="ACTIVE">Active Only ({activeBanks})</option>
            <option value="INACTIVE">Inactive Only ({banks.length - activeBanks})</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-600">
            <thead className="bg-slate-50 text-slate-700 uppercase font-bold text-[11px] border-b border-slate-200 tracking-wider">
              <tr>
                <th className="py-3 px-4">#</th>
                <th className="py-3 px-4">Bank Name & Brand</th>
                <th className="py-3 px-4">Code / Abbr.</th>
                <th className="py-3 px-4">Clearing / SWIFT</th>
                <th className="py-3 px-4 text-center">Linked Staff</th>
                <th className="py-3 px-4 text-center">Status</th>
                <th className="py-3 px-4 text-center">Primary Bank</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400">
                    Loading bank catalog...
                  </td>
                </tr>
              ) : filteredBanks.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400">
                    No banks match your search filter.
                  </td>
                </tr>
              ) : (
                filteredBanks.map((b, idx) => (
                  <tr key={b.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-4 font-mono text-slate-400 text-[11px]">{idx + 1}</td>
                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
                        <Landmark className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>{b.bankName}</span>
                      </div>
                      {b.shortName && (
                        <div className="text-[11px] text-slate-500 ml-5 font-medium">{b.shortName}</div>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded font-mono font-bold bg-indigo-50 text-indigo-700 border border-indigo-100 text-[11px]">
                        {b.bankCode}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-slate-500">
                      {b.clearingCode || b.swiftCode ? (
                        <div>
                          {b.clearingCode && <div>{b.clearingCode}</div>}
                          {b.swiftCode && <div className="text-slate-400">{b.swiftCode}</div>}
                        </div>
                      ) : (
                        <span className="text-slate-300 italic">—</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-center font-mono">
                      {b.employeeCount && b.employeeCount > 0 ? (
                        <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-bold border border-emerald-100 text-[11px]">
                          {b.employeeCount} staff
                        </span>
                      ) : (
                        <span className="text-slate-400 text-[11px]">0</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <button
                        type="button"
                        onClick={() => handleToggleStatus(b)}
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold cursor-pointer transition-colors ${
                          b.isActive
                            ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                        title="Click to toggle Active / Inactive"
                      >
                        {b.isActive ? (
                          <>
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                            <span>Active</span>
                          </>
                        ) : (
                          <>
                            <XCircle className="w-3 h-3 text-slate-400" />
                            <span>Inactive</span>
                          </>
                        )}
                      </button>
                    </td>
                    <td className="py-3 px-4 text-center">
                      {b.isPrimarySalaryBank ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                          <Star className="w-3 h-3 text-amber-600 fill-amber-500" />
                          <span>Primary</span>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleSetPrimary(b)}
                          className="text-[11px] text-slate-400 hover:text-amber-700 underline cursor-pointer"
                          title="Set as primary corporate salary bank"
                        >
                          Set Primary
                        </button>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => handleEdit(b)}
                          className="p-1 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded"
                          title="Edit Bank"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDelete({ isOpen: true, bank: b })}
                          className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded"
                          title="Delete or Deactivate Bank"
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
      </div>

      {/* Add / Edit Bank Modal */}
      {isModalOpen && (
        <Modal
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
          title={modalMode === 'create' ? 'Add New Bank Channel' : 'Edit Bank Information'}
        >
          <form onSubmit={handleSubmit} className="space-y-4 text-xs">
            {formError && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-700 text-xs">
                {formError}
              </div>
            )}

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Official Bank Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                placeholder="e.g. Bank AL Habib Limited"
                value={formData.bankName}
                onChange={(e) => setFormData({ ...formData, bankName: e.target.value })}
                className="w-full p-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500"
                required
              />
              <span className="text-[10px] text-slate-400 mt-0.5 block">
                Standard full legal name as required for official State Bank / 1LINK advice.
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Bank Code / Abbreviation <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g. BAHL, HBL, MEEZAN"
                  value={formData.bankCode}
                  onChange={(e) => setFormData({ ...formData, bankCode: e.target.value.toUpperCase() })}
                  className="w-full p-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 font-mono uppercase"
                  required
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Common Brand / Short Name
                </label>
                <input
                  type="text"
                  placeholder="e.g. Bank AL Habib"
                  value={formData.shortName}
                  onChange={(e) => setFormData({ ...formData, shortName: e.target.value })}
                  className="w-full p-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Clearing Code / Branch Prefix
                </label>
                <input
                  type="text"
                  placeholder="e.g. BAHLPKKA"
                  value={formData.clearingCode}
                  onChange={(e) => setFormData({ ...formData, clearingCode: e.target.value.toUpperCase() })}
                  className="w-full p-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 font-mono"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  SWIFT / BIC Code
                </label>
                <input
                  type="text"
                  placeholder="e.g. BAHLPKKA"
                  value={formData.swiftCode}
                  onChange={(e) => setFormData({ ...formData, swiftCode: e.target.value.toUpperCase() })}
                  className="w-full p-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 font-mono"
                />
              </div>
            </div>

            <div className="flex items-center gap-6 pt-2 border-t border-slate-100">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formData.isActive}
                  onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
                  className="rounded text-indigo-600 focus:ring-indigo-500"
                />
                <span className="font-semibold text-slate-700">Active Channel</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formData.isPrimarySalaryBank}
                  onChange={(e) => setFormData({ ...formData, isPrimarySalaryBank: e.target.checked })}
                  className="rounded text-amber-600 focus:ring-amber-500"
                />
                <span className="font-semibold text-slate-700">Primary Corporate Salary Bank</span>
              </label>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Remarks / Internal Notes</label>
              <textarea
                placeholder="Optional notes or corporate relationship contact..."
                value={formData.remarks}
                onChange={(e) => setFormData({ ...formData, remarks: e.target.value })}
                rows={2}
                className="w-full p-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 text-xs"
              />
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="px-4 py-2 border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50 font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 font-medium shadow-xs disabled:opacity-50"
              >
                {submitting ? 'Saving...' : modalMode === 'create' ? 'Create Bank' : 'Save Changes'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Confirm Delete / Deactivate Modal */}
      {confirmDelete.isOpen && confirmDelete.bank && (
        <ConfirmModal
          isOpen={confirmDelete.isOpen}
          title="Delete or Deactivate Bank"
          message={
            (confirmDelete.bank.employeeCount || 0) > 0
              ? `Bank "${confirmDelete.bank.bankName}" is currently assigned to ${confirmDelete.bank.employeeCount} active employee profile(s). To maintain payroll records, it cannot be permanently deleted, but it will be deactivated so it cannot be selected for new employees. Proceed with deactivation?`
              : `Are you sure you want to delete "${confirmDelete.bank.bankName}"? This action cannot be undone.`
          }
          confirmLabel={(confirmDelete.bank.employeeCount || 0) > 0 ? 'Deactivate Bank' : 'Delete Bank'}
          confirmVariant="danger"
          onConfirm={handleDelete}
          onCancel={() => setConfirmDelete({ isOpen: false, bank: null })}
        />
      )}
    </div>
  );
};
