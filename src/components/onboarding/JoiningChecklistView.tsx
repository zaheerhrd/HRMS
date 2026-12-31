import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { OnboardingChecklistConfig } from '../../types/onboarding.ts';
import {
  FileCheck2,
  CheckCircle,
  Search,
  Filter,
  ShieldCheck,
  Building2,
  Users,
  Briefcase,
  Layers,
  Sparkles,
  SlidersHorizontal,
} from 'lucide-react';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const JoiningChecklistView: React.FC = () => {
  const { authFetch } = useAuth();
  const { activeCompany } = useCompany();

  const [checklistConfigs, setChecklistConfigs] = useState<OnboardingChecklistConfig[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [selectedDepartment, setSelectedDepartment] = useState<string>('ALL');

  useEffect(() => {
    fetchConfigs();
  }, [activeCompany]);

  const fetchConfigs = async () => {
    try {
      setLoading(true);
      const q = activeCompany ? `?companyId=${activeCompany.id}` : '';
      const res = await authFetch(`/api/onboarding/checklist-configs${q}`);
      if (res.ok) {
        setChecklistConfigs(await res.json());
      }
    } catch (err) {
      console.error('Error fetching checklist configs:', err);
    } finally {
      setLoading(false);
    }
  };

  const categories = ['ALL', 'Pre-Joining', 'Registration', 'Verification', 'Allocation', 'Assets', 'Orientation', 'Compliance'];
  const departments = ['ALL', 'HR', 'IT', 'Admin', 'Operations', 'Finance', 'Security'];

  const filtered = checklistConfigs.filter((item) => {
    const matchesSearch =
      item.itemName.toLowerCase().includes(search.toLowerCase()) ||
      item.itemCode.toLowerCase().includes(search.toLowerCase()) ||
      (item.description && item.description.toLowerCase().includes(search.toLowerCase()));

    const matchesCategory = selectedCategory === 'ALL' || item.category === selectedCategory;
    const matchesDept = selectedDepartment === 'ALL' || item.responsibleDepartment === selectedDepartment;

    return matchesSearch && matchesCategory && matchesDept;
  });

  return (
    <div className="space-y-5">
      {/* Top Header */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <FileCheck2 className="w-5 h-5 text-indigo-600" />
            <h2 className="text-base font-bold text-slate-900">25-Point Configurable Joining Checklist</h2>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Standardized enterprise compliance items automatically spawned for every initiated onboarding candidate.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold px-3 py-1.5 bg-indigo-50 text-indigo-700 rounded-lg border border-indigo-200">
            Total Rules: {checklistConfigs.length} Active Items
          </span>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col sm:flex-row items-center gap-3">
        <div className="relative flex-1 w-full">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search checklist rules by code or title..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white focus:outline-indigo-500"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 focus:bg-white"
          >
            {categories.map((c) => (
              <option key={c} value={c}>
                Category: {c}
              </option>
            ))}
          </select>

          <select
            value={selectedDepartment}
            onChange={(e) => setSelectedDepartment(e.target.value)}
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 focus:bg-white"
          >
            {departments.map((d) => (
              <option key={d} value={d}>
                Dept: {d}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Checklist Grid View */}
      {loading ? (
        <div className="py-16 text-center text-slate-400 text-xs">Loading checklist configuration rules...</div>
      ) : filtered.length === 0 ? (
        <div className="py-12 text-center bg-white rounded-xl border border-slate-200">
          <FileCheck2 className="w-8 h-8 text-slate-400 mx-auto mb-2" />
          <p className="text-sm font-semibold text-slate-700">No Checklist Items Match Filters</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {filtered.map((item, idx) => (
            <div
              key={item.id || idx}
              className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs hover:border-slate-300 transition-all flex flex-col justify-between"
            >
              <div>
                <div className="flex justify-between items-start gap-2">
                  <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                    #{item.sortOrder || idx + 1} • {item.itemCode}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      item.isMandatory
                        ? 'bg-rose-50 text-rose-700 border border-rose-200'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {item.isMandatory ? 'Mandatory' : 'Optional'}
                  </span>
                </div>

                <h3 className="font-bold text-slate-900 text-xs mt-2.5 leading-snug">{item.itemName}</h3>
                {item.description && (
                  <p className="text-[11px] text-slate-500 mt-1 line-clamp-2 leading-relaxed">
                    {item.description}
                  </p>
                )}
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px]">
                <div className="flex items-center gap-1.5 text-slate-600 font-medium">
                  <span className="w-2 h-2 rounded-full bg-indigo-500"></span>
                  <span>{formatStatusLabel(item.category)}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-slate-400">Owner:</span>
                  <span className="font-semibold text-slate-800 bg-slate-100 px-2 py-0.5 rounded text-[10px]">
                    {item.responsibleDepartment}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
