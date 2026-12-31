import React, { useState, useEffect } from 'react';
import {
  Layers,
  Plus,
  Search,
  Filter,
  TrendingUp,
  AlertTriangle,
  CheckCircle2,
  Sliders,
  X,
  Target,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import type { EmployeeSkillAssessmentRecord, SkillMasterRecord } from '../../types/training.ts';
import { EmployeeSearchSelect } from '../common/EmployeeSearchSelect.tsx';
import { isEmployeeProfileLocked } from '../../utils/employeeProfileLock.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const SkillsMatrixView: React.FC = () => {
  const { authFetch } = useAuth();
  const { currentCompany } = useCompany();

  const [assessments, setAssessments] = useState<EmployeeSkillAssessmentRecord[]>([]);
  const [skills, setSkills] = useState<SkillMasterRecord[]>([]);
  const [employees, setEmployees] = useState<Array<{ id: string; employeeCode?: string; employeeId?: string; firstName?: string; lastName?: string; fullName?: string }>>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [formData, setFormData] = useState({
    employeeId: '',
    skillId: '',
    currentProficiency: 2,
    requiredProficiency: 4,
    evidenceReference: '',
    developmentAction: '',
  });

  const loadData = async () => {
    setIsLoading(true);
    try {
      const compParam = currentCompany ? `?companyId=${currentCompany.id}` : '';
      const empQuery = currentCompany
        ? `?companyId=${currentCompany.id}&format=array&activeOnly=true`
        : '?format=array&activeOnly=true';
      const [aRes, sRes, eRes] = await Promise.all([
        authFetch(`/api/training/skills/matrix${compParam}`),
        authFetch(`/api/training/skills${compParam}`),
        authFetch(`/api/employees${empQuery}`),
      ]);

      if (aRes.ok) {
        const matrixData = await aRes.json();
        const extracted = Array.isArray(matrixData)
          ? matrixData
          : Array.isArray(matrixData?.assessments)
            ? matrixData.assessments
            : Array.isArray(matrixData?.data)
              ? matrixData.data
              : [];
        setAssessments(extracted);
      } else {
        setAssessments([]);
      }
      if (sRes.ok) {
        const skillData = await sRes.json();
        setSkills(Array.isArray(skillData) ? skillData : skillData?.skills || []);
      } else {
        setSkills([]);
      }
      if (eRes.ok) {
        const d = await eRes.json();
        const empList = Array.isArray(d) ? d : d?.employees || d?.data || [];
        setEmployees(empList.filter((e: any) => !isEmployeeProfileLocked(e)));
      } else {
        setEmployees([]);
      }
    } catch (err) {
      console.error(err);
      setAssessments([]);
      setSkills([]);
      setEmployees([]);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [currentCompany]);

  const handleOpenAdd = () => {
    setSubmitError(null);
    setFormData({
      employeeId: employees[0]?.id || '',
      skillId: skills[0]?.id || '',
      currentProficiency: 2,
      requiredProficiency: 4,
      evidenceReference: 'Annual Performance Appraisal Review',
      developmentAction: 'Assign Learning Cohort',
    });
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.employeeId || !formData.skillId) return;
    setSubmitError(null);

    try {
      const res = await authFetch('/api/training/skills/assess', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData),
      });

      if (res.ok) {
        setIsModalOpen(false);
        await loadData();
      } else {
        const err = await res.json().catch(() => ({}));
        setSubmitError(err.error || 'Failed to save skill assessment');
      }
    } catch (err: any) {
      setSubmitError(err.message || 'Error occurred');
    }
  };

  const safeAssessments = Array.isArray(assessments) ? assessments : [];
  const filtered = safeAssessments.filter((a) => {
    const term = search.toLowerCase();
    const matchesSearch =
      (a.employeeName && a.employeeName.toLowerCase().includes(term)) ||
      (a.skillName && a.skillName.toLowerCase().includes(term)) ||
      (a.category && a.category.toLowerCase().includes(term));

    const matchesCat = categoryFilter === 'ALL' || a.category === categoryFilter;
    return matchesSearch && matchesCat;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-2xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <Layers className="w-5 h-5 text-indigo-600" />
            Skills Matrix & Competency Gap Inventory
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Evaluate workforce proficiencies (Level 1 Novice to 5 Expert), pinpoint skill gaps, and route into training.
          </p>
        </div>

        <button
          onClick={handleOpenAdd}
          className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg flex items-center gap-1.5 transition-colors shadow-xs"
        >
          <Plus className="w-4 h-4" />
          Assess Employee Skill
        </button>
      </div>

      {/* Toolbar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-2xs flex flex-col sm:flex-row items-center gap-3">
        <div className="relative flex-1 w-full">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
          <input
            type="text"
            placeholder="Search by employee name or skill domain..."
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
          <option value="ALL">All Skill Categories</option>
          <option value="TECHNICAL">Technical Skills</option>
          <option value="FUNCTIONAL">Functional & Domain</option>
          <option value="BEHAVIORAL">Behavioral & Soft Skills</option>
          <option value="LEADERSHIP">Leadership & Strategy</option>
        </select>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
        {isLoading ? (
          <div className="py-12 text-center text-xs text-slate-400">Loading skills matrix...</div>
        ) : filtered.length === 0 ? (
          <div className="py-12 text-center text-slate-400">
            <Layers className="w-8 h-8 mx-auto text-slate-300 mb-2" />
            <p className="text-sm font-semibold text-slate-700">No skills assessed yet</p>
            <p className="text-xs text-slate-400 mt-1">Assess staff proficiency to populate the skills matrix.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-600">
              <thead className="bg-slate-50 text-[11px] font-bold uppercase text-slate-400 border-b border-slate-200">
                <tr>
                  <th className="px-5 py-3.5">Employee</th>
                  <th className="px-5 py-3.5">Skill Domain</th>
                  <th className="px-5 py-3.5">Category</th>
                  <th className="px-5 py-3.5">Current Proficiency</th>
                  <th className="px-5 py-3.5">Benchmark Target</th>
                  <th className="px-5 py-3.5">Skill Gap</th>
                  <th className="px-5 py-3.5">Action Planned</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50/50">
                    <td className="px-5 py-3.5">
                      <div className="font-bold text-slate-900">{a.employeeName || 'Employee'}</div>
                      <div className="text-[11px] text-slate-400">{a.employeeCode}</div>
                    </td>
                    <td className="px-5 py-3.5 font-bold text-slate-900">{a.skillName}</td>
                    <td className="px-5 py-3.5">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-slate-100 text-slate-700">
                        {formatStatusLabel(a.category)}
                      </span>
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-slate-800">{a.currentProficiency} / 5</span>
                        <div className="flex gap-0.5">
                          {[1, 2, 3, 4, 5].map((lvl) => (
                            <div
                              key={lvl}
                              className={`w-2 h-2 rounded-xs ${
                                lvl <= a.currentProficiency ? 'bg-indigo-600' : 'bg-slate-200'
                              }`}
                            />
                          ))}
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3.5 font-semibold text-slate-700">Level {a.requiredProficiency}</td>
                    <td className="px-5 py-3.5">
                      {a.proficiencyGap > 0 ? (
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-amber-50 text-amber-700 border border-amber-200">
                          Gap: -{a.proficiencyGap} Lvl
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-emerald-50 text-emerald-700 border border-emerald-200">
                          Target Met ✓
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-slate-500 max-w-xs truncate">
                      {a.developmentAction || 'No action specified'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-slate-200 relative my-8">
            <button
              onClick={() => setIsModalOpen(false)}
              className="absolute right-4 top-4 p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-lg font-bold text-slate-900 mb-1">Evaluate Employee Competency</h3>
            <p className="text-xs text-slate-500 mb-4">
              Rate employee current proficiency level against benchmark requirement.
            </p>

            <form onSubmit={handleSubmit} className="space-y-3.5">
              {submitError && (
                <div className="p-2.5 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg">
                  {submitError}
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Employee *</label>
                <EmployeeSearchSelect
                  employees={employees}
                  value={formData.employeeId}
                  onChange={(val) => setFormData({ ...formData, employeeId: val })}
                  placeholder="Search employee by ID or name..."
                  emptyLabel="-- Choose Employee --"
                  size="sm"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Skill Item *</label>
                <select
                  required
                  value={formData.skillId}
                  onChange={(e) => setFormData({ ...formData, skillId: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                >
                  <option value="">-- Choose Skill --</option>
                  {skills.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.skillName} ({formatStatusLabel(s.category)})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Current Level (1-5)</label>
                  <input
                    type="number"
                    min="1"
                    max="5"
                    value={formData.currentProficiency}
                    onChange={(e) => setFormData({ ...formData, currentProficiency: Number(e.target.value) })}
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Required Level (1-5)</label>
                  <input
                    type="number"
                    min="1"
                    max="5"
                    value={formData.requiredProficiency}
                    onChange={(e) => setFormData({ ...formData, requiredProficiency: Number(e.target.value) })}
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Evidence / Appraisal Reference</label>
                <input
                  type="text"
                  placeholder="e.g. Q3 Performance Review & Code Audit"
                  value={formData.evidenceReference}
                  onChange={(e) => setFormData({ ...formData, evidenceReference: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Development Action</label>
                <textarea
                  rows={2}
                  placeholder="Action to bridge proficiency gap..."
                  value={formData.developmentAction}
                  onChange={(e) => setFormData({ ...formData, developmentAction: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                />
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
                  Save Assessment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
