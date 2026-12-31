import type { CandidateApplication } from '../types/recruitment.ts';

export interface OfferFormState {
  applicationId: string;
  positionId: string;
  designationId: string;
  gradeId: string;
  baseSalary: number;
  houseRentAllowance: number;
  utilityAllowance: number;
  conveyanceAllowance: number;
  grossSalary: number;
  benefitsSummary: string;
  joiningDate: string;
  expiryDate: string;
}

export interface GenerateOfferPayload extends OfferFormState {
  candidateId?: string;
  allowancesBreakdown: {
    houseRent: number;
    utility: number;
    conveyance: number;
  };
}

export function buildGenerateOfferPayload(
  form: OfferFormState,
  applications: ReadonlyArray<Pick<CandidateApplication, 'id' | 'candidateId'>>
): GenerateOfferPayload {
  const applicationId = String(form.applicationId || '').trim();
  const selectedApp = applications.find((a) => a.id === applicationId);
  const baseSalary = Number(form.baseSalary) || 0;
  const houseRent = Number(form.houseRentAllowance) || 0;
  const utility = Number(form.utilityAllowance) || 0;
  const conveyance = Number(form.conveyanceAllowance) || 0;
  const computedGross = baseSalary + houseRent + utility + conveyance;
  const grossSalary = Number(form.grossSalary) > 0 ? Number(form.grossSalary) : computedGross;

  return {
    ...form,
    applicationId,
    candidateId: selectedApp?.candidateId ? String(selectedApp.candidateId).trim() : undefined,
    positionId: String(form.positionId || '').trim(),
    designationId: String(form.designationId || '').trim(),
    gradeId: String(form.gradeId || '').trim(),
    baseSalary,
    houseRentAllowance: houseRent,
    utilityAllowance: utility,
    conveyanceAllowance: conveyance,
    grossSalary,
    benefitsSummary: String(form.benefitsSummary || '').trim(),
    joiningDate: String(form.joiningDate || '').trim(),
    expiryDate: String(form.expiryDate || '').trim(),
    allowancesBreakdown: {
      houseRent,
      utility,
      conveyance,
    },
  };
}

export function validateGenerateOfferInput(
  payload: Pick<
    GenerateOfferPayload,
    'applicationId' | 'positionId' | 'designationId' | 'gradeId' | 'grossSalary' | 'joiningDate' | 'expiryDate'
  >
): string | null {
  if (!payload.applicationId) return 'Please select a target candidate application.';
  if (!payload.positionId) return 'Please select a Position.';
  if (!payload.designationId) return 'Please select a Designation.';
  if (!payload.gradeId) return 'Please select a Grade.';
  if (!(Number(payload.grossSalary) > 0)) return 'Gross monthly salary must be greater than zero.';
  if (!payload.joiningDate) return 'Please select an Expected Joining Date.';
  if (!payload.expiryDate) return 'Please select an Offer Expiry Date.';
  return null;
}

export function nextOfferSequenceNumber(existingOfferNumbers: ReadonlyArray<string>, year: number): string {
  const prefix = `OFF-${year}-`;
  let maxSeq = 0;
  for (const num of existingOfferNumbers) {
    if (typeof num !== 'string' || !num.startsWith(prefix)) continue;
    const tail = Number.parseInt(num.slice(prefix.length), 10);
    if (Number.isFinite(tail) && tail > maxSeq) {
      maxSeq = tail;
    }
  }
  return `${prefix}${String(maxSeq + 1).padStart(4, '0')}`;
}
