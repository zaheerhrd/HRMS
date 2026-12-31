import React, { useState, useEffect } from 'react';
import {
  CreditCard,
  TrendingUp,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  Award,
  Sparkles,
  DollarSign,
  Briefcase,
  Layers,
  Send,
  ExternalLink,
  Edit3,
  Plus,
} from 'lucide-react';
import { useCompany } from '../../context/CompanyContext.tsx';
import type {
  PerformanceIncrementRecommendation,
  PerformancePromotionRecommendation,
  PerformanceCycle,
  PerformanceIncrementSlab,
} from '../../types/performance.ts';
import { Modal } from '../common/Modal.tsx';
import { formatDate } from '../../utils/dateUtils.ts';

export const IncrementPromotionPipelineView: React.FC = () => {
  const { selectedCompany } = useCompany();
  const [activeTab, setActiveTab] = useState<'increments' | 'promotions'>('increments');
  const [increments, setIncrements] = useState<PerformanceIncrementRecommendation[]>([]);
  const [promotions, setPromotions] = useState<PerformancePromotionRecommendation[]>([]);
  const [slabs, setSlabs] = useState<PerformanceIncrementSlab[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  // Edit Policy Slab Modal State
  const [isSlabModalOpen, setIsSlabModalOpen] = useState(false);
  const [editingSlab, setEditingSlab] = useState<PerformanceIncrementSlab | null>(null);
  const [slabFormData, setSlabFormData] = useState({
    slabName: '',
    minScore: '0.00',
    maxScore: '100.00',
    incrementPercentage: '10.00',
    ratingLabel: 'Meets Expectations',
    allowPromotion: false,
    description: '',
  });

  // Edit Recommendation Modal State
  const [isRecModalOpen, setIsRecModalOpen] = useState(false);
  const [editingRec, setEditingRec] = useState<PerformanceIncrementRecommendation | null>(null);
  const [recFormData, setRecFormData] = useState({
    recommendedIncrementPct: '15.00',
    recommendedIncrementAmount: '18000.00',
    recommendedEffectiveDate: '',
    reason: '',
  });

  const handleAutoGenerate = async () => {
    if (!selectedCompany?.id) return;
    try {
      setGenerating(true);
      const res = await fetch('/api/performance/recommendations/auto-generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ companyId: selectedCompany.id }),
      });
      const data = await res.json();
      if (res.ok) {
        setActionMessage(data.message || 'Recommendations successfully synced from appraisals!');
        setTimeout(() => setActionMessage(null), 6000);
        await fetchData();
      } else {
        alert(data.error || 'Failed to sync recommendations');
      }
    } catch (err) {
      console.error('Error syncing recommendations:', err);
    } finally {
      setGenerating(false);
    }
  };

  const fetchData = async () => {
    if (!selectedCompany?.id) return;
    try {
      setLoading(true);
      const [incRes, promRes, slabRes] = await Promise.all([
        fetch(`/api/performance/increments?companyId=${selectedCompany.id}`),
        fetch(`/api/performance/promotions?companyId=${selectedCompany.id}`),
        fetch(`/api/performance/increment-slabs?companyId=${selectedCompany.id}`),
      ]);

      if (incRes.ok) {
        const iData = await incRes.json();
        setIncrements(Array.isArray(iData) ? iData : []);
      }
      if (promRes.ok) {
        const pData = await promRes.json();
        setPromotions(Array.isArray(pData) ? pData : []);
      }
      if (slabRes.ok) {
        const sData = await slabRes.json();
        setSlabs(Array.isArray(sData) ? sData : []);
      }
    } catch (err) {
      console.error('Error fetching increment/promotion pipeline:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [selectedCompany?.id]);

  const handleHandoffToPayroll = async (id: string) => {
    try {
      const res = await fetch(`/api/performance/increments/${id}/hand-off-payroll`, {
        method: 'POST',
      });
      const data = await res.json();
      if (res.ok) {
        setActionMessage('Success! Created approved Salary Revision in Payroll module.');
        setTimeout(() => setActionMessage(null), 5000);
        await fetchData();
      } else {
        alert(data.error || 'Failed to hand off to payroll');
      }
    } catch (err) {
      console.error('Error handing off to payroll:', err);
    }
  };

  const handleHandoffToMovement = async (id: string) => {
    try {
      const res = await fetch(`/api/performance/promotions/${id}/hand-off-movement`, {
        method: 'POST',
      });
      const data = await res.json();
      if (res.ok) {
        setActionMessage('Success! Transferred Promotion Request into Employee Movement module.');
        setTimeout(() => setActionMessage(null), 5000);
        await fetchData();
      } else {
        alert(data.error || 'Failed to hand off to movement');
      }
    } catch (err) {
      console.error('Error handing off to movement:', err);
    }
  };

  // Slab handlers
  const handleOpenEditSlab = (slab: PerformanceIncrementSlab) => {
    setEditingSlab(slab);
    setSlabFormData({
      slabName: slab.slabName,
      minScore: String(slab.minScore),
      maxScore: String(slab.maxScore),
      incrementPercentage: String(slab.incrementPercentage),
      ratingLabel: slab.ratingLabel,
      allowPromotion: Boolean(slab.allowPromotion),
      description: slab.description || '',
    });
    setIsSlabModalOpen(true);
  };

  const handleSaveSlab = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSlab || !selectedCompany?.id) return;

    try {
      const res = await fetch(`/api/performance/increment-slabs/${editingSlab.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...slabFormData,
          companyId: selectedCompany.id,
        }),
      });

      if (res.ok) {
        setIsSlabModalOpen(false);
        setActionMessage(`Updated policy slab: ${slabFormData.slabName} (${slabFormData.incrementPercentage}% increment)`);
        setTimeout(() => setActionMessage(null), 5000);
        await fetchData();
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to update policy slab');
      }
    } catch (err) {
      console.error('Error updating slab:', err);
    }
  };

  // Recommendation handlers
  const handleOpenEditRec = (item: PerformanceIncrementRecommendation) => {
    setEditingRec(item);
    setRecFormData({
      recommendedIncrementPct: String(item.recommendedIncrementPct),
      recommendedIncrementAmount: String(item.recommendedIncrementAmount),
      recommendedEffectiveDate: item.recommendedEffectiveDate || `${new Date().getFullYear() + 1}-01-01`,
      reason: item.reason || '',
    });
    setIsRecModalOpen(true);
  };

  const handleRecPctChange = (newPct: string) => {
    const pctNum = parseFloat(newPct) || 0;
    const curSal = Number(editingRec?.currentSalary || 0);
    const newAmt = (curSal * pctNum) / 100;
    setRecFormData({
      ...recFormData,
      recommendedIncrementPct: newPct,
      recommendedIncrementAmount: newAmt.toFixed(2),
    });
  };

  const handleSaveRec = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRec) return;

    try {
      const res = await fetch(`/api/performance/increments/${editingRec.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(recFormData),
      });

      if (res.ok) {
        setIsRecModalOpen(false);
        setActionMessage(`Updated merit increment for ${editingRec.employeeName}: +${recFormData.recommendedIncrementPct}%`);
        setTimeout(() => setActionMessage(null), 5000);
        await fetchData();
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to update recommendation');
      }
    } catch (err) {
      console.error('Error updating recommendation:', err);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <Award className="w-5 h-5 text-purple-600" />
            Merit Increment & Promotion Pipeline
          </h2>
          <p className="text-xs text-slate-500">
            Direct cross-module handoff bridge: Transfer appraisal outcomes directly into Payroll & Employee Movement
          </p>
        </div>

        {/* Actions & Status Badges */}
        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={handleAutoGenerate}
            disabled={generating}
            className="px-3.5 py-1.5 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-xs font-bold shadow-xs flex items-center gap-1.5 transition-all disabled:opacity-50"
            title="Automatically scan all completed or calibrated appraisals and generate merit increment and promotion recommendations"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-300" />
            {generating ? 'Scanning Appraisals...' : 'Sync from Completed Appraisals'}
          </button>
          <span className="px-2.5 py-1 bg-purple-50 text-purple-700 border border-purple-200 rounded-lg text-xs font-semibold flex items-center gap-1.5">
            <CreditCard className="w-3.5 h-3.5 text-purple-600" />
            Payroll Connected
          </span>
          <span className="px-2.5 py-1 bg-indigo-50 text-indigo-700 border border-indigo-200 rounded-lg text-xs font-semibold flex items-center gap-1.5">
            <TrendingUp className="w-3.5 h-3.5 text-indigo-600" />
            Movement Connected
          </span>
        </div>
      </div>

      {actionMessage && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs flex items-center gap-2 animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{actionMessage}</span>
        </div>
      )}

      {/* Active Merit Increment Policy Slabs Summary Banner */}
      {slabs.length > 0 && (
        <div className="bg-slate-50/80 border border-slate-200 rounded-xl p-3.5 space-y-2">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <span className="font-bold text-slate-800 flex items-center gap-1.5">
              <Award className="w-4 h-4 text-purple-600" />
              Active Company Merit Increment Policy Slabs Matrix
            </span>
            <div className="flex items-center gap-2">
              <span className="text-[11px] text-slate-500 hidden md:inline">
                Click any slab or edit button to adjust percentages
              </span>
              <button
                type="button"
                onClick={() => handleOpenEditSlab(slabs[0])}
                className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-purple-700 bg-white border border-purple-200 hover:bg-purple-50 rounded-lg shadow-2xs transition-all"
                title="Edit Policy Slabs & Percentages"
              >
                <Edit3 className="w-3.5 h-3.5 text-purple-600" />
                <span>Edit Policy Slabs</span>
              </button>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2.5 pt-1">
            {slabs.map((s) => {
              const incVal = Number(s.incrementPercentage);
              return (
                <div
                  key={s.id}
                  onClick={() => handleOpenEditSlab(s)}
                  className="bg-white border border-slate-200 rounded-lg p-2.5 shadow-2xs space-y-1 hover:border-purple-300 hover:shadow-xs transition-all cursor-pointer group"
                  title="Click to edit this policy slab"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-slate-700">
                      {Number(s.minScore).toFixed(0)}% &ndash; {Number(s.maxScore).toFixed(0)}%
                    </span>
                    <div className="flex items-center gap-1">
                      <span
                        className={`font-mono text-xs font-bold px-2 py-0.5 rounded ${
                          incVal > 15
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : incVal > 0
                            ? 'bg-purple-50 text-purple-700 border border-purple-200'
                            : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {incVal.toFixed(0)}% Inc
                      </span>
                      <Edit3 className="w-3 h-3 text-slate-300 group-hover:text-purple-600 transition-colors" />
                    </div>
                  </div>
                  <div className="text-[10px] text-slate-500 font-medium truncate">{s.slabName}</div>
                  {s.allowPromotion && (
                    <div className="text-[10px] text-emerald-600 font-semibold flex items-center gap-1">
                      <TrendingUp className="w-3 h-3" /> Promotion Eligible
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="flex border-b border-slate-200 gap-6">
        <button
          onClick={() => setActiveTab('increments')}
          className={`pb-3 text-xs font-bold transition-all relative flex items-center gap-1.5 ${
            activeTab === 'increments'
              ? 'text-purple-600 border-b-2 border-purple-600'
              : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <DollarSign className="w-4 h-4" />
          <span>Merit Salary Increments ({increments.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('promotions')}
          className={`pb-3 text-xs font-bold transition-all relative flex items-center gap-1.5 ${
            activeTab === 'promotions'
              ? 'text-purple-600 border-b-2 border-purple-600'
              : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <TrendingUp className="w-4 h-4" />
          <span>Promotion Recommendations ({promotions.length})</span>
        </button>
      </div>

      {/* Tab 1: Increments */}
      {activeTab === 'increments' && (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-2xs">
          <div className="p-4 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                Merit Appraisal Increment Recommendations
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Recommended salary revisions calculated from appraisal score and rating bands
              </p>
            </div>
            <span className="text-xs font-mono text-purple-700 font-bold bg-purple-50 px-2.5 py-1 rounded-md border border-purple-100">
              {increments.filter((i) => i.status === 'HANDED_OFF_TO_PAYROLL').length} / {increments.length} Handed Off
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-600">
              <thead className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-200 uppercase tracking-wider text-[11px]">
                <tr>
                  <th className="py-3 px-4">Ref & Employee</th>
                  <th className="py-3 px-4">Final Appraisal Score</th>
                  <th className="py-3 px-4">Current Salary</th>
                  <th className="py-3 px-4">Increment %</th>
                  <th className="py-3 px-4">New Recommended Gross</th>
                  <th className="py-3 px-4">Effective Date</th>
                  <th className="py-3 px-4">Pipeline Status</th>
                  <th className="py-3 px-4 text-right">Payroll Hand-off</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-slate-400">
                      Loading increment recommendations...
                    </td>
                  </tr>
                ) : increments.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-slate-400">
                      No merit increments queued. When high appraisal ratings (Exceeds/Outstanding) are given, recommendations are generated here!
                    </td>
                  </tr>
                ) : (
                  increments.map((item) => {
                    const current = Number(item.currentSalary);
                    const incAmt = Number(item.recommendedIncrementAmount);
                    const newGross = current + incAmt;
                    const isHandedOff = item.status === 'HANDED_OFF_TO_PAYROLL';

                    return (
                      <tr key={item.id} className="hover:bg-purple-50/20 transition-colors">
                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-900">{item.employeeName}</div>
                          <div className="text-[11px] font-mono text-purple-600 font-medium">
                            {item.recommendationNumber} &bull; {item.employeeCode}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <span className="font-bold font-mono text-slate-900">{item.finalScore}%</span>
                          <span className="block text-[10px] text-emerald-700 font-semibold">{item.finalRating}</span>
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-700">
                          Rs. {current.toLocaleString()}
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-1.5 font-mono font-bold text-purple-700">
                            <span>+{item.recommendedIncrementPct}%</span>
                            {!isHandedOff && (
                              <button
                                type="button"
                                onClick={() => handleOpenEditRec(item)}
                                className="p-1 text-slate-400 hover:text-purple-600 hover:bg-purple-100 rounded transition-colors"
                                title="Edit Increment % or Amount"
                              >
                                <Edit3 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono font-bold text-slate-900">
                          Rs. {newGross.toLocaleString()}
                          <span className="block text-[10px] text-slate-400 font-normal">
                            (+Rs. {incAmt.toLocaleString()})
                          </span>
                        </td>
                        <td className="py-3 px-4 text-slate-600 font-mono text-[11px]">
                          {formatDate(item.recommendedEffectiveDate)}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              isHandedOff
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-amber-50 text-amber-700 border border-amber-200'
                            }`}
                          >
                            {isHandedOff ? 'Synced to Payroll' : 'Pending Handoff'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          {isHandedOff ? (
                            <span className="text-[11px] text-emerald-700 font-semibold flex items-center justify-end gap-1">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                              Payroll Revision Active
                            </span>
                          ) : (
                            <button
                              onClick={() => handleHandoffToPayroll(item.id)}
                              className="px-3 py-1 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 ml-auto shadow-2xs"
                            >
                              <span>Send to Payroll</span>
                              <ArrowRight className="w-3 h-3" />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 2: Promotions */}
      {activeTab === 'promotions' && (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-2xs">
          <div className="p-4 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                Merit Title Promotion Recommendations
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Staff proposed for vertical advancement following exemplary performance review ratings
              </p>
            </div>
            <span className="text-xs font-mono text-indigo-700 font-bold bg-indigo-50 px-2.5 py-1 rounded-md border border-indigo-100">
              {promotions.filter((p) => p.status === 'HANDED_OFF_TO_MOVEMENT').length} / {promotions.length} Handed Off
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-600">
              <thead className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-200 uppercase tracking-wider text-[11px]">
                <tr>
                  <th className="py-3 px-4">Ref & Employee</th>
                  <th className="py-3 px-4">Final Score & Rating</th>
                  <th className="py-3 px-4">Current Designation</th>
                  <th className="py-3 px-4">Recommendation Reason</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Transfer Movement</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-400">
                      Loading promotion recommendations...
                    </td>
                  </tr>
                ) : promotions.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-400">
                      No promotion proposals pending. High performers (90%+ score) are proposed here automatically!
                    </td>
                  </tr>
                ) : (
                  promotions.map((prom) => {
                    const isHandedOff = prom.status === 'HANDED_OFF_TO_MOVEMENT';
                    return (
                      <tr key={prom.id} className="hover:bg-purple-50/20 transition-colors">
                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-900">{prom.employeeName}</div>
                          <div className="text-[11px] font-mono text-purple-600">{prom.recommendationNumber}</div>
                        </td>
                        <td className="py-3 px-4">
                          <span className="font-bold font-mono text-slate-900">{prom.finalScore}%</span>
                          <span className="block text-[10px] text-purple-700 font-semibold">{prom.finalRating}</span>
                        </td>
                        <td className="py-3 px-4 text-slate-700">
                          {prom.currentDesignationName || 'Current Designation'}
                        </td>
                        <td className="py-3 px-4 text-slate-600 max-w-sm">
                          {prom.recommendationReason}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              isHandedOff
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-amber-50 text-amber-700 border border-amber-200'
                            }`}
                          >
                            {isHandedOff ? 'Synced to Movement' : 'Pending Handoff'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          {isHandedOff ? (
                            <span className="text-[11px] text-emerald-700 font-semibold flex items-center justify-end gap-1">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                              Movement Active
                            </span>
                          ) : (
                            <button
                              onClick={() => handleHandoffToMovement(prom.id)}
                              className="px-3 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 ml-auto shadow-2xs"
                            >
                              <span>Send to Movement</span>
                              <ArrowRight className="w-3 h-3" />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal 1: Edit Policy Slab right from here */}
      <Modal
        isOpen={isSlabModalOpen}
        onClose={() => setIsSlabModalOpen(false)}
        title={editingSlab ? `Edit Increment Policy Slab: ${editingSlab.slabName}` : 'Edit Increment Policy Slab'}
        maxWidth="md"
      >
        <form onSubmit={handleSaveSlab} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Select Slab to Edit
            </label>
            <select
              value={editingSlab?.id || ''}
              onChange={(e) => {
                const found = slabs.find((s) => s.id === e.target.value);
                if (found) handleOpenEditSlab(found);
              }}
              className="w-full text-xs border border-slate-200 rounded-lg p-2 font-medium"
            >
              {slabs.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.slabName} ({Number(s.minScore).toFixed(0)}% &ndash; {Number(s.maxScore).toFixed(0)}% = {Number(s.incrementPercentage).toFixed(0)}% Inc)
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Slab Name / Designation *
            </label>
            <input
              type="text"
              required
              value={slabFormData.slabName}
              onChange={(e) => setSlabFormData({ ...slabFormData, slabName: e.target.value })}
              className="w-full text-xs border border-slate-200 rounded-lg p-2"
              placeholder="e.g. Exceeds Expectations Tier"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Min Score (%) *
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                max="100"
                required
                value={slabFormData.minScore}
                onChange={(e) => setSlabFormData({ ...slabFormData, minScore: e.target.value })}
                className="w-full text-xs border border-slate-200 rounded-lg p-2 font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Max Score (%) *
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                max="100"
                required
                value={slabFormData.maxScore}
                onChange={(e) => setSlabFormData({ ...slabFormData, maxScore: e.target.value })}
                className="w-full text-xs border border-slate-200 rounded-lg p-2 font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Recommended Increment (%) *
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                max="100"
                required
                value={slabFormData.incrementPercentage}
                onChange={(e) => setSlabFormData({ ...slabFormData, incrementPercentage: e.target.value })}
                className="w-full text-xs border border-slate-200 rounded-lg p-2 font-mono font-bold text-purple-700"
                placeholder="15.00"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Rating Label *
              </label>
              <select
                value={slabFormData.ratingLabel}
                onChange={(e) => setSlabFormData({ ...slabFormData, ratingLabel: e.target.value })}
                className="w-full text-xs border border-slate-200 rounded-lg p-2"
              >
                <option value="Outstanding">Outstanding</option>
                <option value="Exceeds Expectations">Exceeds Expectations</option>
                <option value="Meets Expectations">Meets Expectations</option>
                <option value="Needs Improvement">Needs Improvement</option>
                <option value="Unsatisfactory">Unsatisfactory</option>
              </select>
            </div>
          </div>

          <div className="p-3 bg-purple-50/60 rounded-lg border border-purple-100">
            <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-purple-900">
              <input
                type="checkbox"
                checked={slabFormData.allowPromotion}
                onChange={(e) => setSlabFormData({ ...slabFormData, allowPromotion: e.target.checked })}
                className="rounded text-purple-600 focus:ring-purple-500 w-4 h-4"
              />
              <span>Enable Promotion Eligibility</span>
            </label>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Description / Policy Note
            </label>
            <textarea
              rows={2}
              value={slabFormData.description}
              onChange={(e) => setSlabFormData({ ...slabFormData, description: e.target.value })}
              className="w-full text-xs border border-slate-200 rounded-lg p-2"
              placeholder="e.g. Score 66% to 75% receives 15% merit increment."
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setIsSlabModalOpen(false)}
              className="px-4 py-2 border border-slate-200 text-slate-600 rounded-lg text-xs font-semibold hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-xs font-semibold"
            >
              Update Policy Slab
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal 2: Edit Individual Employee Recommendation */}
      <Modal
        isOpen={isRecModalOpen}
        onClose={() => setIsRecModalOpen(false)}
        title={`Adjust Merit Increment: ${editingRec?.employeeName}`}
        maxWidth="md"
      >
        <form onSubmit={handleSaveRec} className="space-y-4">
          <div className="p-3 bg-purple-50/60 border border-purple-200 rounded-lg text-xs space-y-1">
            <div className="flex justify-between">
              <span className="text-slate-600">Employee:</span>
              <strong className="text-purple-950 font-bold">{editingRec?.employeeName} ({editingRec?.employeeCode})</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Appraisal Final Score:</span>
              <strong className="text-slate-900 font-mono">{editingRec?.finalScore}% &bull; {editingRec?.finalRating}</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Current Gross Salary:</span>
              <strong className="text-slate-900 font-mono">Rs. {Number(editingRec?.currentSalary || 0).toLocaleString()}</strong>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Recommended Increment (%) *
              </label>
              <input
                type="number"
                step="0.1"
                min="0"
                max="100"
                required
                value={recFormData.recommendedIncrementPct}
                onChange={(e) => handleRecPctChange(e.target.value)}
                className="w-full text-xs border border-slate-200 rounded-lg p-2 font-mono font-bold text-purple-700 text-base"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Increment Amount (Rs.)
              </label>
              <input
                type="text"
                readOnly
                value={`Rs. ${Number(recFormData.recommendedIncrementAmount || 0).toLocaleString()}`}
                className="w-full text-xs border border-slate-200 rounded-lg p-2 bg-slate-50 font-mono font-bold text-slate-800 text-base"
              />
            </div>
          </div>

          <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-xs flex justify-between items-center">
            <span className="text-emerald-900 font-medium">New Adjusted Gross Salary:</span>
            <span className="font-mono font-bold text-emerald-800 text-sm">
              Rs. {(Number(editingRec?.currentSalary || 0) + Number(recFormData.recommendedIncrementAmount || 0)).toLocaleString()}
            </span>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Effective Date *
            </label>
            <input
              type="date"
              required
              value={recFormData.recommendedEffectiveDate}
              onChange={(e) => setRecFormData({ ...recFormData, recommendedEffectiveDate: e.target.value })}
              className="w-full text-xs border border-slate-200 rounded-lg p-2 font-mono"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              HR / Management Justification Note
            </label>
            <textarea
              rows={2}
              value={recFormData.reason}
              onChange={(e) => setRecFormData({ ...recFormData, reason: e.target.value })}
              className="w-full text-xs border border-slate-200 rounded-lg p-2"
              placeholder="Provide reason for special increment adjustment or policy application..."
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setIsRecModalOpen(false)}
              className="px-4 py-2 border border-slate-200 text-slate-600 rounded-lg text-xs font-semibold hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-xs font-semibold"
            >
              Save Adjustment
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
