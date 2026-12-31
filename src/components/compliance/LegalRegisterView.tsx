import React, { useState, useEffect } from 'react';
import {
  FileText,
  Search,
  Filter,
  Plus,
  Scale,
  Calendar,
  Building2,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Tag,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import type { ComplianceLegalRegisterItem } from '../../types/compliance.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const LegalRegisterView: React.FC = () => {
  const { authFetch } = useAuth();
  const [laws, setLaws] = useState<ComplianceLegalRegisterItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [selectedJurisdiction, setSelectedJurisdiction] = useState('ALL');

  useEffect(() => {
    fetchLaws();
  }, [selectedCategory, selectedJurisdiction]);

  const fetchLaws = async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (selectedCategory !== 'ALL') params.set('category', selectedCategory);
      if (selectedJurisdiction !== 'ALL') params.set('jurisdiction', selectedJurisdiction);

      const res = await authFetch(`/api/compliance/legal-register?${params.toString()}`);
      if (res.ok) {
        const json = await res.json();
        setLaws(json.data || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const filtered = laws.filter((item) => {
    const q = searchTerm.toLowerCase().trim();
    if (!q) return true;
    return (
      item.lawActName.toLowerCase().includes(q) ||
      (item.rulesRegulations && item.rulesRegulations.toLowerCase().includes(q)) ||
      item.issuingAuthority.toLowerCase().includes(q) ||
      item.complianceRequirement.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-4 animate-in fade-in duration-150">
      {/* Top Filter and Search Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white text-slate-900 p-4 rounded-xl border border-slate-200 shadow-2xs">
        <div className="flex items-center gap-3 flex-1 flex-wrap">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              placeholder="Search by Act name, authority, or requirement..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-xs bg-white text-slate-900 placeholder:text-slate-400 border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
            />
          </div>

          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white text-slate-900 [color-scheme:light] focus:ring-2 focus:ring-indigo-500"
          >
            <option value="ALL" className="bg-white text-slate-900">All Categories</option>
            <option value="EOBI" className="bg-white text-slate-900">EOBI</option>
            <option value="SOCIAL_SECURITY" className="bg-white text-slate-900">Social Security (PESSI/KPESSI)</option>
            <option value="INCOME_TAX" className="bg-white text-slate-900">Income Tax (FBR)</option>
            <option value="PROFESSIONAL_TAX" className="bg-white text-slate-900">Professional Tax</option>
            <option value="MINIMUM_WAGE" className="bg-white text-slate-900">Minimum Wage</option>
            <option value="WORKING_HOURS_OVERTIME" className="bg-white text-slate-900">Working Hours & Overtime</option>
            <option value="CHILD_LABOUR" className="bg-white text-slate-900">Child Labour & Age Restrictions</option>
            <option value="EMPLOYMENT_CONTRACTS" className="bg-white text-slate-900">Employment Contracts (Standing Orders)</option>
          </select>

          <select
            value={selectedJurisdiction}
            onChange={(e) => setSelectedJurisdiction(e.target.value)}
            className="px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white text-slate-900 [color-scheme:light] focus:ring-2 focus:ring-indigo-500"
          >
            <option value="ALL" className="bg-white text-slate-900">All Jurisdictions</option>
            <option value="FEDERAL" className="bg-white text-slate-900">Federal Jurisdiction</option>
            <option value="PUNJAB" className="bg-white text-slate-900">Punjab Province</option>
            <option value="KHYBER_PAKHTUNKHWA" className="bg-white text-slate-900">Khyber Pakhtunkhwa (KP)</option>
            <option value="ISLAMABAD_CAPITAL_TERRITORY" className="bg-white text-slate-900">Islamabad Capital Territory (ICT)</option>
          </select>
        </div>

        <div className="text-xs font-semibold text-slate-500">
          Showing <span className="text-slate-900 font-bold">{filtered.length}</span> Statutory Regulations
        </div>
      </div>

      {/* Regulations Table / Grid */}
      {loading ? (
        <div className="p-12 text-center text-slate-500 bg-white rounded-xl border border-slate-200">
          <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-indigo-600" />
          <p className="text-xs">Loading Legal & Regulatory Register...</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="p-12 text-center text-slate-500 bg-white rounded-xl border border-slate-200">
          <Scale className="w-8 h-8 text-slate-400 mx-auto mb-2" />
          <h4 className="text-sm font-bold text-slate-700">No regulations match your filters</h4>
          <p className="text-xs text-slate-400 mt-1">Adjust search query or jurisdiction filters.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((item) => (
            <div
              key={item.id}
              className="bg-white text-slate-900 p-5 rounded-2xl border border-slate-200 shadow-2xs hover:border-indigo-300 transition-all space-y-3 flex flex-col justify-between"
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="px-2 py-0.5 text-[10px] font-bold rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200 uppercase tracking-wider">
                      {formatStatusLabel(item.category)}
                    </span>
                    <span className="ml-2 px-2 py-0.5 text-[10px] font-bold rounded-md bg-slate-100 text-slate-700 border border-slate-300 uppercase tracking-wider">
                      {item.jurisdictionCode}
                    </span>
                  </div>
                  <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                    {item.verificationStatus}
                  </span>
                </div>

                <h3 className="font-bold text-sm text-slate-900 leading-snug">
                  {item.lawActName}
                </h3>

                {item.rulesRegulations && (
                  <div className="text-xs text-indigo-600 font-medium">
                    {item.rulesRegulations}
                  </div>
                )}

                <div className="text-xs text-slate-600 bg-slate-50 p-3 rounded-xl border border-slate-100 leading-relaxed">
                  {item.complianceRequirement}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 text-[11px] text-slate-500 flex items-center justify-between flex-wrap gap-2">
                <div>
                  <span className="text-slate-400">Authority:</span>{' '}
                  <span className="font-semibold text-slate-700">{item.issuingAuthority}</span>
                </div>
                <div>
                  <span className="text-slate-400">Section:</span>{' '}
                  <span className="font-semibold text-slate-700">{item.relevantSectionRule || 'General'}</span>
                </div>
                <div>
                  <span className="text-slate-400">Frequency:</span>{' '}
                  <span className="font-semibold text-indigo-700">{item.complianceFrequency}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
