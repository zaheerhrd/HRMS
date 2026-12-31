import React, { useState, useEffect } from 'react';
import { Plus, Search, Layers, Briefcase, Sliders, CheckCircle2, ChevronRight, Pencil, Trash2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { Modal } from '../common/Modal.tsx';
import { SalaryStructure, SalaryComponent } from '../../types/payroll.ts';
import { SharedStandardsBanner } from '../org/SharedStandardsBanner.tsx';
import { formatStatusLabel, formatComponentTypeLabel } from '../../utils/uiLabels.ts';

export const SalaryStructuresView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompany, companies } = useCompany();

  const [structures, setStructures] = useState<SalaryStructure[]>([]);
  const [availableComponents, setAvailableComponents] = useState<SalaryComponent[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedStructure, setSelectedStructure] = useState<SalaryStructure | null>(null);

  // Modal State & Editing
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingStructure, setEditingStructure] = useState<SalaryStructure | null>(null);
  const [formData, setFormData] = useState({
    companyId: selectedCompany?.id || '',
    structureCode: '',
    structureName: '',
    description: '',
    components: [] as Array<{
      componentId: string;
      calculationType: string;
      defaultValue: number;
      isMandatory: boolean;
    }>,
  });

  const fetchData = async () => {
    try {
      setLoading(true);
      const compParam = selectedCompany ? `?companyId=${selectedCompany.id}` : '';
      const [structRes, compRes] = await Promise.all([
        authFetch(`/api/payroll/structures${compParam}`),
        authFetch(`/api/payroll/components${compParam}`),
      ]);

      if (structRes.ok && structRes.headers.get('content-type')?.includes('application/json')) {
        const data = await structRes.json();
        if (Array.isArray(data)) {
          setStructures(data);
          // If we had a selected structure, update it with fresh data
          setSelectedStructure((prev) => {
            if (!prev) return data.length > 0 ? data[0] : null;
            const updated = data.find((s: SalaryStructure) => s.id === prev.id);
            return updated || (data.length > 0 ? data[0] : null);
          });
        }
      }
      if (compRes.ok && compRes.headers.get('content-type')?.includes('application/json')) {
        const data = await compRes.json();
        if (Array.isArray(data)) setAvailableComponents(data);
      }
    } catch (err) {
      console.error('Failed to load salary structures/components:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [selectedCompany]);

  const handleOpenCreateModal = () => {
    setEditingStructure(null);
    setFormData({
      companyId: selectedCompany?.id || '',
      structureCode: '',
      structureName: '',
      description: '',
      components: [],
    });
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (structure: SalaryStructure) => {
    setEditingStructure(structure);
    setFormData({
      companyId: structure.companyId || '',
      structureCode: structure.structureCode,
      structureName: structure.structureName,
      description: structure.description || '',
      components: (structure.components || []).map((c) => ({
        componentId: c.component.id,
        calculationType: c.link.calculationType,
        defaultValue: Number(c.link.defaultValue) || 0,
        isMandatory: c.link.isMandatory !== false,
      })),
    });
    setIsModalOpen(true);
  };

  const handleAddComponentRow = () => {
    if (availableComponents.length === 0) return;
    const firstComp = availableComponents[0];
    const isFixed = firstComp.calculationMethod === 'FIXED';
    const initCalcType = isFixed
      ? 'FIXED'
      : firstComp.percentageBasedOn === 'GROSS'
      ? 'PERCENTAGE_OF_GROSS'
      : firstComp.percentageBasedOn === 'STATUTORY_WAGE_BASE'
      ? 'PERCENTAGE_OF_MIN_WAGE'
      : 'PERCENTAGE_OF_BASIC';
    const initVal = isFixed
      ? Number(firstComp.defaultAmount || 0)
      : Number(firstComp.defaultPercentage || 0);

    setFormData({
      ...formData,
      components: [
        ...formData.components,
        {
          componentId: firstComp.id,
          calculationType: initCalcType,
          defaultValue: initVal,
          isMandatory: true,
        },
      ],
    });
  };

  const handleRemoveComponentRow = (index: number) => {
    const next = [...formData.components];
    next.splice(index, 1);
    setFormData({ ...formData, components: next });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const autoCode = editingStructure?.structureCode || formData.structureCode.trim() ||
        ('STR_' + formData.structureName.trim().toUpperCase().replace(/[^A-Z0-9]/g, '_').slice(0, 15) + '_' + Date.now().toString().slice(-4));

      const url = editingStructure
        ? `/api/payroll/structures/${editingStructure.id}`
        : '/api/payroll/structures';
      const method = editingStructure ? 'PUT' : 'POST';

      const res = await authFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...formData,
          structureCode: autoCode.toUpperCase(),
          companyId: formData.companyId || null,
        }),
      });

      if (res.ok) {
        setIsModalOpen(false);
        setEditingStructure(null);
        await fetchData();
      } else {
        let errMsg = `Failed to ${editingStructure ? 'update' : 'create'} structure`;
        if (res.headers.get('content-type')?.includes('application/json')) {
          const err = await res.json();
          errMsg = err.error || errMsg;
        }
        alert(errMsg);
      }
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleDeleteStructure = async (s: SalaryStructure) => {
    if (!confirm(`Are you sure you want to delete salary structure "${s.structureName}"?`)) {
      return;
    }
    try {
      const res = await authFetch(`/api/payroll/structures/${s.id}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        if (selectedStructure?.id === s.id) {
          setSelectedStructure(null);
        }
        fetchData();
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to delete salary structure');
      }
    } catch (err: any) {
      alert(err.message);
    }
  };

  const filtered = structures.filter(
    (s) =>
      s.structureCode.toLowerCase().includes(searchTerm.toLowerCase()) ||
      s.structureName.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <SharedStandardsBanner onStandardsUpdated={fetchData} entityName="Salary Structures" />

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            <Layers className="w-5 h-5 text-indigo-600" />
            <span>Salary Structures</span>
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Standard compensation templates configuring basic pay ratios, allowances, and statutory deductions across legal entities.
          </p>
        </div>

        <button
          onClick={handleOpenCreateModal}
          className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-semibold shadow-xs flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Create Salary Structure</span>
        </button>
      </div>

      {/* Grid of Structures */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Structures List */}
        <div className="lg:col-span-1 space-y-3">
          <div className="bg-white p-3 rounded-2xl border border-slate-200 shadow-2xs">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Search structures..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>
          </div>

          <div className="space-y-2">
            {loading ? (
              <div className="p-8 text-center text-xs text-slate-400 bg-white rounded-2xl border border-slate-200">
                Loading structures...
              </div>
            ) : filtered.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400 bg-white rounded-2xl border border-slate-200">
                No salary structures created yet.
              </div>
            ) : (
              filtered.map((s) => {
                const isSelected = selectedStructure?.id === s.id;
                return (
                  <div
                    key={s.id}
                    onClick={() => setSelectedStructure(s)}
                    className={`p-4 rounded-2xl border transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-indigo-50/50 border-indigo-300 shadow-sm'
                        : 'bg-white border-slate-200 hover:border-slate-300 shadow-2xs'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <h3 className="font-bold text-sm text-slate-900">{s.structureName}</h3>
                      <div className="flex items-center gap-1.5">
                        {!s.companyId ? (
                          <span className="text-[10px] bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded-full font-bold border border-indigo-200">
                            🌐 Shared
                          </span>
                        ) : (
                          <span className="text-[10px] bg-slate-50 text-slate-600 px-2 py-0.5 rounded-full font-medium border border-slate-200">
                            Entity
                          </span>
                        )}
                        <span className="text-[10px] bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded-full font-bold border border-emerald-200">
                          {formatStatusLabel(s.status)}
                        </span>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenEditModal(s);
                          }}
                          title="Edit Structure"
                          className="p-1 text-slate-400 hover:text-indigo-600 hover:bg-white rounded-lg transition-colors cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1 line-clamp-1">
                      {s.description || 'Standard compensation package'}
                    </p>
                    <div className="mt-3 flex items-center justify-between text-[11px] text-slate-400 pt-2 border-t border-slate-100">
                      <span>{s.components?.length || 0} component(s) attached</span>
                      <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right Column: Detailed Components Breakdown */}
        <div className="lg:col-span-2">
          {selectedStructure ? (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-6 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-slate-100">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded">
                      {formatStatusLabel(selectedStructure.status)}
                    </span>
                    {!selectedStructure.companyId ? (
                      <span className="text-xs font-bold text-indigo-700 bg-indigo-50 px-2.5 py-0.5 rounded-md border border-indigo-200">
                        🌐 All Companies (Shared Standard)
                      </span>
                    ) : (
                      <span className="text-xs text-slate-600 bg-slate-100 px-2.5 py-0.5 rounded-md border border-slate-200">
                        Company-Specific
                      </span>
                    )}
                  </div>
                  <h2 className="text-xl font-bold text-slate-900 mt-1">{selectedStructure.structureName}</h2>
                  <p className="text-xs text-slate-500 mt-0.5">{selectedStructure.description || 'Standard compensation package'}</p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => handleOpenEditModal(selectedStructure)}
                    className="px-3.5 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer border border-indigo-200 shadow-2xs"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>Edit Structure</span>
                  </button>
                  <button
                    onClick={() => handleDeleteStructure(selectedStructure)}
                    className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer border border-rose-200"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </button>
                </div>
              </div>

              {/* Component breakdown */}
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Configured Structure Components & Formulas
                  </h4>
                  <button
                    onClick={() => handleOpenEditModal(selectedStructure)}
                    className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 flex items-center gap-1 cursor-pointer"
                  >
                    <Pencil className="w-3 h-3" />
                    <span>Modify Components</span>
                  </button>
                </div>

                <div className="rounded-xl border border-slate-200 overflow-hidden">
                  <table className="w-full text-left text-xs text-slate-600">
                    <thead className="bg-slate-50 text-slate-700 text-[11px] uppercase font-semibold">
                      <tr>
                        <th className="px-4 py-2.5">Code</th>
                        <th className="px-4 py-2.5">Component</th>
                        <th className="px-4 py-2.5">Type</th>
                        <th className="px-4 py-2.5">Recurrence</th>
                        <th className="px-4 py-2.5">Calculation Rule</th>
                        <th className="px-4 py-2.5">Default Value</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-medium">
                      {selectedStructure.components && selectedStructure.components.length > 0 ? (
                        selectedStructure.components.map((c) => (
                          <tr key={c.link.id} className="hover:bg-slate-50/50">
                            <td className="px-4 py-2.5 font-mono font-bold text-slate-900">
                              {c.component.componentCode}
                            </td>
                            <td className="px-4 py-2.5 font-semibold text-slate-800">{c.component.componentName}</td>
                            <td className="px-4 py-2.5">
                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                  c.component.componentType === 'EARNING'
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : 'bg-rose-50 text-rose-700'
                                }`}
                              >
                                {formatComponentTypeLabel(c.component.componentType)}
                              </span>
                            </td>
                            <td className="px-4 py-2.5">
                              <span className="text-[10px] font-semibold text-slate-600">
                                {c.component.isRecurring !== false ? 'Recurring' : 'One-Time'}
                              </span>
                            </td>
                            <td className="px-4 py-2.5 text-slate-500">
                              {c.link.calculationType === 'PERCENTAGE_OF_BASIC'
                                ? '% of Basic'
                                : c.link.calculationType === 'PERCENTAGE_OF_GROSS'
                                ? '% of Gross'
                                : c.link.calculationType === 'PERCENTAGE_OF_MIN_WAGE'
                                ? '% of Min Wage Base'
                                : c.link.calculationType}
                            </td>
                            <td className="px-4 py-2.5 font-mono font-bold text-slate-900">
                              <div>
                                {c.link.calculationType.includes('PERCENTAGE')
                                  ? `${c.link.defaultValue}%`
                                  : `Rs. ${Number(c.link.defaultValue).toLocaleString()}`}
                              </div>
                              {c.component.hasEmployerContribution && (
                                <div className="text-[10px] text-indigo-600 font-semibold font-sans">
                                  + Empr: {c.component.employerContributionMethod === 'PERCENTAGE' ? `${c.component.employerContributionRate}%` : `Rs. ${Number(c.component.employerContributionAmount).toLocaleString()}`}
                                </div>
                              )}
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan={6} className="py-6 text-center text-slate-400">
                            No component rules attached to this structure yet.{' '}
                            <button
                              onClick={() => handleOpenEditModal(selectedStructure)}
                              className="text-indigo-600 underline font-medium cursor-pointer ml-1"
                            >
                              Add components now
                            </button>
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-12 text-center text-slate-400 space-y-2">
              <Layers className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-xs font-semibold">Select a salary structure from the list to view rules & formulas.</p>
            </div>
          )}
        </div>
      </div>

      {/* Create / Edit Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setEditingStructure(null);
        }}
        title={editingStructure ? `Edit Salary Structure: ${editingStructure.structureName}` : 'Create Salary Structure'}
        maxWidth="xl"
      >
        <form onSubmit={handleSave} className="space-y-4 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Company Scope</label>
            <select
              value={formData.companyId || ''}
              onChange={(e) => setFormData({ ...formData, companyId: e.target.value })}
              className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-indigo-500/20 focus:outline-none bg-white"
            >
              <option value="">🌐 All Companies (Shared Standard)</option>
              {companies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.companyName}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Structure Name *</label>
            <input
              type="text"
              required
              placeholder="e.g. Executive Package, Standard Staff"
              value={formData.structureName}
              onChange={(e) => setFormData({ ...formData, structureName: e.target.value })}
              className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Description</label>
            <textarea
              rows={2}
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
              placeholder="Package coverage, grades, or departmental applicability..."
            />
          </div>

          {/* Attached Components Selector */}
          <div className="space-y-2 pt-2 border-t border-slate-100">
            <div className="flex items-center justify-between">
              <div>
                <label className="font-semibold text-slate-700">Salary Components & Rules (Allowances & Deductions)</label>
                <p className="text-[11px] text-slate-400">
                  Configure HRA, Utility, Special Allowance, Conveyance, or deductions to be calculated for this structure.
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddComponentRow}
                className="px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-lg text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer border border-indigo-200"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Component Row</span>
              </button>
            </div>

            {formData.components.length === 0 ? (
              <div className="p-4 bg-slate-50 border border-dashed border-slate-200 rounded-xl text-center">
                <p className="text-[11px] text-slate-500 italic">No component rules added yet.</p>
                <button
                  type="button"
                  onClick={handleAddComponentRow}
                  className="mt-1 text-xs text-indigo-600 font-semibold hover:underline"
                >
                  + Add First Component (e.g. HRA, Utility, Special Allowance)
                </button>
              </div>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                {formData.components.map((row, idx) => (
                  <div key={idx} className="flex items-center gap-2 p-2.5 bg-slate-50 border border-slate-200 rounded-xl">
                    <div className="flex-1 min-w-[140px]">
                      <select
                        value={row.componentId}
                        onChange={(e) => {
                          const selectedId = e.target.value;
                          const selComp = availableComponents.find((ac) => ac.id === selectedId);
                          const next = [...formData.components];
                          next[idx].componentId = selectedId;
                          if (selComp) {
                            if (selComp.calculationMethod === 'FIXED') {
                              next[idx].calculationType = 'FIXED';
                              next[idx].defaultValue = Number(selComp.defaultAmount || 0);
                            } else if (selComp.calculationMethod === 'PERCENTAGE') {
                              next[idx].calculationType =
                                selComp.percentageBasedOn === 'GROSS'
                                  ? 'PERCENTAGE_OF_GROSS'
                                  : selComp.percentageBasedOn === 'STATUTORY_WAGE_BASE'
                                  ? 'PERCENTAGE_OF_MIN_WAGE'
                                  : 'PERCENTAGE_OF_BASIC';
                              next[idx].defaultValue = Number(selComp.defaultPercentage || 0);
                            }
                          }
                          setFormData({ ...formData, components: next });
                        }}
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-medium"
                      >
                        {availableComponents.map((ac) => (
                          <option key={ac.id} value={ac.id}>
                            {ac.componentName} — {formatComponentTypeLabel(ac.componentType)}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="w-44">
                      <select
                        value={row.calculationType}
                        onChange={(e) => {
                          const next = [...formData.components];
                          next[idx].calculationType = e.target.value;
                          setFormData({ ...formData, components: next });
                        }}
                        className="w-full px-2 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                      >
                        <option value="PERCENTAGE_OF_BASIC">% of Basic</option>
                        <option value="PERCENTAGE_OF_GROSS">% of Gross</option>
                        <option value="PERCENTAGE_OF_MIN_WAGE">% of Min Wage Base</option>
                        <option value="FIXED">Fixed Amount (PKR)</option>
                        <option value="FORMULA">Formula</option>
                      </select>
                    </div>

                    <div className="w-28">
                      <input
                        type="number"
                        step="0.01"
                        placeholder={row.calculationType === 'FIXED' ? 'Amount (Rs)' : '% Rate'}
                        value={row.defaultValue}
                        onChange={(e) => {
                          const next = [...formData.components];
                          next[idx].defaultValue = Number(e.target.value);
                          setFormData({ ...formData, components: next });
                        }}
                        className="w-full px-2 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-mono text-right"
                      />
                    </div>

                    {(() => {
                      const selComp = availableComponents.find((c) => c.id === row.componentId);
                      if (selComp?.hasEmployerContribution) {
                        return (
                          <div className="text-[10px] bg-indigo-50 text-indigo-700 px-2 py-1 rounded-md font-medium whitespace-nowrap border border-indigo-100">
                            +Empr: {selComp.employerContributionMethod === 'PERCENTAGE' ? `${selComp.employerContributionRate}%` : `Rs.${selComp.employerContributionAmount}`}
                          </div>
                        );
                      }
                      return null;
                    })()}

                    <button
                      type="button"
                      onClick={() => handleRemoveComponentRow(idx)}
                      title="Remove Row"
                      className="text-rose-500 hover:text-rose-700 hover:bg-rose-50 p-1.5 rounded-lg text-xs cursor-pointer font-bold"
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => {
                setIsModalOpen(false);
                setEditingStructure(null);
              }}
              className="px-4 py-2 border border-slate-200 rounded-xl text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-semibold shadow-xs cursor-pointer"
            >
              {editingStructure ? 'Update Salary Structure' : 'Save Salary Structure'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
