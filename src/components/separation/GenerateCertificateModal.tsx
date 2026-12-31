import React, { useState } from 'react';
import {
  X,
  Award,
  Building2,
  Calendar,
  AlertTriangle,
  Loader2,
  Printer,
  CheckCircle2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import type { SeparationCase } from '../../types/separation.ts';
import { formatDate } from '../../utils/dateUtils.ts';

interface GenerateCertificateModalProps {
  caseItem: SeparationCase | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export const GenerateCertificateModal: React.FC<GenerateCertificateModalProps> = ({
  caseItem,
  isOpen,
  onClose,
  onSuccess,
}) => {
  const { authFetch } = useAuth();

  const [certificateType, setCertificateType] = useState<'EXPERIENCE_CERTIFICATE' | 'SERVICE_CERTIFICATE' | 'RELIEVING_LETTER'>('EXPERIENCE_CERTIFICATE');
  const [issueDate, setIssueDate] = useState(new Date().toISOString().split('T')[0]);
  const [conductStatement, setConductStatement] = useState('Satisfactory, diligent and professional during their tenure.');
  const [authorizedSignatoryName, setAuthorizedSignatoryName] = useState('Head of Human Resources');
  const [authorizedSignatoryDesignation, setAuthorizedSignatoryDesignation] = useState('Senior Vice President — HR');
  const [showPreview, setShowPreview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen || !caseItem) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      setError(null);
      const res = await authFetch('/api/separation/certificates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          caseId: caseItem.id,
          employeeId: caseItem.employeeId,
          companyId: caseItem.companyId,
          certificateType,
          issueDate,
          verifiedJoiningDate: caseItem.initiationDate, // will be verified by server or employee master
          verifiedLastWorkingDate: caseItem.approvedLastWorkingDate || caseItem.proposedLastWorkingDate || issueDate,
          designationHeld: caseItem.designationName || 'Officer',
          departmentName: caseItem.departmentName || 'Operations',
          conductStatement,
          signatoryName: authorizedSignatoryName,
          signatoryTitle: authorizedSignatoryDesignation,
          authorizedSignatoryName,
          authorizedSignatoryDesignation,
        }),
      });

      if (!res.ok) {
        const errJson = await res.json();
        throw new Error(errJson.error || 'Failed to issue certificate');
      }

      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to issue certificate');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-2xl w-full overflow-hidden my-6 animate-in fade-in zoom-in-95 duration-150 flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-amber-50">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-amber-100 text-amber-800 rounded-xl">
              <Award className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-semibold text-slate-800 text-base">
                Issue Service / Experience Certificate
              </h3>
              <p className="text-xs text-slate-500">
                Official institutional verification document with conduct appraisal
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-4 text-xs flex-1">
          {error && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-xl flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-slate-700 font-semibold mb-1">Certificate Format</label>
              <select
                value={certificateType}
                onChange={(e) => setCertificateType(e.target.value as any)}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white"
              >
                <option value="EXPERIENCE_CERTIFICATE">Official Experience Certificate</option>
                <option value="SERVICE_CERTIFICATE">Formal Service Certificate</option>
                <option value="RELIEVING_LETTER">Relieving & Clearance Letter</option>
              </select>
            </div>
            <div>
              <label className="block text-slate-700 font-semibold mb-1">Issue Date</label>
              <input
                type="date"
                value={issueDate}
                onChange={(e) => setIssueDate(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl"
              />
            </div>
          </div>

          {/* Verification Details Box */}
          <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
            <h4 className="text-[11px] font-bold text-slate-800 uppercase tracking-wider">
              Verified Employment Profile
            </h4>
            <div className="grid grid-cols-2 gap-2 text-slate-700">
              <div>
                <span className="text-slate-400 block text-[10px]">Employee Name:</span>
                <span className="font-semibold">{caseItem.employeeName} ({caseItem.employeeCode})</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px]">Designation & Dept:</span>
                <span className="font-semibold">{caseItem.designationName} • {caseItem.departmentName}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px]">Company / Entity:</span>
                <span className="font-semibold">{caseItem.companyName || 'Corporate Master'}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px]">Effective Last Working Date:</span>
                <span className="font-semibold">{formatDate(caseItem.approvedLastWorkingDate || caseItem.proposedLastWorkingDate || issueDate)}</span>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-slate-700 font-semibold mb-1">
              Official Conduct & Performance Statement
            </label>
            <textarea
              rows={2}
              value={conductStatement}
              onChange={(e) => setConductStatement(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-slate-700 font-semibold mb-1">Signatory Name</label>
              <input
                type="text"
                value={authorizedSignatoryName}
                onChange={(e) => setAuthorizedSignatoryName(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-slate-700 font-semibold mb-1">Signatory Title</label>
              <input
                type="text"
                value={authorizedSignatoryDesignation}
                onChange={(e) => setAuthorizedSignatoryDesignation(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl"
              />
            </div>
          </div>

          {/* Letterhead Preview */}
          <div className="p-4 bg-white border border-slate-200 rounded-xl text-center space-y-2 text-xs shadow-xs">
            <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400 block">
              Official Document Preview
            </span>
            <h4 className="font-bold text-slate-900 text-sm">
              TO WHOM IT MAY CONCERN
            </h4>
            <p className="text-slate-600 leading-relaxed text-justify max-w-lg mx-auto">
              This is to certify that <strong>{caseItem.employeeName}</strong> was employed with {caseItem.companyName || 'the Organization'} as <strong>{caseItem.designationName}</strong> in the <strong>{caseItem.departmentName}</strong> department. During their tenure, we found them to be {conductStatement.toLowerCase()}
            </p>
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-xl"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-xl shadow-xs flex items-center gap-2 cursor-pointer"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Printer className="w-4 h-4" />}
              <span>Issue & Register Certificate</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
