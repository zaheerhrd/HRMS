import React, { useState, useEffect } from 'react';
import {
  GraduationCap,
  Plus,
  Search,
  Filter,
  CheckCircle,
  XCircle,
  Clock,
  Layers,
  Award,
  BookOpen,
  Edit,
  Trash2,
  X,
  Building,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import type { TrainingProgram } from '../../types/training.ts';

export const TrainingProgramsView: React.FC = () => {
  const { authFetch } = useAuth();
  const { currentCompany } = useCompany();

  const [programs, setPrograms] = useState<TrainingProgram[]>([]);
  const [departments, setDepartments] = useState<Array<{ id: string; departmentName: string }>>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState('ALL');

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProgram, setEditingProgram] = useState<TrainingProgram | null>(null);
  const [formData, setFormData] = useState({
    programCode: '',
    programName: '',
    category: 'TECHNICAL',
    trainingType: 'INTERNAL',
    deliveryMethod: 'CLASSROOM',
    durationHours: '8',
    description: '',
    objectives: '',
    learningOutcomes: '',
    targetAudience: '',
    applicableDepartmentId: '',
    isCertificationApplicable: true,
    validityMonths: 12,
    remarks: '',
  });

  const loadPrograms = async () => {
    setIsLoading(true);
    try {
      const compParam = currentCompany ? `?companyId=${currentCompany.id}` : '';
      const res = await authFetch(`/api/training/programs${compParam}`);
      if (res.ok) {
        const data = await res.json();
        setPrograms(data);
      }

      // Load departments for assignment
      const deptRes = await authFetch(`/api/departments${compParam}`);
      if (deptRes.ok) {
        const deptData = await deptRes.json();
        setDepartments(deptData);
      }
    } catch (err) {
      console.error('Failed to load training programs:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadPrograms();
  }, [currentCompany]);

  const handleOpenCreateModal = () => {
    setEditingProgram(null);
    setFormData({
      programCode: `TRN-${Date.now().toString().slice(-4)}`,
      programName: '',
      category: 'TECHNICAL',
      trainingType: 'INTERNAL',
      deliveryMethod: 'CLASSROOM',
      durationHours: '8',
      description: '',
      objectives: '',
      learningOutcomes: '',
      targetAudience: '',
      applicableDepartmentId: '',
      isCertificationApplicable: true,
      validityMonths: 12,
      remarks: '',
    });
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (prog: TrainingProgram) => {
    setEditingProgram(prog);
    setFormData({
      programCode: prog.programCode,
      programName: prog.programName,
      category: prog.category,
      trainingType: prog.trainingType,
      deliveryMethod: prog.deliveryMethod,
      durationHours: String(prog.durationHours),
      description: prog.description || '',
      objectives: prog.objectives || '',
      learningOutcomes: prog.learningOutcomes || '',
      targetAudience: prog.targetAudience || '',
      applicableDepartmentId: prog.applicableDepartmentId || '',
      isCertificationApplicable: prog.isCertificationApplicable,
      validityMonths: prog.validityMonths || 12,
      remarks: prog.remarks || '',
    });
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentCompany) return;

    try {
      const payload = {
        ...formData,
        companyId: currentCompany.id,
      };

      if (editingProgram) {
        const res = await authFetch(`/api/training/programs/${editingProgram.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        if (res.ok) {
          setIsModalOpen(false);
          await loadPrograms();
        } else {
          const err = await res.json();
          alert(err.error || 'Failed to update program');
        }
      } else {
        const res = await authFetch('/api/training/programs', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        if (res.ok) {
          setIsModalOpen(false);
          await loadPrograms();
        } else {
          const err = await res.json();
          alert(err.error || 'Failed to create program');
        }
      }
    } catch (err: any) {
      alert(err.message || 'Error occurred');
    }
  };

  const filteredPrograms = programs.filter((p) => {
    const matchesSearch =
      p.programName.toLowerCase().includes(search.toLowerCase()) ||
      p.programCode.toLowerCase().includes(search.toLowerCase()) ||
      (p.description && p.description.toLowerCase().includes(search.toLowerCase()));

    const matchesCategory = categoryFilter === 'ALL' || p.category === categoryFilter;
    const matchesType = typeFilter === 'ALL' || p.trainingType === typeFilter;

    return matchesSearch && matchesCategory && matchesType;
  });

  return (
    <div className="space-y-6">
      {/* Header and Controls */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-2xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <GraduationCap className="w-5 h-5 text-indigo-600" />
            Training Programs Catalog
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Curriculum master for technical skills, soft skills, compliance, leadership, and orientation.
          </p>
        </div>

        <button
          onClick={handleOpenCreateModal}
          className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg flex items-center gap-1.5 transition-colors shadow-xs"
        >
          <Plus className="w-4 h-4" />
          Create New Program
        </button>
      </div>

      {/* Filter Toolbar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-2xs flex flex-col sm:flex-row items-center gap-3">
        <div className="relative flex-1 w-full">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
          <input
            type="text"
            placeholder="Search programs by title, code or keyword..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:border-indigo-500"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700"
          >
            <option value="ALL">All Categories</option>
            <option value="TECHNICAL">Technical</option>
            <option value="SOFT_SKILLS">Soft Skills</option>
            <option value="COMPLIANCE">Compliance</option>
            <option value="LEADERSHIP">Leadership</option>
            <option value="ORIENTATION">Orientation</option>
            <option value="HEALTH_SAFETY">Health & Safety</option>
          </select>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700"
          >
            <option value="ALL">All Types</option>
            <option value="INTERNAL">Internal</option>
            <option value="EXTERNAL">External</option>
            <option value="HYBRID">Hybrid</option>
            <option value="ONLINE">Online</option>
          </select>
        </div>
      </div>

      {/* Program Grid */}
      {isLoading ? (
        <div className="py-12 text-center text-xs text-slate-400">Loading programs catalog...</div>
      ) : filteredPrograms.length === 0 ? (
        <div className="py-12 text-center bg-white rounded-xl border border-dashed border-slate-200">
          <GraduationCap className="w-10 h-10 mx-auto text-slate-300 mb-2" />
          <p className="text-sm font-semibold text-slate-700">No training programs match your criteria</p>
          <p className="text-xs text-slate-400 mt-1">Click "Add Program" above to create your organizational curriculum.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredPrograms.map((prog) => (
            <div
              key={prog.id}
              className="bg-white p-5 rounded-xl border border-slate-200/80 hover:border-indigo-300 hover:shadow-xs transition-all flex flex-col justify-between"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-slate-100 text-slate-700">
                    {prog.programCode}
                  </span>
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-indigo-50 text-indigo-700 border border-indigo-200">
                    {prog.category.replace('_', ' ')}
                  </span>
                </div>

                <div>
                  <h3 className="text-sm font-bold text-slate-900 line-clamp-1">{prog.programName}</h3>
                  <p className="text-xs text-slate-500 mt-1 line-clamp-2 leading-relaxed">
                    {prog.description || 'No detailed description provided.'}
                  </p>
                </div>

                <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
                  <div className="flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    <span>{prog.durationHours} Hours</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-slate-400" />
                    <span>{prog.deliveryMethod}</span>
                  </div>
                </div>

                {prog.isCertificationApplicable && (
                  <div className="flex items-center gap-1.5 text-[11px] text-emerald-700 bg-emerald-50 px-2 py-1 rounded">
                    <Award className="w-3.5 h-3.5 shrink-0" />
                    <span>Certification Issued ({prog.validityMonths}m validity)</span>
                  </div>
                )}
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                <span
                  className={`text-[10px] font-bold uppercase ${
                    prog.isActive ? 'text-emerald-600' : 'text-slate-400'
                  }`}
                >
                  {prog.isActive ? '● Active Curriculum' : '○ Inactive'}
                </span>

                <button
                  onClick={() => handleOpenEditModal(prog)}
                  className="px-2.5 py-1 text-xs font-semibold text-slate-700 hover:text-indigo-600 bg-slate-100 hover:bg-slate-200 rounded flex items-center gap-1 transition-colors"
                >
                  <Edit className="w-3 h-3" />
                  Edit
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Program Create / Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-xl border border-slate-200 relative my-8">
            <button
              onClick={() => setIsModalOpen(false)}
              className="absolute right-4 top-4 p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-lg font-bold text-slate-900 mb-1">
              {editingProgram ? 'Edit Training Program' : 'Create New Training Program'}
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              Enter curriculum metadata, objectives, duration, and statutory certification rules.
            </p>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Program Code *</label>
                  <input
                    type="text"
                    required
                    value={formData.programCode}
                    onChange={(e) => setFormData({ ...formData, programCode: e.target.value.toUpperCase() })}
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-hidden focus:border-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Duration (Hours) *</label>
                  <input
                    type="number"
                    step="0.5"
                    required
                    value={formData.durationHours}
                    onChange={(e) => setFormData({ ...formData, durationHours: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-hidden focus:border-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Program Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Advanced Occupational Health & Safety (ISO 45001)"
                  value={formData.programName}
                  onChange={(e) => setFormData({ ...formData, programName: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-hidden focus:border-indigo-500"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Category</label>
                  <select
                    value={formData.category}
                    onChange={(e) => setFormData({ ...formData, category: e.target.value as any })}
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
                  >
                    <option value="TECHNICAL">Technical</option>
                    <option value="SOFT_SKILLS">Soft Skills</option>
                    <option value="COMPLIANCE">Compliance</option>
                    <option value="LEADERSHIP">Leadership</option>
                    <option value="ORIENTATION">Orientation</option>
                    <option value="HEALTH_SAFETY">Health & Safety</option>
                    <option value="SALES">Sales</option>
                    <option value="OTHER">Other</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Training Type</label>
                  <select
                    value={formData.trainingType}
                    onChange={(e) => setFormData({ ...formData, trainingType: e.target.value as any })}
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
                  >
                    <option value="INTERNAL">Internal</option>
                    <option value="EXTERNAL">External</option>
                    <option value="HYBRID">Hybrid</option>
                    <option value="ONLINE">Online</option>
                    <option value="E_LEARNING">E-Learning</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Delivery Method</label>
                  <select
                    value={formData.deliveryMethod}
                    onChange={(e) => setFormData({ ...formData, deliveryMethod: e.target.value as any })}
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
                  >
                    <option value="CLASSROOM">Classroom</option>
                    <option value="VIRTUAL">Virtual</option>
                    <option value="WORKSHOP">Workshop</option>
                    <option value="ON_THE_JOB">On-the-Job</option>
                    <option value="SELF_PACED">Self-Paced</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Applicable Department</label>
                <select
                  value={formData.applicableDepartmentId}
                  onChange={(e) => setFormData({ ...formData, applicableDepartmentId: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                >
                  <option value="">All Departments (General Audience)</option>
                  {departments.map((dept) => (
                    <option key={dept.id} value={dept.id}>
                      {dept.departmentName}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Description & Outline</label>
                <textarea
                  rows={2}
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-hidden focus:border-indigo-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Learning Objectives</label>
                  <textarea
                    rows={2}
                    value={formData.objectives}
                    onChange={(e) => setFormData({ ...formData, objectives: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-hidden focus:border-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Target Audience</label>
                  <textarea
                    rows={2}
                    value={formData.targetAudience}
                    onChange={(e) => setFormData({ ...formData, targetAudience: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-hidden focus:border-indigo-500"
                  />
                </div>
              </div>

              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between">
                <div>
                  <label className="text-xs font-bold text-slate-900">Certificate Generation</label>
                  <p className="text-[11px] text-slate-500">Issue certificate upon course completion</p>
                </div>
                <div className="flex items-center gap-3">
                  <input
                    type="checkbox"
                    checked={formData.isCertificationApplicable}
                    onChange={(e) => setFormData({ ...formData, isCertificationApplicable: e.target.checked })}
                    className="w-4 h-4 text-indigo-600 rounded"
                  />
                  {formData.isCertificationApplicable && (
                    <div className="flex items-center gap-1 text-xs">
                      <span className="text-slate-500">Validity:</span>
                      <input
                        type="number"
                        value={formData.validityMonths}
                        onChange={(e) => setFormData({ ...formData, validityMonths: Number(e.target.value) })}
                        className="w-14 px-2 py-0.5 text-xs border border-slate-300 rounded"
                      />
                      <span className="text-slate-500">mo</span>
                    </div>
                  )}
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
                  {editingProgram ? 'Save Changes' : 'Create Program'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
