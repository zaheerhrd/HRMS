import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  Percent,
  Calculator,
  Building,
  CheckCircle2,
  Users,
  Search,
  Info,
  DollarSign,
  ArrowRight,
  Plus,
  Edit2,
  Trash2,
  Calendar,
  Sparkles,
  RotateCcw,
  Check,
  X,
  AlertCircle,
  Copy,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { formatDate } from '../../utils/dateUtils.ts';

interface StatutoryComplianceViewProps {
  initialTab?: string;
}

interface TaxSlab {
  id?: string;
  slabOrder: number;
  minTaxableIncome: string | number;
  maxTaxableIncome: string | number | null;
  fixedTaxAmount: string | number;
  taxRatePercent: string | number;
  description?: string | null;
}

interface TaxRule {
  id: string;
  taxYearCode: string;
  description: string | null;
  startDate: string;
  endDate: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  isActive: boolean;
  slabs: TaxSlab[];
}

// Preset FY 2026-2027 standard schedule as per FBR statutory rules
const FY2026_PRESET_SLABS: Omit<TaxSlab, 'id'>[] = [
  { slabOrder: 1, minTaxableIncome: 0, maxTaxableIncome: 600000, fixedTaxAmount: 0, taxRatePercent: 0, description: 'Where taxable income does not exceed PKR 600,000 (0% Tax)' },
  { slabOrder: 2, minTaxableIncome: 600001, maxTaxableIncome: 1200000, fixedTaxAmount: 0, taxRatePercent: 1.0, description: 'PKR 600,001 to 1,200,000 (1% of amount exceeding PKR 600,000)' },
  { slabOrder: 3, minTaxableIncome: 1200001, maxTaxableIncome: 2200000, fixedTaxAmount: 6000, taxRatePercent: 11.0, description: 'PKR 1,200,001 to 2,200,000 (PKR 6,000 + 11% of amount exceeding PKR 1,200,000)' },
  { slabOrder: 4, minTaxableIncome: 2200001, maxTaxableIncome: 3200000, fixedTaxAmount: 116000, taxRatePercent: 20.0, description: 'PKR 2,200,001 to 3,200,000 (PKR 116,000 + 20% of amount exceeding PKR 2,200,000)' },
  { slabOrder: 5, minTaxableIncome: 3200001, maxTaxableIncome: 4100000, fixedTaxAmount: 316000, taxRatePercent: 25.0, description: 'PKR 3,200,001 to 4,100,000 (PKR 316,000 + 25% of amount exceeding PKR 3,200,000)' },
  { slabOrder: 6, minTaxableIncome: 4100001, maxTaxableIncome: 5600000, fixedTaxAmount: 541000, taxRatePercent: 29.0, description: 'PKR 4,100,001 to 5,600,000 (PKR 541,000 + 29% of amount exceeding PKR 4,100,000)' },
  { slabOrder: 7, minTaxableIncome: 5600001, maxTaxableIncome: 7000000, fixedTaxAmount: 976000, taxRatePercent: 32.0, description: 'PKR 5,600,001 to 7,000,000 (PKR 976,000 + 32% of amount exceeding PKR 5,600,000)' },
  { slabOrder: 8, minTaxableIncome: 7000001, maxTaxableIncome: 99900000, fixedTaxAmount: 1424000, taxRatePercent: 35.0, description: 'Exceeding PKR 7,000,000 (PKR 1,424,000 + 35% of amount exceeding PKR 7,000,000)' },
];

export const StatutoryComplianceView: React.FC<StatutoryComplianceViewProps> = () => {
  const { authFetch } = useAuth();
  const { selectedCompany } = useCompany();

  const [taxRules, setTaxRules] = useState<TaxRule[]>([]);
  const [selectedRuleId, setSelectedRuleId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Live tax calculator simulator
  const [simSalary, setSimSalary] = useState('125000');
  const [taxCalcResult, setTaxCalcResult] = useState<any>(null);

  // Modals state
  const [isRuleModalOpen, setIsRuleModalOpen] = useState(false);
  const [ruleModalMode, setRuleModalMode] = useState<'create' | 'edit'>('create');
  const [ruleFormData, setRuleFormData] = useState({
    taxYearCode: '',
    description: '',
    startDate: '',
    endDate: '',
    isActive: false,
    copyFromRuleId: '',
  });

  const [isSlabModalOpen, setIsSlabModalOpen] = useState(false);
  const [slabModalMode, setSlabModalMode] = useState<'create' | 'edit'>('create');
  const [selectedSlabId, setSelectedSlabId] = useState<string | null>(null);
  const [slabFormData, setSlabFormData] = useState({
    slabOrder: 1,
    minTaxableIncome: '',
    maxTaxableIncome: '',
    fixedTaxAmount: '0',
    taxRatePercent: '0',
    description: '',
  });

  const [isBatchModalOpen, setIsBatchModalOpen] = useState(false);
  const [batchSlabs, setBatchSlabs] = useState<any[]>([]);

  const showNotification = (type: 'success' | 'error', text: string) => {
    setStatusMessage({ type, text });
    setTimeout(() => setStatusMessage(null), 4500);
  };

  const fetchTaxRules = async () => {
    try {
      const res = await authFetch('/api/payroll/tax/rules');
      if (res.ok) {
        const data = await res.json();
        setTaxRules(data);
        if (data.length > 0) {
          // Keep current selection or default to active rule
          setSelectedRuleId((prev) => {
            if (prev && data.some((r: any) => r.id === prev)) return prev;
            const active = data.find((r: any) => r.isActive);
            return active ? active.id : data[0].id;
          });
        }
      }
    } catch (err) {
      console.error('Failed to fetch tax rules', err);
    }
  };

  const fetchData = async () => {
    try {
      setLoading(true);
      await fetchTaxRules();
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [selectedCompany]);

  // Active selected rule
  const activeSelectedRule = taxRules.find((r) => r.id === selectedRuleId) || taxRules[0];

  // Run tax preview whenever simSalary or selectedRule changes
  const runTaxPreview = async (val: string, ruleId?: string) => {
    setSimSalary(val);
    const num = Number(val);
    if (!num || num <= 0) {
      setTaxCalcResult(null);
      return;
    }
    try {
      const res = await authFetch('/api/payroll/tax/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          monthlyTaxableIncome: num,
          taxRuleId: ruleId || selectedRuleId,
        }),
      });
      if (res.ok) setTaxCalcResult(await res.json());
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    if (selectedRuleId) {
      runTaxPreview(simSalary, selectedRuleId);
    }
  }, [selectedRuleId]);

  // Set selected rule active for payroll
  const handleSetActiveRule = async (ruleId: string) => {
    try {
      setSaving(true);
      const res = await authFetch(`/api/payroll/tax/rules/${ruleId}/set-active`, {
        method: 'POST',
      });
      if (res.ok) {
        showNotification('success', 'Fiscal Year tax rule activated for live payroll calculation.');
        await fetchTaxRules();
      } else {
        const err = await res.json();
        showNotification('error', err.error || 'Failed to activate tax rule');
      }
    } catch (e: any) {
      showNotification('error', e.message);
    } finally {
      setSaving(false);
    }
  };

  // Open modal to create a new tax rule
  const handleOpenCreateRule = () => {
    setRuleModalMode('create');
    setRuleFormData({
      taxYearCode: 'TY-2027-2028',
      description: 'Pakistan Salaried Persons Tax Year 2027-2028',
      startDate: '2027-07-01',
      endDate: '2028-06-30',
      isActive: false,
      copyFromRuleId: selectedRuleId || '',
    });
    setIsRuleModalOpen(true);
  };

  // Open modal to edit existing rule
  const handleOpenEditRule = (rule: TaxRule) => {
    setRuleModalMode('edit');
    setRuleFormData({
      taxYearCode: rule.taxYearCode,
      description: rule.description || '',
      startDate: rule.startDate?.substring(0, 10) || '',
      endDate: rule.endDate?.substring(0, 10) || '',
      isActive: rule.isActive,
      copyFromRuleId: '',
    });
    setIsRuleModalOpen(true);
  };

  // Save rule (create or edit)
  const handleSaveRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ruleFormData.taxYearCode || !ruleFormData.startDate || !ruleFormData.endDate) {
      showNotification('error', 'Tax year code, start date, and end date are required.');
      return;
    }

    try {
      setSaving(true);
      if (ruleModalMode === 'create') {
        // Find slabs to copy if selected
        let initialSlabs: any[] = [];
        if (ruleFormData.copyFromRuleId === 'preset-2026') {
          initialSlabs = FY2026_PRESET_SLABS;
        } else if (ruleFormData.copyFromRuleId) {
          const source = taxRules.find((r) => r.id === ruleFormData.copyFromRuleId);
          if (source?.slabs) {
            initialSlabs = source.slabs.map((s, idx) => ({
              slabOrder: idx + 1,
              minTaxableIncome: s.minTaxableIncome,
              maxTaxableIncome: s.maxTaxableIncome,
              fixedTaxAmount: s.fixedTaxAmount,
              taxRatePercent: s.taxRatePercent,
              description: s.description,
            }));
          }
        }

        const res = await authFetch('/api/payroll/tax/rules', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            taxYearCode: ruleFormData.taxYearCode,
            description: ruleFormData.description,
            startDate: ruleFormData.startDate,
            endDate: ruleFormData.endDate,
            isActive: ruleFormData.isActive,
            slabs: initialSlabs,
          }),
        });

        if (res.ok) {
          const created = await res.json();
          showNotification('success', `Tax rule ${created.taxYearCode} created successfully.`);
          setIsRuleModalOpen(false);
          await fetchTaxRules();
          setSelectedRuleId(created.id);
        } else {
          const err = await res.json();
          showNotification('error', err.error || 'Failed to create tax rule');
        }
      } else {
        // Edit rule
        const res = await authFetch(`/api/payroll/tax/rules/${activeSelectedRule.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            taxYearCode: ruleFormData.taxYearCode,
            description: ruleFormData.description,
            startDate: ruleFormData.startDate,
            endDate: ruleFormData.endDate,
            isActive: ruleFormData.isActive,
          }),
        });

        if (res.ok) {
          showNotification('success', 'Fiscal Year tax rule updated successfully.');
          setIsRuleModalOpen(false);
          await fetchTaxRules();
        } else {
          const err = await res.json();
          showNotification('error', err.error || 'Failed to update tax rule');
        }
      }
    } catch (e: any) {
      showNotification('error', e.message);
    } finally {
      setSaving(false);
    }
  };

  // Delete rule
  const handleDeleteRule = async (ruleId: string) => {
    if (taxRules.length <= 1) {
      showNotification('error', 'Cannot delete the only configured tax rule.');
      return;
    }
    const target = taxRules.find((r) => r.id === ruleId);
    if (!window.confirm(`Are you sure you want to delete tax schedule ${target?.taxYearCode}? This will remove all associated slabs.`)) {
      return;
    }

    try {
      setSaving(true);
      const res = await authFetch(`/api/payroll/tax/rules/${ruleId}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        showNotification('success', `Deleted tax rule ${target?.taxYearCode}.`);
        await fetchTaxRules();
      } else {
        const err = await res.json();
        showNotification('error', err.error || 'Failed to delete tax rule');
      }
    } catch (e: any) {
      showNotification('error', e.message);
    } finally {
      setSaving(false);
    }
  };

  // Open single slab modal
  const handleOpenAddSlab = () => {
    if (!activeSelectedRule) return;
    const currentSlabs = activeSelectedRule.slabs || [];
    const nextOrder = currentSlabs.length + 1;
    const lastSlab = currentSlabs[currentSlabs.length - 1];
    const prevMax = lastSlab?.maxTaxableIncome ? Number(lastSlab.maxTaxableIncome) : 0;
    const defaultMin = prevMax > 0 ? prevMax + 1 : 0;

    setSlabModalMode('create');
    setSelectedSlabId(null);
    setSlabFormData({
      slabOrder: nextOrder,
      minTaxableIncome: String(defaultMin),
      maxTaxableIncome: '',
      fixedTaxAmount: '0',
      taxRatePercent: '0',
      description: '',
    });
    setIsSlabModalOpen(true);
  };

  const handleOpenEditSlab = (slab: TaxSlab) => {
    setSlabModalMode('edit');
    setSelectedSlabId(slab.id || null);
    setSlabFormData({
      slabOrder: slab.slabOrder,
      minTaxableIncome: String(slab.minTaxableIncome ?? ''),
      maxTaxableIncome: slab.maxTaxableIncome ? String(slab.maxTaxableIncome) : '',
      fixedTaxAmount: String(slab.fixedTaxAmount ?? '0'),
      taxRatePercent: String(slab.taxRatePercent ?? '0'),
      description: slab.description || '',
    });
    setIsSlabModalOpen(true);
  };

  const handleSaveSlab = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSelectedRule) return;

    try {
      setSaving(true);
      if (slabModalMode === 'create') {
        const res = await authFetch(`/api/payroll/tax/rules/${activeSelectedRule.id}/slabs`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(slabFormData),
        });
        if (res.ok) {
          showNotification('success', 'Tax slab added successfully.');
          setIsSlabModalOpen(false);
          await fetchTaxRules();
          runTaxPreview(simSalary, activeSelectedRule.id);
        } else {
          const err = await res.json();
          showNotification('error', err.error || 'Failed to add slab');
        }
      } else {
        const res = await authFetch(`/api/payroll/tax/slabs/${selectedSlabId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(slabFormData),
        });
        if (res.ok) {
          showNotification('success', 'Tax slab updated successfully.');
          setIsSlabModalOpen(false);
          await fetchTaxRules();
          runTaxPreview(simSalary, activeSelectedRule.id);
        } else {
          const err = await res.json();
          showNotification('error', err.error || 'Failed to update slab');
        }
      }
    } catch (e: any) {
      showNotification('error', e.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSlab = async (slabId: string) => {
    if (!window.confirm('Are you sure you want to delete this tax slab?')) return;
    try {
      setSaving(true);
      const res = await authFetch(`/api/payroll/tax/slabs/${slabId}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        showNotification('success', 'Slab deleted successfully.');
        await fetchTaxRules();
        runTaxPreview(simSalary, activeSelectedRule?.id);
      } else {
        const err = await res.json();
        showNotification('error', err.error || 'Failed to delete slab');
      }
    } catch (e: any) {
      showNotification('error', e.message);
    } finally {
      setSaving(false);
    }
  };

  // Open Batch Edit modal
  const handleOpenBatchModal = () => {
    if (!activeSelectedRule) return;
    const slabs = (activeSelectedRule.slabs || []).map((s, idx) => ({
      slabOrder: s.slabOrder || idx + 1,
      minTaxableIncome: s.minTaxableIncome,
      maxTaxableIncome: s.maxTaxableIncome || '',
      fixedTaxAmount: s.fixedTaxAmount || 0,
      taxRatePercent: s.taxRatePercent || 0,
      description: s.description || '',
    }));
    setBatchSlabs(slabs.length > 0 ? slabs : [...FY2026_PRESET_SLABS]);
    setIsBatchModalOpen(true);
  };

  // Auto-calculate progressive breakups in batch modal
  const handleAutoComputeBreakups = (rows: any[]) => {
    const updated = [...rows];
    let cumulativeFixed = 0;

    for (let i = 0; i < updated.length; i++) {
      updated[i].slabOrder = i + 1;
      const rawMin = Number(updated[i].minTaxableIncome || 0);
      const minBase = rawMin > 0 && rawMin % 10 === 1 ? rawMin - 1 : rawMin;

      if (i === 0) {
        updated[i].fixedTaxAmount = 0;
      } else {
        const prevRow = updated[i - 1];
        const prevMinRaw = Number(prevRow.minTaxableIncome || 0);
        const prevMin = prevMinRaw > 0 && prevMinRaw % 10 === 1 ? prevMinRaw - 1 : prevMinRaw;
        const prevMax = Number(prevRow.maxTaxableIncome || 0);
        const prevRate = Number(prevRow.taxRatePercent || 0) / 100;
        const prevFixed = Number(prevRow.fixedTaxAmount || 0);

        if (prevMax > prevMin && prevRate >= 0) {
          cumulativeFixed = prevFixed + (prevMax - prevMin) * prevRate;
        }
        updated[i].fixedTaxAmount = Math.round(cumulativeFixed);
      }

      // Auto-generate formula description if empty or standard
      const fixed = Number(updated[i].fixedTaxAmount || 0);
      const rate = Number(updated[i].taxRatePercent || 0);
      const max = updated[i].maxTaxableIncome ? Number(updated[i].maxTaxableIncome) : null;

      if (rate === 0) {
        updated[i].description = `Where taxable income does not exceed PKR ${Number(max || 600000).toLocaleString()} (0% Tax)`;
      } else if (!max || max >= 99900000) {
        updated[i].description = `Exceeding PKR ${minBase.toLocaleString()} (PKR ${fixed.toLocaleString()} + ${rate}% of amount exceeding PKR ${minBase.toLocaleString()})`;
      } else {
        updated[i].description = `PKR ${(minBase + 1).toLocaleString()} to ${max.toLocaleString()} (${fixed > 0 ? `PKR ${fixed.toLocaleString()} + ` : ''}${rate}% of amount exceeding PKR ${minBase.toLocaleString()})`;
      }
    }

    setBatchSlabs(updated);
    showNotification('success', 'Progressive breakup fixed amounts auto-calculated successfully!');
  };

  // Save batch slabs
  const handleSaveBatchSlabs = async () => {
    if (!activeSelectedRule) return;
    try {
      setSaving(true);
      const res = await authFetch(`/api/payroll/tax/rules/${activeSelectedRule.id}/slabs/batch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slabs: batchSlabs }),
      });

      if (res.ok) {
        showNotification('success', `Saved ${batchSlabs.length} tax slabs for ${activeSelectedRule.taxYearCode}.`);
        setIsBatchModalOpen(false);
        await fetchTaxRules();
        runTaxPreview(simSalary, activeSelectedRule.id);
      } else {
        const err = await res.json();
        showNotification('error', err.error || 'Failed to save slabs');
      }
    } catch (e: any) {
      showNotification('error', e.message);
    } finally {
      setSaving(false);
    }
  };

  // Quick preset loader directly onto the active rule
  const handleLoadPreset = async (presetType: 'FY2026' | 'FY2025') => {
    if (!activeSelectedRule) return;
    const confirmText =
      presetType === 'FY2026'
        ? `Replace current slabs of ${activeSelectedRule.taxYearCode} with official FY 2026–2027 Schedule (0%, 1%, 11%, 20%, 25%, 29%, 32%, 35%)?`
        : `Replace current slabs with FY 2025–2026 Schedule (0%, 5%, 15%, 25%, 30%, 35%)?`;

    if (!window.confirm(confirmText)) return;

    const slabsToLoad =
      presetType === 'FY2026'
        ? FY2026_PRESET_SLABS
        : [
            { slabOrder: 1, minTaxableIncome: 0, maxTaxableIncome: 600000, fixedTaxAmount: 0, taxRatePercent: 0, description: 'Up to PKR 600,000 (0% Tax)' },
            { slabOrder: 2, minTaxableIncome: 600001, maxTaxableIncome: 1200000, fixedTaxAmount: 0, taxRatePercent: 5.0, description: 'PKR 600,001 to 1,200,000 (5% of amount exceeding PKR 600,000)' },
            { slabOrder: 3, minTaxableIncome: 1200001, maxTaxableIncome: 2200000, fixedTaxAmount: 30000, taxRatePercent: 15.0, description: 'PKR 1,200,001 to 2,200,000 (PKR 30,000 + 15% exceeding PKR 1,200,000)' },
            { slabOrder: 4, minTaxableIncome: 2200001, maxTaxableIncome: 3200000, fixedTaxAmount: 180000, taxRatePercent: 25.0, description: 'PKR 2,200,001 to 3,200,000 (PKR 180,000 + 25% exceeding PKR 2,200,000)' },
            { slabOrder: 5, minTaxableIncome: 3200001, maxTaxableIncome: 4100000, fixedTaxAmount: 430000, taxRatePercent: 30.0, description: 'PKR 3,200,001 to 4,100,000 (PKR 430,000 + 30% exceeding PKR 3,200,000)' },
            { slabOrder: 6, minTaxableIncome: 4100001, maxTaxableIncome: 99900000, fixedTaxAmount: 700000, taxRatePercent: 35.0, description: 'Exceeding PKR 4,100,000 (PKR 700,000 + 35% exceeding PKR 4,100,000)' },
          ];

    try {
      setSaving(true);
      const res = await authFetch(`/api/payroll/tax/rules/${activeSelectedRule.id}/slabs/batch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slabs: slabsToLoad }),
      });
      if (res.ok) {
        showNotification('success', `Applied schedule preset to ${activeSelectedRule.taxYearCode}.`);
        await fetchTaxRules();
        runTaxPreview(simSalary, activeSelectedRule.id);
      } else {
        const err = await res.json();
        showNotification('error', err.error || 'Failed to apply preset');
      }
    } catch (e: any) {
      showNotification('error', e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {statusMessage && (
        <div
          className={`flex items-center justify-between p-3.5 rounded-lg text-sm border shadow-xs animate-in fade-in duration-200 ${
            statusMessage.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-rose-50 text-rose-800 border-rose-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {statusMessage.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{statusMessage.text}</span>
          </div>
          <button
            onClick={() => setStatusMessage(null)}
            className="text-slate-400 hover:text-slate-700 ml-4"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-slate-200 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-600" />
            <h2 className="text-xl font-bold text-slate-900">Income Tax Engine & Slabs</h2>
          </div>
          <p className="text-sm text-slate-500 mt-0.5">
            Progressive Income Tax slabs by fiscal year, live simulation & breakdown
          </p>
        </div>
      </div>

      {/* Architecture Notice Banner */}
      <div className="bg-emerald-50/60 border border-emerald-200 rounded-lg p-3.5 text-xs text-emerald-950 flex items-start gap-2.5">
        <Info className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
        <div className="leading-relaxed">
          <span className="font-semibold text-emerald-900">Salary Component Architecture: </span>
          EOBI & PESSI are managed as standard <span className="font-semibold">Salary Components</span> under <em>Salary Components & Structures</em>. Create or edit EOBI/PESSI components to configure employee deduction rates and employer portion contributions.
        </div>
      </div>

      <div className="space-y-6">
          {/* Fiscal Year & Tax Schedule Selector Bar */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                <label className="text-xs font-bold uppercase tracking-wider text-slate-600 shrink-0">
                  Select Fiscal Year Schedule:
                </label>
                <div className="flex items-center gap-2">
                  <select
                    value={selectedRuleId}
                    onChange={(e) => setSelectedRuleId(e.target.value)}
                    className="bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-sm font-semibold text-slate-800 focus:outline-hidden focus:border-emerald-500"
                  >
                    {taxRules.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.taxYearCode} {r.isActive ? '★ (Active for Payroll)' : ''}
                      </option>
                    ))}
                  </select>

                  {activeSelectedRule?.isActive ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200 whitespace-nowrap">
                      <Check className="w-3.5 h-3.5 shrink-0" /> Active for Payroll
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => activeSelectedRule && handleSetActiveRule(activeSelectedRule.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-300 hover:bg-amber-100 transition-colors"
                      title="Set as active rule for payroll batch processing"
                    >
                      Set as Active
                    </button>
                  )}
                </div>
              </div>

              {/* Fiscal Year Rule Actions */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleOpenCreateRule}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-700 text-white hover:bg-emerald-800 transition-colors shadow-xs"
                >
                  <Plus className="w-3.5 h-3.5" />
                  New Fiscal Year Rule
                </button>

                {activeSelectedRule && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleOpenEditRule(activeSelectedRule)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-300 transition-colors"
                    >
                      <Edit2 className="w-3.5 h-3.5 text-slate-500" />
                      Edit Year Info
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDeleteRule(activeSelectedRule.id)}
                      disabled={taxRules.length <= 1}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200 transition-colors disabled:opacity-50"
                      title={taxRules.length <= 1 ? 'Cannot delete the only rule' : 'Delete rule'}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Description summary of selected rule */}
            {activeSelectedRule && (
              <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between text-xs text-slate-500 gap-2">
                <div>
                  <span className="font-semibold text-slate-700">{activeSelectedRule.description || activeSelectedRule.taxYearCode}</span>
                  {' · '}
                  <span>Valid Period: {formatDate(activeSelectedRule.startDate)} to {formatDate(activeSelectedRule.endDate)}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-slate-600 bg-slate-100 px-2 py-0.5 rounded text-[11px]">
                    {activeSelectedRule.slabs?.length || 0} Slabs Configured
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Live Interactive Tax Calculator */}
          <div className="bg-linear-to-r from-slate-900 to-slate-800 rounded-xl p-6 text-white shadow-md">
            <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-2 mb-2">
              <div className="flex items-center gap-2">
                <Calculator className="w-5 h-5 text-emerald-400" />
                <h3 className="text-base font-semibold">Live Income Tax Simulation & Breakdown</h3>
              </div>
              <span className="text-xs font-mono text-emerald-300 bg-emerald-950/70 border border-emerald-800/80 px-2.5 py-1 rounded-md">
                Simulating: {activeSelectedRule?.taxYearCode || 'Active FY'}
              </span>
            </div>
            <p className="text-xs text-slate-300 mb-6">
              Official progressive tax formula according to FBR Pakistan Salary Tax Schedule (Annualized gross estimation)
            </p>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
              <div>
                <label className="block text-xs font-semibold uppercase text-slate-300 mb-1.5">
                  Monthly Taxable Gross (Rs.)
                </label>
                <input
                  type="number"
                  value={simSalary}
                  onChange={(e) => runTaxPreview(e.target.value)}
                  className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-white font-bold text-lg focus:outline-hidden focus:border-emerald-500"
                />
                <span className="text-[11px] text-slate-400 block mt-1">
                  Annualized: Rs. {(Number(simSalary) * 12).toLocaleString()}
                </span>
              </div>

              <div className="bg-slate-800/80 p-4 rounded-lg border border-slate-700/80">
                <span className="text-xs text-slate-400 font-medium block">Monthly Tax Deduction</span>
                <div className="text-2xl font-bold text-rose-400 mt-1">
                  Rs. {taxCalcResult ? Number(taxCalcResult.monthlyTax).toLocaleString() : '0'}
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-400 mt-1">
                  <span>Annual: Rs. {taxCalcResult ? Number(taxCalcResult.annualTax).toLocaleString() : '0'}</span>
                  {taxCalcResult?.effectiveRatePct !== undefined && (
                    <span className="text-emerald-400 font-semibold">{taxCalcResult.effectiveRatePct}% eff.</span>
                  )}
                </div>
              </div>

              <div className="bg-slate-800/80 p-4 rounded-lg border border-slate-700/80">
                <span className="text-xs text-slate-400 font-medium block">Estimated Net Take-Home</span>
                <div className="text-2xl font-bold text-emerald-400 mt-1">
                  Rs.{' '}
                  {taxCalcResult
                    ? (Number(simSalary) - Number(taxCalcResult.monthlyTax)).toLocaleString()
                    : Number(simSalary).toLocaleString()}
                </div>
                <span className="text-[11px] text-slate-400 block mt-1">Before EOBI & PESSI deductions</span>
              </div>

              <div className="bg-slate-800/80 p-4 rounded-lg border border-slate-700/80">
                <span className="text-xs text-slate-400 font-medium block">Applied Tax Slab Rule</span>
                <div className="text-xs font-medium text-slate-200 mt-1 leading-relaxed">
                  {taxCalcResult?.slabApplied || 'Exempt under minimum threshold (Rs. 600,000/yr)'}
                </div>
              </div>
            </div>
          </div>

          {/* Slabs Table & Management Card */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex flex-col md:flex-row justify-between md:items-center gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <h4 className="font-semibold text-slate-900 text-sm">
                    Income Tax Slabs for {activeSelectedRule?.taxYearCode || 'Fiscal Year'}
                  </h4>
                  {activeSelectedRule?.isActive && (
                    <span className="px-2 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded text-[11px] font-semibold">
                      Active
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Valid from {formatDate(activeSelectedRule?.startDate)} to {formatDate(activeSelectedRule?.endDate)} · You can add, edit, or adjust slabs for each fiscal year
                </p>
              </div>

              {/* Table Toolbar Actions */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleOpenAddSlab}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-700 text-white hover:bg-emerald-800 transition-colors shadow-xs"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Slab Row
                </button>

                <button
                  type="button"
                  onClick={handleOpenBatchModal}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 text-white hover:bg-slate-900 transition-colors shadow-xs"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                  Batch Edit Slabs
                </button>

                {/* Preset Templates Dropdown/Buttons */}
                <div className="relative inline-block text-left">
                  <button
                    type="button"
                    onClick={() => handleLoadPreset('FY2026')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-300 transition-colors"
                    title="Load official 8-slab schedule (1%, 11%, 20%, 25%, 29%, 32%, 35%)"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                    Reset to FY 2026–2027 Schedule
                  </button>
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase tracking-wider">
                    <th className="py-3 px-4 w-16">Slab #</th>
                    <th className="py-3 px-4">Annual Taxable Income Range</th>
                    <th className="py-3 px-4">Fixed Breakup (PKR)</th>
                    <th className="py-3 px-4">Tax Rate %</th>
                    <th className="py-3 px-4">Formula Rule / Description</th>
                    <th className="py-3 px-4 text-right w-24">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {activeSelectedRule?.slabs?.map((s) => {
                    const min = Number(s.minTaxableIncome || 0);
                    const max = s.maxTaxableIncome ? Number(s.maxTaxableIncome) : null;
                    const fixed = Number(s.fixedTaxAmount || 0);
                    const rate = Number(s.taxRatePercent || 0);
                    const minExceeding = min > 0 && min % 10 === 1 ? min - 1 : min;

                    return (
                      <tr key={s.id || s.slabOrder} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-700">
                          {s.slabOrder}
                        </td>
                        <td className="py-3 px-4 font-medium text-slate-900">
                          PKR {min.toLocaleString()} –{' '}
                          {max && max < 99900000 ? `PKR ${max.toLocaleString()}` : 'Above / Exceeding'}
                        </td>
                        <td className="py-3 px-4 font-mono text-xs text-slate-700">
                          PKR {fixed.toLocaleString()}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`px-2 py-0.5 rounded font-mono font-bold text-xs ${
                              rate === 0
                                ? 'bg-slate-100 text-slate-700'
                                : rate <= 15
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-rose-50 text-rose-700 border border-rose-200'
                            }`}
                          >
                            {rate.toFixed(2)}%
                          </span>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600">
                          {s.description ||
                            (rate === 0
                              ? 'Exempt from Tax (0%)'
                              : `PKR ${fixed.toLocaleString()} + ${rate}% of amount exceeding PKR ${minExceeding.toLocaleString()}`)}
                        </td>
                        <td className="py-3 px-4 text-right space-x-1 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleOpenEditSlab(s)}
                            className="p-1 text-slate-500 hover:text-emerald-700 rounded transition-colors"
                            title="Edit slab"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => s.id && handleDeleteSlab(s.id)}
                            className="p-1 text-slate-400 hover:text-rose-600 rounded transition-colors"
                            title="Delete slab"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  {(!activeSelectedRule?.slabs || activeSelectedRule.slabs.length === 0) && (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-slate-400 text-sm">
                        <div className="max-w-md mx-auto space-y-3">
                          <p>No tax slabs configured yet for {activeSelectedRule?.taxYearCode}.</p>
                          <button
                            type="button"
                            onClick={() => handleLoadPreset('FY2026')}
                            className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-emerald-700 text-white hover:bg-emerald-800 transition-colors shadow-xs"
                          >
                            <Sparkles className="w-3.5 h-3.5 inline mr-1.5" />
                            Load Official FY 2026–2027 Schedule Slabs
                          </button>
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

      {/* ==================================================== */}
      {/* MODAL 1: CREATE / EDIT FISCAL YEAR RULE */}
      {/* ==================================================== */}
      {isRuleModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-xl shadow-xl border border-slate-200 max-w-lg w-full overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between p-4 border-b border-slate-200 bg-slate-50">
              <div className="flex items-center gap-2">
                <Calendar className="w-5 h-5 text-emerald-600" />
                <h3 className="font-bold text-slate-900 text-base">
                  {ruleModalMode === 'create' ? 'Add Fiscal Year Tax Rule' : 'Edit Fiscal Year Tax Rule'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsRuleModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 p-1 rounded-md"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveRule} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Tax Year Code <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. TY-2026-2027 or FY-2026-2027"
                  value={ruleFormData.taxYearCode}
                  onChange={(e) => setRuleFormData({ ...ruleFormData, taxYearCode: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:outline-hidden focus:border-emerald-500 font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Description / Title
                </label>
                <input
                  type="text"
                  placeholder="e.g. Pakistan Salaried Persons Tax Year 2026-2027"
                  value={ruleFormData.description}
                  onChange={(e) => setRuleFormData({ ...ruleFormData, description: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:outline-hidden focus:border-emerald-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Start Date <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={ruleFormData.startDate}
                    onChange={(e) => setRuleFormData({ ...ruleFormData, startDate: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:outline-hidden focus:border-emerald-500 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    End Date <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={ruleFormData.endDate}
                    onChange={(e) => setRuleFormData({ ...ruleFormData, endDate: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:outline-hidden focus:border-emerald-500 font-mono"
                  />
                </div>
              </div>

              {ruleModalMode === 'create' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Initial Slabs Configuration
                  </label>
                  <select
                    value={ruleFormData.copyFromRuleId}
                    onChange={(e) => setRuleFormData({ ...ruleFormData, copyFromRuleId: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:outline-hidden focus:border-emerald-500"
                  >
                    <option value="preset-2026">Use Official FY 2026–2027 Schedule (Recommended)</option>
                    {taxRules.map((r) => (
                      <option key={r.id} value={r.id}>
                        Copy slabs from {r.taxYearCode} ({r.slabs?.length || 0} slabs)
                      </option>
                    ))}
                    <option value="">Start with blank table (add slabs manually)</option>
                  </select>
                </div>
              )}

              <div className="flex items-center gap-2 pt-2">
                <input
                  type="checkbox"
                  id="isActiveToggle"
                  checked={ruleFormData.isActive}
                  onChange={(e) => setRuleFormData({ ...ruleFormData, isActive: e.target.checked })}
                  className="rounded text-emerald-600 focus:ring-emerald-500"
                />
                <label htmlFor="isActiveToggle" className="text-xs font-medium text-slate-700 cursor-pointer">
                  Set this rule as currently Active for live payroll batch calculations
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-4 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsRuleModalOpen(false)}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 transition-colors shadow-xs"
                >
                  {saving ? 'Saving...' : ruleModalMode === 'create' ? 'Create Fiscal Year Rule' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================================================== */}
      {/* MODAL 2: ADD / EDIT SINGLE SLAB */}
      {/* ==================================================== */}
      {isSlabModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-xl shadow-xl border border-slate-200 max-w-md w-full overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between p-4 border-b border-slate-200 bg-slate-50">
              <h3 className="font-bold text-slate-900 text-base">
                {slabModalMode === 'create' ? 'Add Income Tax Slab Row' : 'Edit Income Tax Slab'}
              </h3>
              <button
                type="button"
                onClick={() => setIsSlabModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 p-1 rounded-md"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveSlab} className="p-5 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Slab Order # <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    required
                    min="1"
                    value={slabFormData.slabOrder}
                    onChange={(e) => setSlabFormData({ ...slabFormData, slabOrder: Number(e.target.value) })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tax Rate % <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={slabFormData.taxRatePercent}
                    onChange={(e) => setSlabFormData({ ...slabFormData, taxRatePercent: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Min Taxable Income (PKR) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    required
                    value={slabFormData.minTaxableIncome}
                    onChange={(e) => setSlabFormData({ ...slabFormData, minTaxableIncome: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Max Taxable Income (PKR)
                  </label>
                  <input
                    type="number"
                    placeholder="Leave empty for Above"
                    value={slabFormData.maxTaxableIncome}
                    onChange={(e) => setSlabFormData({ ...slabFormData, maxTaxableIncome: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Fixed Breakup Surcharge (PKR)
                </label>
                <input
                  type="number"
                  required
                  value={slabFormData.fixedTaxAmount}
                  onChange={(e) => setSlabFormData({ ...slabFormData, fixedTaxAmount: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 font-mono"
                />
                <span className="text-[11px] text-slate-500 block mt-1">
                  Cumulative fixed tax accumulated from preceding lower slabs
                </span>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Formula Rule Description (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. PKR 6,000 + 11% of amount exceeding PKR 1,200,000"
                  value={slabFormData.description}
                  onChange={(e) => setSlabFormData({ ...slabFormData, description: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800"
                />
              </div>

              <div className="flex justify-end gap-2 pt-4 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsSlabModalOpen(false)}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 transition-colors shadow-xs"
                >
                  {saving ? 'Saving...' : 'Save Slab'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================================================== */}
      {/* MODAL 3: BATCH EDIT ALL SLABS IN A SPREADSHEET GRID */}
      {/* ==================================================== */}
      {isBatchModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-xl shadow-xl border border-slate-200 max-w-5xl w-full max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between p-4 border-b border-slate-200 bg-slate-50 shrink-0">
              <div>
                <h3 className="font-bold text-slate-900 text-base">
                  Batch Edit Tax Slabs · {activeSelectedRule?.taxYearCode}
                </h3>
                <p className="text-xs text-slate-500">
                  Quickly add, edit, remove rows, or auto-calculate cumulative breakup fixed tax amounts
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsBatchModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 p-1 rounded-md"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Toolbar */}
            <div className="p-3 bg-slate-100/70 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const last = batchSlabs[batchSlabs.length - 1];
                    const nextMin = last?.maxTaxableIncome ? Number(last.maxTaxableIncome) + 1 : 0;
                    setBatchSlabs([
                      ...batchSlabs,
                      {
                        slabOrder: batchSlabs.length + 1,
                        minTaxableIncome: nextMin,
                        maxTaxableIncome: '',
                        fixedTaxAmount: 0,
                        taxRatePercent: 0,
                        description: '',
                      },
                    ]);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-700 text-white hover:bg-emerald-800 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Row
                </button>

                <button
                  type="button"
                  onClick={() => handleAutoComputeBreakups(batchSlabs)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100 transition-colors"
                  title="Compute cumulative fixed breakups automatically from preceding ranges"
                >
                  <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                  Auto-Calculate Breakup Surcharges
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setBatchSlabs([...FY2026_PRESET_SLABS])}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-200 text-slate-700 hover:bg-slate-300 transition-colors"
                >
                  <RotateCcw className="w-3 h-3" />
                  Load FY 2026 Template
                </button>
              </div>
            </div>

            {/* Editable Grid */}
            <div className="overflow-y-auto p-4 flex-1">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600 uppercase">
                    <th className="p-2 w-12 text-center">Sr #</th>
                    <th className="p-2 w-44">Min Taxable (PKR)</th>
                    <th className="p-2 w-44">Max Taxable (PKR)</th>
                    <th className="p-2 w-36">Fixed Breakup (PKR)</th>
                    <th className="p-2 w-28">Tax Rate %</th>
                    <th className="p-2">Description / Formula Rule</th>
                    <th className="p-2 w-12 text-center">Del</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {batchSlabs.map((row, idx) => (
                    <tr key={idx} className="hover:bg-slate-50/50">
                      <td className="p-2 font-mono text-center font-bold text-slate-700">
                        {idx + 1}
                      </td>
                      <td className="p-2">
                        <input
                          type="number"
                          value={row.minTaxableIncome}
                          onChange={(e) => {
                            const updated = [...batchSlabs];
                            updated[idx].minTaxableIncome = e.target.value;
                            setBatchSlabs(updated);
                          }}
                          className="w-full border border-slate-300 rounded px-2 py-1 font-mono text-xs focus:border-emerald-500"
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="number"
                          placeholder="Above"
                          value={row.maxTaxableIncome || ''}
                          onChange={(e) => {
                            const updated = [...batchSlabs];
                            updated[idx].maxTaxableIncome = e.target.value;
                            setBatchSlabs(updated);
                          }}
                          className="w-full border border-slate-300 rounded px-2 py-1 font-mono text-xs focus:border-emerald-500"
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="number"
                          value={row.fixedTaxAmount}
                          onChange={(e) => {
                            const updated = [...batchSlabs];
                            updated[idx].fixedTaxAmount = e.target.value;
                            setBatchSlabs(updated);
                          }}
                          className="w-full border border-slate-300 rounded px-2 py-1 font-mono text-xs focus:border-emerald-500"
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="number"
                          step="0.01"
                          value={row.taxRatePercent}
                          onChange={(e) => {
                            const updated = [...batchSlabs];
                            updated[idx].taxRatePercent = e.target.value;
                            setBatchSlabs(updated);
                          }}
                          className="w-full border border-slate-300 rounded px-2 py-1 font-mono text-xs focus:border-emerald-500"
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="text"
                          value={row.description || ''}
                          onChange={(e) => {
                            const updated = [...batchSlabs];
                            updated[idx].description = e.target.value;
                            setBatchSlabs(updated);
                          }}
                          className="w-full border border-slate-300 rounded px-2 py-1 text-xs focus:border-emerald-500"
                        />
                      </td>
                      <td className="p-2 text-center">
                        <button
                          type="button"
                          onClick={() => {
                            const updated = batchSlabs.filter((_, i) => i !== idx);
                            setBatchSlabs(updated);
                          }}
                          className="text-slate-400 hover:text-rose-600 p-1"
                          title="Remove row"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-slate-200 bg-slate-50 flex justify-between items-center shrink-0">
              <span className="text-xs text-slate-500 font-mono">
                Total Rows: {batchSlabs.length}
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setIsBatchModalOpen(false)}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSaveBatchSlabs}
                  className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 transition-colors shadow-xs"
                >
                  {saving ? 'Saving...' : 'Save All Slabs to Database'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
