import React, { useState, useEffect } from 'react';
import { Plus, Search, Filter, Sliders, CheckCircle2, XCircle, DollarSign, Layers, Pencil, Trash2, Repeat, Zap, Building, Globe } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { Modal } from '../common/Modal.tsx';
import { SalaryComponent } from '../../types/payroll.ts';
import { formatComponentTypeLabel } from '../../utils/uiLabels.ts';

export const SalaryComponentsView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompany } = useCompany();

  const [components, setComponents] = useState<SalaryComponent[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('ALL');

  // Modal State & Editing
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingComponent, setEditingComponent] = useState<SalaryComponent | null>(null);
  const [formData, setFormData] = useState({
    componentCode: '',
    componentName: '',
    componentType: 'EARNING',
    calculationMethod: 'FIXED',
    percentageBasedOn: 'BASIC',
    defaultAmount: '0.00',
    defaultPercentage: '0.00',
    formulaRule: '',
    isTaxable: true,
    isRecurring: true,
    inGrossSalary: true,
    inNetSalary: true,
    inOtBase: false,
    inEobiBase: false,
    inPessiBase: false,
    isProratable: true,
    hasEmployerContribution: false,
    employerContributionMethod: 'PERCENTAGE',
    employerContributionRate: '0.00',
    employerContributionAmount: '0.00',
    employerContributionBasedOn: 'BASIC',
    statutoryWageCeiling: '',
    remarks: '',
    shareWithAllCompanies: true,
  });

  const fetchComponents = async () => {
    try {
      setLoading(true);
      const compParam = selectedCompany ? `?companyId=${selectedCompany.id}` : '';
      const res = await authFetch(`/api/payroll/components${compParam}`);
      if (res.ok) setComponents(await res.json());
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchComponents();
  }, [selectedCompany]);

  const handleOpenAddModal = () => {
    setEditingComponent(null);
    setFormData({
      componentCode: '',
      componentName: '',
      componentType: 'EARNING',
      calculationMethod: 'FIXED',
      percentageBasedOn: 'BASIC',
      defaultAmount: '0.00',
      defaultPercentage: '0.00',
      formulaRule: '',
      isTaxable: true,
      isRecurring: true,
      inGrossSalary: true,
      inNetSalary: true,
      inOtBase: false,
      inEobiBase: false,
      inPessiBase: false,
      isProratable: true,
      hasEmployerContribution: false,
      employerContributionMethod: 'PERCENTAGE',
      employerContributionRate: '0.00',
      employerContributionAmount: '0.00',
      employerContributionBasedOn: 'BASIC',
      statutoryWageCeiling: '',
      remarks: '',
      shareWithAllCompanies: true,
    });
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (c: SalaryComponent) => {
    setEditingComponent(c);
    setFormData({
      componentCode: c.componentCode,
      componentName: c.componentName,
      componentType: c.componentType,
      calculationMethod: c.calculationMethod,
      percentageBasedOn: c.percentageBasedOn || 'BASIC',
      defaultAmount: c.defaultAmount || '0.00',
      defaultPercentage: c.defaultPercentage || '0.00',
      formulaRule: c.formulaRule || '',
      isTaxable: c.isTaxable !== false,
      isRecurring: c.isRecurring !== false,
      inGrossSalary: c.inGrossSalary !== false,
      inNetSalary: c.inNetSalary !== false,
      inOtBase: Boolean(c.inOtBase),
      inEobiBase: Boolean(c.inEobiBase),
      inPessiBase: Boolean(c.inPessiBase),
      isProratable: c.isProratable !== false,
      hasEmployerContribution: Boolean(c.hasEmployerContribution),
      employerContributionMethod: c.employerContributionMethod || 'PERCENTAGE',
      employerContributionRate: c.employerContributionRate ? String(c.employerContributionRate) : '0.00',
      employerContributionAmount: c.employerContributionAmount ? String(c.employerContributionAmount) : '0.00',
      employerContributionBasedOn: c.employerContributionBasedOn || 'BASIC',
      statutoryWageCeiling: c.statutoryWageCeiling ? String(c.statutoryWageCeiling) : '',
      remarks: c.remarks || '',
      shareWithAllCompanies: true,
    });
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCompany) return alert('Please select a company');
    try {
      const autoCode = editingComponent?.componentCode || formData.componentCode.trim() ||
        (formData.componentName.trim().toUpperCase().replace(/[^A-Z0-9]/g, '_').slice(0, 15) || ('COMP_' + Date.now().toString().slice(-4)));

      const url = editingComponent
        ? `/api/payroll/components/${editingComponent.id}`
        : '/api/payroll/components';
      const method = editingComponent ? 'PUT' : 'POST';

      const res = await authFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...formData,
          componentCode: autoCode.toUpperCase(),
          companyId: selectedCompany.id,
        }),
      });

      if (res.ok) {
        setIsModalOpen(false);
        setEditingComponent(null);
        fetchComponents();
      } else {
        const err = await res.json();
        alert(err.error || `Failed to ${editingComponent ? 'update' : 'create'} component`);
      }
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleDelete = async (c: SalaryComponent) => {
    if (!confirm(`Are you sure you want to delete salary component "${c.componentName}"?`)) {
      return;
    }
    try {
      const res = await authFetch(`/api/payroll/components/${c.id}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        fetchComponents();
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to delete salary component');
      }
    } catch (err: any) {
      alert(err.message);
    }
  };

  const filtered = components.filter((c) => {
    const matchesSearch =
      c.componentCode.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.componentName.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesType = typeFilter === 'ALL' || c.componentType === typeFilter;
    return matchesSearch && matchesType;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
              <Sliders className="w-5 h-5 text-indigo-600" />
              <span>Salary Components Master</span>
            </h2>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-lg text-[11px] font-semibold">
              <Globe className="w-3.5 h-3.5" /> Shared Across All Legal Entities
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Standard earnings, statutory deductions, and allowances automatically shared across all companies (Indus Corp, UPI, Nextic, GPI).
          </p>
        </div>

        <button
          onClick={handleOpenAddModal}
          className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-semibold shadow-xs flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Add Salary Component</span>
        </button>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-1 min-w-[240px]">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search by component name..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <Filter className="w-3.5 h-3.5" />
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs font-medium text-slate-700"
            >
              <option value="ALL">All Types</option>
              <option value="EARNING">Earnings</option>
              <option value="DEDUCTION">Deductions</option>
              <option value="EMPLOYER_CONTRIBUTION">Employer Contributions</option>
            </select>
          </div>
        </div>

        <div className="text-xs text-slate-500 font-medium">
          Showing <span className="font-bold text-slate-900">{filtered.length}</span> components
        </div>
      </div>

      {/* Components Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-600">
            <thead className="bg-slate-50 text-slate-700 uppercase tracking-wider font-semibold border-b border-slate-200 text-[11px]">
              <tr>
                <th className="px-4 py-3">Component Name</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Recurrence</th>
                <th className="px-4 py-3">Working Days</th>
                <th className="px-4 py-3">Calculation</th>
                <th className="px-4 py-3">Taxable</th>
                <th className="px-4 py-3">Gross / Net</th>
                <th className="px-4 py-3">Statutory Bases</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium">
              {loading ? (
                <tr>
                  <td colSpan={9} className="text-center py-8 text-slate-400">
                    Loading salary components...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={9} className="text-center py-8 text-slate-400">
                    No components found.
                  </td>
                </tr>
              ) : (
                filtered.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="px-4 py-3 font-semibold text-slate-800">{c.componentName}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                          c.componentType === 'EARNING'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : c.componentType === 'DEDUCTION'
                            ? 'bg-rose-50 text-rose-700 border-rose-200'
                            : 'bg-blue-50 text-blue-700 border-blue-200'
                        }`}
                      >
                        {formatComponentTypeLabel(c.componentType)}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {c.isRecurring !== false ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded-full">
                          <Repeat className="w-3 h-3" />
                          Recurring
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
                          <Zap className="w-3 h-3 text-amber-600" />
                          One-Time
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {c.isProratable !== false ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-700 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-lg">
                          Prorated (Days)
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-teal-800 bg-teal-50 border border-teal-200 px-2 py-0.5 rounded-lg">
                          Fixed (Full Pay)
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      <div>
                        {c.calculationMethod === 'PERCENTAGE'
                          ? `${c.defaultPercentage || 0}% of ${c.percentageBasedOn || 'BASIC'}`
                          : c.calculationMethod === 'FIXED'
                          ? `Fixed (Rs. ${Number(c.defaultAmount || 0).toLocaleString()})`
                          : 'Formula'}
                      </div>
                      {c.hasEmployerContribution && (
                        <div className="mt-1">
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded">
                            <Building className="w-2.5 h-2.5" />
                            Employer: {c.employerContributionMethod === 'PERCENTAGE'
                              ? `${c.employerContributionRate || 0}% of ${c.employerContributionBasedOn || 'BASIC'}`
                              : `Rs. ${Number(c.employerContributionAmount || 0).toLocaleString()}`}
                          </span>
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {c.isTaxable !== false ? (
                        <span className="text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full flex items-center gap-1 font-semibold text-[10px] w-fit">
                          <CheckCircle2 className="w-3 h-3" /> Taxable
                        </span>
                      ) : (
                        <span className="text-slate-500 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-full font-medium text-[10px] w-fit">
                          Exempt
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-[11px] text-slate-500">
                      <span className={c.inGrossSalary ? 'font-semibold text-slate-800' : 'text-slate-400'}>
                        Gross: {c.inGrossSalary ? 'Yes' : 'No'}
                      </span>
                      {' / '}
                      <span className={c.inNetSalary ? 'font-semibold text-slate-800' : 'text-slate-400'}>
                        Net: {c.inNetSalary ? 'Yes' : 'No'}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex gap-1 text-[10px]">
                        {c.inOtBase && <span className="bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded">OT</span>}
                        {c.inEobiBase && <span className="bg-purple-100 text-purple-800 px-1.5 py-0.5 rounded">EOBI</span>}
                        {c.inPessiBase && <span className="bg-blue-100 text-blue-800 px-1.5 py-0.5 rounded">PESSI</span>}
                        {!c.inOtBase && !c.inEobiBase && !c.inPessiBase && <span className="text-slate-400">—</span>}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => handleOpenEditModal(c)}
                          title="Edit Component"
                          className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleDelete(c)}
                          title="Delete Component"
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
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

      {/* Create / Edit Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setEditingComponent(null);
        }}
        title={editingComponent ? `Edit Salary Component: ${editingComponent.componentName}` : 'Add Salary Component'}
        maxWidth="lg"
      >
        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Component Name *</label>
            <input
              type="text"
              required
              placeholder="e.g. House Rent Allowance, Special Allowance"
              value={formData.componentName}
              onChange={(e) => setFormData({ ...formData, componentName: e.target.value })}
              className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Component Type *</label>
              <select
                value={formData.componentType}
                onChange={(e) => setFormData({ ...formData, componentType: e.target.value as any })}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white"
              >
                <option value="EARNING">Earning / Allowance</option>
                <option value="DEDUCTION">Deduction</option>
                <option value="EMPLOYER_CONTRIBUTION">Employer Contribution</option>
                <option value="REIMBURSEMENT">Reimbursement</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Calculation Method *</label>
              <select
                value={formData.calculationMethod}
                onChange={(e) => setFormData({ ...formData, calculationMethod: e.target.value as any })}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white"
              >
                <option value="FIXED">Fixed Amount (PKR)</option>
                <option value="PERCENTAGE">Percentage (%)</option>
                <option value="FORMULA">Formula / Automated</option>
              </select>
            </div>
          </div>

          {formData.calculationMethod === 'PERCENTAGE' ? (
            <div className="grid grid-cols-2 gap-4 p-3 bg-slate-50 border border-slate-200 rounded-xl">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Default Percentage (%) *</label>
                <input
                  type="number"
                  step="0.01"
                  placeholder="e.g. 40"
                  value={formData.defaultPercentage}
                  onChange={(e) => setFormData({ ...formData, defaultPercentage: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Percentage Based On</label>
                <select
                  value={formData.percentageBasedOn}
                  onChange={(e) => setFormData({ ...formData, percentageBasedOn: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white"
                >
                  <option value="BASIC">Basic Salary</option>
                  <option value="GROSS">Gross Salary</option>
                  <option value="STATUTORY_WAGE_BASE">Statutory Minimum Wage Floor (Rs. 37,000)</option>
                </select>
              </div>
            </div>
          ) : (
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
              <label className="block font-semibold text-slate-700 mb-1">Default Amount (PKR)</label>
              <input
                type="number"
                step="0.01"
                placeholder="0.00"
                value={formData.defaultAmount}
                onChange={(e) => setFormData({ ...formData, defaultAmount: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white font-mono"
              />
            </div>
          )}

          {/* HIGHLIGHTED TAXABILITY & RECURRENCE SETTINGS */}
          <div className="p-3.5 bg-indigo-50/70 border border-indigo-200 rounded-xl space-y-3">
            <h4 className="font-bold text-indigo-950 flex items-center gap-1.5 text-xs">
              <DollarSign className="w-4 h-4 text-indigo-700" />
              Taxability & Recurrence Rules (Crucial for FBR Income Tax Calculation)
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              {/* Recurrence Toggle */}
              <div className="p-2.5 bg-white border border-indigo-200/80 rounded-xl space-y-1">
                <label className="flex items-center gap-2 cursor-pointer font-bold text-slate-800">
                  <input
                    type="checkbox"
                    checked={formData.isRecurring}
                    onChange={(e) => setFormData({ ...formData, isRecurring: e.target.checked })}
                    className="rounded text-indigo-600 h-4 w-4 focus:ring-indigo-500"
                  />
                  <span className="flex items-center gap-1">
                    <Repeat className="w-3.5 h-3.5 text-indigo-600" />
                    Is Recurrent (Monthly Recurrent)
                  </span>
                </label>
                <p className="text-[11px] text-slate-500 leading-relaxed pl-6">
                  {formData.isRecurring ? (
                    <span className="text-indigo-900 font-medium">
                      ✓ <strong>Recurrent Allowance:</strong> Paid every month as part of recurring monthly compensation. Multiplied by 12 (annualized) for standard tax slab calculation.
                    </span>
                  ) : (
                    <span className="text-amber-800 font-medium">
                      ⚡ <strong>Non-Recurrent / One-Time:</strong> Paid only once or ad-hoc. Taxed as a single lump-sum without multiplying by 12, preventing excessive annual tax brackets.
                    </span>
                  )}
                </p>
              </div>

              {/* Taxable Toggle */}
              <div className="p-2.5 bg-white border border-indigo-200/80 rounded-xl space-y-1">
                <label className="flex items-center gap-2 cursor-pointer font-bold text-slate-800">
                  <input
                    type="checkbox"
                    checked={formData.isTaxable}
                    onChange={(e) => setFormData({ ...formData, isTaxable: e.target.checked })}
                    className="rounded text-indigo-600 h-4 w-4 focus:ring-indigo-500"
                  />
                  <span className="flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    Is Taxable Allowance
                  </span>
                </label>
                <p className="text-[11px] text-slate-500 leading-relaxed pl-6">
                  {formData.isTaxable ? (
                    <span className="text-emerald-900 font-medium">
                      ✓ Included in taxable income basis under FBR progressive income tax rules.
                    </span>
                  ) : (
                    <span className="text-slate-600 font-medium">
                      Exempt from income tax calculations (statutory exemption / tax-free allowance).
                    </span>
                  )}
                </p>
              </div>
            </div>

            {/* Working Days Proration Toggle */}
            <div className="p-2.5 bg-white border border-indigo-200/80 rounded-xl space-y-1">
              <label className="flex items-center gap-2 cursor-pointer font-bold text-slate-800">
                <input
                  type="checkbox"
                  checked={formData.isProratable}
                  onChange={(e) => setFormData({ ...formData, isProratable: e.target.checked })}
                  className="rounded text-indigo-600 h-4 w-4 focus:ring-indigo-500"
                />
                <span>Linked to Working Days (Prorate on Attendance / Absences)</span>
              </label>
              <p className="text-[11px] text-slate-500 leading-relaxed pl-6">
                {formData.isProratable ? (
                  <span className="text-slate-700 font-medium">
                    <strong>Attendance-Linked:</strong> Reduced proportionally when the employee has absent days or LWP.
                  </span>
                ) : (
                  <span className="text-teal-800 font-medium">
                    <strong>Fixed / Paid in Full:</strong> NOT linked to working days. Paid 100% in full amount even if employee works partial days (e.g. 15 days).
                  </span>
                )}
              </p>
            </div>
          </div>

          {/* EMPLOYER CONTRIBUTION / PORTION SECTION */}
          <div className="p-3.5 bg-emerald-50/70 border border-emerald-200 rounded-xl space-y-3">
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-2 cursor-pointer font-bold text-emerald-950 text-xs">
                <input
                  type="checkbox"
                  checked={formData.hasEmployerContribution}
                  onChange={(e) => setFormData({ ...formData, hasEmployerContribution: e.target.checked })}
                  className="rounded text-emerald-600 h-4 w-4 focus:ring-emerald-500"
                />
                <span className="flex items-center gap-1.5">
                  <Building className="w-4 h-4 text-emerald-700" />
                  Employer's Portion / Contribution (e.g. EOBI 5%, PESSI 6%, Provident Fund)
                </span>
              </label>
              <span className="text-[11px] text-emerald-700 font-medium">Company-borne statutory/benefit cost</span>
            </div>

            {formData.hasEmployerContribution && (
              <div className="space-y-3 pt-2 border-t border-emerald-200/60">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Employer Calculation Method *</label>
                    <select
                      value={formData.employerContributionMethod}
                      onChange={(e) => setFormData({ ...formData, employerContributionMethod: e.target.value as any })}
                      className="w-full px-2.5 py-1.5 border border-slate-200 rounded-xl text-xs bg-white"
                    >
                      <option value="PERCENTAGE">Percentage (%)</option>
                      <option value="FIXED">Fixed Amount (PKR)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      {formData.employerContributionMethod === 'PERCENTAGE' ? 'Employer Rate (%) *' : 'Employer Fixed Amount (PKR) *'}
                    </label>
                    {formData.employerContributionMethod === 'PERCENTAGE' ? (
                      <input
                        type="number"
                        step="0.01"
                        placeholder="e.g. 5.00 for EOBI, 6.00 for PESSI"
                        value={formData.employerContributionRate}
                        onChange={(e) => setFormData({ ...formData, employerContributionRate: e.target.value })}
                        className="w-full px-2.5 py-1.5 border border-slate-200 rounded-xl text-xs bg-white font-mono"
                      />
                    ) : (
                      <input
                        type="number"
                        step="0.01"
                        placeholder="e.g. 1850.00"
                        value={formData.employerContributionAmount}
                        onChange={(e) => setFormData({ ...formData, employerContributionAmount: e.target.value })}
                        className="w-full px-2.5 py-1.5 border border-slate-200 rounded-xl text-xs bg-white font-mono"
                      />
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Percentage Based On</label>
                    <select
                      value={formData.employerContributionBasedOn}
                      onChange={(e) => setFormData({ ...formData, employerContributionBasedOn: e.target.value })}
                      className="w-full px-2.5 py-1.5 border border-slate-200 rounded-xl text-xs bg-white"
                    >
                      <option value="STATUTORY_WAGE_BASE">Statutory Minimum Wage Floor (Rs. 37,000)</option>
                      <option value="BASIC">Basic Salary</option>
                      <option value="GROSS">Gross Salary</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Wage Ceiling / Base Cap (PKR)</label>
                    <input
                      type="number"
                      step="0.01"
                      placeholder="e.g. 37000.00 (Leave empty if no ceiling)"
                      value={formData.statutoryWageCeiling}
                      onChange={(e) => setFormData({ ...formData, statutoryWageCeiling: e.target.value })}
                      className="w-full px-2.5 py-1.5 border border-slate-200 rounded-xl text-xs bg-white font-mono"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Secondary Flags */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
            <label className="flex items-center gap-2 cursor-pointer text-slate-700 font-medium">
              <input
                type="checkbox"
                checked={formData.inGrossSalary}
                onChange={(e) => setFormData({ ...formData, inGrossSalary: e.target.checked })}
                className="rounded text-indigo-600"
              />
              <span>Include in Gross</span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer text-slate-700 font-medium">
              <input
                type="checkbox"
                checked={formData.inNetSalary}
                onChange={(e) => setFormData({ ...formData, inNetSalary: e.target.checked })}
                className="rounded text-indigo-600"
              />
              <span>Include in Net</span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer text-slate-700 font-medium">
              <input
                type="checkbox"
                checked={formData.inOtBase}
                onChange={(e) => setFormData({ ...formData, inOtBase: e.target.checked })}
                className="rounded text-indigo-600"
              />
              <span>In Overtime Base</span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer text-slate-700 font-medium">
              <input
                type="checkbox"
                checked={formData.inEobiBase}
                onChange={(e) => setFormData({ ...formData, inEobiBase: e.target.checked })}
                className="rounded text-indigo-600"
              />
              <span>In EOBI Base</span>
            </label>
          </div>

          {/* Share across all legal entities toggle */}
          <div className="p-3 bg-indigo-50/70 border border-indigo-100 rounded-xl flex items-start gap-2.5">
            <input
              type="checkbox"
              id="shareWithAllCompanies"
              checked={formData.shareWithAllCompanies}
              onChange={(e) => setFormData({ ...formData, shareWithAllCompanies: e.target.checked })}
              className="mt-0.5 rounded text-indigo-600 focus:ring-indigo-500"
            />
            <label htmlFor="shareWithAllCompanies" className="cursor-pointer select-none">
              <span className="font-semibold text-indigo-900 flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-indigo-600" />
                Share and sync across all legal entities
              </span>
              <span className="text-[11px] text-indigo-700 block mt-0.5">
                When enabled, this salary component is automatically synchronized and available for salary structures and payroll processing in all companies (Indus Corp, UPI, Nextic, GPI).
              </span>
            </label>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Remarks / Compliance Notes</label>
            <textarea
              rows={2}
              value={formData.remarks}
              onChange={(e) => setFormData({ ...formData, remarks: e.target.value })}
              className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs"
              placeholder="Operational notes, tax clause reference, or policy details..."
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => {
                setIsModalOpen(false);
                setEditingComponent(null);
              }}
              className="px-4 py-2 border border-slate-200 rounded-xl text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-semibold shadow-xs cursor-pointer"
            >
              {editingComponent ? 'Update Component' : 'Create Component'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

