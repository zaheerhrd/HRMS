import React, { useState, useEffect } from 'react';
import { X, Scale, Send } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { ComplianceEstablishment } from '../../types/compliance';

interface AddLegalCaseModalProps {
  establishments: ComplianceEstablishment[];
  onClose: () => void;
  onCaseAdded: () => void;
}

export const AddLegalCaseModal: React.FC<AddLegalCaseModalProps> = ({
  establishments,
  onClose,
  onCaseAdded,
}) => {
  const { authFetch } = useAuth();
  const [establishmentId, setEstablishmentId] = useState(establishments[0]?.id || '');

  useEffect(() => {
    if (!establishmentId && establishments.length > 0) {
      setEstablishmentId(establishments[0].id);
    }
  }, [establishments, establishmentId]);
  const [caseTitle, setCaseTitle] = useState('');
  const [courtForum, setCourtForum] = useState('PUNJAB_LABOUR_COURT');
  const [courtName, setCourtName] = useState('Punjab Labour Court No. II (Lahore)');
  const [caseNumber, setCaseNumber] = useState('');
  const [filingDate, setFilingDate] = useState(new Date().toISOString().split('T')[0]);
  const [plaintiffPetitioner, setPlaintiffPetitioner] = useState('');
  const [legalCounsel, setLegalCounsel] = useState('');
  const [disputeSubject, setDisputeSubject] = useState('TERMINATION_GRIEVANCE');
  const [reliefClaimed, setReliefClaimed] = useState('');
  const [financialExposurePkr, setFinancialExposurePkr] = useState('');
  const [caseSummary, setCaseSummary] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      const res = await authFetch('/api/compliance/legal-cases', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          establishmentId,
          caseTitle,
          courtForum,
          courtName,
          caseNumber,
          filingDate,
          plaintiffPetitioner,
          legalCounsel,
          disputeSubject,
          reliefClaimed,
          financialExposurePkr: financialExposurePkr ? parseFloat(financialExposurePkr) : null,
          caseSummary,
          status: 'PENDING',
        }),
      });
      if (res.ok) {
        onCaseAdded();
        onClose();
      } else {
        alert('Failed to save legal case record.');
      }
    } catch (err) {
      console.error(err);
      alert('Error creating legal case.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-xs">
      <div className="bg-slate-900 border border-slate-800 rounded-xl max-w-xl w-full p-6 shadow-2xl relative">
        <button
          onClick={onClose}
          className="absolute right-4 top-4 text-slate-400 hover:text-white transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2 mb-4">
          <div className="p-2 rounded-lg bg-red-500/10 text-red-400">
            <Scale className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-white">Record Labour Court / Legal Dispute</h3>
            <p className="text-xs text-slate-400">Track proceedings in Labour Court, NIRC, Appellate Tribunal or High Court</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Establishment / Plant *</label>
              <select
                value={establishmentId}
                onChange={(e) => setEstablishmentId(e.target.value)}
                required
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white [color-scheme:dark] focus:outline-hidden focus:border-red-500"
              >
                {establishments.map((est) => (
                  <option key={est.id} value={est.id} className="bg-slate-900 text-slate-100">
                    {est.establishmentName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Court / Legal Forum *</label>
              <select
                value={courtForum}
                onChange={(e) => setCourtForum(e.target.value)}
                required
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white [color-scheme:dark] focus:outline-hidden focus:border-red-500"
              >
                <option value="PUNJAB_LABOUR_COURT" className="bg-slate-900 text-slate-100">Punjab Labour Court</option>
                <option value="KP_LABOUR_COURT" className="bg-slate-900 text-slate-100">KP Labour Court</option>
                <option value="NIRC" className="bg-slate-900 text-slate-100">National Industrial Relations Commission (NIRC)</option>
                <option value="LABOUR_APPELLATE_TRIBUNAL" className="bg-slate-900 text-slate-100">Labour Appellate Tribunal</option>
                <option value="HIGH_COURT" className="bg-slate-900 text-slate-100">High Court (Constitutional Petition)</option>
                <option value="CIVIL_COURT" className="bg-slate-900 text-slate-100">Civil Court</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Case Number *</label>
              <input
                type="text"
                placeholder="e.g. LC-2026/041"
                value={caseNumber}
                onChange={(e) => setCaseNumber(e.target.value)}
                required
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-hidden focus:border-red-500 font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Case Title *</label>
              <input
                type="text"
                placeholder="e.g. Aslam Khan vs Continental Plastics"
                value={caseTitle}
                onChange={(e) => setCaseTitle(e.target.value)}
                required
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-hidden focus:border-red-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Filing Date *</label>
              <input
                type="date"
                value={filingDate}
                onChange={(e) => setFilingDate(e.target.value)}
                required
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white [color-scheme:dark] focus:outline-hidden focus:border-red-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Petitioner / Plaintiff *</label>
              <input
                type="text"
                placeholder="e.g. Ex-Employee Name"
                value={plaintiffPetitioner}
                onChange={(e) => setPlaintiffPetitioner(e.target.value)}
                required
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-hidden focus:border-red-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Company Legal Counsel</label>
              <input
                type="text"
                placeholder="e.g. Advocate Malik & Associates"
                value={legalCounsel}
                onChange={(e) => setLegalCounsel(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-hidden focus:border-red-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Subject Matter</label>
              <select
                value={disputeSubject}
                onChange={(e) => setDisputeSubject(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white [color-scheme:dark] focus:outline-hidden focus:border-red-500"
              >
                <option value="TERMINATION_GRIEVANCE" className="bg-slate-900 text-slate-100">Grievance under Section 33 (IRA) / SO 12</option>
                <option value="WAGES_OVERTIME_CLAIM" className="bg-slate-900 text-slate-100">Payment of Wages / Overtime Claim</option>
                <option value="EOBI_PENSION_DISPUTE" className="bg-slate-900 text-slate-100">EOBI Registration / Pension Dispute</option>
                <option value="PESSI_BENEFIT_DISPUTE" className="bg-slate-900 text-slate-100">Social Security Benefit / Contribution Dispute</option>
                <option value="INDUSTRIAL_DISPUTE" className="bg-slate-900 text-slate-100">CBA / Industrial Relations Matter</option>
                <option value="OTHER" className="bg-slate-900 text-slate-100">Other Statutory Labour Matter</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Financial Exposure (PKR)</label>
              <input
                type="number"
                placeholder="Estimated liability in PKR"
                value={financialExposurePkr}
                onChange={(e) => setFinancialExposurePkr(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-hidden focus:border-red-500 font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Case Summary & Legal Merits</label>
            <textarea
              rows={3}
              value={caseSummary}
              onChange={(e) => setCaseSummary(e.target.value)}
              placeholder="Outline the petitioner's claim and company's legal defense..."
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-hidden focus:border-red-500"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs text-slate-400 hover:text-white transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white text-xs font-semibold transition-colors"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{isSubmitting ? 'Recording Case...' : 'Save Legal Case'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
