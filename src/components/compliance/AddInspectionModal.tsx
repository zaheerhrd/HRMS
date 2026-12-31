import React, { useState, useEffect } from 'react';
import { X, ShieldAlert, Send } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { ComplianceEstablishment } from '../../types/compliance';

interface AddInspectionModalProps {
  establishments: ComplianceEstablishment[];
  onClose: () => void;
  onInspectionAdded: () => void;
}

export const AddInspectionModal: React.FC<AddInspectionModalProps> = ({
  establishments,
  onClose,
  onInspectionAdded,
}) => {
  const { authFetch } = useAuth();
  const [establishmentId, setEstablishmentId] = useState(establishments[0]?.id || '');

  useEffect(() => {
    if (!establishmentId && establishments.length > 0) {
      setEstablishmentId(establishments[0].id);
    }
  }, [establishments, establishmentId]);
  const [authorityName, setAuthorityName] = useState('Directorate General of Labour Welfare (Punjab)');
  const [inspectorName, setInspectorName] = useState('');
  const [inspectorDesignation, setInspectorDesignation] = useState('Inspector of Factories');
  const [inspectionDate, setInspectionDate] = useState(new Date().toISOString().split('T')[0]);
  const [inspectionType, setInspectionType] = useState('STATUTORY_ANNUAL');
  const [areasInspected, setAreasInspected] = useState('Form G Overtime, Form H Leave Books, Emergency Exits, Fire Extinguishers, First Aid Boxes');
  const [overallOutcome, setOverallOutcome] = useState('SATISFACTORY');
  const [observationsSummary, setObservationsSummary] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      const res = await authFetch('/api/compliance/labour-inspections', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          establishmentId,
          authorityName,
          inspectorName,
          inspectorDesignation,
          inspectionDate,
          inspectionType,
          areasInspected,
          overallOutcome,
          observationsSummary,
          status: 'COMPLETED',
        }),
      });
      if (res.ok) {
        onInspectionAdded();
        onClose();
      } else {
        alert('Failed to save inspection record.');
      }
    } catch (err) {
      console.error(err);
      alert('Error recording inspection.');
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
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-white">Record Labour & Factory Inspection</h3>
            <p className="text-xs text-slate-400">Document inspection by Factory Inspector, Social Security or EOBI</p>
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
              <label className="block text-xs font-medium text-slate-300 mb-1">Inspecting Authority *</label>
              <input
                type="text"
                value={authorityName}
                onChange={(e) => setAuthorityName(e.target.value)}
                required
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-hidden focus:border-amber-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Inspector Name *</label>
              <input
                type="text"
                placeholder="e.g. Inspector Tariq"
                value={inspectorName}
                onChange={(e) => setInspectorName(e.target.value)}
                required
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-hidden focus:border-amber-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Designation</label>
              <input
                type="text"
                value={inspectorDesignation}
                onChange={(e) => setInspectorDesignation(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-hidden focus:border-amber-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Inspection Date *</label>
              <input
                type="date"
                value={inspectionDate}
                onChange={(e) => setInspectionDate(e.target.value)}
                required
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white [color-scheme:dark] focus:outline-hidden focus:border-amber-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Inspection Type</label>
              <select
                value={inspectionType}
                onChange={(e) => setInspectionType(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white [color-scheme:dark] focus:outline-hidden focus:border-amber-500"
              >
                <option value="STATUTORY_ANNUAL" className="bg-slate-900 text-slate-100">Statutory Annual Factory Inspection</option>
                <option value="ROUTINE_VISIT" className="bg-slate-900 text-slate-100">Routine Surprise Visit</option>
                <option value="SPECIAL_AUDIT" className="bg-slate-900 text-slate-100">Special Target Audit (PESSI/EOBI)</option>
                <option value="COMPLAINT_INVESTIGATION" className="bg-slate-900 text-slate-100">Complaint Investigation Visit</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Overall Inspection Outcome</label>
              <select
                value={overallOutcome}
                onChange={(e) => setOverallOutcome(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white [color-scheme:dark] focus:outline-hidden focus:border-amber-500"
              >
                <option value="SATISFACTORY" className="bg-slate-900 text-slate-100">Satisfactory (No Violations Found)</option>
                <option value="SATISFACTORY_WITH_CONDITIONS" className="bg-slate-900 text-slate-100">Satisfactory with Minor Conditions</option>
                <option value="NOTICE_ISSUED" className="bg-slate-900 text-slate-100">Show Cause Notice Issued on Spot</option>
                <option value="UNSATISFACTORY" className="bg-slate-900 text-slate-100">Unsatisfactory (Immediate Rectification)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Areas / Registers Inspected</label>
            <input
              type="text"
              value={areasInspected}
              onChange={(e) => setAreasInspected(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-hidden focus:border-amber-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Inspector Findings & Remarks</label>
            <textarea
              rows={3}
              value={observationsSummary}
              onChange={(e) => setObservationsSummary(e.target.value)}
              placeholder="Record the official remarks or instructions left in the factory inspection book..."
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
              <span>{isSubmitting ? 'Recording Inspection...' : 'Save Inspection'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
