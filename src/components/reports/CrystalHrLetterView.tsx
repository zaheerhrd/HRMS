import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  ArrowLeft,
  Printer,
  RefreshCw,
  FileText,
  FileDown,
  Loader2,
  AlertCircle,
  Users,
  User,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { ReportPdfDownloadButton } from './ReportPdfDownloadButton';
import {
  buildWordDocumentHtml,
  getHrLetterDef,
  sanitizeWordFilename,
  type HrLetterType,
} from '../../utils/hrLetterReports';
import {
  HrLetterSingleDocument,
  type CompanyInfo,
  type LetterEmployeeRecord,
} from './hrLetterBodies';
import { formatStatusLabel } from '../../utils/uiLabels';

interface HrLetterApiPayload {
  meta: {
    letterType: HrLetterType;
    formCode: string;
    title: string;
    documentHeading: string;
    issuedDate: string;
    batchMode: boolean;
    totalAvailableInScope: number;
    batchLimit: number;
  };
  company: CompanyInfo | null;
  companies: CompanyInfo[];
  departments: { id: string; departmentName: string }[];
  employees: {
    id: string;
    employeeId: string;
    fullName: string;
    departmentId: string | null;
    employmentStatus: string;
  }[];
  records: LetterEmployeeRecord[];
}

export interface CrystalHrLetterViewProps {
  letterType: HrLetterType;
  initialCompanyId?: string;
  initialDepartmentId?: string;
  initialEmployeeId?: string;
  initialPurpose?: string;
  initialAddressee?: string;
  initialEffectiveDate?: string;
  initialShowIds?: boolean;
  initialShowSalary?: boolean;
  initialShowBank?: boolean;
  initialShowTerms?: boolean;
  initialShowSignatures?: boolean;
  initialBatchMode?: boolean;
  onBack?: () => void;
}

export const CrystalHrLetterView: React.FC<CrystalHrLetterViewProps> = ({
  letterType,
  initialCompanyId = '',
  initialDepartmentId = 'ALL',
  initialEmployeeId = '',
  initialPurpose,
  initialAddressee,
  initialEffectiveDate = '',
  initialShowIds = true,
  initialShowSalary,
  initialShowBank,
  initialShowTerms,
  initialShowSignatures = true,
  initialBatchMode = false,
  onBack,
}) => {
  const { authFetch } = useAuth();
  const def = getHrLetterDef(letterType)!;
  const sheetRef = useRef<HTMLDivElement>(null);

  const todayIso = new Date().toISOString().slice(0, 10);

  const [companyId, setCompanyId] = useState(initialCompanyId);
  const [departmentId, setDepartmentId] = useState(initialDepartmentId || 'ALL');
  const [employeeId, setEmployeeId] = useState(initialEmployeeId);
  const [batchMode, setBatchMode] = useState(initialBatchMode);

  const [issueDate, setIssueDate] = useState(todayIso);
  const [customRefNo, setCustomRefNo] = useState('');
  const [addressee, setAddressee] = useState(initialAddressee || def.defaultAddressee);
  const [purpose, setPurpose] = useState(initialPurpose || def.defaultPurpose);
  const [signatoryName, setSignatoryName] = useState('Authorized Signatory');
  const [signatoryTitle, setSignatoryTitle] = useState('Head of Human Resources');
  const [effectiveDateOverride, setEffectiveDateOverride] = useState(initialEffectiveDate);
  const [customRemarks, setCustomRemarks] = useState('');
  const [probationMonths, setProbationMonths] = useState(3);
  const [noticePeriodDays, setNoticePeriodDays] = useState(30);
  const [selectedEventId, setSelectedEventId] = useState('');
  const [confirmationPreviousSalary, setConfirmationPreviousSalary] = useState('');
  const [confirmationRevisedSalary, setConfirmationRevisedSalary] = useState('');

  const [showIds, setShowIds] = useState(initialShowIds);
  const [showSalary, setShowSalary] = useState(initialShowSalary ?? def.showSalaryByDefault);
  const [showBank, setShowBank] = useState(initialShowBank ?? def.showBankByDefault);
  const [showHistory, setShowHistory] = useState(def.showHistoryByDefault);
  const [showTerms, setShowTerms] = useState(initialShowTerms ?? def.showTermsByDefault);
  const [showSignatures, setShowSignatures] = useState(initialShowSignatures);

  const [data, setData] = useState<HrLetterApiPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      qs.set('letterType', letterType);
      if (companyId) qs.set('companyId', companyId);
      if (departmentId && departmentId !== 'ALL') qs.set('departmentId', departmentId);
      if (!batchMode && employeeId) qs.set('employeeId', employeeId);
      if (batchMode) qs.set('batch', 'true');

      const res = await authFetch(`/api/hr-letters/data?${qs.toString()}`);
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || `Failed to load ${def.title}`);
      }
      const payload: HrLetterApiPayload = await res.json();
      setData(payload);

      if (!companyId && payload.company?.id) {
        setCompanyId(payload.company.id);
      }
      if (!batchMode && !employeeId && payload.records[0]?.employee?.id) {
        setEmployeeId(payload.records[0].employee.id);
      }
    } catch (err: any) {
      setError(err?.message || `Unable to load ${def.title}.`);
    } finally {
      setLoading(false);
    }
  }, [authFetch, letterType, companyId, departmentId, employeeId, batchMode, def.title]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Reset event selection & manual confirmation salary overrides whenever switching employee
  useEffect(() => {
    setSelectedEventId('');
    setConfirmationPreviousSalary('');
    setConfirmationRevisedSalary('');
  }, [employeeId, letterType]);

  const handleDownloadWord = () => {
    const el = sheetRef.current;
    if (!el || !data || data.records.length === 0) return;
    const html = buildWordDocumentHtml(
      `${def.title} - ${batchMode ? 'Batch' : data.records[0].employee.fullName}`,
      el.innerHTML
    );
    const blob = new Blob(['\ufeff', html], { type: 'application/msword;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const suffix = batchMode
      ? `Batch_${data.records.length}_Employees`
      : data.records[0].employee.empId;
    a.download = `${sanitizeWordFilename(`${def.title}_${suffix}_${issueDate}`)}.doc`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const singleRecord = !batchMode ? data?.records[0] || null : null;
  const selectedDropdownEmployeeId =
    (data?.employees || []).some((e) => e.id === employeeId)
      ? employeeId
      : singleRecord?.employee.id || '';

  const eventOptions: { id: string; label: string }[] = (() => {
    if (!singleRecord) return [];
    if (letterType === 'promotion-letter') {
      return singleRecord.promotions.map((p) => ({
        id: p.id,
        label: `${p.requestNumber} (${p.effectiveDate || 'No date'}) — ${p.proposed.designationName} [${formatStatusLabel(p.status)}]`,
      }));
    }
    if (letterType === 'transfer-letter') {
      return singleRecord.transfers.map((t) => ({
        id: t.id,
        label: `${t.requestNumber} (${t.effectiveDate || 'No date'}) — ${t.proposed.departmentName} / ${t.proposed.locationName} [${formatStatusLabel(t.status)}]`,
      }));
    }
    if (letterType === 'increment-letter' || (letterType === 'confirmation-letter' && showSalary)) {
      return singleRecord.increments.map((i) => ({
        id: i.id,
        label: `${i.refNo} (${i.effectiveDate || 'No date'}) — PKR ${i.revisedSalary.toLocaleString()} [${formatStatusLabel(i.status)}]`,
      }));
    }
    return [];
  })();

  const missingEventWarning =
    !loading &&
    singleRecord &&
    ((letterType === 'promotion-letter' && singleRecord.promotions.length === 0) ||
      (letterType === 'transfer-letter' && singleRecord.transfers.length === 0) ||
      (letterType === 'increment-letter' && singleRecord.increments.length === 0));

  return (
    <div className="space-y-4">
      {/* Control Toolbar (hidden when printing / generating PDF) */}
      <div className="no-print print:hidden bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-slate-900 border border-slate-300 rounded-lg px-2.5 py-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Back
              </button>
            )}
            <div>
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-slate-800" />
                <h1 className="text-base font-bold text-slate-900">{def.title}</h1>
                <span className="text-[11px] font-mono font-semibold text-slate-600 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded">
                  {def.formCode}
                </span>
              </div>
              <p className="text-xs text-slate-500">{def.description}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Single vs Department Batch toggle */}
            <div
              role="radiogroup"
              aria-label="Generation Mode"
              className="inline-flex items-center rounded-lg border border-slate-300 bg-slate-50 p-0.5"
            >
              <button
                type="button"
                role="radio"
                aria-checked={!batchMode}
                onClick={() => setBatchMode(false)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                  !batchMode ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <User className="w-3 h-3" /> Single
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={batchMode}
                onClick={() => setBatchMode(true)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                  batchMode ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Users className="w-3 h-3" /> Batch Pack
              </button>
            </div>

            <button
              type="button"
              onClick={fetchData}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
            </button>
            <button
              type="button"
              onClick={handleDownloadWord}
              disabled={!data || data.records.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-indigo-700 hover:bg-indigo-800 disabled:opacity-50 rounded-lg cursor-pointer"
            >
              <FileDown className="w-3.5 h-3.5" /> Word (.doc)
            </button>
            <ReportPdfDownloadButton
              targetId="crystal-hr-letter-print-sheet"
              title={def.title.replace(/\s+/g, '_')}
              filenameSuffix={
                batchMode
                  ? `Batch_${data?.records.length || 0}_Employees_${issueDate}`
                  : `${singleRecord?.employee.empId || 'EMP'}_${issueDate}`
              }
              companyName={data?.company?.legalName || data?.company?.companyName || 'ENTERPRISE HRMS'}
              orientation="portrait"
              fitToPage={false}
              disabled={!data || data.records.length === 0}
            />
            <button
              type="button"
              onClick={() => window.print()}
              disabled={!data || data.records.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-lg cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" /> Print A4
            </button>
          </div>
        </div>

        {/* Filter & Customization Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-2 border-t border-slate-100">
          <div>
            <label htmlFor="hr-letter-company" className="text-[11px] font-semibold text-slate-600 block mb-1">
              Company
            </label>
            <select
              id="hr-letter-company"
              className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
              value={companyId}
              onChange={(e) => {
                setCompanyId(e.target.value);
                setDepartmentId('ALL');
                setEmployeeId('');
              }}
            >
              {(data?.companies || []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.companyName}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="hr-letter-dept" className="text-[11px] font-semibold text-slate-600 block mb-1">
              Department
            </label>
            <select
              id="hr-letter-dept"
              className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
              value={departmentId}
              onChange={(e) => {
                setDepartmentId(e.target.value);
                setEmployeeId('');
              }}
            >
              <option value="ALL">All Departments</option>
              {(data?.departments || []).map((d) => (
                <option key={d.id} value={d.id}>
                  {d.departmentName}
                </option>
              ))}
            </select>
          </div>
          {!batchMode && (
            <div>
              <label htmlFor="hr-letter-employee" className="text-[11px] font-semibold text-slate-600 block mb-1">
                Employee
              </label>
              <select
                id="hr-letter-employee"
                className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                value={selectedDropdownEmployeeId}
                onChange={(e) => setEmployeeId(e.target.value)}
              >
                {(data?.employees || []).map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.employeeId} — {emp.fullName}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label htmlFor="hr-letter-date" className="text-[11px] font-semibold text-slate-600 block mb-1">
              Issue Date
            </label>
            <input
              id="hr-letter-date"
              type="date"
              className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
              value={issueDate}
              onChange={(e) => setIssueDate(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="hr-letter-ref" className="text-[11px] font-semibold text-slate-600 block mb-1">
              Reference No. (optional override)
            </label>
            <input
              id="hr-letter-ref"
              type="text"
              placeholder={singleRecord?.refNo || 'Auto-generated per employee'}
              className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
              value={customRefNo}
              onChange={(e) => setCustomRefNo(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="hr-letter-addressee" className="text-[11px] font-semibold text-slate-600 block mb-1">
              Addressee / Header Label
            </label>
            <input
              id="hr-letter-addressee"
              type="text"
              className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
              value={addressee}
              onChange={(e) => setAddressee(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="hr-letter-purpose" className="text-[11px] font-semibold text-slate-600 block mb-1">
              Purpose / Usage
            </label>
            <input
              id="hr-letter-purpose"
              type="text"
              className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
              value={purpose}
              onChange={(e) => setPurpose(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="hr-letter-effective" className="text-[11px] font-semibold text-slate-600 block mb-1">
              Effective Date Override (optional)
            </label>
            <input
              id="hr-letter-effective"
              type="date"
              className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
              value={effectiveDateOverride}
              onChange={(e) => setEffectiveDateOverride(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="hr-letter-sig-name" className="text-[11px] font-semibold text-slate-600 block mb-1">
              Signatory Name
            </label>
            <input
              id="hr-letter-sig-name"
              type="text"
              className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
              value={signatoryName}
              onChange={(e) => setSignatoryName(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="hr-letter-sig-title" className="text-[11px] font-semibold text-slate-600 block mb-1">
              Signatory Title
            </label>
            <input
              id="hr-letter-sig-title"
              type="text"
              className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
              value={signatoryTitle}
              onChange={(e) => setSignatoryTitle(e.target.value)}
            />
          </div>
          {letterType === 'appointment-letter' && (
            <>
              <div>
                <label htmlFor="hr-letter-probation" className="text-[11px] font-semibold text-slate-600 block mb-1">
                  Probation (Months)
                </label>
                <input
                  id="hr-letter-probation"
                  type="number"
                  min={0}
                  max={24}
                  className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                  value={probationMonths}
                  onChange={(e) => setProbationMonths(Math.max(0, Number(e.target.value) || 0))}
                />
              </div>
              <div>
                <label htmlFor="hr-letter-notice" className="text-[11px] font-semibold text-slate-600 block mb-1">
                  Notice Period (Days)
                </label>
                <input
                  id="hr-letter-notice"
                  type="number"
                  min={0}
                  max={180}
                  className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                  value={noticePeriodDays}
                  onChange={(e) => setNoticePeriodDays(Math.max(0, Number(e.target.value) || 0))}
                />
              </div>
            </>
          )}
          {letterType === 'confirmation-letter' && showSalary && !batchMode && (
            <>
              <div>
                <label htmlFor="hr-letter-conf-prev" className="text-[11px] font-semibold text-slate-600 block mb-1">
                  Previous Salary (optional override)
                </label>
                <input
                  id="hr-letter-conf-prev"
                  type="number"
                  min={0}
                  step="any"
                  placeholder={
                    singleRecord
                      ? String(
                          singleRecord.increments.find((i) => i.id === selectedEventId)?.previousSalary ??
                            singleRecord.increments[0]?.previousSalary ??
                            (singleRecord.compensation?.grossSalary || singleRecord.latestPayroll?.grossSalary || 0)
                        )
                      : 'Auto'
                  }
                  className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                  value={confirmationPreviousSalary}
                  onChange={(e) => setConfirmationPreviousSalary(e.target.value)}
                />
              </div>
              <div>
                <label htmlFor="hr-letter-conf-rev" className="text-[11px] font-semibold text-slate-600 block mb-1">
                  Revised Salary (optional override)
                </label>
                <input
                  id="hr-letter-conf-rev"
                  type="number"
                  min={0}
                  step="any"
                  placeholder={
                    singleRecord
                      ? String(
                          singleRecord.increments.find((i) => i.id === selectedEventId)?.revisedSalary ??
                            singleRecord.increments[0]?.revisedSalary ??
                            (singleRecord.compensation?.grossSalary || singleRecord.latestPayroll?.grossSalary || 0)
                        )
                      : 'Auto'
                  }
                  className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                  value={confirmationRevisedSalary}
                  onChange={(e) => setConfirmationRevisedSalary(e.target.value)}
                />
              </div>
            </>
          )}
          {eventOptions.length > 0 && (
            <div className="sm:col-span-2">
              <label htmlFor="hr-letter-event" className="text-[11px] font-semibold text-slate-600 block mb-1">
                Select Specific Record
              </label>
              <select
                id="hr-letter-event"
                className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                value={selectedEventId}
                onChange={(e) => setSelectedEventId(e.target.value)}
              >
                {eventOptions.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.label}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="sm:col-span-2 lg:col-span-4">
            <label htmlFor="hr-letter-remarks" className="text-[11px] font-semibold text-slate-600 block mb-1">
              Optional Additional Note / Special Clause
            </label>
            <textarea
              id="hr-letter-remarks"
              rows={2}
              placeholder="Any custom remarks, visa notes, or special conditions..."
              className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
              value={customRemarks}
              onChange={(e) => setCustomRemarks(e.target.value)}
            />
          </div>
        </div>

        {/* Display Checkboxes */}
        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700 pt-1">
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input type="checkbox" checked={showIds} onChange={(e) => setShowIds(e.target.checked)} />
            Show CNIC / NTN
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input type="checkbox" checked={showSalary} onChange={(e) => setShowSalary(e.target.checked)} />
            {letterType === 'confirmation-letter' ? 'Include Salary Revision / Increase' : 'Include Salary Breakdown'}
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input type="checkbox" checked={showBank} onChange={(e) => setShowBank(e.target.checked)} />
            Show Bank Details
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input type="checkbox" checked={showHistory} onChange={(e) => setShowHistory(e.target.checked)} />
            Show Service History Table
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input type="checkbox" checked={showTerms} onChange={(e) => setShowTerms(e.target.checked)} />
            Include Terms / Annexure
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input type="checkbox" checked={showSignatures} onChange={(e) => setShowSignatures(e.target.checked)} />
            Signature Block
          </label>
        </div>

        {batchMode && data && (
          <div className="text-[11px] text-indigo-800 bg-indigo-50 border border-indigo-200 rounded-md px-3 py-1.5">
            Batch Pack mode: rendering <strong>{data.records.length}</strong> employee letter(s)
            {data.meta.totalAvailableInScope > data.meta.batchLimit
              ? ` (first ${data.meta.batchLimit} of ${data.meta.totalAvailableInScope} — filter by Department to narrow down)`
              : ''}
            . Each employee&apos;s letter automatically starts cleanly on its own page with no cut content.
          </div>
        )}
      </div>

      {missingEventWarning && (
        <div className="no-print print:hidden bg-amber-50 border border-amber-200 text-amber-900 rounded-lg px-4 py-2.5 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
          <span>
            No saved {letterType.replace('-letter', '')} request was found for this employee in the HRMS yet. Displaying a clean draft
            letter based on their current assignment/compensation.
          </span>
        </div>
      )}

      {loading && (
        <div className="bg-white border border-slate-200 rounded-xl p-12 flex flex-col items-center justify-center gap-2 text-slate-500 text-xs">
          <Loader2 className="w-6 h-6 animate-spin text-slate-700" />
          Preparing {def.title}...
        </div>
      )}

      {!loading && error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-xl p-4 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" /> {error}
        </div>
      )}

      {!loading && !error && data && data.records.length === 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-slate-500 text-xs">
          No employees matched the selected company and department filters.
        </div>
      )}

      {/* Printable A4 Portrait Letter / Certificate Sheet */}
      {!loading && !error && data && data.records.length > 0 && (
        <div
          ref={sheetRef}
          id="crystal-hr-letter-print-sheet"
          className="mx-auto max-w-[210mm] bg-white border border-slate-300 shadow-sm print:border-none print:shadow-none"
        >
          {data.records.map((rec, idx) => (
            <HrLetterSingleDocument
              key={rec.employee.id}
              def={def}
              company={data.company}
              record={rec}
              isFirstInBatch={idx === 0}
              options={{
                refNo: batchMode ? rec.refNo : customRefNo || rec.refNo,
                issueDate,
                addressee,
                purpose,
                signatoryName,
                signatoryTitle,
                customRemarks,
                effectiveDateOverride,
                probationMonths,
                noticePeriodDays,
                showIds,
                showSalary,
                showBank,
                showHistory,
                showTerms,
                showSignatures,
                selectedEventId,
                confirmationPreviousSalary: batchMode ? undefined : confirmationPreviousSalary,
                confirmationRevisedSalary: batchMode ? undefined : confirmationRevisedSalary,
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
};
