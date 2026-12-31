import React, { useState } from 'react';
import {
  X,
  AlertTriangle,
  Flame,
  HeartPulse,
  Wrench,
  User,
  MapPin,
  Calendar,
} from 'lucide-react';
import { IncidentCategory, IncidentSeverity } from '../../types/safety';

interface AddIncidentModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: any) => Promise<void>;
  companyId: string;
}

export const AddIncidentModal: React.FC<AddIncidentModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  companyId,
}) => {
  const [title, setTitle] = useState('');
  const [incidentCategory, setIncidentCategory] = useState<IncidentCategory>('MACHINERY_PINCH');
  const [incidentSeverity, setIncidentSeverity] = useState<IncidentSeverity>('FIRST_AID_ONLY');
  const [incidentDate, setIncidentDate] = useState(new Date().toISOString().split('T')[0]);
  const [incidentTime, setIncidentTime] = useState('10:30');
  const [specificArea, setSpecificArea] = useState('Injection Moulding Hall Bay 2');
  const [description, setDescription] = useState('');
  const [immediateActionTaken, setImmediateActionTaken] = useState('');
  const [equipmentMachineryInvolved, setEquipmentMachineryInvolved] = useState('KraussMaffei 500T Press');
  const [supervisorInCharge, setSupervisorInCharge] = useState('Zahid Iqbal (Shift In-charge)');
  const [reportedByName, setReportedByName] = useState('Safety Shift Inspector');
  const [isInjuryInvolved, setIsInjuryInvolved] = useState(true);
  const [isLostTimeInjury, setIsLostTimeInjury] = useState(false);
  const [lostWorkDays, setLostWorkDays] = useState(0);

  // Injury Sub-form
  const [injuryType, setInjuryType] = useState('SUPERFICIAL_LACERATION');
  const [bodyPartAffected, setBodyPartAffected] = useState('Right Index Finger');
  const [injurySeverity, setInjurySeverity] = useState<'MINOR' | 'MODERATE' | 'SEVERE' | 'FATAL'>('MINOR');
  const [firstAidProvidedOnSpot, setFirstAidProvidedOnSpot] = useState(true);
  const [firstAiderName, setFirstAiderName] = useState('Muhammad Arshad');
  const [referredToHospital, setReferredToHospital] = useState(false);
  const [hospitalName, setHospitalName] = useState('Shalamar Hospital (Panel)');

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setSubmitting(true);
    try {
      await onSubmit({
        companyId: companyId || undefined,
        title,
        incidentCategory,
        incidentSeverity,
        incidentDate,
        incidentTime,
        specificArea,
        description,
        immediateActionTaken,
        equipmentMachineryInvolved,
        supervisorInCharge,
        reportedByName,
        isInjuryInvolved,
        isLostTimeInjury,
        lostWorkDays: isLostTimeInjury ? Number(lostWorkDays) : 0,
        injury: isInjuryInvolved
          ? {
              injuryType,
              bodyPartAffected,
              injurySeverity,
              firstAidProvidedOnSpot,
              firstAiderName,
              referredToHospital,
              hospitalName: referredToHospital ? hospitalName : null,
              pessiInjuryReportFiled: isLostTimeInjury,
            }
          : null,
      });
      setTitle('');
      setDescription('');
      setImmediateActionTaken('');
      onClose();
    } catch (err: any) {
      console.error(err);
      setSubmitError(err?.message || 'Unable to submit incident report. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm overflow-y-auto">
      <div className="relative w-full max-w-2xl rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden my-8">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-slate-100 bg-rose-50/80 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="rounded-lg bg-rose-600 p-2 text-white">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Report Workplace Incident & Injury
              </h3>
              <p className="text-xs text-rose-800">
                Workplace Safety & Medical Incident Protocol
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close incident report modal"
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
        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[70vh] overflow-y-auto text-xs">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Incident Title / Short Summary *
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-rose-500 focus:outline-none focus:ring-1 focus:ring-rose-500"
              placeholder="e.g. Minor finger pinch during mold clamp calibration on Machine #04"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Incident Category *
              </label>
              <select
                value={incidentCategory}
                onChange={(e) => setIncidentCategory(e.target.value as IncidentCategory)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-rose-500 focus:outline-none focus:ring-1 focus:ring-rose-500"
              >
                <option value="MACHINERY_PINCH">Machinery Pinch / Nip Point</option>
                <option value="THERMAL_BURN">Thermal / Steam / Plastic Melt Burn</option>
                <option value="CUT_LACERATION">Sharp Edge Cut / Laceration</option>
                <option value="SLIP_TRIP_FALL">Slip, Trip or Fall</option>
                <option value="CHEMICAL_EXPOSURE">Chemical / Solvent Exposure</option>
                <option value="ERGONOMIC_STRAIN">Manual Handling / Ergonomic Strain</option>
                <option value="ELECTRICAL">Electrical Arc / Shock Hazard</option>
                <option value="VEHICLE_FORKLIFT">Forklift / Stacker / Material Handling</option>
                <option value="OTHER">Other Plant Incident</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Incident Severity Level *
              </label>
              <select
                value={incidentSeverity}
                onChange={(e) => {
                  const val = e.target.value as IncidentSeverity;
                  setIncidentSeverity(val);
                  setIsLostTimeInjury(val === 'MAJOR_LOST_TIME' || val === 'HOSPITALIZATION');
                }}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-rose-500 focus:outline-none focus:ring-1 focus:ring-rose-500 font-semibold"
              >
                <option value="FIRST_AID_ONLY">First Aid Only (Treated on Site)</option>
                <option value="MINOR_INJURY">Minor Injury (Medical Attention, No LTI)</option>
                <option value="MAJOR_LOST_TIME">Major Lost Time Injury (LTI &gt; 24h)</option>
                <option value="HOSPITALIZATION">Hospitalization / Specialized Care</option>
                <option value="NEAR_MISS">Near Miss (No Injury Incurred)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Date of Occurrence *
              </label>
              <input
                type="date"
                required
                value={incidentDate}
                onChange={(e) => setIncidentDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-rose-500 focus:outline-none focus:ring-1 focus:ring-rose-500"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Approximate Time
              </label>
              <input
                type="text"
                value={incidentTime}
                onChange={(e) => setIncidentTime(e.target.value)}
                placeholder="e.g. 14:15"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-rose-500 focus:outline-none focus:ring-1 focus:ring-rose-500"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Specific Plant Area / Zone *
              </label>
              <input
                type="text"
                required
                value={specificArea}
                onChange={(e) => setSpecificArea(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-rose-500 focus:outline-none focus:ring-1 focus:ring-rose-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Machinery / Equipment Involved
              </label>
              <input
                type="text"
                value={equipmentMachineryInvolved}
                onChange={(e) => setEquipmentMachineryInvolved(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-rose-500 focus:outline-none focus:ring-1 focus:ring-rose-500"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Shift Supervisor In Charge
              </label>
              <input
                type="text"
                value={supervisorInCharge}
                onChange={(e) => setSupervisorInCharge(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-rose-500 focus:outline-none focus:ring-1 focus:ring-rose-500"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Detailed Description of Incident *
            </label>
            <textarea
              required
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-lg border border-slate-300 p-2.5 text-xs focus:border-rose-500 focus:outline-none focus:ring-1 focus:ring-rose-500"
              placeholder="State exactly what transpired, sequence of events, and operational condition..."
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Immediate Action Taken on the Spot *
            </label>
            <textarea
              required
              rows={2}
              value={immediateActionTaken}
              onChange={(e) => setImmediateActionTaken(e.target.value)}
              className="w-full rounded-lg border border-slate-300 p-2.5 text-xs focus:border-rose-500 focus:outline-none focus:ring-1 focus:ring-rose-500"
              placeholder="Machine isolated, emergency stop pressed, first aid administered..."
            />
          </div>

          {/* Injury Section Toggle */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-2 cursor-pointer font-bold text-slate-900">
                <input
                  type="checkbox"
                  checked={isInjuryInvolved}
                  onChange={(e) => setIsInjuryInvolved(e.target.checked)}
                  className="rounded text-rose-600 focus:ring-rose-500 h-4 w-4"
                />
                <HeartPulse className="h-4 w-4 text-rose-600" />
                Physical Worker Injury Incurred
              </label>
            </div>

            {isInjuryInvolved && (
              <div className="space-y-3 pt-2 border-t border-slate-200">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Injury Type</label>
                    <input
                      type="text"
                      value={injuryType}
                      onChange={(e) => setInjuryType(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-rose-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Body Part Affected</label>
                    <input
                      type="text"
                      value={bodyPartAffected}
                      onChange={(e) => setBodyPartAffected(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-rose-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">First Aider on Duty</label>
                    <input
                      type="text"
                      value={firstAiderName}
                      onChange={(e) => setFirstAiderName(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-rose-500 focus:outline-none"
                    />
                  </div>

                  <div className="flex items-center gap-4 pt-4">
                    <label className="flex items-center gap-1.5 cursor-pointer text-slate-700 font-medium">
                      <input
                        type="checkbox"
                        checked={referredToHospital}
                        onChange={(e) => setReferredToHospital(e.target.checked)}
                        className="rounded text-rose-600"
                      />
                      Referred to Panel Hospital
                    </label>
                  </div>
                </div>

                {referredToHospital && (
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Hospital Name</label>
                    <input
                      type="text"
                      value={hospitalName}
                      onChange={(e) => setHospitalName(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-rose-500 focus:outline-none"
                    />
                  </div>
                )}

                {isLostTimeInjury && (
                  <div className="rounded-lg bg-rose-100/70 p-3 border border-rose-200">
                    <label className="block text-rose-900 font-bold mb-1">
                      Estimated Lost Work Days (Mandatory for LTI / PESSI filing)
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={lostWorkDays}
                      onChange={(e) => setLostWorkDays(Number(e.target.value))}
                      className="w-32 rounded-lg border border-rose-300 px-3 py-1.5 text-xs font-bold text-rose-900"
                    />
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 px-4 py-2 font-semibold text-slate-700 hover:bg-slate-50 transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-rose-600 px-5 py-2 font-semibold text-white shadow hover:bg-rose-700 transition disabled:opacity-50"
            >
              {submitting ? 'Submitting Incident...' : 'Log Plant Incident'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
