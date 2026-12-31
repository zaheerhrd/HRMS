import React, { useState, useEffect } from 'react';
import { X, AlertTriangle, Send } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { ComplianceEstablishment } from '../../types/compliance';

interface AddGovernmentNoticeModalProps {
  establishments: ComplianceEstablishment[];
  onClose: () => void;
  onNoticeAdded: () => void;
}

export const AddGovernmentNoticeModal: React.FC<AddGovernmentNoticeModalProps> = ({
  establishments,
  onClose,
  onNoticeAdded,
}) => {
  const { authFetch } = useAuth();
  const [establishmentId, setEstablishmentId] = useState(establishments[0]?.id || '');

  useEffect(() => {
    if (!establishmentId && establishments.length > 0) {
      setEstablishmentId(establishments[0].id);
    }
  }, [establishments, establishmentId]);
  const [issuingAuthority, setIssuingAuthority] = useState('Directorate General of Labour Welfare (Punjab)');
  const [noticeNumber, setNoticeNumber] = useState('');
  const [noticeDate, setNoticeDate] = useState(new Date().toISOString().split('T')[0]);
  const [receivedDate, setReceivedDate] = useState(new Date().toISOString().split('T')[0]);
  const [subject, setSubject] = useState('');
  const [lawActName, setLawActName] = useState('Factories Act 1934');
  const [responseDueDate, setResponseDueDate] = useState('');
  const [priority, setPriority] = useState<'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'>('MEDIUM');
  const [allegationSummary, setAllegationSummary] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      const res = await authFetch('/api/compliance/notices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          establishmentId,
          issuingAuthority,
          noticeNumber,
          noticeDate,
          receivedDate,
          subject,
          lawActName,
          responseDueDate,
          priority,
          allegationSummary,
          status: 'RECEIVED',
        }),
      });
      if (res.ok) {
        onNoticeAdded();
        onClose();
      } else {
        alert('Failed to save government notice. Please verify details.');
      }
    } catch (err) {
      console.error(err);
      alert('Error submitting notice.');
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
          <div className="p-2 rounded-lg bg-amber-500/10 text-amber-400">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-white">Record Government / Statutory Notice</h3>
            <p className="text-xs text-slate-400">Document official notice from Labour Department, EOBI, PESSI or Courts</p>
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
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white [color-scheme:dark] focus:outline-hidden focus:border-amber-500"
              >
                {establishments.map((est) => (
                  <option key={est.id} value={est.id} className="bg-slate-900 text-slate-100">
                    {est.establishmentName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Issuing Authority *</label>
              <input
                type="text"
                value={issuingAuthority}
                onChange={(e) => setIssuingAuthority(e.target.value)}
                required
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-hidden focus:border-amber-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Notice / Letter No *</label>
              <input
                type="text"
                placeholder="e.g. DLO/LHR/8492"
                value={noticeNumber}
                onChange={(e) => setNoticeNumber(e.target.value)}
                required
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-hidden focus:border-amber-500 font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Notice Date *</label>
              <input
                type="date"
                value={noticeDate}
                onChange={(e) => setNoticeDate(e.target.value)}
                required
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white [color-scheme:dark] focus:outline-hidden focus:border-amber-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Response Due Date</label>
              <input
                type="date"
                value={responseDueDate}
                onChange={(e) => setResponseDueDate(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white [color-scheme:dark] focus:outline-hidden focus:border-amber-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Subject / Heading *</label>
              <input
                type="text"
                placeholder="e.g. Verification of Form G Overtime Register"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                required
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-hidden focus:border-amber-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Priority Level</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as any)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white [color-scheme:dark] focus:outline-hidden focus:border-amber-500"
              >
                <option value="LOW" className="bg-slate-900 text-slate-100">Low</option>
                <option value="MEDIUM" className="bg-slate-900 text-slate-100">Medium</option>
                <option value="HIGH" className="bg-slate-900 text-slate-100">High</option>
                <option value="CRITICAL" className="bg-slate-900 text-slate-100">Critical (Immediate Action Required)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Summary of Notice / Allegations *</label>
            <textarea
              rows={3}
              value={allegationSummary}
              onChange={(e) => setAllegationSummary(e.target.value)}
              required
              placeholder="Provide a concise summary of the government notice requirements..."
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-hidden focus:border-amber-500"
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
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white text-xs font-semibold transition-colors"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{isSubmitting ? 'Recording Notice...' : 'Save Notice'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
