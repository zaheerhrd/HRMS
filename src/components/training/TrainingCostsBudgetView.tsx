import React, { useState, useEffect } from 'react';
import {
  DollarSign,
  Plus,
  Search,
  Filter,
  Receipt,
  CheckCircle,
  Clock,
  PieChart,
  Layers,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import type { TrainingCostRecord, TrainingSession } from '../../types/training.ts';

export const TrainingCostsBudgetView: React.FC = () => {
  const { authFetch } = useAuth();
  const { currentCompany } = useCompany();

  const [costs, setCosts] = useState<TrainingCostRecord[]>([]);
  const [sessions, setSessions] = useState<TrainingSession[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [formData, setFormData] = useState({
    sessionId: '',
    costCategory: 'TRAINER_FEE',
    description: '',
    amount: '',
    currency: 'USD',
    invoiceNumber: '',
    invoiceDate: '',
    isPaid: true,
    notes: '',
  });

  const loadData = async () => {
    setIsLoading(true);
    try {
      const compParam = currentCompany ? `?companyId=${currentCompany.id}` : '';
      const [cRes, sRes] = await Promise.all([
        authFetch(`/api/training/costs${compParam}`),
        authFetch(`/api/training/sessions${compParam}`),
      ]);

      if (cRes.ok) setCosts(await cRes.json());
      if (sRes.ok) setSessions(await sRes.json());
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [currentCompany]);

  const handleOpenAdd = () => {
    setFormData({
      sessionId: sessions[0]?.id || '',
      costCategory: 'TRAINER_FEE',
      description: '',
      amount: '',
      currency: 'USD',
      invoiceNumber: `INV-${Date.now().toString().slice(-4)}`,
      invoiceDate: new Date().toISOString().slice(0, 10),
      isPaid: true,
      notes: '',
    });
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.sessionId || !formData.amount) return;

    try {
      const res = await authFetch('/api/training/costs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData),
      });

      if (res.ok) {
        setIsModalOpen(false);
        await loadData();
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to record cost');
      }
    } catch (err: any) {
      alert(err.message || 'Error occurred');
    }
  };

  const totalCost = costs.reduce((acc, c) => acc + Number(c.amount || 0), 0);

  const filtered = costs.filter((c) => {
    const matchesSearch =
      c.description.toLowerCase().includes(search.toLowerCase()) ||
      (c.invoiceNumber && c.invoiceNumber.toLowerCase().includes(search.toLowerCase()));
    const matchesCat = categoryFilter === 'ALL' || c.costCategory === categoryFilter;
    return matchesSearch && matchesCat;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-2xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <DollarSign className="w-5 h-5 text-indigo-600" />
            Training Costs & Budget Tracking
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Track instructor fees, materials, catering, venue rentals, and certification fees per training batch.
          </p>
        </div>

        <button
          onClick={handleOpenAdd}
          className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg flex items-center gap-1.5 transition-colors shadow-xs"
        >
          <Plus className="w-4 h-4" />
          Log Training Cost
        </button>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-2xs">
          <div className="text-xs font-medium text-slate-400">Total Training Expenses</div>
          <div className="text-2xl font-black text-slate-900 mt-1">
            ${totalCost.toLocaleString(undefined, { minimumFractionDigits: 2 })}
          </div>
          <span className="text-[11px] text-emerald-600 font-semibold mt-1 inline-block">
            Across {costs.length} recorded items
          </span>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-2xs">
          <div className="text-xs font-medium text-slate-400">Trainer Honorariums</div>
          <div className="text-2xl font-black text-slate-900 mt-1">
            $
            {costs
              .filter((c) => c.costCategory === 'TRAINER_FEE')
              .reduce((acc, c) => acc + Number(c.amount || 0), 0)
              .toLocaleString(undefined, { minimumFractionDigits: 2 })}
          </div>
          <span className="text-[11px] text-slate-400 mt-1 inline-block">Instruction fees</span>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-2xs">
          <div className="text-xs font-medium text-slate-400">Materials & Licenses</div>
          <div className="text-2xl font-black text-slate-900 mt-1">
            $
            {costs
              .filter((c) => c.costCategory === 'MATERIALS')
              .reduce((acc, c) => acc + Number(c.amount || 0), 0)
              .toLocaleString(undefined, { minimumFractionDigits: 2 })}
          </div>
          <span className="text-[11px] text-slate-400 mt-1 inline-block">Courseware & software</span>
        </div>
      </div>

      {/* Search and Filter */}
      <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-2xs flex flex-col sm:flex-row items-center gap-3">
        <div className="relative flex-1 w-full">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
          <input
            type="text"
            placeholder="Search cost entries by description or invoice..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:border-indigo-500"
          />
        </div>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700 w-full sm:w-auto"
        >
          <option value="ALL">All Categories</option>
          <option value="TRAINER_FEE">Trainer Fee</option>
          <option value="MATERIALS">Materials & Labs</option>
          <option value="VENUE">Venue Rental</option>
          <option value="CATERING">Catering & Refreshments</option>
          <option value="TRAVEL">Travel & Logistics</option>
          <option value="CERTIFICATION_FEE">Exam / Cert Fee</option>
        </select>
      </div>

      {/* Costs Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
        {isLoading ? (
          <div className="py-12 text-center text-xs text-slate-400">Loading cost entries...</div>
        ) : filtered.length === 0 ? (
          <div className="py-12 text-center text-slate-400">
            <Receipt className="w-8 h-8 mx-auto text-slate-300 mb-2" />
            <p className="text-sm font-semibold text-slate-700">No training cost records found</p>
            <p className="text-xs text-slate-400 mt-1">Log expenses for venue, trainer fees, or course materials.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-600">
              <thead className="bg-slate-50 text-[11px] font-bold uppercase text-slate-400 border-b border-slate-200">
                <tr>
                  <th className="px-5 py-3.5">Category</th>
                  <th className="px-5 py-3.5">Description</th>
                  <th className="px-5 py-3.5">Amount</th>
                  <th className="px-5 py-3.5">Invoice #</th>
                  <th className="px-5 py-3.5">Date</th>
                  <th className="px-5 py-3.5">Payment</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/50">
                    <td className="px-5 py-3.5">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-slate-100 text-slate-700">
                        {c.costCategory.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 font-medium text-slate-900">{c.description}</td>
                    <td className="px-5 py-3.5 font-bold text-slate-900">
                      ${Number(c.amount).toLocaleString(undefined, { minimumFractionDigits: 2 })} {c.currency}
                    </td>
                    <td className="px-5 py-3.5 text-slate-500 font-mono text-[11px]">{c.invoiceNumber || '-'}</td>
                    <td className="px-5 py-3.5">{c.invoiceDate || '-'}</td>
                    <td className="px-5 py-3.5">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          c.isPaid
                            ? 'text-emerald-700 bg-emerald-50'
                            : 'text-amber-700 bg-amber-50'
                        }`}
                      >
                        {c.isPaid ? 'PAID' : 'PENDING'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add Cost Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-slate-200 relative my-8">
            <button
              onClick={() => setIsModalOpen(false)}
              className="absolute right-4 top-4 p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-lg font-bold text-slate-900 mb-1">Log Training Expense</h3>
            <p className="text-xs text-slate-500 mb-4">
              Allocate cost line item to a scheduled training session.
            </p>

            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Training Session *</label>
                <select
                  required
                  value={formData.sessionId}
                  onChange={(e) => setFormData({ ...formData, sessionId: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                >
                  {sessions.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.batchNumber} - {s.sessionTitle}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Cost Category</label>
                <select
                  value={formData.costCategory}
                  onChange={(e) => setFormData({ ...formData, costCategory: e.target.value as any })}
                  className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                >
                  <option value="TRAINER_FEE">Trainer Fee / Honorarium</option>
                  <option value="MATERIALS">Course Materials & Lab Licenses</option>
                  <option value="VENUE">Venue / Room Rental</option>
                  <option value="CATERING">Catering & Food</option>
                  <option value="TRAVEL">Travel & Logistics</option>
                  <option value="CERTIFICATION_FEE">Certification Examination Fee</option>
                  <option value="MISCELLANEOUS">Miscellaneous</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Description *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. AWS Cloud Sandbox credits for 20 trainees"
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Amount *</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    placeholder="1500.00"
                    value={formData.amount}
                    onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Invoice Number</label>
                  <input
                    type="text"
                    value={formData.invoiceNumber}
                    onChange={(e) => setFormData({ ...formData, invoiceNumber: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-xs"
                >
                  Save Cost
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
