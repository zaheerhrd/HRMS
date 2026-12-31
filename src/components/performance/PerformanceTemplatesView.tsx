import React, { useState, useEffect } from 'react';
import {
  FileText,
  Plus,
  Search,
  CheckCircle2,
  Edit2,
  Trash2,
  Sliders,
  Sparkles,
  Layers,
} from 'lucide-react';
import { useCompany } from '../../context/CompanyContext.tsx';
import type { PerformanceTemplate } from '../../types/performance.ts';
import { Modal } from '../common/Modal.tsx';

export const PerformanceTemplatesView: React.FC = () => {
  const { selectedCompany } = useCompany();
  const [templates, setTemplates] = useState<PerformanceTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<PerformanceTemplate | null>(null);

  const [formData, setFormData] = useState({
    templateCode: '',
    templateName: '',
    description: '',
    kraWeight: '50.00',
    goalsWeight: '25.00',
    competenciesWeight: '25.00',
    attendanceWeight: '0.00',
  });

  const fetchTemplates = async () => {
    if (!selectedCompany?.id) return;
    try {
      setLoading(true);
      const res = await fetch(`/api/performance/templates?companyId=${selectedCompany.id}`);
      if (res.ok) {
        const data = await res.json();
        setTemplates(Array.isArray(data) ? data : []);
      }
    } catch (err) {
      console.error('Error fetching templates:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTemplates();
  }, [selectedCompany?.id]);

  const handleOpenCreate = () => {
    const codeNum = Math.floor(10 + Math.random() * 90);
    setEditingTemplate(null);
    setFormData({
      templateCode: `TPL-${codeNum}`,
      templateName: 'Standard Executive Appraisal Template',
      description: 'Balanced scorecard dividing weights between KRAs, Goals, and Competencies',
      kraWeight: '50.00',
      goalsWeight: '25.00',
      competenciesWeight: '25.00',
      attendanceWeight: '0.00',
    });
    setIsModalOpen(true);
  };

  const handleOpenEdit = (tpl: PerformanceTemplate) => {
    setEditingTemplate(tpl);
    setFormData({
      templateCode: tpl.templateCode,
      templateName: tpl.templateName,
      description: tpl.description || '',
      kraWeight: String(tpl.kraWeight || '50.00'),
      goalsWeight: String(tpl.goalsWeight || '25.00'),
      competenciesWeight: String(tpl.competenciesWeight || '25.00'),
      attendanceWeight: String(tpl.attendanceWeight || '0.00'),
    });
    setIsModalOpen(true);
  };

  const handleDelete = async (id: string, name: string) => {
    if (!confirm(`Are you sure you want to delete appraisal template "${name}"?`)) return;
    try {
      const res = await fetch(`/api/performance/templates/${id}`, { method: 'DELETE' });
      if (res.ok) {
        await fetchTemplates();
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to delete template');
      }
    } catch (err) {
      console.error('Error deleting template:', err);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCompany?.id) return;

    const totalWeight =
      Number(formData.kraWeight) +
      Number(formData.goalsWeight) +
      Number(formData.competenciesWeight) +
      Number(formData.attendanceWeight);

    if (Math.abs(totalWeight - 100) > 0.1) {
      alert(`The section weights must sum to 100%! Current sum: ${totalWeight}%`);
      return;
    }

    try {
      const payload = {
        ...formData,
        companyId: selectedCompany.id,
        sections: [
          { sectionKey: 'KRAS', sectionTitle: 'Key Result Areas (KRAs & KPIs)', weight: formData.kraWeight, sortOrder: 1 },
          { sectionKey: 'GOALS', sectionTitle: 'OKRs & Individual Goals', weight: formData.goalsWeight, sortOrder: 2 },
          { sectionKey: 'COMPETENCIES', sectionTitle: 'Core & Behavioral Competencies', weight: formData.competenciesWeight, sortOrder: 3 },
          { sectionKey: 'ATTENDANCE', sectionTitle: 'Attendance & Punctuality Record', weight: formData.attendanceWeight, sortOrder: 4 },
        ],
      };

      const url = editingTemplate
        ? `/api/performance/templates/${editingTemplate.id}`
        : '/api/performance/templates';
      const method = editingTemplate ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        setIsModalOpen(false);
        setEditingTemplate(null);
        await fetchTemplates();
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to save template');
      }
    } catch (err) {
      console.error('Error saving template:', err);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <FileText className="w-5 h-5 text-purple-600" />
            Performance Appraisal Templates
          </h2>
          <p className="text-xs text-slate-500">
            Define and edit standard appraisal scorecards and section weight distribution models
          </p>
        </div>

        <button
          onClick={handleOpenCreate}
          className="px-3.5 py-1.5 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-2xs"
        >
          <Plus className="w-4 h-4" />
          Create Template
        </button>
      </div>

      {/* Templates List */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {loading ? (
          <div className="col-span-2 py-8 text-center text-slate-400 text-xs">
            Loading appraisal templates...
          </div>
        ) : templates.length === 0 ? (
          <div className="col-span-2 bg-white p-8 rounded-xl border border-slate-200 text-center text-slate-400 text-xs">
            <FileText className="w-8 h-8 mx-auto mb-2 text-slate-300" />
            <span>No appraisal templates found. Click &quot;Create Template&quot; to configure.</span>
          </div>
        ) : (
          templates.map((tpl) => (
            <div key={tpl.id} className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">{tpl.templateName}</h3>
                  <span className="text-[11px] font-mono text-purple-600 font-semibold">{tpl.templateCode}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                    Active
                  </span>
                  <button
                    onClick={() => handleOpenEdit(tpl)}
                    className="p-1 hover:text-purple-600 text-slate-400 rounded transition-colors"
                    title="Edit Appraisal Template"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => handleDelete(tpl.id, tpl.templateName)}
                    className="p-1 hover:text-rose-600 text-slate-400 rounded transition-colors"
                    title="Delete Appraisal Template"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {tpl.description && (
                <p className="text-xs text-slate-600">{tpl.description}</p>
              )}

              {/* Weight Distribution Visual Bar */}
              <div className="pt-2">
                <div className="flex justify-between text-[11px] font-bold text-slate-700 mb-1">
                  <span>Weight Allocation</span>
                  <span className="text-purple-700 font-mono">100% Total</span>
                </div>
                <div className="w-full bg-slate-100 rounded-full h-3 flex overflow-hidden">
                  <div
                    className="bg-purple-600 h-3"
                    style={{ width: `${tpl.kraWeight}%` }}
                    title={`KRAs: ${tpl.kraWeight}%`}
                  />
                  <div
                    className="bg-indigo-500 h-3"
                    style={{ width: `${tpl.goalsWeight}%` }}
                    title={`Goals: ${tpl.goalsWeight}%`}
                  />
                  <div
                    className="bg-teal-500 h-3"
                    style={{ width: `${tpl.competenciesWeight}%` }}
                    title={`Competencies: ${tpl.competenciesWeight}%`}
                  />
                  <div
                    className="bg-amber-500 h-3"
                    style={{ width: `${tpl.attendanceWeight}%` }}
                    title={`Attendance: ${tpl.attendanceWeight}%`}
                  />
                </div>

                <div className="grid grid-cols-2 gap-2 mt-3 text-[11px]">
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-purple-600" />
                    <span className="text-slate-600">KRAs & KPIs:</span>
                    <strong className="text-slate-900 font-mono">{tpl.kraWeight}%</strong>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-indigo-500" />
                    <span className="text-slate-600">Goals / OKRs:</span>
                    <strong className="text-slate-900 font-mono">{tpl.goalsWeight}%</strong>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-teal-500" />
                    <span className="text-slate-600">Competencies:</span>
                    <strong className="text-slate-900 font-mono">{tpl.competenciesWeight}%</strong>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                    <span className="text-slate-600">Attendance:</span>
                    <strong className="text-slate-900 font-mono">{tpl.attendanceWeight}%</strong>
                  </div>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Modal Form */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setEditingTemplate(null);
        }}
        title={editingTemplate ? `Edit Appraisal Template: ${editingTemplate.templateName}` : 'Create Appraisal Template'}
        maxWidth="md"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Code *</label>
              <input
                type="text"
                required
                value={formData.templateCode}
                onChange={(e) => setFormData({ ...formData, templateCode: e.target.value })}
                className="w-full text-xs border border-slate-200 rounded-lg p-2 font-mono"
                placeholder="TPL-01"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Name *</label>
              <input
                type="text"
                required
                value={formData.templateName}
                onChange={(e) => setFormData({ ...formData, templateName: e.target.value })}
                className="w-full text-xs border border-slate-200 rounded-lg p-2"
                placeholder="Staff Template"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Description</label>
            <textarea
              rows={2}
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              className="w-full text-xs border border-slate-200 rounded-lg p-2"
              placeholder="Template guidelines"
            />
          </div>

          {/* Section Weights */}
          <div className="p-3 bg-purple-50/50 border border-purple-100 rounded-xl space-y-2">
            <span className="text-xs font-bold text-purple-900 block">
              Section Weight Allocation (Must Sum to 100%)
            </span>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="text-[11px] text-slate-600 block mb-0.5">KRAs & KPIs (%)</label>
                <input
                  type="text"
                  value={formData.kraWeight}
                  onChange={(e) => setFormData({ ...formData, kraWeight: e.target.value })}
                  className="w-full text-xs border border-slate-200 rounded p-1.5 font-mono bg-white"
                  placeholder="50.00"
                />
              </div>
              <div>
                <label className="text-[11px] text-slate-600 block mb-0.5">Goals & OKRs (%)</label>
                <input
                  type="text"
                  value={formData.goalsWeight}
                  onChange={(e) => setFormData({ ...formData, goalsWeight: e.target.value })}
                  className="w-full text-xs border border-slate-200 rounded p-1.5 font-mono bg-white"
                  placeholder="25.00"
                />
              </div>
              <div>
                <label className="text-[11px] text-slate-600 block mb-0.5">Competencies (%)</label>
                <input
                  type="text"
                  value={formData.competenciesWeight}
                  onChange={(e) => setFormData({ ...formData, competenciesWeight: e.target.value })}
                  className="w-full text-xs border border-slate-200 rounded p-1.5 font-mono bg-white"
                  placeholder="25.00"
                />
              </div>
              <div>
                <label className="text-[11px] text-slate-600 block mb-0.5">Attendance (%)</label>
                <input
                  type="text"
                  value={formData.attendanceWeight}
                  onChange={(e) => setFormData({ ...formData, attendanceWeight: e.target.value })}
                  className="w-full text-xs border border-slate-200 rounded p-1.5 font-mono bg-white"
                  placeholder="0.00"
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => {
                setIsModalOpen(false);
                setEditingTemplate(null);
              }}
              className="px-4 py-2 border border-slate-200 text-slate-600 rounded-lg text-xs font-semibold hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-xs font-semibold"
            >
              {editingTemplate ? 'Update Template' : 'Save Template'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
