import React, { useState, useEffect } from 'react';
import * as XLSX from '../../../utils/excelAdapter.ts';
import { useAuth } from '../../../context/AuthContext.tsx';
import { useCompany } from '../../../context/CompanyContext.tsx';
import { exportTableToPDF } from '../../../utils/pdfExport.ts';
import { formatDate } from '../../../utils/dateUtils.ts';
import { CandidateTestAttempt, RecruitmentAssessmentCategory } from '../../../types/recruitment.ts';
import {
  FileSpreadsheet,
  FileText,
  Printer,
  BarChart3,
  RefreshCw,
} from 'lucide-react';

const REPORT_TYPES = [
  { key: 'POSITION_QUESTIONNAIRE_REGISTER', label: '1. Position-wise Questionnaire Register' },
  { key: 'QUESTION_BANK_REPORT', label: '2. Question Bank Report' },
  { key: 'ASSIGNMENT_REGISTER', label: '3. Candidate Test Assignment Register' },
  { key: 'SUBMISSION_REGISTER', label: '4. Candidate Submission Register' },
  { key: 'PENDING_ASSESSMENT_REPORT', label: '5. Pending Assessment Report' },
  { key: 'PENDING_EVALUATION_REPORT', label: '6. Pending Evaluation Report' },
  { key: 'POSITION_RESULTS', label: '7. Position-wise Assessment Results Report' },
  { key: 'PASSED_FAILED_CANDIDATES', label: '8. Passed / Failed Candidates Report' },
  { key: 'CANDIDATE_COMPARISON', label: '9. Candidate Comparison Report' },
  { key: 'CANDIDATE_ASSESSMENT_HISTORY', label: '10. Candidate Complete Assessment History' },
  { key: 'CANDIDATE_ANSWER_SHEET', label: '11. Candidate Answer Sheet (Printable)' },
  { key: 'EVALUATION_SHEET', label: '12. Evaluator Evaluation Sheet (Printable)' },
] as const;

interface Props {
  categories: RecruitmentAssessmentCategory[];
  vacancies: Array<{ id: string; vacancyCode: string; vacancyTitle: string }>;
  positions: Array<{ id: string; positionTitle: string }>;
}

export const AssessmentReportsTab: React.FC<Props> = ({ categories, vacancies, positions }) => {
  const { authFetch } = useAuth();
  const { selectedCompanyId, selectedCompany } = useCompany();

  const [reportType, setReportType] = useState<string>('POSITION_QUESTIONNAIRE_REGISTER');
  const [vacancyId, setVacancyId] = useState<string>(vacancies[0]?.id || 'ALL');
  const [positionId, setPositionId] = useState<string>('ALL');
  const [categoryName, setCategoryName] = useState<string>('ALL');
  const [attemptId, setAttemptId] = useState<string>('');
  const [submissionsList, setSubmissionsList] = useState<CandidateTestAttempt[]>([]);

  const [rows, setRows] = useState<any[]>([]);
  const [sheetData, setSheetData] = useState<{ attempt: any; answers: any[] } | null>(null);
  const [loading, setLoading] = useState(false);

  const isSheetReport = reportType === 'CANDIDATE_ANSWER_SHEET' || reportType === 'EVALUATION_SHEET';

  useEffect(() => {
    const loadSubs = async () => {
      const res = await authFetch('/api/recruitment/test-submissions');
      if (res.ok) {
        const list = await res.json();
        const arr = Array.isArray(list) ? list : [];
        setSubmissionsList(arr);
        if (!attemptId && arr.length > 0) setAttemptId(arr[0].id);
      }
    };
    loadSubs();
  }, []);

  const fetchReport = async () => {
    if (isSheetReport && !attemptId) {
      setSheetData(null);
      return;
    }
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (selectedCompanyId) params.set('companyId', selectedCompanyId);
      if (vacancyId && vacancyId !== 'ALL') params.set('vacancyId', vacancyId);
      if (positionId && positionId !== 'ALL') params.set('positionId', positionId);
      if (categoryName && categoryName !== 'ALL') params.set('categoryName', categoryName);
      if (isSheetReport && attemptId) params.set('attemptId', attemptId);

      const res = await authFetch(`/api/recruitment/assessment-reports/${reportType}?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        if (isSheetReport) {
          setSheetData({ attempt: data.attempt, answers: data.answers || [] });
          setRows([]);
        } else {
          setRows(Array.isArray(data.rows) ? data.rows : []);
          setSheetData(null);
        }
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReport();
  }, [reportType, vacancyId, positionId, categoryName, attemptId, selectedCompanyId]);

  const handleExportExcel = () => {
    const exportRows = isSheetReport
      ? (sheetData?.answers || []).map((a: any) => ({
          QuestionNo: a.displayOrder,
          Type: a.questionType,
          Question: a.questionTextSnapshot,
          CandidateAnswer: Array.isArray(a.candidateAnswerJson)
            ? a.candidateAnswerJson.join(', ')
            : a.candidateAnswerJson ?? a.uploadedFileName ?? '',
          MaxMarks: a.maxMarks,
          AwardedMarks: a.finalMarksAwarded,
          ...(reportType === 'EVALUATION_SHEET'
            ? { EvaluatorRemarks: a.evaluatorRemarks || '', Status: a.evaluationStatus }
            : {}),
        }))
      : rows;

    if (!exportRows || exportRows.length === 0) {
      alert('No data available to export.');
      return;
    }

    const ws = XLSX.utils.json_to_sheet(exportRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, reportType.slice(0, 31));
    XLSX.writeFile(wb, `${reportType}_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const handleExportPDF = async () => {
    const label = REPORT_TYPES.find((r) => r.key === reportType)?.label || reportType;
    const dataToExport = isSheetReport
      ? (sheetData?.answers || []).map((a: any) => ({
          qNo: `Q${a.displayOrder}`,
          question: a.questionTextSnapshot,
          response: Array.isArray(a.candidateAnswerJson)
            ? a.candidateAnswerJson.join(', ')
            : String(a.candidateAnswerJson ?? a.uploadedFileName ?? '—'),
          marks: `${a.finalMarksAwarded} / ${a.maxMarks}`,
        }))
      : rows;

    if (!dataToExport.length) {
      alert('No data available for PDF export.');
      return;
    }

    const cols = Object.keys(dataToExport[0]).map((key) => ({
      header: key.replace(/([A-Z])/g, ' $1').toUpperCase(),
      dataKey: key,
      align: 'left' as const,
      width: 90,
    }));

    await exportTableToPDF({
      title: label,
      subtitle: isSheetReport && sheetData?.attempt
        ? `Candidate: ${sheetData.attempt.candidateName} (${sheetData.attempt.submissionRef})`
        : 'Recruitment Tests & Assessments Reporting Suite',
      moduleName: 'Recruitment — Tests & Assessments',
      companyName: selectedCompany?.companyName || 'Enterprise Organization',
      companyLegalName: selectedCompany?.legalName || selectedCompany?.companyName || 'Enterprise Organization',
      period: formatDate(new Date()),
      confidentialityLabel: 'CONFIDENTIAL - HR ASSESSMENT RECORD',
      columns: cols,
      data: dataToExport,
      filename: `${reportType}_${new Date().toISOString().slice(0, 10)}.pdf`,
    });
  };

  const columns = rows.length > 0 ? Object.keys(rows[0]).filter((k) => k !== 'id' && k !== 'attemptId') : [];

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-indigo-600" />
            <span>Recruitment Tests & Assessments Reports (12 Standard Reports)</span>
          </h4>
          <p className="text-xs text-slate-500">
            Generate registers, pending evaluation queues, comparison tables, and printable candidate/evaluator sheets.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={fetchReport}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Export Excel</span>
          </button>
          <button
            type="button"
            onClick={handleExportPDF}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Export PDF</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print A4</span>
          </button>
        </div>
      </div>

      {/* Report Selector & Filters */}
      <div className="bg-white p-3.5 rounded-xl border border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        <div className="lg:col-span-2">
          <label className="block font-semibold text-slate-700 mb-1">Select Report</label>
          <select
            value={reportType}
            onChange={(e) => setReportType(e.target.value)}
            className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 font-semibold text-slate-900"
          >
            {REPORT_TYPES.map((r) => (
              <option key={r.key} value={r.key}>
                {r.label}
              </option>
            ))}
          </select>
        </div>

        {isSheetReport ? (
          <div className="lg:col-span-2">
            <label className="block font-semibold text-slate-700 mb-1">Select Candidate Submission *</label>
            <select
              value={attemptId}
              onChange={(e) => setAttemptId(e.target.value)}
              className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50"
            >
              <option value="">Choose Submission...</option>
              {submissionsList.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.submissionRef} — {s.candidateName} ({s.questionnaireTitle})
                </option>
              ))}
            </select>
          </div>
        ) : (
          <>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Vacancy</label>
              <select
                value={vacancyId}
                onChange={(e) => setVacancyId(e.target.value)}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50"
              >
                <option value="ALL">All Vacancies</option>
                {vacancies.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.vacancyCode} - {v.vacancyTitle}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Category</label>
              <select
                value={categoryName}
                onChange={(e) => setCategoryName(e.target.value)}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50"
              >
                <option value="ALL">All Categories</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.categoryName}>
                    {c.categoryName}
                  </option>
                ))}
              </select>
            </div>
          </>
        )}
      </div>

      {/* Report Body */}
      {loading ? (
        <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-xs text-slate-400">
          Generating report...
        </div>
      ) : isSheetReport ? (
        sheetData?.attempt ? (
          <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-5 text-xs print:border-0">
            <div className="border-b border-slate-200 pb-4 flex flex-wrap justify-between gap-4">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-600">
                  {reportType === 'EVALUATION_SHEET' ? 'Official Evaluator Assessment Sheet' : 'Candidate Answer Sheet'}
                </div>
                <h3 className="text-base font-bold text-slate-900 mt-0.5">{sheetData.attempt.questionnaireTitle}</h3>
                <div className="text-slate-600 mt-1">
                  Candidate: <strong>{sheetData.attempt.candidateName}</strong> ({sheetData.attempt.candidateNumber}) • App{' '}
                  {sheetData.attempt.applicationNumber}
                </div>
                <div className="text-slate-500">
                  Position: {sheetData.attempt.positionTitle} • Vacancy: {sheetData.attempt.vacancyTitle}
                </div>
              </div>
              <div className="text-right font-mono tabular-nums space-y-0.5">
                <div className="font-bold text-indigo-700">{sheetData.attempt.submissionRef}</div>
                <div>
                  Score: <strong>{sheetData.attempt.obtainedMarks}</strong> / {sheetData.attempt.totalMaxMarks} (
                  {sheetData.attempt.percentage}%)
                </div>
                <div>Result: <strong>{sheetData.attempt.resultStatus}</strong></div>
              </div>
            </div>

            <div className="space-y-3">
              {sheetData.answers.map((a: any) => (
                <div key={a.id} className="p-3 rounded-lg border border-slate-200 space-y-1.5">
                  <div className="flex justify-between font-semibold">
                    <span className="text-indigo-700">
                      Q{a.displayOrder}. {a.questionTextSnapshot}
                    </span>
                    <span className="font-mono text-slate-700 shrink-0 ml-2">
                      {a.finalMarksAwarded} / {a.maxMarks} Marks
                    </span>
                  </div>
                  <div className="text-slate-700 bg-slate-50 p-2 rounded">
                    <strong>Response:</strong>{' '}
                    {Array.isArray(a.candidateAnswerJson)
                      ? a.candidateAnswerJson.join(', ')
                      : String(a.candidateAnswerJson ?? a.uploadedFileName ?? 'No answer submitted')}
                  </div>
                  {reportType === 'EVALUATION_SHEET' && (
                    <div className="text-[11px] text-slate-600 flex flex-wrap justify-between gap-2 pt-1">
                      <span>Status: {a.evaluationStatus}</span>
                      {a.evaluatorRemarks && <span>Evaluator Note: {a.evaluatorRemarks}</span>}
                    </div>
                  )}
                </div>
              ))}
            </div>

            {reportType === 'EVALUATION_SHEET' && sheetData.attempt.evaluatorRemarks && (
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                <strong>Overall Evaluator Remarks:</strong> {sheetData.attempt.evaluatorRemarks}
              </div>
            )}
          </div>
        ) : (
          <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-xs text-slate-400">
            Select a candidate submission to render the printable sheet.
          </div>
        )
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase tracking-wider font-semibold">
                <tr>
                  {columns.length === 0 ? (
                    <th className="py-2.5 px-4">Report Data</th>
                  ) : (
                    columns.map((col) => (
                      <th key={col} className="py-2.5 px-3 whitespace-nowrap">
                        {col.replace(/([A-Z])/g, ' $1')}
                      </th>
                    ))
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={Math.max(1, columns.length)} className="py-8 text-center text-slate-400">
                      No records match this report filter.
                    </td>
                  </tr>
                ) : (
                  rows.map((row, idx) => (
                    <tr key={idx} className="hover:bg-slate-50/70">
                      {columns.map((col) => {
                        const v = row[col];
                        const display =
                          v === null || v === undefined
                            ? '—'
                            : typeof v === 'boolean'
                              ? v
                                ? 'Yes'
                                : 'No'
                              : String(v);
                        return (
                          <td key={col} className="py-2.5 px-3 text-slate-700 max-w-xs truncate">
                            {display}
                          </td>
                        );
                      })}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
