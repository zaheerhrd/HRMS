import React, { useState, useEffect } from 'react';
import { DocumentTemplate } from '../../types/hrms.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { DataTable, Column } from '../common/DataTable.tsx';
import { Modal } from '../common/Modal.tsx';
import { FileText, Copy, Check } from 'lucide-react';

export const TemplateMaster: React.FC = () => {
  const { authFetch } = useAuth();
  const { companies, selectedCompanyId } = useCompany();

  const [templates, setTemplates] = useState<DocumentTemplate[]>([]);
  const [loading, setLoading] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'create' | 'edit' | 'view'>('create');
  const [selectedRecord, setSelectedRecord] = useState<DocumentTemplate | null>(null);

  const [formData, setFormData] = useState({
    companyId: selectedCompanyId || (companies[0]?.id ?? ''),
    templateCode: '',
    templateName: '',
    documentType: 'Offer Letter',
    templateContent: '',
    version: '1.0',
    status: 'ACTIVE' as DocumentTemplate['status'],
    effectiveFrom: new Date().toISOString().split('T')[0],
    effectiveTo: '',
  });

  const [copiedToken, setCopiedToken] = useState<string | null>(null);
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fetchTemplates = async () => {
    try {
      setLoading(true);
      const url = selectedCompanyId
        ? `/api/document-templates?companyId=${selectedCompanyId}`
        : '/api/document-templates';
      const res = await authFetch(url);
      if (res.ok) setTemplates(await res.json());
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTemplates();
    if (selectedCompanyId) {
      setFormData((prev) => ({ ...prev, companyId: selectedCompanyId }));
    }
  }, [selectedCompanyId]);

  const resetForm = () => {
    setFormData({
      companyId: selectedCompanyId || (companies[0]?.id ?? ''),
      templateCode: '',
      templateName: '',
      documentType: 'Offer Letter',
      templateContent: `<div style="font-family: Arial, sans-serif; line-height: 1.6; padding: 20px;">
  <h2>LETTER OF APPOINTMENT</h2>
  <p>Date: {{effective_date}}</p>
  <p>To,<br><strong>{{employee_name}}</strong><br>Employee Code: {{employee_id}}</p>
  <p>Dear {{employee_name}},</p>
  <p>We are pleased to appoint you as <strong>{{designation}}</strong> in the <strong>{{department}}</strong> department at <strong>{{company_name}}</strong>, commencing on <strong>{{joining_date}}</strong>.</p>
  <p>Your gross monthly compensation will be PKR <strong>{{salary}}</strong>.</p>
  <p>Sincerely,<br>Head of Human Resources<br>{{company_name}}</p>
</div>`,
      version: '1.0',
      status: 'ACTIVE',
      effectiveFrom: new Date().toISOString().split('T')[0],
      effectiveTo: '',
    });
    setFormError('');
  };

  const handleAddNew = () => {
    resetForm();
    setSelectedRecord(null);
    setModalMode('create');
    setIsModalOpen(true);
  };

  const handleEdit = (t: DocumentTemplate) => {
    resetForm();
    setSelectedRecord(t);
    setFormData({
      companyId: t.companyId,
      templateCode: t.templateCode,
      templateName: t.templateName,
      documentType: t.documentType,
      templateContent: t.templateContent,
      version: t.version,
      status: t.status,
      effectiveFrom: t.effectiveFrom ? t.effectiveFrom.split('T')[0] : '',
      effectiveTo: t.effectiveTo ? t.effectiveTo.split('T')[0] : '',
    });
    setModalMode('edit');
    setIsModalOpen(true);
  };

  const handleView = (t: DocumentTemplate) => {
    handleEdit(t);
    setModalMode('view');
  };

  const copyToken = (tok: string) => {
    navigator.clipboard.writeText(tok);
    setCopiedToken(tok);
    setTimeout(() => setCopiedToken(null), 2000);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!formData.companyId || !formData.templateCode.trim() || !formData.templateName.trim() || !formData.templateContent.trim()) {
      setFormError('Please fill in Company, Code, Name, and Template Content.');
      return;
    }

    try {
      setSubmitting(true);
      let res;
      if (modalMode === 'create') {
        res = await authFetch('/api/document-templates', {
          method: 'POST',
          body: JSON.stringify(formData),
        });
      } else if (modalMode === 'edit' && selectedRecord) {
        res = await authFetch(`/api/document-templates/${selectedRecord.id}`, {
          method: 'PUT',
          body: JSON.stringify(formData),
        });
      }

      if (res && res.ok) {
        await fetchTemplates();
        setIsModalOpen(false);
      } else if (res) {
        const err = await res.json();
        setFormError(err.error || 'Operation failed');
      }
    } catch (err: any) {
      setFormError(err.message || 'An unexpected error occurred');
    } finally {
      setSubmitting(false);
    }
  };

  const tokens = [
    '{{employee_name}}',
    '{{employee_id}}',
    '{{cnic}}',
    '{{designation}}',
    '{{department}}',
    '{{joining_date}}',
    '{{effective_date}}',
    '{{reference_no}}',
    '{{company_name}}',
    '{{salary}}',
    '{{probation_months}}',
    '{{increment_amount}}',
    '{{new_salary}}',
    '{{rating}}',
    '{{new_designation}}',
    '{{new_department}}',
    '{{misconduct_type}}',
    '{{incident_summary}}',
    '{{reporting_manager}}',
  ];

  const columns: Column<DocumentTemplate>[] = [
    {
      key: 'templateCode',
      header: 'Code / Ver',
      render: (t) => (
        <div className="font-mono text-xs">
          <span className="font-semibold text-slate-900">{t.templateCode}</span>
          <span className="ml-1 text-slate-500 font-bold">v{t.version}</span>
        </div>
      ),
      width: '130px',
    },
    {
      key: 'templateName',
      header: 'Template Name',
      render: (t) => (
        <div>
          <div className="font-semibold text-slate-900">{t.templateName}</div>
          <div className="text-xs text-slate-500">{t.companyName}</div>
        </div>
      ),
    },
    {
      key: 'documentType',
      header: 'Document Type',
      render: (t) => (
        <span className="inline-flex px-2 py-0.5 rounded text-xs font-medium bg-indigo-50 text-indigo-700">
          {t.documentType}
        </span>
      ),
      width: '150px',
    },
    {
      key: 'status',
      header: 'Status',
      width: '110px',
    },
  ];

  return (
    <div className="space-y-6">
      <DataTable
        title="HR Document Templates & Letter Generation"
        subtitle="Manage dynamic templates for Offer Letters, Appointment Letters, Experience Certificates, and Confirmation Notices with token placeholders."
        data={templates}
        columns={columns}
        onAddNew={handleAddNew}
        addNewLabel="Add Template"
        onView={handleView}
        onEdit={handleEdit}
        loading={loading}
        onRefresh={fetchTemplates}
        searchPlaceholder="Search templates..."
      />

      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={
          modalMode === 'create'
            ? 'Create Document Template'
            : modalMode === 'edit'
            ? `Edit Template: ${selectedRecord?.templateName}`
            : `Template Preview: ${selectedRecord?.templateName}`
        }
        subtitle="Insert token variables into HTML/text templates for automated employee letter generation."
        maxWidth="3xl"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg text-xs font-medium">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Company <span className="text-rose-500">*</span>
              </label>
              <select
                disabled={modalMode !== 'create'}
                value={formData.companyId}
                onChange={(e) => setFormData({ ...formData, companyId: e.target.value })}
                className="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100"
                required
              >
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.companyName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Template Code <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                disabled={modalMode !== 'create'}
                value={formData.templateCode}
                onChange={(e) => setFormData({ ...formData, templateCode: e.target.value.toUpperCase() })}
                placeholder="e.g. TMP-OFFER-01"
                className="w-full text-sm uppercase font-mono px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Document Type</label>
              <select
                disabled={modalMode === 'view'}
                value={formData.documentType}
                onChange={(e) => setFormData({ ...formData, documentType: e.target.value })}
                className="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100"
              >
                <option value="Offer Letter">Offer Letter</option>
                <option value="Appointment Letter">Appointment Letter</option>
                <option value="Confirmation Letter">Confirmation Letter</option>
                <option value="Increment / Promotion Letter">Increment / Promotion Letter</option>
                <option value="Warning Letter">Warning Letter</option>
                <option value="Experience Certificate">Experience Certificate</option>
                <option value="Relieving Letter">Relieving Letter</option>
              </select>
            </div>

            <div className="md:col-span-3">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Template Title <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                disabled={modalMode === 'view'}
                value={formData.templateName}
                onChange={(e) => setFormData({ ...formData, templateName: e.target.value })}
                placeholder="e.g. Standard Executive Employment Contract"
                className="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100"
                required
              />
            </div>

            {/* Token Helper Bar */}
            <div className="md:col-span-3 p-3 bg-slate-50 border border-slate-200 rounded-lg">
              <span className="text-xs font-semibold text-slate-700 block mb-2">
                Click to copy placeholder tokens:
              </span>
              <div className="flex flex-wrap gap-1.5">
                {tokens.map((tok) => (
                  <button
                    key={tok}
                    type="button"
                    onClick={() => copyToken(tok)}
                    className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-mono bg-white border border-slate-300 rounded text-slate-700 hover:border-indigo-500 hover:text-indigo-600 transition-colors shadow-2xs"
                  >
                    {copiedToken === tok ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3 text-slate-400" />}
                    {tok}
                  </button>
                ))}
              </div>
            </div>

            <div className="md:col-span-3">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Template Body Content (HTML or Markdown) <span className="text-rose-500">*</span>
              </label>
              <textarea
                rows={8}
                disabled={modalMode === 'view'}
                value={formData.templateContent}
                onChange={(e) => setFormData({ ...formData, templateContent: e.target.value })}
                className="w-full text-xs font-mono p-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100"
                required
              />
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
            >
              {modalMode === 'view' ? 'Close' : 'Cancel'}
            </button>
            {modalMode !== 'view' && (
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 transition-colors shadow-xs disabled:opacity-50"
              >
                {submitting ? 'Saving...' : modalMode === 'create' ? 'Create Template' : 'Save Changes'}
              </button>
            )}
          </div>
        </form>
      </Modal>
    </div>
  );
};
