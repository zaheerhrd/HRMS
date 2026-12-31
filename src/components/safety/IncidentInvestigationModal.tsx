import React, { useState } from 'react';
import {
  X,
  FileSearch,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  Sparkles,
} from 'lucide-react';
import { WorkplaceIncident, InvestigationMethodology } from '../../types/safety';

interface IncidentInvestigationModalProps {
  incident: WorkplaceIncident | null;
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: any) => Promise<void>;
}

export const IncidentInvestigationModal: React.FC<IncidentInvestigationModalProps> = ({
  incident,
  isOpen,
  onClose,
  onSubmit,
}) => {
  const existingInv = incident?.investigation;

  const [leadInvestigatorName, setLeadInvestigatorName] = useState(
    existingInv?.leadInvestigatorName || 'Engr. Imran Farooq (Head of EHS)'
  );
  const [investigationTeamMembers, setInvestigationTeamMembers] = useState(
    existingInv?.investigationTeamMembers || 'Imran Farooq (EHS), Shift In-charge, Maintenance Lead'
  );
  const [methodology, setMethodology] = useState<InvestigationMethodology>(
    existingInv?.investigationMethodology || 'FIVE_WHYS'
  );
  const [immediateCauses, setImmediateCauses] = useState(
    existingInv?.immediateCauses || ''
  );
  const [rootCauses, setRootCauses] = useState(
    existingInv?.rootCauses || ''
  );
  const [contributingFactors, setContributingFactors] = useState(
    existingInv?.contributingFactors || ''
  );
  const [investigationFindings, setInvestigationFindings] = useState(
    existingInv?.investigationFindings || ''
  );
  const [investigationRecommendations, setInvestigationRecommendations] = useState(
    existingInv?.investigationRecommendations || ''
  );
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  if (!isOpen || !incident) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setSubmitting(true);
    try {
      await onSubmit({
        incidentId: incident.id,
        leadInvestigatorName,
        investigationTeamMembers,
        investigationMethodology: methodology,
        immediateCauses,
        rootCauses,
        contributingFactors,
        investigationFindings,
        investigationRecommendations,
        startDate: new Date().toISOString().split('T')[0],
        status: 'APPROVED',
      });
      onClose();
    } catch (err: any) {
      console.error(err);
      setSubmitError(err?.message || 'Unable to save investigation report.');
    } finally {
      setSubmitting(false);
    }
  };

  const insertFiveWhysTemplate = () => {
    setRootCauses((prev) =>
      prev
        ? prev
        : `1. Why did the event occur? [Worker arm contacted hot nozzle]\n2. Why was the arm exposed? [Nozzle purge area was reached into before cycle ended]\n3. Why was operator clearing early? [Molten plastic drool was accumulating]\n4. Why was plastic drool accumulating? [Heating band temperature was fluctuating]\n5. Why was temperature fluctuating? (Root Cause): [Thermocouple sensor wire had loosened and needed calibration]`
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm overflow-y-auto">
      <div className="relative w-full max-w-3xl rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden my-8">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/80 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="rounded-lg bg-purple-100 p-2 text-purple-700">
              <FileSearch className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                {existingInv ? 'Root Cause Investigation Report' : 'New Incident Investigation (RCA)'}
              </h3>
              <p className="text-xs text-slate-500 font-mono">
                {incident.incidentReference} • {incident.title}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close investigation modal"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {submitError && (
          <div
            role="alert"
            className="mx-6 mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800"
          >
            {submitError}
          </div>
        )}

        {/* Modal Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[70vh] overflow-y-auto">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Lead Investigator Name
              </label>
              <input
                type="text"
                required
                value={leadInvestigatorName}
                onChange={(e) => setLeadInvestigatorName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-purple-500 focus:outline-none focus:ring-1 focus:ring-purple-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Investigation Methodology
              </label>
              <select
                value={methodology}
                onChange={(e) => setMethodology(e.target.value as InvestigationMethodology)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-purple-500 focus:outline-none focus:ring-1 focus:ring-purple-500"
              >
                <option value="FIVE_WHYS">Five Whys (5-Whys Root Cause)</option>
                <option value="FISHBONE_ISHIKAWA">Fishbone Diagram (Ishikawa 6M)</option>
                <option value="ROOT_CAUSE_ANALYSIS">Standard Root Cause Analysis (RCA)</option>
                <option value="FAULT_TREE">Fault Tree Analysis</option>
                <option value="BOWTIE">Bow-Tie Risk Methodology</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Investigation Team Members
            </label>
            <input
              type="text"
              value={investigationTeamMembers}
              onChange={(e) => setInvestigationTeamMembers(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-purple-500 focus:outline-none focus:ring-1 focus:ring-purple-500"
              placeholder="Names and roles of cross-functional inquiry panel"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Immediate Causes (Direct triggers observed on the spot)
            </label>
            <textarea
              required
              rows={2}
              value={immediateCauses}
              onChange={(e) => setImmediateCauses(e.target.value)}
              className="w-full rounded-lg border border-slate-300 p-2.5 text-xs focus:border-purple-500 focus:outline-none focus:ring-1 focus:ring-purple-500"
              placeholder="e.g. Reaching into moulding nozzle area without Kevlar sleeves..."
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-semibold text-slate-700">
                Root Causes (Underlying technical, process, or management root factors)
              </label>
              {methodology === 'FIVE_WHYS' && (
                <button
                  type="button"
                  onClick={insertFiveWhysTemplate}
                  className="text-[11px] text-purple-600 font-semibold hover:text-purple-800 flex items-center gap-1"
                >
                  <Sparkles className="h-3 w-3" />
                  Insert 5-Whys Template
                </button>
              )}
            </div>
            <textarea
              required
              rows={4}
              value={rootCauses}
              onChange={(e) => setRootCauses(e.target.value)}
              className="w-full rounded-lg border border-slate-300 p-2.5 text-xs font-mono focus:border-purple-500 focus:outline-none focus:ring-1 focus:ring-purple-500"
              placeholder="Detailed Five-Whys breakdown or systemic root cause analysis..."
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Contributing Factors (Environmental, machine condition, fatigue, training gap)
            </label>
            <textarea
              rows={2}
              value={contributingFactors}
              onChange={(e) => setContributingFactors(e.target.value)}
              className="w-full rounded-lg border border-slate-300 p-2.5 text-xs focus:border-purple-500 focus:outline-none focus:ring-1 focus:ring-purple-500"
              placeholder="High ambient temperature, production rush, lack of dedicated machine tool crib..."
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Investigation Findings & Detailed Observations
            </label>
            <textarea
              required
              rows={3}
              value={investigationFindings}
              onChange={(e) => setInvestigationFindings(e.target.value)}
              className="w-full rounded-lg border border-slate-300 p-2.5 text-xs focus:border-purple-500 focus:outline-none focus:ring-1 focus:ring-purple-500"
              placeholder="Physical inspections conducted, witness statements gathered..."
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Preventive Recommendations & Corrective Actions
            </label>
            <textarea
              required
              rows={3}
              value={investigationRecommendations}
              onChange={(e) => setInvestigationRecommendations(e.target.value)}
              className="w-full rounded-lg border border-slate-300 p-2.5 text-xs focus:border-purple-500 focus:outline-none focus:ring-1 focus:ring-purple-500"
              placeholder="Key physical engineering modifications, procedure rewrites, or refresher trainings..."
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-purple-600 px-5 py-2 text-xs font-semibold text-white shadow hover:bg-purple-700 transition disabled:opacity-50"
            >
              {submitting ? 'Saving Investigation...' : existingInv ? 'Update Investigation' : 'Submit Investigation Report'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
